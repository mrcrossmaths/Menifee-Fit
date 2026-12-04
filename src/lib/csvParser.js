import { normalizeGender, normalizeGrade } from "./formatters";

/**
 * Splits a single CSV or TSV line respecting quoted strings.
 */
function splitLine(line, delimiter) {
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
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(sampleLines) {
  let tabCount = 0;
  let commaCount = 0;
  sampleLines.slice(0, 5).forEach((line) => {
    tabCount += (line.match(/\t/g) || []).length;
    commaCount += (line.match(/,/g) || []).length;
  });
  return tabCount > commaCount ? "\t" : ",";
}

const HEADER_ALIASES = {
  firstName: [
    "first name",
    "firstname",
    "first",
    "fname",
    "student first name",
    "given name",
  ],
  lastName: [
    "last name",
    "lastname",
    "last",
    "lname",
    "student last name",
    "surname",
    "family name",
  ],
  studentId: [
    "student id",
    "studentid",
    "id",
    "perm id",
    "permid",
    "student number",
    "student #",
    "sid",
    "local id",
    "state id",
  ],
  gender: ["gender", "sex", "m/f", "gen"],
  gradeLevel: [
    "grade level",
    "gradelevel",
    "grade",
    "gr",
    "yr",
    "year",
    "level",
  ],
  group: ["group", "squad", "team", "pod"],
};

function matchHeaderKey(cell) {
  const normalized = String(cell || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(normalized)) {
      return field;
    }
  }
  return null;
}

/**
 * Parses raw CSV/TSV text into normalized student rows.
 * Expected default column order when no header row is present:
 * First Name, Last Name, Student ID, Gender, Grade Level [, Group]
 */
export function parseRosterText(rawText) {
  const lines = String(rawText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { students: [], hasHeader: false, warnings: [] };
  }

  const delimiter = detectDelimiter(lines);
  const firstRow = splitLine(lines[0], delimiter);

  const headerMap = {};
  let headerHits = 0;
  firstRow.forEach((cell, idx) => {
    const matched = matchHeaderKey(cell);
    if (matched && headerMap[matched] === undefined) {
      headerMap[matched] = idx;
      headerHits += 1;
    }
  });

  const hasHeader = headerHits >= 2;
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const colIdx = hasHeader
    ? headerMap
    : {
        firstName: 0,
        lastName: 1,
        studentId: 2,
        gender: 3,
        gradeLevel: 4,
        group: 5,
      };

  const students = [];
  const warnings = [];

  dataLines.forEach((line, idx) => {
    const parts = splitLine(line, delimiter);
    const rowNum = idx + (hasHeader ? 2 : 1);

    let firstName =
      colIdx.firstName !== undefined ? (parts[colIdx.firstName] || "").trim() : "";
    let lastName =
      colIdx.lastName !== undefined ? (parts[colIdx.lastName] || "").trim() : "";
    const studentId =
      colIdx.studentId !== undefined ? (parts[colIdx.studentId] || "").trim() : "";
    const gender =
      colIdx.gender !== undefined
        ? normalizeGender(parts[colIdx.gender] || "")
        : "";
    const gradeLevel =
      colIdx.gradeLevel !== undefined
        ? normalizeGrade(parts[colIdx.gradeLevel] || "")
        : "";
    const group =
      colIdx.group !== undefined ? (parts[colIdx.group] || "").trim() : "";

    // Handle "First Last" in first column if lastName missing and only 1 name col
    if (firstName && !lastName && firstName.includes(" ") && !hasHeader) {
      const tokens = firstName.split(/\s+/);
      firstName = tokens[0];
      lastName = tokens.slice(1).join(" ");
    }

    if (!firstName && !lastName) {
      warnings.push(`Row ${rowNum}: Skipped because First Name and Last Name are empty.`);
      return;
    }

    students.push({
      firstName,
      lastName,
      studentId,
      gender,
      gradeLevel,
      group,
    });
  });

  return { students, hasHeader, warnings };
}

export const SAMPLE_ROSTER_CSV = [
  ["First Name", "Last Name", "Student ID", "Gender", "Grade Level"],
  ["Maya", "Lin", "104821", "Female", "7"],
  ["Liam", "Vance", "104822", "Male", "7"],
  ["Sofia", "Ramirez", "104823", "Female", "7"],
  ["Noah", "Patel", "104824", "Male", "8"],
  ["Ava", "Brooks", "104825", "Female", "8"],
  ["Ethan", "Morales", "104826", "Male", "7"],
];
