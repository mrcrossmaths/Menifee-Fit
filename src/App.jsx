import { useEffect, useMemo, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  auth,
  checkPendingCloudSync,
  clearOfflineFirestoreCache,
  isFirebaseConfigured,
} from "./lib/firebase";
import {
  deletePublicRecordsByCode,
  ensureTeacherWorkspace,
  isRecordsAccessCodeTaken,
  joinWorkspaceByCode,
  resetDemoState,
  submitAccountRequest,
  subscribeActivities,
  subscribeSchoolYears,
  subscribeStudents,
  subscribeWorkspace,
  syncPublicRecords,
  toggleTeacherHiddenFromPublicRecords,
  updateWorkspace,
  upsertUserRecord,
} from "./lib/dataStore";
import {
  THEME_PRESETS,
  isSuperAdminEmail,
  resizeLogoFileToDataUrl,
} from "./lib/defaults";
import { getTeacherLabel } from "./lib/schoolHelpers";
import {
  buildPublicRecordsHash,
  computeAnonymousPublicRecords,
  generateRecordsAccessCode,
  getHiddenPublicTeacherUids,
  isSchoolPublicRecordsEnabled,
  normalizeRecordsAccessCode,
} from "./lib/recordsUtils";
import OfflineSyncBadge from "./components/OfflineSyncBadge";
import ActivitiesHub from "./components/ActivitiesHub";
import PeriodRosterManager from "./components/PeriodRosterManager";
import ExercisesAndYearsManager from "./components/ExercisesAndYearsManager";
import ReportsView from "./components/ReportsView";
import TeacherSchoolRecords from "./components/TeacherSchoolRecords";
import SuperAdminPanel from "./components/SuperAdminPanel";
import BatchReportViewer from "./components/BatchReportViewer";
import PublicRecordsPage from "./components/PublicRecordsPage";
import PrivacyPolicyPage from "./components/PrivacyPolicyPage";
import HelpGuideModal from "./components/HelpGuideModal";

const REDIRECT_PENDING_KEY = "menifee_google_redirect_pending_ts";
const REDIRECT_PENDING_TTL_MS = 5 * 60 * 1000;

// Module-level singleton so React StrictMode double-mount doesn't drop redirect results
let pendingRedirectResultPromise = null;
function getInitialRedirectResult(authInstance) {
  if (!pendingRedirectResultPromise && authInstance) {
    pendingRedirectResultPromise = getRedirectResult(authInstance);
  }
  return pendingRedirectResultPromise;
}

function formatGoogleAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/popup-closed-by-user") return "";
  if (code === "auth/unauthorized-domain") {
    const host =
      typeof window !== "undefined" ? window.location.hostname : "this domain";
    return `This domain (${host}) is not authorized in Firebase Authentication yet. Ask the administrator to add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === "auth/internal-error") {
    return "Your browser blocked Google Sign-In (Tracking Protection or popup blocker). Disable Tracking Protection for this site or open Menifee-Fit in Safari or Chrome.";
  }
  if (code === "auth/popup-blocked") {
    return "Popups are blocked in your browser. Please allow popups for this site and tap Sign in with Google again.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error while signing in with Google. Check your internet connection and try again.";
  }
  return err?.message || "Could not complete Google Sign-In. Please try again.";
}

function parseReportQueryParam() {
  const raw = new URLSearchParams(window.location.search).get("report") || "";
  const idx = raw.indexOf(":");
  if (idx <= 0) return null;
  const workspaceId = raw.slice(0, idx).trim();
  const batchId = raw.slice(idx + 1).trim();
  if (!workspaceId || !batchId) return null;
  return { workspaceId, batchId };
}

function parsePublicRecordsRoute() {
  if (typeof window === "undefined") return null;
  const pathname = window.location.pathname || "/";
  if (pathname === "/records" || pathname.startsWith("/records/")) {
    return { active: true };
  }
  const params = new URLSearchParams(window.location.search);
  if (params.has("records")) {
    return { active: true };
  }
  return null;
}

function parseAdminLoginRoute() {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname || "/";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.has("admin");
}

function parsePrivacyRoute() {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname || "/";
  if (pathname === "/privacy" || pathname.startsWith("/privacy/")) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.has("privacy");
}

function parseDemoRoute() {
  if (typeof window === "undefined") return false;
  const pathname = window.location.pathname || "/";
  if (pathname === "/demo" || pathname.startsWith("/demo/")) {
    return true;
  }
  const params = new URLSearchParams(window.location.search);
  return params.has("demo") || params.has("sample");
}

export default function App() {
  const [directDemoRoute, setDirectDemoRoute] = useState(() => parseDemoRoute());
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(
    () => isFirebaseConfigured && !parseDemoRoute()
  );
  const [demoMode, setDemoMode] = useState(() => parseDemoRoute());
  const [accountBlockedError, setAccountBlockedError] = useState("");
  const [reportLinkTarget, setReportLinkTarget] = useState(() =>
    parseReportQueryParam()
  );
  const [publicRecordsTarget, setPublicRecordsTarget] = useState(() =>
    parsePublicRecordsRoute()
  );
  const [adminLoginView, setAdminLoginView] = useState(() =>
    parseAdminLoginRoute()
  );
  const [privacyView, setPrivacyView] = useState(() => parsePrivacyRoute());

  // Auth & Account Request form state
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqFullName, setReqFullName] = useState("");
  const [reqSchoolName, setReqSchoolName] = useState("");
  const [reqEmail, setReqEmail] = useState("");
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqError, setReqError] = useState("");
  const [reqSubmittedInfo, setReqSubmittedInfo] = useState(null);

  const [showGateJoinCode, setShowGateJoinCode] = useState(false);
  const [gateJoinCode, setGateJoinCode] = useState("");
  const [gateError, setGateError] = useState("");
  const [gateJoining, setGateJoining] = useState(false);
  const [gateReqSchool, setGateReqSchool] = useState("");
  const [gateReqSubmitting, setGateReqSubmitting] = useState(false);
  const [gateReqSubmitted, setGateReqSubmitted] = useState(false);
  const [workspaceReloadKey, setWorkspaceReloadKey] = useState(0);

  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Workspace, School Years, Students & Activities
  const [ownWorkspaceId, setOwnWorkspaceId] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [schoolYears, setSchoolYears] = useState([]);
  const [activeYearId, setActiveYearId] = useState("");
  const [students, setStudents] = useState([]);
  const [activities, setActivities] = useState([]);
  const [studentsLoadedYearId, setStudentsLoadedYearId] = useState("");
  const [activitiesLoadedYearId, setActivitiesLoadedYearId] = useState("");
  const lastSyncedRecordsHashRef = useRef("");
  const [syncingPublicRecords, setSyncingPublicRecords] = useState(false);
  const [togglingPublicRecords, setTogglingPublicRecords] = useState(false);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState("activities"); // activities | rosters | setup | reports | admin
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [signOutSyncWarning, setSignOutSyncWarning] = useState(null);
  const [checkingSignOutSync, setCheckingSignOutSync] = useState(false);
  const [settingsNameDraft, setSettingsNameDraft] = useState("");
  const [settingsSchoolDraft, setSettingsSchoolDraft] = useState("");
  const [settingsTeacherNameDraft, setSettingsTeacherNameDraft] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState("");

  const isSuperAdmin = useMemo(() => {
    if (demoMode) return !directDemoRoute;
    return isSuperAdminEmail(user?.email);
  }, [user?.email, demoMode, directDemoRoute]);

  const isSupportingOtherWorkspace = Boolean(
    isSuperAdmin &&
      workspace?.id &&
      (!demoMode || (ownWorkspaceId && workspace.id !== ownWorkspaceId))
  );

  // Listen to Firebase auth & reliably await Google redirect sign-in result
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    let authStateReady = false;
    let redirectReady = false;
    let latestUser = auth.currentUser || null;
    let hadRedirectError = false;

    const readPendingRedirectFlag = () => {
      try {
        const raw = localStorage.getItem(REDIRECT_PENDING_KEY);
        if (!raw) return false;
        const ts = Number(raw);
        return Number.isFinite(ts) && Date.now() - ts < REDIRECT_PENDING_TTL_MS;
      } catch {
        return false;
      }
    };

    const clearPendingRedirectFlag = () => {
      try {
        localStorage.removeItem(REDIRECT_PENDING_KEY);
      } catch {
        // ignore storage errors
      }
    };

    const hadPendingRedirect = readPendingRedirectFlag();

    const maybeFinishLoading = () => {
      if (!mounted || !authStateReady || !redirectReady) return;
      if (hadPendingRedirect && !latestUser && !hadRedirectError) {
        clearPendingRedirectFlag();
        setAuthError(
          "Google Sign-In did not complete. Your browser may be blocking sign-in cookies or popups—please tap Sign in with Google again, turn off Tracking Protection for this site, or try Safari / Chrome."
        );
      } else if (latestUser) {
        clearPendingRedirectFlag();
      }
      setAuthLoading(false);
    };

    getInitialRedirectResult(auth)
      .then((result) => {
        if (!mounted) return;
        if (result?.user) {
          latestUser = result.user;
          setUser(result.user);
          clearPendingRedirectFlag();
        }
      })
      .catch((err) => {
        if (!mounted) return;
        clearPendingRedirectFlag();
        const msg = formatGoogleAuthError(err);
        if (msg) {
          hadRedirectError = true;
          setAuthError(msg);
        }
      })
      .finally(() => {
        redirectReady = true;
        maybeFinishLoading();
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (!mounted) return;
      latestUser = firebaseUser;
      setUser(firebaseUser);
      authStateReady = true;
      maybeFinishLoading();
    });

    return () => {
      mounted = false;
      unsub();
    };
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
          // If someone signed into the separate Super Admin Login page with a non-admin email, reject cleanly
          if (adminLoginView && !isSuperAdminEmail(user.email)) {
            if (auth) await signOut(auth);
            if (active) {
              setAuthError(
                `${user.email} is not a Super Admin account. Use the Teacher Sign-In page instead.`
              );
              setWorkspace(null);
              setOwnWorkspaceId("");
            }
            return;
          }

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

          // Super Admin signs directly into the standalone Admin Console without being tied to any school
          if (isSuperAdminEmail(user.email)) {
            if (active) {
              setWorkspace(null);
              setOwnWorkspaceId("");
              setActiveYearId("");
              setSchoolYears([]);
              setStudents([]);
              setActivities([]);
              setActiveTab("admin");
            }
            return;
          }
        }
        const ws = await ensureTeacherWorkspace(user, demoMode);
        if (active) {
          setWorkspace(ws);
          setOwnWorkspaceId(ws?.id || "");
          setActiveTab("activities");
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
  }, [user, demoMode, workspaceReloadKey, adminLoginView]);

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

  // Keep publicRecordsTarget, adminLoginView, and privacyView in sync with browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setPublicRecordsTarget(parsePublicRecordsRoute());
      setAdminLoginView(parseAdminLoginRoute());
      setPrivacyView(parsePrivacyRoute());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Subscribe to Students & Activities for active School Year
  useEffect(() => {
    if (!workspace?.id || !activeYearId) {
      setStudents([]);
      setActivities([]);
      setStudentsLoadedYearId("");
      setActivitiesLoadedYearId("");
      return;
    }
    setStudentsLoadedYearId("");
    setActivitiesLoadedYearId("");
    const unsubStudents = subscribeStudents(
      workspace.id,
      activeYearId,
      (list) => {
        setStudents(list);
        setStudentsLoadedYearId(activeYearId);
      },
      demoMode
    );
    const unsubActivities = subscribeActivities(
      workspace.id,
      activeYearId,
      (list) => {
        setActivities(list);
        setActivitiesLoadedYearId(activeYearId);
      },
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
  const isSchoolPublicRecordsLive = useMemo(
    () => isSchoolPublicRecordsEnabled(workspace),
    [workspace]
  );
  const publicRecordsCode = useMemo(
    () => normalizeRecordsAccessCode(workspace?.publicRecordsCode),
    [workspace?.publicRecordsCode]
  );
  const hiddenPublicTeacherUids = useMemo(
    () => getHiddenPublicTeacherUids(workspace),
    [workspace]
  );
  const isMyClassesHiddenFromPublic = Boolean(
    currentTeacherUid && hiddenPublicTeacherUids.includes(currentTeacherUid)
  );
  const publicRecordsPageUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/records`
      : "https://menifee-fit.crosstechnow.com/records";

  // Automatically keep the school's anonymous records synced whenever public records are enabled
  useEffect(() => {
    if (
      !workspace?.id ||
      !isSchoolPublicRecordsLive ||
      !publicRecordsCode ||
      !activeYear?.id ||
      activeYear.archived ||
      workspaceLoading ||
      studentsLoadedYearId !== activeYear.id ||
      activitiesLoadedYearId !== activeYear.id
    ) {
      return;
    }

    const snapshot = computeAnonymousPublicRecords({
      workspace,
      activeYear,
      students,
      activities,
    });
    if (!snapshot) return;

    const hash = buildPublicRecordsHash(snapshot);
    const cacheKey = `${publicRecordsCode}:${hash}`;
    if (lastSyncedRecordsHashRef.current === cacheKey) return;

    const timer = setTimeout(() => {
      syncPublicRecords(publicRecordsCode, snapshot, demoMode)
        .then(() => {
          lastSyncedRecordsHashRef.current = cacheKey;
        })
        .catch((err) => {
          console.warn("Could not auto-sync public records:", err?.message || err);
        });
    }, 1000);

    return () => clearTimeout(timer);
  }, [
    workspace,
    isSchoolPublicRecordsLive,
    publicRecordsCode,
    activeYear,
    students,
    activities,
    workspaceLoading,
    studentsLoadedYearId,
    activitiesLoadedYearId,
    demoMode,
  ]);

  // Auth handlers (Google Sign-In + Request Account)
  const markPendingRedirect = () => {
    try {
      localStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  const clearPendingRedirect = () => {
    try {
      localStorage.removeItem(REDIRECT_PENDING_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setAuthSubmitting(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    // Firefox on iOS (FxiOS), iOS Chrome (CriOS), and iOS standalone PWAs block cross-origin auth popups
    const ua = navigator.userAgent || "";
    const isIosThirdPartyOrStandalone =
      /FxiOS|CriOS|EdgiOS/i.test(ua) ||
      Boolean(window.navigator?.standalone);

    if (isIosThirdPartyOrStandalone) {
      try {
        markPendingRedirect();
        await signInWithRedirect(auth, provider);
        return;
      } catch (redirectErr) {
        clearPendingRedirect();
        setAuthError(formatGoogleAuthError(redirectErr));
        setAuthSubmitting(false);
        return;
      }
    }

    try {
      await signInWithPopup(auth, provider);
      clearPendingRedirect();
    } catch (err) {
      if (err?.code === "auth/popup-closed-by-user") {
        setAuthSubmitting(false);
        return;
      }
      const shouldFallbackToRedirect = [
        "auth/internal-error",
        "auth/popup-blocked",
        "auth/operation-not-supported-in-this-environment",
        "auth/web-storage-unsupported",
        "auth/cancelled-popup-request",
      ].includes(err?.code);

      if (shouldFallbackToRedirect) {
        try {
          markPendingRedirect();
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          clearPendingRedirect();
          setAuthError(formatGoogleAuthError(redirectErr));
          setAuthSubmitting(false);
          return;
        }
      }
      setAuthError(formatGoogleAuthError(err));
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSubmitAccountRequest = async (e) => {
    e.preventDefault();
    setReqError("");
    setReqSubmitting(true);
    try {
      const created = await submitAccountRequest(
        {
          fullName: reqFullName,
          schoolName: reqSchoolName,
          email: reqEmail,
        },
        false
      );
      setReqSubmittedInfo(created);
      setReqFullName("");
      setReqSchoolName("");
      setReqEmail("");
    } catch (err) {
      setReqError(
        err?.message ||
          "Could not submit your request. Please check your connection and try again."
      );
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleGateRequestAccount = async (e) => {
    e.preventDefault();
    setGateError("");
    if (!gateReqSchool.trim()) {
      setGateError("Please enter your school name.");
      return;
    }
    setGateReqSubmitting(true);
    try {
      await submitAccountRequest(
        {
          fullName:
            user?.displayName ||
            (user?.email ? user.email.split("@")[0] : "PE Teacher"),
          schoolName: gateReqSchool.trim(),
          email: user?.email || "",
        },
        false
      );
      setGateReqSubmitted(true);
      setGateReqSchool("");
    } catch (err) {
      setGateError(
        err?.message || "Could not send request. Please try again."
      );
    } finally {
      setGateReqSubmitting(false);
    }
  };

  const executeSignOut = async () => {
    const wasSuperAdmin = isSuperAdmin && !demoMode;
    setSignOutSyncWarning(null);
    setAccountBlockedError("");
    setGateReqSubmitted(false);
    setGateError("");
    setAuthError("");
    setWorkspace(null);
    setOwnWorkspaceId("");
    setActiveYearId("");
    setStudents([]);
    setActivities([]);
    setHelpOpen(false);
    try {
      sessionStorage.removeItem("menifee_public_records_code_v1");
    } catch {
      // ignore storage errors
    }
    if (demoMode) {
      setDemoMode(false);
      if (directDemoRoute) {
        setDirectDemoRoute(false);
        try {
          window.history.replaceState({}, "", "/");
        } catch {
          // ignore history errors
        }
      }
      return;
    }
    if (auth) await signOut(auth);
    // Wipe locally cached Firestore rosters so shared school PE iPads retain zero student data
    await clearOfflineFirestoreCache();
    window.location.replace(wasSuperAdmin ? "/admin" : "/");
  };

  const handleSignOut = async () => {
    if (demoMode || !workspace) {
      await executeSignOut();
      return;
    }
    setCheckingSignOutSync(true);
    try {
      const syncRes = await checkPendingCloudSync(3000);
      if (!syncRes.synced) {
        setSignOutSyncWarning({ reason: syncRes.reason });
        return;
      }
      await executeSignOut();
    } finally {
      setCheckingSignOutSync(false);
    }
  };

  const openPrivacyPage = () => {
    window.history.pushState({}, "", "/privacy");
    setPrivacyView(true);
  };

  const exitPrivacyPage = () => {
    window.history.pushState({}, "", "/");
    setPrivacyView(false);
  };

  const openAdminLoginScreen = () => {
    setAuthError("");
    setShowRequestForm(false);
    window.history.pushState({}, "", "/admin");
    setAdminLoginView(true);
  };

  const openTeacherLoginScreen = () => {
    setAuthError("");
    window.history.pushState({}, "", "/");
    setAdminLoginView(false);
  };

  const exitAdminSchoolSupport = () => {
    setWorkspace(null);
    setActiveYearId("");
    setSchoolYears([]);
    setStudents([]);
    setActivities([]);
    setActiveTab("admin");
    setMobileMenuOpen(false);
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

  const openPublicRecordsPage = () => {
    window.history.pushState({}, "", "/records");
    setPublicRecordsTarget({ active: true });
  };

  const exitPublicRecordsPage = () => {
    window.history.pushState({}, "", "/");
    setPublicRecordsTarget(null);
  };

  const handleToggleSchoolPublicRecords = async (shouldEnable) => {
    if (!workspace?.id) return;
    setTogglingPublicRecords(true);
    setSettingsStatus("");
    try {
      if (shouldEnable) {
        let codeToUse = normalizeRecordsAccessCode(workspace.publicRecordsCode);
        if (!codeToUse || codeToUse.length < 4) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const candidate = generateRecordsAccessCode();
            const taken = await isRecordsAccessCodeTaken(
              candidate,
              workspace.id,
              demoMode
            );
            if (!taken) {
              codeToUse = candidate;
              break;
            }
          }
          if (!codeToUse) codeToUse = generateRecordsAccessCode();
        }

        await updateWorkspace(
          workspace.id,
          {
            publicRecordsEnabled: true,
            publicRecordsCode: codeToUse,
          },
          demoMode
        );

        const nextWs = {
          ...workspace,
          publicRecordsEnabled: true,
          publicRecordsCode: codeToUse,
        };
        if (activeYear?.id) {
          const snapshot = computeAnonymousPublicRecords({
            workspace: nextWs,
            activeYear,
            students,
            activities,
          });
          if (snapshot) {
            await syncPublicRecords(codeToUse, snapshot, demoMode);
            lastSyncedRecordsHashRef.current = `${codeToUse}:${buildPublicRecordsHash(
              snapshot
            )}`;
          }
        }
        setSettingsStatus(
          `Public School Records Page is now LIVE! Anyone can view your school's anonymous records at /records (no sign-in or access code required).`
        );
      } else {
        const oldCode = normalizeRecordsAccessCode(workspace.publicRecordsCode);
        await updateWorkspace(
          workspace.id,
          { publicRecordsEnabled: false },
          demoMode
        );
        if (oldCode) {
          await deletePublicRecordsByCode(oldCode, workspace.id, demoMode);
        }
        lastSyncedRecordsHashRef.current = "";
        setSettingsStatus("School Records Page is now Private.");
      }
    } catch (err) {
      alert(
        "Could not update School Records setting: " +
          (err?.message || "Unknown error")
      );
    } finally {
      setTogglingPublicRecords(false);
    }
  };

  const handleToggleMyClassesVisibility = async (shouldInclude) => {
    if (!workspace?.id || !currentTeacherUid) return;
    const shouldHide = !shouldInclude;
    try {
      await toggleTeacherHiddenFromPublicRecords(
        workspace.id,
        currentTeacherUid,
        shouldHide,
        demoMode
      );
      const nextHidden = shouldHide
        ? Array.from(new Set([...hiddenPublicTeacherUids, currentTeacherUid]))
        : hiddenPublicTeacherUids.filter((id) => id !== currentTeacherUid);

      if (isSchoolPublicRecordsLive && publicRecordsCode && activeYear?.id) {
        const snapshot = computeAnonymousPublicRecords({
          workspace: {
            ...workspace,
            publicRecordsHiddenTeacherUids: nextHidden,
          },
          activeYear,
          students,
          activities,
        });
        if (snapshot) {
          await syncPublicRecords(publicRecordsCode, snapshot, demoMode);
          lastSyncedRecordsHashRef.current = `${publicRecordsCode}:${buildPublicRecordsHash(
            snapshot
          )}`;
        }
      }
      setSettingsStatus(
        shouldInclude
          ? "Your classes are included on the school's public records page."
          : "Your classes are now hidden from the school's public records page."
      );
    } catch (err) {
      alert(
        "Could not update teacher visibility: " +
          (err?.message || "Unknown error")
      );
    }
  };

  const handleManualSyncPublicRecords = async () => {
    if (!workspace?.id || !activeYear?.id) return;
    if (!isSchoolPublicRecordsLive || !publicRecordsCode) {
      setSettingsStatus(
        "Turn on 'Enable School Records Page' first so students can access your school's records."
      );
      return;
    }
    setSyncingPublicRecords(true);
    setSettingsStatus("");
    try {
      const snapshot = computeAnonymousPublicRecords({
        workspace,
        activeYear,
        students,
        activities,
      });
      if (snapshot) {
        await syncPublicRecords(publicRecordsCode, snapshot, demoMode);
        lastSyncedRecordsHashRef.current = `${publicRecordsCode}:${buildPublicRecordsHash(
          snapshot
        )}`;
      }
      setSettingsStatus(
        `Public anonymous records refreshed for code ${publicRecordsCode}!`
      );
    } catch (err) {
      setSettingsStatus(
        err?.message || "Could not refresh public records right now."
      );
    } finally {
      setSyncingPublicRecords(false);
    }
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

  // Public Student Data & Privacy Policy Page (/privacy)
  if (privacyView) {
    return (
      <PrivacyPolicyPage
        isSignedIn={Boolean(user || demoMode)}
        onExitPrivacy={exitPrivacyPage}
      />
    );
  }

  // Public Student Records Page (requires School Access Code; zero student names)
  if (publicRecordsTarget) {
    return (
      <PublicRecordsPage
        isSignedIn={Boolean(user || demoMode)}
        onExitPublic={exitPublicRecordsPage}
        onOpenPrivacy={openPrivacyPage}
        demoMode={demoMode || !isFirebaseConfigured}
      />
    );
  }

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
    // Separate Standalone Super Admin Login Screen (/admin)
    if (adminLoginView && isFirebaseConfigured) {
      return (
        <div className="min-h-screen bg-slate-950 flex flex-col">
          <header className="bg-slate-900 text-white border-b border-slate-800 shadow-md">
            <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-lg font-extrabold tracking-tight">
                  Menifee-Fit
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300">
                  Admin Portal
                </span>
                <div className="hidden sm:block">
                  <OfflineSyncBadge demoMode={false} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openPublicRecordsPage}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-xs transition flex items-center gap-1.5"
                >
                  <span>🏆</span>
                  <span>School PE Records</span>
                </button>
                <button
                  type="button"
                  onClick={openTeacherLoginScreen}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                >
                  Teacher Sign-In
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl border border-slate-800 overflow-hidden">
              <div className="p-6 text-white bg-slate-900 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Standalone Administrator Portal
                </span>
                <h1 className="text-2xl font-extrabold tracking-tight">
                  Super Admin Login
                </h1>
                <p className="text-xs text-slate-300">
                  Manage school accounts, approve teacher requests, and support schools—separate from any individual school account.
                </p>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with your authorized <strong>Super Admin Google Account</strong>. You will go straight to the Super Admin Console without being tied to a school.
                </p>

                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={handleGoogleSignIn}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm shadow-xs transition flex items-center justify-center gap-2.5"
                >
                  <svg className="w-5 h-5 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  <span>
                    {authSubmitting
                      ? "Signing in..."
                      : "Sign in as Super Admin"}
                  </span>
                </button>

                {authError && (
                  <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 leading-relaxed">
                    {authError}
                  </div>
                )}
              </div>
            </div>
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-100 flex flex-col">
        {/* Top Public Header with Prominent School PE Records Link */}
        <header
          className="text-white shadow-md"
          style={{ backgroundColor: "#0f4c81" }}
        >
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-lg sm:text-xl font-extrabold tracking-tight">
                    Menifee-Fit
                  </span>
                  <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-sky-100">
                    PE &amp; FitnessGram
                  </span>
                </div>
              </div>
              <div className="hidden md:block">
                <OfflineSyncBadge demoMode={!isFirebaseConfigured} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openPublicRecordsPage}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-xs transition flex items-center gap-1.5"
              >
                <span>🏆</span>
                <span>Public School PE Records</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:py-8">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
            <div
              className="p-6 text-white space-y-1.5"
              style={{ backgroundColor: "#0f4c81" }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                  Teacher Portal
                </span>
                <div className="md:hidden">
                  <OfflineSyncBadge demoMode={!isFirebaseConfigured} />
                </div>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                Teacher Sign In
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
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Sign in with your <strong>School Google Account</strong> once your administrator has added you to your school.
                  </p>

                  <button
                    type="button"
                    disabled={authSubmitting}
                    onClick={handleGoogleSignIn}
                    className="w-full py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 font-bold text-sm shadow-xs transition flex items-center justify-center gap-2.5"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>
                      {authSubmitting
                        ? "Signing in with Google..."
                        : "Sign in with Google"}
                    </span>
                  </button>

                  {authError && (
                    <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 leading-relaxed">
                      {authError}
                    </div>
                  )}
                </div>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="px-3 text-xs text-slate-400 font-medium">
                    need an account?
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                {reqSubmittedInfo ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                    <div className="text-sm font-bold text-emerald-900">
                      ✓ Account Request Submitted
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Thanks, <strong>{reqSubmittedInfo.fullName}</strong>! Your request for{" "}
                      <strong>{reqSubmittedInfo.schoolName}</strong> (
                      <span className="font-mono">{reqSubmittedInfo.email}</span>) has been sent to the administrator for approval.
                    </p>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Please allow <strong>up to 48 hours</strong> for your account to be created. You will receive an email once your account is ready to sign in with Google.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setReqSubmittedInfo(null);
                        setShowRequestForm(false);
                      }}
                      className="text-xs font-bold text-emerald-900 underline"
                    >
                      Done
                    </button>
                  </div>
                ) : !showRequestForm ? (
                  <div className="space-y-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setShowRequestForm(true);
                        setReqError("");
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition"
                    >
                      Request Teacher Account
                    </button>
                    <p className="text-[11px] text-slate-500">
                      Menifee-Fit is invitation-only. Requests are reviewed by your administrator (up to 48 hours).
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitAccountRequest}
                    className="space-y-3 bg-slate-50 border border-slate-200 rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">
                        Request a Teacher Account
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRequestForm(false);
                          setReqError("");
                        }}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Submit your information below. Please allow{" "}
                      <strong>up to 48 hours</strong> for your administrator to approve and create your account—you&apos;ll receive an email when you&apos;re ready to sign in with Google.
                    </p>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={reqFullName}
                        onChange={(e) => setReqFullName(e.target.value)}
                        placeholder="e.g., Coach Martinez"
                        className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        School Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={reqSchoolName}
                        onChange={(e) => setReqSchoolName(e.target.value)}
                        placeholder="e.g., Menifee Valley Middle School"
                        className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        School Google Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={reqEmail}
                        onChange={(e) => setReqEmail(e.target.value)}
                        placeholder="teacher@menifeeusd.org"
                        className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                      />
                    </div>

                    {reqError && (
                      <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg p-2.5">
                        {reqError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={reqSubmitting}
                      className="w-full py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm disabled:opacity-50"
                    >
                      {reqSubmitting
                        ? "Submitting Request..."
                        : "Submit Account Request"}
                    </button>
                  </form>
                )}
              </>
            )}

            {/* Secondary Footer Links inside Card */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-center gap-4 text-[11px]">
              <button
                type="button"
                onClick={openPrivacyPage}
                className="font-semibold text-slate-500 hover:text-slate-900 hover:underline"
              >
                Student Data &amp; Privacy Policy
              </button>
              {isFirebaseConfigured && (
                <>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={openAdminLoginScreen}
                    className="font-semibold text-slate-500 hover:text-slate-900 hover:underline"
                  >
                    Super Admin Login →
                  </button>
                </>
              )}
            </div>
            </div>
          </div>
        </main>

        <footer className="py-3.5 px-4 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white">
          Menifee-Fit PE &amp; FitnessGram • Zero Student IDs •{" "}
          <button
            type="button"
            onClick={openPublicRecordsPage}
            className="text-[#0f4c81] font-semibold hover:underline"
          >
            Public School PE Records
          </button>
          {" • "}
          <button
            type="button"
            onClick={openPrivacyPage}
            className="text-[#0f4c81] font-semibold hover:underline"
          >
            Student Data &amp; Privacy Policy
          </button>
        </footer>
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
              <strong>Account pending school assignment.</strong> Your Google email (
              <strong>{user.email}</strong>) is not linked to a school account yet. If your administrator just added you, click <strong>Check Again</strong> below—otherwise submit your school below so your administrator can approve your account (up to 48 hours).
            </div>

            <button
              type="button"
              onClick={() => {
                setGateError("");
                setWorkspaceReloadKey((k) => k + 1);
              }}
              className="w-full py-2.5 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-bold text-sm"
            >
              Check Again
            </button>

            {gateReqSubmitted ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900 leading-relaxed">
                <strong>✓ Request sent!</strong> Your administrator has been notified. Please allow <strong>up to 48 hours</strong> for approval—you&apos;ll receive an email once your account is ready.
              </div>
            ) : (
              <form
                onSubmit={handleGateRequestAccount}
                className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5"
              >
                <div className="text-xs font-bold text-slate-800">
                  Request Access for Your School
                </div>
                <input
                  type="text"
                  required
                  value={gateReqSchool}
                  onChange={(e) => setGateReqSchool(e.target.value)}
                  placeholder="Enter your school name (e.g., Menifee Valley Middle)"
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={gateReqSubmitting}
                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs"
                >
                  {gateReqSubmitting
                    ? "Sending Request..."
                    : "Request Admin Approval"}
                </button>
              </form>
            )}

            {gateError && (
              <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg p-2.5">
                {gateError}
              </div>
            )}

            <div className="pt-1 border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={() => setShowGateJoinCode((v) => !v)}
                className="text-xs font-semibold text-sky-700 hover:underline"
              >
                {showGateJoinCode
                  ? "Hide School Join Code"
                  : "Have a 6-character School Join Code?"}
              </button>

              {showGateJoinCode && (
                <form onSubmit={handleGateJoinSchool} className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={gateJoinCode}
                    onChange={(e) => setGateJoinCode(e.target.value)}
                    placeholder="e.g., MVMS26"
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono uppercase tracking-wider"
                  />
                  <button
                    type="submit"
                    disabled={gateJoining}
                    className="px-3.5 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white font-bold text-xs"
                  >
                    {gateJoining ? "Joining..." : "Join"}
                  </button>
                </form>
              )}
            </div>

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

  const isStandaloneAdminMode = Boolean(isSuperAdmin && !workspace?.id);
  const isDemoOrSampleSite = Boolean(demoMode || workspace?.isSampleSandbox);
  const headerBgColor = isStandaloneAdminMode
    ? "#0f172a"
    : isDemoOrSampleSite
    ? "#b45309"
    : brandColor;

  const handleResetSampleDemo = () => {
    if (
      !confirm(
        "Reset Menifee Test Middle School demo data back to its original 3 Fitness Tests and 36 sample students?"
      )
    ) {
      return;
    }
    resetDemoState();
    setWorkspaceReloadKey((k) => k + 1);
  };

  const navTabs = isStandaloneAdminMode
    ? [{ id: "admin", label: "Super Admin Console" }]
    : [
        { id: "activities", label: "Activities & Timer" },
        { id: "rosters", label: "Rosters (Periods 1–6)" },
        { id: "records", label: "🏆 School Records" },
        { id: "setup", label: "School Settings & Years" },
        { id: "reports", label: "Reports & Progress" },
        ...(isSuperAdmin ? [{ id: "admin", label: "Super Admin" }] : []),
      ];

  const effectiveTab = isStandaloneAdminMode ? "admin" : activeTab;

  const activeTabLabel =
    navTabs.find((t) => t.id === effectiveTab)?.label || "Menifee-Fit";

  return (
    <div
      className={`min-h-screen text-slate-900 flex flex-col ${
        isDemoOrSampleSite ? "demo-mode-bg" : "bg-slate-100"
      }`}
    >
      {/* Unmistakable Demo / Sample Site Banner */}
      {isDemoOrSampleSite && !isStandaloneAdminMode && (
        <div className="sticky top-0 z-40 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 border-b-2 border-amber-700/40 px-3 py-2 text-xs font-extrabold flex flex-wrap items-center justify-between gap-2 shadow-sm no-print">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950 text-amber-300 text-[10px] uppercase tracking-wider shrink-0">
              🧪 DEMO SITE
            </span>
            <span className="truncate">
              {demoMode
                ? "Menifee Test Middle School (Sample Data Only) — Try Fitness Tests, Reports & ZIP PDFs safely in your browser!"
                : `Sample Sandbox School: "${workspace?.name}" — Fictional testing data only (not real student records)`}
            </span>
          </div>
          {demoMode && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleResetSampleDemo}
                className="bg-white/90 hover:bg-white text-amber-950 border border-amber-700/30 px-2.5 py-1 rounded-lg text-[11px] font-bold transition"
              >
                🔄 Reset Demo Data
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="bg-slate-950 hover:bg-slate-800 text-white px-2.5 py-1 rounded-lg text-[11px] font-bold transition"
              >
                Go to Live Sign-In →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Super Admin Support Banner when intentionally supporting a school workspace */}
      {isSupportingOtherWorkspace && (
        <div className="bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 no-print">
          <span className="truncate">
            Super Admin Support Mode: &ldquo;{workspace?.name}&rdquo;
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {effectiveTab !== "admin" && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("admin");
                  setMobileMenuOpen(false);
                }}
                className="bg-slate-950 text-white px-2.5 py-0.5 rounded-lg text-[11px] font-bold hover:bg-slate-800"
              >
                Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={exitAdminSchoolSupport}
              className="bg-white/80 hover:bg-white text-slate-950 px-2.5 py-0.5 rounded-lg text-[11px] font-bold"
            >
              Exit School
            </button>
          </div>
        </div>
      )}

      {/* Top App Header: Compact Hamburger Bar on Phone/iPad (< xl), Full Bar on Desktop (xl+) */}
      <header
        className="text-white shadow-md no-print"
        style={{ backgroundColor: headerBgColor }}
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
              {isDemoOrSampleSite && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-yellow-300 text-slate-950 shrink-0">
                  DEMO
                </span>
              )}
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
                    {isStandaloneAdminMode
                      ? "Standalone Super Admin Console"
                      : workspace?.name || "PE Classes"}
                  </span>
                  {isStandaloneAdminMode
                    ? user?.email
                      ? ` • ${user.email}`
                      : ""
                    : workspace?.schoolName
                    ? ` • ${workspace.schoolName}`
                    : ""}
                </div>
                {isSuperAdmin && (
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-slate-950">
                    Super Admin
                  </span>
                )}
              </div>

              {!isStandaloneAdminMode && (
                <nav className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {navTabs.map((tab) => {
                    const isActive = effectiveTab === tab.id;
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
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-white/15">
                {!isStandaloneAdminMode && (
                  <>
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
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setHelpOpen(true);
                  }}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 transition"
                >
                  ❓ Help &amp; Features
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
                    {isDemoOrSampleSite && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-yellow-300 text-slate-950 shadow-sm">
                        DEMO SANDBOX
                      </span>
                    )}
                    <OfflineSyncBadge demoMode={demoMode} />
                    {isSuperAdmin && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-slate-950">
                        Super Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-white/80">
                    {isStandaloneAdminMode
                      ? `Standalone Admin Console${user?.email ? ` • ${user.email}` : ""}`
                      : `${workspace?.name || "PE Classes"}${
                          workspace?.schoolName ? ` • ${workspace.schoolName}` : ""
                        }`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isStandaloneAdminMode && (
                  <>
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
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 transition"
                >
                  ❓ Help &amp; Features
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

            {/* Primary Navigation Tabs (only when viewing a school workspace) */}
            {!isStandaloneAdminMode && (
              <nav className="flex flex-wrap gap-1.5 pt-1">
                {navTabs.map((tab) => {
                  const isActive = effectiveTab === tab.id;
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
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="print-main flex-1 max-w-7xl w-full mx-auto px-3 py-3">
        {activeYear?.archived && effectiveTab !== "admin" && !isStandaloneAdminMode && (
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

        {!isStandaloneAdminMode && effectiveTab === "activities" && (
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

        {!isStandaloneAdminMode && effectiveTab === "rosters" && (
          <PeriodRosterManager
            workspace={workspace}
            workspaceId={workspace?.id}
            activeYear={activeYear}
            students={students}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={setSelectedPeriod}
            currentTeacherUid={currentTeacherUid}
            currentTeacherName={currentTeacherName}
            isSuperAdmin={isSuperAdmin}
            demoMode={demoMode}
          />
        )}

        {!isStandaloneAdminMode && effectiveTab === "records" && (
          <TeacherSchoolRecords
            workspace={workspace}
            activeYear={activeYear}
            students={students}
            activities={activities}
            isSchoolPublicRecordsLive={isSchoolPublicRecordsLive}
            publicRecordsPageUrl={publicRecordsPageUrl}
            togglingPublicRecords={togglingPublicRecords}
            onToggleSchoolPublicRecords={handleToggleSchoolPublicRecords}
            onOpenPublicRecords={openPublicRecordsPage}
            demoMode={demoMode}
          />
        )}

        {!isStandaloneAdminMode && effectiveTab === "setup" && (
          <ExercisesAndYearsManager
            workspace={workspace}
            schoolYears={schoolYears}
            activeYearId={activeYearId}
            onSelectYear={setActiveYearId}
            currentTeacherUid={currentTeacherUid}
            currentTeacherName={currentTeacherName}
            demoMode={demoMode}
          />
        )}

        {!isStandaloneAdminMode && effectiveTab === "reports" && (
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
            isSchoolPublicRecordsLive={isSchoolPublicRecordsLive}
            publicRecordsCode={publicRecordsCode}
            publicRecordsPageUrl={publicRecordsPageUrl}
            togglingPublicRecords={togglingPublicRecords}
            onToggleSchoolPublicRecords={handleToggleSchoolPublicRecords}
            onOpenPublicRecords={openPublicRecordsPage}
            demoMode={demoMode}
          />
        )}

        {effectiveTab === "admin" && isSuperAdmin && (
          <SuperAdminPanel
            currentUser={user}
            activeWorkspaceId={workspace?.id}
            onSelectWorkspace={(ws) => {
              setWorkspace(ws);
              setActiveYearId("");
              setActiveTab("activities");
            }}
            onExitWorkspace={exitAdminSchoolSupport}
            demoMode={demoMode}
          />
        )}
      </main>

      <footer className="no-print py-4 px-4 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white mt-auto">
        <span>Menifee-Fit PE &amp; FitnessGram • Zero Student IDs • Local cache cleared on Sign Out</span>
        {" • "}
        <button
          type="button"
          onClick={openPrivacyPage}
          className="text-[#0f4c81] font-semibold hover:underline"
        >
          Student Data &amp; Privacy Policy
        </button>
      </footer>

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

            {/* Public Student Records Toggle & School Access Code */}
            {workspace?.id && (
              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">
                    🏆 Public Student Records Page
                  </div>
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                      isSchoolPublicRecordsLive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {isSchoolPublicRecordsLive ? "Live" : "Private"}
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Publish your school&apos;s anonymous PE records (exercise, reps/time by school, teacher, period, and gender—zero student names or IDs) openly at{" "}
                  <span className="font-mono">/records</span> with no sign-in required.
                </p>

                <button
                  type="button"
                  disabled={togglingPublicRecords}
                  onClick={() =>
                    handleToggleSchoolPublicRecords(!isSchoolPublicRecordsLive)
                  }
                  className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition disabled:opacity-50 ${
                    isSchoolPublicRecordsLive
                      ? "bg-emerald-700 hover:bg-emerald-800 text-white"
                      : "bg-slate-900 hover:bg-slate-800 text-white"
                  }`}
                >
                  {togglingPublicRecords
                    ? "Updating..."
                    : isSchoolPublicRecordsLive
                    ? "✓ School Records Are Public (Click to Make Private)"
                    : "Enable School Records Page for Students"}
                </button>

                {isSchoolPublicRecordsLive && (
                  <>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-amber-950 min-w-0">
                        <div>
                          Public URL:{" "}
                          <span className="font-mono font-bold">/records</span>
                        </div>
                        <div className="text-[10px] text-amber-900/80">
                          Open public access — no sign-in or access code needed
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const directUrl = workspace?.id
                              ? `${publicRecordsPageUrl}?school=${encodeURIComponent(
                                  workspace.id
                                )}`
                              : publicRecordsPageUrl;
                            navigator.clipboard.writeText(directUrl);
                            setSettingsStatus(
                              `Copied public school records link: ${directUrl}`
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-100"
                        >
                          Copy Public Link
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={!isMyClassesHiddenFromPublic}
                        onChange={(e) =>
                          handleToggleMyClassesVisibility(e.target.checked)
                        }
                        className="rounded border-slate-300"
                      />
                      <span>Include my classes on the school records page</span>
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          openPublicRecordsPage();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-bold"
                      >
                        Open Student Records Page
                      </button>
                      <button
                        type="button"
                        disabled={syncingPublicRecords}
                        onClick={handleManualSyncPublicRecords}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50"
                      >
                        {syncingPublicRecords
                          ? "Refreshing..."
                          : "Refresh Records Now"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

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
      {/* Signed-In Floating Help & Features Button (Desktop) + Guide Modal */}
      <button
        type="button"
        onClick={() => setHelpOpen(true)}
        style={{ backgroundColor: headerBgColor }}
        aria-label="Open Help and Feature Guide"
        className="no-print hidden xl:inline-flex items-center gap-1.5 fixed bottom-5 left-5 z-40 px-4 py-2.5 rounded-full text-white text-xs font-bold shadow-lg border border-white/25 hover:opacity-95 transition"
      >
        <span aria-hidden="true">❓</span>
        <span>Help &amp; Features</span>
      </button>

      <HelpGuideModal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        activeTab={effectiveTab}
        isSuperAdmin={isSuperAdmin}
        isStandaloneAdminMode={isStandaloneAdminMode}
        brandColor={headerBgColor}
        schoolName={workspace?.schoolName || workspace?.name || ""}
        workspaceId={workspace?.id || ""}
        userId={user?.uid || (demoMode ? "demo-admin" : "")}
        userName={currentTeacherName || user?.displayName || ""}
        userEmail={user?.email || ""}
        demoMode={demoMode}
      />

      {/* Unsynced Offline Data Sign-Out Guard Modal */}
      {signOutSyncWarning && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 no-print"
          onClick={() => setSignOutSyncWarning(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-amber-600 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase text-amber-100">
                  Unsynced Offline Data Guard
                </p>
                <h3 className="text-base font-extrabold">
                  ⚠️ Unsynced PE Data Detected
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSignOutSyncWarning(null)}
                className="text-white/80 hover:text-white text-2xl font-bold px-2"
              >
                ×
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                {signOutSyncWarning.reason === "offline" ? (
                  <>
                    This device is currently <strong>offline</strong>. Because
                    signing out clears the device&apos;s local offline cache for
                    student privacy, signing out now would{" "}
                    <strong className="text-rose-700">
                      permanently discard any unsynced PE scores or times
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Some scores or roster edits are still{" "}
                    <strong>waiting to sync to the cloud</strong>. Signing out
                    clears the local offline cache for student privacy, which
                    would{" "}
                    <strong className="text-rose-700">
                      permanently discard unsynced changes
                    </strong>
                    .
                  </>
                )}
              </p>
              <p className="text-xs text-slate-500">
                Reconnect to Wi-Fi or cellular and stay signed in until the top
                badge says <strong>Cloud Synced</strong>, then sign out safely.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSignOutSyncWarning(null)}
                  className="w-full rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white px-4 py-2.5 text-xs font-extrabold"
                >
                  Stay Signed In &amp; Wait for Sync (Recommended)
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={checkingSignOutSync}
                    onClick={() => handleSignOut()}
                    className="flex-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {checkingSignOutSync ? "Checking Sync..." : "🔄 Retry Sync Check"}
                  </button>
                  <button
                    type="button"
                    onClick={() => executeSignOut()}
                    className="flex-1 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 px-3 py-2 text-xs font-bold"
                  >
                    Sign Out &amp; Discard
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
