import { useEffect, useMemo, useState } from "react";
import {
  adminAddTeacherToWorkspace,
  adminCreateWorkspace,
  adminDeleteWorkspace,
  adminMoveTeacherToSchool,
  adminRemoveTeacherFromWorkspace,
  adminToggleDisableUser,
  adminToggleSuspendTeacher,
  subscribeAllUsers,
  subscribeAllWorkspaces,
} from "../lib/dataStore";
import { isSuperAdminEmail } from "../lib/defaults";

export default function SuperAdminPanel({
  currentUser,
  activeWorkspaceId,
  onSelectWorkspace,
  demoMode = false,
}) {
  const [workspaces, setWorkspaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  // Create Workspace form
  const [newWsName, setNewWsName] = useState("");
  const [newWsSchool, setNewWsSchool] = useState("Menifee Union School District");
  const [newWsEmail, setNewWsEmail] = useState("");
  const [creatingWs, setCreatingWs] = useState(false);

  // Per-workspace "Add Teacher by Email" input drafts & user school move drafts
  const [addEmailDrafts, setAddEmailDrafts] = useState({});
  const [userSchoolDrafts, setUserSchoolDrafts] = useState({});
  const [movingKey, setMovingKey] = useState("");

  useEffect(() => {
    const unsubWs = subscribeAllWorkspaces(setWorkspaces, demoMode);
    const unsubUsers = subscribeAllUsers(setUsers, demoMode);
    return () => {
      unsubWs();
      unsubUsers();
    };
  }, [demoMode]);

  const filteredWorkspaces = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspaces;
    return workspaces.filter((ws) => {
      const emails = Object.values(ws.teacherEmails || {}).join(" ");
      const pending = (ws.pendingTeacherEmails || []).join(" ");
      const hay = `${ws.name || ""} ${ws.schoolName || ""} ${
        ws.joinCode || ""
      } ${emails} ${pending}`.toLowerCase();
      return hay.includes(q);
    });
  }, [workspaces, search]);

  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    setStatusMsg("");
    try {
      const created = await adminCreateWorkspace(
        {
          name: newWsName.trim(),
          schoolName: newWsSchool.trim(),
          teacherEmail: newWsEmail.trim(),
          adminUid: currentUser?.uid || "demo-admin",
        },
        demoMode
      );
      setNewWsName("");
      setNewWsEmail("");
      setStatusMsg(`Created workspace "${created.name}".`);
    } catch (err) {
      alert("Could not create workspace: " + err.message);
    } finally {
      setCreatingWs(false);
    }
  };

  const handleAddTeacher = async (e, wsId) => {
    e.preventDefault();
    const rawEmail = (addEmailDrafts[wsId] || "").trim();
    if (!rawEmail) return;
    setStatusMsg("");
    try {
      await adminAddTeacherToWorkspace(wsId, rawEmail, users, demoMode);
      setAddEmailDrafts((prev) => ({ ...prev, [wsId]: "" }));
      setStatusMsg(`Added ${rawEmail} to workspace.`);
    } catch (err) {
      alert("Could not add teacher: " + err.message);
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
            Super Admin Database Console • ddprophoto@gmail.com
          </span>
          <h2 className="text-lg font-extrabold mt-0.5">
            School Accounts &amp; Teacher Management
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Create school accounts, assign multiple PE teachers to each school so they can manage their own rosters and share students, or open any school account to support teachers directly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="bg-white/10 rounded-xl px-3.5 py-2 text-left">
            <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
              Email Signup Invite Code
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-mono font-extrabold text-sm">
                {(
                  import.meta.env?.VITE_TEACHER_INVITE_CODE || "MENIFEE-FIT-2026"
                )
                  .trim()
                  .toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => {
                  const code = (
                    import.meta.env?.VITE_TEACHER_INVITE_CODE ||
                    "MENIFEE-FIT-2026"
                  )
                    .trim()
                    .toUpperCase();
                  navigator.clipboard.writeText(code);
                  setStatusMsg(`Copied signup invite code: ${code}`);
                }}
                className="text-[10px] bg-white/15 hover:bg-white/25 px-2 py-0.5 rounded font-bold"
              >
                Copy
              </button>
            </div>
          </div>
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
          {statusMsg}
        </div>
      )}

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
              onChange={(e) => {
                setNewWsName(e.target.value);
                setNewWsSchool(e.target.value);
              }}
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
              First Teacher Email (Optional)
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
                        {ws.schoolName || "No school set"} • Join Code:{" "}
                        <span className="font-mono font-bold text-slate-700">
                          {ws.joinCode || "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectWorkspace(ws)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
                    >
                      {isOpen ? "Go to Workspace" : "Open & Support Workspace"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          confirm(
                            `Delete workspace "${ws.name}"? This removes the workspace entry from the database.`
                          )
                        ) {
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
                    {pendingEmails.length} pending)
                  </div>

                  <div className="space-y-1.5">
                    {teacherUids.map((uid) => {
                      const label =
                        ws.teacherEmails?.[uid] ||
                        users.find((u) => u.uid === uid)?.email ||
                        uid;
                      const isSuspended = suspendedUids.includes(uid);
                      const isSelfAdmin = isSuperAdminEmail(label);

                      return (
                        <div
                          key={uid}
                          className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-800">
                              {label}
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
                          {!isSelfAdmin && (
                            <div className="flex flex-wrap items-center gap-2">
                              {workspaces.length > 1 && (
                                <select
                                  aria-label={`Move ${label} to another school`}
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
                                      `Remove ${label} from "${ws.name}"?`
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

                    {pendingEmails.map((pEmail) => (
                      <div
                        key={pEmail}
                        className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-amber-900">
                            {pEmail}
                          </span>{" "}
                          <span className="text-[10px] text-amber-700">
                            (Pre-assigned — will auto-link on first sign-in)
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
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
                    ))}
                  </div>

                  {/* Add Teacher to Workspace */}
                  <form
                    onSubmit={(e) => handleAddTeacher(e, ws.id)}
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
                      placeholder="Add teacher email to this workspace..."
                      className="flex-1 min-w-[200px] border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      + Add User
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
            Disable or re-enable any user account across Menifee-Fit.
          </p>
        </div>

        {users.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Users will appear here automatically as teachers sign in.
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
