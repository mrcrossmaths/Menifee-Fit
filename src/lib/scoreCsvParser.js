import {
  formatDuration,
  normalizeGender,
  normalizeGrade,
  parseTimeInputToMs,
} from "./formatters.js";

const META_HEADER_ALIASES = {
  firstName: ["first name", "firstname", "first", "fname"],
  lastName: ["last name", "lastname", "last", "lname"],
  fullName: ["student name", "student", "name", "full name", "fullname"],
  // Recognized solely so any Student ID column in pasted spreadsheets is discarded
  ignoredStudentId: [
    "student id",
    "studentid",
    "stu id",
    "stuid",
    "id",
    "sid",
    "local id",
    "state id",
    "ssid",
    "perm id",
  ],
  gender: ["gender", "gndr", "sex", "gen"],
  gradeLevel: ["grade", "grade level", "gradelevel", "gr"],
  period: ["period", "per", "p", "class period"],
  date: ["date", "test date", "activity date", "assessment date"],
  group: ["group", "team", "squad"],
  singleScore: [
    "score",
    "result",
    "value",
    "count",
    "reps",
    "time",
    "laps",
    "inches",
    "mark",
  ],
  ignoredMeta: ["school year", "year", "teacher", "status", "rank", "overall rank"],
};

const EXERCISE_SYNONYMS = {
  curlups: ["curlups", "curlup", "situps", "situp", "abdominalcurlups"],
  pushups: ["pushups", "pushup", "90degreepushups"],
  mile: ["milerun", "mile", "1milerun", "1mile", "onemile", "onemilerun"],
  pacer: ["pacer", "pacertest", "pacerlaps", "shuttlerun"],
  trunklift: ["trunklift", "trunk"],
  shoulderstretch: ["shoulderstretch", "shoulder"],
};

function detectDelimiter(text) {
  const sample = text
    .split(/\r?\n/)
    .find((line) => line.trim().length > 0);
  if (!sample) return ",";
  const tabCount = (sample.match(/\t/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  return tabCount > commaCount ? "\t" : ",";
}

function splitCsvLine(line, delimiter) {
  if (delimiter === "\t") {
    return line.split("\t").map((cell) => cell.trim());
  }
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeHeaderKey(header) {
  return String(header || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function normalizeExerciseSlug(raw) {
  return String(raw || "")
    .replace(/^\uFEFF/, "")
    .replace(/\([^)]*\)/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function matchMetaField(header) {
  const key = normalizeHeaderKey(header);
  if (!key) return null;
  for (const [field, aliases] of Object.entries(META_HEADER_ALIASES)) {
    if (aliases.includes(key)) return field;
  }
  return null;
}

function matchExerciseHeader(header, exercises = []) {
  const slug = normalizeExerciseSlug(header);
  if (!slug) return null;
  for (const ex of exercises) {
    const idSlug = normalizeExerciseSlug(ex.id);
    const nameSlug = normalizeExerciseSlug(ex.name);
    if (slug === idSlug || slug === nameSlug) return ex;
    const syns = EXERCISE_SYNONYMS[idSlug] || [];
    if (syns.includes(slug)) return ex;
  }
  return null;
}

function splitFullName(rawName) {
  const clean = String(rawName || "").trim();
  if (!clean) return { firstName: "", lastName: "" };
  if (clean.includes(",")) {
    const [last, ...rest] = clean.split(",");
    return {
      firstName: rest.join(",").trim(),
      lastName: last.trim(),
    };
  }
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts.slice(0, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

export function normalizeImportDate(rawDate, fallbackDate = "") {
  const clean = String(rawDate || "").trim();
  if (!clean) return fallbackDate;
  // Already YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(clean)) {
    const [y, m, d] = clean.split("-");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // M/D/YYYY or M/D/YY
  const slashMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const month = String(Number(slashMatch[1])).padStart(2, "0");
    const day = String(Number(slashMatch[2])).padStart(2, "0");
    if (year >= 1990 && year <= 2100) {
      return `${year}-${month}-${day}`;
    }
  }
  return fallbackDate;
}

function parsePeriodNumber(raw, fallbackPeriod = 1) {
  const clean = String(raw || "").trim();
  if (!clean) return Number(fallbackPeriod) || 1;
  const match = clean.match(/\d+/);
  if (match) {
    const n = Number(match[0]);
    if (n >= 1 && n <= 6) return n;
  }
  return Number(fallbackPeriod) || 1;
}

function parseCellScore(rawCell, exercise) {
  const clean = String(rawCell || "").trim();
  if (!clean || clean === "-" || clean === "—" || /^n\/?a$/i.test(clean)) {
    return null;
  }
  const lower = clean.toLowerCase();
  if (lower === "absent" || lower === "abs" || lower === "a") {
    return { status: "absent", count: null, timeMs: null, display: "Absent" };
  }
  if (
    lower === "exempt" ||
    lower === "ex" ||
    lower === "medical" ||
    lower === "med"
  ) {
    return { status: "exempt", count: null, timeMs: null, display: "Exempt" };
  }

  const isTimed = exercise?.defaultType === "time";
  if (isTimed) {
    const ms = parseTimeInputToMs(clean);
    if (!ms || ms <= 0) {
      return { error: `Invalid time "${clean}" (use mm:ss or mm:ss.d)` };
    }
    return {
      status: "recorded",
      count: null,
      timeMs: ms,
      display: formatDuration(ms),
    };
  }

  // Count / numeric score (also allow Shoulder Stretch text like "Pass"/"Both"/"L+R")
  const exSlug = normalizeExerciseSlug(exercise?.id || exercise?.name);
  if (exSlug === "shoulderstretch") {
    if (lower === "both" || lower === "pass" || lower === "l+r" || lower === "2/2") {
      return { status: "recorded", count: 2, timeMs: null, display: "2 sides" };
    }
    if (lower === "left" || lower === "right" || lower === "1/2") {
      return { status: "recorded", count: 1, timeMs: null, display: "1 sides" };
    }
    if (lower === "none" || lower === "fail" || lower === "0/2") {
      return { status: "recorded", count: 0, timeMs: null, display: "0 sides" };
    }
  }

  const numericStr = clean.replace(/[^0-9.-]/g, "");
  if (!numericStr) {
    return { error: `Invalid score "${clean}"` };
  }
  const val = Number(numericStr);
  if (!Number.isFinite(val) || val < 0) {
    return { error: `Invalid score "${clean}"` };
  }
  const unit = String(exercise?.unit || "").trim();
  return {
    status: "recorded",
    count: val,
    timeMs: null,
    display: unit ? `${val} ${unit}` : String(val),
  };
}

/**
 * Parses CSV/TSV historical score spreadsheets (never imports Student IDs).
 * Supports both:
 *  - Multi-exercise matrix spreadsheets (e.g., First Name, Last Name, Curl-Ups, Push-Ups, Mile Run)
 *  - Single-exercise spreadsheets (e.g., First Name, Last Name, Score)
 */
export function parseHistoricalScoresText(
  rawText,
  { exercises = [], fallbackExercise = null, defaultPeriod = 1, defaultDate = "" } = {}
) {
  const cleanText = String(rawText || "").trim();
  if (!cleanText) {
    return {
      mode: "empty",
      hasHeader: false,
      detectedExercises: [],
      ignoredStudentIdColumn: false,
      rows: [],
      totalScores: 0,
      warnings: [],
    };
  }

  const delimiter = detectDelimiter(cleanText);
  const rawLines = cleanText
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (rawLines.length === 0) {
    return {
      mode: "empty",
      hasHeader: false,
      detectedExercises: [],
      ignoredStudentIdColumn: false,
      rows: [],
      totalScores: 0,
      warnings: [],
    };
  }

  const firstCells = splitCsvLine(rawLines[0], delimiter);
  const metaMap = {};
  const exerciseColumns = []; // { colIdx, exercise }
  let ignoredStudentIdColumn = false;
  let headerMatches = 0;

  firstCells.forEach((cell, idx) => {
    const metaField = matchMetaField(cell);
    if (metaField) {
      headerMatches += 1;
      if (metaField === "ignoredStudentId") {
        ignoredStudentIdColumn = true;
      } else if (metaField !== "ignoredMeta" && metaMap[metaField] === undefined) {
        metaMap[metaField] = idx;
      }
      return;
    }
    const matchedEx = matchExerciseHeader(cell, exercises);
    if (matchedEx) {
      headerMatches += 1;
      exerciseColumns.push({ colIdx: idx, exercise: matchedEx });
    }
  });

  const hasHeader = headerMatches >= 2 || exerciseColumns.length >= 1;
  const startIndex = hasHeader ? 1 : 0;
  const warnings = [];

  // Determine mode: matrix (1+ matched exercise columns) vs single-exercise
  let mode = "single";
  let activeExerciseCols = [];

  if (hasHeader && exerciseColumns.length > 0) {
    mode = "matrix";
    activeExerciseCols = exerciseColumns;
  } else {
    const targetEx = fallbackExercise || exercises[0] || null;
    if (!targetEx) {
      return {
        mode: "single",
        hasHeader,
        detectedExercises: [],
        ignoredStudentIdColumn,
        rows: [],
        totalScores: 0,
        warnings: ["Select an exercise before importing scores."],
      };
    }
    if (hasHeader && metaMap.singleScore !== undefined) {
      activeExerciseCols = [{ colIdx: metaMap.singleScore, exercise: targetEx }];
    } else if (!hasHeader) {
      // Headerless default order: First Name, Last Name, Score [, Gender, Grade, Period, Date]
      metaMap.firstName = 0;
      metaMap.lastName = 1;
      metaMap.singleScore = 2;
      metaMap.gender = 3;
      metaMap.gradeLevel = 4;
      metaMap.period = 5;
      metaMap.date = 6;
      activeExerciseCols = [{ colIdx: 2, exercise: targetEx }];
    } else {
      warnings.push(
        `No exercise column or "Score" column was detected in the header row. Rename a column to an exercise name (e.g., "${targetEx.name}") or "Score".`
      );
      return {
        mode: "single",
        hasHeader,
        detectedExercises: [],
        ignoredStudentIdColumn,
        rows: [],
        totalScores: 0,
        warnings,
      };
    }
  }

  const rows = [];
  let totalScores = 0;

  for (let i = startIndex; i < rawLines.length; i += 1) {
    const cells = splitCsvLine(rawLines[i], delimiter);
    if (cells.every((c) => !c)) continue;

    let firstName =
      metaMap.firstName !== undefined ? cells[metaMap.firstName] || "" : "";
    let lastName =
      metaMap.lastName !== undefined ? cells[metaMap.lastName] || "" : "";

    if ((!firstName || !lastName) && metaMap.fullName !== undefined) {
      const parsedName = splitFullName(cells[metaMap.fullName] || "");
      firstName = firstName || parsedName.firstName;
      lastName = lastName || parsedName.lastName;
    }

    firstName = firstName.trim();
    lastName = lastName.trim();
    if (!firstName && !lastName) {
      warnings.push(`Row ${i + 1}: Skipped because student name is blank.`);
      continue;
    }

    const gender =
      metaMap.gender !== undefined
        ? normalizeGender(cells[metaMap.gender] || "")
        : "";
    const gradeLevel =
      metaMap.gradeLevel !== undefined
        ? normalizeGrade(cells[metaMap.gradeLevel] || "")
        : "";
    const group =
      metaMap.group !== undefined ? String(cells[metaMap.group] || "").trim() : "";
    const period =
      metaMap.period !== undefined
        ? parsePeriodNumber(cells[metaMap.period], defaultPeriod)
        : Number(defaultPeriod) || 1;
    const date =
      metaMap.date !== undefined
        ? normalizeImportDate(cells[metaMap.date], defaultDate)
        : defaultDate;

    const scores = [];
    activeExerciseCols.forEach(({ colIdx, exercise }) => {
      const rawVal = cells[colIdx];
      const parsed = parseCellScore(rawVal, exercise);
      if (!parsed) return;
      if (parsed.error) {
        warnings.push(
          `Row ${i + 1} (${firstName} ${lastName}, ${exercise.name}): ${parsed.error}`
        );
        return;
      }
      scores.push({
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        activityType: exercise.defaultType === "time" ? "time" : "count",
        unit: exercise.unit || "",
        ...parsed,
      });
      totalScores += 1;
    });

    if (scores.length === 0) {
      continue;
    }

    // Explicitly omit studentId (zero Student IDs stored)
    rows.push({
      firstName,
      lastName,
      gender,
      gradeLevel,
      group,
      period,
      date,
      scores,
    });
  }

  return {
    mode,
    hasHeader,
    detectedExercises: activeExerciseCols.map((c) => c.exercise),
    ignoredStudentIdColumn,
    rows,
    totalScores,
    warnings,
  };
}

export function buildHistoricalScoresTemplateRows(
  exercises = [],
  defaultDate = "2025-04-15"
) {
  const exList = exercises.slice(0, 6);
  const headers = [
    "First Name",
    "Last Name",
    "Gender",
    "Grade Level",
    "Period",
    "Date",
    ...exList.map((ex) =>
      ex.defaultType === "time"
        ? `${ex.name} (mm:ss)`
        : `${ex.name} (${ex.unit || "count"})`
    ),
  ];

  const sample1 = [
    "Maya",
    "Lin",
    "Female",
    "7",
    "1",
    defaultDate,
    ...exList.map((ex) => (ex.defaultType === "time" ? "07:45.0" : "42")),
  ];
  const sample2 = [
    "Liam",
    "Vance",
    "Male",
    "7",
    "1",
    defaultDate,
    ...exList.map((ex) => (ex.defaultType === "time" ? "06:58.5" : "50")),
  ];
  return [headers, sample1, sample2];
}
