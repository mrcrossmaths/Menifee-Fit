import { useEffect, useMemo, useState } from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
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
} from "./lib/dataStore";
import { THEME_PRESETS } from "./lib/defaults";
import OfflineSyncBadge from "./components/OfflineSyncBadge";
import ActivitiesHub from "./components/ActivitiesHub";
import PeriodRosterManager from "./components/PeriodRosterManager";
import ExercisesAndYearsManager from "./components/ExercisesAndYearsManager";
import ReportsView from "./components/ReportsView";

const TEACHER_INVITE_CODE = (
  import.meta.env?.VITE_TEACHER_INVITE_CODE || ""
)
  .trim()
  .toUpperCase();

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [demoMode, setDemoMode] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Workspace, School Years, Students & Activities
  const [workspace, setWorkspace] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [schoolYears, setSchoolYears] = useState([]);
  const [activeYearId, setActiveYearId] = useState("");
  const [students, setStudents] = useState([]);
  const [activities, setActivities] = useState([]);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState("activities"); // activities | rosters | setup | reports
  const [selectedPeriod, setSelectedPeriod] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNameDraft, setSettingsNameDraft] = useState("");
  const [settingsSchoolDraft, setSettingsSchoolDraft] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [settingsStatus, setSettingsStatus] = useState("");

  // Listen to Firebase auth when configured
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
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
      if (!demoMode && !user) {
        setWorkspace(null);
        setSchoolYears([]);
        setStudents([]);
        setActivities([]);
        return;
      }
      setWorkspaceLoading(true);
      try {
        const ws = await ensureTeacherWorkspace(user, demoMode);
        if (active) setWorkspace(ws);
      } catch (err) {
        console.error("Failed loading workspace:", err);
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

  // Auth handlers
  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthMessage("");
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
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
        if (
          TEACHER_INVITE_CODE &&
          inviteCodeInput.trim().toUpperCase() !== TEACHER_INVITE_CODE
        ) {
          setAuthError("Enter the valid Teacher Invite Code to register.");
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
    setJoinCodeInput("");
    setSettingsStatus("");
    setSettingsOpen(true);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!workspace?.id) return;
    await updateWorkspace(
      workspace.id,
      {
        name: settingsNameDraft.trim() || workspace.name,
        schoolName: settingsSchoolDraft.trim(),
      },
      demoMode
    );
    setSettingsStatus("Workspace settings saved.");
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
            {!isFirebaseConfigured ? (
              <div className="space-y-4">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
                  <h2 className="text-sm font-bold text-amber-900">
                    Firebase Not Configured Yet
                  </h2>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Add your Firebase Web App keys to{" "}
                    <code className="bg-amber-100 px-1 rounded">.env.local</code>{" "}
                    (see <code className="bg-amber-100 px-1 rounded">SETUP_GUIDE.md</code>) to enable Google / Email sign-in and cloud sync across devices.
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
                  Demo mode saves all rosters, school years, and FitnessGram scores directly in your browser so you can test every feature right away.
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

                  {authMode === "signup" && TEACHER_INVITE_CODE && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        District Teacher Invite Code
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        placeholder="Enter invite code"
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

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Top App Header */}
      <header
        className="text-white shadow-md no-print"
        style={{ backgroundColor: brandColor }}
      >
        <div className="max-w-6xl mx-auto px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-extrabold tracking-tight">
                  Menifee-Fit
                </h1>
                <OfflineSyncBadge demoMode={demoMode} />
              </div>
              <p className="text-xs text-white/80">
                {workspace?.name || "PE Classes"}
                {workspace?.schoolName ? ` • ${workspace.schoolName}` : ""}
              </p>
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
                Settings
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
            {[
              { id: "activities", label: "Activities & Timer" },
              { id: "rosters", label: "Rosters (Periods 1–6)" },
              { id: "setup", label: "Exercises & School Years" },
              { id: "reports", label: "Reports & History" },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
                    isActive
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-white/85 hover:bg-white/15"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5">
        {activeYear?.archived && (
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
            demoMode={demoMode}
          />
        )}

        {activeTab === "rosters" && (
          <PeriodRosterManager
            workspaceId={workspace?.id}
            activeYear={activeYear}
            students={students}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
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
            workspace={workspace}
            schoolYears={schoolYears}
            activeYear={activeYear}
            students={students}
            activities={activities}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
            demoMode={demoMode}
          />
        )}
      </main>

      {/* Workspace Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                PE Workspace Settings
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Teacher / Workspace Name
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
                  School / District Name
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

            {/* Co-Teacher Sharing */}
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Co-Teacher / Aide Share Code
              </div>
              <div className="flex items-center justify-between bg-slate-100 rounded-xl px-3 py-2">
                <span className="font-mono font-bold text-sm tracking-wider text-slate-900">
                  {workspace?.joinCode || "—"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(workspace?.joinCode || "");
                    setSettingsStatus("Copied co-teacher join code!");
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
                    placeholder="Join another teacher's code"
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
                    if (confirm("Reset local demo data back to sample students?")) {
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

            {settingsStatus && (
              <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                {settingsStatus}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
