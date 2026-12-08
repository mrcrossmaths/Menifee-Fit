import { formatDuration, formatScoreValue } from "./formatters";
import {
  DEFAULT_FITNESS_STANDARDS,
  evaluatePerformanceLevel,
} from "./fitnessStandards";

function computeDelta(firstEntry, latestEntry, isTimed, unit = "") {
  if (!firstEntry || !latestEntry) {
    return { deltaDisplay: "—", improved: null };
  }
  if (isTimed) {
    if (!(firstEntry.timeMs > 0) || !(latestEntry.timeMs > 0)) {
      return { deltaDisplay: "—", improved: null };
    }
    const diffMs = latestEntry.timeMs - firstEntry.timeMs; // negative = faster
    const absSec = Math.abs(diffMs) / 1000;
    if (Math.abs(diffMs) < 100) {
      return { deltaDisplay: "No change", improved: null };
    }
    if (diffMs < 0) {
      return { deltaDisplay: `-${absSec.toFixed(1)}s faster`, improved: true };
    }
    return { deltaDisplay: `+${absSec.toFixed(1)}s`, improved: false };
  }
  if (firstEntry.count === null || latestEntry.count === null) {
    return { deltaDisplay: "—", improved: null };
  }
  const diff = Number((latestEntry.count - firstEntry.count).toFixed(2));
  if (diff === 0) {
    return { deltaDisplay: "No change", improved: null };
  }
  const cleanUnit =
    unit && !String(unit).includes("R/L") && !String(unit).includes("1-9")
      ? ` ${unit}`
      : "";
  if (diff > 0) {
    return { deltaDisplay: `+${diff}${cleanUnit}`, improved: true };
  }
  return { deltaDisplay: `${diff}${cleanUnit}`, improved: false };
}

/**
 * Computes a complete year snapshot, single-exercise snapshot, OR single/multi Fitness Test
 * progression snapshot for a single student — including school performance level badges.
 */
export function buildStudentProgressSnapshot({
  student,
  activities = [],
  exercises = [],
  scope = "full_year", // "fitness_tests" | "full_year" | "exercise"
  exerciseIdFilter = "",
  selectedTests = [], // ordered [{ id, name }] when scope === "fitness_tests"
  standards = DEFAULT_FITNESS_STANDARDS,
}) {
  const chronologicalActivities = [...(activities || [])].sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || ""))
  );

  const selectedTestIdSet = new Set(
    (selectedTests || []).map((t) => t.id).filter(Boolean)
  );
  const isFitnessTestsScope =
    scope === "fitness_tests" && selectedTestIdSet.size > 0;

  const relevantExercises =
    scope === "exercise" && exerciseIdFilter
      ? exercises.filter((ex) => ex.id === exerciseIdFilter)
      : exercises;

  // Map exerciseId -> list of attempts for this student
  const attemptsByExercise = {};
  // Map exerciseId -> testId -> latest recorded/status entry in that test
  const attemptsByExerciseAndTest = {};
  const exercisesPresentInSelectedTests = new Set();
  const timeline = [];

  chronologicalActivities.forEach((act) => {
    if (
      scope === "exercise" &&
      exerciseIdFilter &&
      act.exerciseId !== exerciseIdFilter
    ) {
      return;
    }
    if (isFitnessTestsScope) {
      if (!act.fitnessTestId || !selectedTestIdSet.has(act.fitnessTestId)) {
        return;
      }
      exercisesPresentInSelectedTests.add(act.exerciseId);
    }

    const res = act.results?.[student.id];
    if (!res) return;

    const isTimed = act.activityType === "time";
    const isRecorded =
      res.status === "recorded" &&
      (isTimed
        ? Number(res.timeMs) > 0
        : res.count !== null && res.count !== undefined && res.count !== "");

    if (!isRecorded && res.status !== "absent" && res.status !== "exempt") {
      return;
    }

    const displayScore = formatScoreValue(res, act.activityType, act.unit || "");
    const level = evaluatePerformanceLevel({
      exerciseId: act.exerciseId,
      activityType: act.activityType,
      gender: student.gender || res.gender || "",
      count: isRecorded && !isTimed ? Number(res.count) : null,
      timeMs: isRecorded && isTimed ? Number(res.timeMs) : null,
      status: res.status || "recorded",
      standards,
    });

    const entry = {
      activityId: act.id,
      date: act.date || "",
      title: act.title || act.exerciseName || "",
      fitnessTestId: act.fitnessTestId || "",
      fitnessTestName: act.fitnessTestName || "",
      exerciseId: act.exerciseId,
      exerciseName: act.exerciseName || "",
      activityType: act.activityType,
      unit: act.unit || "",
      status: res.status || "recorded",
      count: isRecorded && !isTimed ? Number(res.count) : null,
      timeMs: isRecorded && isTimed ? Number(res.timeMs) : null,
      rightPass: res.rightPass,
      leftPass: res.leftPass,
      note: res.note || "",
      displayScore,
      level,
    };

    timeline.push(entry);

    if (isFitnessTestsScope && act.fitnessTestId) {
      if (!attemptsByExerciseAndTest[act.exerciseId]) {
        attemptsByExerciseAndTest[act.exerciseId] = {};
      }
      // Keep the latest recorded score for that exercise within that test (or status if none recorded)
      const prev = attemptsByExerciseAndTest[act.exerciseId][act.fitnessTestId];
      if (!prev || isRecorded || prev.status !== "recorded") {
        attemptsByExerciseAndTest[act.exerciseId][act.fitnessTestId] = entry;
      }
    }

    if (isRecorded) {
      if (!attemptsByExercise[act.exerciseId]) {
        attemptsByExercise[act.exerciseId] = [];
      }
      attemptsByExercise[act.exerciseId].push(entry);
    }
  });

  // Include any exercise that appears in attempts or selected tests even if custom exercise was deleted
  let exerciseList = [...relevantExercises];
  if (isFitnessTestsScope && exercisesPresentInSelectedTests.size > 0) {
    exerciseList = exerciseList.filter((ex) =>
      exercisesPresentInSelectedTests.has(ex.id)
    );
  }
  Object.entries(attemptsByExercise).forEach(([exId, list]) => {
    if (!exerciseList.some((e) => e.id === exId) && list.length > 0) {
      exerciseList.push({
        id: exId,
        name: list[0].exerciseName || exId,
        defaultType: list[0].activityType,
        unit: list[0].unit || "",
      });
    }
  });

  const exerciseSummaries = exerciseList.map((ex) => {
    const list = attemptsByExercise[ex.id] || [];
    const isTimed =
      list.length > 0 ? list[0].activityType === "time" : ex.defaultType === "time";

    if (list.length === 0) {
      return {
        exerciseId: ex.id,
        exerciseName: ex.name,
        activityType: isTimed ? "time" : "count",
        unit: ex.unit || "",
        attemptCount: 0,
        firstDisplay: "—",
        firstDate: "",
        latestDisplay: "—",
        latestDate: "",
        latestLevel: { tier: "none", label: "", tone: "slate" },
        bestDisplay: "—",
        deltaDisplay: "—",
        improved: null,
        attempts: [],
      };
    }

    const first = list[0];
    const latest = list[list.length - 1];

    let best = list[0];
    list.forEach((item) => {
      if (isTimed) {
        if (item.timeMs < best.timeMs) best = item;
      } else if (item.count > best.count) {
        best = item;
      }
    });

    const { deltaDisplay, improved } =
      list.length >= 2
        ? computeDelta(first, latest, isTimed, ex.unit || "")
        : { deltaDisplay: "—", improved: null };

    return {
      exerciseId: ex.id,
      exerciseName: ex.name,
      activityType: isTimed ? "time" : "count",
      unit: ex.unit || "",
      attemptCount: list.length,
      firstDisplay: first.displayScore,
      firstDate: first.date,
      latestDisplay: latest.displayScore,
      latestDate: latest.date,
      latestLevel: latest.level || { tier: "none", label: "", tone: "slate" },
      bestDisplay: best.displayScore,
      deltaDisplay,
      improved,
      attempts: list.map((a) => ({
        date: a.date,
        title: a.title,
        displayScore: a.displayScore,
        count: a.count,
        timeMs: a.timeMs,
      })),
    };
  });

  // Build Fitness Test comparison matrix when reporting by 1 or more Fitness Tests
  let testComparison = null;
  if (isFitnessTestsScope) {
    const orderedTests = selectedTests.map((t) => ({ id: t.id, name: t.name }));
    const rows = exerciseList.map((ex) => {
      const exMap = attemptsByExerciseAndTest[ex.id] || {};
      const isTimed = ex.defaultType === "time";
      const byTest = orderedTests.map((t) => {
        const hit = exMap[t.id] || null;
        return {
          testId: t.id,
          testName: t.name,
          displayScore: hit ? hit.displayScore : "—",
          date: hit?.date || "",
          status: hit?.status || "",
          count: hit?.count ?? null,
          timeMs: hit?.timeMs ?? null,
          note: hit?.note || "",
          level: hit?.level || { tier: "none", label: "", tone: "slate" },
        };
      });

      const recordedCells = byTest.filter(
        (c) =>
          c.status === "recorded" &&
          (isTimed ? c.timeMs > 0 : c.count !== null && c.count !== undefined)
      );
      const firstRec = recordedCells[0] || null;
      const latestRec =
        recordedCells.length > 0
          ? recordedCells[recordedCells.length - 1]
          : null;

      let bestRec = firstRec;
      recordedCells.forEach((c) => {
        if (!bestRec) {
          bestRec = c;
          return;
        }
        if (isTimed ? c.timeMs < bestRec.timeMs : c.count > bestRec.count) {
          bestRec = c;
        }
      });

      const { deltaDisplay, improved } =
        recordedCells.length >= 2
          ? computeDelta(firstRec, latestRec, isTimed, ex.unit || "")
          : { deltaDisplay: "—", improved: null };

      return {
        exerciseId: ex.id,
        exerciseName: ex.name,
        activityType: isTimed ? "time" : "count",
        unit: ex.unit || "",
        byTest,
        bestDisplay: bestRec ? bestRec.displayScore : "—",
        latestLevel: latestRec?.level || { tier: "none", label: "", tone: "slate" },
        deltaDisplay,
        improved,
      };
    });

    testComparison = {
      mode: orderedTests.length === 1 ? "single_test" : "multi_test",
      tests: orderedTests,
      rows,
    };
  }

  return {
    student: {
      id: student.id,
      firstName: student.firstName || "",
      lastName: student.lastName || "",
      gender: student.gender || "",
      gradeLevel: student.gradeLevel || "",
      period: student.period,
      group: student.group || "",
    },
    testComparison,
    exerciseSummaries,
    timeline: [...timeline].reverse(), // most recent first for reading
  };
}

/**
 * Computes Class Summary statistics for a given exercise or specific activity session.
 */
export function buildClassActivitySummary({
  students = [],
  activities = [],
  mode = "activity", // "activity" | "exercise"
  selectedActivityId = "",
  selectedExercise = null,
}) {
  const isTimed =
    mode === "activity"
      ? activities.find((a) => a.id === selectedActivityId)?.activityType === "time"
      : selectedExercise?.defaultType === "time";

  const unit =
    mode === "activity"
      ? activities.find((a) => a.id === selectedActivityId)?.unit || ""
      : selectedExercise?.unit || "";

  const rows = [];

  if (mode === "activity") {
    const act = activities.find((a) => a.id === selectedActivityId);
    if (!act) {
      return {
        isTimed: false,
        unit: "",
        totalTargeted: 0,
        recordedCount: 0,
        absentCount: 0,
        exemptCount: 0,
        avgDisplay: "—",
        bestDisplay: "—",
        rangeDisplay: "—",
        femaleAvgDisplay: "—",
        maleAvgDisplay: "—",
        avgNumeric: null,
        rows: [],
      };
    }

    const stuById = new Map(students.map((s) => [s.id, s]));
    const ids =
      Array.isArray(act.studentIds) && act.studentIds.length > 0
        ? act.studentIds
        : Object.keys(act.results || {});

    ids.forEach((id) => {
      const stu = stuById.get(id) || act.results?.[id] || {};
      const res = act.results?.[id];
      const value =
        res?.status === "recorded"
          ? isTimed
            ? Number(res.timeMs) > 0
              ? Number(res.timeMs)
              : null
            : res.count !== null && res.count !== undefined && res.count !== ""
            ? Number(res.count)
            : null
          : null;

      rows.push({
        id,
        firstName: stu.firstName || res?.firstName || "",
        lastName: stu.lastName || res?.lastName || "",
        gender: stu.gender || res?.gender || "",
        gradeLevel: stu.gradeLevel || res?.gradeLevel || "",
        period: stu.period || act.period,
        date: act.date || "",
        status: res?.status || "pending",
        value,
        displayScore:
          res?.status === "absent"
            ? "Absent"
            : res?.status === "exempt"
            ? "Exempt"
            : value !== null
            ? isTimed
              ? formatDuration(value)
              : `${value}${unit ? ` ${unit}` : ""}`
            : "Not Recorded",
      });
    });
  } else if (selectedExercise) {
    // Exercise-wide summary: pick latest recorded score per student in selected period(s)
    const matchingActs = [...activities]
      .filter((a) => a.exerciseId === selectedExercise.id)
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

    const latestByStudent = new Map();
    matchingActs.forEach((act) => {
      Object.entries(act.results || {}).forEach(([stuId, res]) => {
        if (!res) return;
        const val =
          res.status === "recorded"
            ? act.activityType === "time"
              ? Number(res.timeMs) > 0
                ? Number(res.timeMs)
                : null
              : res.count !== null && res.count !== undefined && res.count !== ""
              ? Number(res.count)
              : null
            : null;
        const prev = latestByStudent.get(stuId);
        if (val !== null || !prev || prev.value === null) {
          latestByStudent.set(stuId, {
            res,
            value: val,
            date: act.date || "",
            activityType: act.activityType,
            unit: act.unit || unit,
          });
        }
      });
    });

    students.forEach((stu) => {
      const hit = latestByStudent.get(stu.id);
      const val = hit?.value ?? null;
      const status = hit?.res?.status || "pending";
      const rowTimed = hit ? hit.activityType === "time" : isTimed;
      rows.push({
        id: stu.id,
        firstName: stu.firstName || "",
        lastName: stu.lastName || "",
        gender: stu.gender || "",
        gradeLevel: stu.gradeLevel || "",
        period: stu.period,
        date: hit?.date || "",
        status,
        value: val,
        displayScore:
          status === "absent"
            ? "Absent"
            : status === "exempt"
            ? "Exempt"
            : val !== null
            ? rowTimed
              ? formatDuration(val)
              : `${val}${unit ? ` ${unit}` : ""}`
            : "Not Recorded",
      });
    });
  }

  const recordedRows = rows.filter((r) => r.value !== null);
  const absentCount = rows.filter((r) => r.status === "absent").length;
  const exemptCount = rows.filter((r) => r.status === "exempt").length;

  const formatMetric = (num) => {
    if (num === null || num === undefined || Number.isNaN(num)) return "—";
    if (isTimed) return formatDuration(num);
    return `${Number(num.toFixed(1))}${unit ? ` ${unit}` : ""}`;
  };

  let avgNumeric = null;
  let bestNumeric = null;
  let minNumeric = null;
  let maxNumeric = null;

  if (recordedRows.length > 0) {
    const vals = recordedRows.map((r) => r.value);
    avgNumeric = vals.reduce((sum, v) => sum + v, 0) / vals.length;
    minNumeric = Math.min(...vals);
    maxNumeric = Math.max(...vals);
    bestNumeric = isTimed ? minNumeric : maxNumeric;
  }

  const femaleVals = recordedRows
    .filter((r) => String(r.gender || "").toLowerCase() === "female")
    .map((r) => r.value);
  const maleVals = recordedRows
    .filter((r) => String(r.gender || "").toLowerCase() === "male")
    .map((r) => r.value);

  const femaleAvg =
    femaleVals.length > 0
      ? femaleVals.reduce((a, b) => a + b, 0) / femaleVals.length
      : null;
  const maleAvg =
    maleVals.length > 0
      ? maleVals.reduce((a, b) => a + b, 0) / maleVals.length
      : null;

  // Sort recorded best-first, then non-recorded alphabetically
  const sortedRows = [...rows].sort((a, b) => {
    if (a.value !== null && b.value !== null) {
      return isTimed ? a.value - b.value : b.value - a.value;
    }
    if (a.value !== null) return -1;
    if (b.value !== null) return 1;
    return `${a.lastName} ${a.firstName}`.localeCompare(
      `${b.lastName} ${b.firstName}`
    );
  });

  return {
    isTimed,
    unit,
    totalTargeted: rows.length,
    recordedCount: recordedRows.length,
    absentCount,
    exemptCount,
    avgNumeric,
    avgDisplay: formatMetric(avgNumeric),
    bestDisplay: formatMetric(bestNumeric),
    rangeDisplay:
      recordedRows.length > 0
        ? isTimed
          ? `${formatDuration(minNumeric)} – ${formatDuration(maxNumeric)}`
          : `${minNumeric} – ${maxNumeric}${unit ? ` ${unit}` : ""}`
        : "—",
    femaleAvgDisplay: formatMetric(femaleAvg),
    maleAvgDisplay: formatMetric(maleAvg),
    rows: sortedRows,
  };
}
