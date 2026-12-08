import { formatDuration, normalizeGender, parseTimeInputToMs } from "./formatters.js";

export const DEFAULT_LEVEL_LABELS = {
  exceeds: "Exceeds",
  passing: "Passing",
  needsImprovement: "Needs Improvement",
};

export const DEFAULT_FITNESS_STANDARDS = {
  levelLabels: { ...DEFAULT_LEVEL_LABELS },
  byExercise: {
    curlups: {
      Female: { passing: 18, exceeds: 32 },
      Male: { passing: 21, exceeds: 36 },
    },
    pushups: {
      Female: { passing: 7, exceeds: 15 },
      Male: { passing: 14, exceeds: 25 },
    },
    mile: {
      // Timed thresholds stored in ms (lower / faster is better)
      Female: { passing: 630000, exceeds: 510000 }, // 10:30.0 / 08:30.0
      Male: { passing: 540000, exceeds: 435000 }, // 09:00.0 / 07:15.0
    },
    pacer: {
      Female: { passing: 23, exceeds: 41 },
      Male: { passing: 32, exceeds: 52 },
    },
    shoulder_stretch: {
      Female: { passing: 2, exceeds: null },
      Male: { passing: 2, exceeds: null },
    },
    trunk_lift: {
      Female: { passing: 9, exceeds: null },
      Male: { passing: 9, exceeds: null },
    },
  },
};

export function getResolvedFitnessStandards(workspace) {
  const custom = workspace?.fitnessStandards || {};
  const levelLabels = {
    exceeds:
      String(custom?.levelLabels?.exceeds || "").trim() ||
      DEFAULT_LEVEL_LABELS.exceeds,
    passing:
      String(custom?.levelLabels?.passing || "").trim() ||
      DEFAULT_LEVEL_LABELS.passing,
    needsImprovement:
      String(custom?.levelLabels?.needsImprovement || "").trim() ||
      DEFAULT_LEVEL_LABELS.needsImprovement,
  };

  const mergedByExercise = {};
  Object.entries(DEFAULT_FITNESS_STANDARDS.byExercise).forEach(([exId, genders]) => {
    mergedByExercise[exId] = {
      Female: { ...genders.Female },
      Male: { ...genders.Male },
    };
  });

  if (custom?.byExercise && typeof custom.byExercise === "object") {
    Object.entries(custom.byExercise).forEach(([exId, genderMap]) => {
      if (!genderMap || typeof genderMap !== "object") return;
      const base = mergedByExercise[exId] || {
        Female: { passing: null, exceeds: null },
        Male: { passing: null, exceeds: null },
      };
      mergedByExercise[exId] = {
        Female:
          genderMap.Female && typeof genderMap.Female === "object"
            ? {
                passing:
                  genderMap.Female.passing === "" || genderMap.Female.passing === undefined
                    ? null
                    : genderMap.Female.passing,
                exceeds:
                  genderMap.Female.exceeds === "" || genderMap.Female.exceeds === undefined
                    ? null
                    : genderMap.Female.exceeds,
              }
            : base.Female,
        Male:
          genderMap.Male && typeof genderMap.Male === "object"
            ? {
                passing:
                  genderMap.Male.passing === "" || genderMap.Male.passing === undefined
                    ? null
                    : genderMap.Male.passing,
                exceeds:
                  genderMap.Male.exceeds === "" || genderMap.Male.exceeds === undefined
                    ? null
                    : genderMap.Male.exceeds,
              }
            : base.Male,
      };
    });
  }

  return { levelLabels, byExercise: mergedByExercise };
}

export function formatStandardInputValue(value, isTimed) {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  if (isTimed) {
    return num > 0 ? formatDuration(num) : "";
  }
  return String(num);
}

export function parseStandardInputValue(raw, isTimed) {
  const clean = String(raw || "").trim();
  if (!clean) return null;
  if (isTimed) {
    const ms = parseTimeInputToMs(clean);
    return ms && ms > 0 ? ms : NaN;
  }
  const num = Number(clean);
  return Number.isFinite(num) && num >= 0 ? num : NaN;
}

/**
 * Evaluates a student's score against the school's configured performance levels
 * for their gender and exercise.
 */
export function evaluatePerformanceLevel({
  exerciseId,
  activityType = "count",
  gender = "",
  count = null,
  timeMs = null,
  status = "recorded",
  standards = DEFAULT_FITNESS_STANDARDS,
}) {
  if (status !== "recorded") {
    return { tier: "none", label: "", tone: "slate" };
  }
  const isTimed = activityType === "time";
  const numericVal = isTimed
    ? Number(timeMs) > 0
      ? Number(timeMs)
      : null
    : count !== null && count !== undefined && count !== ""
    ? Number(count)
    : null;

  if (numericVal === null || !Number.isFinite(numericVal)) {
    return { tier: "none", label: "", tone: "slate" };
  }

  const normGen = normalizeGender(gender);
  if (normGen !== "Female" && normGen !== "Male") {
    return { tier: "none", label: "", tone: "slate" };
  }

  const rule = standards?.byExercise?.[exerciseId]?.[normGen];
  if (!rule) {
    return { tier: "none", label: "", tone: "slate" };
  }

  const passingVal =
    rule.passing !== null && rule.passing !== undefined && rule.passing !== ""
      ? Number(rule.passing)
      : null;
  const exceedsVal =
    rule.exceeds !== null && rule.exceeds !== undefined && rule.exceeds !== ""
      ? Number(rule.exceeds)
      : null;

  if (passingVal === null && exceedsVal === null) {
    return { tier: "none", label: "", tone: "slate" };
  }

  const labels = standards?.levelLabels || DEFAULT_LEVEL_LABELS;

  if (isTimed) {
    if (exceedsVal !== null && numericVal <= exceedsVal) {
      return {
        tier: "exceeds",
        label: labels.exceeds || "Exceeds",
        tone: "indigo",
      };
    }
    if (passingVal !== null && numericVal <= passingVal) {
      return {
        tier: "passing",
        label: labels.passing || "Passing",
        tone: "emerald",
      };
    }
    return {
      tier: "needs_improvement",
      label: labels.needsImprovement || "Needs Improvement",
      tone: "amber",
    };
  }

  if (exceedsVal !== null && numericVal >= exceedsVal) {
    return {
      tier: "exceeds",
      label: labels.exceeds || "Exceeds",
      tone: "indigo",
    };
  }
  if (passingVal !== null && numericVal >= passingVal) {
    return {
      tier: "passing",
      label: labels.passing || "Passing",
      tone: "emerald",
    };
  }
  return {
    tier: "needs_improvement",
    label: labels.needsImprovement || "Needs Improvement",
    tone: "amber",
  };
}
