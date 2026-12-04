import { useState } from "react";
import {
  createSchoolYear,
  updateSchoolYear,
  updateWorkspace,
} from "../lib/dataStore";
import {
  DEFAULT_EXERCISES,
  createDefaultPeriods,
  generateId,
  getSuggestedSchoolYearLabel,
} from "../lib/defaults";

export default function ExercisesAndYearsManager({
  workspace,
  schoolYears = [],
  activeYearId,
  onSelectYear,
  demoMode = false,
}) {
  // Add Exercise form state
  const [exName, setExName] = useState("");
  const [exDefaultType, setExDefaultType] = useState("count");
  const [exUnit, setExUnit] = useState("reps");
  const [exDescription, setExDescription] = useState("");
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

  const exercises =
    Array.isArray(workspace?.exercises) && workspace.exercises.length > 0
      ? workspace.exercises
      : DEFAULT_EXERCISES;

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
          defaultType: exDefaultType === "time" ? "time" : "count",
          unit:
            exDefaultType === "time"
              ? "time"
              : exUnit.trim() || "reps",
          category: "Custom",
          description: exDescription.trim(),
          isDefault: false,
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
    } catch (err) {
      alert("Could not add exercise: " + err.message);
    } finally {
      setSavingExercise(false);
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

  return (
    <div className="space-y-6">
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

      {/* FitnessGram & Custom Exercises */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            FitnessGram &amp; Custom Exercises ({exercises.length})
          </h2>
          <p className="text-xs text-slate-500">
            Includes the 6 core FitnessGram assessments plus any custom exercises you add. You can still choose Count or Time whenever creating an activity.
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
                if (next === "time") setExUnit("time");
                else if (exUnit === "time") setExUnit("reps");
              }}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              <option value="count">Count / Score</option>
              <option value="time">Timed (Stopwatch)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unit Label
            </label>
            <input
              type="text"
              disabled={exDefaultType === "time"}
              value={exDefaultType === "time" ? "time" : exUnit}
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
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {exercises.map((ex) => (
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
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                      ex.defaultType === "time"
                        ? "bg-indigo-100 text-indigo-800"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {ex.defaultType === "time" ? "Time" : `Count (${ex.unit || "score"})`}
                  </span>
                </div>
                {ex.description && (
                  <p className="text-xs text-slate-500 mt-1">{ex.description}</p>
                )}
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
          ))}
        </div>
      </div>
    </div>
  );
}
