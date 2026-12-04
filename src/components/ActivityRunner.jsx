import { useEffect, useMemo, useRef, useState } from "react";
import { saveActivityResults } from "../lib/dataStore";
import {
  formatDuration,
  parseTimeInputToMs,
} from "../lib/formatters";

export default function ActivityRunner({
  workspaceId,
  yearId,
  activity,
  periodStudents = [],
  onBack,
  demoMode = false,
}) {
  const isTimed = activity?.activityType === "time";
  const isShoulderStretch =
    activity?.exerciseId === "shoulder_stretch" ||
    String(activity?.exerciseName || "")
      .toLowerCase()
      .includes("shoulder");

  // Local editable results map keyed by studentDocId
  const [resultsMap, setResultsMap] = useState(() => ({
    ...activity?.results,
  }));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  // Stopwatch state (for timed events)
  const [running, setRunning] = useState(false);
  const [startTime, setStartTime] = useState(null);
  const [elapsedBeforePause, setElapsedBeforePause] = useState(0);
  const [now, setNow] = useState(Date.now());

  // Filters & manual time edit modal
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState(isTimed ? "unfinished" : "lastName");
  const [manualEditStudent, setManualEditStudent] = useState(null);
  const [manualTimeDraft, setManualTimeDraft] = useState("");

  const inputRefs = useRef({});

  // Sync if activity ID changes
  useEffect(() => {
    setResultsMap({ ...activity?.results });
    setDirty(false);
    setSaveMessage("");
    setRunning(false);
    setStartTime(null);
    setElapsedBeforePause(0);
    setSortMode(activity?.activityType === "time" ? "unfinished" : "lastName");
  }, [activity?.id]);

  // Stopwatch interval tick (50ms for smooth tenths)
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, [running]);

  const currentElapsedMs = running
    ? elapsedBeforePause + Math.max(0, now - startTime)
    : elapsedBeforePause;

  // Build ordered list of students participating in this activity
  const activityStudents = useMemo(() => {
    const byId = new Map();
    (Array.isArray(periodStudents) ? periodStudents : []).forEach((s) => {
      byId.set(s.id, s);
    });

    const ids =
      Array.isArray(activity?.studentIds) && activity.studentIds.length > 0
        ? activity.studentIds
        : Object.keys(activity?.results || {});

    const list = ids
      .map((id) => {
        const live = byId.get(id);
        if (live) return live;
        const snap = resultsMap?.[id] || activity?.results?.[id];
        if (snap) {
          return {
            id,
            firstName: snap.firstName || "",
            lastName: snap.lastName || "",
            studentId: snap.studentId || "",
            gender: snap.gender || "",
            gradeLevel: snap.gradeLevel || "",
            group: snap.group || "",
          };
        }
        return null;
      })
      .filter(Boolean);

    return list;
  }, [periodStudents, activity, resultsMap]);

  const displayedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = activityStudents.filter((s) => {
      if (!q) return true;
      const hay = `${s.firstName || ""} ${s.lastName || ""} ${
        s.studentId || ""
      } ${s.group || ""}`.toLowerCase();
      return hay.includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === "unfinished") {
        const aDone = Boolean(
          resultsMap?.[a.id]?.status === "absent" ||
            resultsMap?.[a.id]?.status === "exempt" ||
            (isTimed
              ? resultsMap?.[a.id]?.timeMs > 0
              : resultsMap?.[a.id]?.count !== undefined &&
                resultsMap?.[a.id]?.count !== "" &&
                resultsMap?.[a.id]?.count !== null)
        );
        const bDone = Boolean(
          resultsMap?.[b.id]?.status === "absent" ||
            resultsMap?.[b.id]?.status === "exempt" ||
            (isTimed
              ? resultsMap?.[b.id]?.timeMs > 0
              : resultsMap?.[b.id]?.count !== undefined &&
                resultsMap?.[b.id]?.count !== "" &&
                resultsMap?.[b.id]?.count !== null)
        );
        if (aDone !== bDone) return aDone ? 1 : -1;
      }
      if (sortMode === "firstName") {
        return `${a.firstName || ""} ${a.lastName || ""}`.localeCompare(
          `${b.firstName || ""} ${b.lastName || ""}`
        );
      }
      return `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(
        `${b.lastName || ""} ${b.firstName || ""}`
      );
    });
  }, [activityStudents, searchQuery, sortMode, resultsMap, isTimed]);

  const recordedCount = useMemo(() => {
    return activityStudents.filter((s) => {
      const r = resultsMap?.[s.id];
      if (!r) return false;
      if (r.status === "absent" || r.status === "exempt") return true;
      if (isTimed) return Number(r.timeMs) > 0;
      return r.count !== null && r.count !== undefined && r.count !== "";
    }).length;
  }, [activityStudents, resultsMap, isTimed]);

  const buildResultRecord = (student, patch) => {
    const existing = resultsMap?.[student.id] || {};
    return {
      studentDocId: student.id,
      studentId: student.studentId || existing.studentId || "",
      firstName: student.firstName || existing.firstName || "",
      lastName: student.lastName || existing.lastName || "",
      gender: student.gender || existing.gender || "",
      gradeLevel: student.gradeLevel || existing.gradeLevel || "",
      group: student.group || existing.group || "",
      count: existing.count ?? null,
      timeMs: existing.timeMs ?? null,
      status: existing.status || "recorded",
      note: existing.note || "",
      ...patch,
      recordedAt: Date.now(),
    };
  };

  // Count entry handlers
  const handleCountChange = (student, rawVal) => {
    setDirty(true);
    setSaveMessage("");
    const trimmed = String(rawVal);
    if (trimmed === "") {
      setResultsMap((prev) => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
      return;
    }
    const parsed = Number(trimmed);
    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        count: Number.isNaN(parsed) ? trimmed : parsed,
        status: "recorded",
      }),
    }));
  };

  const handleStepCount = (student, delta) => {
    const current = Number(resultsMap?.[student.id]?.count);
    const base = Number.isNaN(current) ? 0 : current;
    const nextVal = Math.max(0, base + delta);
    handleCountChange(student, String(nextVal));
  };

  const handleShoulderSideToggle = (student, side) => {
    const existing = resultsMap?.[student.id] || {};
    const prevLeft = Boolean(existing.leftPass);
    const prevRight = Boolean(existing.rightPass);
    const nextLeft = side === "L" ? !prevLeft : prevLeft;
    const nextRight = side === "R" ? !prevRight : prevRight;
    const score = (nextLeft ? 1 : 0) + (nextRight ? 1 : 0);
    setDirty(true);
    setSaveMessage("");
    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        leftPass: nextLeft,
        rightPass: nextRight,
        count: score,
        note: `L:${nextLeft ? "Y" : "N"} R:${nextRight ? "Y" : "N"}`,
        status: "recorded",
      }),
    }));
  };

  const handleSetStatus = (student, statusVal) => {
    setDirty(true);
    setSaveMessage("");
    const existing = resultsMap?.[student.id];
    if (existing?.status === statusVal) {
      // Toggle off back to clear
      setResultsMap((prev) => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
      return;
    }
    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        count: null,
        timeMs: null,
        status: statusVal,
      }),
    }));
  };

  // Stopwatch handlers (same proven pattern as xc-practice-pwa)
  const handleStartPause = () => {
    if (running) {
      setElapsedBeforePause((prev) => prev + Math.max(0, Date.now() - startTime));
      setRunning(false);
    } else {
      const t = Date.now();
      setStartTime(t);
      setNow(t);
      setRunning(true);
    }
  };

  const handleResetClock = () => {
    if (
      recordedCount > 0 &&
      !confirm(
        "Reset the stopwatch back to 00:00.0? (Already recorded student times will stay unless you clear them individually.)"
      )
    ) {
      return;
    }
    setRunning(false);
    setStartTime(null);
    setElapsedBeforePause(0);
  };

  const handleTapStudentTimer = (student) => {
    const existing = resultsMap?.[student.id];
    const hasTime = existing?.timeMs > 0;

    if (hasTime) {
      // Tap again to undo finish time
      setDirty(true);
      setSaveMessage("");
      setResultsMap((prev) => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
      return;
    }

    if (currentElapsedMs <= 0) {
      alert("Tap Start first to begin the timer.");
      return;
    }

    const capturedMs = Math.round(currentElapsedMs);
    setDirty(true);
    setSaveMessage("");
    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        timeMs: capturedMs,
        status: "recorded",
      }),
    }));
  };

  const openManualTimeEdit = (e, student) => {
    e.stopPropagation();
    const existingMs = resultsMap?.[student.id]?.timeMs;
    setManualEditStudent(student);
    setManualTimeDraft(existingMs > 0 ? formatDuration(existingMs) : "");
  };

  const saveManualTime = (e) => {
    e.preventDefault();
    if (!manualEditStudent) return;
    if (!manualTimeDraft.trim()) {
      setResultsMap((prev) => {
        const next = { ...prev };
        delete next[manualEditStudent.id];
        return next;
      });
      setDirty(true);
      setManualEditStudent(null);
      return;
    }
    const ms = parseTimeInputToMs(manualTimeDraft);
    if (!ms) {
      alert("Enter a valid time such as 7:45 or 7:45.2 (or seconds like 465).");
      return;
    }
    setResultsMap((prev) => ({
      ...prev,
      [manualEditStudent.id]: buildResultRecord(manualEditStudent, {
        timeMs: ms,
        status: "recorded",
      }),
    }));
    setDirty(true);
    setSaveMessage("");
    setManualEditStudent(null);
  };

  const handleSave = async (nextStatus = activity.status) => {
    setSaving(true);
    setSaveMessage("");
    try {
      await saveActivityResults(
        workspaceId,
        yearId,
        activity.id,
        {
          results: resultsMap,
          status: nextStatus,
        },
        demoMode
      );
      setDirty(false);
      setSaveMessage(
        nextStatus === "completed"
          ? "Activity saved & marked Completed!"
          : "Progress saved (synced locally & cloud)."
      );
    } catch (err) {
      alert("Could not save activity: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (
      dirty &&
      !confirm("You have unsaved changes. Leave without saving?")
    ) {
      return;
    }
    onBack();
  };

  const progressPct =
    activityStudents.length > 0
      ? Math.round((recordedCount / activityStudents.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1 bg-slate-50"
              >
                ← All Activities
              </button>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                Period {activity.period}
              </span>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-900">
                {activity.exerciseName}
              </span>
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                  isTimed
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {isTimed ? "Timed Event" : `Count (${activity.unit || "score"})`}
              </span>
              <span className="text-xs text-slate-500">{activity.date}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {activity.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("in_progress")}
              className="px-3.5 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white text-xs sm:text-sm font-bold"
            >
              {saving ? "Saving..." : dirty ? "Save Progress *" : "Save Progress"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave("completed")}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold"
            >
              Save &amp; Complete
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              <strong>{recordedCount}</strong> of{" "}
              <strong>{activityStudents.length}</strong> students recorded (
              {progressPct}%)
            </span>
            {saveMessage && (
              <span className="font-semibold text-emerald-700">
                {saveMessage}
              </span>
            )}
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* TIMED MODE: Stopwatch + Tap-Student-to-Stop Grid */}
      {isTimed && (
        <>
          <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-sky-300 font-bold">
                {activity.exerciseName} • Period {activity.period}
              </span>
              <span className="text-xs text-slate-300">
                {recordedCount} / {activityStudents.length} finished
              </span>
            </div>

            <div className="text-5xl sm:text-6xl font-mono font-bold tracking-tight text-center py-2">
              {formatDuration(currentElapsedMs)}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleStartPause}
                className={`py-3 rounded-xl font-bold text-sm sm:text-base transition ${
                  running
                    ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                    : "bg-emerald-600 hover:bg-emerald-500 text-white"
                }`}
              >
                {running
                  ? "Pause"
                  : elapsedBeforePause > 0
                  ? "Resume"
                  : "Start"}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(activity.status)}
                className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-sm sm:text-base"
              >
                {saving ? "Saving..." : "Save Times"}
              </button>

              <button
                type="button"
                onClick={handleResetClock}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm sm:text-base"
              >
                Reset Clock
              </button>
            </div>
          </div>

          {/* Filter & Tap Grid */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tap Each Student to Stop Their Timer ({displayedStudents.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Tap once to capture finish time • Tap again to undo • Use Edit to type a time manually
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter student..."
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium"
                >
                  <option value="unfinished">Unfinished First</option>
                  <option value="lastName">Last Name (A–Z)</option>
                  <option value="firstName">First Name (A–Z)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {displayedStudents.map((stu) => {
                const res = resultsMap?.[stu.id];
                const isAbsent = res?.status === "absent";
                const isExempt = res?.status === "exempt";
                const isFinished = res?.timeMs > 0;

                return (
                  <div
                    key={stu.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleTapStudentTimer(stu)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleTapStudentTimer(stu);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer select-none flex flex-col justify-between gap-2 ${
                      isFinished
                        ? "bg-emerald-700 border-emerald-800 text-white shadow"
                        : isAbsent || isExempt
                        ? "bg-slate-200 border-slate-300 text-slate-600"
                        : "bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-900 active:scale-[0.98]"
                    }`}
                  >
                    <div>
                      <div className="font-bold text-sm leading-tight truncate">
                        {stu.firstName} {stu.lastName}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          isFinished ? "text-emerald-100" : "text-slate-500"
                        }`}
                      >
                        {stu.studentId ? `#${stu.studentId}` : ""}
                        {stu.gradeLevel ? ` • Gr ${stu.gradeLevel}` : ""}
                        {stu.group ? ` • ${stu.group}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1">
                      <span className="font-mono text-sm font-bold">
                        {isFinished
                          ? formatDuration(res.timeMs)
                          : isAbsent
                          ? "Absent"
                          : isExempt
                          ? "Exempt"
                          : currentElapsedMs > 0
                          ? `${formatDuration(currentElapsedMs)}`
                          : "Ready"}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => openManualTimeEdit(e, stu)}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            isFinished
                              ? "bg-emerald-800 text-emerald-100 hover:bg-emerald-900"
                              : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetStatus(stu, "absent");
                          }}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            isAbsent
                              ? "bg-amber-600 text-white"
                              : isFinished
                              ? "bg-emerald-800/60 text-emerald-100"
                              : "bg-white border border-slate-300 text-slate-500 hover:bg-amber-50"
                          }`}
                        >
                          Abs
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* COUNT MODE: Student list with count input box next to each name */}
      {!isTimed && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Enter {activity.exerciseName} Scores ({displayedStudents.length})
              </h3>
              <p className="text-xs text-slate-500">
                {isShoulderStretch
                  ? "Enter 0 (Neither), 1 (One Side), or 2 (Both Sides), or tap L / R buttons."
                  : `Type each student's ${activity.unit || "count"} in the box next to their name. Press Enter to jump to the next student.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student..."
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
              />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value)}
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium"
              >
                <option value="lastName">Last Name (A–Z)</option>
                <option value="firstName">First Name (A–Z)</option>
                <option value="unfinished">Unrecorded First</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {displayedStudents.map((stu, idx) => {
              const res = resultsMap?.[stu.id];
              const isAbsent = res?.status === "absent";
              const isExempt = res?.status === "exempt";
              const countValue =
                res?.count !== null && res?.count !== undefined
                  ? String(res.count)
                  : "";

              return (
                <div
                  key={stu.id}
                  className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                    isAbsent || isExempt
                      ? "bg-slate-50 opacity-70"
                      : countValue !== ""
                      ? "bg-emerald-50/40"
                      : "bg-white"
                  }`}
                >
                  <div className="min-w-[180px] flex-1">
                    <div className="font-bold text-sm text-slate-900">
                      {stu.lastName}, {stu.firstName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {stu.studentId ? `ID: ${stu.studentId}` : "No ID"}
                      {stu.gradeLevel ? ` • Grade ${stu.gradeLevel}` : ""}
                      {stu.gender ? ` • ${stu.gender}` : ""}
                      {stu.group ? ` • ${stu.group}` : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isShoulderStretch && !isAbsent && !isExempt && (
                      <div className="flex items-center gap-1 mr-1">
                        <button
                          type="button"
                          onClick={() => handleShoulderSideToggle(stu, "L")}
                          className={`px-2 py-1.5 rounded-lg text-xs font-bold border ${
                            res?.leftPass
                              ? "bg-emerald-700 border-emerald-800 text-white"
                              : "bg-white border-slate-300 text-slate-600"
                          }`}
                        >
                          L {res?.leftPass ? "✓" : ""}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShoulderSideToggle(stu, "R")}
                          className={`px-2 py-1.5 rounded-lg text-xs font-bold border ${
                            res?.rightPass
                              ? "bg-emerald-700 border-emerald-800 text-white"
                              : "bg-white border-slate-300 text-slate-600"
                          }`}
                        >
                          R {res?.rightPass ? "✓" : ""}
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isAbsent || isExempt}
                        onClick={() => handleStepCount(stu, -1)}
                        className="w-8 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700"
                        aria-label={`Decrease count for ${stu.firstName}`}
                      >
                        −
                      </button>
                      <input
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="number"
                        step="any"
                        min="0"
                        inputMode="decimal"
                        disabled={isAbsent || isExempt}
                        value={isAbsent || isExempt ? "" : countValue}
                        onChange={(e) => handleCountChange(stu, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const nextInput = inputRefs.current[idx + 1];
                            if (nextInput) nextInput.focus();
                          }
                        }}
                        placeholder={
                          isAbsent
                            ? "Absent"
                            : isExempt
                            ? "Exempt"
                            : activity.unit || "Count"
                        }
                        className="w-24 h-9 text-center font-mono font-bold text-sm border border-slate-300 rounded-lg px-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81] disabled:bg-slate-100"
                      />
                      <button
                        type="button"
                        disabled={isAbsent || isExempt}
                        onClick={() => handleStepCount(stu, 1)}
                        className="w-8 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700"
                        aria-label={`Increase count for ${stu.firstName}`}
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSetStatus(stu, "absent")}
                        className={`px-2 py-1.5 rounded-lg text-xs font-semibold border ${
                          isAbsent
                            ? "bg-amber-600 border-amber-700 text-white"
                            : "bg-white border-slate-300 text-slate-600 hover:bg-amber-50"
                        }`}
                      >
                        Absent
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetStatus(stu, "exempt")}
                        className={`px-2 py-1.5 rounded-lg text-xs font-semibold border ${
                          isExempt
                            ? "bg-slate-700 border-slate-800 text-white"
                            : "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        Exempt
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Manual Time Edit Modal */}
      {manualEditStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={saveManualTime}
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Edit Time — {manualEditStudent.firstName}{" "}
                {manualEditStudent.lastName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter MM:SS.t (e.g., 7:42.5) or leave blank to clear.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              value={manualTimeDraft}
              onChange={(e) => setManualTimeDraft(e.target.value)}
              placeholder="07:42.5"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-lg font-mono text-center font-bold"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualEditStudent(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
              >
                Save Time
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
