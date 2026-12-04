import { useEffect, useMemo, useState } from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import { auth, isFirebaseConfigured } from "./lib/firebase";
import {
  ensureTeacherWorkspace,
  joinWorkspaceByCode,
  resetDemoState,
  subscribeActivities,
  subscribeSchoolYears,
  subscribeStudents,
  subscribeWorkspace,
  updateWorkspace,
  upsertUserRecord,
} from "./lib/dataStore";
import {
  THEME_PRESETS,
  isSuperAdminEmail,
  resizeLogoFileToDataUrl,
} from "./lib/defaults";
import { getTeacherLabel } from "./lib/schoolHelpers";
import OfflineSyncBadge from "./components/OfflineSyncBadge";
import ActivitiesHub from "./components/ActivitiesHub";
import PeriodRosterManager from "./components/PeriodRosterManager";
import ExercisesAndYearsManager from "./components/ExercisesAndYearsManager";
import ReportsView from "./components/ReportsView";
import SuperAdminPanel from "./components/SuperAdminPanel";
import BatchReportViewer from "./components/BatchReportViewer";

const TEACHER_INVITE_CODE = (
  import.meta.env?.VITE_TEACHER_INVITE_CODE || "MENIFEE-FIT-2026"
)
  .trim()
  .toUpperCase();

function parseReportQueryParam() {
  const raw = new URLSearchParams(window.location.search).get("report") || "";
  const idx = raw.indexOf(":");
  if (idx <= 0) return null;
  const workspaceId = raw.slice(0, idx).trim();
  const batchId = raw.slice(idx + 1).trim();
  if (!workspaceId || !batchId) return null;
  return { workspaceId, batchId };
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [demoMode, setDemoMode] = useState(false);
  const [accountBlockedError, setAccountBlockedError] = useState("");
  const [reportLinkTarget, setReportLinkTarget] = useState(() =>
    parseReportQueryParam()
  );

  // Auth form state
  const [authMode, setAuthMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [gateJoinCode, setGateJoinCode] = useState("");
  const [gateError, setGateError] = useState("");
  const [gateJoining, setGateJoining] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Workspace, School Years, Students & Activities
  const [ownWorkspaceId, setOwnWorkspaceId] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [schoolYears, setSchoolYears] = useState([]);
  const [activeYearId, setActiveYearId] = useState("");
  const [students, setStudents] = useState([]);
  const [activities, setActivities] = useState([]);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState("activities"); // activities | rosters | setup | reports | admin
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNameDraft, setSettingsNameDraft] = useState("");
  const [settingsSchoolDraft, setSettingsSchoolDraft] = useState("");
  const [settingsTeacherNameDraft, setSettingsTeacherNameDraft] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState("");

  const isSuperAdmin = useMemo(() => {
    if (demoMode) return true;
    return isSuperAdminEmail(user?.email);
  }, [user?.email, demoMode]);

  const isSupportingOtherWorkspace = Boolean(
    isSuperAdmin && workspace?.id && ownWorkspaceId && workspace.id !== ownWorkspaceId
  );

const REDIRECT_PENDING_KEY = "menifee_google_redirect_pending";

  // Listen to Firebase auth & handle Google redirect sign-in result when configured
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    const hadPendingRedirect =
      sessionStorage.getItem(REDIRECT_PENDING_KEY) === "1";
    if (hadPendingRedirect) {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      getRedirectResult(auth).catch((err) => {
        if (err?.code && err.code !== "auth/popup-closed-by-user") {
          setAuthError(
            err.code === "auth/internal-error"
              ? "Firefox on iPhone is blocking Google Sign-In via Enhanced Tracking Protection (shield icon in the address bar). Turn off Tracking Protection for this site, open in Safari, or sign in with Email & Password below."
              : err.message
          );
        }
      });
    }

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Load / create teacher workspace on login or demo mode
  useEffect(() => {
    let active = true;
    async function load() {
      setAccountBlockedError("");
      if (!demoMode && !user) {
        setWorkspace(null);
        setOwnWorkspaceId("");
        setSchoolYears([]);
        setStudents([]);
        setActivities([]);
        return;
      }
      setWorkspaceLoading(true);
      try {
        if (!demoMode && user) {
          const { disabled } = await upsertUserRecord(user, false);
          if (disabled) {
            if (active) {
              setAccountBlockedError(
                "Your Menifee-Fit account has been disabled by the administrator (ddprophoto@gmail.com)."
              );
              setWorkspace(null);
            }
            return;
          }
        }
        const ws = await ensureTeacherWorkspace(user, demoMode);
        if (active) {
          setWorkspace(ws);
          setOwnWorkspaceId(ws?.id || "");
        }
      } catch (err) {
        console.error("Failed loading workspace:", err);
        if (active) {
          setAccountBlockedError(err.message || "Could not load workspace.");
        }
      } finally {
        if (active) setWorkspaceLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, demoMode]);

  // Subscribe to workspace doc updates
  useEffect(() => {
    if (!workspace?.id) return;
    return subscribeWorkspace(
      workspace.id,
      (updated) => setWorkspace(updated),
      demoMode
    );
  }, [workspace?.id, demoMode]);

  // Subscribe to School Years
  useEffect(() => {
    if (!workspace?.id) return;
    return subscribeSchoolYears(
      workspace.id,
      (years) => {
        setSchoolYears(years);
        setActiveYearId((prev) => {
          if (prev && years.some((y) => y.id === prev)) return prev;
          const firstActive = years.find((y) => !y.archived) || years[0];
          return firstActive?.id || "";
        });
      },
      demoMode
    );
  }, [workspace?.id, demoMode]);

  // Subscribe to Students & Activities for active School Year
  useEffect(() => {
    if (!workspace?.id || !activeYearId) {
      setStudents([]);
      setActivities([]);
      return;
    }
    const unsubStudents = subscribeStudents(
      workspace.id,
      activeYearId,
      setStudents,
      demoMode
    );
    const unsubActivities = subscribeActivities(
      workspace.id,
      activeYearId,
      setActivities,
      demoMode
    );
    return () => {
      unsubStudents();
      unsubActivities();
    };
  }, [workspace?.id, activeYearId, demoMode]);

  const activeYear = useMemo(
    () => schoolYears.find((y) => y.id === activeYearId) || null,
    [schoolYears, activeYearId]
  );

  const brandColor = workspace?.themeColor || "#0f4c81";
  const activeLogoUrl = workspace?.logoDataUrl || "";
  const currentTeacherUid = demoMode ? "demo-admin" : user?.uid || "";
  const currentTeacherName = getTeacherLabel(
    workspace,
    currentTeacherUid,
    user?.displayName || ""
  );

  // Auth handlers
  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthMessage("");
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    // Firefox on iOS (FxiOS), iOS Chrome (CriOS), and iOS standalone PWAs block cross-origin auth popups
    const ua = navigator.userAgent || "";
    const isIosThirdPartyOrStandalone =
      /FxiOS|CriOS|EdgiOS/i.test(ua) ||
      Boolean(window.navigator?.standalone);

    if (isIosThirdPartyOrStandalone) {
      try {
        sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
        await signInWithRedirect(auth, provider);
        return;
      } catch (redirectErr) {
        sessionStorage.removeItem(REDIRECT_PENDING_KEY);
        setAuthError(
          redirectErr?.code === "auth/internal-error"
            ? "Firefox on iPhone is blocking Google Sign-In via Enhanced Tracking Protection (tap the shield icon in the address bar to allow this site), or open in Safari / sign in with Email & Password below."
            : redirectErr.message
        );
        return;
      }
    }

    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const shouldFallbackToRedirect = [
        "auth/internal-error",
        "auth/popup-blocked",
        "auth/operation-not-supported-in-this-environment",
        "auth/web-storage-unsupported",
        "auth/cancelled-popup-request",
      ].includes(err?.code);

      if (shouldFallbackToRedirect) {
        try {
          sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          sessionStorage.removeItem(REDIRECT_PENDING_KEY);
          setAuthError(
            redirectErr?.code === "auth/internal-error"
              ? "Google Sign-In was blocked by browser tracking protection (tap the shield icon in Firefox), or use Safari / Email & Password below."
              : redirectErr.message
          );
          return;
        }
      }
      setAuthError(err.message);
    }
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthMessage("");
    setAuthSubmitting(true);
    try {
      if (authMode === "signup") {
        if (inviteCodeInput.trim().toUpperCase() !== TEACHER_INVITE_CODE) {
          setAuthError(
            "A valid Invitation / Access Code is required to create a Menifee-Fit account."
          );
          setAuthSubmitting(false);
          return;
        }
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      const msg =
        err.code === "auth/invalid-credential"
          ? "Invalid email or password."
          : err.code === "auth/email-already-in-use"
          ? "An account with this email already exists. Switch to Sign In."
          : err.code === "auth/weak-password"
          ? "Password must be at least 6 characters."
          : err.message;
      setAuthError(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError("");
    setAuthMessage("");
    if (!email.trim()) {
      setAuthError("Enter your email address first to reset your password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthMessage("Password reset email sent. Check your inbox.");
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleSignOut = async () => {
    setAccountBlockedError("");
    if (demoMode) {
      setDemoMode(false);
      setWorkspace(null);
      return;
    }
    if (auth) await signOut(auth);
  };

  const openSettings = () => {
    setSettingsNameDraft(workspace?.name || "");
    setSettingsSchoolDraft(workspace?.schoolName || "");
    setSettingsTeacherNameDraft(currentTeacherName || "");
    setJoinCodeInput("");
    setSettingsStatus("");
    setSettingsOpen(true);
  };

  const hasUnsavedSettings = () => {
    if (!workspace?.id) return false;
    const cleanName = settingsNameDraft.trim() || workspace.name || "";
    const cleanSchool = settingsSchoolDraft.trim();
    const cleanTeacher = settingsTeacherNameDraft.trim();
    const savedName = workspace.name || "";
    const savedSchool = workspace.schoolName || "";
    const savedTeacher = currentTeacherName || "";
    return (
      cleanName !== savedName ||
      cleanSchool !== savedSchool ||
      (Boolean(currentTeacherUid) &&
        Boolean(cleanTeacher) &&
        cleanTeacher !== savedTeacher)
    );
  };

  const persistSettings = async () => {
    if (!workspace?.id) return;
    const cleanTeacherName = settingsTeacherNameDraft.trim();
    const patch = {
      name: settingsNameDraft.trim() || workspace.name,
      schoolName: settingsSchoolDraft.trim(),
    };
    if (currentTeacherUid && cleanTeacherName) {
      if (demoMode) {
        patch.teacherNames = {
          ...workspace.teacherNames,
          [currentTeacherUid]: cleanTeacherName,
        };
      } else {
        patch[`teacherNames.${currentTeacherUid}`] = cleanTeacherName;
      }
    }
    await updateWorkspace(workspace.id, patch, demoMode);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await persistSettings();
    setSettingsStatus("School & teacher settings saved.");
  };

  const handleCloseSettings = async () => {
    if (hasUnsavedSettings()) {
      try {
        await persistSettings();
      } catch (err) {
        console.error("Failed auto-saving settings on close:", err);
      }
    }
    setSettingsOpen(false);
  };

  const handleLogoFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !workspace?.id) return;
    if (!file.type.startsWith("image/")) {
      alert("Please choose a valid image file (PNG, JPG, WebP, or SVG).");
      return;
    }
    setUploadingLogo(true);
    setSettingsStatus("");
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file, 280);
      await updateWorkspace(workspace.id, { logoDataUrl: dataUrl }, demoMode);
      setSettingsStatus("Logo uploaded! It now appears in the top-left header and on all reports.");
    } catch (err) {
      alert("Could not upload logo: " + err.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!workspace?.id) return;
    if (!confirm("Remove the uploaded logo?")) return;
    await updateWorkspace(workspace.id, { logoDataUrl: "" }, demoMode);
    setSettingsStatus("Logo removed.");
  };

  const handleJoinCoTeacherWorkspace = async (e) => {
    e.preventDefault();
    setSettingsStatus("");
    try {
      const joined = await joinWorkspaceByCode(user, joinCodeInput, demoMode);
      setWorkspace(joined);
      setActiveYearId("");
      setSettingsStatus(`Joined workspace "${joined.name}"!`);
      setJoinCodeInput("");
    } catch (err) {
      setSettingsStatus(err.message);
    }
  };

  const clearReportLinkParam = () => {
    setReportLinkTarget(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("report");
    window.history.replaceState({}, "", url.toString());
  };

  const handleGateJoinSchool = async (e) => {
    e.preventDefault();
    setGateError("");
    setGateJoining(true);
    try {
      const joined = await joinWorkspaceByCode(user, gateJoinCode, demoMode);
      setWorkspace(joined);
      setOwnWorkspaceId(joined.id);
      setGateJoinCode("");
    } catch (err) {
      setGateError(err.message);
    } finally {
      setGateJoining(false);
    }
  };

  // Loading Screen
  if (authLoading || workspaceLoading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 px-6 py-5 text-sm font-semibold text-slate-700">
          Loading Menifee-Fit...
        </div>
      </div>
    );
  }

  // Disabled / Suspended Account Screen
  if (accountBlockedError && user) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-red-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-red-700">Access Restricted</h2>
          <p className="text-xs text-slate-700">{accountBlockedError}</p>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // Unauthenticated / Setup Landing Screen
  if (!user && !demoMode) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
          <div
            className="p-6 text-white space-y-1.5"
            style={{ backgroundColor: "#0f4c81" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                PE &amp; FitnessGram PWA
              </span>
              <OfflineSyncBadge demoMode={!isFirebaseConfigured} />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Menifee-Fit
            </h1>
            <p className="text-xs text-sky-100">
              Offline-ready PE roster, stopwatch timer, and FitnessGram data tracker for Periods 1–6.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {reportLinkTarget && (
              <div className="text-xs bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-3">
                Sign in with your teacher account (or Super Admin) to open the shared batch progress report link.
              </div>
            )}

            {!isFirebaseConfigured ? (
              <div className="space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                  <h2 className="text-sm font-bold text-amber-900">
                    Firebase Not Configured Yet
                  </h2>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Add your Firebase Web App keys to{" "}
                    <code className="bg-amber-100 px-1 rounded">.env.local</code>{" "}
                    (see <code className="bg-amber-100 px-1 rounded">SETUP_GUIDE.md</code>) to enable Google / Email sign-in, Super Admin access, and cloud sync.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setDemoMode(true)}
                  className="w-full py-3 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm shadow-sm transition"
                >
                  Launch Local Offline Demo Mode
                </button>
                <p className="text-[11px] text-center text-slate-500">
                  Demo mode includes Super Admin preview, logo upload, sample rosters, class summaries, and batch progress reports stored in your browser.
                </p>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm shadow-xs transition flex items-center justify-center gap-2"
                >
                  Sign in with Google
                </button>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="px-3 text-xs text-slate-400 font-medium">
                    or email &amp; password
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teacher Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="teacher@menifeeusd.org"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                    />
                  </div>

                  {authMode === "signup" && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Invitation / Access Code *
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        placeholder="Enter invitation code from administrator"
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm uppercase font-mono"
                      />
                    </div>
                  )}

                  {authError && (
                    <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg p-2.5">
                      {authError}
                    </div>
                  )}
                  {authMessage && (
                    <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg p-2.5">
                      {authMessage}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="w-full py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm disabled:opacity-50"
                  >
                    {authSubmitting
                      ? "Please wait..."
                      : authMode === "signup"
                      ? "Create Teacher Account"
                      : "Sign In"}
                  </button>
                </form>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode((m) => (m === "signin" ? "signup" : "signin"));
                      setAuthError("");
                      setAuthMessage("");
                    }}
                    className="text-sky-700 hover:underline font-semibold"
                  >
                    {authMode === "signin"
                      ? "Need an account? Sign Up"
                      : "Already have an account? Sign In"}
                  </button>
                  {authMode === "signin" && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-slate-500 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Invite-Only Gate: signed-in user who is NOT assigned to any school and NOT Super Admin
  if (user && !demoMode && !workspace && !isSuperAdmin) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
          <div
            className="p-6 text-white space-y-1"
            style={{ backgroundColor: "#0f4c81" }}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
              Invitation Only
            </span>
            <h1 className="text-xl font-extrabold">Menifee-Fit</h1>
            <p className="text-xs text-sky-100">
              Signed in as {user.email}
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 leading-relaxed">
              <strong>Menifee-Fit is by invitation only.</strong> Your email is not currently assigned to a school account. Enter your 6-character <strong>School Join Code</strong> below, or ask your administrator (<strong>ddprophoto@gmail.com</strong>) to add your email to your school.
            </div>

            <form onSubmit={handleGateJoinSchool} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Character School Join Code
                </label>
                <input
                  type="text"
                  required
                  value={gateJoinCode}
                  onChange={(e) => setGateJoinCode(e.target.value)}
                  placeholder="e.g., MVMS26"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-mono uppercase tracking-wider"
                />
              </div>

              {gateError && (
                <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg p-2.5">
                  {gateError}
                </div>
              )}

              <button
                type="submit"
                disabled={gateJoining}
                className="w-full py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white font-bold text-sm"
              >
                {gateJoining ? "Verifying Code..." : "Join School"}
              </button>
            </form>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If user opened a shareable Batch Report Link (?report=workspaceId:batchId)
  if (reportLinkTarget) {
    return (
      <BatchReportViewer
        workspaceId={reportLinkTarget.workspaceId}
        batchId={reportLinkTarget.batchId}
        onClose={clearReportLinkParam}
        demoMode={demoMode}
      />
    );
  }

  const navTabs = [
    { id: "activities", label: "Activities & Timer" },
    { id: "rosters", label: "Rosters (Periods 1–6)" },
    { id: "setup", label: "Exercises & School Years" },
    { id: "reports", label: "Reports & Progress" },
    ...(isSuperAdmin ? [{ id: "admin", label: "Super Admin" }] : []),
  ];

  const activeTabLabel =
    navTabs.find((t) => t.id === activeTab)?.label || "Menifee-Fit";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Super Admin Support Banner when viewing another teacher's workspace */}
      {isSupportingOtherWorkspace && (
        <div className="bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 no-print">
          <span className="truncate">
            Super Admin Support: &ldquo;{workspace?.name}&rdquo;
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveTab("admin");
              setMobileMenuOpen(false);
            }}
            className="bg-slate-950 text-white px-2.5 py-0.5 rounded-lg text-[11px] font-bold hover:bg-slate-800 shrink-0"
          >
            Switch / Admin
          </button>
        </div>
      )}

      {/* Top App Header: Compact Hamburger Bar on Phone/iPad (< xl), Full Bar on Desktop (xl+) */}
      <header
        className="text-white shadow-md no-print"
        style={{ backgroundColor: brandColor }}
      >
        <div className="max-w-7xl mx-auto px-3 py-1.5 xl:py-2.5">
          {/* Mobile & iPad Compact Single-Row Bar (< xl) */}
          <div className="flex xl:hidden items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {activeLogoUrl && (
                <img
                  src={activeLogoUrl}
                  alt={`${workspace?.schoolName || workspace?.name || "School"} logo`}
                  className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 border border-white/30 shrink-0"
                />
              )}
              <span className="text-base font-extrabold tracking-tight shrink-0">
                Menifee-Fit
              </span>
              <span className="text-[11px] font-semibold bg-white/15 px-2 py-0.5 rounded-full truncate">
                {activeTabLabel}
              </span>
              <div className="hidden sm:block shrink-0">
                <OfflineSyncBadge demoMode={demoMode} />
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="sm:hidden">
                <OfflineSyncBadge demoMode={demoMode} />
              </div>
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="p-2 rounded-lg bg-white/15 hover:bg-white/25 transition"
              >
                {mobileMenuOpen ? (
                  <svg
                    className="w-5 h-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                ) : (
                  <svg
                    className="w-5 h-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <line x1="4" y1="6" x2="20" y2="6" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="18" x2="20" y2="18" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Mobile & iPad Collapsible Hamburger Dropdown (< xl) */}
          {mobileMenuOpen && (
            <div className="xl:hidden mt-2 pt-2.5 pb-1.5 border-t border-white/20 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/85">
                <div className="truncate">
                  <span className="font-bold text-white">
                    {workspace?.name || "PE Classes"}
                  </span>
                  {workspace?.schoolName ? ` • ${workspace.schoolName}` : ""}
                </div>
                {isSuperAdmin && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-slate-950">
                    Super Admin
                  </span>
                )}
              </div>

              <nav className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {navTabs.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`px-3 py-2 rounded-xl text-left text-xs font-bold transition ${
                        isActive
                          ? "bg-white text-slate-900 shadow-xs"
                          : tab.id === "admin"
                          ? "bg-amber-300/20 text-amber-200 hover:bg-amber-300/30"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </nav>

              <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/15">
                <div className="flex items-center gap-1.5 bg-white/15 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-white/80">
                    Year:
                  </span>
                  <select
                    aria-label="Select School Year"
                    value={activeYearId}
                    onChange={(e) => {
                      setActiveYearId(e.target.value);
                      setMobileMenuOpen(false);
                    }}
                    className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer"
                  >
                    {schoolYears.map((yr) => (
                      <option
                        key={yr.id}
                        value={yr.id}
                        className="text-slate-900"
                      >
                        {yr.label}
                        {yr.archived ? " (Historical)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openSettings();
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition"
                >
                  Logo &amp; Settings
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-black/25 hover:bg-black/35 transition ml-auto"
                >
                  {demoMode ? "Exit Demo" : "Sign Out"}
                </button>
              </div>
            </div>
          )}

          {/* Full Desktop Header (xl+) */}
          <div className="hidden xl:block space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Top-Left Branding with Uploaded Teacher Logo */}
              <div className="flex items-center gap-3">
                {activeLogoUrl && (
                  <img
                    src={activeLogoUrl}
                    alt={`${workspace?.schoolName || workspace?.name || "School"} logo`}
                    className="w-11 h-11 rounded-xl object-contain bg-white p-1 border border-white/30 shadow-sm shrink-0"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-extrabold tracking-tight">
                      Menifee-Fit
                    </h1>
                    <OfflineSyncBadge demoMode={demoMode} />
                    {isSuperAdmin && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-slate-950">
                        Super Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/80">
                    {workspace?.name || "PE Classes"}
                    {workspace?.schoolName ? ` • ${workspace.schoolName}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* School Year Quick Switcher */}
                <div className="flex items-center gap-1.5 bg-white/15 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-white/80">
                    Year:
                  </span>
                  <select
                    aria-label="Select School Year"
                    value={activeYearId}
                    onChange={(e) => setActiveYearId(e.target.value)}
                    className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer"
                  >
                    {schoolYears.map((yr) => (
                      <option
                        key={yr.id}
                        value={yr.id}
                        className="text-slate-900"
                      >
                        {yr.label}
                        {yr.archived ? " (Historical)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openSettings}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition"
                >
                  Logo &amp; Settings
                </button>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 transition"
                >
                  {demoMode ? "Exit Demo" : "Sign Out"}
                </button>
              </div>
            </div>

            {/* Primary Navigation Tabs */}
            <nav className="flex flex-wrap gap-1.5 pt-1">
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-bold transition ${
                      isActive
                        ? "bg-white text-slate-900 shadow-xs"
                        : tab.id === "admin"
                        ? "bg-amber-300/20 text-amber-200 hover:bg-amber-300/30"
                        : "text-white/85 hover:bg-white/15"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 py-3">
        {activeYear?.archived && activeTab !== "admin" && (
          <div className="mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              Viewing historical school year <strong>{activeYear.label}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("setup")}
              className="font-bold underline"
            >
              Manage School Years
            </button>
          </div>
        )}

        {activeTab === "activities" && (
          <ActivitiesHub
            workspace={workspace}
            activeYear={activeYear}
            students={students}
            activities={activities}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
            onGoToRosters={() => setActiveTab("rosters")}
            currentTeacherUid={currentTeacherUid}
            currentTeacherName={currentTeacherName}
            demoMode={demoMode}
          />
        )}

        {activeTab === "rosters" && (
          <PeriodRosterManager
            workspace={workspace}
            workspaceId={workspace?.id}
            activeYear={activeYear}
            students={students}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
            currentTeacherUid={currentTeacherUid}
            currentTeacherName={currentTeacherName}
            demoMode={demoMode}
          />
        )}

        {activeTab === "setup" && (
          <ExercisesAndYearsManager
            workspace={workspace}
            schoolYears={schoolYears}
            activeYearId={activeYearId}
            onSelectYear={setActiveYearId}
            demoMode={demoMode}
          />
        )}

        {activeTab === "reports" && (
          <ReportsView
            user={user}
            workspace={workspace}
            schoolYears={schoolYears}
            activeYear={activeYear}
            students={students}
            activities={activities}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
            currentTeacherUid={currentTeacherUid}
            demoMode={demoMode}
          />
        )}

        {activeTab === "admin" && isSuperAdmin && (
          <SuperAdminPanel
            currentUser={user}
            activeWorkspaceId={workspace?.id}
            onSelectWorkspace={(ws) => {
              setWorkspace(ws);
              setActiveYearId("");
              setActiveTab("activities");
            }}
            demoMode={demoMode}
          />
        )}
      </main>

      {/* Workspace Branding, Logo & Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between sticky top-0 bg-white pb-2 border-b border-slate-100 -mx-5 px-5 -mt-1 pt-1 z-10">
              <h2 className="text-base font-bold text-slate-900">
                Branding, Logo &amp; Settings
              </h2>
              <button
                type="button"
                onClick={handleCloseSettings}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition"
              >
                Close
              </button>
            </div>

            {settingsStatus && (
              <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                ✓ {settingsStatus}
              </div>
            )}

            {/* School / Department Logo Upload */}
            <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">
                School / PE Department Logo
              </div>
              <p className="text-[11px] text-slate-500">
                Displays in the top-left header and at the top of every Class Summary and Student Progress Report (works offline too).
              </p>
              <div className="flex items-center gap-3">
                {activeLogoUrl ? (
                  <img
                    src={activeLogoUrl}
                    alt="Uploaded logo"
                    className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center text-[10px] text-slate-400 text-center p-1 shrink-0">
                    No Logo
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold">
                    {uploadingLogo
                      ? "Uploading..."
                      : activeLogoUrl
                      ? "Replace Logo"
                      : "Upload Logo"}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingLogo}
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                  </label>
                  {activeLogoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold hover:bg-red-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Teacher Display Name
                </label>
                <input
                  type="text"
                  value={settingsTeacherNameDraft}
                  onChange={(e) => setSettingsTeacherNameDraft(e.target.value)}
                  placeholder="e.g., Coach Cross"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  School Account Name
                </label>
                <input
                  type="text"
                  value={settingsNameDraft}
                  onChange={(e) => setSettingsNameDraft(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  School / District Header Subtitle
                </label>
                <input
                  type="text"
                  value={settingsSchoolDraft}
                  onChange={(e) => setSettingsSchoolDraft(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Theme Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() =>
                        updateWorkspace(
                          workspace.id,
                          { themeColor: preset.hex },
                          demoMode
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white border-2 ${
                        brandColor === preset.hex
                          ? "border-slate-900"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm"
              >
                Save Settings
              </button>
            </form>

            {/* School Account Join Code */}
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                School Account Join Code (Add PE Teachers to This School)
              </div>
              <div className="flex items-center justify-between bg-slate-100 rounded-xl px-3 py-2">
                <span className="font-mono font-bold text-sm tracking-wider text-slate-900">
                  {workspace?.joinCode || "—"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(workspace?.joinCode || "");
                    setSettingsStatus("Copied school account join code!");
                  }}
                  className="text-xs text-sky-700 font-bold hover:underline"
                >
                  Copy Code
                </button>
              </div>

              {!demoMode && (
                <form
                  onSubmit={handleJoinCoTeacherWorkspace}
                  className="flex gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Join a school using its 6-char code"
                    className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs uppercase font-mono"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                  >
                    Join
                  </button>
                </form>
              )}

              {demoMode && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      confirm("Reset local demo data back to sample students?")
                    ) {
                      resetDemoState();
                      setSettingsStatus("Demo data reset.");
                    }
                  }}
                  className="w-full mt-2 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold"
                >
                  Reset Local Demo Data
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
