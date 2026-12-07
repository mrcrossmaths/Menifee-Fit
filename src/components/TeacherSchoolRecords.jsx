import { useMemo, useState } from "react";
import { updateWorkspace } from "../lib/dataStore";
import { DEFAULT_EXERCISES, generateId } from "../lib/defaults";
import { formatDuration, parseTimeInputToMs } from "../lib/formatters";
import {
  computeTeacherSchoolRecords,
  getWorkspaceHistoricalRecords,
} from "../lib/recordsUtils";

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  try {
    const [y, m, d] = String(isoDate).split("-").map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    return isoDate;
  } catch {
    return isoDate;
  }
}

function getBucketRecord(bucket, genderFilter) {
  if (!bucket) return null;
  if (!genderFilter || genderFilter === "ALL") {
    return bucket.overall || null;
  }
  return bucket.byGender?.[genderFilter] || null;
}

function isMatchingRecord(candidate, schoolBest) {
  if (!candidate || !schoolBest) return false;
  return (
    candidate.value !== null &&
    candidate.value !== undefined &&
    candidate.value === schoolBest.value
  );
}

function genderBadgeClasses(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "female") return "bg-rose-50 border-rose-200 text-rose-900";
  if (g === "male") return "bg-sky-50 border-sky-200 text-sky-900";
  return "bg-violet-50 border-violet-200 text-violet-900";
}

function genderAccentText(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "female") return "text-rose-700";
  if (g === "male") return "text-sky-700";
  return "text-violet-700";
}

export default function TeacherSchoolRecords({
  workspace,
  activeYear,
  students = [],
  activities = [],
  isSchoolPublicRecordsLive = false,
  publicRecordsPageUrl = "",
  togglingPublicRecords = false,
  onToggleSchoolPublicRecords,
  onOpenPublicRecords,
  demoMode = false,
}) {
  const [selectedExerciseId, setSelectedExerciseId] = useState("ALL");
  const [selectedTeacherUid, setSelectedTeacherUid] = useState("ALL");
  const [selectedPeriod, setSelectedPeriod] = useState("ALL");
  const [selectedGender, setSelectedGender] = useState("ALL");

  // Inline All-Time / Legacy School Record form state
  const [showLegacyForm, setShowLegacyForm] = useState(false);
  const [histExId, setHistExId] = useState("");
  const [histGender, setHistGender] = useState("Overall");
  const [histScoreInput, setHistScoreInput] = useState("");
  const [histYearLabel, setHistYearLabel] = useState("");
  const [histStudentName, setHistStudentName] = useState("");
  const [histNote, setHistNote] = useState("");
  const [savingHist, setSavingHist] = useState(false);
  const [histError, setHistError] = useState("");
  const [histSuccess, setHistSuccess] = useState("");
  const [copyToast, setCopyToast] = useState("");

  const workspaceExercises = useMemo(
    () =>
      Array.isArray(workspace?.exercises) && workspace.exercises.length > 0
        ? workspace.exercises
        : DEFAULT_EXERCISES,
    [workspace?.exercises]
  );

  const selectedHistExercise = useMemo(
    () =>
      workspaceExercises.find((e) => e.id === histExId) ||
      workspaceExercises[0] ||
      null,
    [workspaceExercises, histExId]
  );

  const recordsBoard = useMemo(
    () =>
      computeTeacherSchoolRecords({
        workspace,
        activeYear,
        students,
        activities,
      }),
    [workspace, activeYear, students, activities]
  );

  const exercises = useMemo(
    () => (Array.isArray(recordsBoard?.exercises) ? recordsBoard.exercises : []),
    [recordsBoard]
  );
  const teachers = useMemo(
    () => (Array.isArray(recordsBoard?.teachers) ? recordsBoard.teachers : []),
    [recordsBoard]
  );
  const periods = useMemo(
    () => (Array.isArray(recordsBoard?.periods) ? recordsBoard.periods : []),
    [recordsBoard]
  );
  const genders = useMemo(() => {
    const raw = Array.isArray(recordsBoard?.genders) ? recordsBoard.genders : [];
    const filtered = raw.filter((g) => g === "Female" || g === "Male");
    return filtered.length > 0 ? filtered : ["Female", "Male"];
  }, [recordsBoard]);

  const historicalRecords = useMemo(
    () =>
      [...getWorkspaceHistoricalRecords(workspace)].sort((a, b) => {
        const exCmp = String(a.exerciseName || "").localeCompare(
          String(b.exerciseName || "")
        );
        if (exCmp !== 0) return exCmp;
        return String(a.gender || "Overall").localeCompare(
          String(b.gender || "Overall")
        );
      }),
    [workspace]
  );

  const hasAnyRecordedScore = useMemo(
    () =>
      exercises.some((ex) =>
        Boolean(ex?.schoolRecord?.overall || ex?.allTimeRecord?.overall)
      ),
    [exercises]
  );

  const hasAnyLegacyRecord = useMemo(
    () =>
      exercises.some((ex) =>
        Boolean(
          ex?.legacyRecord?.overall ||
            Object.keys(ex?.legacyRecord?.byGender || {}).length > 0
        )
      ),
    [exercises]
  );

  const visibleExercises = useMemo(() => {
    if (selectedExerciseId === "ALL") return exercises;
    return exercises.filter((ex) => ex.id === selectedExerciseId);
  }, [exercises, selectedExerciseId]);

  const visiblePeriods = useMemo(() => {
    if (selectedPeriod === "ALL") return periods;
    return periods.filter((p) => String(p.number) === String(selectedPeriod));
  }, [periods, selectedPeriod]);

  const visibleTeachers = useMemo(() => {
    if (selectedTeacherUid === "ALL") return teachers;
    return teachers.filter((t) => t.uid === selectedTeacherUid);
  }, [teachers, selectedTeacherUid]);

  const visibleGenders = useMemo(() => {
    if (selectedGender === "ALL") return genders;
    return genders.filter((g) => g === selectedGender);
  }, [genders, selectedGender]);

  const selectedTeacherObj =
    selectedTeacherUid !== "ALL"
      ? teachers.find((t) => t.uid === selectedTeacherUid) || null
      : null;

  const directSchoolPublicUrl = workspace?.id
    ? `${publicRecordsPageUrl}?school=${encodeURIComponent(workspace.id)}`
    : publicRecordsPageUrl;

  const handleCopyPublicLink = () => {
    navigator.clipboard?.writeText(directSchoolPublicUrl);
    setCopyToast("Copied public /records link for your school!");
    setTimeout(() => setCopyToast(""), 3000);
  };

  const handleAddHistoricalRecord = async (e) => {
    e.preventDefault();
    setHistError("");
    setHistSuccess("");
    if (!workspace?.id || !selectedHistExercise) return;

    const rawScore = String(histScoreInput || "").trim();
    if (!rawScore) {
      setHistError("Enter the historical record score or time.");
      return;
    }

    const isTimed = selectedHistExercise.defaultType === "time";
    let numericValue = null;
    let display = "";

    if (isTimed) {
      const ms = parseTimeInputToMs(rawScore);
      if (!ms || ms <= 0) {
        setHistError('Enter a valid time in mm:ss or mm:ss.d format (e.g., "5:41.2").');
        return;
      }
      numericValue = ms;
      display = formatDuration(ms);
    } else {
      const parsedNum = Number(rawScore.replace(/[^0-9.-]/g, ""));
      if (!Number.isFinite(parsedNum) || parsedNum < 0) {
        setHistError("Enter a valid numeric score (e.g., 85).");
        return;
      }
      numericValue = parsedNum;
      display = selectedHistExercise.unit
        ? `${parsedNum} ${selectedHistExercise.unit}`
        : String(parsedNum);
    }

    const existingList = getWorkspaceHistoricalRecords(workspace);
    if (existingList.length >= 200) {
      setHistError("Maximum of 200 legacy records reached. Delete an older entry first.");
      return;
    }

    const cleanYear = String(histYearLabel || "").trim().slice(0, 32) || "Legacy";
    const cleanNote = String(histNote || "").trim().slice(0, 60);
    const cleanStudentName = String(histStudentName || "").trim().slice(0, 100);

    const nextEntry = {
      id: generateId("hrec"),
      exerciseId: selectedHistExercise.id,
      exerciseName: selectedHistExercise.name,
      activityType: isTimed ? "time" : "count",
      unit: selectedHistExercise.unit || (isTimed ? "time" : ""),
      gender: histGender || "Overall",
      value: numericValue,
      display,
      yearLabel: cleanYear,
      note: cleanNote,
      ...(cleanStudentName ? { studentName: cleanStudentName } : {}),
      createdAt: Date.now(),
    };

    setSavingHist(true);
    try {
      await updateWorkspace(
        workspace.id,
        { historicalRecords: [...existingList, nextEntry] },
        demoMode
      );
      setHistScoreInput("");
      setHistYearLabel("");
      setHistStudentName("");
      setHistNote("");
      setHistSuccess(
        `Saved ${selectedHistExercise.name} (${histGender}) All-Time Record: ${display} (${cleanYear}).`
      );
    } catch (err) {
      setHistError(err?.message || "Could not save legacy record.");
    } finally {
      setSavingHist(false);
    }
  };

  const handleDeleteHistoricalRecord = async (rec) => {
    if (
      !confirm(
        `Remove legacy record "${rec.exerciseName} (${rec.gender || "Overall"}): ${rec.display}"?`
      )
    ) {
      return;
    }
    try {
      const nextList = getWorkspaceHistoricalRecords(workspace).filter(
        (item) => item.id !== rec.id
      );
      await updateWorkspace(
        workspace.id,
        { historicalRecords: nextList },
        demoMode
      );
    } catch (err) {
      alert("Could not remove legacy record: " + (err?.message || err));
    }
  };

  if (!activeYear) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create or select a School Year first to view School Records.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Teacher Header & Public Board Controls */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">
                🏆 School PE Records — Teacher View
              </h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900">
                Shows Student Names (Teachers Only)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              View All-Time and {activeYear.label} school records with student record-holders by exercise, gender, period (1–6), and teacher. On the public{" "}
              <span className="font-mono">/records</span> board, all student names are automatically hidden.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLegacyForm((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition"
            >
              {showLegacyForm
                ? "Hide Legacy Records Editor"
                : "+ Add / Manage All-Time Records"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold no-print"
            >
              Print Records
            </button>
          </div>
        </div>

        {/* Public Anonymous Board Status Strip */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs no-print ${
            isSchoolPublicRecordsLive
              ? "bg-emerald-50 border-emerald-200 text-emerald-950"
              : "bg-slate-50 border-slate-200 text-slate-700"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                isSchoolPublicRecordsLive ? "bg-emerald-600" : "bg-slate-400"
              }`}
            />
            <span>
              <strong>Public Anonymous Records Board:</strong>{" "}
              {isSchoolPublicRecordsLive
                ? "LIVE on /records (open public access — displays exercise, reps/time, school & period only; zero student names)."
                : "Private (not listed on the public /records page yet)."}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {isSchoolPublicRecordsLive && (
              <>
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-900 font-bold hover:bg-emerald-100"
                >
                  Copy Public Link
                </button>
                {onOpenPublicRecords && (
                  <button
                    type="button"
                    onClick={onOpenPublicRecords}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-100"
                  >
                    Preview Public Board →
                  </button>
                )}
              </>
            )}
            {onToggleSchoolPublicRecords && (
              <button
                type="button"
                disabled={togglingPublicRecords}
                onClick={() =>
                  onToggleSchoolPublicRecords(!isSchoolPublicRecordsLive)
                }
                className={`px-3 py-1 rounded-lg font-bold disabled:opacity-50 ${
                  isSchoolPublicRecordsLive
                    ? "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                    : "bg-emerald-700 hover:bg-emerald-800 text-white"
                }`}
              >
                {togglingPublicRecords
                  ? "Updating..."
                  : isSchoolPublicRecordsLive
                  ? "Make Private"
                  : "Publish to Public /records"}
              </button>
            )}
          </div>
        </div>

        {copyToast && (
          <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
            ✓ {copyToast}
          </div>
        )}
      </div>

      {/* Collapsible All-Time / Legacy Records Manager */}
      {showLegacyForm && (
        <div className="bg-white rounded-2xl shadow-sm border border-amber-200 p-5 space-y-4 no-print">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Add or Manage All-Time / Legacy School Records
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter past school records from old binders or spreadsheets. You may optionally enter the student&apos;s name for your private teacher view—<strong>student names are automatically stripped</strong> from the public{" "}
                <span className="font-mono">/records</span> board.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleAddHistoricalRecord}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-xl p-3.5"
          >
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exercise *
              </label>
              <select
                value={selectedHistExercise?.id || ""}
                onChange={(e) => {
                  setHistExId(e.target.value);
                  setHistError("");
                }}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
              >
                {workspaceExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.defaultType === "time" ? "Time" : ex.unit || "Count"})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Division *
              </label>
              <select
                value={histGender}
                onChange={(e) => setHistGender(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
              >
                <option value="Overall">Overall</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {selectedHistExercise?.defaultType === "time"
                  ? "Record Time *"
                  : "Record Score *"}
              </label>
              <input
                type="text"
                required
                value={histScoreInput}
                onChange={(e) => setHistScoreInput(e.target.value)}
                placeholder={
                  selectedHistExercise?.defaultType === "time"
                    ? "e.g., 5:41.2"
                    : "e.g., 85"
                }
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                School Year
              </label>
              <input
                type="text"
                value={histYearLabel}
                onChange={(e) => setHistYearLabel(e.target.value)}
                placeholder="e.g., 2022-2023"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Student Name (Teacher-Only)
              </label>
              <input
                type="text"
                maxLength={100}
                value={histStudentName}
                onChange={(e) => setHistStudentName(e.target.value)}
                placeholder="Hidden from public /records"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
              />
            </div>

            <div className="sm:col-span-9">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Public Note (Optional — No Student Names, e.g., 8th Grade)
              </label>
              <input
                type="text"
                maxLength={60}
                value={histNote}
                onChange={(e) => setHistNote(e.target.value)}
                placeholder="e.g., 8th Grade"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={savingHist}
                className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs"
              >
                {savingHist ? "Saving..." : "+ Save Legacy Record"}
              </button>
            </div>
          </form>

          {histError && (
            <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2">
              {histError}
            </div>
          )}
          {histSuccess && (
            <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3.5 py-2 font-semibold">
              ✓ {histSuccess}
            </div>
          )}

          {historicalRecords.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 px-3">Exercise</th>
                    <th className="py-2 px-3">Division</th>
                    <th className="py-2 px-3">Record Mark</th>
                    <th className="py-2 px-3">Holder (Teacher-Only)</th>
                    <th className="py-2 px-3">Year</th>
                    <th className="py-2 px-3">Note</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historicalRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/60">
                      <td className="py-2 px-3 font-bold text-slate-900">
                        {rec.exerciseName}
                      </td>
                      <td className="py-2 px-3">{rec.gender || "Overall"}</td>
                      <td className="py-2 px-3 font-mono font-extrabold text-amber-900">
                        {rec.display}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">
                        {rec.studentName || "—"}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {rec.yearLabel || "Legacy"}
                      </td>
                      <td className="py-2 px-3 text-slate-500">
                        {rec.note || "—"}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHistoricalRecord(rec)}
                          className="text-xs text-red-600 hover:underline font-semibold"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Section 1: Overall & All-Time School Records Cards (WITH Student Names) */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            Overall &amp; All-Time School Records
          </h3>
          <p className="text-xs text-slate-500">
            Top marks across all PE teachers and periods at {workspace?.name || "your school"}, showing record-holding students.
          </p>
        </div>

        {!hasAnyRecordedScore ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
            No scores recorded yet for {activeYear.label}. Record an activity or add legacy All-Time Records above to populate your School Records board.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {exercises.map((ex) => {
              const isTimed = ex.activityType === "time";
              const overallRec = ex.schoolRecord?.overall || null;
              const allTimeOverall = ex.allTimeRecord?.overall || overallRec;
              const hasLegacyForEx = Boolean(
                ex.legacyRecord?.overall ||
                  Object.keys(ex.legacyRecord?.byGender || {}).length > 0
              );
              const showSeparateCurrentYear =
                hasLegacyForEx &&
                allTimeOverall?.isLegacy &&
                overallRec &&
                overallRec.value !== allTimeOverall.value;

              return (
                <div
                  key={ex.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col"
                >
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80">
                    <h4 className="font-extrabold text-sm text-slate-900 truncate">
                      {ex.name}
                    </h4>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 shrink-0">
                      {isTimed ? "Fastest Time" : "Highest Score"}
                    </span>
                  </div>

                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 space-y-1 ${
                          allTimeOverall?.brokeLegacyRecord
                            ? "bg-emerald-50/90 border-emerald-300"
                            : "bg-amber-50/80 border-amber-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={`text-[10px] font-bold uppercase tracking-wider flex flex-wrap items-center gap-1.5 ${
                              allTimeOverall?.brokeLegacyRecord
                                ? "text-emerald-800"
                                : "text-amber-800"
                            }`}
                          >
                            <span>
                              {hasAnyLegacyRecord || hasLegacyForEx
                                ? "🏆 All-Time Record"
                                : "★ School Record"}
                            </span>
                            {allTimeOverall?.brokeLegacyRecord && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-700 text-white text-[9px] font-extrabold">
                                NEW!
                              </span>
                            )}
                          </div>
                          {allTimeOverall?.isLegacy && allTimeOverall?.yearLabel ? (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200/90 text-amber-950">
                              {allTimeOverall.yearLabel}
                            </span>
                          ) : (
                            allTimeOverall?.date && (
                              <span className="text-[10px] font-medium text-amber-900/80">
                                {formatShortDate(allTimeOverall.date)}
                              </span>
                            )
                          )}
                        </div>

                        <div className="text-2xl font-extrabold text-slate-950 tracking-tight">
                          {allTimeOverall ? allTimeOverall.display : "—"}
                        </div>

                        {allTimeOverall && (
                          <div className="text-xs font-bold text-slate-800">
                            {allTimeOverall.studentName ? (
                              <span>{allTimeOverall.studentName}</span>
                            ) : allTimeOverall.isLegacy ? (
                              <span className="text-slate-500 font-medium italic">
                                Legacy record (no holder name entered)
                              </span>
                            ) : null}
                            {!allTimeOverall.isLegacy && (
                              <span className="text-[11px] font-normal text-slate-600">
                                {allTimeOverall.gradeLevel
                                  ? ` • Gr ${allTimeOverall.gradeLevel}`
                                  : ""}
                                {allTimeOverall.period
                                  ? ` • P${allTimeOverall.period}`
                                  : ""}
                                {allTimeOverall.teacherName
                                  ? ` • ${allTimeOverall.teacherName}`
                                  : ""}
                              </span>
                            )}
                            {allTimeOverall.isLegacy && allTimeOverall.note && (
                              <span className="text-[11px] font-normal text-slate-600">
                                {allTimeOverall.studentName ? " • " : ""}
                                {allTimeOverall.note}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {showSeparateCurrentYear && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-600">
                              This Year ({activeYear.label}):
                            </span>
                            <span className="font-extrabold text-slate-900">
                              {overallRec.display}
                            </span>
                          </div>
                          {overallRec.studentName && (
                            <div className="text-slate-700 font-semibold truncate">
                              {overallRec.studentName}
                              {overallRec.period ? ` • P${overallRec.period}` : ""}
                              {overallRec.teacherName
                                ? ` • ${overallRec.teacherName}`
                                : ""}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* By Gender Tiles (WITH Student Names) */}
                    <div className="grid grid-cols-2 gap-2">
                      {genders.map((g) => {
                        const gCurr = ex.schoolRecord?.byGender?.[g] || null;
                        const gAllTime =
                          ex.allTimeRecord?.byGender?.[g] || gCurr;
                        const showGenderThisYear =
                          gAllTime?.isLegacy &&
                          gCurr &&
                          gCurr.value !== gAllTime.value;
                        return (
                          <div
                            key={g}
                            className={`rounded-xl border px-3 py-2 space-y-0.5 ${genderBadgeClasses(
                              g
                            )}`}
                          >
                            <div
                              className={`text-[10px] font-bold uppercase tracking-wider flex items-center justify-between ${genderAccentText(
                                g
                              )}`}
                            >
                              <span>{g}</span>
                              {gAllTime?.brokeLegacyRecord && (
                                <span className="text-[9px] font-extrabold text-emerald-700">
                                  ★ NEW
                                </span>
                              )}
                            </div>
                            <div className="text-base font-extrabold">
                              {gAllTime ? gAllTime.display : "—"}
                            </div>
                            {gAllTime?.studentName && (
                              <div className="text-[11px] font-bold truncate">
                                {gAllTime.studentName}
                              </div>
                            )}
                            <div className="text-[10px] opacity-75 truncate">
                              {gAllTime?.isLegacy && gAllTime?.yearLabel
                                ? `All-Time (${gAllTime.yearLabel})`
                                : [
                                    gAllTime?.period ? `P${gAllTime.period}` : "",
                                    gAllTime?.date
                                      ? formatShortDate(gAllTime.date)
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" • ")}
                            </div>
                            {showGenderThisYear && (
                              <div className="text-[10px] opacity-90 mt-0.5 pt-1 border-t border-current/15 truncate">
                                This Yr: <strong>{gCurr.display}</strong>
                                {gCurr.studentName ? ` (${gCurr.studentName})` : ""}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Filters for Detailed Breakdown by Period & Teacher */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Records by Teacher, Period &amp; Gender ({activeYear.label})
            </h3>
            <p className="text-xs text-slate-500">
              Filter by exercise, PE teacher, period (1–6), or gender—with student names shown in every cell.
            </p>
          </div>
          {(selectedExerciseId !== "ALL" ||
            selectedTeacherUid !== "ALL" ||
            selectedPeriod !== "ALL" ||
            selectedGender !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSelectedExerciseId("ALL");
                setSelectedTeacherUid("ALL");
                setSelectedPeriod("ALL");
                setSelectedGender("ALL");
              }}
              className="text-xs font-bold text-sky-700 hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Activity
            </label>
            <select
              value={selectedExerciseId}
              onChange={(e) => setSelectedExerciseId(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Activities ({exercises.length})</option>
              {exercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Teacher
            </label>
            <select
              value={selectedTeacherUid}
              onChange={(e) => setSelectedTeacherUid(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Teachers (School-Wide)</option>
              {teachers.map((t) => (
                <option key={t.uid} value={t.uid}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Period
            </label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Periods (1–6)</option>
              {periods.map((p) => (
                <option key={p.number} value={String(p.number)}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Gender
            </label>
            <select
              value={selectedGender}
              onChange={(e) => setSelectedGender(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Genders (Side-by-Side)</option>
              {genders.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Section 3: Detailed Tables by Period & Teacher (WITH Student Names) */}
      <div className="space-y-5">
        {visibleExercises.map((ex) => {
          const schoolOverallBest = ex.schoolRecord?.overall || null;
          const periodSource =
            selectedTeacherUid !== "ALL"
              ? ex.byTeacher?.[selectedTeacherUid]?.byPeriod || {}
              : ex.byPeriod || {};

          return (
            <div
              key={ex.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-extrabold text-slate-900">
                    {ex.name}
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    ({ex.activityType === "time" ? "Timed" : ex.unit || "Count"})
                  </span>
                </div>
                <div className="text-xs">
                  {(() => {
                    const topRec = getBucketRecord(ex.schoolRecord, selectedGender);
                    return (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold">
                        {activeYear.label} Best: {topRec?.display || "—"}
                        {topRec?.studentName ? ` — ${topRec.studentName}` : ""}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-5">
                {/* Table A: Records by Period */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {selectedTeacherObj
                      ? `${selectedTeacherObj.name} — Records by Period`
                      : "School-Wide Records by Period"}
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                          <th className="py-2.5 px-3.5 font-bold">Period</th>
                          {selectedGender === "ALL" && (
                            <th className="py-2.5 px-3.5 font-bold">
                              Overall Record
                            </th>
                          )}
                          {visibleGenders.map((g) => (
                            <th
                              key={g}
                              className={`py-2.5 px-3.5 font-bold ${genderAccentText(
                                g
                              )}`}
                            >
                              {g} Record
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visiblePeriods.map((p) => {
                          const bucket = periodSource[String(p.number)] || null;
                          const pOverall = bucket?.overall || null;
                          const isSchoolOverall = isMatchingRecord(
                            pOverall,
                            schoolOverallBest
                          );

                          return (
                            <tr key={p.number} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap">
                                {p.label}
                              </td>
                              {selectedGender === "ALL" && (
                                <td className="py-2.5 px-3.5 whitespace-nowrap">
                                  {pOverall ? (
                                    <div>
                                      <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
                                        <span>{pOverall.display}</span>
                                        {isSchoolOverall && (
                                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                            ★ School
                                          </span>
                                        )}
                                      </span>
                                      {pOverall.studentName && (
                                        <div className="text-[11px] font-semibold text-slate-600">
                                          {pOverall.studentName}
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              )}
                              {visibleGenders.map((g) => {
                                const gRec = bucket?.byGender?.[g] || null;
                                const isGenderBest = isMatchingRecord(
                                  gRec,
                                  ex.schoolRecord?.byGender?.[g]
                                );
                                return (
                                  <td
                                    key={g}
                                    className="py-2.5 px-3.5 whitespace-nowrap"
                                  >
                                    {gRec ? (
                                      <div>
                                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                                          <span>{gRec.display}</span>
                                          {isGenderBest && (
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                              ★ School
                                            </span>
                                          )}
                                        </span>
                                        {gRec.studentName && (
                                          <div className="text-[11px] font-semibold text-slate-600">
                                            {gRec.studentName}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Table B: Records by Teacher */}
                {visibleTeachers.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Records by PE Teacher
                    </div>
                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                            <th className="py-2.5 px-3.5 font-bold">Teacher</th>
                            {selectedGender === "ALL" && (
                              <th className="py-2.5 px-3.5 font-bold">
                                Overall Record
                              </th>
                            )}
                            {visibleGenders.map((g) => (
                              <th
                                key={g}
                                className={`py-2.5 px-3.5 font-bold ${genderAccentText(
                                  g
                                )}`}
                              >
                                {g} Record
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleTeachers.map((t) => {
                            const tBucket =
                              selectedPeriod !== "ALL"
                                ? ex.byTeacher?.[t.uid]?.byPeriod?.[
                                    String(selectedPeriod)
                                  ] || null
                                : ex.byTeacher?.[t.uid] || null;
                            const tOverall = tBucket?.overall || null;
                            const isSchoolOverall = isMatchingRecord(
                              tOverall,
                              schoolOverallBest
                            );
                            return (
                              <tr key={t.uid} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap">
                                  {t.name}
                                </td>
                                {selectedGender === "ALL" && (
                                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                                    {tOverall ? (
                                      <div>
                                        <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
                                          <span>{tOverall.display}</span>
                                          {isSchoolOverall && (
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                              ★ School
                                            </span>
                                          )}
                                        </span>
                                        {tOverall.studentName && (
                                          <div className="text-[11px] font-semibold text-slate-600">
                                            {tOverall.studentName}
                                            {tOverall.period
                                              ? ` • P${tOverall.period}`
                                              : ""}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                )}
                                {visibleGenders.map((g) => {
                                  const gRec = tBucket?.byGender?.[g] || null;
                                  const isGenderBest = isMatchingRecord(
                                    gRec,
                                    ex.schoolRecord?.byGender?.[g]
                                  );
                                  return (
                                    <td
                                      key={g}
                                      className="py-2.5 px-3.5 whitespace-nowrap"
                                    >
                                      {gRec ? (
                                        <div>
                                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                                            <span>{gRec.display}</span>
                                            {isGenderBest && (
                                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                                ★ School
                                              </span>
                                            )}
                                          </span>
                                          {gRec.studentName && (
                                            <div className="text-[11px] font-semibold text-slate-600">
                                              {gRec.studentName}
                                              {gRec.period
                                                ? ` • P${gRec.period}`
                                                : ""}
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-slate-400">—</span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
