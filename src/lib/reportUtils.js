import { formatDuration } from "./formatters";

/**
 * Computes a complete year snapshot (or single-exercise snapshot) for a single student
 * from all activities in the school year.
 */
export function buildStudentProgressSnapshot({
  student,
  activities = [],
  exercises = [],
  scope = "full_year", // "full_year" | "exercise"
  exerciseIdFilter = "",
}) {
  const chronologicalActivities = [...(activities || [])].sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || ""))
  );

  const relevantExercises =
    scope === "exercise" && exerciseIdFilter
      ? exercises.filter((ex) => ex.id === exerciseIdFilter)
      : exercises;

  // Map exerciseId -> list of attempts for this student
  const attemptsByExercise = {};
  const timeline = [];

  chronologicalActivities.forEach((act) => {
    if (scope === "exercise" && exerciseIdFilter && act.exerciseId !== exerciseIdFilter) {
      return;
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

    const entry = {
      activityId: act.id,
      date: act.date || "",
      title: act.title || act.exerciseName || "",
      exerciseId: act.exerciseId,
      exerciseName: act.exerciseName || "",
      activityType: act.activityType,
      unit: act.unit || "",
      status: res.status || "recorded",
      count: isRecorded && !isTimed ? Number(res.count) : null,
      timeMs: isRecorded && isTimed ? Number(res.timeMs) : null,
      note: res.note || "",
      displayScore:
        res.status === "absent"
          ? "Absent"
          : res.status === "exempt"
          ? "Exempt"
          : isTimed
          ? formatDuration(res.timeMs)
          : `${res.count}${act.unit ? ` ${act.unit}` : ""}`,
    };

    timeline.push(entry);

    if (isRecorded) {
      if (!attemptsByExercise[act.exerciseId]) {
        attemptsByExercise[act.exerciseId] = [];
      }
      attemptsByExercise[act.exerciseId].push(entry);
    }
  });

  // Include any exercise that appears in attempts even if custom exercise was later deleted
  const exerciseList = [...relevantExercises];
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

    let deltaDisplay = "—";
    let improved = null;
    if (list.length >= 2) {
      if (isTimed) {
        const diffMs = latest.timeMs - first.timeMs; // negative = faster (improved)
        const absSec = Math.abs(diffMs) / 1000;
        if (Math.abs(diffMs) < 100) {
          deltaDisplay = "No change";
          improved = null;
        } else if (diffMs < 0) {
          deltaDisplay = `-${absSec.toFixed(1)}s faster`;
          improved = true;
        } else {
          deltaDisplay = `+${absSec.toFixed(1)}s`;
          improved = false;
        }
      } else {
        const diff = Number((latest.count - first.count).toFixed(2));
        if (diff === 0) {
          deltaDisplay = "No change";
          improved = null;
        } else if (diff > 0) {
          deltaDisplay = `+${diff}${ex.unit ? ` ${ex.unit}` : ""}`;
          improved = true;
        } else {
          deltaDisplay = `${diff}${ex.unit ? ` ${ex.unit}` : ""}`;
          improved = false;
        }
      }
    }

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

  return {
    student: {
      id: student.id,
      firstName: student.firstName || "",
      lastName: student.lastName || "",
      studentId: student.studentId || "",
      gender: student.gender || "",
      gradeLevel: student.gradeLevel || "",
      period: student.period,
      group: student.group || "",
    },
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
        studentId: stu.studentId || res?.studentId || "",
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
        studentId: stu.studentId || "",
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
