import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveActivityResults } from "../lib/dataStore";
import { normalizeActivityType } from "../lib/defaults";
import {
  formatDuration,
  normalizeGender,
  parseTimeInputToMs,
} from "../lib/formatters";
import {
  normalizeSplitDefinitions,
  recordNextSplit,
  undoLastSplit,
} from "../lib/splitHelpers";
import SplitEditorModal from "./SplitEditorModal";
import SplitRunnerList from "./SplitRunnerList";

function getDefaultSortMode(act) {
  const isTimedActivity =
    normalizeActivityType(act?.activityType, act) === "time";
  if (!isTimedActivity) return "lastName";
  // Split activities default to a stable last-name order for line-by-line tap
  return normalizeSplitDefinitions(act?.splitDefinitions).length > 0
    ? "lastName"
    : "unfinished";
}

export default function ActivityRunner({
  workspaceId,
  yearId,
  activity,
  periodStudents = [],
  onBack,
  onEditActivity,
  demoMode = false,
}) {
  const resolvedActivityType = normalizeActivityType(
    activity?.activityType,
    activity
  );
  const isTimed = resolvedActivityType === "time";
  const isShoulderStretch = resolvedActivityType === "count_yn";
  const isTrunkLift = resolvedActivityType === "count_1_9";

  // Laps / splits (timed activities only — e.g., Mile Run, sprints, XC races)
  const splitDefinitions = useMemo(
    () => normalizeSplitDefinitions(activity?.splitDefinitions),
    [activity?.splitDefinitions]
  );
  const hasSplits = isTimed && splitDefinitions.length > 0;

  // Local editable results map keyed by studentDocId
  const [resultsMap, setResultsMap] = useState(() => ({
    ...activity?.results,
  }));
  const [activityStatus, setActivityStatus] = useState(
    activity?.status || "in_progress"
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  // Stopwatch state (for timed events)
  const [running, setRunning] = useState(false);
  const [startTime, setStartTime] = useState(null);
  const [elapsedBeforePause, setElapsedBeforePause] = useState(0);
  const [now, setNow] = useState(Date.now());

  // Filters & manual time edit modal
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState(() => getDefaultSortMode(activity));
  const [manualEditStudent, setManualEditStudent] = useState(null);
  const [manualTimeDraft, setManualTimeDraft] = useState("");
  const [manualSplitStudent, setManualSplitStudent] = useState(null);

  const inputRefs = useRef({});
  const pointerStartRef = useRef(null);
  const didDragScrollRef = useRef(false);
  const saveTimerRef = useRef(null);
  const latestResultsRef = useRef(resultsMap);
  const latestDirtyRef = useRef(dirty);
  const latestStatusRef = useRef(activityStatus);

  useEffect(() => {
    latestResultsRef.current = resultsMap;
  }, [resultsMap]);

  useEffect(() => {
    latestDirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    latestStatusRef.current = activityStatus;
  }, [activityStatus]);

  const flushSave = useCallback(
    async (overrideResults = null, overrideStatus = null) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const resultsToSave = overrideResults ?? latestResultsRef.current;
      const statusToSave = overrideStatus ?? latestStatusRef.current;

      setSaving(true);
      setSaveError("");
      try {
        await saveActivityResults(
          workspaceId,
          yearId,
          activity.id,
          {
            results: resultsToSave,
            status: statusToSave,
          },
          demoMode
        );
        // Only clear dirty if no newer edits arrived while awaiting save
        if (latestResultsRef.current === resultsToSave) {
          setDirty(false);
        }
        setSaveMessage("");
      } catch (err) {
        console.error("Auto-save failed:", err);
        setSaveError("Auto-save failed — retrying");
      } finally {
        setSaving(false);
      }
    },
    [workspaceId, yearId, activity.id, demoMode]
  );

  // Sync if activity ID changes
  useEffect(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setResultsMap({ ...activity?.results });
    setActivityStatus(activity?.status || "in_progress");
    setDirty(false);
    setSaveError("");
    setSaveMessage("");
    setRunning(false);
    setStartTime(null);
    setElapsedBeforePause(0);
    setManualEditStudent(null);
    setManualSplitStudent(null);
    setSortMode(getDefaultSortMode(activity));
  }, [activity?.id]);

  // Debounced auto-save (1.5s after last tap or keystroke)
  useEffect(() => {
    if (!dirty) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      flushSave();
    }, 1500);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [dirty, resultsMap, flushSave]);

  // Flush any pending unsaved changes on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (latestDirtyRef.current) {
        saveActivityResults(
          workspaceId,
          yearId,
          activity.id,
          {
            results: latestResultsRef.current,
            status: latestStatusRef.current,
          },
          demoMode
        ).catch(() => {});
      }
    };
  }, [workspaceId, yearId, activity.id, demoMode]);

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
        s.group || ""
      }`.toLowerCase();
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
      firstName: student.firstName || existing.firstName || "",
      lastName: student.lastName || existing.lastName || "",
      gender: student.gender || existing.gender || "",
      gradeLevel: student.gradeLevel || existing.gradeLevel || "",
      group: student.group || existing.group || "",
      count: existing.count ?? null,
      timeMs: existing.timeMs ?? null,
      status: existing.status || "recorded",
      note: existing.note || "",
      ...(Array.isArray(existing.splits) ? { splits: existing.splits } : {}),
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

  // Auto-default any unrecorded Shoulder Stretch students to Right Hand Over = Yes & Left Hand Over = Yes
  useEffect(() => {
    if (!isShoulderStretch || isTimed || activityStudents.length === 0) return;
    let addedAny = false;
    setResultsMap((prev) => {
      const next = { ...prev };
      activityStudents.forEach((stu) => {
        if (!next[stu.id]) {
          addedAny = true;
          next[stu.id] = {
            studentDocId: stu.id,
            firstName: stu.firstName || "",
            lastName: stu.lastName || "",
            gender: stu.gender || "",
            gradeLevel: stu.gradeLevel || "",
            group: stu.group || "",
            rightPass: true,
            leftPass: true,
            count: 2,
            timeMs: null,
            status: "recorded",
            note: "R:Y L:Y",
            recordedAt: Date.now(),
          };
        }
      });
      return addedAny ? next : prev;
    });
    if (addedAny) {
      setDirty(true);
    }
  }, [isShoulderStretch, isTimed, activityStudents]);

  const handleShoulderSideSet = (student, side, passBool) => {
    const existing = resultsMap?.[student.id] || {};
    const prevRight =
      typeof existing.rightPass === "boolean" ? existing.rightPass : true;
    const prevLeft =
      typeof existing.leftPass === "boolean" ? existing.leftPass : true;
    const nextRight = side === "R" ? Boolean(passBool) : prevRight;
    const nextLeft = side === "L" ? Boolean(passBool) : prevLeft;
    const score = (nextRight ? 1 : 0) + (nextLeft ? 1 : 0);
    setDirty(true);
    setSaveMessage("");
    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        rightPass: nextRight,
        leftPass: nextLeft,
        count: score,
        note: `R:${nextRight ? "Y" : "N"} L:${nextLeft ? "Y" : "N"}`,
        status: "recorded",
      }),
    }));
  };

  const handleTrunkLiftSelect = (student, num) => {
    const existing = resultsMap?.[student.id];
    const isSame =
      existing?.status === "recorded" && Number(existing?.count) === num;
    setDirty(true);
    setSaveMessage("");
    if (isSame) {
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
        count: num,
        note: num === 9 ? "Passing" : "",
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
        ...(hasSplits ? { splits: [] } : {}),
        status: statusVal,
      }),
    }));
  };

  // Stopwatch handlers: separate Start, Stop, and Reset Clock
  const handleStartClock = () => {
    if (running) return;
    const t = Date.now();
    setStartTime(t);
    setNow(t);
    setRunning(true);
  };

  const handleStopClock = () => {
    if (!running) return;
    setElapsedBeforePause((prev) => prev + Math.max(0, Date.now() - startTime));
    setRunning(false);
    if (latestDirtyRef.current) {
      flushSave();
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

  const handleGridPointerDown = (e) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    didDragScrollRef.current = false;
  };

  const handleGridPointerMove = (e) => {
    if (!pointerStartRef.current) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.x);
    const dy = Math.abs(e.clientY - pointerStartRef.current.y);
    if (dx > 8 || dy > 8) {
      didDragScrollRef.current = true;
    }
  };

  const handleTapStudentTimer = (student) => {
    if (didDragScrollRef.current) {
      didDragScrollRef.current = false;
      return;
    }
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
    const nextResults = {
      ...resultsMap,
      [student.id]: buildResultRecord(student, {
        timeMs: capturedMs,
        status: "recorded",
      }),
    };
    setDirty(true);
    setSaveMessage("");
    setResultsMap(nextResults);

    // Auto-stop the clock when ALL runners in the activity have been stopped (or marked absent/exempt)
    const allStopped =
      activityStudents.length > 0 &&
      activityStudents.every((s) => {
        const r = nextResults[s.id];
        return (
          r &&
          (Number(r.timeMs) > 0 ||
            r.status === "absent" ||
            r.status === "exempt")
        );
      });

    if (allStopped && running) {
      setElapsedBeforePause(capturedMs);
      setStartTime(null);
      setRunning(false);
      latestResultsRef.current = nextResults;
      flushSave(nextResults, latestStatusRef.current);
    }
  };

  // ---- Laps / splits (timed activities) ----
  const handleRecordSplit = (student) => {
    if (currentElapsedMs <= 0) {
      alert("Tap Start first to begin the timer.");
      return;
    }
    const existing = resultsMap?.[student.id];
    if (existing?.status === "absent" || existing?.status === "exempt") return;

    const patch = recordNextSplit(existing, splitDefinitions, currentElapsedMs);
    if (!patch) return;

    const nextResults = {
      ...resultsMap,
      [student.id]: buildResultRecord(student, {
        ...patch,
        status: "recorded",
      }),
    };
    setDirty(true);
    setSaveMessage("");
    setResultsMap(nextResults);

    // Auto-stop the clock once everyone has finished a split run (or is out)
    const allRecorded =
      activityStudents.length > 0 &&
      activityStudents.every((s) => {
        const r = nextResults[s.id];
        return (
          r &&
          (Number(r.timeMs) > 0 ||
            r.status === "absent" ||
            r.status === "exempt")
        );
      });

    if (allRecorded && running) {
      const stopMs = Math.round(currentElapsedMs);
      setElapsedBeforePause(stopMs);
      setStartTime(null);
      setRunning(false);
      latestResultsRef.current = nextResults;
      flushSave(nextResults, latestStatusRef.current);
    }
  };

  const handleUndoSplit = (student) => {
    const existing = resultsMap?.[student.id];
    if (!existing) return;
    const patch = undoLastSplit(existing, splitDefinitions);
    if (!patch) return;

    setDirty(true);
    setSaveMessage("");

    if (!Array.isArray(patch.splits) || patch.splits.length === 0) {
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
        ...patch,
        status: "recorded",
      }),
    }));
  };

  const openManualSplitEdit = (student) => {
    if (running) return;
    setManualSplitStudent(student);
  };

  const saveManualSplits = ({ splits, timeMs }) => {
    const student = manualSplitStudent;
    if (!student) return;
    setDirty(true);
    setSaveMessage("");

    if (!Array.isArray(splits) || splits.length === 0) {
      setResultsMap((prev) => {
        const next = { ...prev };
        delete next[student.id];
        return next;
      });
      setManualSplitStudent(null);
      return;
    }

    setResultsMap((prev) => ({
      ...prev,
      [student.id]: buildResultRecord(student, {
        splits,
        timeMs,
        status: "recorded",
      }),
    }));
    setManualSplitStudent(null);
  };

  const openManualTimeEdit = (e, student) => {
    e.stopPropagation();
    if (running) return;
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

  const handleToggleComplete = async () => {
    const nextStatus =
      activityStatus === "completed" ? "in_progress" : "completed";
    setActivityStatus(nextStatus);
    latestStatusRef.current = nextStatus;
    await flushSave(latestResultsRef.current, nextStatus);
  };

  const handleBack = async () => {
    if (latestDirtyRef.current) {
      await flushSave();
    }
    onBack();
  };

  const handleOpenFullEdit = async () => {
    if (latestDirtyRef.current) {
      await flushSave();
    }
    onEditActivity?.({
      ...activity,
      results: latestResultsRef.current,
      status: latestStatusRef.current,
    });
  };

  const progressPct =
    activityStudents.length > 0
      ? Math.round((recordedCount / activityStudents.length) * 100)
      : 0;

  return (
    <div className={isTimed ? "space-y-2" : "space-y-5"}>
      {/* Header Bar (compact for Timed mode so 50+ students fit on one iPad screen) */}
      <div
        className={`bg-white rounded-xl shadow-xs border border-slate-200 ${
          isTimed ? "px-3 py-2 space-y-1.5" : "rounded-2xl p-4 space-y-3"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg px-2 py-1 bg-slate-50 shrink-0"
            >
              ← Back
            </button>
            <h2
              className={`font-bold text-slate-900 truncate ${
                isTimed ? "text-sm" : "text-lg"
              }`}
            >
              {activity.title}
            </h2>
            {onEditActivity && (
              <button
                type="button"
                onClick={handleOpenFullEdit}
                title="Edit activity exercise, date, name, description, or students"
                className="text-[11px] font-semibold text-sky-700 hover:bg-sky-50 border border-sky-200 rounded-lg px-2 py-0.5 shrink-0"
              >
                Edit Activity
              </button>
            )}
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              P{activity.period}
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-900">
              {activity.exerciseName}
            </span>
            {!isTimed && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                Count ({activity.unit || "score"})
              </span>
            )}
            <span className="text-[11px] text-slate-500">{activity.date}</span>
            {saveMessage && (
              <span className="text-[11px] font-semibold text-emerald-700">
                • {saveMessage}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs text-slate-600 font-semibold">
              {recordedCount}/{activityStudents.length} ({progressPct}%)
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                saveError
                  ? "bg-red-100 text-red-700"
                  : saving || dirty
                  ? "bg-sky-100 text-sky-800"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {saveError
                ? "Retry Save"
                : saving || dirty
                ? "Saving..."
                : "Saved ✓"}
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={handleToggleComplete}
              className={`px-2.5 py-1.5 rounded-lg disabled:opacity-50 text-xs font-bold transition ${
                activityStatus === "completed"
                  ? "bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200"
                  : "bg-emerald-700 hover:bg-emerald-800 text-white"
              }`}
            >
              {activityStatus === "completed" ? "Completed ✓" : "Complete"}
            </button>
          </div>
        </div>

        {activity.description && (
          <p className="text-xs text-slate-600 leading-snug">
            {activity.description}
          </p>
        )}

        {/* Slim Progress Bar */}
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* TIMED MODE: Compact Sticky Stopwatch Bar + High-Density 50-Student iPad Grid */}
      {isTimed && (
        <>
          <div className="bg-slate-900 text-white rounded-xl px-3 py-2 shadow-md sticky top-1 z-20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="text-2xl sm:text-3xl font-mono font-extrabold tracking-tight tabular-nums">
                {formatDuration(currentElapsedMs)}
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  running
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-slate-700 text-slate-300"
                }`}
              >
                {running ? "Running" : "Stopped"} • {recordedCount}/
                {activityStudents.length}
              </span>
              {hasSplits && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200">
                  {splitDefinitions.length} laps / splits
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={running}
                onClick={handleStartClock}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm transition"
              >
                Start
              </button>

              <button
                type="button"
                disabled={!running}
                onClick={handleStopClock}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-xs sm:text-sm transition"
              >
                Stop
              </button>

              <button
                type="button"
                onClick={handleResetClock}
                className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-semibold text-xs sm:text-sm transition"
              >
                Reset Clock
              </button>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter..."
                className="w-24 sm:w-28 rounded-lg px-2 py-1 text-xs bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-sky-400"
              />

              <select
                aria-label="Sort students"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value)}
                className="rounded-lg px-2 py-1 text-xs bg-slate-800 border border-slate-700 text-white font-medium focus:outline-none"
              >
                <option value="unfinished">Unfinished First</option>
                <option value="lastName">Last (A–Z)</option>
                <option value="firstName">First (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Laps & Splits timer (one line per student) OR High-Density Tap-to-Stop Student Grid */}
          {hasSplits ? (
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-1.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 pt-1">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-slate-900">
                    Lap / Split Timer — tap each runner at every split
                  </h3>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Tap anywhere on a row to record that runner&apos;s next
                    split. Use ↶ Undo for a mistaken tap or ✎ Edit to type splits
                    in by hand.
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {splitDefinitions.length} splits • {displayedStudents.length}{" "}
                  runners
                </span>
              </div>
              <SplitRunnerList
                runners={displayedStudents}
                splitDefinitions={splitDefinitions}
                resultsMap={resultsMap}
                running={running}
                onRecordSplit={handleRecordSplit}
                onUndoSplit={handleUndoSplit}
                onEditSplits={openManualSplitEdit}
                onSetStatus={handleSetStatus}
              />
            </div>
          ) : (
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-1.5">
            <div
              onPointerDown={handleGridPointerDown}
              onPointerMove={handleGridPointerMove}
              onPointerUp={() => {
                pointerStartRef.current = null;
              }}
              onPointerCancel={() => {
                pointerStartRef.current = null;
                didDragScrollRef.current = false;
              }}
              className="runner-scroll-area max-h-[calc(100vh-155px)] overflow-y-auto pr-2.5"
            >
              {(() => {
                const renderRunnerCard = (stu) => {
                  const res = resultsMap?.[stu.id];
                  const isAbsent = res?.status === "absent";
                  const isExempt = res?.status === "exempt";
                  const isFinished = res?.timeMs > 0;
                  const normalizedGender = normalizeGender(stu.gender);
                  const genderCardClass =
                    normalizedGender === "Male"
                      ? "bg-sky-100 hover:bg-sky-200 border-sky-500 text-slate-900"
                      : normalizedGender === "Female"
                      ? "bg-rose-100 hover:bg-rose-200 border-rose-500 text-slate-900"
                      : "bg-slate-50 hover:bg-slate-100 border-slate-400 text-slate-900";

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
                      className={`px-2 py-1.5 rounded-lg border-2 text-left transition cursor-pointer select-none flex flex-col justify-between gap-1 active:scale-[0.98] ${
                        isFinished
                          ? "bg-emerald-700 border-emerald-900 text-white shadow-xs"
                          : isAbsent || isExempt
                          ? "bg-slate-200 border-slate-400 text-slate-600"
                          : genderCardClass
                      }`}
                    >
                      <div className="font-bold text-[17px] leading-tight truncate">
                        {stu.firstName} {stu.lastName}
                      </div>

                      <div className="flex items-center justify-between gap-1">
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => {
                            if (!running) e.stopPropagation();
                          }}
                        >
                          <button
                            type="button"
                            disabled={running}
                            onClick={(e) => openManualTimeEdit(e, stu)}
                            className={`text-[10px] leading-none px-1.5 py-1 rounded font-semibold ${
                              running
                                ? "opacity-25 cursor-not-allowed pointer-events-none"
                                : ""
                            } ${
                              isFinished
                                ? "bg-emerald-800 text-emerald-100 hover:bg-emerald-900"
                                : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={running}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (running) return;
                              handleSetStatus(stu, "absent");
                            }}
                            className={`text-[10px] leading-none px-1.5 py-1 rounded font-semibold ${
                              running
                                ? "opacity-25 cursor-not-allowed pointer-events-none"
                                : ""
                            } ${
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

                        {(isFinished || isAbsent || isExempt) && (
                          <span className="font-mono text-[15px] font-bold truncate">
                            {isFinished
                              ? formatDuration(res.timeMs)
                              : isAbsent
                              ? "Abs"
                              : "Ex"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                };

                const gridClasses =
                  "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5";

                if (sortMode !== "unfinished") {
                  return (
                    <div className={gridClasses}>
                      {displayedStudents.map(renderRunnerCard)}
                    </div>
                  );
                }

                const isStudentDone = (stu) => {
                  const r = resultsMap?.[stu.id];
                  return Boolean(
                    r &&
                      (Number(r.timeMs) > 0 ||
                        r.status === "absent" ||
                        r.status === "exempt")
                  );
                };

                const activeRunners = displayedStudents.filter(
                  (stu) => !isStudentDone(stu)
                );
                const finishedRunners = displayedStudents.filter((stu) =>
                  isStudentDone(stu)
                );

                return (
                  <div>
                    {activeRunners.length > 0 && (
                      <div className={gridClasses}>
                        {activeRunners.map(renderRunnerCard)}
                      </div>
                    )}

                    {finishedRunners.length > 0 && (
                      <div
                        className={
                          activeRunners.length > 0
                            ? "mt-10 pt-4 border-t-2 border-dashed border-slate-300 space-y-2"
                            : "space-y-2"
                        }
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                            Finished / Recorded ({finishedRunners.length})
                          </span>
                          <span className="text-[11px] text-slate-400">
                            Tap a finished runner to undo
                          </span>
                        </div>
                        <div className={gridClasses}>
                          {finishedRunners.map(renderRunnerCard)}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
          )}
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
                  ? "Right Hand Over (Y/N) and Left Hand Over (Y/N) — defaults to Yes for every student. Tap N for any student who did not touch."
                  : isTrunkLift
                  ? "Tap a score from 1–9 inches for each student (9 = Passing). Tap the active number again to clear."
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
                    <div className="font-bold text-[17px] text-slate-900 leading-snug">
                      {stu.lastName}, {stu.firstName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {[
                        stu.gradeLevel ? `Grade ${stu.gradeLevel}` : "",
                        normalizeGender(stu.gender) || "",
                        stu.group || "",
                      ]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isShoulderStretch ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        {(() => {
                          const rightYes =
                            typeof res?.rightPass === "boolean"
                              ? res.rightPass
                              : true;
                          const leftYes =
                            typeof res?.leftPass === "boolean"
                              ? res.leftPass
                              : true;
                          const disabledSide = isAbsent || isExempt;
                          return (
                            <>
                              {/* Right Hand Over (Y/N) */}
                              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                                <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                                  Right Hand Over:
                                </span>
                                <div className="inline-flex rounded-lg overflow-hidden border border-slate-300">
                                  <button
                                    type="button"
                                    disabled={disabledSide}
                                    onClick={() =>
                                      handleShoulderSideSet(stu, "R", true)
                                    }
                                    className={`px-2.5 py-1 text-xs font-extrabold transition disabled:opacity-40 ${
                                      !disabledSide && rightYes
                                        ? "bg-emerald-700 text-white"
                                        : "bg-white text-slate-600 hover:bg-emerald-50"
                                    }`}
                                  >
                                    Y
                                  </button>
                                  <button
                                    type="button"
                                    disabled={disabledSide}
                                    onClick={() =>
                                      handleShoulderSideSet(stu, "R", false)
                                    }
                                    className={`px-2.5 py-1 text-xs font-extrabold border-l border-slate-300 transition disabled:opacity-40 ${
                                      !disabledSide && !rightYes
                                        ? "bg-rose-600 text-white"
                                        : "bg-white text-slate-600 hover:bg-rose-50"
                                    }`}
                                  >
                                    N
                                  </button>
                                </div>
                              </div>

                              {/* Left Hand Over (Y/N) */}
                              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                                <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap">
                                  Left Hand Over:
                                </span>
                                <div className="inline-flex rounded-lg overflow-hidden border border-slate-300">
                                  <button
                                    type="button"
                                    disabled={disabledSide}
                                    onClick={() =>
                                      handleShoulderSideSet(stu, "L", true)
                                    }
                                    className={`px-2.5 py-1 text-xs font-extrabold transition disabled:opacity-40 ${
                                      !disabledSide && leftYes
                                        ? "bg-emerald-700 text-white"
                                        : "bg-white text-slate-600 hover:bg-emerald-50"
                                    }`}
                                  >
                                    Y
                                  </button>
                                  <button
                                    type="button"
                                    disabled={disabledSide}
                                    onClick={() =>
                                      handleShoulderSideSet(stu, "L", false)
                                    }
                                    className={`px-2.5 py-1 text-xs font-extrabold border-l border-slate-300 transition disabled:opacity-40 ${
                                      !disabledSide && !leftYes
                                        ? "bg-rose-600 text-white"
                                        : "bg-white text-slate-600 hover:bg-rose-50"
                                    }`}
                                  >
                                    N
                                  </button>
                                </div>
                              </div>

                              {!disabledSide && (
                                <span
                                  className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                                    rightYes && leftYes
                                      ? "bg-emerald-100 text-emerald-800"
                                      : rightYes || leftYes
                                      ? "bg-amber-100 text-amber-900"
                                      : "bg-rose-100 text-rose-800"
                                  }`}
                                >
                                  {rightYes && leftYes
                                    ? "Pass (2/2)"
                                    : rightYes || leftYes
                                    ? "1/2"
                                    : "0/2"}
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    ) : isTrunkLift ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                          const isSelected =
                            !isAbsent &&
                            !isExempt &&
                            res?.status === "recorded" &&
                            Number(res?.count) === num;
                          const isPassNum = num === 9;
                          return (
                            <button
                              key={num}
                              type="button"
                              disabled={isAbsent || isExempt}
                              onClick={() => handleTrunkLiftSelect(stu, num)}
                              className={`h-9 min-w-[36px] px-2 rounded-lg text-sm font-extrabold border transition disabled:opacity-40 ${
                                isSelected
                                  ? isPassNum
                                    ? "bg-emerald-700 border-emerald-800 text-white shadow-xs"
                                    : "bg-[#0f4c81] border-[#0f4c81] text-white shadow-xs"
                                  : isPassNum
                                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100"
                                  : "bg-white border-slate-300 text-slate-700 hover:bg-sky-50"
                              }`}
                            >
                              {num}
                              {isPassNum ? " ✓" : ""}
                            </button>
                          );
                        })}
                        {!isAbsent &&
                          !isExempt &&
                          res?.status === "recorded" &&
                          Number(res?.count) === 9 && (
                            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              Passing
                            </span>
                          )}
                      </div>
                    ) : (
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
                          className="w-24 h-10 text-center font-mono font-bold text-[17px] border border-slate-300 rounded-lg px-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81] disabled:bg-slate-100"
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
                    )}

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

      {/* Manual Lap / Split Edit Modal (timed activities with splits) */}
      {manualSplitStudent && (
        <SplitEditorModal
          student={manualSplitStudent}
          splitDefinitions={splitDefinitions}
          result={resultsMap?.[manualSplitStudent.id] || null}
          onSave={saveManualSplits}
          onClose={() => setManualSplitStudent(null)}
        />
      )}
    </div>
  );
}
