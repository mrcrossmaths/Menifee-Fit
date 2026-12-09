import {
  DEFAULT_EXERCISES,
  generateId,
  getSuggestedSchoolYearLabel,
  normalizeActivityType,
} from "./defaults.js";
import { DEFAULT_FITNESS_STANDARDS } from "./fitnessStandards.js";

export const SAMPLE_SANDBOX_CODE = "TESTPE";
export const SAMPLE_SANDBOX_NAME = "Menifee Test Middle School (Sample)";

// 36 fictional students across Periods 1–6 (6 per period, balanced grades 6–8 & genders, ZERO Student IDs)
const FICTIONAL_ROSTER_TEMPLATES = [
  // Period 1 — 6th Grade PE (Coach Rivera)
  { period: 1, firstName: "Maya", lastName: "Lin", gender: "Female", gradeLevel: "6", group: "Group A", teacherIdx: 0 },
  { period: 1, firstName: "Lucas", lastName: "Bennett", gender: "Male", gradeLevel: "6", group: "Group A", teacherIdx: 0 },
  { period: 1, firstName: "Elena", lastName: "Navarro", gender: "Female", gradeLevel: "6", group: "Group A", teacherIdx: 0 },
  { period: 1, firstName: "Mateo", lastName: "Cruz", gender: "Male", gradeLevel: "6", group: "Group B", teacherIdx: 0 },
  { period: 1, firstName: "Chloe", lastName: "Park", gender: "Female", gradeLevel: "6", group: "Group B", teacherIdx: 0 },
  { period: 1, firstName: "Aiden", lastName: "Foster", gender: "Male", gradeLevel: "6", group: "Group B", teacherIdx: 0 },

  // Period 2 — 7th Grade PE (Coach Rivera)
  { period: 2, firstName: "Sofia", lastName: "Ramirez", gender: "Female", gradeLevel: "7", group: "Group A", teacherIdx: 0, returning: true },
  { period: 2, firstName: "Liam", lastName: "Vance", gender: "Male", gradeLevel: "7", group: "Group A", teacherIdx: 0, returning: true },
  { period: 2, firstName: "Zoe", lastName: "Kim", gender: "Female", gradeLevel: "7", group: "Group A", teacherIdx: 0, returning: true },
  { period: 2, firstName: "Noah", lastName: "Patel", gender: "Male", gradeLevel: "7", group: "Group B", teacherIdx: 0, returning: true },
  { period: 2, firstName: "Hannah", lastName: "Brooks", gender: "Female", gradeLevel: "7", group: "Group B", teacherIdx: 0, returning: true },
  { period: 2, firstName: "Owen", lastName: "Hayes", gender: "Male", gradeLevel: "7", group: "Group B", teacherIdx: 0, returning: true },

  // Period 3 — 8th Grade PE (Coach Rivera)
  { period: 3, firstName: "Isabella", lastName: "Torres", gender: "Female", gradeLevel: "8", group: "Group A", teacherIdx: 0, returning: true },
  { period: 3, firstName: "Ethan", lastName: "Morales", gender: "Male", gradeLevel: "8", group: "Group A", teacherIdx: 0, returning: true },
  { period: 3, firstName: "Riley", lastName: "Morgan", gender: "Female", gradeLevel: "8", group: "Group A", teacherIdx: 0, returning: true },
  { period: 3, firstName: "Caleb", lastName: "Reed", gender: "Male", gradeLevel: "8", group: "Group B", teacherIdx: 0, returning: true },
  { period: 3, firstName: "Aria", lastName: "Nguyen", gender: "Female", gradeLevel: "8", group: "Group B", teacherIdx: 0, returning: true },
  { period: 3, firstName: "Julian", lastName: "Ward", gender: "Male", gradeLevel: "8", group: "Group B", teacherIdx: 0, returning: true },

  // Period 4 — 6th Grade PE (Coach Alvarez)
  { period: 4, firstName: "Layla", lastName: "Price", gender: "Female", gradeLevel: "6", group: "Group A", teacherIdx: 1 },
  { period: 4, firstName: "Henry", lastName: "Ross", gender: "Male", gradeLevel: "6", group: "Group A", teacherIdx: 1 },
  { period: 4, firstName: "Nora", lastName: "Diaz", gender: "Female", gradeLevel: "6", group: "Group A", teacherIdx: 1 },
  { period: 4, firstName: "Gavin", lastName: "Cole", gender: "Male", gradeLevel: "6", group: "Group B", teacherIdx: 1 },
  { period: 4, firstName: "Aubrey", lastName: "Bell", gender: "Female", gradeLevel: "6", group: "Group B", teacherIdx: 1 },
  { period: 4, firstName: "Eli", lastName: "Sanders", gender: "Male", gradeLevel: "6", group: "Group B", teacherIdx: 1 },

  // Period 5 — 7th Grade PE (Coach Alvarez)
  { period: 5, firstName: "Camila", lastName: "Ortiz", gender: "Female", gradeLevel: "7", group: "Group A", teacherIdx: 1, returning: true },
  { period: 5, firstName: "Mason", lastName: "Perry", gender: "Male", gradeLevel: "7", group: "Group A", teacherIdx: 1, returning: true },
  { period: 5, firstName: "Claire", lastName: "Long", gender: "Female", gradeLevel: "7", group: "Group A", teacherIdx: 1, returning: true },
  { period: 5, firstName: "Wyatt", lastName: "Hughes", gender: "Male", gradeLevel: "7", group: "Group B", teacherIdx: 1, returning: true },
  { period: 5, firstName: "Mila", lastName: "Flores", gender: "Female", gradeLevel: "7", group: "Group B", teacherIdx: 1, returning: true },
  { period: 5, firstName: "Leo", lastName: "Simmons", gender: "Male", gradeLevel: "7", group: "Group B", teacherIdx: 1, returning: true },

  // Period 6 — 8th Grade PE (Coach Alvarez)
  { period: 6, firstName: "Ava", lastName: "Jenkins", gender: "Female", gradeLevel: "8", group: "Group A", teacherIdx: 1, returning: true },
  { period: 6, firstName: "Isaac", lastName: "Powell", gender: "Male", gradeLevel: "8", group: "Group A", teacherIdx: 1, returning: true },
  { period: 6, firstName: "Scarlett", lastName: "Bryant", gender: "Female", gradeLevel: "8", group: "Group A", teacherIdx: 1, returning: true },
  { period: 6, firstName: "Dylan", lastName: "Russell", gender: "Male", gradeLevel: "8", group: "Group B", teacherIdx: 1, returning: true },
  { period: 6, firstName: "Grace", lastName: "Griffin", gender: "Female", gradeLevel: "8", group: "Group B", teacherIdx: 1, returning: true },
  { period: 6, firstName: "Jordan", lastName: "Ellis", gender: "Male", gradeLevel: "8", group: "Group B", teacherIdx: 1, returning: true },
];

function buildSamplePeriods() {
  return [
    { number: 1, label: "Period 1 — 6th PE", groups: ["Group A", "Group B"] },
    { number: 2, label: "Period 2 — 7th PE", groups: ["Group A", "Group B"] },
    { number: 3, label: "Period 3 — 8th PE", groups: ["Group A", "Group B"] },
    { number: 4, label: "Period 4 — 6th PE", groups: ["Group A", "Group B"] },
    { number: 5, label: "Period 5 — 7th PE", groups: ["Group A", "Group B"] },
    { number: 6, label: "Period 6 — 8th PE", groups: ["Group A", "Group B"] },
  ];
}

function getPreviousSchoolYearLabel(currentLabel) {
  const parts = String(currentLabel || "").split("-");
  const start = parseInt(parts[0], 10);
  if (Number.isFinite(start)) {
    return `${start - 1}-${start}`;
  }
  const yr = new Date().getFullYear();
  return `${yr - 1}-${yr}`;
}

function makeResultEntry(
  stu,
  { count = null, timeMs = null, status = "recorded", leftPass, rightPass, note = "" }
) {
  const entry = {
    studentDocId: stu.id,
    firstName: stu.firstName,
    lastName: stu.lastName,
    gender: stu.gender,
    gradeLevel: stu.gradeLevel,
    group: stu.group,
    count,
    timeMs,
    status,
    note,
    recordedAt: Date.now(),
  };
  if (leftPass !== undefined) entry.leftPass = leftPass;
  if (rightPass !== undefined) entry.rightPass = rightPass;
  return entry;
}

// 6 distinct student progression profiles (indexed 0..5 within every period)
// so teachers see Needs Improvement -> Passing -> Exceeds, slight Winter dips,
// Shoulder Stretch R/L changes, Trunk Lift 6..9 progression, and 1 absent/exempt case.
const PROFILES = [
  // 0: High-achieving Female (Passing -> Exceeds across the board)
  {
    curlups: [29, 37, 46],
    pushups: [13, 18, 24],
    pacer: [35, 44, 53],
    mileSec: [520, 482, 446],
    trunk: [8, 9, 9],
    shoulder: [
      { rightPass: true, leftPass: true },
      { rightPass: true, leftPass: true },
      { rightPass: true, leftPass: true },
    ],
  },
  // 1: Strong Male grower (Needs Improvement -> Passing -> Exceeds)
  {
    curlups: [19, 30, 42],
    pushups: [11, 18, 26],
    pacer: [29, 42, 55],
    mileSec: [555, 502, 430],
    trunk: [7, 8, 9],
    shoulder: [
      { rightPass: true, leftPass: false },
      { rightPass: true, leftPass: true },
      { rightPass: true, leftPass: true },
    ],
  },
  // 2: Steady Female improver (Needs Improvement -> Passing)
  {
    curlups: [14, 21, 28],
    pushups: [6, 9, 13],
    pacer: [19, 27, 34],
    mileSec: [622, 578, 536],
    trunk: [7, 8, 9],
    shoulder: [
      { rightPass: false, leftPass: true },
      { rightPass: true, leftPass: false },
      { rightPass: true, leftPass: true },
    ],
  },
  // 3: Mixed Male profile (Strong cardio, developing upper body & flexibility)
  {
    curlups: [22, 27, 34],
    pushups: [9, 13, 18],
    pacer: [42, 51, 60],
    mileSec: [472, 441, 415],
    trunk: [6, 7, 8],
    shoulder: [
      { rightPass: false, leftPass: false },
      { rightPass: true, leftPass: false },
      { rightPass: true, leftPass: true },
    ],
  },
  // 4: Female with a realistic slight Winter dip then strong Spring rebound
  {
    curlups: [24, 21, 33],
    pushups: [9, 11, 16],
    pacer: [26, 24, 38],
    mileSec: [586, 594, 524],
    trunk: [8, 8, 9],
    shoulder: [
      { rightPass: true, leftPass: false },
      { rightPass: true, leftPass: false },
      { rightPass: true, leftPass: true },
    ],
  },
  // 5: Male with 1 Fall absent/exempt edge case & solid Winter/Spring scores
  {
    curlups: [18, 26, 37],
    pushups: [12, 16, 23],
    pacer: [31, 40, 50],
    mileSec: [548, 508, 462],
    trunk: [7, 9, 9],
    shoulder: [
      { rightPass: true, leftPass: true },
      { rightPass: true, leftPass: true },
      { rightPass: true, leftPass: true },
    ],
  },
];

/**
 * Generates a complete, deterministic, 100% fictional sandbox school dataset
 * with 2 school years (previous archived + current active), 6 periods,
 * 36 students (ZERO Student IDs), 3 full Fitness Tests (Fall, Winter, Spring)
 * with ALL 6 FitnessGram exercises repeating across every test (including
 * Shoulder Stretch R/L and Trunk Lift 1-9), standalone 1-off activities,
 * School Performance Levels, and All-Time / Legacy School Records.
 */
export function buildSampleTestSchoolDataset({
  adminUid = "demo-admin",
  primaryTeacherUid = "sample-coach-rivera",
  primaryTeacherName = "Coach Rivera (Sample)",
  primaryTeacherEmail = "coach.rivera.sample@example.edu",
} = {}) {
  const currentYearLabel = getSuggestedSchoolYearLabel();
  const prevYearLabel = getPreviousSchoolYearLabel(currentYearLabel);
  const currentStartYear =
    parseInt(currentYearLabel.split("-")[0], 10) || new Date().getFullYear();
  const nextCalYear = currentStartYear + 1;
  const prevStartYear = currentStartYear - 1;

  const sampleTeachers = [
    {
      uid: primaryTeacherUid,
      email: primaryTeacherEmail,
      name: primaryTeacherName,
    },
    {
      uid: "sample-coach-alvarez",
      email: "coach.alvarez.sample@example.edu",
      name: "Coach Alvarez (Sample)",
    },
  ];

  const teacherUids = sampleTeachers.map((t) => t.uid);
  const teacherEmails = Object.fromEntries(
    sampleTeachers.map((t) => [t.uid, t.email])
  );
  const teacherNames = Object.fromEntries(
    sampleTeachers.map((t) => [t.uid, t.name])
  );

  // Build Active Year students (36 students across Periods 1–6)
  const activeStudents = FICTIONAL_ROSTER_TEMPLATES.map((tpl, idx) => {
    const teacher = sampleTeachers[tpl.teacherIdx];
    return {
      id: generateId(`stu_cur_${idx + 1}`),
      period: tpl.period,
      firstName: tpl.firstName,
      lastName: tpl.lastName,
      gender: tpl.gender,
      gradeLevel: tpl.gradeLevel,
      group: tpl.group,
      teacherUid: teacher.uid,
      teacherName: teacher.name,
      sharedWithUids: idx === 1 ? [sampleTeachers[1].uid] : [],
      active: true,
    };
  });

  // Build Previous Archived Year students (returning 7th/8th graders shown 1 grade lower)
  const prevStudents = FICTIONAL_ROSTER_TEMPLATES.filter((t) => t.returning).map(
    (tpl, idx) => {
      const teacher = sampleTeachers[tpl.teacherIdx];
      const prevGrade = String(Math.max(5, Number(tpl.gradeLevel) - 1));
      return {
        id: generateId(`stu_prev_${idx + 1}`),
        period: tpl.period,
        firstName: tpl.firstName,
        lastName: tpl.lastName,
        gender: tpl.gender,
        gradeLevel: prevGrade,
        group: tpl.group,
        teacherUid: teacher.uid,
        teacherName: teacher.name,
        sharedWithUids: [],
        active: true,
      };
    }
  );

  const buildActivity = ({
    title,
    description = "",
    date,
    period,
    exerciseId,
    periodRoster,
    teacher,
    fitnessTestId = "",
    fitnessTestName = "",
    status = "completed",
    scoreFn,
  }) => {
    const ex =
      DEFAULT_EXERCISES.find((e) => e.id === exerciseId) || DEFAULT_EXERCISES[0];
    const results = {};
    periodRoster.forEach((stu, idx) => {
      const sc = scoreFn(stu, idx);
      if (sc) {
        results[stu.id] = makeResultEntry(stu, sc);
      }
    });
    return {
      title,
      description,
      date,
      period,
      exerciseId: ex.id,
      exerciseName: ex.name,
      unit: ex.unit || "",
      activityType: normalizeActivityType(ex.defaultType, ex),
      fitnessTestId,
      fitnessTestName,
      selectionMode: "all",
      selectedGroups: [],
      studentIds: periodRoster.map((s) => s.id),
      teacherUid: teacher.uid,
      teacherName: teacher.name,
      status,
      results,
    };
  };

  // 3 Full Fitness Tests in the Active School Year
  const fitnessTestWindows = [
    {
      id: "ft_sample_fall",
      name: "Fall Fitness Test",
      shortLabel: "Fall",
      idx: 0,
      dates: {
        curlups: `${currentStartYear}-09-16`,
        pushups: `${currentStartYear}-09-18`,
        pacer: `${currentStartYear}-09-23`,
        mile: `${currentStartYear}-09-25`,
        trunk_lift: `${currentStartYear}-09-29`,
        shoulder_stretch: `${currentStartYear}-09-30`,
      },
      createdAt: Date.now() - 86400000 * 140,
    },
    {
      id: "ft_sample_winter",
      name: "Winter Fitness Test",
      shortLabel: "Winter",
      idx: 1,
      dates: {
        curlups: `${currentStartYear}-12-02`,
        pushups: `${currentStartYear}-12-04`,
        pacer: `${currentStartYear}-12-09`,
        mile: `${currentStartYear}-12-11`,
        trunk_lift: `${currentStartYear}-12-15`,
        shoulder_stretch: `${currentStartYear}-12-16`,
      },
      createdAt: Date.now() - 86400000 * 75,
    },
    {
      id: "ft_sample_spring",
      name: "Spring Fitness Test",
      shortLabel: "Spring",
      idx: 2,
      dates: {
        curlups: `${nextCalYear}-03-17`,
        pushups: `${nextCalYear}-03-19`,
        pacer: `${nextCalYear}-03-24`,
        mile: `${nextCalYear}-03-26`,
        trunk_lift: `${nextCalYear}-03-30`,
        shoulder_stretch: `${nextCalYear}-03-31`,
      },
      createdAt: Date.now() - 86400000 * 15,
    },
  ];

  // Active Year Activities: ALL 6 FitnessGram exercises across ALL 3 Fitness Tests for ALL 6 periods!
  const activeActivities = [];
  for (let p = 1; p <= 6; p += 1) {
    const pRoster = activeStudents.filter((s) => s.period === p);
    const teacher = sampleTeachers[p <= 3 ? 0 : 1];
    // Subtle grade scaling so 7th & 8th graders score slightly higher than 6th graders
    const gradeTier = p === 1 || p === 4 ? 0 : p === 2 || p === 5 ? 1 : 2;
    const periodOffset = p <= 3 ? 0 : 1;

    for (const win of fitnessTestWindows) {
      const wIdx = win.idx;

      // 1. Curl-Ups (repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} Curl-Ups — Period ${p}`,
          description: `${win.name} — Cadence abdominal curl-ups`,
          date: win.dates.curlups,
          period: p,
          exerciseId: "curlups",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            if (wIdx === 0 && p === 2 && idx === 5) return { status: "absent" };
            // Make Ethan Morales (P3, idx 1) hit 78 reps in Spring to break the 72-rep legacy record!
            if (wIdx === 2 && p === 3 && idx === 1) return { count: 78 };
            const prof = PROFILES[idx % PROFILES.length];
            const val = prof.curlups[wIdx] + gradeTier * 4 + periodOffset;
            return { count: val };
          },
        })
      );

      // 2. Push-Ups (repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} Push-Ups — Period ${p}`,
          description: `${win.name} — 90-degree cadence push-ups`,
          date: win.dates.pushups,
          period: p,
          exerciseId: "pushups",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            if (wIdx === 0 && p === 1 && idx === 5) return { status: "absent" };
            const prof = PROFILES[idx % PROFILES.length];
            const val = prof.pushups[wIdx] + gradeTier * 2 + periodOffset;
            return { count: val };
          },
        })
      );

      // 3. PACER Run (repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} PACER Run — Period ${p}`,
          description: `${win.name} — 20-meter progressive shuttle run`,
          date: win.dates.pacer,
          period: p,
          exerciseId: "pacer",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            const prof = PROFILES[idx % PROFILES.length];
            const val = prof.pacer[wIdx] + gradeTier * 5 + periodOffset * 2;
            return { count: val };
          },
        })
      );

      // 4. Mile Run (Timed, repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} Mile Run — Period ${p}`,
          description: `${win.name} — 4-lap track mile run`,
          date: win.dates.mile,
          period: p,
          exerciseId: "mile",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            if (wIdx === 0 && p === 4 && idx === 4) return { status: "exempt" };
            const prof = PROFILES[idx % PROFILES.length];
            const sec = Math.max(
              370,
              prof.mileSec[wIdx] - gradeTier * 14 - periodOffset * 3
            );
            const tenths = ((idx * 3 + p + wIdx * 2) % 9) * 100;
            return { timeMs: sec * 1000 + tenths };
          },
        })
      );

      // 5. Trunk Lift (1–9 inches, 9 = Passing, repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} Trunk Lift — Period ${p}`,
          description: `${win.name} — Back extensor strength & flexibility (1–9 in, 9 = Passing)`,
          date: win.dates.trunk_lift,
          period: p,
          exerciseId: "trunk_lift",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            const prof = PROFILES[idx % PROFILES.length];
            const val = Math.min(9, prof.trunk[wIdx] + (gradeTier === 2 && wIdx === 2 ? 1 : 0));
            return { count: val };
          },
        })
      );

      // 6. Shoulder Stretch (Right Hand Over Y/N & Left Hand Over Y/N, repeating in Fall, Winter, Spring)
      activeActivities.push(
        buildActivity({
          title: `${win.shortLabel} Shoulder Stretch — Period ${p}`,
          description: `${win.name} — Right Hand Over (Y/N) & Left Hand Over (Y/N) flexibility check`,
          date: win.dates.shoulder_stretch,
          period: p,
          exerciseId: "shoulder_stretch",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: win.id,
          fitnessTestName: win.name,
          scoreFn: (_stu, idx) => {
            const prof = PROFILES[idx % PROFILES.length];
            const sh = prof.shoulder[wIdx];
            const rightPass = sh.rightPass;
            const leftPass = sh.leftPass;
            return {
              count: (rightPass ? 1 : 0) + (leftPass ? 1 : 0),
              rightPass,
              leftPass,
            };
          },
        })
      );
    }
  }

  // Standalone 1-Off Activities (Unassigned to any Fitness Test) in Period 1
  const p1Roster = activeStudents.filter((s) => s.period === 1);
  activeActivities.push(
    buildActivity({
      title: "Mid-Semester Core Check (1-Off) — Period 1",
      description: "Standalone 1-off practice check not tied to a full Fitness Test",
      date: `${nextCalYear}-02-05`,
      period: 1,
      exerciseId: "curlups",
      periodRoster: p1Roster,
      teacher: sampleTeachers[0],
      fitnessTestId: "",
      fitnessTestName: "",
      status: "completed",
      scoreFn: (_stu, idx) => ({ count: 24 + idx * 3 }),
    })
  );
  activeActivities.push(
    buildActivity({
      title: "Push-Up Practice (In Progress 1-Off) — Period 1",
      description: "Open live session for testing quick score entry",
      date: `${nextCalYear}-04-08`,
      period: 1,
      exerciseId: "pushups",
      periodRoster: p1Roster,
      teacher: sampleTeachers[0],
      fitnessTestId: "",
      fitnessTestName: "",
      status: "in_progress",
      scoreFn: (_stu, idx) => (idx < 3 ? { count: 19 + idx * 3 } : null),
    })
  );

  // Previous Archived School Year Activities (so Multi-Year History shows growth!)
  const prevActivities = [];
  for (const p of [2, 3, 5, 6]) {
    const pRoster = prevStudents.filter((s) => s.period === p);
    if (pRoster.length === 0) continue;
    const teacher = sampleTeachers[p <= 3 ? 0 : 1];

    prevActivities.push(
      buildActivity({
        title: `Spring Curl-Ups — Period ${p}`,
        date: `${prevStartYear + 1}-04-16`,
        period: p,
        exerciseId: "curlups",
        periodRoster: pRoster,
        teacher,
        scoreFn: (_stu, idx) => ({ count: 22 + ((idx * 4 + p * 2) % 16) }),
      })
    );
    prevActivities.push(
      buildActivity({
        title: `Spring Mile Run — Period ${p}`,
        date: `${prevStartYear + 1}-04-24`,
        period: p,
        exerciseId: "mile",
        periodRoster: pRoster,
        teacher,
        scoreFn: (stu, idx) => {
          const baseSec =
            555 - (stu.gender === "Male" ? 18 : 0) - ((idx * 14 + p * 7) % 55);
          return { timeMs: baseSec * 1000 };
        },
      })
    );
  }

  // All-Time / Legacy School Records (includes teacher-only studentName, automatically stripped from /records!)
  const historicalRecords = [
    {
      id: "hrec_sample_mile_f",
      exerciseId: "mile",
      exerciseName: "Mile Run",
      activityType: "time",
      unit: "time",
      gender: "Female",
      value: 358400, // 05:58.4 (standing legacy Female record)
      display: "05:58.4",
      yearLabel: "2022-2023",
      note: "8th Grade",
      studentName: "Avery Mendoza (Legacy Sample)",
      createdAt: Date.now() - 86400000 * 300,
    },
    {
      id: "hrec_sample_mile_m",
      exerciseId: "mile",
      exerciseName: "Mile Run",
      activityType: "time",
      unit: "time",
      gender: "Male",
      value: 334200, // 05:34.2 (standing legacy Male & Overall record)
      display: "05:34.2",
      yearLabel: "2021-2022",
      note: "8th Grade",
      studentName: "Marcus Delgado (Legacy Sample)",
      createdAt: Date.now() - 86400000 * 400,
    },
    {
      id: "hrec_sample_curlups",
      exerciseId: "curlups",
      exerciseName: "Curl-Ups",
      activityType: "count",
      unit: "reps",
      gender: "Overall",
      value: 72, // Beaten by Ethan Morales's 78 reps in Spring -> triggers ★ NEW RECORD! badge!
      display: "72 reps",
      yearLabel: "2023-2024",
      note: "8th Grade",
      studentName: "Jordan Alvarez (Legacy Sample)",
      createdAt: Date.now() - 86400000 * 200,
    },
    {
      id: "hrec_sample_pushups_m",
      exerciseId: "pushups",
      exerciseName: "Push-Ups",
      activityType: "count",
      unit: "reps",
      gender: "Male",
      value: 55,
      display: "55 reps",
      yearLabel: "2022-2023",
      note: "8th Grade",
      studentName: "Devon Brooks (Legacy Sample)",
      createdAt: Date.now() - 86400000 * 250,
    },
  ];

  const workspacePayload = {
    name: SAMPLE_SANDBOX_NAME,
    schoolName: "Menifee Test Middle School (Sample)",
    isSampleSandbox: true,
    ownerUid: adminUid || "admin",
    teacherUids,
    suspendedUids: [],
    teacherEmails,
    teacherNames,
    pendingTeacherEmails: [],
    pendingTeacherNames: {},
    joinCode: SAMPLE_SANDBOX_CODE,
    publicRecordsEnabled: true,
    publicRecordsCode: SAMPLE_SANDBOX_CODE,
    publicRecordsHiddenTeacherUids: [],
    historicalRecords,
    fitnessStandards: DEFAULT_FITNESS_STANDARDS,
    themeColor: "#b45309", // Distinct warm amber-700 header for unmistakable Demo/Sample identity
    logoDataUrl: "",
    exercises: DEFAULT_EXERCISES,
  };

  return {
    workspacePayload,
    activeYear: {
      label: currentYearLabel,
      name: `${currentYearLabel} Sample PE Classes`,
      archived: false,
      periods: buildSamplePeriods(),
      fitnessTests: fitnessTestWindows.map(({ id, name, createdAt }) => ({
        id,
        name,
        createdAt,
      })),
    },
    prevYear: {
      label: prevYearLabel,
      name: `${prevYearLabel} Historical PE Classes`,
      archived: true,
      periods: buildSamplePeriods(),
    },
    activeStudents,
    prevStudents,
    activeActivities,
    prevActivities,
  };
}
