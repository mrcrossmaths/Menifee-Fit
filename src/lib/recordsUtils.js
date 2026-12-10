import { PERIOD_NUMBERS } from "./defaults";
import { formatDuration, normalizeGender } from "./formatters";
import { getSchoolTeachers, getStudentOwnerUid, getTeacherLabel } from "./schoolHelpers";

/**
 * Normalizes a student-facing School Records Access Code (4-20 uppercase letters/numbers).
 * Intentionally separate from the teacher joinCode so students can never join a workspace.
 */
export function normalizeRecordsAccessCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 20);
}

/**
 * Generates a readable 6-character Student Access Code (avoids confusing 0/O and 1/I/L).
 */
export function generateRecordsAccessCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getHiddenPublicTeacherUids(workspace) {
  if (!Array.isArray(workspace?.publicRecordsHiddenTeacherUids)) return [];
  return Array.from(
    new Set(
      workspace.publicRecordsHiddenTeacherUids
        .map((uid) => String(uid || "").trim())
        .filter(Boolean)
    )
  );
}

export function getWorkspaceHistoricalRecords(workspace) {
  if (!Array.isArray(workspace?.historicalRecords)) return [];
  return workspace.historicalRecords.filter(
    (rec) =>
      rec &&
      typeof rec === "object" &&
      String(rec.exerciseId || "").trim() &&
      Number.isFinite(Number(rec.value))
  );
}

/**
 * An exercise (default or custom) counts toward School Records unless it was
 * explicitly switched off (`includeInRecords === false`).
 */
export function isExerciseIncludedInRecords(exercise) {
  return exercise?.includeInRecords !== false;
}

/**
 * An activity's own `includeInRecords` setting wins; activities saved before the
 * setting existed fall back to their exercise's setting (default: included).
 */
export function isActivityIncludedInRecords(activity, exerciseById) {
  if (typeof activity?.includeInRecords === "boolean") {
    return activity.includeInRecords;
  }
  const ex = exerciseById?.get?.(activity?.exerciseId);
  return isExerciseIncludedInRecords(ex);
}

/**
 * Shared prep for both records computations: which exercises are excluded at the
 * exercise level, and which activities still count toward records.
 */
function getRecordsInputs(workspace, activities) {
  const workspaceExercises = Array.isArray(workspace?.exercises)
    ? workspace.exercises.filter((ex) => ex?.id)
    : [];
  const exerciseById = new Map(workspaceExercises.map((ex) => [ex.id, ex]));
  const excludedExerciseIds = new Set(
    workspaceExercises
      .filter((ex) => !isExerciseIncludedInRecords(ex))
      .map((ex) => ex.id)
  );
  const recordActivities = (activities || []).filter(
    (act) => act && isActivityIncludedInRecords(act, exerciseById)
  );
  return { workspaceExercises, excludedExerciseIds, recordActivities };
}

export function isSchoolPublicRecordsEnabled(workspace) {
  return Boolean(
    workspace?.publicRecordsEnabled &&
      normalizeRecordsAccessCode(workspace?.publicRecordsCode)
  );
}

/**
 * Picks the better record between an existing record and a candidate score.
 * Timed activities: lower timeMs is better.
 * Count activities: higher numeric count is better.
 * Strictly stores NO student names, IDs, or PII.
 */
function pickBetterRecord(existing, candidate, isTimed) {
  if (!candidate || candidate.value === null || candidate.value === undefined) {
    return existing || null;
  }
  if (!existing || existing.value === null || existing.value === undefined) {
    return candidate;
  }
  if (isTimed) {
    return candidate.value < existing.value ? candidate : existing;
  }
  return candidate.value > existing.value ? candidate : existing;
}

function createRecordBucket() {
  return {
    overall: null,
    byGender: {},
  };
}

function applyCandidateToBucket(bucket, candidate, gender, isTimed) {
  bucket.overall = pickBetterRecord(bucket.overall, candidate, isTimed);
  if (gender) {
    bucket.byGender[gender] = pickBetterRecord(
      bucket.byGender[gender],
      candidate,
      isTimed
    );
  }
}

/**
 * Computes a 100% anonymous public records snapshot for a school workspace.
 * Requires `workspace.publicRecordsEnabled === true` and a valid `workspace.publicRecordsCode`.
 * Includes all active teachers in the school EXCEPT any teacher who explicitly hid
 * their own classes via `workspace.publicRecordsHiddenTeacherUids`.
 *
 * Contains ONLY school branding, access code, teacher display names (no emails),
 * period labels (1-6), exercise metadata, and top numeric records by:
 *   - Overall school record (overall + by gender)
 *   - Period (1-6, overall + by gender)
 *   - Teacher (overall + by gender + by period 1-6 overall & by gender)
 */
export function computeAnonymousPublicRecords({
  workspace,
  activeYear,
  students = [],
  activities = [],
}) {
  if (!workspace?.id || !isSchoolPublicRecordsEnabled(workspace)) return null;

  const accessCode = normalizeRecordsAccessCode(workspace.publicRecordsCode);
  if (!accessCode) return null;

  const hiddenSet = new Set(getHiddenPublicTeacherUids(workspace));
  const studentById = new Map((students || []).map((s) => [s.id, s]));

  // Build period list (1-6) with custom labels from activeYear if configured
  const rawPeriods = Array.isArray(activeYear?.periods) ? activeYear.periods : [];
  const periods = PERIOD_NUMBERS.map((num) => {
    const found = rawPeriods.find((p) => Number(p.number) === num);
    return {
      number: num,
      label: String(found?.label || `Period ${num}`).trim() || `Period ${num}`,
    };
  });

  // Collect participating teachers (display name only — never include email addresses)
  const teacherMap = new Map();
  getSchoolTeachers(workspace).forEach((t) => {
    if (!t.isSuspended && t.uid && !hiddenSet.has(t.uid)) {
      teacherMap.set(t.uid, {
        uid: t.uid,
        name: t.name || "PE Teacher",
      });
    }
  });

  // Collect exercises from workspace defaults + any exercise present in recorded activities
  const { workspaceExercises, excludedExerciseIds, recordActivities } =
    getRecordsInputs(workspace, activities);
  const exerciseMap = new Map();
  workspaceExercises.forEach((ex) => {
    if (excludedExerciseIds.has(ex.id)) return;
    exerciseMap.set(ex.id, {
      id: ex.id,
      name: String(ex.name || ex.id).trim(),
      activityType: ex.defaultType === "time" ? "time" : "count",
      unit: String(ex.unit || "").trim(),
    });
  });

  recordActivities.forEach((act) => {
    if (!act?.exerciseId) return;
    if (!exerciseMap.has(act.exerciseId)) {
      exerciseMap.set(act.exerciseId, {
        id: act.exerciseId,
        name: String(act.exerciseName || act.exerciseId).trim(),
        activityType: act.activityType === "time" ? "time" : "count",
        unit: String(act.unit || "").trim(),
      });
    }
  });

  const historicalRecords = getWorkspaceHistoricalRecords(workspace).filter(
    (rec) => !excludedExerciseIds.has(String(rec.exerciseId || "").trim())
  );
  historicalRecords.forEach((rec) => {
    const exId = String(rec.exerciseId || "").trim();
    if (!exId || exerciseMap.has(exId)) return;
    exerciseMap.set(exId, {
      id: exId,
      name: String(rec.exerciseName || exId).trim(),
      activityType: rec.activityType === "time" ? "time" : "count",
      unit: String(rec.unit || "").trim(),
    });
  });

  // Prepare accumulators per exercise
  const genderSet = new Set(["Female", "Male"]);
  const accumulators = new Map();
  exerciseMap.forEach((ex) => {
    accumulators.set(ex.id, {
      ...ex,
      schoolRecord: createRecordBucket(),
      legacyRecord: createRecordBucket(),
      allTimeRecord: createRecordBucket(),
      byPeriod: {},
      byTeacher: {},
    });
  });

  // Iterate all activities and recorded results to compute anonymous top records
  recordActivities.forEach((act) => {
    if (!act?.exerciseId) return;
    const acc = accumulators.get(act.exerciseId);
    if (!acc) return;

    const isTimed = act.activityType === "time";
    const unit = String(act.unit || acc.unit || "").trim();
    const actDate = String(act.date || "").trim();
    const actPeriod = Number(act.period) || 0;

    Object.entries(act.results || {}).forEach(([stuDocId, res]) => {
      if (!res || res.status !== "recorded") return;

      let value = null;
      if (isTimed) {
        const ms = Number(res.timeMs);
        if (Number.isFinite(ms) && ms > 0) value = ms;
      } else if (res.count !== null && res.count !== undefined && res.count !== "") {
        const cnt = Number(res.count);
        if (Number.isFinite(cnt) && cnt >= 0) value = cnt;
      }

      if (value === null) return;

      const stu = studentById.get(stuDocId);
      const teacherUid =
        (stu ? getStudentOwnerUid(stu, workspace) : "") ||
        String(act.teacherUid || "").trim() ||
        String(workspace.ownerUid || "").trim() ||
        "";

      // Skip scores if that teacher explicitly hid their classes
      if (teacherUid && hiddenSet.has(teacherUid)) return;

      const rawGen = normalizeGender(stu?.gender || res.gender || "");
      const gender = rawGen === "Female" || rawGen === "Male" ? rawGen : "";
      if (gender) genderSet.add(gender);

      const period = actPeriod || Number(stu?.period) || 0;

      if (teacherUid && !teacherMap.has(teacherUid)) {
        const fallbackName = stu?.teacherName || act.teacherName || "";
        teacherMap.set(teacherUid, {
          uid: teacherUid,
          name: getTeacherLabel(workspace, teacherUid, fallbackName),
        });
      }

      const display = isTimed
        ? formatDuration(value)
        : unit
        ? `${value} ${unit}`
        : String(value);

      // Strictly anonymous candidate object (NO names, NO student IDs)
      const candidate = {
        value,
        display,
        date: actDate,
      };

      // 1. Overall School Record
      applyCandidateToBucket(acc.schoolRecord, candidate, gender, isTimed);

      // 2. School-Wide Period Record
      if (period >= 1 && period <= 6) {
        const pKey = String(period);
        if (!acc.byPeriod[pKey]) {
          acc.byPeriod[pKey] = createRecordBucket();
        }
        applyCandidateToBucket(acc.byPeriod[pKey], candidate, gender, isTimed);
      }

      // 3. Teacher Record (overall + per period)
      if (teacherUid) {
        if (!acc.byTeacher[teacherUid]) {
          acc.byTeacher[teacherUid] = {
            ...createRecordBucket(),
            byPeriod: {},
          };
        }
        applyCandidateToBucket(acc.byTeacher[teacherUid], candidate, gender, isTimed);

        if (period >= 1 && period <= 6) {
          const pKey = String(period);
          if (!acc.byTeacher[teacherUid].byPeriod[pKey]) {
            acc.byTeacher[teacherUid].byPeriod[pKey] = createRecordBucket();
          }
          applyCandidateToBucket(
            acc.byTeacher[teacherUid].byPeriod[pKey],
            candidate,
            gender,
            isTimed
          );
        }
      }
    });
  });

  // Merge active-year school records & anonymous legacy school records into allTimeRecord
  const activeYearLabel = String(activeYear?.label || "").trim();

  historicalRecords.forEach((rec) => {
    const exId = String(rec.exerciseId || "").trim();
    const acc = accumulators.get(exId);
    if (!acc) return;
    const isTimed =
      rec.activityType === "time" || acc.activityType === "time";
    const value = Number(rec.value);
    if (!Number.isFinite(value) || (isTimed ? value <= 0 : value < 0)) return;
    const unit = String(rec.unit || acc.unit || "").trim();
    const display =
      String(rec.display || "").trim() ||
      (isTimed
        ? formatDuration(value)
        : unit
        ? `${value} ${unit}`
        : String(value));
    const rawGender = String(rec.gender || "").trim();
    const normalized =
      !rawGender || rawGender.toLowerCase() === "overall"
        ? ""
        : normalizeGender(rawGender);
    const normGender =
      normalized === "Female" || normalized === "Male" ? normalized : "";
    if (normGender) genderSet.add(normGender);

    const legacyCandidate = {
      value,
      display,
      yearLabel: String(rec.yearLabel || "").trim() || "Legacy",
      note: String(rec.note || "").trim().slice(0, 60),
      isLegacy: true,
    };
    applyCandidateToBucket(acc.legacyRecord, legacyCandidate, normGender, isTimed);
  });

  accumulators.forEach((acc) => {
    const isTimed = acc.activityType === "time";
    const resolveBestWithStatus = (curr, legacy) => {
      if (!curr && !legacy) return null;
      if (!legacy) {
        return {
          ...curr,
          yearLabel: activeYearLabel,
          isLegacy: false,
          brokeLegacyRecord: false,
        };
      }
      if (!curr) {
        return {
          ...legacy,
          isLegacy: true,
          brokeLegacyRecord: false,
        };
      }
      const currentBeatsLegacy = isTimed
        ? curr.value < legacy.value
        : curr.value > legacy.value;
      const currentTiesLegacy = curr.value === legacy.value;
      if (currentBeatsLegacy) {
        return {
          ...curr,
          yearLabel: activeYearLabel,
          isLegacy: false,
          brokeLegacyRecord: true,
          previousRecordDisplay: legacy.display,
          previousRecordYear: legacy.yearLabel,
        };
      }
      if (currentTiesLegacy) {
        return {
          ...legacy,
          tiedThisYear: true,
          brokeLegacyRecord: false,
        };
      }
      return {
        ...legacy,
        isLegacy: true,
        brokeLegacyRecord: false,
      };
    };

    acc.allTimeRecord.overall = resolveBestWithStatus(
      acc.schoolRecord.overall,
      acc.legacyRecord.overall
    );
    const allGenders = new Set([
      ...Object.keys(acc.schoolRecord.byGender || {}),
      ...Object.keys(acc.legacyRecord.byGender || {}),
    ]);
    allGenders.forEach((g) => {
      acc.allTimeRecord.byGender[g] = resolveBestWithStatus(
        acc.schoolRecord.byGender?.[g] || null,
        acc.legacyRecord.byGender?.[g] || null
      );
    });
  });

  const orderedGenders = ["Female", "Male"];

  const teachers = Array.from(teacherMap.values()).sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );

  return {
    workspaceId: workspace.id,
    accessCode,
    schoolName: String(workspace.name || "PE Department").trim(),
    subtitle: String(workspace.schoolName || "").trim(),
    themeColor: workspace.themeColor || "#0f4c81",
    logoDataUrl: workspace.logoDataUrl || "",
    schoolYearLabel: String(activeYear?.label || "").trim(),
    teachers,
    periods,
    genders: orderedGenders,
    exercises: Array.from(accumulators.values()),
  };
}

/**
 * Teacher-only School Records computation (runs strictly in-memory for signed-in teachers).
 * NEVER published to /publicRecords.
 * Includes the record-holding student's name(s), grade level, period, and teacher alongside
 * All-Time / Legacy School Records (including optional teacher-only legacy holder name).
 */
function pickBetterTeacherRecord(existing, candidate, isTimed) {
  if (!candidate || candidate.value === null || candidate.value === undefined) {
    return existing || null;
  }
  if (!existing || existing.value === null || existing.value === undefined) {
    return candidate;
  }
  const isBetter = isTimed
    ? candidate.value < existing.value
    : candidate.value > existing.value;
  if (isBetter) return candidate;
  if (candidate.value === existing.value) {
    const mergedHolders = Array.from(
      new Set([
        ...(Array.isArray(existing.holders) ? existing.holders : []),
        ...(Array.isArray(candidate.holders) ? candidate.holders : []),
      ])
    ).filter(Boolean);
    return {
      ...existing,
      holders: mergedHolders,
      studentName: mergedHolders.join(" & "),
    };
  }
  return existing;
}

function applyTeacherCandidateToBucket(bucket, candidate, gender, isTimed) {
  bucket.overall = pickBetterTeacherRecord(bucket.overall, candidate, isTimed);
  if (gender) {
    bucket.byGender[gender] = pickBetterTeacherRecord(
      bucket.byGender[gender],
      candidate,
      isTimed
    );
  }
}

export function computeTeacherSchoolRecords({
  workspace,
  activeYear,
  students = [],
  activities = [],
}) {
  if (!workspace?.id) return null;

  const studentById = new Map((students || []).map((s) => [s.id, s]));

  const rawPeriods = Array.isArray(activeYear?.periods) ? activeYear.periods : [];
  const periods = PERIOD_NUMBERS.map((num) => {
    const found = rawPeriods.find((p) => Number(p.number) === num);
    return {
      number: num,
      label: String(found?.label || `Period ${num}`).trim() || `Period ${num}`,
    };
  });

  const teacherMap = new Map();
  getSchoolTeachers(workspace).forEach((t) => {
    if (!t.isSuspended && t.uid) {
      teacherMap.set(t.uid, {
        uid: t.uid,
        name: t.name || "PE Teacher",
      });
    }
  });

  const { workspaceExercises, excludedExerciseIds, recordActivities } =
    getRecordsInputs(workspace, activities);
  const exerciseMap = new Map();
  workspaceExercises.forEach((ex) => {
    if (excludedExerciseIds.has(ex.id)) return;
    exerciseMap.set(ex.id, {
      id: ex.id,
      name: String(ex.name || ex.id).trim(),
      activityType: ex.defaultType === "time" ? "time" : "count",
      unit: String(ex.unit || "").trim(),
    });
  });

  recordActivities.forEach((act) => {
    if (!act?.exerciseId || exerciseMap.has(act.exerciseId)) return;
    exerciseMap.set(act.exerciseId, {
      id: act.exerciseId,
      name: String(act.exerciseName || act.exerciseId).trim(),
      activityType: act.activityType === "time" ? "time" : "count",
      unit: String(act.unit || "").trim(),
    });
  });

  const historicalRecords = getWorkspaceHistoricalRecords(workspace).filter(
    (rec) => !excludedExerciseIds.has(String(rec.exerciseId || "").trim())
  );
  historicalRecords.forEach((rec) => {
    const exId = String(rec.exerciseId || "").trim();
    if (!exId || exerciseMap.has(exId)) return;
    exerciseMap.set(exId, {
      id: exId,
      name: String(rec.exerciseName || exId).trim(),
      activityType: rec.activityType === "time" ? "time" : "count",
      unit: String(rec.unit || "").trim(),
    });
  });

  const genderSet = new Set(["Female", "Male"]);
  const accumulators = new Map();
  exerciseMap.forEach((ex) => {
    accumulators.set(ex.id, {
      ...ex,
      schoolRecord: createRecordBucket(),
      legacyRecord: createRecordBucket(),
      allTimeRecord: createRecordBucket(),
      byPeriod: {},
      byTeacher: {},
    });
  });

  recordActivities.forEach((act) => {
    if (!act?.exerciseId) return;
    const acc = accumulators.get(act.exerciseId);
    if (!acc) return;

    const isTimed = act.activityType === "time";
    const unit = String(act.unit || acc.unit || "").trim();
    const actDate = String(act.date || "").trim();
    const actPeriod = Number(act.period) || 0;

    Object.entries(act.results || {}).forEach(([stuDocId, res]) => {
      if (!res || res.status !== "recorded") return;

      let value = null;
      if (isTimed) {
        const ms = Number(res.timeMs);
        if (Number.isFinite(ms) && ms > 0) value = ms;
      } else if (res.count !== null && res.count !== undefined && res.count !== "") {
        const cnt = Number(res.count);
        if (Number.isFinite(cnt) && cnt >= 0) value = cnt;
      }
      if (value === null) return;

      const stu = studentById.get(stuDocId);
      const teacherUid =
        (stu ? getStudentOwnerUid(stu, workspace) : "") ||
        String(act.teacherUid || "").trim() ||
        String(workspace.ownerUid || "").trim() ||
        "";
      const teacherName = getTeacherLabel(
        workspace,
        teacherUid,
        stu?.teacherName || act.teacherName || ""
      );

      if (teacherUid && !teacherMap.has(teacherUid)) {
        teacherMap.set(teacherUid, { uid: teacherUid, name: teacherName });
      }

      const firstName = String(stu?.firstName || res.firstName || "").trim();
      const lastName = String(stu?.lastName || res.lastName || "").trim();
      const studentName = `${firstName} ${lastName}`.trim() || "Student";
      const gradeLevel = String(stu?.gradeLevel || res.gradeLevel || "").trim();
      const rawGen = normalizeGender(stu?.gender || res.gender || "");
      const gender = rawGen === "Female" || rawGen === "Male" ? rawGen : "";
      if (gender) genderSet.add(gender);
      const period = actPeriod || Number(stu?.period) || 0;

      const display = isTimed
        ? formatDuration(value)
        : unit
        ? `${value} ${unit}`
        : String(value);

      const candidate = {
        value,
        display,
        date: actDate,
        studentName,
        holders: [studentName],
        gradeLevel,
        gender,
        period,
        teacherUid,
        teacherName,
      };

      applyTeacherCandidateToBucket(acc.schoolRecord, candidate, gender, isTimed);

      if (period >= 1 && period <= 6) {
        const pKey = String(period);
        if (!acc.byPeriod[pKey]) acc.byPeriod[pKey] = createRecordBucket();
        applyTeacherCandidateToBucket(acc.byPeriod[pKey], candidate, gender, isTimed);
      }

      if (teacherUid) {
        if (!acc.byTeacher[teacherUid]) {
          acc.byTeacher[teacherUid] = {
            ...createRecordBucket(),
            byPeriod: {},
          };
        }
        applyTeacherCandidateToBucket(
          acc.byTeacher[teacherUid],
          candidate,
          gender,
          isTimed
        );
        if (period >= 1 && period <= 6) {
          const pKey = String(period);
          if (!acc.byTeacher[teacherUid].byPeriod[pKey]) {
            acc.byTeacher[teacherUid].byPeriod[pKey] = createRecordBucket();
          }
          applyTeacherCandidateToBucket(
            acc.byTeacher[teacherUid].byPeriod[pKey],
            candidate,
            gender,
            isTimed
          );
        }
      }
    });
  });

  const activeYearLabel = String(activeYear?.label || "").trim();

  historicalRecords.forEach((rec) => {
    const exId = String(rec.exerciseId || "").trim();
    const acc = accumulators.get(exId);
    if (!acc) return;
    const isTimed = rec.activityType === "time" || acc.activityType === "time";
    const value = Number(rec.value);
    if (!Number.isFinite(value) || (isTimed ? value <= 0 : value < 0)) return;
    const unit = String(rec.unit || acc.unit || "").trim();
    const display =
      String(rec.display || "").trim() ||
      (isTimed ? formatDuration(value) : unit ? `${value} ${unit}` : String(value));
    const rawGender = String(rec.gender || "").trim();
    const normalized =
      !rawGender || rawGender.toLowerCase() === "overall"
        ? ""
        : normalizeGender(rawGender);
    const normGender =
      normalized === "Female" || normalized === "Male" ? normalized : "";
    if (normGender) genderSet.add(normGender);

    const holderName = String(rec.studentName || "").trim();
    const legacyCandidate = {
      value,
      display,
      yearLabel: String(rec.yearLabel || "").trim() || "Legacy",
      note: String(rec.note || "").trim().slice(0, 60),
      studentName: holderName,
      holders: holderName ? [holderName] : [],
      isLegacy: true,
    };
    applyTeacherCandidateToBucket(
      acc.legacyRecord,
      legacyCandidate,
      normGender,
      isTimed
    );
  });

  accumulators.forEach((acc) => {
    const isTimed = acc.activityType === "time";
    const resolveBestWithStatus = (curr, legacy) => {
      if (!curr && !legacy) return null;
      if (!legacy) {
        return {
          ...curr,
          yearLabel: activeYearLabel,
          isLegacy: false,
          brokeLegacyRecord: false,
        };
      }
      if (!curr) {
        return {
          ...legacy,
          isLegacy: true,
          brokeLegacyRecord: false,
        };
      }
      const currentBeatsLegacy = isTimed
        ? curr.value < legacy.value
        : curr.value > legacy.value;
      const currentTiesLegacy = curr.value === legacy.value;
      if (currentBeatsLegacy) {
        return {
          ...curr,
          yearLabel: activeYearLabel,
          isLegacy: false,
          brokeLegacyRecord: true,
          previousRecordDisplay: legacy.display,
          previousRecordYear: legacy.yearLabel,
        };
      }
      if (currentTiesLegacy) {
        const tiedNames = Array.from(
          new Set([
            ...(Array.isArray(curr.holders) ? curr.holders : []),
            ...(Array.isArray(legacy.holders) ? legacy.holders : []),
          ])
        ).filter(Boolean);
        return {
          ...legacy,
          studentName: tiedNames.join(" & "),
          holders: tiedNames,
          tiedThisYear: true,
          brokeLegacyRecord: false,
        };
      }
      return {
        ...legacy,
        isLegacy: true,
        brokeLegacyRecord: false,
      };
    };

    acc.allTimeRecord.overall = resolveBestWithStatus(
      acc.schoolRecord.overall,
      acc.legacyRecord.overall
    );
    const allGenders = new Set([
      ...Object.keys(acc.schoolRecord.byGender || {}),
      ...Object.keys(acc.legacyRecord.byGender || {}),
    ]);
    allGenders.forEach((g) => {
      acc.allTimeRecord.byGender[g] = resolveBestWithStatus(
        acc.schoolRecord.byGender?.[g] || null,
        acc.legacyRecord.byGender?.[g] || null
      );
    });
  });

  const orderedGenders = ["Female", "Male"];

  const teachers = Array.from(teacherMap.values()).sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""))
  );

  return {
    workspaceId: workspace.id,
    schoolName: String(workspace.name || "PE Department").trim(),
    subtitle: String(workspace.schoolName || "").trim(),
    schoolYearLabel: activeYearLabel,
    teachers,
    periods,
    genders: orderedGenders,
    exercises: Array.from(accumulators.values()),
  };
}

/**
 * Deterministic fingerprint of the snapshot (excluding timestamps) so we only
 * write to Firestore when records or school metadata actually change.
 */
export function buildPublicRecordsHash(snapshot) {
  if (!snapshot) return "";
  try {
    return JSON.stringify(snapshot);
  } catch {
    return "";
  }
}
