import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  writeBatch,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import {
  DEFAULT_EXERCISES,
  createDefaultPeriods,
  generateId,
  generateJoinCode,
  getSuggestedSchoolYearLabel,
} from "./defaults";

const DEMO_STORAGE_KEY = "menifee_fit_demo_data_v1";
const demoListeners = new Set();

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
  const yearId = generateId("yr");
  const yearLabel = getSuggestedSchoolYearLabel();
  const sampleStudents = [
    {
      id: generateId("stu"),
      period: 1,
      firstName: "Maya",
      lastName: "Lin",
      studentId: "104821",
      gender: "Female",
      gradeLevel: "7",
      group: "Group A",
      active: true,
      createdAt: Date.now(),
    },
    {
      id: generateId("stu"),
      period: 1,
      firstName: "Liam",
      lastName: "Vance",
      studentId: "104822",
      gender: "Male",
      gradeLevel: "7",
      group: "Group A",
      active: true,
      createdAt: Date.now(),
    },
    {
      id: generateId("stu"),
      period: 1,
      firstName: "Sofia",
      lastName: "Ramirez",
      studentId: "104823",
      gender: "Female",
      gradeLevel: "7",
      group: "Group B",
      active: true,
      createdAt: Date.now(),
    },
    {
      id: generateId("stu"),
      period: 1,
      firstName: "Noah",
      lastName: "Patel",
      studentId: "104824",
      gender: "Male",
      gradeLevel: "7",
      group: "Group B",
      active: true,
      createdAt: Date.now(),
    },
    {
      id: generateId("stu"),
      period: 2,
      firstName: "Ava",
      lastName: "Brooks",
      studentId: "105101",
      gender: "Female",
      gradeLevel: "8",
      group: "Group A",
      active: true,
      createdAt: Date.now(),
    },
    {
      id: generateId("stu"),
      period: 2,
      firstName: "Ethan",
      lastName: "Morales",
      studentId: "105102",
      gender: "Male",
      gradeLevel: "8",
      group: "Group A",
      active: true,
      createdAt: Date.now(),
    },
  ];

  return {
    workspace: {
      id: "demo-workspace",
      name: "Menifee PE Demo",
      schoolName: "Menifee Union School District",
      ownerUid: "demo-teacher",
      teacherUids: ["demo-teacher"],
      teacherEmails: { "demo-teacher": "demo@menifeeusd.org" },
      joinCode: "DEMO26",
      themeColor: "#0f4c81",
      exercises: DEFAULT_EXERCISES,
      createdAt: Date.now(),
    },
    schoolYears: [
      {
        id: yearId,
        label: yearLabel,
        name: `${yearLabel} PE Classes`,
        archived: false,
        periods: createDefaultPeriods(),
        createdAt: Date.now(),
      },
    ],
    studentsByYear: {
      [yearId]: sampleStudents,
    },
    activitiesByYear: {
      [yearId]: [],
    },
  };
}

export function readDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.workspace && Array.isArray(parsed.schoolYears)) {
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

// ---------- Workspace Operations ----------

export async function ensureTeacherWorkspace(user, demoMode = false) {
  if (demoMode) {
    return readDemoState().workspace;
  }
  const q = query(
    collection(db, "workspaces"),
    where("teacherUids", "array-contains", user.uid)
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    const d = snap.docs[0];
    const data = d.data() || {};
    const updates = {};
    if (!Array.isArray(data.exercises) || data.exercises.length === 0) {
      updates.exercises = DEFAULT_EXERCISES;
    }
    if (!data.joinCode) {
      updates.joinCode = generateJoinCode();
    }
    if (user.email && data?.teacherEmails?.[user.uid] !== user.email) {
      updates[`teacherEmails.${user.uid}`] = user.email;
    }
    if (Object.keys(updates).length > 0) {
      await updateDoc(doc(db, "workspaces", d.id), updates);
    }
    return { id: d.id, ...data, ...updates };
  }

  // Create default workspace + first school year automatically
  const displayName = user.displayName || user.email?.split("@")[0] || "PE Teacher";
  const newWorkspace = {
    name: `${displayName}'s PE Classes`,
    schoolName: "Menifee Union School District",
    ownerUid: user.uid,
    teacherUids: [user.uid],
    teacherEmails: user.email ? { [user.uid]: user.email } : {},
    joinCode: generateJoinCode(),
    themeColor: "#0f4c81",
    exercises: DEFAULT_EXERCISES,
    createdAt: serverTimestamp(),
  };
  const wsRef = await addDoc(collection(db, "workspaces"), newWorkspace);

  // Create initial school year
  const yearLabel = getSuggestedSchoolYearLabel();
  await addDoc(collection(db, "workspaces", wsRef.id, "schoolYears"), {
    label: yearLabel,
    name: `${yearLabel} PE Classes`,
    archived: false,
    periods: createDefaultPeriods(),
    createdAt: serverTimestamp(),
  });

  return { id: wsRef.id, ...newWorkspace };
}

export async function joinWorkspaceByCode(user, rawCode, demoMode = false) {
  if (demoMode) {
    throw new Error("Co-teacher join is available when signed into Firebase.");
  }
  const cleanCode = String(rawCode || "").trim().toUpperCase();
  if (!cleanCode) throw new Error("Enter a 6-character workspace join code.");

  const snap = await getDocs(
    query(collection(db, "workspaces"), where("joinCode", "==", cleanCode))
  );
  if (snap.empty) {
    throw new Error(`No PE workspace found with code "${cleanCode}".`);
  }
  const wsDoc = snap.docs[0];
  await updateDoc(doc(db, "workspaces", wsDoc.id), {
    teacherUids: arrayUnion(user.uid),
    ...(user.email ? { [`teacherEmails.${user.uid}`]: user.email } : {}),
  });
  return { id: wsDoc.id, ...wsDoc.data() };
}

export function subscribeWorkspace(workspaceId, callback, demoMode = false) {
  if (demoMode) {
    const emit = () => callback(readDemoState().workspace);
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
    state.workspace = { ...state.workspace, ...patch };
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "workspaces", workspaceId), patch);
}

// ---------- School Years Operations ----------

export function subscribeSchoolYears(workspaceId, callback, demoMode = false) {
  if (demoMode) {
    const emit = () => {
      const years = [...(readDemoState().schoolYears || [])].sort((a, b) =>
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
    periods: Array.isArray(periods) && periods.length === 6 ? periods : createDefaultPeriods(),
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("yr");
    const created = { id, ...payload, createdAt: Date.now() };
    state.schoolYears = [created, ...(state.schoolYears || [])];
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
    state.schoolYears = (state.schoolYears || []).map((y) =>
      y.id === yearId ? { ...y, ...patch } : y
    );
    writeDemoState(state);
    return;
  }
  await updateDoc(doc(db, "workspaces", workspaceId, "schoolYears", yearId), patch);
}

// ---------- Students (Rosters) Operations ----------

export function subscribeStudents(
  workspaceId,
  yearId,
  callback,
  demoMode = false
) {
  if (!yearId) {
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
    collection(db, "workspaces", workspaceId, "schoolYears", yearId, "students"),
    orderBy("lastName", "asc")
  );
  return onSnapshot(q, (snap) => {
    const list = (snap?.docs || []).map((d) => ({ id: d.id, ...d.data() }));
    callback(list);
  });
}

export async function addStudent(workspaceId, yearId, studentData, demoMode = false) {
  const payload = {
    period: Number(studentData.period) || 1,
    firstName: String(studentData.firstName || "").trim(),
    lastName: String(studentData.lastName || "").trim(),
    studentId: String(studentData.studentId || "").trim(),
    gender: String(studentData.gender || "").trim(),
    gradeLevel: String(studentData.gradeLevel || "").trim(),
    group: String(studentData.group || "").trim(),
    active: studentData.active !== false,
  };

  if (demoMode) {
    const state = readDemoState();
    const id = generateId("stu");
    const list = state.studentsByYear[yearId] || [];
    state.studentsByYear[yearId] = [...list, { id, ...payload, createdAt: Date.now() }];
    writeDemoState(state);
    return id;
  }

  const ref = await addDoc(
    collection(db, "workspaces", workspaceId, "schoolYears", yearId, "students"),
    {
      ...payload,
      createdAt: serverTimestamp(),
    }
  );
  return ref.id;
}

export async function bulkImportStudents(
  workspaceId,
  yearId,
  periodNumber,
  parsedRows,
  existingPeriodStudents = [],
  demoMode = false
) {
  const existingByStudentId = new Map();
  existingPeriodStudents.forEach((s) => {
    const sid = String(s.studentId || "").trim().toLowerCase();
    if (sid) existingByStudentId.set(sid, s);
  });

  let addedCount = 0;
  let updatedCount = 0;

  if (demoMode) {
    const state = readDemoState();
    const list = [...(state.studentsByYear[yearId] || [])];

    parsedRows.forEach((row) => {
      const sidKey = String(row.studentId || "").trim().toLowerCase();
      const match = sidKey ? existingByStudentId.get(sidKey) : null;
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
          studentId: row.studentId || "",
          gender: row.gender || "",
          gradeLevel: row.gradeLevel || "",
          group: row.group || "",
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

  // Firestore batch limit is 500 writes per batch; chunk safely at 400
  const colRef = collection(
    db,
    "workspaces",
    workspaceId,
    "schoolYears",
    yearId,
    "students"
  );

  for (let i = 0; i < parsedRows.length; i += 400) {
    const chunk = parsedRows.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((row) => {
      const sidKey = String(row.studentId || "").trim().toLowerCase();
      const match = sidKey ? existingByStudentId.get(sidKey) : null;
      if (match) {
        batch.update(doc(colRef, match.id), {
          firstName: row.firstName || match.firstName,
          lastName: row.lastName || match.lastName,
          gender: row.gender || match.gender,
          gradeLevel: row.gradeLevel || match.gradeLevel,
          group: row.group || match.group || "",
          active: true,
        });
        updatedCount += 1;
      } else {
        const newRef = doc(colRef);
        batch.set(newRef, {
          period: Number(periodNumber),
          firstName: row.firstName || "",
          lastName: row.lastName || "",
          studentId: row.studentId || "",
          gender: row.gender || "",
          gradeLevel: row.gradeLevel || "",
          group: row.group || "",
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

export async function updateStudent(
  workspaceId,
  yearId,
  studentDocId,
  patch,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map((s) =>
      s.id === studentDocId ? { ...s, ...patch } : s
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
    patch
  );
}

export async function bulkUpdateStudentGroups(
  workspaceId,
  yearId,
  updates,
  demoMode = false
) {
  // updates: [{ id, group }]
  if (demoMode) {
    const map = new Map(updates.map((u) => [u.id, u.group]));
    const state = readDemoState();
    state.studentsByYear[yearId] = (state.studentsByYear[yearId] || []).map((s) =>
      map.has(s.id) ? { ...s, group: map.get(s.id) } : s
    );
    writeDemoState(state);
    return;
  }

  for (let i = 0; i < updates.length; i += 400) {
    const chunk = updates.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach(({ id, group }) => {
      batch.update(
        doc(db, "workspaces", workspaceId, "schoolYears", yearId, "students", id),
        { group }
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

// ---------- Activities Operations ----------

export function subscribeActivities(
  workspaceId,
  yearId,
  callback,
  demoMode = false
) {
  if (!yearId) {
    callback([]);
    return () => {};
  }

  if (demoMode) {
    const emit = () => {
      const list = [...(readDemoState().activitiesByYear?.[yearId] || [])].sort(
        (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
      );
      callback(list);
    };
    emit();
    demoListeners.add(emit);
    return () => demoListeners.delete(emit);
  }

  const q = query(
    collection(db, "workspaces", workspaceId, "schoolYears", yearId, "activities"),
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
    date: activityPayload.date,
    period: Number(activityPayload.period) || 1,
    exerciseId: activityPayload.exerciseId,
    exerciseName: activityPayload.exerciseName,
    unit: activityPayload.unit || "",
    activityType: activityPayload.activityType === "time" ? "time" : "count",
    selectionMode: activityPayload.selectionMode || "all",
    selectedGroups: Array.isArray(activityPayload.selectedGroups)
      ? activityPayload.selectedGroups
      : [],
    studentIds: Array.isArray(activityPayload.studentIds)
      ? activityPayload.studentIds
      : [],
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
    collection(db, "workspaces", workspaceId, "schoolYears", yearId, "activities"),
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
    state.activitiesByYear[yearId] = (state.activitiesByYear[yearId] || []).map(
      (a) =>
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

export async function deleteActivity(
  workspaceId,
  yearId,
  activityId,
  demoMode = false
) {
  if (demoMode) {
    const state = readDemoState();
    state.activitiesByYear[yearId] = (state.activitiesByYear[yearId] || []).filter(
      (a) => a.id !== activityId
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
      "activities",
      activityId
    )
  );
}

// ---------- Cross-Year Historical Fetch (for Student Longitudinal Lookup) ----------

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

export { setDoc };
