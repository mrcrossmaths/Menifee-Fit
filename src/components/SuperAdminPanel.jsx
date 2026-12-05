import { useEffect, useMemo, useState } from "react";
import {
  adminAddTeacherToWorkspace,
  adminCreateWorkspace,
  adminDeleteAccountRequest,
  adminDeleteWorkspace,
  adminMoveTeacherToSchool,
  adminRemoveTeacherFromWorkspace,
  adminToggleDisableUser,
  adminToggleSuspendTeacher,
  adminUpdateAccountRequest,
  emailMapKey,
  subscribeAccountRequests,
  subscribeAllUsers,
  subscribeAllWorkspaces,
} from "../lib/dataStore";
import { isSuperAdminEmail } from "../lib/defaults";
import { sendTeacherInviteEmail } from "../lib/inviteEmail";
import {
  isSchoolPublicRecordsEnabled,
  normalizeRecordsAccessCode,
} from "../lib/recordsUtils";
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
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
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
  const [showPastRequests, setShowPastRequests] = useState(false);
  const [requestSchoolDrafts, setRequestSchoolDrafts] = useState({});
  const [processingReqId, setProcessingReqId] = useState("");

  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [inviteFallback, setInviteFallback] = useState(null);
  const [sendingInviteKey, setSendingInviteKey] = useState("");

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

  const pendingRequests = useMemo(
    () => accountRequests.filter((r) => (r.status || "pending") === "pending"),
    [accountRequests]
  );

  const pastRequests = useMemo(
    () => accountRequests.filter((r) => (r.status || "pending") !== "pending"),
    [accountRequests]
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

  const triggerInviteEmail = async ({
    toEmail,
    teacherName = "",
    schoolName = "",
    actionLabel = "",
  }) => {
    const key = `${toEmail}:${schoolName}`;
    setSendingInviteKey(key);
    setInviteFallback(null);
    try {
      const res = await sendTeacherInviteEmail({
        currentUser,
        toEmail,
        teacherName,
        schoolName,
        demoMode,
      });

      if (res.sent) {
        setStatusMsg(
          actionLabel
            ? `${actionLabel} Sign-in invitation email sent to ${toEmail}.`
            : `Sign-in invitation email sent to ${toEmail}.`
        );
      } else {
        setInviteFallback({
          ...res,
          actionLabel:
            actionLabel || `Ready to send sign-in invite to ${toEmail}.`,
        });
        if (actionLabel) {
          setStatusMsg(actionLabel);
        }
      }
      return res;
    } finally {
      setSendingInviteKey("");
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

  return (
    <div className="space-y-6">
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
          <div
            className={`rounded-xl px-3.5 py-2 text-center ${
              pendingRequests.length > 0
                ? "bg-amber-400 text-slate-950"
                : "bg-white/10 text-white"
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
          </div>
          <a
            href="#admin-feedback-inbox"
            className={`rounded-xl px-3.5 py-2 text-center transition ${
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
          </a>
          <div className="bg-white/10 rounded-xl px-3.5 py-2 text-center">
            <div className="text-lg font-extrabold">{workspaces.length}</div>
            <div className="text-slate-300">Schools</div>
          </div>
          <div className="bg-white/10 rounded-xl px-3.5 py-2 text-center">
            <div className="text-lg font-extrabold">{users.length}</div>
            <div className="text-slate-300">Users</div>
          </div>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs font-semibold">
          ✓ {statusMsg}
        </div>
      )}

      {/* 1-Click Invite Fallback Banner (shown when automatic SMTP/Resend isn't configured on Vercel yet) */}
      {inviteFallback?.draft && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="text-xs font-bold text-sky-950">
                Send Sign-In Email to {inviteFallback.draft.toEmail}
              </div>
              <p className="text-xs text-sky-900 leading-relaxed">
                {inviteFallback.error
                  ? `Automatic email failed (${inviteFallback.error}). Send the invite manually below:`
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

      {/* Pending Teacher Account Requests */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Teacher Account Requests</span>
              {pendingRequests.length > 0 && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  {pendingRequests.length} Pending
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500">
              Approve requests to assign the teacher to an existing school (or create a new school) and send their Google sign-in invite.
            </p>
          </div>
          {pastRequests.length > 0 && (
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
        </div>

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
      </div>

      {/* Help, Feature Recommendations & Bug Reports Inbox */}
      <div id="admin-feedback-inbox">
        <FeedbackInbox
          brandColor="#0f4c81"
          demoMode={demoMode}
          onOpenCountChange={setOpenFeedbackCount}
        />
      </div>

      {/* Create New School Account */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          Create New School Account
        </h3>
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

      {/* All School Accounts */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            All School Accounts ({filteredWorkspaces.length})
          </h3>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search school, teacher email, or join code..."
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-64"
          />
        </div>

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
                      const pName =
                        ws.pendingTeacherNames?.[emailMapKey(pEmail)] || "";
                      const inviteKey = `${pEmail}:${ws.name}`;
                      const isSending = sendingInviteKey === inviteKey;

                      return (
                        <div
                          key={pEmail}
                          className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-amber-900">
                              {pName ? `${pName} (${pEmail})` : pEmail}
                            </span>{" "}
                            <span className="text-[10px] text-amber-700">
                              (Invited — will auto-link on first Google sign-in)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() =>
                                triggerInviteEmail({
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
      </div>

      {/* Global User Directory */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Registered Users Directory ({users.length})
          </h3>
          <p className="text-xs text-slate-500">
            Users appear automatically after their first Google sign-in. Reassign schools or disable/re-enable accounts below.
          </p>
        </div>

        {users.length === 0 ? (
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
        )}
      </div>
    </div>
  );
}
