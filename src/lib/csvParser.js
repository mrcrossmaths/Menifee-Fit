import { normalizeGender, normalizeGrade } from "./formatters.js";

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
  // Recognized ONLY so raw Aeries / CSV exports containing a Student ID column
  // can be uploaded without manual editing — values are ALWAYS discarded and never stored.
  ignoredStudentId: [
    "student id",
    "studentid",
    "stu id",
    "stuid",
    "id",
    "perm id",
    "permid",
    "student number",
    "student #",
    "sid",
    "local id",
    "state id",
  ],
  fullName: ["student name", "studentname", "full name", "fullname", "name"],
  gender: ["gender", "gndr", "sex", "m/f", "gen"],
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

function splitStudentFullName(rawName) {
  const cleaned = String(rawName || "").trim();
  if (!cleaned) return { firstName: "", lastName: "" };
  const commaIdx = cleaned.indexOf(",");
  if (commaIdx >= 0) {
    return {
      lastName: cleaned.slice(0, commaIdx).trim(),
      firstName: cleaned.slice(commaIdx + 1).trim(),
    };
  }
  const tokens = cleaned.split(/\s+/);
  if (tokens.length === 1) {
    return { firstName: tokens[0], lastName: "" };
  }
  return {
    firstName: tokens.slice(0, -1).join(" "),
    lastName: tokens[tokens.length - 1],
  };
}

/**
 * Returns true if the uploaded/pasted text looks like an Aeries
 * "Class List by Section" text/CSV export.
 */
export function isAeriesClassListText(rawText) {
  const sample = String(rawText || "").slice(0, 4000);
  if (!sample.trim()) return false;
  const hasSectionAndPeriod =
    /section\s*:/i.test(sample) && /period\s*:/i.test(sample);
  const hasClassListBanner = /class list by section/i.test(sample);
  const hasAeriesColumns =
    /stu\s*id/i.test(sample) &&
    /student\s*name/i.test(sample) &&
    /gndr|gender/i.test(sample);
  return hasSectionAndPeriod || (hasClassListBanner && hasAeriesColumns);
}

/**
 * Parses an Aeries "Class List by Section" text/CSV export (single or multi-period).
 * Handles:
 *  - Repeated page headers & multi-page sections (merges continuation pages by section+period)
 *  - Metadata extraction (School Name, School Year, Teacher, Section, Period, Room, Course)
 *  - Both 1-column (4 fields/row) and 2-up side-by-side (8 fields/row) Aeries layouts
 *  - "Last, First [Middle]" splitting (including hyphenated/multi-word last names & suffixes)
 *  - Gender (F/M/X) & Grade normalization, plus Total Students cross-check
 */
export function parseAeriesClassList(rawText) {
  const lines = String(rawText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      isAeries: false,
      meta: { schoolName: "", schoolYear: "", reportDate: "", teacher: "" },
      sections: [],
      totalStudents: 0,
      warnings: [],
    };
  }

  const delimiter = detectDelimiter(lines.slice(0, 15));
  const meta = {
    schoolName: "",
    schoolYear: "",
    reportDate: "",
    teacher: "",
  };

  const sectionOrder = [];
  const sectionMap = new Map();
  const warnings = [];

  let currentSection = null;
  let columnGroups = null; // Array of { ignoredStudentId, fullName, gradeLevel, gender }

  const ensureSection = ({ sectionNum = "", periodRaw = "", semester = "", course = "" }) => {
    const cleanSection = String(sectionNum || "").trim();
    const cleanPeriodRaw = String(periodRaw || "").trim();
    const periodMatch = cleanPeriodRaw.match(/\d+/);
    const periodNumber = periodMatch ? Number(periodMatch[0]) : null;
    const key = `${periodNumber !== null ? periodNumber : cleanPeriodRaw}::${cleanSection}`;

    if (!sectionMap.has(key)) {
      const entry = {
        key,
        section: cleanSection,
        period: periodNumber,
        periodRaw: cleanPeriodRaw,
        semester: String(semester || "").trim(),
        course: String(course || "").trim(),
        teacher: "",
        room: "",
        primaryClass: "",
        reportedTotal: null,
        students: [],
        seenIds: new Set(),
      };
      sectionMap.set(key, entry);
      sectionOrder.push(key);
    }

    const existing = sectionMap.get(key);
    if (course && !existing.course) existing.course = String(course).trim();
    if (semester && !existing.semester) existing.semester = String(semester).trim();
    return existing;
  };

  const parseColumnHeaderGroups = (cells) => {
    // Detect one or more repeating column groups, e.g.:
    // ["Stu Id", "Student Name", "Grade", "Gndr", "Stu Id", "Student Name", "Grade", "Gndr"]
    const groups = [];
    let current = {};
    cells.forEach((cell, idx) => {
      const key = matchHeaderKey(cell);
      if (!key) return;
      if (current[key] !== undefined) {
        groups.push(current);
        current = {};
      }
      current[key] = idx;
    });
    if (Object.keys(current).length >= 2) {
      groups.push(current);
    }
    return groups.length > 0 ? groups : null;
  };

  lines.forEach((line) => {
    const cells = splitLine(line, delimiter);
    if (cells.length === 0) return;

    const firstCell = cells[0] || "";
    const firstLower = firstCell.toLowerCase();

    // 1. Report title / school year row: "2026-2027,Class List by Section,Page 1"
    if (cells.some((c) => /class list by section/i.test(c))) {
      if (/^\d{4}\s*-\s*\d{4}$/.test(firstCell) && !meta.schoolYear) {
        meta.schoolYear = firstCell.replace(/\s+/g, "");
      }
      return;
    }

    // 2. School name + date header row: "Harvest Hill S.T.E.A.M. Academy (49112),12/4/2026"
    if (
      cells.length <= 3 &&
      cells[1] &&
      /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cells[1]) &&
      !firstLower.startsWith("total") &&
      !/^\d+$/.test(firstCell)
    ) {
      if (!meta.schoolName) meta.schoolName = firstCell;
      if (!meta.reportDate) meta.reportDate = cells[1];
      return;
    }

    // 3. Section & Period metadata row: "Section:,0082,Period:,6,Semester:,Y,Course: Math 8"
    if (firstLower.startsWith("section:")) {
      let sectionNum = firstCell.slice("section:".length).trim();
      let periodRaw = "";
      let semester = "";
      let course = "";

      for (let i = 0; i < cells.length; i += 1) {
        const c = cells[i] || "";
        const cl = c.toLowerCase();
        if (cl === "section:" && cells[i + 1] !== undefined) {
          sectionNum = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("section:") && c.length > 8) {
          sectionNum = c.slice(8).trim();
        } else if (cl === "period:" && cells[i + 1] !== undefined) {
          periodRaw = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("period:") && c.length > 7) {
          periodRaw = c.slice(7).trim();
        } else if (cl === "semester:" && cells[i + 1] !== undefined) {
          semester = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("semester:") && c.length > 9) {
          semester = c.slice(9).trim();
        } else if (cl === "course:" && cells[i + 1] !== undefined) {
          course = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("course:")) {
          course = c.slice(7).trim();
        }
      }

      currentSection = ensureSection({ sectionNum, periodRaw, semester, course });
      return;
    }

    // 4. Teacher / Room metadata row: '"Teacher: Cross, R",Room:,203,Primary Class:,No'
    if (firstLower.startsWith("teacher:")) {
      let teacher = firstCell.slice("teacher:".length).trim();
      let room = "";
      let primaryClass = "";

      for (let i = 0; i < cells.length; i += 1) {
        const c = cells[i] || "";
        const cl = c.toLowerCase();
        if (cl === "teacher:" && cells[i + 1] !== undefined) {
          teacher = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("teacher:") && c.length > 8) {
          teacher = c.slice(8).trim();
        } else if (cl === "room:" && cells[i + 1] !== undefined) {
          room = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("room:") && c.length > 5) {
          room = c.slice(5).trim();
        } else if (cl === "primary class:" && cells[i + 1] !== undefined) {
          primaryClass = cells[i + 1].trim();
          i += 1;
        } else if (cl.startsWith("primary class:") && c.length > 14) {
          primaryClass = c.slice(14).trim();
        }
      }

      if (teacher && !meta.teacher) meta.teacher = teacher;
      if (currentSection) {
        if (teacher) currentSection.teacher = teacher;
        if (room) currentSection.room = room;
        if (primaryClass) currentSection.primaryClass = primaryClass;
      }
      return;
    }

    // 5. Column header row: "Stu Id,Student Name,Grade,Gndr,Stu Id,Student Name,Grade,Gndr"
    // Note: Stu Id columns are recognized solely to map surrounding columns and are discarded.
    const detectedGroups = parseColumnHeaderGroups(cells);
    if (
      detectedGroups &&
      detectedGroups[0] &&
      (detectedGroups[0].ignoredStudentId !== undefined ||
        detectedGroups[0].fullName !== undefined ||
        detectedGroups[0].firstName !== undefined) &&
      (detectedGroups[0].gradeLevel !== undefined ||
        detectedGroups[0].gender !== undefined)
    ) {
      columnGroups = detectedGroups;
      return;
    }

    // 6. Total Students footer row: "Total Students:,28"
    if (firstLower.startsWith("total students")) {
      const numStr = firstCell.includes(":")
        ? firstCell.split(":")[1]?.trim() || cells[1] || ""
        : cells[1] || "";
      const total = Number(numStr);
      if (currentSection && Number.isFinite(total)) {
        currentSection.reportedTotal = total;
      }
      return;
    }

    // 7. Student data row(s) — supports 1 or 2 students per row
    if (!columnGroups) return;
    if (!currentSection) {
      currentSection = ensureSection({
        sectionNum: "Imported",
        periodRaw: "",
        course: "Aeries Class List",
      });
    }

    columnGroups.forEach((grp) => {
      const rawFullName =
        grp.fullName !== undefined ? (cells[grp.fullName] || "").trim() : "";
      let firstName =
        grp.firstName !== undefined ? (cells[grp.firstName] || "").trim() : "";
      let lastName =
        grp.lastName !== undefined ? (cells[grp.lastName] || "").trim() : "";

      if (rawFullName && !firstName && !lastName) {
        const split = splitStudentFullName(rawFullName);
        firstName = split.firstName;
        lastName = split.lastName;
      }

      // Skip empty second-column slots on 1-column rows
      if (!firstName && !lastName) return;

      const gender =
        grp.gender !== undefined ? normalizeGender(cells[grp.gender] || "") : "";
      const gradeLevel =
        grp.gradeLevel !== undefined
          ? normalizeGrade(cells[grp.gradeLevel] || "")
          : "";

      const dedupeKey = `name:${lastName.toLowerCase()}|${firstName.toLowerCase()}|${gradeLevel.toLowerCase()}`;
      if (currentSection.seenIds.has(dedupeKey)) return;
      currentSection.seenIds.add(dedupeKey);

      currentSection.students.push({
        firstName,
        lastName,
        gender,
        gradeLevel,
        group: "",
      });
    });
  });

  const sections = sectionOrder
    .map((key) => {
      const sec = sectionMap.get(key);
      if (
        sec.reportedTotal !== null &&
        sec.students.length !== sec.reportedTotal
      ) {
        warnings.push(
          `Period ${sec.period ?? sec.periodRaw} (Section ${sec.section}): Parsed ${sec.students.length} students, while file reported Total Students: ${sec.reportedTotal}.`
        );
      }
      const { seenIds: _omit, ...cleanSec } = sec;
      return cleanSec;
    })
    .filter((sec) => sec.students.length > 0)
    .sort((a, b) => {
      const pa = a.period !== null ? a.period : 999;
      const pb = b.period !== null ? b.period : 999;
      if (pa !== pb) return pa - pb;
      return String(a.section || "").localeCompare(String(b.section || ""));
    });

  const totalStudents = sections.reduce(
    (sum, sec) => sum + sec.students.length,
    0
  );

  return {
    isAeries: sections.length > 0,
    meta,
    sections,
    totalStudents,
    warnings,
  };
}

/**
 * Parses raw CSV/TSV text into normalized student rows (never imports Student IDs).
 * Expected default column order when no header row is present:
 * First Name, Last Name, Gender, Grade Level [, Group]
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
        gender: 2,
        gradeLevel: 3,
        group: 4,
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
    if (!firstName && !lastName && colIdx.fullName !== undefined) {
      const split = splitStudentFullName(parts[colIdx.fullName] || "");
      firstName = split.firstName;
      lastName = split.lastName;
    }

    // If pasting headerless legacy rows where column 2 is a 4+ digit ID number, skip it cleanly
    const looksLikeLegacyIdCol =
      !hasHeader &&
      parts.length >= 5 &&
      /^\d{4,}$/.test((parts[2] || "").trim()) &&
      !normalizeGender(parts[2] || "");

    const genderCol = looksLikeLegacyIdCol ? 3 : colIdx.gender;
    const gradeCol = looksLikeLegacyIdCol ? 4 : colIdx.gradeLevel;
    const groupCol = looksLikeLegacyIdCol ? 5 : colIdx.group;

    const gender =
      genderCol !== undefined ? normalizeGender(parts[genderCol] || "") : "";
    const gradeLevel =
      gradeCol !== undefined ? normalizeGrade(parts[gradeCol] || "") : "";
    const group =
      groupCol !== undefined ? (parts[groupCol] || "").trim() : "";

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
      gender,
      gradeLevel,
      group,
    });
  });

  return { students, hasHeader, warnings };
}

export const SAMPLE_ROSTER_CSV = [
  ["First Name", "Last Name", "Gender", "Grade Level"],
  ["Maya", "Lin", "Female", "7"],
  ["Liam", "Vance", "Male", "7"],
  ["Sofia", "Ramirez", "Female", "7"],
  ["Noah", "Patel", "Male", "8"],
  ["Ava", "Brooks", "Female", "8"],
  ["Ethan", "Morales", "Male", "7"],
];
