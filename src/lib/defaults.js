export const SUPER_ADMIN_EMAILS = ["ddprophoto@gmail.com"];

export function isSuperAdminEmail(email) {
  return SUPER_ADMIN_EMAILS.includes(String(email || "").trim().toLowerCase());
}

export const ACTIVITY_TYPE_OPTIONS = [
  {
    value: "count",
    label: "Count",
    shortLabel: "Count",
    defaultUnit: "reps",
  },
  {
    value: "time",
    label: "Time (Stopwatch)",
    shortLabel: "Timed",
    defaultUnit: "time",
  },
  {
    value: "count_1_9",
    label: "Count (In(1-9))",
    shortLabel: "Count (In(1-9))",
    defaultUnit: "in (1-9)",
  },
  {
    value: "count_yn",
    label: "Count (Y/N)",
    shortLabel: "Count (Y/N)",
    defaultUnit: "R/L (Y/N)",
  },
];

export function normalizeActivityType(rawType, meta = null) {
  if (rawType === "time") return "time";
  if (rawType === "count_1_9") return "count_1_9";
  if (rawType === "count_yn") return "count_yn";

  // Backwards compatibility for legacy saved activities/exercises stored with "count"
  if (meta && typeof meta === "object") {
    const id = String(meta.exerciseId || meta.id || "").toLowerCase();
    const name = String(meta.exerciseName || meta.name || "").toLowerCase();
    const unit = String(meta.unit || "").toLowerCase();
    if (
      id === "shoulder_stretch" ||
      id === "shoulderstretch" ||
      name.includes("shoulder") ||
      unit.includes("y/n")
    ) {
      return "count_yn";
    }
    if (
      id === "trunk_lift" ||
      id === "trunklift" ||
      name.includes("trunk") ||
      unit.includes("1-9")
    ) {
      return "count_1_9";
    }
  }
  return "count";
}

export function getDefaultUnitForActivityType(rawType, fallbackUnit = "reps") {
  const t = normalizeActivityType(rawType);
  if (t === "time") return "time";
  if (t === "count_1_9") return "in (1-9)";
  if (t === "count_yn") return "R/L (Y/N)";
  const clean = String(fallbackUnit || "").trim();
  if (!clean || clean === "time" || clean === "in (1-9)" || clean === "R/L (Y/N)") {
    return "reps";
  }
  return clean;
}

export function formatActivityTypeBadge(rawType, unit = "", meta = null) {
  const t = normalizeActivityType(rawType, meta);
  if (t === "time") return "Time";
  if (t === "count_1_9") return "Count (In(1-9))";
  if (t === "count_yn") return "Count (Y/N)";
  return unit ? `Count (${unit})` : "Count";
}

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
    defaultType: "count_yn",
    unit: "R/L (Y/N)",
    category: "FitnessGram",
    description: "Upper body flexibility — Right Hand Over (Y/N) & Left Hand Over (Y/N), defaults to Yes",
    isDefault: true,
  },
  {
    id: "trunk_lift",
    name: "Trunk Lift (Trunk Fit)",
    defaultType: "count_1_9",
    unit: "in (1-9)",
    category: "FitnessGram",
    description: "Trunk extensor strength and flexibility — score 1–9 inches (9 = Passing)",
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

export function resizeLogoFileToDataUrl(file, maxSize = 280) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Could not read selected image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format."));
      img.onload = () => {
        const scale = Math.min(
          1,
          maxSize / Math.max(img.width || 1, img.height || 1)
        );
        const width = Math.max(1, Math.round((img.width || maxSize) * scale));
        const height = Math.max(1, Math.round((img.height || maxSize) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export const THEME_PRESETS = [
  { label: "Menifee Blue", hex: "#0f4c81" },
  { label: "Emerald Track", hex: "#065f46" },
  { label: "Navy Athletic", hex: "#1e3a8a" },
  { label: "Crimson", hex: "#881337" },
  { label: "Slate", hex: "#0f172a" },
];
