import { useMemo, useState } from "react";
import {
  createSchoolYear,
  updateSchoolYear,
  updateWorkspace,
} from "../lib/dataStore";
import {
  ACTIVITY_TYPE_OPTIONS,
  DEFAULT_EXERCISES,
  createDefaultPeriods,
  formatActivityTypeBadge,
  generateId,
  getDefaultUnitForActivityType,
  getSuggestedSchoolYearLabel,
  normalizeActivityType,
} from "../lib/defaults";
import { formatDuration, parseTimeInputToMs } from "../lib/formatters";
import {
  getWorkspaceHistoricalRecords,
  isExerciseIncludedInRecords,
} from "../lib/recordsUtils";
import HistoricalScoreImporter from "./HistoricalScoreImporter";
import SchoolSettingsPanel from "./SchoolSettingsPanel";

export default function ExercisesAndYearsManager({
  workspace,
  schoolYears = [],
  activeYearId,
  onSelectYear,
  currentTeacherUid = "",
  currentTeacherName = "",
  demoMode = false,
}) {
  // Add Exercise form state
  const [exName, setExName] = useState("");
  const [exDefaultType, setExDefaultType] = useState("count");
  const [exUnit, setExUnit] = useState("reps");
  const [exDescription, setExDescription] = useState("");
  const [exIncludeInRecords, setExIncludeInRecords] = useState(true);
  const [togglingRecordsExId, setTogglingRecordsExId] = useState("");
  const [savingExercise, setSavingExercise] = useState(false);

  // Add School Year form state
  const [newYearLabel, setNewYearLabel] = useState(() => {
    const existingLabels = new Set(schoolYears.map((y) => y.label));
    const suggested = getSuggestedSchoolYearLabel();
    if (!existingLabels.has(suggested)) return suggested;
    const baseStart = parseInt(suggested.split("-")[0], 10) || new Date().getFullYear();
    return `${baseStart + 1}-${baseStart + 2}`;
  });
  const [newYearName, setNewYearName] = useState("");
  const [savingYear, setSavingYear] = useState(false);

  // All-Time / Legacy School Record form state (zero-PII)
  const [histExId, setHistExId] = useState("");
  const [histGender, setHistGender] = useState("Overall");
  const [histScoreInput, setHistScoreInput] = useState("");
  const [histYearLabel, setHistYearLabel] = useState("");
  const [histStudentName, setHistStudentName] = useState("");
  const [histNote, setHistNote] = useState("");
  const [savingHistRecord, setSavingHistRecord] = useState(false);
  const [histError, setHistError] = useState("");
  const [histSuccess, setHistSuccess] = useState("");

  const exercises = useMemo(
    () =>
      Array.isArray(workspace?.exercises) && workspace.exercises.length > 0
        ? workspace.exercises
        : DEFAULT_EXERCISES,
    [workspace?.exercises]
  );

  const selectedHistExercise = useMemo(
    () => exercises.find((e) => e.id === histExId) || exercises[0] || null,
    [exercises, histExId]
  );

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
        setHistError('Enter a valid time in mm:ss or mm:ss.d format (for example, "5:41.2").');
        return;
      }
      numericValue = ms;
      display = formatDuration(ms);
    } else {
      const parsedNum = Number(rawScore.replace(/[^0-9.-]/g, ""));
      if (!Number.isFinite(parsedNum) || parsedNum < 0) {
        setHistError("Enter a valid numeric score (for example, 75).");
        return;
      }
      numericValue = parsedNum;
      display = selectedHistExercise.unit
        ? `${parsedNum} ${selectedHistExercise.unit}`
        : String(parsedNum);
    }

    const existingList = getWorkspaceHistoricalRecords(workspace);
    if (existingList.length >= 200) {
      setHistError("Maximum of 200 legacy school records reached. Delete an older entry first.");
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

    setSavingHistRecord(true);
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
      setHistError(err?.message || "Could not save legacy school record.");
    } finally {
      setSavingHistRecord(false);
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

  const handleAddExercise = async (e) => {
    e.preventDefault();
    const cleanName = exName.trim();
    if (!cleanName || !workspace?.id) return;

    if (
      exercises.some(
        (ex) => ex.name.trim().toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      alert(`An exercise named "${cleanName}" already exists.`);
      return;
    }

    setSavingExercise(true);
    try {
      const nextExercises = [
        ...exercises,
        {
          id: generateId("ex"),
          name: cleanName,
          defaultType: normalizeActivityType(exDefaultType),
          unit: getDefaultUnitForActivityType(exDefaultType, exUnit),
          category: "Custom",
          description: exDescription.trim(),
          isDefault: false,
          includeInRecords: exIncludeInRecords,
        },
      ];
      await updateWorkspace(
        workspace.id,
        { exercises: nextExercises },
        demoMode
      );
      setExName("");
      setExDescription("");
      setExUnit("reps");
      setExDefaultType("count");
      setExIncludeInRecords(true);
    } catch (err) {
      alert("Could not add exercise: " + err.message);
    } finally {
      setSavingExercise(false);
    }
  };

  const handleToggleExerciseRecords = async (ex) => {
    if (!workspace?.id || togglingRecordsExId) return;
    const nextValue = !isExerciseIncludedInRecords(ex);
    setTogglingRecordsExId(ex.id);
    try {
      const nextExercises = exercises.map((item) =>
        item.id === ex.id ? { ...item, includeInRecords: nextValue } : item
      );
      await updateWorkspace(
        workspace.id,
        { exercises: nextExercises },
        demoMode
      );
    } catch (err) {
      alert("Could not update exercise: " + (err?.message || err));
    } finally {
      setTogglingRecordsExId("");
    }
  };

  const handleDeleteExercise = async (ex) => {
    if (ex.isDefault) return;
    if (
      !confirm(
        `Remove custom exercise "${ex.name}"? Any previously saved activity results for it will remain preserved.`
      )
    ) {
      return;
    }
    try {
      const nextExercises = exercises.filter((item) => item.id !== ex.id);
      await updateWorkspace(
        workspace.id,
        { exercises: nextExercises },
        demoMode
      );
    } catch (err) {
      alert("Could not delete exercise: " + err.message);
    }
  };

  const handleCreateYear = async (e) => {
    e.preventDefault();
    const cleanLabel = newYearLabel.trim();
    if (!cleanLabel || !workspace?.id) return;

    if (
      schoolYears.some(
        (y) => String(y.label || "").trim().toLowerCase() === cleanLabel.toLowerCase()
      )
    ) {
      alert(`School Year "${cleanLabel}" already exists.`);
      return;
    }

    setSavingYear(true);
    try {
      const created = await createSchoolYear(
        workspace.id,
        {
          label: cleanLabel,
          name: newYearName.trim() || `${cleanLabel} PE Classes`,
          periods: createDefaultPeriods(),
        },
        demoMode
      );
      onSelectYear(created.id);
      setNewYearLabel("");
      setNewYearName("");
    } catch (err) {
      alert("Could not create school year: " + err.message);
    } finally {
      setSavingYear(false);
    }
  };

  const handleToggleArchiveYear = async (yr) => {
    try {
      await updateSchoolYear(
        workspace.id,
        yr.id,
        { archived: !yr.archived },
        demoMode
      );
    } catch (err) {
      alert("Could not update school year status: " + err.message);
    }
  };

  const activeYearObj = useMemo(
    () => schoolYears.find((y) => y.id === activeYearId) || schoolYears[0] || null,
    [schoolYears, activeYearId]
  );

  return (
    <div className="space-y-6">
      {/* School Settings: Fitness Tests & Passing/Performance Levels */}
      <SchoolSettingsPanel
        workspace={workspace}
        activeYear={activeYearObj}
        exercises={exercises}
        demoMode={demoMode}
      />

      {/* School Years (Historical Classes) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            School Year Classes (Historical Archive)
          </h2>
          <p className="text-xs text-slate-500">
            Create one Class per school year (each with Periods 1–6). Past years remain saved and viewable anytime for historical FitnessGram tracking.
          </p>
        </div>

        <form
          onSubmit={handleCreateYear}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-xl p-3.5"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              School Year Label *
            </label>
            <input
              type="text"
              required
              value={newYearLabel}
              onChange={(e) => setNewYearLabel(e.target.value)}
              placeholder="e.g., 2026-2027"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Class / Term Description (Optional)
            </label>
            <input
              type="text"
              value={newYearName}
              onChange={(e) => setNewYearName(e.target.value)}
              placeholder="e.g., 2026-2027 Middle School PE (Periods 1-6)"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={savingYear}
              className="w-full py-2 px-3 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-semibold text-sm disabled:opacity-50"
            >
              {savingYear ? "Creating..." : "+ Create School Year"}
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {schoolYears.map((yr) => {
            const isSelected = yr.id === activeYearId;
            return (
              <div
                key={yr.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "border-[#0f4c81] bg-sky-50/50 ring-1 ring-[#0f4c81]"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-base text-slate-900">
                      {yr.label}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        yr.archived
                          ? "bg-slate-200 text-slate-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {yr.archived ? "Historical" : "Active"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {yr.name || `${yr.label} PE Classes`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    6 Periods configured
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => onSelectYear(yr.id)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                      isSelected
                        ? "bg-[#0f4c81] text-white"
                        : "bg-slate-900 hover:bg-slate-800 text-white"
                    }`}
                  >
                    {isSelected ? "Currently Open" : "Open Year"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchiveYear(yr)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {yr.archived ? "Restore" : "Archive"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bulk Import Historical Scores (CSV / Spreadsheet) */}
      <HistoricalScoreImporter
        workspaceId={workspace?.id}
        schoolYears={schoolYears}
        activeYearId={activeYearId}
        exercises={exercises}
        currentTeacherUid={currentTeacherUid}
        currentTeacherName={currentTeacherName}
        onSelectYear={onSelectYear}
        demoMode={demoMode}
      />

      {/* All-Time / Legacy School Records (Zero-PII for /records board) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              🏆 All-Time / Legacy School Records (Zero-PII)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter past school records from old binders or spreadsheets without needing full old rosters. These anonymous marks appear on your school&apos;s{" "}
              <span className="font-mono">/records</span> board and automatically display a{" "}
              <strong>NEW RECORD!</strong> badge whenever a current-year student beats them.
            </p>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0">
            No Student Names or IDs
          </span>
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
              {exercises.map((ex) => (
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
              Public Grade / Note (No Student Names)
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
              disabled={savingHistRecord}
              className="w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs shrink-0"
            >
              {savingHistRecord ? "Saving..." : "+ Save"}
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

        {historicalRecords.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
            No legacy All-Time School Records added yet. Add past records above to display them on your school&apos;s{" "}
            <span className="font-mono">/records</span> board.
          </div>
        ) : (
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
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {rec.gender || "Overall"}
                      </span>
                    </td>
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

      {/* FitnessGram & Custom Exercises */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            FitnessGram &amp; Custom Exercises ({exercises.length})
          </h2>
          <p className="text-xs text-slate-500">
            Includes the 6 core FitnessGram assessments plus any custom exercises you add. You can still choose Count or Time whenever creating an activity. "Include in School Records" sets the default for new activities (each activity can override it) and controls whether legacy records for that exercise appear.
          </p>
        </div>

        {/* Add New Exercise Form */}
        <form
          onSubmit={handleAddExercise}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 border border-slate-200 rounded-xl p-3.5"
        >
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Exercise Name *
            </label>
            <input
              type="text"
              required
              value={exName}
              onChange={(e) => setExName(e.target.value)}
              placeholder="e.g., Sit & Reach, Plank, 400m Dash"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Type
            </label>
            <select
              value={exDefaultType}
              onChange={(e) => {
                const next = e.target.value;
                setExDefaultType(next);
                setExUnit(getDefaultUnitForActivityType(next, exUnit));
              }}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unit Label
            </label>
            <input
              type="text"
              disabled={exDefaultType !== "count"}
              value={
                exDefaultType === "count"
                  ? exUnit
                  : getDefaultUnitForActivityType(exDefaultType)
              }
              onChange={(e) => setExUnit(e.target.value)}
              placeholder="reps, laps, inches"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white disabled:bg-slate-100"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Notes (Optional)
            </label>
            <input
              type="text"
              value={exDescription}
              onChange={(e) => setExDescription(e.target.value)}
              placeholder="Short cue or scoring note"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={savingExercise}
              className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm disabled:opacity-50"
            >
              {savingExercise ? "Adding..." : "+ Add Exercise"}
            </button>
          </div>
          <label className="sm:col-span-12 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={exIncludeInRecords}
              onChange={(e) => setExIncludeInRecords(e.target.checked)}
              className="h-4 w-4 accent-emerald-700"
            />
            <span>
              <strong>Include in School Records</strong> by default for activities using this exercise
            </span>
          </label>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {exercises.map((ex) => {
            const exType = normalizeActivityType(ex.defaultType, ex);
            const badgeCls =
              exType === "time"
                ? "bg-indigo-100 text-indigo-800"
                : exType === "count_1_9"
                ? "bg-teal-100 text-teal-800"
                : exType === "count_yn"
                ? "bg-violet-100 text-violet-800"
                : "bg-sky-100 text-sky-800";
            return (
              <div
                key={ex.id}
                className="rounded-xl border border-slate-200 p-3.5 bg-white flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {ex.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${badgeCls}`}
                    >
                      {formatActivityTypeBadge(ex.defaultType, ex.unit, ex)}
                    </span>
                  </div>
                  {ex.description && (
                    <p className="text-xs text-slate-500 mt-1">{ex.description}</p>
                  )}
                  <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isExerciseIncludedInRecords(ex)}
                      disabled={togglingRecordsExId === ex.id}
                      onChange={() => handleToggleExerciseRecords(ex)}
                      className="h-4 w-4 accent-emerald-700"
                    />
                    <span className="font-semibold">Include in School Records</span>
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-medium text-slate-400">
                    {ex.isDefault ? "FitnessGram Default" : "Custom Exercise"}
                  </span>
                  {!ex.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteExercise(ex)}
                      className="text-xs text-red-600 hover:underline font-medium"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
