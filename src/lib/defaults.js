export const DEFAULT_EXERCISES = [
  {
    id: "curlups",
    name: "Curl-Ups",
    defaultType: "count",
    unit: "reps",
    category: "FitnessGram",
    description: "Abdominal strength and endurance cadence curl-ups",
    isDefault: true,
  },
  {
    id: "pushups",
    name: "Push-Ups",
    defaultType: "count",
    unit: "reps",
    category: "FitnessGram",
    description: "90-degree cadence push-ups for upper body strength",
    isDefault: true,
  },
  {
    id: "mile",
    name: "Mile Run",
    defaultType: "time",
    unit: "time",
    category: "FitnessGram",
    description: "One-mile aerobic capacity run (stopwatch timer)",
    isDefault: true,
  },
  {
    id: "pacer",
    name: "PACER Run",
    defaultType: "count",
    unit: "laps",
    category: "FitnessGram",
    description: "Progressive Aerobic Cardiovascular Endurance Run laps",
    isDefault: true,
  },
  {
    id: "shoulder_stretch",
    name: "Shoulder Stretch",
    defaultType: "count",
    unit: "sides (0-2)",
    category: "FitnessGram",
    description: "Upper body flexibility (0 = Neither, 1 = One side, 2 = Both sides)",
    isDefault: true,
  },
  {
    id: "trunk_lift",
    name: "Trunk Lift (Trunk Fit)",
    defaultType: "count",
    unit: "inches",
    category: "FitnessGram",
    description: "Trunk extensor strength and flexibility (measured in inches)",
    isDefault: true,
  },
];

export const PERIOD_NUMBERS = [1, 2, 3, 4, 5, 6];

export function createDefaultPeriods() {
  return PERIOD_NUMBERS.map((num) => ({
    number: num,
    label: `Period ${num}`,
    groups: ["Group A", "Group B"],
  }));
}

export function getSuggestedSchoolYearLabel(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 6 = Jul
  if (month >= 6) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

export function generateJoinCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export function generateId(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export const THEME_PRESETS = [
  { label: "Menifee Blue", hex: "#0f4c81" },
  { label: "Emerald Track", hex: "#065f46" },
  { label: "Navy Athletic", hex: "#1e3a8a" },
  { label: "Crimson", hex: "#881337" },
  { label: "Slate", hex: "#0f172a" },
];
