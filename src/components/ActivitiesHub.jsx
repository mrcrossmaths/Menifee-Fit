import { useMemo, useRef, useState } from "react";
import {
  createActivity,
  deleteActivity,
  updateActivity,
  updateSchoolYear,
  updateWorkspace,
} from "../lib/dataStore";
import {
  ACTIVITY_TYPE_OPTIONS,
  DEFAULT_EXERCISES,
  PERIOD_NUMBERS,
  formatActivityTypeBadge,
  generateId,
  getDefaultUnitForActivityType,
  normalizeActivityType,
} from "../lib/defaults";
import { getTodayIsoDate } from "../lib/formatters";
import {
  getTeacherLabel,
  isStudentInMyScope,
} from "../lib/schoolHelpers";
import ActivityRunner from "./ActivityRunner";

function countRecordedScores(act) {
  if (!act?.results || typeof act.results !== "object") return 0;
  return Object.values(act.results).filter((r) => {
    if (!r) return false;
    if (r.status === "absent" || r.status === "exempt") return true;
    return act.activityType === "time"
      ? Number(r.timeMs) > 0
      : r.count !== null && r.count !== undefined && r.count !== "";
  }).length;
}

function isShoulderStretchExercise(ex) {
  if (!ex) return false;
  return (
    ex.id === "shoulder_stretch" ||
    String(ex.name || "").toLowerCase().includes("shoulder")
  );
}

export default function ActivitiesHub({
  workspace,
  activeYear,
  students = [],
  activities = [],
  selectedPeriod = 1,
  onSelectPeriod,
  onGoToRosters,
  currentTeacherUid = "",
  currentTeacherName = "",
  demoMode = false,
}) {
  const builderCardRef = useRef(null);
  const [openActivityId, setOpenActivityId] = useState(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [scope, setScope] = useState("mine"); // "mine" | "school"

  const exercises = useMemo(
    () =>
      Array.isArray(workspace?.exercises) && workspace.exercises.length > 0
        ? workspace.exercises
        : DEFAULT_EXERCISES,
    [workspace?.exercises]
  );

  // Activity Builder Form State
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id || "curlups");
  const [activityType, setActivityType] = useState(() =>
    normalizeActivityType(exercises[0]?.defaultType, exercises[0])
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fitnessTestId, setFitnessTestId] = useState("");
  const [showAddTest, setShowAddTest] = useState(false);
  const [newTestName, setNewTestName] = useState("");
  const [savingNewTest, setSavingNewTest] = useState(false);
  const [date, setDate] = useState(() => getTodayIsoDate());
  const [selectionMode, setSelectionMode] = useState("all"); // "all" | "group" | "custom"
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [genderFilter, setGenderFilter] = useState("ALL");
  const [customStudentIds, setCustomStudentIds] = useState([]);
  const [creating, setCreating] = useState(false);

  // Quick Inline Add New Exercise state
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [newExName, setNewExName] = useState("");
  const [newExType, setNewExType] = useState("count");
  const [newExUnit, setNewExUnit] = useState("reps");
  const [savingNewEx, setSavingNewEx] = useState(false);

  // Filter saved activities list
  const [filterExerciseId, setFilterExerciseId] = useState("ALL");
  const [filterTestId, setFilterTestId] = useState("ALL");
  const [collapsedTestGroups, setCollapsedTestGroups] = useState({});

  const fitnessTests = useMemo(
    () => (Array.isArray(activeYear?.fitnessTests) ? activeYear.fitnessTests : []),
    [activeYear?.fitnessTests]
  );

  // Full activity editing state (reuses the Activity Creator form)
  const [editingActivity, setEditingActivity] = useState(null);
  const [returnToRunnerId, setReturnToRunnerId] = useState(null);
  const [hubStatusMsg, setHubStatusMsg] = useState("");

  const periodsConfig = useMemo(() => {
    const raw = Array.isArray(activeYear?.periods) ? activeYear.periods : [];
    return PERIOD_NUMBERS.map((num) => {
      const found = raw.find((p) => Number(p.number) === num);
      return (
        found || {
          number: num,
          label: `Period ${num}`,
          groups: ["Group A", "Group B"],
        }
      );
    });
  }, [activeYear]);

  const currentPeriodConfig = useMemo(
    () =>
      periodsConfig.find((p) => p.number === selectedPeriod) || {
        number: selectedPeriod,
        label: `Period ${selectedPeriod}`,
        groups: [],
      },
    [periodsConfig, selectedPeriod]
  );

  const scopedStudents = useMemo(() => {
    const list = Array.isArray(students) ? students : [];
    if (scope === "mine") {
      return list.filter((s) =>
        isStudentInMyScope(s, currentTeacherUid, workspace)
      );
    }
    return list;
  }, [students, scope, currentTeacherUid, workspace]);

  const activePeriodStudents = useMemo(
    () =>
      scopedStudents
        .filter(
          (s) => Number(s.period) === Number(selectedPeriod) && s.active !== false
        )
        .sort((a, b) =>
          `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(
            `${b.lastName || ""} ${b.firstName || ""}`
          )
        ),
    [scopedStudents, selectedPeriod]
  );

  const availableGroups = useMemo(() => {
    const set = new Set(currentPeriodConfig.groups || []);
    activePeriodStudents.forEach((s) => {
      if (s.group) set.add(s.group);
    });
    return Array.from(set);
  }, [currentPeriodConfig, activePeriodStudents]);

  const selectedExercise = useMemo(
    () => exercises.find((e) => e.id === exerciseId) || exercises[0],
    [exercises, exerciseId]
  );

  // Compute the exact list of students that will be included in the new Activity
  const resolvedStudentIds = useMemo(() => {
    const genderMatched = activePeriodStudents.filter(
      (s) => genderFilter === "ALL" || s.gender === genderFilter
    );

    if (selectionMode === "all") {
      return genderMatched.map((s) => s.id);
    }
    if (selectionMode === "group") {
      if (selectedGroups.length === 0) return [];
      const groupSet = new Set(selectedGroups);
      return genderMatched
        .filter((s) => groupSet.has(s.group))
        .map((s) => s.id);
    }
    // custom
    const validIds = new Set(activePeriodStudents.map((s) => s.id));
    return customStudentIds.filter((id) => validIds.has(id));
  }, [
    activePeriodStudents,
    selectionMode,
    selectedGroups,
    genderFilter,
    customStudentIds,
  ]);

  const scopedActivities = useMemo(() => {
    const list = Array.isArray(activities) ? activities : [];
    if (scope === "mine" && currentTeacherUid) {
      return list.filter((a) => {
        const owner = a.teacherUid || workspace?.ownerUid || "";
        return !owner || owner === currentTeacherUid;
      });
    }
    return list;
  }, [activities, scope, currentTeacherUid, workspace?.ownerUid]);

  const periodActivities = useMemo(() => {
    return scopedActivities.filter((a) => {
      if (Number(a.period) !== Number(selectedPeriod)) return false;
      if (filterExerciseId !== "ALL" && a.exerciseId !== filterExerciseId) {
        return false;
      }
      if (filterTestId === "__ONEOFF__") {
        if (a.fitnessTestId) return false;
      } else if (filterTestId !== "ALL") {
        if (a.fitnessTestId !== filterTestId) return false;
      }
      return true;
    });
  }, [scopedActivities, selectedPeriod, filterExerciseId, filterTestId]);

  // Group filtered period activities by Fitness Test Name (sorted A–Z, with 1-Off Activities at the end)
  const groupedPeriodActivities = useMemo(() => {
    const groupsMap = new Map();
    const testNameById = new Map(
      fitnessTests.map((ft) => [ft.id, String(ft.name || "").trim()])
    );

    periodActivities.forEach((act) => {
      const hasTest = Boolean(act.fitnessTestId || act.fitnessTestName);
      const resolvedTestName = hasTest
        ? testNameById.get(act.fitnessTestId) ||
          String(act.fitnessTestName || "").trim() ||
          "Fitness Test"
        : "Standalone 1-Off Activities";
      const key = hasTest
        ? `test:${act.fitnessTestId || resolvedTestName.toLowerCase()}`
        : "__ONEOFF__";

      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          isOneOff: !hasTest,
          label: resolvedTestName,
          activities: [],
          inProgressCount: 0,
        });
      }
      const bucket = groupsMap.get(key);
      bucket.activities.push(act);
      if (act.status !== "completed") {
        bucket.inProgressCount += 1;
      }
    });

    const groups = Array.from(groupsMap.values());
    groups.sort((a, b) => {
      if (a.isOneOff !== b.isOneOff) return a.isOneOff ? 1 : -1;
      return a.label.localeCompare(b.label, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });

    groups.forEach((g) => {
      g.activities.sort((a, b) => {
        const dA = String(a.date || "");
        const dB = String(b.date || "");
        if (dA !== dB) return dB.localeCompare(dA);
        return String(a.title || "").localeCompare(String(b.title || ""), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      });
    });

    return groups;
  }, [periodActivities, fitnessTests]);

  const allGroupsCollapsed =
    groupedPeriodActivities.length > 0 &&
    groupedPeriodActivities.every((g) => Boolean(collapsedTestGroups[g.key]));

  const toggleGroupCollapsed = (groupKey) => {
    setCollapsedTestGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const toggleAllGroupsCollapsed = () => {
    if (allGroupsCollapsed) {
      setCollapsedTestGroups({});
    } else {
      const next = {};
      groupedPeriodActivities.forEach((g) => {
        next[g.key] = true;
      });
      setCollapsedTestGroups(next);
    }
  };

  const openActivity = useMemo(
    () => (activities || []).find((a) => a.id === openActivityId) || null,
    [activities, openActivityId]
  );

  const editingRecordedCount = useMemo(
    () => (editingActivity ? countRecordedScores(editingActivity) : 0),
    [editingActivity]
  );
  const isActivityTypeLocked = Boolean(
    editingActivity && editingRecordedCount > 0
  );

  if (!activeYear) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create or select a School Year first to run PE activities.
      </div>
    );
  }

  const resetBuilderForm = () => {
    const firstEx = exercises[0] || DEFAULT_EXERCISES[0];
    setEditingActivity(null);
    setReturnToRunnerId(null);
    setExerciseId(firstEx?.id || "curlups");
    setActivityType(normalizeActivityType(firstEx?.defaultType, firstEx));
    setTitle("");
    setDescription("");
    setFitnessTestId("");
    setDate(getTodayIsoDate());
    setSelectionMode("all");
    setSelectedGroups([]);
    setGenderFilter("ALL");
    setCustomStudentIds([]);
  };

  const startEditActivity = (act, fromRunner = false) => {
    if (!act) return;
    if (onSelectPeriod && Number(act.period) !== Number(selectedPeriod)) {
      onSelectPeriod(Number(act.period) || 1);
    }
    setOpenActivityId(null);
    setReturnToRunnerId(fromRunner ? act.id : null);
    setEditingActivity(act);
    setExerciseId(act.exerciseId || exercises[0]?.id || "curlups");
    setActivityType(normalizeActivityType(act.activityType, act));
    setTitle(act.title || "");
    setDescription(act.description || "");
    setFitnessTestId(act.fitnessTestId || "");
    setDate(act.date || getTodayIsoDate());
    setSelectionMode(act.selectionMode || "all");
    setSelectedGroups(
      Array.isArray(act.selectedGroups) ? act.selectedGroups : []
    );
    setGenderFilter("ALL");
    setCustomStudentIds(Array.isArray(act.studentIds) ? act.studentIds : []);
    setShowBuilder(true);
    setHubStatusMsg("");
    setTimeout(() => {
      builderCardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
  };

  const cancelEditActivity = () => {
    const returnId = returnToRunnerId;
    resetBuilderForm();
    setShowBuilder(false);
    if (returnId) {
      setOpenActivityId(returnId);
    }
  };

  // If an activity is open, render the Count or Timed Runner
  if (openActivity) {
    return (
      <ActivityRunner
        workspaceId={workspace.id}
        yearId={activeYear.id}
        activity={openActivity}
        periodStudents={students.filter(
          (s) => Number(s.period) === Number(openActivity.period)
        )}
        onBack={() => setOpenActivityId(null)}
        onEditActivity={(act) => startEditActivity(act, true)}
        demoMode={demoMode}
      />
    );
  }

  const handleExerciseChange = (nextExId) => {
    setExerciseId(nextExId);
    if (isActivityTypeLocked) return;
    const found = exercises.find((ex) => ex.id === nextExId);
    if (found) {
      setActivityType(normalizeActivityType(found.defaultType, found));
    }
  };

  const handleToggleGroupChip = (groupName) => {
    setSelectedGroups((prev) =>
      prev.includes(groupName)
        ? prev.filter((g) => g !== groupName)
        : [...prev, groupName]
    );
  };

  const handleToggleCustomStudent = (stuId) => {
    setCustomStudentIds((prev) =>
      prev.includes(stuId)
        ? prev.filter((id) => id !== stuId)
        : [...prev, stuId]
    );
  };

  const handleQuickAddExercise = async (e) => {
    e.preventDefault();
    const clean = newExName.trim();
    if (!clean) return;
    setSavingNewEx(true);
    try {
      const normalizedNewType = normalizeActivityType(newExType);
      const createdEx = {
        id: generateId("ex"),
        name: clean,
        defaultType: normalizedNewType,
        unit: getDefaultUnitForActivityType(normalizedNewType, newExUnit),
        category: "Custom",
        description: "",
        isDefault: false,
      };
      await updateWorkspace(
        workspace.id,
        { exercises: [...exercises, createdEx] },
        demoMode
      );
      setExerciseId(createdEx.id);
      setActivityType(createdEx.defaultType);
      setNewExName("");
      setNewExUnit("reps");
      setShowAddExercise(false);
    } catch (err) {
      alert("Could not add exercise: " + err.message);
    } finally {
      setSavingNewEx(false);
    }
  };

  const handleQuickAddTest = async (e) => {
    e.preventDefault();
    const clean = newTestName.trim().slice(0, 80);
    if (!clean || !workspace?.id || !activeYear?.id) return;
    setSavingNewTest(true);
    try {
      const existing = fitnessTests.find(
        (t) => t.name.trim().toLowerCase() === clean.toLowerCase()
      );
      if (existing) {
        setFitnessTestId(existing.id);
        setNewTestName("");
        setShowAddTest(false);
        return;
      }
      const createdTest = {
        id: generateId("ft"),
        name: clean,
        createdAt: Date.now(),
      };
      await updateSchoolYear(
        workspace.id,
        activeYear.id,
        { fitnessTests: [...fitnessTests, createdTest] },
        demoMode
      );
      setFitnessTestId(createdTest.id);
      setNewTestName("");
      setShowAddTest(false);
    } catch (err) {
      alert("Could not add Fitness Test: " + (err?.message || err));
    } finally {
      setSavingNewTest(false);
    }
  };

  const handleSubmitActivity = async (e) => {
    e.preventDefault();
    if (activePeriodStudents.length === 0) {
      alert(
        `No students are in Period ${selectedPeriod} yet. Upload a roster first.`
      );
      return;
    }
    if (resolvedStudentIds.length === 0) {
      alert("Select at least one student or group to include in this activity.");
      return;
    }

    setCreating(true);
    setHubStatusMsg("");
    try {
      const ex = selectedExercise || exercises[0];
      const effectiveActivityType = isActivityTypeLocked
        ? normalizeActivityType(editingActivity.activityType, editingActivity)
        : normalizeActivityType(activityType);
      const autoTitle = `${ex.name} — ${currentPeriodConfig.label}${
        selectionMode === "group" && selectedGroups.length > 0
          ? ` (${selectedGroups.join(", ")})`
          : ""
      }`;
      const finalTitle = title.trim() || autoTitle;
      const finalUnit = getDefaultUnitForActivityType(
        effectiveActivityType,
        ex.unit || "reps"
      );
      const matchedTest = fitnessTests.find((t) => t.id === fitnessTestId);
      const finalTestId = matchedTest ? matchedTest.id : "";
      const finalTestName = matchedTest ? matchedTest.name : "";

      if (editingActivity) {
        const returnId = returnToRunnerId;
        await updateActivity(
          workspace.id,
          activeYear.id,
          editingActivity.id,
          {
            title: finalTitle,
            description: description.trim(),
            date: date || editingActivity.date || getTodayIsoDate(),
            exerciseId: ex.id,
            exerciseName: ex.name,
            unit: finalUnit,
            activityType: effectiveActivityType,
            fitnessTestId: finalTestId,
            fitnessTestName: finalTestName,
            selectionMode,
            selectedGroups: selectionMode === "group" ? selectedGroups : [],
            studentIds: resolvedStudentIds,
          },
          demoMode
        );
        resetBuilderForm();
        setShowBuilder(false);
        if (returnId) {
          setOpenActivityId(returnId);
        } else {
          setHubStatusMsg(`Updated "${finalTitle}".`);
        }
        return;
      }

      // Count (Y/N) activities (including Shoulder Stretch) default every student to Right Hand Over = Yes & Left Hand Over = Yes
      const initialResults = {};
      if (
        effectiveActivityType === "count_yn" ||
        (effectiveActivityType === "count" && isShoulderStretchExercise(ex))
      ) {
        const stuById = new Map(activePeriodStudents.map((s) => [s.id, s]));
        resolvedStudentIds.forEach((stuId) => {
          const s = stuById.get(stuId);
          if (!s) return;
          initialResults[stuId] = {
            studentDocId: s.id,
            firstName: s.firstName || "",
            lastName: s.lastName || "",
            gender: s.gender || "",
            gradeLevel: s.gradeLevel || "",
            group: s.group || "",
            rightPass: true,
            leftPass: true,
            count: 2,
            timeMs: null,
            status: "recorded",
            note: "R:Y L:Y",
            recordedAt: Date.now(),
          };
        });
      }

      const created = await createActivity(
        workspace.id,
        activeYear.id,
        {
          title: finalTitle,
          description: description.trim(),
          date: date || getTodayIsoDate(),
          period: selectedPeriod,
          exerciseId: ex.id,
          exerciseName: ex.name,
          unit: finalUnit,
          activityType: effectiveActivityType,
          fitnessTestId: finalTestId,
          fitnessTestName: finalTestName,
          selectionMode,
          selectedGroups: selectionMode === "group" ? selectedGroups : [],
          studentIds: resolvedStudentIds,
          teacherUid: currentTeacherUid,
          teacherName: currentTeacherName,
          results: initialResults,
        },
        demoMode
      );
      resetBuilderForm();
      setShowBuilder(false);
      setOpenActivityId(created.id);
    } catch (err) {
      alert(
        (editingActivity ? "Could not update activity: " : "Could not create activity: ") +
          (err?.message || err)
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Period Selector */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              FitnessGram Activities — {activeYear.label}
            </h2>
            <p className="text-xs text-slate-500">
              Select a period to create a new Count or Timed activity, or resume a saved session.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => {
                  setScope("mine");
                  setCustomStudentIds([]);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  scope === "mine"
                    ? "bg-[#0f4c81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                My Classes
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope("school");
                  setCustomStudentIds([]);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  scope === "school"
                    ? "bg-[#0f4c81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All School
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (showBuilder && !editingActivity) {
                  setShowBuilder(false);
                } else {
                  resetBuilderForm();
                  setShowBuilder(true);
                }
              }}
              className="text-xs bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-semibold px-3.5 py-2 rounded-lg"
            >
              {showBuilder && !editingActivity
                ? "Hide Activity Creator"
                : "+ New Activity"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {periodsConfig.map((p) => {
            const isSelected = p.number === selectedPeriod;
            const stuCount = scopedStudents.filter(
              (s) => Number(s.period) === p.number && s.active !== false
            ).length;
            const actCount = scopedActivities.filter(
              (a) => Number(a.period) === p.number
            ).length;
            return (
              <button
                key={p.number}
                type="button"
                onClick={() => {
                  onSelectPeriod(p.number);
                  setSelectedGroups([]);
                  setCustomStudentIds([]);
                }}
                className={`rounded-xl px-3 py-2.5 border text-left transition ${
                  isSelected
                    ? "bg-[#0f4c81] border-[#0f4c81] text-white shadow-sm"
                    : "bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100"
                }`}
              >
                <div className="font-bold text-xs sm:text-sm truncate">
                  {p.label}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    isSelected ? "text-sky-100" : "text-slate-500"
                  }`}
                >
                  {stuCount} stu • {actCount} act
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {hubStatusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <span>✓ {hubStatusMsg}</span>
          <button
            type="button"
            onClick={() => setHubStatusMsg("")}
            className="text-emerald-700 hover:underline font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create or Edit Activity Card */}
      {showBuilder && (
        <div
          ref={builderCardRef}
          className={`bg-white rounded-2xl shadow-sm border p-5 space-y-4 ${
            editingActivity ? "border-sky-400 ring-1 ring-sky-200" : "border-slate-200"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                {editingActivity
                  ? `Edit Activity — ${currentPeriodConfig.label}`
                  : `Create New Activity — ${currentPeriodConfig.label}`}
              </h3>
              {editingActivity && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-900">
                  Editing Saved Activity
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAddExercise((v) => !v)}
                className="text-xs text-sky-700 hover:underline font-semibold"
              >
                {showAddExercise ? "Close New Exercise Form" : "+ Add Custom Exercise"}
              </button>
              {editingActivity && (
                <button
                  type="button"
                  onClick={cancelEditActivity}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg px-2.5 py-1 bg-white"
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </div>

          {showAddExercise && (
            <form
              onSubmit={handleQuickAddExercise}
              className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Exercise Name *
                </label>
                <input
                  type="text"
                  required
                  value={newExName}
                  onChange={(e) => setNewExName(e.target.value)}
                  placeholder="e.g., Sit & Reach, 400m Run"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Type
                </label>
                <select
                  value={newExType}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNewExType(next);
                    setNewExUnit(getDefaultUnitForActivityType(next, newExUnit));
                  }}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                >
                  {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit (if Count)
                </label>
                <input
                  type="text"
                  disabled={newExType !== "count"}
                  value={
                    newExType === "count"
                      ? newExUnit
                      : getDefaultUnitForActivityType(newExType)
                  }
                  onChange={(e) => setNewExUnit(e.target.value)}
                  placeholder="reps, laps, inches"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingNewEx}
                  className="w-full py-1.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  {savingNewEx ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          )}

          {activePeriodStudents.length === 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-amber-900">
                <strong>{currentPeriodConfig.label} has no students yet.</strong>{" "}
                Upload a CSV roster or add students before starting an activity.
              </div>
              <button
                type="button"
                onClick={onGoToRosters}
                className="text-xs bg-amber-700 hover:bg-amber-800 text-white font-semibold px-3 py-1.5 rounded-lg"
              >
                Go to Rosters
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitActivity} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* Exercise Picker */}
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FitnessGram / PE Exercise
                  </label>
                  <select
                    value={exerciseId}
                    onChange={(e) => handleExerciseChange(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white font-medium"
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({formatActivityTypeBadge(ex.defaultType, ex.unit, ex)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Activity Type Toggle: Count, Time, Count (In(1-9)), Count (Y/N) */}
                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Activity Type{" "}
                    {isActivityTypeLocked && (
                      <span className="text-[10px] font-bold text-amber-700">
                        (Locked)
                      </span>
                    )}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                    {ACTIVITY_TYPE_OPTIONS.map((opt) => {
                      const active = activityType === opt.value;
                      const activeCls =
                        opt.value === "time"
                          ? "bg-white text-indigo-700 shadow-xs"
                          : opt.value === "count_1_9"
                          ? "bg-white text-teal-800 shadow-xs"
                          : opt.value === "count_yn"
                          ? "bg-white text-violet-800 shadow-xs"
                          : "bg-white text-[#0f4c81] shadow-xs";
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isActivityTypeLocked}
                          onClick={() => setActivityType(opt.value)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold transition disabled:cursor-not-allowed ${
                            active
                              ? activeCls
                              : "text-slate-600 hover:text-slate-900 disabled:opacity-40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {isActivityTypeLocked && (
                    <p className="text-[10px] text-amber-800 mt-1 leading-tight">
                      Locked because {editingRecordedCount} score
                      {editingRecordedCount === 1 ? "" : "s"} already recorded.
                    </p>
                  )}
                </div>

                {/* Date */}
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Activity Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
                  />
                </div>
              </div>

              {/* Activity Name, Fitness Test Assignment & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Assign to Fitness Test
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddTest((v) => !v)}
                      className="text-[11px] font-semibold text-sky-700 hover:underline"
                    >
                      {showAddTest ? "Cancel" : "+ New Test"}
                    </button>
                  </div>
                  {showAddTest ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newTestName}
                        onChange={(e) => setNewTestName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleQuickAddTest(e);
                          }
                        }}
                        placeholder="e.g., Spring Fitness Test"
                        className="flex-1 min-w-0 border border-sky-300 rounded-xl px-2.5 py-2 text-xs bg-white"
                      />
                      <button
                        type="button"
                        disabled={savingNewTest || !newTestName.trim()}
                        onClick={handleQuickAddTest}
                        className="px-2.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shrink-0"
                      >
                        {savingNewTest ? "..." : "Add"}
                      </button>
                    </div>
                  ) : (
                    <select
                      aria-label="Assign to Fitness Test"
                      value={fitnessTestId}
                      onChange={(e) => setFitnessTestId(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white font-medium"
                    >
                      <option value="">None (1-Off Activity)</option>
                      {fitnessTests.map((ft) => (
                        <option key={ft.id} value={ft.id}>
                          {ft.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Activity Name (Optional — auto-fills if blank)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={`e.g., Fall ${selectedExercise?.name || "Assessment"} — ${currentPeriodConfig.label}`}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Description / Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g., Track turf, windy conditions, makeup heats"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Student Selection Mode */}
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Students Included in Activity
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900">
                    {resolvedStudentIds.length} student(s) selected
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: "all", label: `All Students (${activePeriodStudents.length})` },
                    { id: "group", label: "By Student Group(s)" },
                    { id: "custom", label: "Pick Specific Students" },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setSelectionMode(mode.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        selectionMode === mode.id
                          ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                          : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}

                  {selectionMode !== "custom" && (
                    <select
                      value={genderFilter}
                      onChange={(e) => setGenderFilter(e.target.value)}
                      className="ml-auto border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium"
                    >
                      <option value="ALL">All Genders</option>
                      <option value="Female">Female Only</option>
                      <option value="Male">Male Only</option>
                    </select>
                  )}
                </div>

                {selectionMode === "group" && (
                  <div className="space-y-2 pt-1">
                    {availableGroups.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No groups assigned in {currentPeriodConfig.label} yet. Assign groups under the{" "}
                        <button
                          type="button"
                          onClick={onGoToRosters}
                          className="text-sky-700 underline font-semibold"
                        >
                          Rosters
                        </button>{" "}
                        tab, or use &ldquo;Pick Specific Students&rdquo;.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {availableGroups.map((grp) => {
                          const isChecked = selectedGroups.includes(grp);
                          const count = activePeriodStudents.filter(
                            (s) => s.group === grp
                          ).length;
                          return (
                            <button
                              key={grp}
                              type="button"
                              onClick={() => handleToggleGroupChip(grp)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                                isChecked
                                  ? "bg-emerald-700 border-emerald-800 text-white"
                                  : "bg-white border-slate-300 text-slate-700 hover:bg-emerald-50"
                              }`}
                            >
                              {isChecked ? "✓ " : ""}
                              {grp} ({count})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {selectionMode === "custom" && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomStudentIds(activePeriodStudents.map((s) => s.id))
                        }
                        className="text-xs text-sky-700 hover:underline font-semibold"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomStudentIds([])}
                        className="text-xs text-slate-500 hover:underline font-semibold"
                      >
                        Clear Selection
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-52 overflow-auto p-1">
                      {activePeriodStudents.map((stu) => {
                        const checked = customStudentIds.includes(stu.id);
                        return (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => handleToggleCustomStudent(stu.id)}
                            className={`px-2.5 py-2 rounded-lg border text-left text-xs transition ${
                              checked
                                ? "bg-emerald-700 border-emerald-800 text-white font-semibold"
                                : "bg-white border-slate-200 text-slate-800 hover:bg-sky-50"
                            }`}
                          >
                            <div className="text-[17px] font-semibold leading-tight truncate">
                              {checked ? "✓ " : ""}
                              {stu.lastName}, {stu.firstName}
                            </div>
                            <div
                              className={`text-[10px] truncate ${
                                checked ? "text-emerald-100" : "text-slate-400"
                              }`}
                            >
                              {stu.group || "Unassigned"}
                              {stu.gradeLevel ? ` • Gr ${stu.gradeLevel}` : ""}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                {editingActivity && (
                  <button
                    type="button"
                    disabled={creating}
                    onClick={cancelEditActivity}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={creating || resolvedStudentIds.length === 0}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-bold text-sm shadow-xs"
                >
                  {creating
                    ? editingActivity
                      ? "Saving Changes..."
                      : "Starting..."
                    : editingActivity
                    ? "Save Activity Changes"
                    : activityType === "time"
                    ? "Create & Open Stopwatch Timer →"
                    : "Create & Open Score Entry →"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Saved & In-Progress Activities List */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {currentPeriodConfig.label} Activities ({periodActivities.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            {groupedPeriodActivities.length > 1 && (
              <button
                type="button"
                onClick={toggleAllGroupsCollapsed}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
              >
                {allGroupsCollapsed ? "Expand All" : "Collapse All"}
              </button>
            )}
            <select
              aria-label="Filter by Fitness Test"
              value={filterTestId}
              onChange={(e) => setFilterTestId(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-medium"
            >
              <option value="ALL">All Fitness Tests &amp; 1-Offs</option>
              <option value="__ONEOFF__">1-Off Activities Only</option>
              {fitnessTests.map((ft) => (
                <option key={ft.id} value={ft.id}>
                  📋 {ft.name}
                </option>
              ))}
            </select>
            <select
              value={filterExerciseId}
              onChange={(e) => setFilterExerciseId(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">All Exercises</option>
              {exercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {periodActivities.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No activities recorded for {currentPeriodConfig.label} yet. Create one above to begin capturing FitnessGram scores.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {groupedPeriodActivities.map((group) => {
              const isCollapsed = Boolean(collapsedTestGroups[group.key]);
              return (
                <div key={group.key}>
                  {/* Collapsible Fitness Test Section Header */}
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleGroupCollapsed(group.key)}
                    className={`w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left transition ${
                      group.isOneOff
                        ? "bg-slate-50 hover:bg-slate-100/90"
                        : "bg-violet-50/70 hover:bg-violet-100/70"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-xs font-bold shrink-0 transition-transform ${
                          group.isOneOff
                            ? "bg-slate-200 text-slate-700"
                            : "bg-violet-200/80 text-violet-900"
                        }`}
                        aria-hidden="true"
                      >
                        {isCollapsed ? "▸" : "▾"}
                      </span>
                      <span
                        className={`text-sm font-extrabold truncate ${
                          group.isOneOff ? "text-slate-800" : "text-violet-950"
                        }`}
                      >
                        {group.isOneOff ? `⚡ ${group.label}` : `📋 ${group.label}`}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          group.isOneOff
                            ? "bg-slate-200/80 text-slate-700"
                            : "bg-violet-200/70 text-violet-900"
                        }`}
                      >
                        {group.activities.length}{" "}
                        {group.activities.length === 1 ? "activity" : "activities"}
                      </span>
                      {group.inProgressCount > 0 ? (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                          {group.inProgressCount} In Progress
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                          Completed
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      {isCollapsed ? "Click to expand" : "Click to collapse"}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {group.activities.map((act) => {
                        const total = Array.isArray(act.studentIds)
                          ? act.studentIds.length
                          : 0;
                        const recorded = countRecordedScores(act);
                        const isBeingEdited = editingActivity?.id === act.id;

                        return (
                          <div
                            key={act.id}
                            className={`p-4 pl-6 transition flex flex-wrap items-center justify-between gap-3 ${
                              isBeingEdited ? "bg-sky-50/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[17px] text-slate-900">
                                  {act.title}
                                </span>
                                {(() => {
                                  const resolvedType = normalizeActivityType(
                                    act.activityType,
                                    act
                                  );
                                  const pillCls =
                                    resolvedType === "time"
                                      ? "bg-indigo-100 text-indigo-800"
                                      : resolvedType === "count_1_9"
                                      ? "bg-teal-100 text-teal-800"
                                      : resolvedType === "count_yn"
                                      ? "bg-violet-100 text-violet-800"
                                      : "bg-sky-100 text-sky-800";
                                  const pillLabel =
                                    resolvedType === "time"
                                      ? "Timed"
                                      : formatActivityTypeBadge(resolvedType, "", act);
                                  return (
                                    <span
                                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${pillCls}`}
                                    >
                                      {pillLabel}
                                    </span>
                                  );
                                })()}
                                <span
                                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                    act.status === "completed"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {act.status === "completed"
                                    ? "Completed"
                                    : "In Progress"}
                                </span>
                              </div>
                              {act.description && (
                                <p className="text-xs text-slate-600">
                                  {act.description}
                                </p>
                              )}
                              <div className="text-xs text-slate-500">
                                {act.date} • {act.exerciseName}
                                {act.teacherUid || act.teacherName
                                  ? ` • ${getTeacherLabel(
                                      workspace,
                                      act.teacherUid,
                                      act.teacherName
                                    )}`
                                  : ""}{" "}
                                •{" "}
                                <strong>
                                  {recorded} / {total}
                                </strong>{" "}
                                recorded
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditActivity(act)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setOpenActivityId(act.id)}
                                className="px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
                              >
                                Open / Record
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Delete activity "${act.title}" and all its recorded scores?`
                                    )
                                  ) {
                                    deleteActivity(
                                      workspace.id,
                                      activeYear.id,
                                      act.id,
                                      demoMode
                                    );
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
