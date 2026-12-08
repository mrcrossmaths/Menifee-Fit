import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  adminAddTeacherToWorkspace,
  adminCreateSampleTestSchool,
  adminCreateWorkspace,
  adminDeleteAccountRequest,
  adminDeleteSampleTestSchool,
  adminDeleteWorkspace,
  adminMoveTeacherToSchool,
  adminPurgeLegacyStudentIds,
  adminRecordInviteEmailLog,
  adminRemoveTeacherFromWorkspace,
  adminToggleDisableUser,
  adminToggleSuspendTeacher,
  adminUpdateAccountRequest,
  emailMapKey,
  subscribeAccountRequests,
  subscribeAllUsers,
  subscribeAllWorkspaces,
  syncWorkspaceJoinCodeIndex,
} from "../lib/dataStore";
import { isSuperAdminEmail } from "../lib/defaults";
import {
  checkResendEmailStatus,
  sendTeacherInviteEmail,
} from "../lib/inviteEmail";
import {
  isSchoolPublicRecordsEnabled,
  normalizeRecordsAccessCode,
} from "../lib/recordsUtils";
import { SAMPLE_SANDBOX_NAME } from "../lib/sampleSeedBuilder";
import FeedbackInbox from "./FeedbackInbox";

function formatTimestamp(ts) {
  if (!ts) return "";
  try {
    const date =
      typeof ts?.toDate === "function"
        ? ts.toDate()
        : typeof ts === "number"
        ? new Date(ts)
        : new Date(ts);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function getEmailStatusMeta(log) {
  const raw = String(log?.lastEvent || log?.status || "").toLowerCase();
  const providerLabel =
    log?.provider === "resend"
      ? "Resend"
      : log?.provider === "smtp"
      ? "SMTP"
      : "Email";

  if (raw === "delivered") {
    return {
      label: `${providerLabel}: Delivered`,
      badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
      isError: false,
    };
  }
  if (raw === "opened" || raw === "clicked") {
    return {
      label: `${providerLabel}: ${raw === "opened" ? "Opened" : "Clicked"}`,
      badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
      isError: false,
    };
  }
  if (raw === "sent" || raw === "queued") {
    return {
      label: `${providerLabel}: ${raw === "queued" ? "Queued" : "Sent"}`,
      badgeClass: "bg-sky-100 text-sky-900 border-sky-300",
      isError: false,
    };
  }
  if (raw === "delivery_delayed") {
    return {
      label: `${providerLabel}: Delivery Delayed`,
      badgeClass: "bg-amber-100 text-amber-950 border-amber-300",
      isError: false,
    };
  }
  if (raw === "bounced" || raw === "complained" || raw === "failed") {
    const pretty =
      raw === "bounced"
        ? "Bounced"
        : raw === "complained"
        ? "Spam Complaint"
        : "Failed";
    return {
      label: `${providerLabel}: ${pretty}`,
      badgeClass: "bg-red-100 text-red-800 border-red-300",
      isError: true,
    };
  }
  if (raw === "needs_config") {
    return {
      label: "Manual Send Needed",
      badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
      isError: false,
    };
  }
  return {
    label: `${providerLabel}: ${raw || "Unknown"}`,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    isError: Boolean(log?.error),
  };
}

const ADMIN_SEEN_STORAGE_KEY = "menifee_admin_seen_sections_v1";

function readSeenSections() {
  try {
    const raw = localStorage.getItem(ADMIN_SEEN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeSeenSections(map) {
  try {
    localStorage.setItem(ADMIN_SEEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export default function SuperAdminPanel({
  currentUser,
  activeWorkspaceId,
  onSelectWorkspace,
  onExitWorkspace,
  demoMode = false,
}) {
  const [workspaces, setWorkspaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [accountRequests, setAccountRequests] = useState([]);
  const [openFeedbackCount, setOpenFeedbackCount] = useState(0);
  const [openFeedbackIds, setOpenFeedbackIds] = useState([]);
  const [seenFingerprints, setSeenFingerprints] = useState(() =>
    readSeenSections()
  );
  const [openSections, setOpenSections] = useState({
    requests: false,
    feedback: false,
    createSchool: false,
    schools: false,
    users: false,
  });
  const [showPastRequests, setShowPastRequests] = useState(false);
  const [requestSchoolDrafts, setRequestSchoolDrafts] = useState({});
  const [processingReqId, setProcessingReqId] = useState("");

  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [inviteFallback, setInviteFallback] = useState(null);
  const [latestEmailStatus, setLatestEmailStatus] = useState(null);
  const [sendingInviteKey, setSendingInviteKey] = useState("");
  const [checkingStatusKey, setCheckingStatusKey] = useState("");
  const emailBannerRef = useRef(null);

  // Create Workspace form
  const [newWsName, setNewWsName] = useState("");
  const [newWsSchool, setNewWsSchool] = useState("Menifee Union School District");
  const [newWsEmail, setNewWsEmail] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);

  // Per-workspace "Add Teacher by Email" input drafts & user school move drafts
  const [addEmailDrafts, setAddEmailDrafts] = useState({});
  const [addNameDrafts, setAddNameDrafts] = useState({});
  const [addingWsId, setAddingWsId] = useState("");
  const [userSchoolDrafts, setUserSchoolDrafts] = useState({});
  const [movingKey, setMovingKey] = useState("");
  const [purgingIds, setPurgingIds] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const syncedJoinCodesRef = useRef(new Set());

  const sampleSandboxWorkspace = useMemo(
    () =>
      workspaces.find(
        (w) => w?.isSampleSandbox || w?.name === SAMPLE_SANDBOX_NAME
      ) || null,
    [workspaces]
  );

  useEffect(() => {
    const unsubWs = subscribeAllWorkspaces(setWorkspaces, demoMode);
    const unsubUsers = subscribeAllUsers(setUsers, demoMode);
    const unsubReqs = subscribeAccountRequests(setAccountRequests, demoMode);
    return () => {
      unsubWs();
      unsubUsers();
      unsubReqs();
    };
  }, [demoMode]);

  // Keep workspaceJoinCodes index synced for all existing schools (privacy-hardened join lookup)
  useEffect(() => {
    if (demoMode || !Array.isArray(workspaces) || workspaces.length === 0) return;
    workspaces.forEach((ws) => {
      const code = String(ws?.joinCode || "").trim().toUpperCase();
      if (!ws?.id || !code) return;
      const cacheKey = `${ws.id}:${code}`;
      if (syncedJoinCodesRef.current.has(cacheKey)) return;
      syncedJoinCodesRef.current.add(cacheKey);
      syncWorkspaceJoinCodeIndex(ws.id, code, false);
    });
  }, [workspaces, demoMode]);

  const handlePurgeLegacyStudentIds = async () => {
    if (workspaces.length === 0) return;
    if (
      !confirm(
        `Scan all ${workspaces.length} school workspace(s) and permanently remove any legacy Student ID fields from student rosters, activity results, and saved report batches? Student names and fitness scores will NOT be touched.`
      )
    ) {
      return;
    }
    setPurgingIds(true);
    setStatusMsg("");
    try {
      const res = await adminPurgeLegacyStudentIds(
        workspaces.map((w) => w.id),
        demoMode
      );
      const total =
        res.studentsCleaned + res.activitiesCleaned + res.reportBatchesCleaned;
      setStatusMsg(
        total === 0
          ? "Privacy check complete: zero legacy Student IDs found across all school workspaces."
          : `Purged legacy Student IDs from ${res.studentsCleaned} student record(s), ${res.activitiesCleaned} activity sheet(s), and ${res.reportBatchesCleaned} saved report batch(es).`
      );
    } catch (err) {
      alert("Could not purge legacy Student IDs: " + (err?.message || err));
    } finally {
      setPurgingIds(false);
    }
  };

  const handleCreateSampleTestSchool = async () => {
    if (sampleSandboxWorkspace) {
      onSelectWorkspace?.(sampleSandboxWorkspace);
      return;
    }
    if (
      !confirm(
        `Create "${SAMPLE_SANDBOX_NAME}" with fictional testing data (2 school years, 6 periods, 36 fictional students with ZERO Student IDs, all 6 FitnessGram exercises, legacy All-Time records, and a live public /records board)? Your real schools will not be touched.`
      )
    ) {
      return;
    }
    setSampleBusy(true);
    setStatusMsg("");
    try {
      const res = await adminCreateSampleTestSchool(
        { adminUid: currentUser?.uid || "demo-admin" },
        demoMode
      );
      setOpenSections((prev) => ({ ...prev, schools: true }));
      setStatusMsg(
        `Created "${res.workspace.name}" with ${res.yearsCount} school years, ${res.studentsCount} fictional student records (zero Student IDs), ${res.activitiesCount} FitnessGram activities, and published anonymous records to /records.`
      );
    } catch (err) {
      alert("Could not create sample test school: " + (err?.message || err));
    } finally {
      setSampleBusy(false);
    }
  };

  const handleRefreshSampleTestSchool = async () => {
    if (!sampleSandboxWorkspace) return;
    if (
      !confirm(
        `Refresh "${sampleSandboxWorkspace.name}" with the latest expanded sample dataset (3 Fitness Tests: Fall, Winter & Spring; all 6 FitnessGram exercises repeating including Shoulder Stretch & Trunk Lift; 36 fictional students; and 1-off activities)? Real schools will NOT be affected.`
      )
    ) {
      return;
    }
    setSampleBusy(true);
    setStatusMsg("");
    try {
      const wasActive = activeWorkspaceId === sampleSandboxWorkspace.id;
      await adminDeleteSampleTestSchool(sampleSandboxWorkspace, demoMode);
      const res = await adminCreateSampleTestSchool(
        { adminUid: currentUser?.uid || "demo-admin" },
        demoMode
      );
      setOpenSections((prev) => ({ ...prev, schools: true }));
      if (wasActive && onSelectWorkspace) {
        onSelectWorkspace(res.workspace);
      }
      setStatusMsg(
        `Refreshed "${res.workspace.name}" with 3 Fitness Tests (Fall, Winter, Spring), ${res.studentsCount} fictional student records, and ${res.activitiesCount} FitnessGram activities (including Shoulder Stretch & Trunk Lift).`
      );
    } catch (err) {
      alert("Could not refresh sample test school: " + (err?.message || err));
    } finally {
      setSampleBusy(false);
    }
  };

  const handleCopyCoachDemoLink = async () => {
    const demoUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/demo`
        : "https://menifee-fit.crosstechnow.com/demo";
    try {
      await navigator.clipboard.writeText(demoUrl);
      setStatusMsg(`Copied Coach Demo Link: ${demoUrl}`);
    } catch {
      prompt("Copy Coach Demo Link:", demoUrl);
    }
  };

  const handleDeleteSampleTestSchool = async () => {
    if (!sampleSandboxWorkspace) return;
    if (
      !confirm(
        `Permanently delete "${sampleSandboxWorkspace.name}" and ALL of its fictional students, activities, school years, and public /records entry? Real schools will NOT be affected.`
      )
    ) {
      return;
    }
    setSampleBusy(true);
    setStatusMsg("");
    try {
      const deletingActive = activeWorkspaceId === sampleSandboxWorkspace.id;
      await adminDeleteSampleTestSchool(sampleSandboxWorkspace, demoMode);
      if (deletingActive && onExitWorkspace) {
        onExitWorkspace();
      }
      setStatusMsg(
        `Deleted "${sampleSandboxWorkspace.name}" and cleaned up all fictional sandbox data.`
      );
    } catch (err) {
      alert("Could not delete sample test school: " + (err?.message || err));
    } finally {
      setSampleBusy(false);
    }
  };

  const pendingRequests = useMemo(
    () => accountRequests.filter((r) => (r.status || "pending") === "pending"),
    [accountRequests]
  );

  const pastRequests = useMemo(
    () => accountRequests.filter((r) => (r.status || "pending") !== "pending"),
    [accountRequests]
  );

  // Actionable attention fingerprints per section (highlight yellow until viewed)
  const schoolAlertKeys = useMemo(() => {
    const alerts = [];
    workspaces.forEach((ws) => {
      const logs = ws.inviteEmailLogs || {};
      Object.entries(logs).forEach(([k, log]) => {
        const st = String(log?.lastEvent || log?.status || "").toLowerCase();
        const isSendOnlyKeyNote =
          Boolean(log?.resendId) &&
          /sending access|restricted to only send emails/i.test(
            String(log?.error || "")
          );
        if (
          !isSendOnlyKeyNote &&
          (st === "bounced" ||
            st === "complained" ||
            st === "failed" ||
            Boolean(log?.error))
        ) {
          alerts.push(`${ws.id}:err:${k}:${st}:${log?.checkedAt || log?.sentAt || ""}`);
        }
      });
    });
    return alerts.sort();
  }, [workspaces]);

  const unassignedUserIds = useMemo(() => {
    return users
      .filter((u) => {
        if (!u || u.disabled || isSuperAdminEmail(u.email)) return false;
        const memberOf = workspaces.some((ws) =>
          (ws.teacherUids || []).includes(u.uid)
        );
        return !memberOf;
      })
      .map((u) => u.uid || u.id)
      .filter(Boolean)
      .sort();
  }, [users, workspaces]);

  const sectionFingerprints = useMemo(
    () => ({
      requests: pendingRequests
        .map((r) => r.id)
        .sort()
        .join(","),
      feedback: openFeedbackIds.join(","),
      schools: schoolAlertKeys.join(","),
      users: unassignedUserIds.join(","),
    }),
    [pendingRequests, openFeedbackIds, schoolAlertKeys, unassignedUserIds]
  );

  const markSectionSeen = useCallback(
    (keys) => {
      const list = Array.isArray(keys) ? keys : [keys];
      setSeenFingerprints((prev) => {
        let changed = false;
        const next = { ...prev };
        list.forEach((key) => {
          const fp = sectionFingerprints[key];
          if (fp !== undefined && next[key] !== fp) {
            next[key] = fp;
            changed = true;
          }
        });
        if (changed) {
          writeSeenSections(next);
          return next;
        }
        return prev;
      });
    },
    [sectionFingerprints]
  );

  // If a section is already open when new items arrive, automatically mark it viewed
  useEffect(() => {
    const currentlyOpenKeys = Object.entries(openSections)
      .filter(([, isOpen]) => isOpen)
      .map(([key]) => key);
    if (currentlyOpenKeys.length > 0) {
      markSectionSeen(currentlyOpenKeys);
    }
  }, [openSections, markSectionSeen]);

  const needsAttention = useMemo(
    () => ({
      requests:
        Boolean(sectionFingerprints.requests) &&
        !openSections.requests &&
        seenFingerprints.requests !== sectionFingerprints.requests,
      feedback:
        Boolean(sectionFingerprints.feedback) &&
        !openSections.feedback &&
        seenFingerprints.feedback !== sectionFingerprints.feedback,
      schools:
        Boolean(sectionFingerprints.schools) &&
        !openSections.schools &&
        seenFingerprints.schools !== sectionFingerprints.schools,
      users:
        Boolean(sectionFingerprints.users) &&
        !openSections.users &&
        seenFingerprints.users !== sectionFingerprints.users,
    }),
    [sectionFingerprints, openSections, seenFingerprints]
  );

  const filteredWorkspaces = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspaces;
    return workspaces.filter((ws) => {
      const emails = Object.values(ws.teacherEmails || {}).join(" ");
      const names = Object.values(ws.teacherNames || {}).join(" ");
      const pending = (ws.pendingTeacherEmails || []).join(" ");
      const hay = `${ws.name || ""} ${ws.schoolName || ""} ${
        ws.joinCode || ""
      } ${emails} ${names} ${pending}`.toLowerCase();
      return hay.includes(q);
    });
  }, [workspaces, search]);

  const getDefaultSchoolTargetForRequest = (req) => {
    const reqSchoolLower = String(req.schoolName || "")
      .trim()
      .toLowerCase();
    if (reqSchoolLower) {
      const exactOrPartial = workspaces.find((ws) => {
        const wsName = String(ws.name || "").trim().toLowerCase();
        return (
          wsName === reqSchoolLower ||
          wsName.includes(reqSchoolLower) ||
          reqSchoolLower.includes(wsName)
        );
      });
      if (exactOrPartial) return exactOrPartial.id;
    }
    return "__CREATE_NEW__";
  };

  const scrollEmailBannerIntoView = () => {
    requestAnimationFrame(() => {
      if (emailBannerRef.current) {
        emailBannerRef.current.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }
    });
  };

  const triggerInviteEmail = async ({
    workspaceId = "",
    toEmail,
    teacherName = "",
    schoolName = "",
    actionLabel = "",
  }) => {
    const cleanEmail = String(toEmail || "").trim().toLowerCase();
    const key = `${cleanEmail}:${schoolName}`;
    setSendingInviteKey(key);
    setInviteFallback(null);
    try {
      const res = await sendTeacherInviteEmail({
        currentUser,
        toEmail: cleanEmail,
        teacherName,
        schoolName,
        demoMode,
      });

      const logEntry = {
        toEmail: cleanEmail,
        workspaceId,
        schoolName,
        provider: res.provider || (res.needsConfig ? "manual" : "resend"),
        status: res.status || (res.sent ? "sent" : "failed"),
        lastEvent: res.lastEvent || (res.sent ? "sent" : "failed"),
        resendId: res.id || "",
        sentAt: res.sentAt || new Date().toISOString(),
        checkedAt: res.checkedAt || new Date().toISOString(),
        error: res.error || "",
      };

      if (workspaceId) {
        adminRecordInviteEmailLog(workspaceId, cleanEmail, logEntry, demoMode).catch(
          (err) => {
            console.warn("Could not save invite email status log:", err);
          }
        );
      }

      if (res.sent) {
        setLatestEmailStatus(logEntry);
        const sentTimeStr = formatTimestamp(logEntry.sentAt);
        const meta = getEmailStatusMeta(logEntry);
        setStatusMsg(
          actionLabel
            ? `${actionLabel} ${meta.label} to ${cleanEmail}${
                sentTimeStr ? ` (${sentTimeStr})` : ""
              }.`
            : `${meta.label} to ${cleanEmail}${
                sentTimeStr ? ` on ${sentTimeStr}` : ""
              }.`
        );
        scrollEmailBannerIntoView();
      } else {
        if (!res.needsConfig || res.error) {
          setLatestEmailStatus(logEntry);
        }
        setInviteFallback({
          ...res,
          sentAt: logEntry.sentAt,
          actionLabel:
            actionLabel || `Ready to send sign-in invite to ${cleanEmail}.`,
        });
        if (actionLabel) {
          setStatusMsg(actionLabel);
        }
        scrollEmailBannerIntoView();
      }
      return res;
    } finally {
      setSendingInviteKey("");
    }
  };

  const handleCheckResendStatus = async ({
    workspaceId = "",
    toEmail = "",
    schoolName = "",
    resendId = "",
    existingSentAt = "",
    existingStatus = "sent",
  }) => {
    const cleanEmail = String(toEmail || "").trim().toLowerCase();
    const checkKey = `${workspaceId}:${cleanEmail}:${resendId}`;
    setCheckingStatusKey(checkKey);
    try {
      const res = await checkResendEmailStatus({
        currentUser,
        emailId: resendId,
        demoMode,
      });

      // Preserve "sent" / prior status when a status lookup fails (e.g., send-only API key)
      // because having a resendId means Resend already accepted the email for delivery.
      const preservedStatus =
        existingStatus && existingStatus !== "failed" ? existingStatus : "sent";
      const updatedLog = {
        toEmail: cleanEmail,
        workspaceId,
        schoolName,
        provider: "resend",
        status: res.ok ? res.status || "sent" : preservedStatus,
        lastEvent: res.ok
          ? res.lastEvent || res.status || "sent"
          : preservedStatus,
        resendId,
        sentAt: (res.ok && res.sentAt) || existingSentAt || new Date().toISOString(),
        checkedAt: res.checkedAt || new Date().toISOString(),
        error: res.ok ? "" : res.error || "Could not check Resend status.",
      };

      if (workspaceId && cleanEmail) {
        await adminRecordInviteEmailLog(
          workspaceId,
          cleanEmail,
          updatedLog,
          demoMode
        ).catch(() => {});
      }

      setLatestEmailStatus(updatedLog);
      if (res.ok) {
        const meta = getEmailStatusMeta(updatedLog);
        const sentStr = formatTimestamp(updatedLog.sentAt);
        setStatusMsg(
          `${meta.label} for ${cleanEmail}${sentStr ? ` (Sent ${sentStr})` : ""}.`
        );
      } else {
        setStatusMsg("");
      }
      scrollEmailBannerIntoView();
    } finally {
      setCheckingStatusKey("");
    }
  };

  const handleApproveRequest = async (req) => {
    const selectedTarget =
      requestSchoolDrafts[req.id] !== undefined
        ? requestSchoolDrafts[req.id]
        : getDefaultSchoolTargetForRequest(req);

    setProcessingReqId(req.id);
    setStatusMsg("");
    setInviteFallback(null);
    try {
      let assignedWorkspaceId = selectedTarget;
      let assignedSchoolName = "";

      if (selectedTarget === "__CREATE_NEW__") {
        const created = await adminCreateWorkspace(
          {
            name: req.schoolName,
            schoolName: "Menifee Union School District",
            teacherEmail: req.email,
            teacherName: req.fullName,
            adminUid: currentUser?.uid || "demo-admin",
          },
          demoMode
        );
        assignedWorkspaceId = created.id;
        assignedSchoolName = created.name;
      } else {
        const targetWs = workspaces.find((w) => w.id === selectedTarget);
        if (!targetWs) {
          throw new Error("Please choose a valid school or Create New School.");
        }
        await adminAddTeacherToWorkspace(
          targetWs.id,
          req.email,
          users,
          demoMode,
          req.fullName
        );
        assignedWorkspaceId = targetWs.id;
        assignedSchoolName = targetWs.name;
      }

      await adminUpdateAccountRequest(
        req.id,
        {
          status: "approved",
          assignedWorkspaceId,
          assignedSchoolName,
        },
        demoMode
      );

      await triggerInviteEmail({
        workspaceId: assignedWorkspaceId,
        toEmail: req.email,
        teacherName: req.fullName,
        schoolName: assignedSchoolName,
        actionLabel: `Approved ${req.fullName} (${req.email}) for "${assignedSchoolName}".`,
      });
    } catch (err) {
      alert("Could not approve request: " + err.message);
    } finally {
      setProcessingReqId("");
    }
  };

  const handleDeclineRequest = async (req) => {
    if (!confirm(`Decline account request from ${req.fullName} (${req.email})?`)) {
      return;
    }
    setProcessingReqId(req.id);
    setStatusMsg("");
    try {
      await adminUpdateAccountRequest(req.id, { status: "declined" }, demoMode);
      setStatusMsg(`Declined request from ${req.email}.`);
    } catch (err) {
      alert("Could not decline request: " + err.message);
    } finally {
      setProcessingReqId("");
    }
  };

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    setStatusMsg("");
    setInviteFallback(null);
    try {
      const cleanEmail = newWsEmail.trim().toLowerCase();
      const created = await adminCreateWorkspace(
        {
          name: newWsName.trim(),
          schoolName: newWsSchool.trim(),
          teacherEmail: cleanEmail,
          adminUid: currentUser?.uid || "demo-admin",
        },
        demoMode
      );
      setNewWsName("");
      setNewWsEmail("");

      if (cleanEmail) {
        await triggerInviteEmail({
          workspaceId: created.id,
          toEmail: cleanEmail,
          schoolName: created.name,
          actionLabel: `Created school "${created.name}" and added ${cleanEmail}.`,
        });
      } else {
        setStatusMsg(`Created school "${created.name}".`);
      }
    } catch (err) {
      alert("Could not create school: " + err.message);
    } finally {
      setCreatingWs(false);
    }
  };

  const handleAddTeacher = async (e, ws) => {
    e.preventDefault();
    const rawEmail = (addEmailDrafts[ws.id] || "").trim().toLowerCase();
    const rawName = (addNameDrafts[ws.id] || "").trim();
    if (!rawEmail) return;
    setAddingWsId(ws.id);
    setStatusMsg("");
    setInviteFallback(null);
    try {
      await adminAddTeacherToWorkspace(
        ws.id,
        rawEmail,
        users,
        demoMode,
        rawName
      );
      setAddEmailDrafts((prev) => ({ ...prev, [ws.id]: "" }));
      setAddNameDrafts((prev) => ({ ...prev, [ws.id]: "" }));
      await triggerInviteEmail({
        workspaceId: ws.id,
        toEmail: rawEmail,
        teacherName: rawName,
        schoolName: ws.name,
        actionLabel: `Added ${rawEmail} to "${ws.name}".`,
      });
    } catch (err) {
      alert("Could not add teacher: " + err.message);
    } finally {
      setAddingWsId("");
    }
  };

  const handleMoveTeacher = async ({
    uid = "",
    email = "",
    displayName = "",
    fromWorkspaceIds = [],
    toWorkspaceId = "",
  }) => {
    const targetSchool = workspaces.find((w) => w.id === toWorkspaceId);
    const label = email || displayName || uid;
    const confirmMsg = toWorkspaceId
      ? `Move ${label} to "${targetSchool?.name || "selected school"}"?`
      : `Unassign ${label} from their current school?`;
    if (!confirm(confirmMsg)) return;

    const busyKey = uid || email;
    setMovingKey(busyKey);
    setStatusMsg("");
    try {
      await adminMoveTeacherToSchool(
        {
          uid,
          email,
          displayName,
          fromWorkspaceIds,
          toWorkspaceId,
        },
        demoMode
      );
      setStatusMsg(
        toWorkspaceId
          ? `Moved ${label} to "${targetSchool?.name || "new school"}".`
          : `Unassigned ${label} from school.`
      );
    } catch (err) {
      alert("Could not move teacher: " + err.message);
    } finally {
      setMovingKey("");
    }
  };

  const toggleSection = (key) => {
    setOpenSections((prev) => {
      const nextOpen = !prev[key];
      if (nextOpen) {
        markSectionSeen(key);
      }
      return { ...prev, [key]: nextOpen };
    });
  };

  const setAllSectionsOpen = (shouldOpen) => {
    if (shouldOpen) {
      markSectionSeen(["requests", "feedback", "schools", "users"]);
    }
    setOpenSections({
      requests: shouldOpen,
      feedback: shouldOpen,
      createSchool: shouldOpen,
      schools: shouldOpen,
      users: shouldOpen,
    });
  };

  const jumpToSection = (key, elementId) => {
    markSectionSeen(key);
    setOpenSections((prev) => ({ ...prev, [key]: true }));
    requestAnimationFrame(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  };

  const allSectionsOpen = Object.values(openSections).every(Boolean);
  const anySectionOpen = Object.values(openSections).some(Boolean);

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Super Admin Console • ddprophoto@gmail.com
          </span>
          <h2 className="text-lg font-extrabold mt-0.5">
            School Accounts, Approvals &amp; Teacher Invites
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Approve teacher account requests, create school accounts, and add teachers by their School Google Email so they receive a sign-in invite.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={() => jumpToSection("requests", "admin-section-requests")}
            className={`rounded-xl px-3.5 py-2 text-center transition cursor-pointer ${
              pendingRequests.length > 0
                ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <div className="text-lg font-extrabold">{pendingRequests.length}</div>
            <div
              className={
                pendingRequests.length > 0
                  ? "text-slate-900 font-bold"
                  : "text-slate-300"
              }
            >
              Pending Requests
            </div>
          </button>
          <button
            type="button"
            onClick={() => jumpToSection("feedback", "admin-feedback-inbox")}
            className={`rounded-xl px-3.5 py-2 text-center transition cursor-pointer ${
              openFeedbackCount > 0
                ? "bg-sky-400 text-slate-950 hover:bg-sky-300"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <div className="text-lg font-extrabold">{openFeedbackCount}</div>
            <div
              className={
                openFeedbackCount > 0
                  ? "text-slate-900 font-bold"
                  : "text-slate-300"
              }
            >
              Open Feedback
            </div>
          </button>
          <button
            type="button"
            onClick={() => jumpToSection("schools", "admin-section-schools")}
            className="bg-white/10 hover:bg-white/20 rounded-xl px-3.5 py-2 text-center transition cursor-pointer"
          >
            <div className="text-lg font-extrabold">{workspaces.length}</div>
            <div className="text-slate-300">Schools</div>
          </button>
          <button
            type="button"
            onClick={() => jumpToSection("users", "admin-section-users")}
            className="bg-white/10 hover:bg-white/20 rounded-xl px-3.5 py-2 text-center transition cursor-pointer"
          >
            <div className="text-lg font-extrabold">{users.length}</div>
            <div className="text-slate-300">Users</div>
          </button>
        </div>
      </div>

      {/* Quick Section Jump Links Bar */}
      <nav
        aria-label="Super Admin sections"
        className="bg-white rounded-2xl shadow-xs border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Jump to:
          </span>
          <a
            href="#admin-section-requests"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection("requests", "admin-section-requests");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              openSections.requests
                ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                : needsAttention.requests
                ? "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.65)] hover:bg-amber-100"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {needsAttention.requests && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            )}
            <span>Teacher Requests</span>
            {pendingRequests.length > 0 && (
              <span
                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                  openSections.requests
                    ? "bg-amber-300 text-slate-950"
                    : needsAttention.requests
                    ? "bg-amber-300 text-amber-950"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {pendingRequests.length}
              </span>
            )}
          </a>

          <a
            href="#admin-feedback-inbox"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection("feedback", "admin-feedback-inbox");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              openSections.feedback
                ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                : needsAttention.feedback
                ? "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.65)] hover:bg-amber-100"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {needsAttention.feedback && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            )}
            <span>Feedback Inbox</span>
            {openFeedbackCount > 0 && (
              <span
                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                  openSections.feedback
                    ? "bg-sky-200 text-slate-950"
                    : needsAttention.feedback
                    ? "bg-amber-300 text-amber-950"
                    : "bg-sky-100 text-sky-900"
                }`}
              >
                {openFeedbackCount}
              </span>
            )}
          </a>

          <a
            href="#admin-section-create-school"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection("createSchool", "admin-section-create-school");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              openSections.createSchool
                ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>Create School</span>
          </a>

          <a
            href="#admin-section-schools"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection("schools", "admin-section-schools");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              openSections.schools
                ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                : needsAttention.schools
                ? "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.65)] hover:bg-amber-100"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {needsAttention.schools && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            )}
            <span>All Schools ({workspaces.length})</span>
            {schoolAlertKeys.length > 0 && (
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-red-100 text-red-800">
                {schoolAlertKeys.length} Alert{schoolAlertKeys.length === 1 ? "" : "s"}
              </span>
            )}
          </a>

          <a
            href="#admin-section-users"
            onClick={(e) => {
              e.preventDefault();
              jumpToSection("users", "admin-section-users");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              openSections.users
                ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                : needsAttention.users
                ? "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.65)] hover:bg-amber-100"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {needsAttention.users && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
            )}
            <span>Registered Users ({users.length})</span>
            {unassignedUserIds.length > 0 && (
              <span
                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                  openSections.users
                    ? "bg-amber-300 text-slate-950"
                    : "bg-amber-200 text-amber-950"
                }`}
              >
                {unassignedUserIds.length} Unassigned
              </span>
            )}
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {sampleSandboxWorkspace ? (
            <>
              <button
                type="button"
                disabled={sampleBusy}
                onClick={() => onSelectWorkspace?.(sampleSandboxWorkspace)}
                title="Open the fictional sandbox school to test rosters, activities, reports, and records"
                className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-950"
              >
                🧪 Open Sample School
              </button>
              <button
                type="button"
                disabled={sampleBusy}
                onClick={handleRefreshSampleTestSchool}
                title="Re-seed Menifee Test Middle School with the latest 3 Fitness Tests and all 6 repeating exercises"
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 text-teal-900"
              >
                {sampleBusy ? "Refreshing..." : "🔄 Refresh Sample Data"}
              </button>
              <button
                type="button"
                disabled={sampleBusy}
                onClick={handleDeleteSampleTestSchool}
                title="Delete the fictional sandbox school and all its test records cleanly"
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-800"
              >
                {sampleBusy ? "Deleting..." : "🗑 Delete Sample School"}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={sampleBusy}
              onClick={handleCreateSampleTestSchool}
              title="Create a dedicated fictional test school with 2 years, 6 periods, 36 students (zero IDs), 3 Fitness Tests, all 6 FitnessGram exercises, and public /records"
              className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 text-teal-900"
            >
              {sampleBusy ? "Creating Sample School..." : "🧪 Create Sample Test School"}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyCoachDemoLink}
            title="Copy the direct /demo link so coaches can try Menifee Test Middle School without signing in"
            className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-amber-400 bg-amber-100/80 hover:bg-amber-200 text-amber-950"
          >
            🔗 Copy Coach Demo Link
          </button>
          <button
            type="button"
            disabled={purgingIds || workspaces.length === 0}
            onClick={handlePurgeLegacyStudentIds}
            title="Scan all schools and remove any legacy Student ID fields from Firestore"
            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900"
          >
            {purgingIds ? "Purging IDs..." : "🧹 Purge Legacy Student IDs"}
          </button>
          {!allSectionsOpen && (
            <button
              type="button"
              onClick={() => setAllSectionsOpen(true)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            >
              Open All
            </button>
          )}
          {anySectionOpen && (
            <button
              type="button"
              onClick={() => setAllSectionsOpen(false)}
              className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            >
              Close All
            </button>
          )}
        </div>
      </nav>

      <div ref={emailBannerRef} className="space-y-3">
        {statusMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs font-semibold">
            ✓ {statusMsg}
          </div>
        )}

        {/* Latest Resend / Email Delivery Status Card */}
        {latestEmailStatus && (() => {
          const meta = getEmailStatusMeta(latestEmailStatus);
          const isSendOnlyNote =
            Boolean(latestEmailStatus.resendId) &&
            /sending access|restricted to only send emails/i.test(
              String(latestEmailStatus.error || "")
            );
          const isChecking =
            checkingStatusKey ===
            `${latestEmailStatus.workspaceId || ""}:${
              latestEmailStatus.toEmail
            }:${latestEmailStatus.resendId || ""}`;
          return (
            <div
              className={`rounded-2xl border p-4 space-y-2 ${
                isSendOnlyNote
                  ? "bg-amber-50 border-amber-300"
                  : meta.isError || latestEmailStatus.error
                  ? "bg-red-50 border-red-200"
                  : "bg-white border-slate-200 shadow-2xs"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    {latestEmailStatus.toEmail}
                  </span>
                  {latestEmailStatus.sentAt && (
                    <span className="text-xs text-slate-600">
                      • Sent {formatTimestamp(latestEmailStatus.sentAt)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {latestEmailStatus.provider === "resend" &&
                    latestEmailStatus.resendId && (
                      <button
                        type="button"
                        disabled={isChecking}
                        onClick={() =>
                          handleCheckResendStatus({
                            workspaceId: latestEmailStatus.workspaceId,
                            toEmail: latestEmailStatus.toEmail,
                            schoolName: latestEmailStatus.schoolName,
                            resendId: latestEmailStatus.resendId,
                            existingSentAt: latestEmailStatus.sentAt,
                            existingStatus:
                              latestEmailStatus.lastEvent ||
                              latestEmailStatus.status,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-bold disabled:opacity-50"
                      >
                        {isChecking ? "Checking..." : "Refresh Resend Status"}
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setLatestEmailStatus(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Dismiss
                  </button>
                </div>
              </div>

              {latestEmailStatus.error && (
                <div
                  className={`text-xs font-semibold rounded-lg px-3 py-2 border ${
                    isSendOnlyNote
                      ? "text-amber-950 bg-white/80 border-amber-300"
                      : "text-red-800 bg-white/80 border-red-200"
                  }`}
                >
                  {isSendOnlyNote ? "Note: " : "Error: "}
                  {latestEmailStatus.error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                {latestEmailStatus.resendId && (
                  <span>
                    Resend ID:{" "}
                    <code className="font-mono text-slate-700">
                      {latestEmailStatus.resendId}
                    </code>
                  </span>
                )}
                {latestEmailStatus.checkedAt && (
                  <span>
                    Last checked: {formatTimestamp(latestEmailStatus.checkedAt)}
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* 1-Click Invite Fallback Banner (shown when automatic SMTP/Resend isn't configured on Vercel yet or fails) */}
        {inviteFallback?.draft && (
          <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="text-xs font-bold text-sky-950">
                  Send Sign-In Email to {inviteFallback.draft.toEmail}
                </div>
                <p className="text-xs text-sky-900 leading-relaxed">
                  {inviteFallback.error
                    ? `Automatic email failed (${inviteFallback.error})${
                        inviteFallback.sentAt
                          ? ` on ${formatTimestamp(inviteFallback.sentAt)}`
                          : ""
                      }. Send the invite manually below:`
                    : "Automatic email delivery isn't configured in Vercel yet—send the pre-filled Google sign-in invite with one click below:"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteFallback(null)}
                className="text-xs font-bold text-sky-800 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={inviteFallback.draft.gmailComposeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
              >
                Open Pre-Filled Invite in Gmail
              </a>
              <a
                href={inviteFallback.draft.mailtoUrl}
                className="px-3.5 py-2 rounded-xl border border-sky-300 bg-white hover:bg-sky-100 text-sky-900 text-xs font-bold"
              >
                Open in Mail App
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(inviteFallback.draft.body);
                  setStatusMsg(
                    `Copied invite message for ${inviteFallback.draft.toEmail} to clipboard.`
                  );
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
              >
                Copy Invite Message
              </button>
            </div>

            <p className="text-[11px] text-sky-800">
              <strong>Tip for automatic sending:</strong> Add{" "}
              <code className="bg-sky-100 px-1 rounded">GMAIL_USER</code> &amp;{" "}
              <code className="bg-sky-100 px-1 rounded">GMAIL_APP_PASSWORD</code>{" "}
              (or <code className="bg-sky-100 px-1 rounded">RESEND_API_KEY</code>)
              in Vercel → Project Settings → Environment Variables, then redeploy.
            </p>
          </div>
        )}
      </div>

      {/* Pending Teacher Account Requests */}
      <section
        id="admin-section-requests"
        className={`rounded-2xl shadow-sm border overflow-hidden scroll-mt-4 transition ${
          needsAttention.requests
            ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.35)]"
            : "bg-white border-slate-200"
        }`}
      >
        <div
          className={`p-4 flex flex-wrap items-center justify-between gap-2 transition ${
            needsAttention.requests ? "hover:bg-amber-100/70" : "hover:bg-slate-50/80"
          } ${openSections.requests ? "border-b border-slate-200" : ""}`}
        >
          <div
            role="button"
            tabIndex={0}
            aria-expanded={openSections.requests}
            onClick={() => toggleSection("requests")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleSection("requests");
              }
            }}
            className="flex-1 min-w-[220px] cursor-pointer select-none"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Teacher Account Requests</span>
              {pendingRequests.length > 0 ? (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  {pendingRequests.length} Pending
                </span>
              ) : (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  0 Pending
                </span>
              )}
              {needsAttention.requests && (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-900 animate-pulse" />
                  Needs Review
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Approve requests to assign the teacher to an existing school (or create a new school) and send their Google sign-in invite.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {openSections.requests && pastRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPastRequests((v) => !v)}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                {showPastRequests
                  ? "Hide Reviewed Requests"
                  : `Show Reviewed (${pastRequests.length})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleSection("requests")}
              aria-expanded={openSections.requests}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0"
            >
              {openSections.requests ? "Close ▴" : "Open ▾"}
            </button>
          </div>
        </div>

        {openSections.requests && (
          <>

        {pendingRequests.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500">
            No pending teacher account requests right now.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {pendingRequests.map((req) => {
              const selectedTarget =
                requestSchoolDrafts[req.id] !== undefined
                  ? requestSchoolDrafts[req.id]
                  : getDefaultSchoolTargetForRequest(req);
              const isBusy = processingReqId === req.id;

              return (
                <div
                  key={req.id}
                  className="p-4 bg-amber-50/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {req.fullName}
                      </span>
                      <span className="text-xs font-mono text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                        {req.email}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Requested School:{" "}
                      <strong className="text-slate-800">{req.schoolName}</strong>
                      {req.createdAt ? ` • ${formatTimestamp(req.createdAt)}` : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Assign school for ${req.fullName}`}
                      value={selectedTarget}
                      disabled={isBusy}
                      onChange={(e) =>
                        setRequestSchoolDrafts((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold max-w-[260px]"
                    >
                      <option value="__CREATE_NEW__">
                        + Create New School: {req.schoolName}
                      </option>
                      {workspaces.map((ws) => (
                        <option key={ws.id} value={ws.id}>
                          Assign to: {ws.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApproveRequest(req)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {isBusy ? "Approving..." : "Approve & Send Invite"}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeclineRequest(req)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showPastRequests && pastRequests.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 divide-y divide-slate-200">
            <div className="px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Reviewed Requests ({pastRequests.length})
            </div>
            {pastRequests.map((req) => (
              <div
                key={req.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-800">
                    {req.fullName}
                  </span>{" "}
                  <span className="text-slate-500">({req.email})</span> —{" "}
                  <span className="text-slate-600">
                    {req.assignedSchoolName || req.schoolName}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      req.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {req.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => adminDeleteAccountRequest(req.id, demoMode)}
                    className="text-[11px] text-slate-500 hover:text-red-600 font-semibold"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
          </>
        )}
      </section>

      {/* Help, Feature Recommendations & Bug Reports Inbox */}
      <section id="admin-feedback-inbox" className="scroll-mt-4">
        <FeedbackInbox
          brandColor="#0f4c81"
          demoMode={demoMode}
          onOpenCountChange={setOpenFeedbackCount}
          onOpenIdsChange={setOpenFeedbackIds}
          collapsible
          isOpen={openSections.feedback}
          onToggle={() => toggleSection("feedback")}
          needsAttention={needsAttention.feedback}
        />
      </section>

      {/* Create New School Account */}
      <section
        id="admin-section-create-school"
        className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden scroll-mt-4"
      >
        <div
          className={`p-4 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/80 transition ${
            openSections.createSchool ? "border-b border-slate-200" : ""
          }`}
        >
          <div
            role="button"
            tabIndex={0}
            aria-expanded={openSections.createSchool}
            onClick={() => toggleSection("createSchool")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleSection("createSchool");
              }
            }}
            className="flex-1 min-w-[220px] cursor-pointer select-none"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Create New School Account
            </h3>
            <p className="text-xs text-slate-500">
              Provision a new school workspace and optionally invite its first PE teacher.
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleSection("createSchool")}
            aria-expanded={openSections.createSchool}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0"
          >
            {openSections.createSchool ? "Close ▴" : "Open ▾"}
          </button>
        </div>

        {openSections.createSchool && (
          <div className="p-5">
            <form
              onSubmit={handleCreateWorkspace}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              School Name *
            </label>
            <input
              type="text"
              required
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="e.g., Hans Christensen Middle School"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              District / Subtitle
            </label>
            <input
              type="text"
              value={newWsSchool}
              onChange={(e) => setNewWsSchool(e.target.value)}
              placeholder="Menifee Union School District"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              First Teacher Google Email (Optional)
            </label>
            <input
              type="email"
              value={newWsEmail}
              onChange={(e) => setNewWsEmail(e.target.value)}
              placeholder="teacher@menifeeusd.org"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creatingWs}
                  className="w-full py-2 px-3 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm disabled:opacity-50"
                >
                  {creatingWs ? "Creating..." : "+ Create School"}
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* All School Accounts */}
      <section
        id="admin-section-schools"
        className={`rounded-2xl shadow-sm border overflow-hidden scroll-mt-4 transition ${
          needsAttention.schools
            ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.35)]"
            : "bg-white border-slate-200"
        }`}
      >
        <div
          className={`p-4 flex flex-wrap items-center justify-between gap-2 transition ${
            needsAttention.schools ? "hover:bg-amber-100/70" : "hover:bg-slate-50/80"
          } ${openSections.schools ? "border-b border-slate-200" : ""}`}
        >
          <div
            role="button"
            tabIndex={0}
            aria-expanded={openSections.schools}
            onClick={() => toggleSection("schools")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleSection("schools");
              }
            }}
            className="flex-1 min-w-[200px] cursor-pointer select-none"
          >
            <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>All School Accounts ({filteredWorkspaces.length})</span>
              {schoolAlertKeys.length > 0 && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                  {schoolAlertKeys.length} Email Alert{schoolAlertKeys.length === 1 ? "" : "s"}
                </span>
              )}
              {needsAttention.schools && (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-900 animate-pulse" />
                  Needs Review
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Manage assigned teachers, send invites, copy Student Access Codes, or open a school in Support Mode.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {openSections.schools && (
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search school, teacher email, or join code..."
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-64 bg-white"
              />
            )}
            <button
              type="button"
              onClick={() => toggleSection("schools")}
              aria-expanded={openSections.schools}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0"
            >
              {openSections.schools ? "Close ▴" : "Open ▾"}
            </button>
          </div>
        </div>

        {openSections.schools && (
          <div className="divide-y divide-slate-200">
          {filteredWorkspaces.map((ws) => {
            const isOpen = ws.id === activeWorkspaceId;
            const teacherUids = Array.isArray(ws.teacherUids)
              ? ws.teacherUids
              : [];
            const suspendedUids = Array.isArray(ws.suspendedUids)
              ? ws.suspendedUids
              : [];
            const pendingEmails = Array.isArray(ws.pendingTeacherEmails)
              ? ws.pendingTeacherEmails
              : [];

            return (
              <div
                key={ws.id}
                className={`p-4 space-y-3 ${isOpen ? "bg-sky-50/50" : "bg-white"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {ws.logoDataUrl ? (
                      <img
                        src={ws.logoDataUrl}
                        alt={ws.name}
                        className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm"
                        style={{ backgroundColor: ws.themeColor || "#0f4c81" }}
                      >
                        {(ws.name || "PE").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {ws.name}
                        </span>
                        {isOpen && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-900">
                            Currently Open
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {ws.schoolName || "No district set"} • Join Code:{" "}
                        <span className="font-mono font-bold text-slate-700">
                          {ws.joinCode || "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(() => {
                      const isLive = isSchoolPublicRecordsEnabled(ws);
                      const code = normalizeRecordsAccessCode(
                        ws.publicRecordsCode
                      );
                      if (!isLive || !code) {
                        return (
                          <span className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold">
                            Records: Private
                          </span>
                        );
                      }
                      return (
                        <>
                          <span className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs font-mono font-bold">
                            🏆 Code: {code}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(code);
                              setStatusMsg(
                                `Copied School Access Code for "${ws.name}": ${code}`
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                          >
                            Copy Code
                          </button>
                        </>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => onSelectWorkspace(ws)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
                    >
                      {isOpen ? "Go to School" : "Open & Support School"}
                    </button>
                    {isOpen && onExitWorkspace && (
                      <button
                        type="button"
                        onClick={onExitWorkspace}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
                      >
                        Close School
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            `Delete school "${ws.name}"? This removes the school entry from the database.`
                          )
                        ) {
                          if (isOpen && onExitWorkspace) onExitWorkspace();
                          adminDeleteWorkspace(ws.id, demoMode);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 font-semibold"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Members & Pending Invites */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Assigned Teachers ({teacherUids.length} active •{" "}
                    {pendingEmails.length} invited)
                  </div>

                  <div className="space-y-1.5">
                    {teacherUids.map((uid) => {
                      const emailLabel =
                        ws.teacherEmails?.[uid] ||
                        users.find((u) => u.uid === uid)?.email ||
                        uid;
                      const nameLabel =
                        ws.teacherNames?.[uid] ||
                        users.find((u) => u.uid === uid)?.displayName ||
                        "";
                      const isSuspended = suspendedUids.includes(uid);
                      const isSelfAdmin = isSuperAdminEmail(emailLabel);

                      return (
                        <div
                          key={uid}
                          className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-800">
                              {nameLabel ? `${nameLabel} (${emailLabel})` : emailLabel}
                            </span>
                            {isSelfAdmin && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                Super Admin
                              </span>
                            )}
                            {isSuspended && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                                Suspended
                              </span>
                            )}
                          </div>
                          {isSelfAdmin ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  confirm(
                                    `Unlink Super Admin (${emailLabel}) from "${ws.name}"? You can still open and support any school from the Super Admin console.`
                                  )
                                ) {
                                  adminRemoveTeacherFromWorkspace(
                                    ws.id,
                                    { uid },
                                    demoMode
                                  );
                                }
                              }}
                              className="text-xs font-semibold text-slate-600 hover:text-red-600 hover:underline"
                            >
                              Unlink Admin from School
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              {workspaces.length > 1 && (
                                <select
                                  aria-label={`Move ${emailLabel} to another school`}
                                  value=""
                                  disabled={movingKey === uid}
                                  onChange={(e) => {
                                    const nextSchoolId = e.target.value;
                                    if (!nextSchoolId) return;
                                    const matchedUser = users.find(
                                      (u) => u.uid === uid
                                    );
                                    handleMoveTeacher({
                                      uid,
                                      email:
                                        ws.teacherEmails?.[uid] ||
                                        matchedUser?.email ||
                                        "",
                                      displayName:
                                        ws.teacherNames?.[uid] ||
                                        matchedUser?.displayName ||
                                        "",
                                      fromWorkspaceIds: [ws.id],
                                      toWorkspaceId: nextSchoolId,
                                    });
                                  }}
                                  className="border border-slate-300 rounded-md px-2 py-0.5 text-[11px] bg-slate-50 text-slate-700 font-semibold"
                                >
                                  <option value="">Move to school...</option>
                                  {workspaces
                                    .filter((other) => other.id !== ws.id)
                                    .map((other) => (
                                      <option key={other.id} value={other.id}>
                                        {other.name}
                                      </option>
                                    ))}
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  adminToggleSuspendTeacher(
                                    ws.id,
                                    uid,
                                    !isSuspended,
                                    demoMode
                                  )
                                }
                                className="text-xs font-semibold text-amber-700 hover:underline"
                              >
                                {isSuspended ? "Reactivate" : "Suspend"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Remove ${emailLabel} from "${ws.name}"?`
                                    )
                                  ) {
                                    adminRemoveTeacherFromWorkspace(
                                      ws.id,
                                      { uid },
                                      demoMode
                                    );
                                  }
                                }}
                                className="text-xs font-semibold text-red-600 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {pendingEmails.map((pEmail) => {
                      const pKey = emailMapKey(pEmail);
                      const pName = ws.pendingTeacherNames?.[pKey] || "";
                      const emailLog = ws.inviteEmailLogs?.[pKey] || null;
                      const emailMeta = emailLog ? getEmailStatusMeta(emailLog) : null;
                      const inviteKey = `${pEmail}:${ws.name}`;
                      const isSending = sendingInviteKey === inviteKey;
                      const isCheckingRow =
                        emailLog?.resendId &&
                        checkingStatusKey ===
                          `${ws.id}:${pEmail}:${emailLog.resendId}`;

                      return (
                        <div
                          key={pEmail}
                          className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <div>
                              <span className="font-semibold text-amber-900">
                                {pName ? `${pName} (${pEmail})` : pEmail}
                              </span>{" "}
                              <span className="text-[10px] text-amber-700">
                                (Invited — will auto-link on first Google sign-in)
                              </span>
                            </div>

                            {emailLog && emailMeta && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span
                                  className={`font-bold px-2 py-0.5 rounded-full border ${emailMeta.badgeClass}`}
                                >
                                  {emailMeta.label}
                                </span>
                                {emailLog.sentAt && (
                                  <span className="text-slate-600">
                                    {formatTimestamp(emailLog.sentAt)}
                                  </span>
                                )}
                                {emailLog.error && (
                                  <span className="text-red-700 font-semibold">
                                    — {emailLog.error}
                                  </span>
                                )}
                                {emailLog.provider === "resend" &&
                                  emailLog.resendId && (
                                    <button
                                      type="button"
                                      disabled={isCheckingRow}
                                      onClick={() =>
                                        handleCheckResendStatus({
                                          workspaceId: ws.id,
                                          toEmail: pEmail,
                                          schoolName: ws.name,
                                          resendId: emailLog.resendId,
                                          existingSentAt: emailLog.sentAt,
                                          existingStatus:
                                            emailLog.lastEvent || emailLog.status,
                                        })
                                      }
                                      className="text-[#0f4c81] hover:underline font-bold disabled:opacity-50"
                                    >
                                      {isCheckingRow
                                        ? "Checking..."
                                        : "Check Status"}
                                    </button>
                                  )}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() =>
                                triggerInviteEmail({
                                  workspaceId: ws.id,
                                  toEmail: pEmail,
                                  teacherName: pName,
                                  schoolName: ws.name,
                                })
                              }
                              className="px-2 py-0.5 rounded-md bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-[11px] font-bold disabled:opacity-50"
                            >
                              {isSending ? "Sending..." : "Send Sign-In Email"}
                            </button>
                            {workspaces.length > 1 && (
                              <select
                                aria-label={`Move ${pEmail} to another school`}
                                value=""
                                disabled={movingKey === pEmail}
                                onChange={(e) => {
                                  const nextSchoolId = e.target.value;
                                  if (!nextSchoolId) return;
                                  handleMoveTeacher({
                                    email: pEmail,
                                    fromWorkspaceIds: [ws.id],
                                    toWorkspaceId: nextSchoolId,
                                  });
                                }}
                                className="border border-amber-300 rounded-md px-2 py-0.5 text-[11px] bg-white text-slate-700 font-semibold"
                              >
                                <option value="">Move to school...</option>
                                {workspaces
                                  .filter((other) => other.id !== ws.id)
                                  .map((other) => (
                                    <option key={other.id} value={other.id}>
                                      {other.name}
                                    </option>
                                  ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                adminRemoveTeacherFromWorkspace(
                                  ws.id,
                                  { pendingEmail: pEmail },
                                  demoMode
                                )
                              }
                              className="text-xs font-semibold text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add Teacher to Workspace */}
                  <form
                    onSubmit={(e) => handleAddTeacher(e, ws)}
                    className="flex flex-wrap gap-2 pt-1"
                  >
                    <input
                      type="email"
                      required
                      value={addEmailDrafts[ws.id] || ""}
                      onChange={(e) =>
                        setAddEmailDrafts((prev) => ({
                          ...prev,
                          [ws.id]: e.target.value,
                        }))
                      }
                      placeholder="Teacher's School Google Email (e.g., name@menifeeusd.org)"
                      className="flex-1 min-w-[220px] border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    />
                    <input
                      type="text"
                      value={addNameDrafts[ws.id] || ""}
                      onChange={(e) =>
                        setAddNameDrafts((prev) => ({
                          ...prev,
                          [ws.id]: e.target.value,
                        }))
                      }
                      placeholder="Teacher Name (optional)"
                      className="w-44 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="submit"
                      disabled={addingWsId === ws.id}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {addingWsId === ws.id
                        ? "Adding..."
                        : "+ Add & Email Invite"}
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
          </div>
        )}
      </section>

      {/* Global User Directory */}
      <section
        id="admin-section-users"
        className={`rounded-2xl shadow-sm border overflow-hidden scroll-mt-4 transition ${
          needsAttention.users
            ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.35)]"
            : "bg-white border-slate-200"
        }`}
      >
        <div
          className={`p-4 flex flex-wrap items-center justify-between gap-2 transition ${
            needsAttention.users ? "hover:bg-amber-100/70" : "hover:bg-slate-50/80"
          } ${openSections.users ? "border-b border-slate-200" : ""}`}
        >
          <div
            role="button"
            tabIndex={0}
            aria-expanded={openSections.users}
            onClick={() => toggleSection("users")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleSection("users");
              }
            }}
            className="flex-1 min-w-[220px] cursor-pointer select-none"
          >
            <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>Registered Users Directory ({users.length})</span>
              {unassignedUserIds.length > 0 && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  {unassignedUserIds.length} Unassigned
                </span>
              )}
              {needsAttention.users && (
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-900 animate-pulse" />
                  Needs Review
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Users appear automatically after their first Google sign-in. Reassign schools or disable/re-enable accounts below.
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleSection("users")}
            aria-expanded={openSections.users}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0"
          >
            {openSections.users ? "Close ▴" : "Open ▾"}
          </button>
        </div>

        {openSections.users &&
          (users.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Users will appear here automatically once teachers sign in with Google.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Display Name</th>
                  <th className="py-2.5 px-4">Assigned School</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isAdmin = isSuperAdminEmail(u.email);
                  const memberOf = workspaces.filter((ws) =>
                    (ws.teacherUids || []).includes(u.uid)
                  );
                  const currentSchoolId = memberOf[0]?.id || "";
                  const selectedDraft =
                    userSchoolDrafts[u.uid] !== undefined
                      ? userSchoolDrafts[u.uid]
                      : currentSchoolId;
                  const hasSchoolChange = selectedDraft !== currentSchoolId;

                  return (
                    <tr key={u.uid || u.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {u.email || "—"}
                        {isAdmin && (
                          <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                            Super Admin
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {u.displayName || "—"}
                      </td>
                      <td className="py-2.5 px-4">
                        {isAdmin && memberOf.length === 0 ? (
                          <span className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            Standalone Super Admin (Not tied to a school)
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              aria-label={`Assign school for ${u.email}`}
                              value={selectedDraft}
                              onChange={(e) =>
                                setUserSchoolDrafts((prev) => ({
                                  ...prev,
                                  [u.uid]: e.target.value,
                                }))
                              }
                              className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white font-medium max-w-[200px]"
                            >
                              <option value="">Unassigned</option>
                              {workspaces.map((ws) => (
                                <option key={ws.id} value={ws.id}>
                                  {ws.name}
                                </option>
                              ))}
                            </select>
                            {hasSchoolChange && (
                              <button
                                type="button"
                                disabled={movingKey === u.uid}
                                onClick={() =>
                                  handleMoveTeacher({
                                    uid: u.uid,
                                    email: u.email,
                                    displayName: u.displayName,
                                    fromWorkspaceIds: memberOf.map((w) => w.id),
                                    toWorkspaceId: selectedDraft,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white text-[11px] font-bold"
                              >
                                {movingKey === u.uid ? "Moving..." : "Move"}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            u.disabled
                              ? "bg-red-100 text-red-700"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {u.disabled ? "Disabled" : "Active"}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {!isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              adminToggleDisableUser(
                                u.uid,
                                !u.disabled,
                                demoMode
                              )
                            }
                            className={`text-xs font-semibold hover:underline ${
                              u.disabled ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {u.disabled ? "Enable Account" : "Disable Account"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </div>
  );
}
