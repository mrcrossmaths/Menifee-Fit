import { useEffect, useMemo, useState } from "react";
import { updateSchoolYear, updateWorkspace } from "../lib/dataStore";
import { generateId, normalizeActivityType } from "../lib/defaults";
import {
  DEFAULT_FITNESS_STANDARDS,
  formatStandardInputValue,
  getResolvedFitnessStandards,
  parseStandardInputValue,
} from "../lib/fitnessStandards";

const QUICK_TEST_PRESETS = [
  "Fall Fitness Test",
  "Winter Fitness Test",
  "Spring Fitness Test",
  "End-of-Year FitnessGram",
];

function buildDraftFromStandards(standards, exercises) {
  const byExercise = {};
  (exercises || []).forEach((ex) => {
    const isTimed = ex.defaultType === "time";
    const exStd = standards?.byExercise?.[ex.id] || {};
    byExercise[ex.id] = {
      Female: {
        passing: formatStandardInputValue(exStd.Female?.passing, isTimed),
        exceeds: formatStandardInputValue(exStd.Female?.exceeds, isTimed),
      },
      Male: {
        passing: formatStandardInputValue(exStd.Male?.passing, isTimed),
        exceeds: formatStandardInputValue(exStd.Male?.exceeds, isTimed),
      },
    };
  });
  return {
    levelLabels: {
      exceeds: standards?.levelLabels?.exceeds || "Exceeds",
      passing: standards?.levelLabels?.passing || "Passing",
      needsImprovement:
        standards?.levelLabels?.needsImprovement || "Needs Improvement",
    },
    byExercise,
  };
}

export default function SchoolSettingsPanel({
  workspace,
  activeYear,
  exercises = [],
  demoMode = false,
}) {
  // Fitness Tests management for active school year
  const [newTestName, setNewTestName] = useState("");
  const [savingTest, setSavingTest] = useState(false);
  const [editingTestId, setEditingTestId] = useState(null);
  const [editTestDraft, setEditTestDraft] = useState("");
  const [testStatusMsg, setTestStatusMsg] = useState("");

  // School Fitness Standards & Passing Levels state
  const resolvedStandards = useMemo(
    () => getResolvedFitnessStandards(workspace),
    [workspace]
  );
  const [draft, setDraft] = useState(() =>
    buildDraftFromStandards(resolvedStandards, exercises)
  );
  const [savingStandards, setSavingStandards] = useState(false);
  const [standardsMsg, setStandardsMsg] = useState("");
  const [standardsErr, setStandardsErr] = useState("");

  useEffect(() => {
    setDraft(buildDraftFromStandards(resolvedStandards, exercises));
  }, [resolvedStandards, exercises]);

  const fitnessTests = useMemo(
    () => (Array.isArray(activeYear?.fitnessTests) ? activeYear.fitnessTests : []),
    [activeYear?.fitnessTests]
  );

  const handleAddFitnessTest = async (rawName) => {
    const clean = String(rawName || "").trim().slice(0, 80);
    if (!clean || !workspace?.id || !activeYear?.id) return;
    if (
      fitnessTests.some(
        (t) => String(t.name || "").trim().toLowerCase() === clean.toLowerCase()
      )
    ) {
      alert(`A Fitness Test named "${clean}" already exists for ${activeYear.label}.`);
      return;
    }
    setSavingTest(true);
    setTestStatusMsg("");
    try {
      const nextList = [
        ...fitnessTests,
        { id: generateId("ft"), name: clean, createdAt: Date.now() },
      ];
      await updateSchoolYear(
        workspace.id,
        activeYear.id,
        { fitnessTests: nextList },
        demoMode
      );
      setNewTestName("");
      setTestStatusMsg(`Added Fitness Test "${clean}" to ${activeYear.label}.`);
    } catch (err) {
      alert("Could not add Fitness Test: " + (err?.message || err));
    } finally {
      setSavingTest(false);
    }
  };

  const handleSaveRenameTest = async (testId) => {
    const clean = editTestDraft.trim().slice(0, 80);
    if (!clean || !workspace?.id || !activeYear?.id) return;
    setSavingTest(true);
    setTestStatusMsg("");
    try {
      const nextList = fitnessTests.map((t) =>
        t.id === testId ? { ...t, name: clean } : t
      );
      await updateSchoolYear(
        workspace.id,
        activeYear.id,
        { fitnessTests: nextList },
        demoMode
      );
      setEditingTestId(null);
      setEditTestDraft("");
      setTestStatusMsg(`Renamed Fitness Test to "${clean}".`);
    } catch (err) {
      alert("Could not rename Fitness Test: " + (err?.message || err));
    } finally {
      setSavingTest(false);
    }
  };

  const handleDeleteFitnessTest = async (test) => {
    if (
      !confirm(
        `Remove Fitness Test "${test.name}" from ${activeYear.label}? Any activities previously assigned to it will remain saved as 1-off activities.`
      )
    ) {
      return;
    }
    setSavingTest(true);
    setTestStatusMsg("");
    try {
      const nextList = fitnessTests.filter((t) => t.id !== test.id);
      await updateSchoolYear(
        workspace.id,
        activeYear.id,
        { fitnessTests: nextList },
        demoMode
      );
      setTestStatusMsg(`Removed "${test.name}".`);
    } catch (err) {
      alert("Could not remove Fitness Test: " + (err?.message || err));
    } finally {
      setSavingTest(false);
    }
  };

  const updateCell = (exId, gender, field, value) => {
    setStandardsMsg("");
    setStandardsErr("");
    setDraft((prev) => ({
      ...prev,
      byExercise: {
        ...prev.byExercise,
        [exId]: {
          ...prev.byExercise[exId],
          [gender]: {
            ...prev.byExercise?.[exId]?.[gender],
            [field]: value,
          },
        },
      },
    }));
  };

  const handleSaveStandards = async (e) => {
    e.preventDefault();
    if (!workspace?.id) return;
    setStandardsMsg("");
    setStandardsErr("");

    const parsedByExercise = {};
    for (const ex of exercises) {
      const isTimed = ex.defaultType === "time";
      const exDraft = draft.byExercise?.[ex.id] || {};
      parsedByExercise[ex.id] = {};

      for (const gender of ["Female", "Male"]) {
        const rawPass = exDraft?.[gender]?.passing ?? "";
        const rawExceeds = exDraft?.[gender]?.exceeds ?? "";
        const passVal = parseStandardInputValue(rawPass, isTimed);
        const exceedsVal = parseStandardInputValue(rawExceeds, isTimed);

        if (Number.isNaN(passVal)) {
          setStandardsErr(
            `Invalid ${gender} Passing value for ${ex.name}: "${rawPass}". ${
              isTimed ? "Use mm:ss or mm:ss.d (e.g., 9:30)." : "Enter a number."
            }`
          );
          return;
        }
        if (Number.isNaN(exceedsVal)) {
          setStandardsErr(
            `Invalid ${gender} Exceeds value for ${ex.name}: "${rawExceeds}". ${
              isTimed ? "Use mm:ss or mm:ss.d (e.g., 7:30)." : "Enter a number."
            }`
          );
          return;
        }
        parsedByExercise[ex.id][gender] = {
          passing: passVal,
          exceeds: exceedsVal,
        };
      }
    }

    const payload = {
      levelLabels: {
        exceeds: String(draft.levelLabels.exceeds || "").trim().slice(0, 40) || "Exceeds",
        passing: String(draft.levelLabels.passing || "").trim().slice(0, 40) || "Passing",
        needsImprovement:
          String(draft.levelLabels.needsImprovement || "").trim().slice(0, 40) ||
          "Needs Improvement",
      },
      byExercise: parsedByExercise,
    };

    setSavingStandards(true);
    try {
      await updateWorkspace(
        workspace.id,
        { fitnessStandards: payload },
        demoMode
      );
      setStandardsMsg(
        "Saved school passing & performance levels! All student reports and ZIP exports now reflect these standards."
      );
    } catch (err) {
      setStandardsErr(err?.message || "Could not save school standards.");
    } finally {
      setSavingStandards(false);
    }
  };

  const handleResetDefaults = () => {
    if (!confirm("Reset all Passing & Exceeds thresholds back to FitnessGram defaults?")) {
      return;
    }
    setDraft(buildDraftFromStandards(DEFAULT_FITNESS_STANDARDS, exercises));
    setStandardsMsg("Loaded defaults into editor—click Save School Levels to apply.");
    setStandardsErr("");
  };

  return (
    <div className="space-y-6">
      {/* 1. School Year Fitness Tests (2–4+ Full Tests per Year) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              📋 Fitness Tests — {activeYear?.label || "Active School Year"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Create your school&apos;s full fitness test windows for the year (typically 2–4 tests such as Fall, Winter, and Spring), then assign activities to them in{" "}
              <strong>Activities &amp; Timer</strong>. You can still run standalone 1-off activities anytime.
            </p>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-900 shrink-0">
            {fitnessTests.length} Test{fitnessTests.length === 1 ? "" : "s"} Configured
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddFitnessTest(newTestName);
          }}
          className="flex flex-wrap gap-2 items-end bg-slate-50 border border-slate-200 rounded-xl p-3.5"
        >
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Fitness Test Name *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={newTestName}
              onChange={(e) => setNewTestName(e.target.value)}
              placeholder="e.g., Fall Fitness Test, Midterm Test #2, Spring FitnessGram"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingTest || !activeYear?.id}
            className="py-2 px-4 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white font-bold text-xs"
          >
            {savingTest ? "Saving..." : "+ Add Fitness Test"}
          </button>
        </form>

        {/* Quick Preset Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">
            Quick add:
          </span>
          {QUICK_TEST_PRESETS.filter(
            (preset) =>
              !fitnessTests.some(
                (t) => t.name.trim().toLowerCase() === preset.toLowerCase()
              )
          ).map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={savingTest || !activeYear?.id}
              onClick={() => handleAddFitnessTest(preset)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 text-slate-700 font-semibold text-[11px] transition"
            >
              + {preset}
            </button>
          ))}
        </div>

        {testStatusMsg && (
          <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3.5 py-2 font-semibold">
            ✓ {testStatusMsg}
          </div>
        )}

        {fitnessTests.length === 0 ? (
          <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
            No named Fitness Tests configured for {activeYear?.label || "this year"} yet. Use the form or quick-add buttons above so teachers can group activities into full tests and run progression reports.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {fitnessTests.map((t, idx) => {
              const isEditing = editingTestId === t.id;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 flex items-center justify-between gap-2"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 w-full">
                      <input
                        type="text"
                        autoFocus
                        value={editTestDraft}
                        onChange={(e) => setEditTestDraft(e.target.value)}
                        className="flex-1 min-w-0 border border-slate-300 rounded-lg px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingTest}
                        onClick={() => handleSaveRenameTest(t.id)}
                        className="px-2 py-1 rounded bg-emerald-700 text-white text-[11px] font-bold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTestId(null)}
                        className="px-1.5 py-1 text-[11px] text-slate-500 hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Test #{idx + 1}
                        </div>
                        <div className="font-bold text-sm text-slate-900 truncate">
                          {t.name}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTestId(t.id);
                            setEditTestDraft(t.name);
                          }}
                          className="text-sky-700 hover:underline font-semibold"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFitnessTest(t)}
                          className="text-red-600 hover:underline font-semibold"
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. School Settings: Performance Levels / Passing Standards by Gender & Activity */}
      <form
        onSubmit={handleSaveStandards}
        className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              🎯 School Settings — Passing &amp; Performance Levels (By Gender &amp; Activity)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage your school&apos;s Passing and Exceeds benchmarks for every exercise and gender. Leave a box blank if that level does not apply (for example, pass/fail events like Trunk Lift or Shoulder Stretch).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              Reset Defaults
            </button>
            <button
              type="submit"
              disabled={savingStandards}
              className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
            >
              {savingStandards ? "Saving..." : "Save School Levels"}
            </button>
          </div>
        </div>

        {/* Editable Level Labels */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-800 mb-1">
              Top Level Label (Optional Threshold)
            </label>
            <input
              type="text"
              maxLength={40}
              value={draft.levelLabels.exceeds}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  levelLabels: { ...p.levelLabels, exceeds: e.target.value },
                }))
              }
              placeholder="Exceeds"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-1">
              Passing Level Label
            </label>
            <input
              type="text"
              maxLength={40}
              value={draft.levelLabels.passing}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  levelLabels: { ...p.levelLabels, passing: e.target.value },
                }))
              }
              placeholder="Passing"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-1">
              Below Passing Label
            </label>
            <input
              type="text"
              maxLength={40}
              value={draft.levelLabels.needsImprovement}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  levelLabels: {
                    ...p.levelLabels,
                    needsImprovement: e.target.value,
                  },
                }))
              }
              placeholder="Needs Improvement"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
            />
          </div>
        </div>

        {standardsErr && (
          <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2 font-semibold">
            {standardsErr}
          </div>
        )}
        {standardsMsg && (
          <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3.5 py-2 font-semibold">
            ✓ {standardsMsg}
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <th className="py-2.5 px-3">Activity / Exercise</th>
                <th className="py-2.5 px-3 text-rose-700">
                  Female — {draft.levelLabels.passing || "Passing"}
                </th>
                <th className="py-2.5 px-3 text-rose-700">
                  Female — {draft.levelLabels.exceeds || "Exceeds"}
                </th>
                <th className="py-2.5 px-3 text-sky-700">
                  Male — {draft.levelLabels.passing || "Passing"}
                </th>
                <th className="py-2.5 px-3 text-sky-700">
                  Male — {draft.levelLabels.exceeds || "Exceeds"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exercises.map((ex) => {
                const exType = normalizeActivityType(ex.defaultType, ex);
                const isTimed = exType === "time";
                const row = draft.byExercise?.[ex.id] || {
                  Female: { passing: "", exceeds: "" },
                  Male: { passing: "", exceeds: "" },
                };
                const hint = isTimed
                  ? "mm:ss (≤ faster)"
                  : exType === "count_yn"
                  ? "2 = Both Y"
                  : exType === "count_1_9"
                  ? "1–9 (9 = Pass)"
                  : `≥ ${ex.unit || "score"}`;
                const placeholder = isTimed ? "09:30.0" : "—";

                return (
                  <tr key={ex.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{ex.name}</div>
                      <div className="text-[10px] text-slate-400">{hint}</div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`${ex.name} Female Passing`}
                        value={row.Female?.passing ?? ""}
                        onChange={(e) =>
                          updateCell(ex.id, "Female", "passing", e.target.value)
                        }
                        placeholder={placeholder}
                        className="w-24 border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono bg-white"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`${ex.name} Female Exceeds`}
                        value={row.Female?.exceeds ?? ""}
                        onChange={(e) =>
                          updateCell(ex.id, "Female", "exceeds", e.target.value)
                        }
                        placeholder="Optional"
                        className="w-24 border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono bg-white"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`${ex.name} Male Passing`}
                        value={row.Male?.passing ?? ""}
                        onChange={(e) =>
                          updateCell(ex.id, "Male", "passing", e.target.value)
                        }
                        placeholder={placeholder}
                        className="w-24 border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono bg-white"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`${ex.name} Male Exceeds`}
                        value={row.Male?.exceeds ?? ""}
                        onChange={(e) =>
                          updateCell(ex.id, "Male", "exceeds", e.target.value)
                        }
                        placeholder="Optional"
                        className="w-24 border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono bg-white"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </form>
    </div>
  );
}
