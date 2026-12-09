export function formatDuration(ms = 0) {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalTenths = Math.floor(safeMs / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return `${mm}:${ss}.${tenths}`;
}

export function parseTimeInputToMs(rawInput) {
  const clean = String(rawInput || "").trim();
  if (!clean) return null;

  if (clean.includes(":")) {
    const parts = clean.split(":");
    if (parts.length !== 2) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (
      Number.isNaN(mins) ||
      Number.isNaN(secs) ||
      mins < 0 ||
      secs < 0 ||
      secs >= 60
    ) {
      return null;
    }
    const totalMs = Math.round((mins * 60 + secs) * 1000);
    return totalMs > 0 ? totalMs : null;
  }

  const secs = Number(clean);
  if (Number.isNaN(secs) || secs <= 0) return null;
  return Math.round(secs * 1000);
}

export function normalizeGender(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return "";
  if (val === "m" || val === "male" || val === "boy" || val === "boys") {
    return "Male";
  }
  if (val === "f" || val === "female" || val === "girl" || val === "girls") {
    return "Female";
  }
  // Non-Binary is hidden from active options/reports for now
  if (
    val === "x" ||
    val === "nb" ||
    val === "non-binary" ||
    val === "nonbinary" ||
    val === "other"
  ) {
    return "";
  }
  return "";
}

export function normalizeGrade(raw) {
  const clean = String(raw || "")
    .trim()
    .replace(/(st|nd|rd|th)$/i, "");
  return clean;
}

export function escapeCsvCell(value) {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, rows) {
  const csvContent = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getTodayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatScoreValue(result, activityType, unit = "") {
  if (!result) return "—";
  if (result.status === "absent") return "Absent";
  if (result.status === "exempt") return "Exempt";
  if (activityType === "time") {
    return result.timeMs != null && result.timeMs > 0
      ? formatDuration(result.timeMs)
      : "—";
  }
  if (
    typeof result.rightPass === "boolean" ||
    typeof result.leftPass === "boolean"
  ) {
    const r = result.rightPass ? "Y" : "N";
    const l = result.leftPass ? "Y" : "N";
    return `R:${r} L:${l}`;
  }
  if (result.count != null && result.count !== "") {
    if (
      (activityType === "count_1_9" || String(unit || "").includes("1-9")) &&
      Number(result.count) === 9
    ) {
      return "9 (Pass)";
    }
    return unit ? `${result.count} ${unit}` : String(result.count);
  }
  return "—";
}
