/**
 * Helpers for School Account multi-teacher ownership & student sharing.
 */

export function getTeacherLabel(workspace, uid, fallbackName = "") {
  if (fallbackName && String(fallbackName).trim()) {
    return String(fallbackName).trim();
  }
  if (!uid) return "Unassigned";
  const mappedName = workspace?.teacherNames?.[uid];
  if (mappedName && String(mappedName).trim()) {
    return String(mappedName).trim();
  }
  const email = workspace?.teacherEmails?.[uid];
  if (email) {
    return String(email).split("@")[0];
  }
  return "PE Teacher";
}

export function getSchoolTeachers(workspace) {
  if (!workspace) return [];
  const uids = Array.isArray(workspace.teacherUids) ? workspace.teacherUids : [];
  const suspendedSet = new Set(
    Array.isArray(workspace.suspendedUids) ? workspace.suspendedUids : []
  );

  return uids.map((uid) => {
    const email = workspace.teacherEmails?.[uid] || "";
    const name =
      workspace.teacherNames?.[uid] ||
      (email ? email.split("@")[0] : "PE Teacher");
    return {
      uid,
      email,
      name,
      isSuspended: suspendedSet.has(uid),
    };
  });
}

export function getStudentOwnerUid(student, workspace) {
  return student?.teacherUid || workspace?.ownerUid || "";
}

export function isStudentOwnedBy(student, teacherUid, workspace) {
  if (!teacherUid) return true;
  return getStudentOwnerUid(student, workspace) === teacherUid;
}

export function isStudentSharedWith(student, teacherUid, workspace) {
  if (!teacherUid) return false;
  if (isStudentOwnedBy(student, teacherUid, workspace)) return false;
  const shared = Array.isArray(student?.sharedWithUids)
    ? student.sharedWithUids
    : [];
  return shared.includes(teacherUid);
}

/**
 * Returns true if the student belongs to the teacher OR has been shared with them.
 */
export function isStudentInMyScope(student, teacherUid, workspace) {
  if (!teacherUid) return true;
  return (
    isStudentOwnedBy(student, teacherUid, workspace) ||
    isStudentSharedWith(student, teacherUid, workspace)
  );
}
