import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  writeBatch,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import {
  DEFAULT_EXERCISES,
  createDefaultPeriods,
  generateId,
  generateJoinCode,
  getSuggestedSchoolYearLabel,
  isSuperAdminEmail,
} from "./defaults";

import {
  computeAnonymousPublicRecords,
  normalizeRecordsAccessCode,
} from "./recordsUtils";
import { buildSampleTestSchoolDataset } from "./sampleSeedBuilder";

const DEMO_STORAGE_KEY = "menifee_fit_demo_data_v4";
const demoListeners = new Set();

export function emailMapKey(email) {
  return String(email || "")
    .trim()
    .toLowerCase()
    .replace(/[.#$/[\]]/g, "_");
}

function notifyDemoListeners() {
  demoListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

function createInitialDemoState() {
  const ws1Id = "demo-ws-1";
  const ws2Id = "demo-ws-2";
  const year1Id = generateId("yr");
  const year2Id = generateId("yr");
  const yearLabel = getSuggestedSchoolYearLabel();

  const stu1 = generateId("stu");
  const stu2 = generateId("stu");
  const stu3 = generateId("stu");
  const stu4 = generateId("stu");
  const stu5 = generateId("stu");
  const stu6 = generateId("stu");

  const sampleStudentsWs1 = [
    {
      id: stu1,
      period: 1,
      firstName: "Maya",
      lastName: "Lin",
      gender: "Female",
      gradeLevel: "7",
      group: "Group A",
      teacherUid: "demo-admin",
      teacherName: "Coach Cross",
      sharedWithUids: [],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: stu2,
      period: 1,
      firstName: "Liam",
      lastName: "Vance",
      gender: "Male",
      gradeLevel: "7",
      group: "Group A",
      teacherUid: "demo-admin",
      teacherName: "Coach Cross",
      sharedWithUids: ["demo-teacher-2"],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: stu3,
      period: 1,
      firstName: "Sofia",
      lastName: "Ramirez",
      gender: "Female",
      gradeLevel: "7",
      group: "Group B",
      teacherUid: "demo-admin",
      teacherName: "Coach Cross",
      sharedWithUids: [],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: stu4,
      period: 1,
      firstName: "Noah",
      lastName: "Patel",
      gender: "Male",
      gradeLevel: "7",
      group: "Group B",
      teacherUid: "demo-admin",
      teacherName: "Coach Cross",
      sharedWithUids: [],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: stu5,
      period: 2,
      firstName: "Ava",
      lastName: "Brooks",
      gender: "Female",
      gradeLevel: "8",
      group: "Group A",
      teacherUid: "demo-teacher-2",
      teacherName: "Coach Martinez",
      sharedWithUids: [],
      active: true,
      createdAt: Date.now(),
    },
    {
      id: stu6,
      period: 2,
      firstName: "Ethan",
      lastName: "Morales",
      gender: "Male",
      gradeLevel: "8",
      group: "Group A",
      teacherUid: "demo-teacher-2",
      teacherName: "Coach Martinez",
      sharedWithUids: [],
      active: true,
      createdAt: Date.now(),
    },
  ];

  const sampleActivitiesWs1 = [
    {
      id: generateId("act"),
      title: "Fall Curl-Ups — Period 1",
      date: "2026-09-18",
      period: 1,
      exerciseId: "curlups",
      exerciseName: "Curl-Ups",
      unit: "reps",
      activityType: "count",
      fitnessTestId: "ft_demo_fall",
      fitnessTestName: "Fall Fitness Test",
      selectionMode: "all",
      selectedGroups: [],
      studentIds: [stu1, stu2, stu3, stu4],
      status: "completed",
      results: {
        [stu1]: {
          studentDocId: stu1,
          firstName: "Maya",
          lastName: "Lin",
          gender: "Female",
          gradeLevel: "7",
          group: "Group A",
          count: 34,
          timeMs: null,
          status: "recorded",
        },
        [stu2]: {
          studentDocId: stu2,
          firstName: "Liam",
          lastName: "Vance",
          gender: "Male",
          gradeLevel: "7",
          group: "Group A",
          count: 42,
          timeMs: null,
          status: "recorded",
        },
        [stu3]: {
          studentDocId: stu3,
          firstName: "Sofia",
          lastName: "Ramirez",
          gender: "Female",
          gradeLevel: "7",
          group: "Group B",
          count: 29,
          timeMs: null,
          status: "recorded",
        },
        [stu4]: {
          studentDocId: stu4,
          firstName: "Noah",
          lastName: "Patel",
          gender: "Male",
          gradeLevel: "7",
          group: "Group B",
          count: 38,
          timeMs: null,
          status: "recorded",
        },
      },
      createdAt: Date.now() - 86400000 * 30,
      updatedAt: Date.now() - 86400000 * 30,
    },
    {
      id: generateId("act"),
      title: "Winter Curl-Ups — Period 1",
      date: "2026-11-15",
      period: 1,
      exerciseId: "curlups",
      exerciseName: "Curl-Ups",
      unit: "reps",
      activityType: "count",
      fitnessTestId: "ft_demo_winter",
      fitnessTestName: "Winter Fitness Test",
      selectionMode: "all",
      selectedGroups: [],
      studentIds: [stu1, stu2, stu3, stu4],
      status: "completed",
      results: {
        [stu1]: {
          studentDocId: stu1,
          firstName: "Maya",
          lastName: "Lin",
          gender: "Female",
          gradeLevel: "7",
          group: "Group A",
          count: 45,
          timeMs: null,
          status: "recorded",
        },
        [stu2]: {
          studentDocId: stu2,
          firstName: "Liam",
          lastName: "Vance",
          gender: "Male",
          gradeLevel: "7",
          group: "Group A",
          count: 51,
          timeMs: null,
          status: "recorded",
        },
        [stu3]: {
          studentDocId: stu3,
          firstName: "Sofia",
          lastName: "Ramirez",
          gender: "Female",
          gradeLevel: "7",
          group: "Group B",
          count: 36,
          timeMs: null,
          status: "recorded",
        },
        [stu4]: {
          studentDocId: stu4,
          firstName: "Noah",
          lastName: "Patel",
          gender: "Male",
          gradeLevel: "7",
          group: "Group B",
          count: 44,
          timeMs: null,
          status: "recorded",
        },
      },
      createdAt: Date.now() - 86400000 * 10,
      updatedAt: Date.now() - 86400000 * 10,
    },
    {
      id: generateId("act"),
      title: "Fall Mile Run — Period 1",
      date: "2026-10-04",
      period: 1,
      exerciseId: "mile",
      exerciseName: "Mile Run",
      unit: "time",
      activityType: "time",
      fitnessTestId: "ft_demo_fall",
      fitnessTestName: "Fall Fitness Test",
      selectionMode: "all",
      selectedGroups: [],
      studentIds: [stu1, stu2, stu3, stu4],
      status: "completed",
      results: {
        [stu1]: {
          studentDocId: stu1,
          firstName: "Maya",
          lastName: "Lin",
          gender: "Female",
          gradeLevel: "7",
          group: "Group A",
          count: null,
          timeMs: 472400,
          status: "recorded",
        },
        [stu2]: {
          studentDocId: stu2,
          firstName: "Liam",
          lastName: "Vance",
          gender: "Male",
          gradeLevel: "7",
          group: "Group A",
          count: null,
          timeMs: 438200,
          status: "recorded",
        },
        [stu3]: {
          studentDocId: stu3,
          firstName: "Sofia",
          lastName: "Ramirez",
          gender: "Female",
          gradeLevel: "7",
          group: "Group B",
          count: null,
          timeMs: 515800,
          status: "recorded",
        },
        [stu4]: {
          studentDocId: stu4,
          firstName: "Noah",
          lastName: "Patel",
          gender: "Male",
          gradeLevel: "7",
          group: "Group B",
          count: null,
          timeMs: 461000,
          status: "recorded",
        },
      },
      createdAt: Date.now() - 86400000 * 20,
      updatedAt: Date.now() - 86400000 * 20,
    },
  ];

  return {
    users: [
      {
        uid: "demo-admin",
        email: "ddprophoto@gmail.com",
        displayName: "Super Admin (Demo)",
        disabled: false,
        lastLoginAt: Date.now(),
      },
      {
        uid: "demo-teacher-2",
        email: "coach.martinez@menifeeusd.org",
        displayName: "Coach Martinez",
        disabled: false,
        lastLoginAt: Date.now() - 3600000,
      },
    ],
    workspaces: [
      {
        id: ws1Id,
        name: "Menifee Valley Middle School",
        schoolName: "Menifee Valley Middle School",
        ownerUid: "demo-admin",
        teacherUids: ["demo-admin", "demo-teacher-2"],
        suspendedUids: [],
        teacherEmails: {
          "demo-admin": "ddprophoto@gmail.com",
          "demo-teacher-2": "coach.martinez@menifeeusd.org",
        },
        teacherNames: {
          "demo-admin": "Coach Cross",
          "demo-teacher-2": "Coach Martinez",
        },
        pendingTeacherEmails: [],
        joinCode: "DEMO26",
        publicRecordsEnabled: true,
        publicRecordsCode: "MVMSPE",
        publicRecordsHiddenTeacherUids: [],
        historicalRecords: [
          {
            id: "hrec_demo_1",
            exerciseId: "mile",
            exerciseName: "Mile Run",
            activityType: "time",
            unit: "time",
            gender: "Female",
            value: 375000,
            display: "06:15.0",
            yearLabel: "2022-2023",
            note: "8th Grade",
            createdAt: Date.now() - 86400000 * 100,
          },
          {
            id: "hrec_demo_2",
            exerciseId: "curlups",
            exerciseName: "Curl-Ups",
            activityType: "count",
            unit: "reps",
            gender: "Overall",
            value: 72,
            display: "72 reps",
            yearLabel: "2023-2024",
            note: "",
            createdAt: Date.now() - 86400000 * 90,
          },
        ],
        themeColor: "#0f4c81",
        logoDataUrl: "",
        exercises: DEFAULT_EXERCISES,
        createdAt: Date.now(),
      },
      {
        id: ws2Id,
        name: "Bell Mountain Middle School",
        schoolName: "Bell Mountain Middle School",
        ownerUid: "demo-teacher-2",
        teacherUids: ["demo-teacher-2"],
        suspendedUids: [],
        teacherEmails: { "demo-teacher-2": "coach.martinez@menifeeusd.org" },
        teacherNames: { "demo-teacher-2": "Coach Martinez" },
        pendingTeacherEmails: [],
        joinCode: "BELL26",
        publicRecordsEnabled: false,
        publicRecordsCode: "BELLPE",
        publicRecordsHiddenTeacherUids: [],
        themeColor: "#065f46",
        logoDataUrl: "",
        exercises: DEFAULT_EXERCISES,
        createdAt: Date.now() - 86400000,
      },
    ],
    schoolYearsByWorkspace: {
      [ws1Id]: [
        {
          id: year1Id,
          label: yearLabel,
          name: `${yearLabel} PE Classes`,
          archived: false,
          periods: createDefaultPeriods(),
          fitnessTests: [
            { id: "ft_demo_fall", name: "Fall Fitness Test", createdAt: Date.now() - 86400000 * 60 },
            { id: "ft_demo_winter", name: "Winter Fitness Test", createdAt: Date.now() - 86400000 * 20 },
          ],
          createdAt: Date.now(),
        },
      ],
      [ws2Id]: [
        {
          id: year2Id,
          label: yearLabel,
          name: `${yearLabel} PE Classes`,
          archived: false,
          periods: createDefaultPeriods(),
          fitnessTests: [
            { id: "ft_demo_fall", name: "Fall Fitness Test", createdAt: Date.now() - 86400000 * 60 },
            { id: "ft_demo_winter", name: "Winter Fitness Test", createdAt: Date.now() - 86400000 * 20 },
          ],
          createdAt: Date.now(),
        },
      ],
    },
    studentsByYear: {
      [year1Id]: sampleStudentsWs1,
      [year2Id]: [],
    },
    activitiesByYear: {
      [year1Id]: sampleActivitiesWs1,
      [year2Id]: [],
    },
    reportBatchesByWorkspace: {
      [ws1Id]: [],
      [ws2Id]: [],
    },
    accountRequests: [
      {
        id: "demo-req-1",
        fullName: "Coach Rivera",
        schoolName: "Menifee Valley Middle School",
        email: "crivera@menifeeusd.org",
        status: "pending",
        createdAt: Date.now() - 3600000 * 2,
      },
    ],
    feedback: [
      {
        id: "demo-fb-1",
        appName: "Menifee-Fit",
        category: "feature",
        subject: "Add Sit & Reach default preset",
        message:
          "Would love a quick Sit & Reach preset with Left/Right inches similar to Shoulder Stretch!",
        contactEmail: "coach.martinez@menifeeusd.org",
        userId: "demo-teacher-2",
        userName: "Coach Martinez",
        userRole: "teacher",
        workspaceId: ws1Id,
        schoolName: "Menifee Valley Middle School",
        currentTab: "activities",
        status: "open",
        userAgent: "",
        createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
      },
    ],
  };
}

export function readDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.workspaces)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialDemoState();
  writeDemoState(initial);
  return initial;
}

function writeDemoState(nextState) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // ignore storage quota errors
  }
  notifyDemoListeners();
}

export function resetDemoState() {
  const fresh = createInitialDemoState();
  writeDemoState(fresh);
  return fresh;
}

// ---------- User Directory ----------

export async function upsertUserRecord(user, demoMode = false) {
  if (!user || demoMode) return { disabled: false };
  const userRef = doc(db, "users", user.uid);
  const existing = await getDoc(userRef);
  const existingData = existing.exists() ? existing.data() || {} : {};
  const cleanEmail = String(user.email || "").trim().toLowerCase();

  await setDoc(
    userRef,
    {
      uid: user.uid,
      email: cleanEmail,
      displayName: user.displayName || existingData.displayName || "",
      disabled: Boolean(existingData.disabled),
      isSuperAdmin: isSuperAdminEmail(cleanEmail),
      lastLoginAt: serverTimestamp(),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
    },
    { merge: true }
  );

  return { disabled: Boolean(existingData.disabled) && !isSuperAdminEmail(cleanEmail) };
}

// ---------- Workspace Operations ----------

export async function syncWorkspaceJoinCodeIndex(
  workspaceId,
  rawCode,
  demoMode = false
) {
  const cleanCode = String(rawCode || "").trim().toUpperCase();
  if (!workspaceId || !cleanCode || demoMode) return;
  try {
    await setDoc(
      doc(db, "workspaceJoinCodes", cleanCode),
      {
        workspaceId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Best-effort index sync; ignore if offline or rules not yet deployed
  }
}

export async function ensureTeacherWorkspace(user, demoMode = false) {
  if (demoMode) {
    return readDemoState().workspaces[0];
  }

  const cleanEmail = String(user.email || "").trim().toLowerCase();

  // Super Admin login is standalone and NOT tied to any school workspace
  if (isSuperAdminEmail(cleanEmail)) {
    return null;
  }

  // 1. Check if user is already a member of a workspace
  const memberSnap = await getDocs(
    query(
      collection(db, "workspaces"),
      where("teacherUids", "array-contains", user.uid)
    )
  );
  if (!memberSnap.empty) {
    const d = memberSnap.docs[0];
    const data = d.data() || {};
    const suspended = Array.isArray(data.suspendedUids) ? data.suspendedUids : [];
    if (suspended.includes(user.uid)) {
      throw new Error(
        "Your access to this PE workspace has been suspended by the administrator."
      );
    }

    const updates = {};
    if (!Array.isArray(data.exercises) || data.exercises.length === 0) {
      updates.exercises = DEFAULT_EXERCISES;
    }
    if (!data.joinCode) {
      updates.joinCode = generateJoinCode();
    }
    if (cleanEmail && data?.teacherEmails?.[user.uid] !== cleanEmail) {
      updates[`teacherEmails.${user.uid}`] = cleanEmail;
    }
    const preferredName =
      user.displayName || (cleanEmail ? cleanEmail.split("@")[0] : "");
    if (preferredName && !data?.teacherNames?.[user.uid]) {
      updates[`teacherNames.${user.uid}`] = preferredName;
    }
    if (Object.keys(updates).length > 0) {
      await updateDoc(doc(db, "workspaces", d.id), updates);
    }
    const resolvedJoinCode = updates.joinCode || data.joinCode;
    if (resolvedJoinCode) {
      syncWorkspaceJoinCodeIndex(d.id, resolvedJoinCode, false);
    }
    return { id: d.id, ...data, ...updates };
  }

  // 2. Check if Super Admin pre-assigned this teacher's email to a workspace
  if (cleanEmail) {
    const pendingSnap = await getDocs(
      query(
        collection(db, "workspaces"),
        where("pendingTeacherEmails", "array-contains", cleanEmail)
      )
    );
    if (!pendingSnap.empty) {
      const d = pendingSnap.docs[0];
      const data = d.data() || {};
      const key = emailMapKey(cleanEmail);
      const pendingName = data?.pendingTeacherNames?.[key] || "";
      const preferredName =
        user.displayName ||
        pendingName ||
        (cleanEmail ? cleanEmail.split("@")[0] : "PE Teacher");
      const updatePayload = {
        teacherUids: arrayUnion(user.uid),
        pendingTeacherEmails: arrayRemove(cleanEmail),
        [`teacherEmails.${user.uid}`]: cleanEmail,
        [`teacherNames.${user.uid}`]: preferredName,
      };
      if (pendingName) {
        updatePayload[`pendingTeacherNames.${key}`] = deleteField();
      }
      await updateDoc(doc(db, "workspaces", d.id), updatePayload);
      return {
        id: d.id,
        ...data,
        teacherUids: Array.from(new Set([...(data.teacherUids || []), user.uid])),
        teacherEmails: { ...data.teacherEmails, [user.uid]: cleanEmail },
        teacherNames: { ...data.teacherNames, [user.uid]: preferredName },
      };
    }
  }

  // 3. Invite-only protection: unassigned teachers cannot auto-create a School Account
  return null;
}

export async function joinWorkspaceByCode(user, rawCode, demoMode = false) {
  if (demoMode) {
    throw new Error("Co-teacher join is available when signed into Firebase.");
  }
  const cleanCode = String(rawCode || "").trim().toUpperCase();
  if (!cleanCode) throw new Error("Enter a 6-character workspace join code.");

  const codeSnap = await getDoc(doc(db, "workspaceJoinCodes", cleanCode));
  if (!codeSnap.exists() || !codeSnap.data()?.workspaceId) {
    throw new Error(`No PE workspace found with code "${cleanCode}".`);
  }
  const workspaceId = String(codeSnap.data().workspaceId).trim();
  const cleanEmail = String(user.email || "").trim().toLowerCase();
  const preferredName =
    user.displayName || (cleanEmail ? cleanEmail.split("@")[0] : "PE Teacher");

  try {
    await updateDoc(doc(db, "workspaces", workspaceId), {
      teacherUids: arrayUnion(user.uid),
      ...(cleanEmail ? { [`teacherEmails.${user.uid}`]: cleanEmail } : {}),
      [`teacherNames.${user.uid}`]: preferredName,
      lastJoinedWithCode: cleanCode,
    });
  } catch (err) {
    if (err?.code === "permission-denied") {
      throw new Error(
        "Could not join this school workspace. Either the join code has changed, you are already a member, or your access has been suspended."
      );
    }
    throw err;
  }

  const wsSnap = await getDoc(doc(db, "workspaces", workspaceId));
  if (!wsSnap.exists()) {
    throw new Error(`No PE workspace found with code "${cleanCode}".`);
  }
  return { id: wsSnap.id, ...wsSnap.data() };
}

export function subscribeWorkspace(workspaceId, callback, demoMode = false) {
  if (!workspaceId) return () => {};
  if (demoMode) {
    const emit = () => {
      const ws = (readDemoState().workspaces || []).find(
        (w) => w.id === workspaceId
      );
      if (ws) callback(ws);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }
  return onSnapshot(doc(db, "workspaces", workspaceId), (snap) => {
    if (snap.exists()) {
      callback({ id: snap.id, ...snap.data() });
    }
  });
}

export async function updateWorkspace(workspaceId, patch, demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) =>
      w.id === workspaceId ? { ...w, ...patch } : w
    );
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "workspaces", workspaceId), patch);
}

// ---------- Super Admin Operations ----------

export function subscribeAllWorkspaces(callback, demoMode = false) {
  if (demoMode) {
    const emit = () => callback([...(readDemoState().workspaces || [])]);
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }
  return onSnapshot(collection(db, "workspaces"), (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    callback(list);
  });
}

export function subscribeAllUsers(callback, demoMode = false) {
  if (demoMode) {
    const emit = () => callback([...(readDemoState().users || [])]);
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }
  return onSnapshot(collection(db, "users"), (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => String(a.email || "").localeCompare(String(b.email || "")));
    callback(list);
  });
}

export async function adminCreateWorkspace(
  { name, schoolName, teacherEmail, teacherName = "", adminUid },
  demoMode = false
) {
  const cleanEmail = String(teacherEmail || "").trim().toLowerCase();
  const cleanTeacherName = String(teacherName || "").trim();
  const payload = {
    name: String(name || "").trim() || "New PE Workspace",
    schoolName: String(schoolName || "").trim() || "Menifee Union School District",
    ownerUid: adminUid || "admin",
    teacherUids: [],
    suspendedUids: [],
    teacherEmails: {},
    teacherNames: {},
    pendingTeacherEmails: cleanEmail ? [cleanEmail] : [],
    pendingTeacherNames:
      cleanEmail && cleanTeacherName
        ? { [emailMapKey(cleanEmail)]: cleanTeacherName }
        : {},
    joinCode: generateJoinCode(),
    themeColor: "#0f4c81",
    logoDataUrl: "",
    exercises: DEFAULT_EXERCISES,
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("ws");
    const yrId = generateId("yr");
    const yearLabel = getSuggestedSchoolYearLabel();
    const created = { id, ...payload, createdAt: Date.now() };
    state.workspaces = [...(state.workspaces || []), created];
    state.schoolYearsByWorkspace[id] = [
      {
        id: yrId,
        label: yearLabel,
        name: `${yearLabel} PE Classes`,
        archived: false,
        periods: createDefaultPeriods(),
        createdAt: Date.now(),
      },
    ];
    state.studentsByYear[yrId] = [];
    state.activitiesByYear[yrId] = [];
    state.reportBatchesByWorkspace[id] = [];
    writeDemoState(state);
    return created;
  }

  // If teacher already exists in users directory, link their uid immediately
  if (cleanEmail) {
    const userSnap = await getDocs(
      query(collection(db, "users"), where("email", "==", cleanEmail))
    );
    if (!userSnap.empty) {
      const u = userSnap.docs[0].data();
      const resolvedName =
        cleanTeacherName || u.displayName || cleanEmail.split("@")[0] || "PE Teacher";
      payload.teacherUids = [u.uid];
      payload.ownerUid = u.uid;
      payload.teacherEmails = { [u.uid]: cleanEmail };
      payload.teacherNames = { [u.uid]: resolvedName };
      payload.pendingTeacherEmails = [];
      payload.pendingTeacherNames = {};
    }
  }

  const wsRef = await addDoc(collection(db, "workspaces"), {
    ...payload,
    createdAt: serverTimestamp(),
  });

  await syncWorkspaceJoinCodeIndex(wsRef.id, payload.joinCode, false);

  const yearLabel = getSuggestedSchoolYearLabel();
  await addDoc(collection(db, "workspaces", wsRef.id, "schoolYears"), {
    label: yearLabel,
    name: `${yearLabel} PE Classes`,
    archived: false,
    periods: createDefaultPeriods(),
    createdAt: serverTimestamp(),
  });

  return { id: wsRef.id, ...payload };
}

export async function adminAddTeacherToWorkspace(
  workspaceId,
  rawEmail,
  allUsers = [],
  demoMode = false,
  teacherName = ""
) {
  const cleanEmail = String(rawEmail || "").trim().toLowerCase();
  const cleanName = String(teacherName || "").trim();
  if (!cleanEmail) throw new Error("Enter a valid teacher email address.");

  let matchedUser = (allUsers || []).find(
    (u) => String(u.email || "").trim().toLowerCase() === cleanEmail
  );

  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      if (w.id !== workspaceId) return w;
      if (matchedUser?.uid) {
        return {
          ...w,
          teacherUids: Array.from(
            new Set([...(w.teacherUids || []), matchedUser.uid])
          ),
          teacherEmails: {
            ...w.teacherEmails,
            [matchedUser.uid]: cleanEmail,
          },
          teacherNames: {
            ...w.teacherNames,
            [matchedUser.uid]:
              cleanName ||
              matchedUser.displayName ||
              cleanEmail.split("@")[0] ||
              "PE Teacher",
          },
          pendingTeacherEmails: (w.pendingTeacherEmails || []).filter(
            (e) => e !== cleanEmail
          ),
          suspendedUids: (w.suspendedUids || []).filter(
            (id) => id !== matchedUser.uid
          ),
        };
      }
      const nextPendingNames = { ...w.pendingTeacherNames };
      if (cleanName) nextPendingNames[emailMapKey(cleanEmail)] = cleanName;
      return {
        ...w,
        pendingTeacherEmails: Array.from(
          new Set([...(w.pendingTeacherEmails || []), cleanEmail])
        ),
        pendingTeacherNames: nextPendingNames,
      };
    });
    writeDemoState(state);
    return;
  }

  // Also check Firestore directly in case users list hasn't refreshed yet
  if (!matchedUser?.uid) {
    const userSnap = await getDocs(
      query(collection(db, "users"), where("email", "==", cleanEmail))
    );
    if (!userSnap.empty) {
      matchedUser = userSnap.docs[0].data();
    }
  }

  const key = emailMapKey(cleanEmail);

  if (matchedUser?.uid) {
    const resolvedName =
      cleanName ||
      matchedUser.displayName ||
      cleanEmail.split("@")[0] ||
      "PE Teacher";
    await updateDoc(doc(db, "workspaces", workspaceId), {
      teacherUids: arrayUnion(matchedUser.uid),
      suspendedUids: arrayRemove(matchedUser.uid),
      pendingTeacherEmails: arrayRemove(cleanEmail),
      [`pendingTeacherNames.${key}`]: deleteField(),
      [`teacherEmails.${matchedUser.uid}`]: cleanEmail,
      [`teacherNames.${matchedUser.uid}`]: resolvedName,
    });
  } else {
    const patch = {
      pendingTeacherEmails: arrayUnion(cleanEmail),
    };
    if (cleanName) {
      patch[`pendingTeacherNames.${key}`] = cleanName;
    }
    await updateDoc(doc(db, "workspaces", workspaceId), patch);
  }
}

export async function adminMoveTeacherToSchool(
  {
    uid = "",
    email = "",
    displayName = "",
    fromWorkspaceIds = [],
    toWorkspaceId = "",
  },
  demoMode = false
) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanName =
    String(displayName || "").trim() ||
    (cleanEmail ? cleanEmail.split("@")[0] : "PE Teacher");
  const removeIds = Array.from(new Set(fromWorkspaceIds.filter(Boolean))).filter(
    (id) => id !== toWorkspaceId
  );

  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      // Remove from source school(s)
      if (removeIds.includes(w.id)) {
        const nextEmails = { ...w.teacherEmails };
        const nextNames = { ...w.teacherNames };
        if (uid) {
          delete nextEmails[uid];
          delete nextNames[uid];
        }
        return {
          ...w,
          teacherUids: uid
            ? (w.teacherUids || []).filter((id) => id !== uid)
            : w.teacherUids || [],
          suspendedUids: uid
            ? (w.suspendedUids || []).filter((id) => id !== uid)
            : w.suspendedUids || [],
          teacherEmails: nextEmails,
          teacherNames: nextNames,
          pendingTeacherEmails: cleanEmail
            ? (w.pendingTeacherEmails || []).filter((e) => e !== cleanEmail)
            : w.pendingTeacherEmails || [],
        };
      }
      // Add to target school
      if (toWorkspaceId && w.id === toWorkspaceId) {
        if (uid) {
          return {
            ...w,
            teacherUids: Array.from(new Set([...(w.teacherUids || []), uid])),
            suspendedUids: (w.suspendedUids || []).filter((id) => id !== uid),
            teacherEmails: cleanEmail
              ? { ...w.teacherEmails, [uid]: cleanEmail }
              : w.teacherEmails || {},
            teacherNames: { ...w.teacherNames, [uid]: cleanName },
            pendingTeacherEmails: cleanEmail
              ? (w.pendingTeacherEmails || []).filter((e) => e !== cleanEmail)
              : w.pendingTeacherEmails || [],
          };
        }
        if (cleanEmail) {
          return {
            ...w,
            pendingTeacherEmails: Array.from(
              new Set([...(w.pendingTeacherEmails || []), cleanEmail])
            ),
          };
        }
      }
      return w;
    });
    writeDemoState(state);
    return;
  }

  const batch = writeBatch(db);
  removeIds.forEach((srcId) => {
    const patch = {};
    if (uid) {
      patch.teacherUids = arrayRemove(uid);
      patch.suspendedUids = arrayRemove(uid);
      patch[`teacherEmails.${uid}`] = deleteField();
      patch[`teacherNames.${uid}`] = deleteField();
    }
    if (cleanEmail) {
      patch.pendingTeacherEmails = arrayRemove(cleanEmail);
    }
    batch.update(doc(db, "workspaces", srcId), patch);
  });

  if (toWorkspaceId) {
    if (uid) {
      batch.update(doc(db, "workspaces", toWorkspaceId), {
        teacherUids: arrayUnion(uid),
        suspendedUids: arrayRemove(uid),
        ...(cleanEmail ? { [`teacherEmails.${uid}`]: cleanEmail } : {}),
        [`teacherNames.${uid}`]: cleanName,
        ...(cleanEmail ? { pendingTeacherEmails: arrayRemove(cleanEmail) } : {}),
      });
    } else if (cleanEmail) {
      batch.update(doc(db, "workspaces", toWorkspaceId), {
        pendingTeacherEmails: arrayUnion(cleanEmail),
      });
    }
  }

  await batch.commit();
}

export async function adminRemoveTeacherFromWorkspace(
  workspaceId,
  { uid, pendingEmail },
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      if (w.id !== workspaceId) return w;
      const nextEmails = { ...w.teacherEmails };
      if (uid) delete nextEmails[uid];
      return {
        ...w,
        teacherUids: uid
          ? (w.teacherUids || []).filter((id) => id !== uid)
          : w.teacherUids || [],
        suspendedUids: uid
          ? (w.suspendedUids || []).filter((id) => id !== uid)
          : w.suspendedUids || [],
        teacherEmails: nextEmails,
        pendingTeacherEmails: pendingEmail
          ? (w.pendingTeacherEmails || []).filter((e) => e !== pendingEmail)
          : w.pendingTeacherEmails || [],
      };
    });
    writeDemoState(state);
    return;
  }

  const patch = {};
  if (uid) {
    patch.teacherUids = arrayRemove(uid);
    patch.suspendedUids = arrayRemove(uid);
    patch[`teacherEmails.${uid}`] = deleteField();
    patch[`teacherNames.${uid}`] = deleteField();
  }
  if (pendingEmail) {
    patch.pendingTeacherEmails = arrayRemove(pendingEmail);
    patch[`pendingTeacherNames.${emailMapKey(pendingEmail)}`] = deleteField();
  }
  await updateDoc(doc(db, "workspaces", workspaceId), patch);
}

export async function adminToggleSuspendTeacher(
  workspaceId,
  uid,
  shouldSuspend,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      if (w.id !== workspaceId) return w;
      const cur = Array.isArray(w.suspendedUids) ? w.suspendedUids : [];
      return {
        ...w,
        suspendedUids: shouldSuspend
          ? Array.from(new Set([...cur, uid]))
          : cur.filter((id) => id !== uid),
      };
    });
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "workspaces", workspaceId), {
    suspendedUids: shouldSuspend ? arrayUnion(uid) : arrayRemove(uid),
  });
}

export async function adminToggleDisableUser(
  uid,
  shouldDisable,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.users = (state.users || []).map((u) =>
      u.uid === uid ? { ...u, disabled: shouldDisable } : u
    );
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "users", uid), { disabled: shouldDisable });
}

export async function adminDeleteWorkspace(workspaceId, demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).filter(
      (w) => w.id !== workspaceId
    );
    delete state.schoolYearsByWorkspace[workspaceId];
    delete state.reportBatchesByWorkspace[workspaceId];
    writeDemoState(state);
    return;
  }
  await deleteDoc(doc(db, "workspaces", workspaceId));
}

// ---------- Account Request Operations ----------

export async function submitAccountRequest(
  { fullName, schoolName, email },
  demoMode = false
) {
  const cleanName = String(fullName || "").trim();
  const cleanSchool = String(schoolName || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanName) throw new Error("Please enter your full name.");
  if (!cleanSchool) throw new Error("Please enter your school name.");
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid school Google email address.");
  }

  const payload = {
    fullName: cleanName,
    schoolName: cleanSchool,
    email: cleanEmail,
    status: "pending",
  };

  if (demoMode) {
    const state = readDemoState();
    const created = {
      id: generateId("req"),
      ...payload,
      createdAt: Date.now(),
    };
    state.accountRequests = [created, ...(state.accountRequests || [])];
    writeDemoState(state);
    return created;
  }

  const ref = await addDoc(collection(db, "accountRequests"), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return { id: ref.id, ...payload };
}

export function subscribeAccountRequests(callback, demoMode = false) {
  if (demoMode) {
    const emit = () => callback([...(readDemoState().accountRequests || [])]);
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(
    collection(db, "accountRequests"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
      callback(list);
    },
    (err) => {
      console.error("Failed subscribing to accountRequests:", err);
      callback([]);
    }
  );
}

export async function adminUpdateAccountRequest(
  requestId,
  patch,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.accountRequests = (state.accountRequests || []).map((r) =>
      r.id === requestId ? { ...r, ...patch, reviewedAt: Date.now() } : r
    );
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "accountRequests", requestId), {
    ...patch,
    reviewedAt: serverTimestamp(),
  });
}

export async function adminDeleteAccountRequest(requestId, demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    state.accountRequests = (state.accountRequests || []).filter(
      (r) => r.id !== requestId
    );
    writeDemoState(state);
    return;
  }
  await deleteDoc(doc(db, "accountRequests", requestId));
}

// ---------- School Years Operations ----------

export function subscribeSchoolYears(workspaceId, callback, demoMode = false) {
  if (!workspaceId) {
    callback([]);
    return () => {};
  }
  if (demoMode) {
    const emit = () => {
      const years = [
        ...(readDemoState().schoolYearsByWorkspace?.[workspaceId] || []),
      ].sort((a, b) =>
        String(b.label || "").localeCompare(String(a.label || ""))
      );
      callback(years);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(
    collection(db, "workspaces", workspaceId, "schoolYears"),
    orderBy("label", "desc")
  );
  return onSnapshot(q, (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}

export async function createSchoolYear(
  workspaceId,
  { label, name, periods },
  demoMode = false
) {
  const cleanLabel = String(label || "").trim();
  const payload = {
    label: cleanLabel,
    name: String(name || "").trim() || `${cleanLabel} PE Classes`,
    archived: false,
    periods:
      Array.isArray(periods) && periods.length === 6
        ? periods
        : createDefaultPeriods(),
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("yr");
    const created = { id, ...payload, createdAt: Date.now() };
    const existing = state.schoolYearsByWorkspace[workspaceId] || [];
    state.schoolYearsByWorkspace[workspaceId] = [created, ...existing];
    state.studentsByYear[id] = [];
    state.activitiesByYear[id] = [];
    writeDemoState(state);
    return created;
  }

  const ref = await addDoc(
    collection(db, "workspaces", workspaceId, "schoolYears"),
    {
      ...payload,
      createdAt: serverTimestamp(),
    }
  );
  return { id: ref.id, ...payload };
}

export async function updateSchoolYear(
  workspaceId,
  yearId,
  patch,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.schoolYearsByWorkspace[workspaceId] = (
      state.schoolYearsByWorkspace[workspaceId] || []
    ).map((y) => (y.id === yearId ? { ...y, ...patch } : y));
    writeDemoState(state);
    return;
  }
  await updateDoc(
    doc(db, "workspaces", workspaceId, "schoolYears", yearId),
    patch
  );
}

// ---------- Students (Rosters) Operations ----------

export function subscribeStudents(
  workspaceId,
  yearId,
  callback,
  demoMode = false
) {
  if (!workspaceId || !yearId) {
    callback([]);
    return () => {};
  }

  if (demoMode) {
    const emit = () => {
      const list = [...(readDemoState().studentsByYear?.[yearId] || [])].sort(
        (a, b) =>
          `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(
            `${b.lastName || ""} ${b.firstName || ""}`
          )
      );
      callback(list);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(
    collection(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "students"
    ),
    orderBy("lastName", "asc")
  );
  return onSnapshot(q, (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}

export async function addStudent(
  workspaceId,
  yearId,
  studentData,
  demoMode = false
) {
  const payload = {
    period: Number(studentData.period) || 1,
    firstName: String(studentData.firstName || "").trim(),
    lastName: String(studentData.lastName || "").trim(),
    gender: String(studentData.gender || "").trim(),
    gradeLevel: String(studentData.gradeLevel || "").trim(),
    group: String(studentData.group || "").trim(),
    teacherUid: String(studentData.teacherUid || "").trim(),
    teacherName: String(studentData.teacherName || "").trim(),
    sharedWithUids: Array.isArray(studentData.sharedWithUids)
      ? studentData.sharedWithUids
      : [],
    active: studentData.active !== false,
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("stu");
    const list = state.studentsByYear[yearId] || [];
    state.studentsByYear[yearId] = [
      ...list,
      { id, ...payload, createdAt: Date.now() },
    ];
    writeDemoState(state);
    return id;
  }

  const ref = await addDoc(
    collection(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "students"
    ),
    {
      ...payload,
      createdAt: serverTimestamp(),
    }
  );
  return ref.id;
}

function buildStudentNameDedupeKey(firstName, lastName) {
  const f = String(firstName || "").trim().toLowerCase().replace(/\s+/g, " ");
  const l = String(lastName || "").trim().toLowerCase().replace(/\s+/g, " ");
  return f || l ? `${l}|${f}` : "";
}

export async function bulkImportStudents(
  workspaceId,
  yearId,
  periodNumber,
  parsedRows,
  existingPeriodStudents = [],
  demoMode = false,
  teacherInfo = {}
) {
  const ownerUid = String(teacherInfo?.uid || "").trim();
  const ownerName = String(teacherInfo?.name || "").trim();
  const existingByName = new Map();
  existingPeriodStudents.forEach((s) => {
    const key = buildStudentNameDedupeKey(s.firstName, s.lastName);
    if (key) existingByName.set(key, s);
  });

  let addedCount = 0;
  let updatedCount = 0;

  if (demoMode) {
    const state = readDemoState();
    const list = [...(state.studentsByYear[yearId] || [])];

    parsedRows.forEach((row) => {
      const nameKey = buildStudentNameDedupeKey(row.firstName, row.lastName);
      const match = nameKey ? existingByName.get(nameKey) : null;
      if (match) {
        const idx = list.findIndex((s) => s.id === match.id);
        if (idx >= 0) {
          list[idx] = {
            ...list[idx],
            firstName: row.firstName || list[idx].firstName,
            lastName: row.lastName || list[idx].lastName,
            gender: row.gender || list[idx].gender,
            gradeLevel: row.gradeLevel || list[idx].gradeLevel,
            group: row.group || list[idx].group || "",
            ...(ownerUid && !list[idx].teacherUid
              ? { teacherUid: ownerUid, teacherName: ownerName }
              : {}),
            active: true,
          };
          updatedCount += 1;
        }
      } else {
        list.push({
          id: generateId("stu"),
          period: Number(periodNumber),
          firstName: row.firstName || "",
          lastName: row.lastName || "",
          gender: row.gender || "",
          gradeLevel: row.gradeLevel || "",
          group: row.group || "",
          teacherUid: ownerUid,
          teacherName: ownerName,
          sharedWithUids: [],
          active: true,
          createdAt: Date.now(),
        });
        addedCount += 1;
      }
    });

    state.studentsByYear[yearId] = list;
    writeDemoState(state);
    return { addedCount, updatedCount };
  }

  const colRef = collection(
    db,
    "workspaces",
    workspaceId,
    "schoolYears",
    yearId,
    "students"
  );

  for (let i = 0; i < parsedRows.length; i += 15) {
    const chunk = parsedRows.slice(i, i + 15);
    const batch = writeBatch(db);
    chunk.forEach((row) => {
      const nameKey = buildStudentNameDedupeKey(row.firstName, row.lastName);
      const match = nameKey ? existingByName.get(nameKey) : null;
      if (match) {
        batch.update(doc(colRef, match.id), {
          firstName: row.firstName || match.firstName,
          lastName: row.lastName || match.lastName,
          gender: row.gender || match.gender,
          gradeLevel: row.gradeLevel || match.gradeLevel,
          group: row.group || match.group || "",
          ...(ownerUid && !match.teacherUid
            ? { teacherUid: ownerUid, teacherName: ownerName }
            : {}),
          active: true,
          studentId: deleteField(),
        });
        updatedCount += 1;
      } else {
        const newRef = doc(colRef);
        batch.set(newRef, {
          period: Number(periodNumber),
          firstName: row.firstName || "",
          lastName: row.lastName || "",
          gender: row.gender || "",
          gradeLevel: row.gradeLevel || "",
          group: row.group || "",
          teacherUid: ownerUid,
          teacherName: ownerName,
          sharedWithUids: [],
          active: true,
          createdAt: serverTimestamp(),
        });
        addedCount += 1;
      }
    });
    await batch.commit();
  }

  return { addedCount, updatedCount };
}

export async function bulkShareStudents(
  workspaceId,
  yearId,
  studentIds,
  targetTeacherUid,
  shouldShare = true,
  demoMode = false
) {
  if (!targetTeacherUid || !Array.isArray(studentIds) || studentIds.length === 0) {
    return;
  }

  if (demoMode) {
    const idSet = new Set(studentIds);
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map(
      (s) => {
        if (!idSet.has(s.id)) return s;
        const cur = Array.isArray(s.sharedWithUids) ? s.sharedWithUids : [];
        return {
          ...s,
          sharedWithUids: shouldShare
            ? Array.from(new Set([...cur, targetTeacherUid]))
            : cur.filter((id) => id !== targetTeacherUid),
        };
      }
    );
    writeDemoState(state);
    return;
  }

  for (let i = 0; i < studentIds.length; i += 15) {
    const chunk = studentIds.slice(i, i + 15);
    const batch = writeBatch(db);
    chunk.forEach((stuId) => {
      batch.update(
        doc(
          db,
          "workspaces",
          workspaceId,
          "schoolYears",
          yearId,
          "students",
          stuId
        ),
        {
          sharedWithUids: shouldShare
            ? arrayUnion(targetTeacherUid)
            : arrayRemove(targetTeacherUid),
          studentId: deleteField(),
        }
      );
    });
    await batch.commit();
  }
}

export async function updateStudent(
  workspaceId,
  yearId,
  studentDocId,
  patch,
  demoMode = false
) {
  const safePatch = { ...patch };
  delete safePatch.studentId;
  if (demoMode) {
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map(
      (s) => {
        if (s.id !== studentDocId) return s;
        const next = { ...s, ...safePatch };
        delete next.studentId;
        return next;
      }
    );
    writeDemoState(state);
    return;
  }
  await updateDoc(
    doc(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "students",
      studentDocId
    ),
    { ...safePatch, studentId: deleteField() }
  );
}

export async function bulkUpdateStudentGroups(
  workspaceId,
  yearId,
  updates,
  demoMode = false
) {
  if (demoMode) {
    const map = new Map(updates.map((u) => [u.id, u.group]));
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map(
      (s) => (map.has(s.id) ? { ...s, group: map.get(s.id) } : s)
    );
    writeDemoState(state);
    return;
  }

  for (let i = 0; i < updates.length; i += 15) {
    const chunk = updates.slice(i, i + 15);
    const batch = writeBatch(db);
    chunk.forEach(({ id, group }) => {
      batch.update(
        doc(
          db,
          "workspaces",
          workspaceId,
          "schoolYears",
          yearId,
          "students",
          id
        ),
        { group, studentId: deleteField() }
      );
    });
    await batch.commit();
  }
}

export async function deleteStudent(
  workspaceId,
  yearId,
  studentDocId,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).filter(
      (s) => s.id !== studentDocId
    );
    writeDemoState(state);
    return;
  }
  await deleteDoc(
    doc(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "students",
      studentDocId
    )
  );
}

export async function bulkDeleteStudents(
  workspaceId,
  yearId,
  studentDocIds = [],
  demoMode = false
) {
  const uniqueIds = Array.from(
    new Set((studentDocIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return 0;

  if (demoMode) {
    const idSet = new Set(uniqueIds);
    const state = readDemoState();
    const before = (state.studentsByYear[yearId] || []).length;
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).filter(
      (s) => !idSet.has(s.id)
    );
    writeDemoState(state);
    return Math.max(0, before - state.studentsByYear[yearId].length);
  }

  for (let i = 0; i < uniqueIds.length; i += 25) {
    const chunk = uniqueIds.slice(i, i + 25);
    const batch = writeBatch(db);
    chunk.forEach((stuId) => {
      batch.delete(
        doc(
          db,
          "workspaces",
          workspaceId,
          "schoolYears",
          yearId,
          "students",
          stuId
        )
      );
    });
    await batch.commit();
  }
  return uniqueIds.length;
}

export async function bulkMoveStudentsToTeacher(
  workspaceId,
  yearId,
  studentDocIds = [],
  targetTeacherUid,
  targetTeacherName = "",
  targetPeriod = null,
  demoMode = false
) {
  const uniqueIds = Array.from(
    new Set((studentDocIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  );
  if (!targetTeacherUid || uniqueIds.length === 0) return 0;

  const cleanPeriod =
    targetPeriod !== null && targetPeriod !== undefined && targetPeriod !== ""
      ? Number(targetPeriod)
      : null;

  if (demoMode) {
    const idSet = new Set(uniqueIds);
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map(
      (s) => {
        if (!idSet.has(s.id)) return s;
        const nextShared = (Array.isArray(s.sharedWithUids) ? s.sharedWithUids : []).filter(
          (id) => id !== targetTeacherUid
        );
        return {
          ...s,
          teacherUid: targetTeacherUid,
          teacherName: targetTeacherName || s.teacherName || "",
          sharedWithUids: nextShared,
          ...(cleanPeriod ? { period: cleanPeriod } : {}),
        };
      }
    );
    writeDemoState(state);
    return uniqueIds.length;
  }

  for (let i = 0; i < uniqueIds.length; i += 25) {
    const chunk = uniqueIds.slice(i, i + 25);
    const batch = writeBatch(db);
    chunk.forEach((stuId) => {
      const patch = {
        teacherUid: targetTeacherUid,
        teacherName: targetTeacherName || "",
        sharedWithUids: arrayRemove(targetTeacherUid),
        studentId: deleteField(),
      };
      if (cleanPeriod) {
        patch.period = cleanPeriod;
      }
      batch.update(
        doc(
          db,
          "workspaces",
          workspaceId,
          "schoolYears",
          yearId,
          "students",
          stuId
        ),
        patch
      );
    });
    await batch.commit();
  }
  return uniqueIds.length;
}

// ---------- Activities Operations ----------

export function subscribeActivities(
  workspaceId,
  yearId,
  callback,
  demoMode = false
) {
  if (!workspaceId || !yearId) {
    callback([]);
    return () => {};
  }

  if (demoMode) {
    const emit = () => {
      const list = [...(readDemoState().activitiesByYear?.[yearId] || [])].sort(
        (a, b) =>
          (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
      );
      callback(list);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(
    collection(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "activities"
    ),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}

export async function createActivity(
  workspaceId,
  yearId,
  activityPayload,
  demoMode = false
) {
  const payload = {
    title: String(activityPayload.title || "").trim(),
    description: String(activityPayload.description || "").trim(),
    date: activityPayload.date,
    period: Number(activityPayload.period) || 1,
    exerciseId: activityPayload.exerciseId,
    exerciseName: activityPayload.exerciseName,
    unit: activityPayload.unit || "",
    activityType: activityPayload.activityType === "time" ? "time" : "count",
    fitnessTestId: String(activityPayload.fitnessTestId || "").trim(),
    fitnessTestName: String(activityPayload.fitnessTestName || "").trim(),
    selectionMode: activityPayload.selectionMode || "all",
    selectedGroups: Array.isArray(activityPayload.selectedGroups)
      ? activityPayload.selectedGroups
      : [],
    studentIds: Array.isArray(activityPayload.studentIds)
      ? activityPayload.studentIds
      : [],
    teacherUid: String(activityPayload.teacherUid || "").trim(),
    teacherName: String(activityPayload.teacherName || "").trim(),
    status: "in_progress",
    results: activityPayload.results || {},
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("act");
    const created = {
      id,
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const list = state.activitiesByYear[yearId] || [];
    state.activitiesByYear[yearId] = [created, ...list];
    writeDemoState(state);
    return created;
  }

  const ref = await addDoc(
    collection(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "activities"
    ),
    {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  );
  return { id: ref.id, ...payload };
}

export async function saveActivityResults(
  workspaceId,
  yearId,
  activityId,
  { results, status },
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.activitiesByYear[yearId] = (
      state.activitiesByYear[yearId] || []
    ).map((a) =>
      a.id === activityId
        ? {
            ...a,
            results,
            status: status || a.status,
            updatedAt: Date.now(),
          }
        : a
    );
    writeDemoState(state);
    return;
  }

  await updateDoc(
    doc(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "activities",
      activityId
    ),
    {
      results,
      ...(status ? { status } : {}),
      updatedAt: serverTimestamp(),
    }
  );
}

export async function updateActivity(
  workspaceId,
  yearId,
  activityId,
  patch,
  demoMode = false
) {
  const cleanPatch = { ...patch };
  if ("title" in cleanPatch) {
    cleanPatch.title = String(cleanPatch.title || "").trim();
    if (!cleanPatch.title) {
      throw new Error("Activity name cannot be empty.");
    }
  }
  if ("description" in cleanPatch) {
    cleanPatch.description = String(cleanPatch.description || "").trim();
  }

  if (demoMode) {
    const state = readDemoState();
    state.activitiesByYear[yearId] = (
      state.activitiesByYear[yearId] || []
    ).map((a) =>
      a.id === activityId
        ? {
            ...a,
            ...cleanPatch,
            updatedAt: Date.now(),
          }
        : a
    );
    writeDemoState(state);
    return;
  }

  await updateDoc(
    doc(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "activities",
      activityId
    ),
    {
      ...cleanPatch,
      updatedAt: serverTimestamp(),
    }
  );
}

export async function updateActivityDetails(
  workspaceId,
  yearId,
  activityId,
  { title, description },
  demoMode = false
) {
  return updateActivity(
    workspaceId,
    yearId,
    activityId,
    { title, description },
    demoMode
  );
}

export async function deleteActivity(
  workspaceId,
  yearId,
  activityId,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.activitiesByYear[yearId] = (
      state.activitiesByYear[yearId] || []
    ).filter((a) => a.id !== activityId);
    writeDemoState(state);
    return;
  }
  await deleteDoc(
    doc(
      db,
      "workspaces",
      workspaceId,
      "schoolYears",
      yearId,
      "activities",
      activityId
    )
  );
}

// ---------- Shareable Batch Report Links ----------

export async function createReportBatch(
  workspaceId,
  batchPayload,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    const id = generateId("rpt");
    const created = { id, ...batchPayload, createdAt: Date.now() };
    const existing = state.reportBatchesByWorkspace?.[workspaceId] || [];
    state.reportBatchesByWorkspace = {
      ...state.reportBatchesByWorkspace,
      [workspaceId]: [created, ...existing],
    };
    writeDemoState(state);
    return created;
  }

  const ref = await addDoc(
    collection(db, "workspaces", workspaceId, "reportBatches"),
    {
      ...batchPayload,
      createdAt: serverTimestamp(),
    }
  );
  return { id: ref.id, ...batchPayload };
}

export async function getReportBatch(workspaceId, batchId, demoMode = false) {
  if (demoMode) {
    const list = readDemoState().reportBatchesByWorkspace?.[workspaceId] || [];
    return list.find((b) => b.id === batchId) || null;
  }
  const snap = await getDoc(
    doc(db, "workspaces", workspaceId, "reportBatches", batchId)
  );
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export function subscribeReportBatches(
  workspaceId,
  callback,
  demoMode = false
) {
  if (!workspaceId) {
    callback([]);
    return () => {};
  }
  if (demoMode) {
    const emit = () => {
      callback([
        ...(readDemoState().reportBatchesByWorkspace?.[workspaceId] || []),
      ]);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }
  const q = query(
    collection(db, "workspaces", workspaceId, "reportBatches"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(
    q,
    (snap) => {
      callback((snap?.docs || []).map((d) => ({ id: d.id, ...d.data() })));
    },
    () => callback([])
  );
}

export async function deleteReportBatch(workspaceId, batchId, demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    state.reportBatchesByWorkspace[workspaceId] = (
      state.reportBatchesByWorkspace?.[workspaceId] || []
    ).filter((b) => b.id !== batchId);
    writeDemoState(state);
    return;
  }
  await deleteDoc(doc(db, "workspaces", workspaceId, "reportBatches", batchId));
}

// ---------- Cross-Year Historical Fetch ----------

export async function fetchAllYearsActivities(
  workspaceId,
  schoolYears,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    return schoolYears.map((yr) => ({
      year: yr,
      activities: state.activitiesByYear?.[yr.id] || [],
    }));
  }

  const results = await Promise.all(
    schoolYears.map(async (yr) => {
      try {
        const snap = await getDocs(
          collection(
            db,
            "workspaces",
            workspaceId,
            "schoolYears",
            yr.id,
            "activities"
          )
        );
        return {
          year: yr,
          activities: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        };
      } catch {
        return { year: yr, activities: [] };
      }
    })
  );
  return results;
}

// ---------- Public Anonymous Records Board (Access-Code Gated) ----------

export async function isRecordsAccessCodeTaken(
  rawCode,
  excludeWorkspaceId = "",
  demoMode = false
) {
  const cleanCode = normalizeRecordsAccessCode(rawCode);
  if (!cleanCode) return false;

  if (demoMode) {
    const state = readDemoState();
    return (state.workspaces || []).some(
      (w) =>
        w.id !== excludeWorkspaceId &&
        normalizeRecordsAccessCode(w.publicRecordsCode) === cleanCode
    );
  }

  const snap = await getDoc(doc(db, "publicRecords", cleanCode));
  if (!snap.exists()) return false;
  return snap.data()?.workspaceId !== excludeWorkspaceId;
}

export async function toggleTeacherHiddenFromPublicRecords(
  workspaceId,
  teacherUid,
  shouldHide,
  demoMode = false
) {
  if (!workspaceId || !teacherUid) return;
  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      if (w.id !== workspaceId) return w;
      const cur = Array.isArray(w.publicRecordsHiddenTeacherUids)
        ? w.publicRecordsHiddenTeacherUids
        : [];
      return {
        ...w,
        publicRecordsHiddenTeacherUids: shouldHide
          ? Array.from(new Set([...cur, teacherUid]))
          : cur.filter((id) => id !== teacherUid),
      };
    });
    writeDemoState(state);
    return;
  }

  await updateDoc(doc(db, "workspaces", workspaceId), {
    publicRecordsHiddenTeacherUids: shouldHide
      ? arrayUnion(teacherUid)
      : arrayRemove(teacherUid),
  });
}

export async function syncPublicRecords(
  accessCode,
  snapshot,
  demoMode = false
) {
  const cleanCode = normalizeRecordsAccessCode(accessCode);
  if (!cleanCode || !snapshot) return;

  if (demoMode) {
    const state = readDemoState();
    state.publicRecordsByCode = {
      ...state.publicRecordsByCode,
      [cleanCode]: {
        ...snapshot,
        accessCode: cleanCode,
        updatedAt: Date.now(),
      },
    };
    writeDemoState(state);
    return;
  }

  await setDoc(doc(db, "publicRecords", cleanCode), {
    ...snapshot,
    accessCode: cleanCode,
    updatedAt: serverTimestamp(),
  });
}

export async function deletePublicRecordsByCode(
  accessCode,
  workspaceId = "",
  demoMode = false
) {
  const cleanCode = normalizeRecordsAccessCode(accessCode);
  if (!cleanCode) return;

  if (demoMode) {
    const state = readDemoState();
    if (state.publicRecordsByCode?.[cleanCode]) {
      const next = { ...state.publicRecordsByCode };
      delete next[cleanCode];
      state.publicRecordsByCode = next;
      writeDemoState(state);
    }
    return;
  }

  const ref = doc(db, "publicRecords", cleanCode);
  const existing = await getDoc(ref);
  if (!existing.exists()) return;
  if (workspaceId && existing.data()?.workspaceId !== workspaceId) return;
  await deleteDoc(ref);
}

export async function fetchPublicRecordByAccessCode(
  rawCode,
  demoMode = false
) {
  const cleanCode = normalizeRecordsAccessCode(rawCode);
  if (!cleanCode) return null;

  if (demoMode) {
    const state = readDemoState();
    const stored = state.publicRecordsByCode?.[cleanCode];
    if (stored) return stored;

    const ws = (state.workspaces || []).find(
      (w) =>
        w.publicRecordsEnabled &&
        normalizeRecordsAccessCode(w.publicRecordsCode) === cleanCode
    );
    if (!ws) return null;
    const years = state.schoolYearsByWorkspace?.[ws.id] || [];
    const activeYear = years.find((y) => !y.archived) || years[0] || null;
    const students = activeYear ? state.studentsByYear?.[activeYear.id] || [] : [];
    const activities = activeYear
      ? state.activitiesByYear?.[activeYear.id] || []
      : [];
    const computed = computeAnonymousPublicRecords({
      workspace: ws,
      activeYear,
      students,
      activities,
    });
    return computed ? { ...computed, updatedAt: Date.now() } : null;
  }

  const snap = await getDoc(doc(db, "publicRecords", cleanCode));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function fetchAllPublicRecords(demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    const list = [];
    const seenWorkspaceIds = new Set();

    Object.entries(state.publicRecordsByCode || {}).forEach(([code, rec]) => {
      if (rec && rec.workspaceId) {
        list.push({ id: code, ...rec });
        seenWorkspaceIds.add(rec.workspaceId);
      }
    });

    (state.workspaces || []).forEach((ws) => {
      if (!ws?.publicRecordsEnabled || seenWorkspaceIds.has(ws.id)) return;
      const code = normalizeRecordsAccessCode(ws.publicRecordsCode);
      if (!code) return;
      const years = state.schoolYearsByWorkspace?.[ws.id] || [];
      const activeYear = years.find((y) => !y.archived) || years[0] || null;
      const students = activeYear ? state.studentsByYear?.[activeYear.id] || [] : [];
      const activities = activeYear
        ? state.activitiesByYear?.[activeYear.id] || []
        : [];
      const computed = computeAnonymousPublicRecords({
        workspace: ws,
        activeYear,
        students,
        activities,
      });
      if (computed) {
        list.push({ id: code, ...computed, updatedAt: Date.now() });
      }
    });

    list.sort((a, b) =>
      String(a.schoolName || "").localeCompare(String(b.schoolName || ""))
    );
    return list;
  }

  const snap = await getDocs(collection(db, "publicRecords"));
  const list = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((rec) => rec && rec.workspaceId && rec.schoolName);
  list.sort((a, b) =>
    String(a.schoolName || "").localeCompare(String(b.schoolName || ""))
  );
  return list;
}

// ---------- Help, Feature Recommendations & Bug Reports (Feedback Inbox) ----------

const ALLOWED_FEEDBACK_CATEGORIES = new Set([
  "feature",
  "bug",
  "question",
  "help",
  "suggestion",
]);

export async function submitFeedback(payload, demoMode = false) {
  const cleanMessage = String(payload?.message || "").trim().slice(0, 4000);
  if (!cleanMessage) {
    throw new Error("Please enter details before submitting.");
  }
  const rawCategory = String(payload?.category || "feature").trim().toLowerCase();
  const category = ALLOWED_FEEDBACK_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "feature";

  const record = {
    appName: "Menifee-Fit",
    category,
    subject: String(payload?.subject || "").trim().slice(0, 200),
    message: cleanMessage,
    contactEmail: String(payload?.contactEmail || "").trim().slice(0, 160),
    userId: String(payload?.userId || (demoMode ? "demo-admin" : "")).slice(0, 128),
    userName: String(payload?.userName || "Signed-In User").trim().slice(0, 120),
    userRole: String(payload?.userRole || "teacher").trim().slice(0, 40),
    workspaceId: String(payload?.workspaceId || "").trim().slice(0, 120),
    schoolName: String(payload?.schoolName || "").trim().slice(0, 160),
    currentTab: String(payload?.currentTab || "").trim().slice(0, 80),
    status: "open",
    userAgent: String(
      typeof navigator !== "undefined" ? navigator.userAgent || "" : ""
    ).slice(0, 500),
    createdAt: new Date().toISOString(),
  };

  if (demoMode) {
    const state = readDemoState();
    const created = { id: generateId("fb"), ...record };
    state.feedback = [created, ...(state.feedback || [])];
    writeDemoState(state);
    return created;
  }

  const ref = await addDoc(collection(db, "feedback"), record);
  return { id: ref.id, ...record };
}

export function subscribeFeedback(callback, onError = null, demoMode = false) {
  if (demoMode) {
    const emit = () => {
      const list = [...(readDemoState().feedback || [])].sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      );
      callback(list);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(collection(db, "feedback"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function updateFeedbackStatus(
  feedbackId,
  nextStatus,
  demoMode = false
) {
  const status = nextStatus === "resolved" ? "resolved" : "open";
  const resolvedAt = status === "resolved" ? new Date().toISOString() : null;

  if (demoMode) {
    const state = readDemoState();
    state.feedback = (state.feedback || []).map((item) =>
      item.id === feedbackId ? { ...item, status, resolvedAt } : item
    );
    writeDemoState(state);
    return;
  }

  await updateDoc(doc(db, "feedback", feedbackId), { status, resolvedAt });
}

export async function deleteFeedbackItem(feedbackId, demoMode = false) {
  if (demoMode) {
    const state = readDemoState();
    state.feedback = (state.feedback || []).filter((item) => item.id !== feedbackId);
    writeDemoState(state);
    return;
  }

  await deleteDoc(doc(db, "feedback", feedbackId));
}

// ---------- Super Admin Invite Email Delivery Logs (Resend / SMTP Status) ----------

export async function adminRecordInviteEmailLog(
  workspaceId,
  toEmail,
  logEntry,
  demoMode = false
) {
  const cleanEmail = String(toEmail || "").trim().toLowerCase();
  if (!workspaceId || !cleanEmail || !logEntry) return;
  const key = emailMapKey(cleanEmail);
  const normalized = {
    toEmail: cleanEmail,
    provider: String(logEntry.provider || ""),
    status: String(logEntry.status || ""),
    lastEvent: String(logEntry.lastEvent || logEntry.status || ""),
    resendId: String(logEntry.resendId || logEntry.id || ""),
    sentAt: String(logEntry.sentAt || new Date().toISOString()),
    checkedAt: String(logEntry.checkedAt || new Date().toISOString()),
    error: String(logEntry.error || ""),
  };

  if (demoMode) {
    const state = readDemoState();
    state.workspaces = (state.workspaces || []).map((w) => {
      if (w.id !== workspaceId) return w;
      return {
        ...w,
        inviteEmailLogs: {
          ...w.inviteEmailLogs,
          [key]: normalized,
        },
      };
    });
    writeDemoState(state);
    return;
  }

  await updateDoc(doc(db, "workspaces", workspaceId), {
    [`inviteEmailLogs.${key}`]: normalized,
  });
}

// ---------- Privacy Compliance: Purge Legacy Student IDs ----------

function stripStudentIdFromBatchDoc(data) {
  let changed = false;
  const next = { ...data };
  const cleanEntryList = (list) =>
    list.map((rep) => {
      if (!rep || typeof rep !== "object") return rep;
      let repChanged = false;
      const nextRep = { ...rep };
      if (rep.student && "studentId" in rep.student) {
        const nextStudent = { ...rep.student };
        delete nextStudent.studentId;
        nextRep.student = nextStudent;
        repChanged = true;
      }
      if (Array.isArray(rep.rows)) {
        const nextRows = rep.rows.map((row) => {
          if (row && typeof row === "object" && "studentId" in row) {
            const copy = { ...row };
            delete copy.studentId;
            repChanged = true;
            return copy;
          }
          return row;
        });
        if (repChanged) nextRep.rows = nextRows;
      }
      if (repChanged) changed = true;
      return repChanged ? nextRep : rep;
    });

  if (Array.isArray(data?.snapshots)) {
    const cleanedSnapshots = cleanEntryList(data.snapshots);
    if (changed) next.snapshots = cleanedSnapshots;
  }
  if (Array.isArray(data?.reports)) {
    const prevChanged = changed;
    changed = false;
    const cleanedReports = cleanEntryList(data.reports);
    if (changed) next.reports = cleanedReports;
    changed = prevChanged || changed;
  }
  return { changed, next };
}

export async function adminPurgeLegacyStudentIds(
  workspaceIds = [],
  demoMode = false
) {
  const targetIds = Array.from(
    new Set((workspaceIds || []).map((id) => String(id || "").trim()).filter(Boolean))
  );
  let studentsCleaned = 0;
  let activitiesCleaned = 0;
  let reportBatchesCleaned = 0;

  if (demoMode) {
    const state = readDemoState();
    const wsIds =
      targetIds.length > 0
        ? targetIds
        : (state.workspaces || []).map((w) => w.id);

    wsIds.forEach((wsId) => {
      const years = state.schoolYearsByWorkspace?.[wsId] || [];
      years.forEach((yr) => {
        const stuList = state.studentsByYear?.[yr.id] || [];
        state.studentsByYear[yr.id] = stuList.map((s) => {
          if (s && "studentId" in s) {
            studentsCleaned += 1;
            const copy = { ...s };
            delete copy.studentId;
            return copy;
          }
          return s;
        });

        const actList = state.activitiesByYear?.[yr.id] || [];
        state.activitiesByYear[yr.id] = actList.map((act) => {
          if (!act?.results || typeof act.results !== "object") return act;
          let actChanged = false;
          const cleanedResults = {};
          Object.entries(act.results).forEach(([k, res]) => {
            if (res && typeof res === "object" && "studentId" in res) {
              const copy = { ...res };
              delete copy.studentId;
              cleanedResults[k] = copy;
              actChanged = true;
            } else {
              cleanedResults[k] = res;
            }
          });
          if (!actChanged) return act;
          activitiesCleaned += 1;
          return { ...act, results: cleanedResults };
        });
      });

      const batches = state.reportBatchesByWorkspace?.[wsId] || [];
      state.reportBatchesByWorkspace[wsId] = batches.map((b) => {
        const { changed, next } = stripStudentIdFromBatchDoc(b);
        if (changed) reportBatchesCleaned += 1;
        return changed ? next : b;
      });
    });

    writeDemoState(state);
    return { studentsCleaned, activitiesCleaned, reportBatchesCleaned };
  }

  for (const wsId of targetIds) {
    const yearsSnap = await getDocs(
      collection(db, "workspaces", wsId, "schoolYears")
    );
    for (const yrDoc of yearsSnap.docs) {
      const yearId = yrDoc.id;

      // 1. Scrub legacy `studentId` from students collection
      const studentsSnap = await getDocs(
        collection(db, "workspaces", wsId, "schoolYears", yearId, "students")
      );
      const studentDocsToClean = studentsSnap.docs.filter((d) =>
        Object.prototype.hasOwnProperty.call(d.data() || {}, "studentId")
      );
      for (let i = 0; i < studentDocsToClean.length; i += 400) {
        const chunk = studentDocsToClean.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((d) => {
          batch.update(d.ref, { studentId: deleteField() });
        });
        await batch.commit();
        studentsCleaned += chunk.length;
      }

      // 2. Scrub legacy `studentId` from activities results maps
      const actsSnap = await getDocs(
        collection(db, "workspaces", wsId, "schoolYears", yearId, "activities")
      );
      const actUpdates = [];
      actsSnap.docs.forEach((d) => {
        const data = d.data() || {};
        if (!data.results || typeof data.results !== "object") return;
        let actChanged = false;
        const cleanedResults = {};
        Object.entries(data.results).forEach(([k, res]) => {
          if (res && typeof res === "object" && "studentId" in res) {
            const copy = { ...res };
            delete copy.studentId;
            cleanedResults[k] = copy;
            actChanged = true;
          } else {
            cleanedResults[k] = res;
          }
        });
        if (actChanged) {
          actUpdates.push({ ref: d.ref, results: cleanedResults });
        }
      });
      for (let i = 0; i < actUpdates.length; i += 100) {
        const chunk = actUpdates.slice(i, i + 100);
        const batch = writeBatch(db);
        chunk.forEach(({ ref, results }) => {
          batch.update(ref, { results });
        });
        await batch.commit();
        activitiesCleaned += chunk.length;
      }
    }

    // 3. Scrub legacy `studentId` from saved reportBatches
    const batchesSnap = await getDocs(
      collection(db, "workspaces", wsId, "reportBatches")
    );
    for (const bDoc of batchesSnap.docs) {
      const data = bDoc.data() || {};
      const { changed, next } = stripStudentIdFromBatchDoc(data);
      if (changed) {
        const patch = {};
        if (Array.isArray(next.snapshots)) patch.snapshots = next.snapshots;
        if (Array.isArray(next.reports)) patch.reports = next.reports;
        if (Object.keys(patch).length > 0) {
          await updateDoc(bDoc.ref, patch);
          reportBatchesCleaned += 1;
        }
      }
    }
  }

  return { studentsCleaned, activitiesCleaned, reportBatchesCleaned };
}

// ---------- Bulk Historical Score CSV Import ----------

export async function bulkImportHistoricalScores(
  workspaceId,
  yearId,
  parsedRows = [],
  {
    titlePrefix = "Historical Import",
    teacherUid = "",
    teacherName = "",
  } = {},
  demoMode = false
) {
  if (!workspaceId || !yearId || !Array.isArray(parsedRows) || parsedRows.length === 0) {
    return { studentsAdded: 0, activitiesCreated: 0, scoresImported: 0 };
  }

  const cleanPrefix = String(titlePrefix || "Historical Import").trim() || "Historical Import";
  const ownerUid = String(teacherUid || "").trim();
  const ownerName = String(teacherName || "").trim();

  // 1. Load existing students in the target school year so we match by name cleanly
  let existingStudents = [];
  if (demoMode) {
    existingStudents = [...(readDemoState().studentsByYear?.[yearId] || [])];
  } else {
    const stuSnap = await getDocs(
      collection(db, "workspaces", workspaceId, "schoolYears", yearId, "students")
    );
    existingStudents = stuSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const byPeriodAndName = new Map();
  const byNameOnly = new Map();
  existingStudents.forEach((s) => {
    const nameKey = buildStudentNameDedupeKey(s.firstName, s.lastName);
    if (!nameKey) return;
    byPeriodAndName.set(`${Number(s.period) || 1}|${nameKey}`, s);
    if (!byNameOnly.has(nameKey)) byNameOnly.set(nameKey, s);
  });

  // 2. Resolve or queue creation of missing students (zero studentId!)
  const newStudentsToCreate = []; // { tempRefId, payload }
  const resolvedRows = [];

  parsedRows.forEach((row) => {
    const period = Number(row.period) || 1;
    const nameKey = buildStudentNameDedupeKey(row.firstName, row.lastName);
    if (!nameKey) return;

    let studentObj =
      byPeriodAndName.get(`${period}|${nameKey}`) || byNameOnly.get(nameKey);

    if (!studentObj) {
      const id = demoMode
        ? generateId("stu")
        : doc(
            collection(
              db,
              "workspaces",
              workspaceId,
              "schoolYears",
              yearId,
              "students"
            )
          ).id;
      studentObj = {
        id,
        period,
        firstName: row.firstName || "",
        lastName: row.lastName || "",
        gender: row.gender || "",
        gradeLevel: row.gradeLevel || "",
        group: row.group || "",
        teacherUid: ownerUid,
        teacherName: ownerName,
        sharedWithUids: [],
        active: true,
      };
      byPeriodAndName.set(`${period}|${nameKey}`, studentObj);
      if (!byNameOnly.has(nameKey)) byNameOnly.set(nameKey, studentObj);
      newStudentsToCreate.push(studentObj);
    }

    resolvedRows.push({
      student: studentObj,
      period,
      date: row.date || "",
      scores: row.scores || [],
    });
  });

  // 3. Group scores into completed activity documents by (period, exerciseId, date)
  const activityBuckets = new Map();
  let scoresImported = 0;

  resolvedRows.forEach(({ student, period, date, scores }) => {
    scores.forEach((sc) => {
      const bucketKey = `${period}|${sc.exerciseId}|${date}`;
      if (!activityBuckets.has(bucketKey)) {
        activityBuckets.set(bucketKey, {
          title: `${cleanPrefix} — ${sc.exerciseName} (P${period})`,
          date: date || new Date().toISOString().slice(0, 10),
          period,
          exerciseId: sc.exerciseId,
          exerciseName: sc.exerciseName,
          unit: sc.unit || "",
          activityType: sc.activityType === "time" ? "time" : "count",
          selectionMode: "custom",
          selectedGroups: [],
          studentIds: [],
          teacherUid: ownerUid,
          teacherName: ownerName,
          status: "completed",
          results: {},
        });
      }
      const bucket = activityBuckets.get(bucketKey);
      if (!bucket.studentIds.includes(student.id)) {
        bucket.studentIds.push(student.id);
      }
      bucket.results[student.id] = {
        studentDocId: student.id,
        firstName: student.firstName || "",
        lastName: student.lastName || "",
        gender: student.gender || "",
        gradeLevel: student.gradeLevel || "",
        group: student.group || "",
        count: sc.count ?? null,
        timeMs: sc.timeMs ?? null,
        status: sc.status || "recorded",
        note: "",
        recordedAt: Date.now(),
      };
      scoresImported += 1;
    });
  });

  const activitiesToCreate = Array.from(activityBuckets.values());

  // 4. Persist students + activities
  if (demoMode) {
    const state = readDemoState();
    const curStudents = state.studentsByYear?.[yearId] || [];
    state.studentsByYear[yearId] = [
      ...curStudents,
      ...newStudentsToCreate.map((s) => ({ ...s, createdAt: Date.now() })),
    ];
    const curActs = state.activitiesByYear?.[yearId] || [];
    const createdActs = activitiesToCreate.map((a) => ({
      id: generateId("act"),
      ...a,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }));
    state.activitiesByYear[yearId] = [...createdActs, ...curActs];
    writeDemoState(state);
    return {
      studentsAdded: newStudentsToCreate.length,
      activitiesCreated: createdActs.length,
      scoresImported,
    };
  }

  const studentsCol = collection(
    db,
    "workspaces",
    workspaceId,
    "schoolYears",
    yearId,
    "students"
  );
  for (let i = 0; i < newStudentsToCreate.length; i += 25) {
    const chunk = newStudentsToCreate.slice(i, i + 25);
    const batch = writeBatch(db);
    chunk.forEach((stu) => {
      const { id, ...fields } = stu;
      batch.set(doc(studentsCol, id), {
        ...fields,
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }

  const actsCol = collection(
    db,
    "workspaces",
    workspaceId,
    "schoolYears",
    yearId,
    "activities"
  );
  for (let i = 0; i < activitiesToCreate.length; i += 10) {
    const chunk = activitiesToCreate.slice(i, i + 10);
    const batch = writeBatch(db);
    chunk.forEach((act) => {
      batch.set(doc(actsCol), {
        ...act,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  }

  return {
    studentsAdded: newStudentsToCreate.length,
    activitiesCreated: activitiesToCreate.length,
    scoresImported,
  };
}

// ---------- Super Admin Sample Test School (Sandbox Seed & Clean Wipe) ----------

export async function adminCreateSampleTestSchool(
  { adminUid = "demo-admin" } = {},
  demoMode = false
) {
  const dataset = buildSampleTestSchoolDataset({ adminUid });
  const {
    workspacePayload,
    activeYear,
    prevYear,
    activeStudents,
    prevStudents,
    activeActivities,
    prevActivities,
  } = dataset;

  if (demoMode) {
    const state = readDemoState();
    const wsId = generateId("ws_sample");
    const activeYrId = generateId("yr");
    const prevYrId = generateId("yr");

    const createdWs = { id: wsId, ...workspacePayload, createdAt: Date.now() };
    const createdActiveYr = { id: activeYrId, ...activeYear, createdAt: Date.now() };
    const createdPrevYr = {
      id: prevYrId,
      ...prevYear,
      createdAt: Date.now() - 86400000 * 365,
    };

    state.workspaces = [...(state.workspaces || []), createdWs];
    state.schoolYearsByWorkspace[wsId] = [createdActiveYr, createdPrevYr];
    state.studentsByYear[activeYrId] = activeStudents.map((s) => ({
      ...s,
      createdAt: Date.now(),
    }));
    state.studentsByYear[prevYrId] = prevStudents.map((s) => ({
      ...s,
      createdAt: Date.now() - 86400000 * 365,
    }));
    state.activitiesByYear[activeYrId] = activeActivities.map((a, idx) => ({
      id: generateId(`act_cur_${idx}`),
      ...a,
      createdAt: Date.now() - idx * 60000,
      updatedAt: Date.now() - idx * 60000,
    }));
    state.activitiesByYear[prevYrId] = prevActivities.map((a, idx) => ({
      id: generateId(`act_prev_${idx}`),
      ...a,
      createdAt: Date.now() - 86400000 * 300 - idx * 60000,
      updatedAt: Date.now() - 86400000 * 300 - idx * 60000,
    }));
    state.reportBatchesByWorkspace[wsId] = [];

    const publicSnapshot = computeAnonymousPublicRecords({
      workspace: createdWs,
      activeYear: createdActiveYr,
      students: state.studentsByYear[activeYrId],
      activities: state.activitiesByYear[activeYrId],
    });
    if (publicSnapshot && createdWs.publicRecordsCode) {
      state.publicRecordsByCode = {
        ...state.publicRecordsByCode,
        [createdWs.publicRecordsCode]: {
          ...publicSnapshot,
          accessCode: createdWs.publicRecordsCode,
          updatedAt: Date.now(),
        },
      };
    }

    writeDemoState(state);
    return {
      workspace: createdWs,
      studentsCount: activeStudents.length + prevStudents.length,
      activitiesCount: activeActivities.length + prevActivities.length,
      yearsCount: 2,
    };
  }

  // 1. Create Sandbox Workspace doc
  const wsRef = await addDoc(collection(db, "workspaces"), {
    ...workspacePayload,
    createdAt: serverTimestamp(),
  });
  const createdWs = { id: wsRef.id, ...workspacePayload };

  await syncWorkspaceJoinCodeIndex(wsRef.id, workspacePayload.joinCode, false);

  // 2. Create Active & Archived School Years
  const activeYrRef = await addDoc(
    collection(db, "workspaces", wsRef.id, "schoolYears"),
    {
      ...activeYear,
      createdAt: serverTimestamp(),
    }
  );
  const prevYrRef = await addDoc(
    collection(db, "workspaces", wsRef.id, "schoolYears"),
    {
      ...prevYear,
      createdAt: serverTimestamp(),
    }
  );

  // 3. Batch-write Students (preserving exact IDs used in activity.results; ZERO studentId field!)
  const writeStudentList = async (yearId, list) => {
    const colRef = collection(
      db,
      "workspaces",
      wsRef.id,
      "schoolYears",
      yearId,
      "students"
    );
    for (let i = 0; i < list.length; i += 25) {
      const chunk = list.slice(i, i + 25);
      const batch = writeBatch(db);
      chunk.forEach((stu) => {
        const { id, ...fields } = stu;
        batch.set(doc(colRef, id), {
          ...fields,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  };

  await writeStudentList(activeYrRef.id, activeStudents);
  await writeStudentList(prevYrRef.id, prevStudents);

  // 4. Batch-write Activities
  const writeActivityList = async (yearId, list) => {
    const colRef = collection(
      db,
      "workspaces",
      wsRef.id,
      "schoolYears",
      yearId,
      "activities"
    );
    for (let i = 0; i < list.length; i += 8) {
      const chunk = list.slice(i, i + 8);
      const batch = writeBatch(db);
      chunk.forEach((act) => {
        batch.set(doc(colRef), {
          ...act,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  };

  await writeActivityList(activeYrRef.id, activeActivities);
  await writeActivityList(prevYrRef.id, prevActivities);

  // 5. Publish Anonymous Public Records snapshot immediately so /records shows the Sample School
  const publicSnapshot = computeAnonymousPublicRecords({
    workspace: createdWs,
    activeYear: { id: activeYrRef.id, ...activeYear },
    students: activeStudents,
    activities: activeActivities,
  });
  if (publicSnapshot && workspacePayload.publicRecordsCode) {
    await syncPublicRecords(
      workspacePayload.publicRecordsCode,
      publicSnapshot,
      false
    );
  }

  return {
    workspace: createdWs,
    studentsCount: activeStudents.length + prevStudents.length,
    activitiesCount: activeActivities.length + prevActivities.length,
    yearsCount: 2,
  };
}

export async function adminDeleteSampleTestSchool(workspace, demoMode = false) {
  if (!workspace?.id) return;
  const wsId = workspace.id;
  const pubCode = normalizeRecordsAccessCode(workspace.publicRecordsCode);
  const joinCode = String(workspace.joinCode || "").trim().toUpperCase();

  if (demoMode) {
    const state = readDemoState();
    const years = state.schoolYearsByWorkspace?.[wsId] || [];
    years.forEach((yr) => {
      delete state.studentsByYear[yr.id];
      delete state.activitiesByYear[yr.id];
    });
    delete state.schoolYearsByWorkspace[wsId];
    delete state.reportBatchesByWorkspace[wsId];
    if (pubCode && state.publicRecordsByCode?.[pubCode]?.workspaceId === wsId) {
      const nextPub = { ...state.publicRecordsByCode };
      delete nextPub[pubCode];
      state.publicRecordsByCode = nextPub;
    }
    state.workspaces = (state.workspaces || []).filter((w) => w.id !== wsId);
    writeDemoState(state);
    return;
  }

  // Deep-delete subcollections: students, activities, schoolYears, reportBatches
  const yearsSnap = await getDocs(
    collection(db, "workspaces", wsId, "schoolYears")
  );
  for (const yrDoc of yearsSnap.docs) {
    const yearId = yrDoc.id;

    const stuSnap = await getDocs(
      collection(db, "workspaces", wsId, "schoolYears", yearId, "students")
    );
    for (let i = 0; i < stuSnap.docs.length; i += 200) {
      const batch = writeBatch(db);
      stuSnap.docs.slice(i, i + 200).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    const actSnap = await getDocs(
      collection(db, "workspaces", wsId, "schoolYears", yearId, "activities")
    );
    for (let i = 0; i < actSnap.docs.length; i += 100) {
      const batch = writeBatch(db);
      actSnap.docs.slice(i, i + 100).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }

    await deleteDoc(yrDoc.ref);
  }

  const batchesSnap = await getDocs(
    collection(db, "workspaces", wsId, "reportBatches")
  );
  for (let i = 0; i < batchesSnap.docs.length; i += 100) {
    const batch = writeBatch(db);
    batchesSnap.docs.slice(i, i + 100).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }

  if (pubCode) {
    try {
      await deletePublicRecordsByCode(pubCode, wsId, false);
    } catch {
      // ignore if already removed
    }
  }

  if (joinCode) {
    try {
      const jcRef = doc(db, "workspaceJoinCodes", joinCode);
      const jcSnap = await getDoc(jcRef);
      if (jcSnap.exists() && jcSnap.data()?.workspaceId === wsId) {
        await deleteDoc(jcRef);
      }
    } catch {
      // ignore if already removed
    }
  }

  await deleteDoc(doc(db, "workspaces", wsId));
}
