import {
  DEFAULT_EXERCISES,
  generateId,
  getSuggestedSchoolYearLabel,
} from "./defaults.js";

export const SAMPLE_SANDBOX_CODE = "TESTPE";
export const SAMPLE_SANDBOX_NAME = "Menifee Test Middle School (Sample)";

const SAMPLE_TEACHERS = [
  {
    uid: "sample-coach-rivera",
    email: "coach.rivera.sample@example.edu",
    name: "Coach Rivera (Sample)",
  },
  {
    uid: "sample-coach-alvarez",
    email: "coach.alvarez.sample@example.edu",
    name: "Coach Alvarez (Sample)",
  },
];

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

function makeResultEntry(stu, { count = null, timeMs = null, status = "recorded", leftPass, rightPass }) {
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
    note: "",
    recordedAt: Date.now(),
  };
  if (leftPass !== undefined) entry.leftPass = leftPass;
  if (rightPass !== undefined) entry.rightPass = rightPass;
  return entry;
}

/**
 * Generates a complete, deterministic, 100% fictional sandbox school dataset
 * with 2 school years (previous archived + current active), 6 periods,
 * 36 students (ZERO Student IDs), all 6 FitnessGram exercises, and
 * All-Time / Legacy School Records (including teacher-only holder names).
 */
export function buildSampleTestSchoolDataset({ adminUid = "demo-admin" } = {}) {
  const currentYearLabel = getSuggestedSchoolYearLabel();
  const prevYearLabel = getPreviousSchoolYearLabel(currentYearLabel);
  const currentStartYear =
    parseInt(currentYearLabel.split("-")[0], 10) || new Date().getFullYear();
  const prevStartYear = currentStartYear - 1;

  const teacherUids = SAMPLE_TEACHERS.map((t) => t.uid);
  const teacherEmails = Object.fromEntries(
    SAMPLE_TEACHERS.map((t) => [t.uid, t.email])
  );
  const teacherNames = Object.fromEntries(
    SAMPLE_TEACHERS.map((t) => [t.uid, t.name])
  );

  // Build Active Year students (36 students across Periods 1–6)
  const activeStudents = FICTIONAL_ROSTER_TEMPLATES.map((tpl, idx) => {
    const teacher = SAMPLE_TEACHERS[tpl.teacherIdx];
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
      sharedWithUids: idx === 1 ? [SAMPLE_TEACHERS[1].uid] : [],
      active: true,
    };
  });

  // Build Previous Archived Year students (returning 7th/8th graders shown 1 grade lower)
  const prevStudents = FICTIONAL_ROSTER_TEMPLATES.filter((t) => t.returning).map(
    (tpl, idx) => {
      const teacher = SAMPLE_TEACHERS[tpl.teacherIdx];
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
      date,
      period,
      exerciseId: ex.id,
      exerciseName: ex.name,
      unit: ex.unit || "",
      activityType: ex.defaultType === "time" ? "time" : "count",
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

  // Active Year Activities across all 6 periods and all 6 FitnessGram exercises
  const activeActivities = [];
  for (let p = 1; p <= 6; p += 1) {
    const pRoster = activeStudents.filter((s) => s.period === p);
    const teacher = SAMPLE_TEACHERS[p <= 3 ? 0 : 1];
    const gradeBoost = p === 1 || p === 4 ? 0 : p === 2 || p === 5 ? 6 : 12;

    // 1. Fall Curl-Ups
    activeActivities.push(
      buildActivity({
        title: `Fall Curl-Ups — Period ${p}`,
        date: `${currentStartYear}-09-18`,
        period: p,
        exerciseId: "curlups",
        periodRoster: pRoster,
        teacher,
        fitnessTestId: "ft_sample_fall",
        fitnessTestName: "Fall Fitness Test",
        scoreFn: (stu, idx) => {
          if (p === 2 && idx === 5) return { status: "absent" };
          const base = 28 + gradeBoost + ((idx * 5 + p * 3) % 21);
          return { count: base };
        },
      })
    );

    // 2. Winter Curl-Ups (shows clear growth from Fall!)
    activeActivities.push(
      buildActivity({
        title: `Winter Curl-Ups — Period ${p}`,
        date: `${currentStartYear}-11-14`,
        period: p,
        exerciseId: "curlups",
        periodRoster: pRoster,
        teacher,
        fitnessTestId: "ft_sample_winter",
        fitnessTestName: "Winter Fitness Test",
        scoreFn: (stu, idx) => {
          // Make Ethan Morales (P3, idx 1) score 78 reps to beat the 2023-2024 legacy record of 72!
          if (p === 3 && idx === 1) return { count: 78 };
          const base = 35 + gradeBoost + ((idx * 5 + p * 3) % 22);
          return { count: base };
        },
      })
    );

    // 3. Fall Push-Ups
    activeActivities.push(
      buildActivity({
        title: `Fall Push-Ups — Period ${p}`,
        date: `${currentStartYear}-09-25`,
        period: p,
        exerciseId: "pushups",
        periodRoster: pRoster,
        teacher,
        fitnessTestId: "ft_sample_fall",
        fitnessTestName: "Fall Fitness Test",
        scoreFn: (stu, idx) => {
          const genderAdj = stu.gender === "Male" ? 4 : 0;
          return { count: 14 + Math.floor(gradeBoost / 2) + genderAdj + ((idx * 4 + p * 2) % 14) };
        },
      })
    );

    // 4. Fall Mile Run (Timed)
    activeActivities.push(
      buildActivity({
        title: `Fall Mile Run — Period ${p}`,
        date: `${currentStartYear}-10-08`,
        period: p,
        exerciseId: "mile",
        periodRoster: pRoster,
        teacher,
        fitnessTestId: "ft_sample_fall",
        fitnessTestName: "Fall Fitness Test",
        scoreFn: (stu, idx) => {
          if (p === 4 && idx === 4) return { status: "exempt" };
          // Faster times for higher grades; realistic middle school 6:10 to 9:15 range
          const baseSec = 520 - gradeBoost * 4 - (stu.gender === "Male" ? 22 : 0) - ((idx * 17 + p * 9) % 75);
          const tenths = ((idx * 3 + p) % 9) * 100;
          return { timeMs: Math.max(372, baseSec) * 1000 + tenths };
        },
      })
    );

    // 5. Fall PACER Run
    activeActivities.push(
      buildActivity({
        title: `Fall PACER Run — Period ${p}`,
        date: `${currentStartYear}-10-22`,
        period: p,
        exerciseId: "pacer",
        periodRoster: pRoster,
        teacher,
        fitnessTestId: "ft_sample_fall",
        fitnessTestName: "Fall Fitness Test",
        scoreFn: (stu, idx) => ({
          count: 30 + gradeBoost + ((idx * 7 + p * 4) % 28),
        }),
      })
    );

    // 6. Trunk Lift & Shoulder Stretch on Periods 1 & 2 (plus 1 in-progress test in Period 1)
    if (p <= 2) {
      activeActivities.push(
        buildActivity({
          title: `Fall Trunk Lift — Period ${p}`,
          date: `${currentStartYear}-10-29`,
          period: p,
          exerciseId: "trunk_lift",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: "ft_sample_fall",
          fitnessTestName: "Fall Fitness Test",
          scoreFn: (_stu, idx) => ({ count: Math.min(9, 6 + ((idx + p) % 4)) }),
        })
      );
      activeActivities.push(
        buildActivity({
          title: `Fall Shoulder Stretch — Period ${p}`,
          date: `${currentStartYear}-10-30`,
          period: p,
          exerciseId: "shoulder_stretch",
          periodRoster: pRoster,
          teacher,
          fitnessTestId: "ft_sample_fall",
          fitnessTestName: "Fall Fitness Test",
          scoreFn: (_stu, idx) => {
            const rightPass = idx % 4 !== 3;
            const leftPass = idx % 3 !== 2;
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

  // Add 1 In-Progress activity in Period 1 so teachers can test live score entry
  const p1Roster = activeStudents.filter((s) => s.period === 1);
  activeActivities.push(
    buildActivity({
      title: `Winter Push-Ups (In Progress) — Period 1`,
      date: `${currentStartYear}-12-04`,
      period: 1,
      exerciseId: "pushups",
      periodRoster: p1Roster,
      teacher: SAMPLE_TEACHERS[0],
      status: "in_progress",
      scoreFn: (_stu, idx) => (idx < 3 ? { count: 22 + idx * 3 } : null),
    })
  );

  // Previous Archived School Year Activities (so Multi-Year History shows growth!)
  const prevActivities = [];
  for (const p of [2, 3, 5, 6]) {
    const pRoster = prevStudents.filter((s) => s.period === p);
    if (pRoster.length === 0) continue;
    const teacher = SAMPLE_TEACHERS[p <= 3 ? 0 : 1];

    prevActivities.push(
      buildActivity({
        title: `Spring Curl-Ups — Period ${p}`,
        date: `${prevStartYear + 1}-04-16`,
        period: p,
        exerciseId: "curlups",
        periodRoster: pRoster,
        teacher,
        scoreFn: (_stu, idx) => ({ count: 24 + ((idx * 4 + p * 2) % 18) }),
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
          const baseSec = 545 - (stu.gender === "Male" ? 18 : 0) - ((idx * 14 + p * 7) % 60);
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
      value: 72, // Beaten by Ethan Morales's 78 reps this year -> triggers ★ NEW RECORD! badge!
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
    schoolName: "Menifee Union School District — Sandbox",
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
    themeColor: "#0f766e",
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
      fitnessTests: [
        { id: "ft_sample_fall", name: "Fall Fitness Test", createdAt: Date.now() - 86400000 * 90 },
        { id: "ft_sample_winter", name: "Winter Fitness Test", createdAt: Date.now() - 86400000 * 30 },
      ],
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
