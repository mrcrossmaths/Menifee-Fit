import { useEffect, useMemo, useState } from "react";
import {
  fetchAllPublicRecords,
  fetchPublicRecordBySlugOrId,
} from "../lib/dataStore";

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  try {
    const [y, m, d] = String(isoDate).split("-").map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    return isoDate;
  } catch {
    return isoDate;
  }
}

function formatUpdatedAt(ts) {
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

function getBucketRecord(bucket, genderFilter) {
  if (!bucket) return null;
  if (!genderFilter || genderFilter === "ALL") {
    return bucket.overall || null;
  }
  return bucket.byGender?.[genderFilter] || null;
}

function isMatchingRecord(candidate, schoolBest) {
  if (!candidate || !schoolBest) return false;
  return (
    candidate.value !== null &&
    candidate.value !== undefined &&
    candidate.value === schoolBest.value
  );
}

function genderBadgeClasses(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "female") {
    return "bg-rose-50 border-rose-200 text-rose-900";
  }
  if (g === "male") {
    return "bg-sky-50 border-sky-200 text-sky-900";
  }
  return "bg-violet-50 border-violet-200 text-violet-900";
}

function genderAccentText(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "female") return "text-rose-700";
  if (g === "male") return "text-sky-700";
  return "text-violet-700";
}

export default function PublicRecordsPage({
  initialSchoolKey = "",
  isSignedIn = false,
  onExitPublic,
  demoMode = false,
}) {
  const [schoolKey, setSchoolKey] = useState(String(initialSchoolKey || "").trim());
  const [allSchools, setAllSchools] = useState([]);
  const [activeSchool, setActiveSchool] = useState(null);
  const [schoolSearch, setSchoolSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  // Student filters inside a school's unique page
  const [selectedExerciseId, setSelectedExerciseId] = useState("ALL");
  const [selectedTeacherUid, setSelectedTeacherUid] = useState("ALL");
  const [selectedPeriod, setSelectedPeriod] = useState("ALL");
  const [selectedGender, setSelectedGender] = useState("ALL");

  // Sync if URL prop changes (e.g. browser back/forward)
  useEffect(() => {
    setSchoolKey(String(initialSchoolKey || "").trim());
  }, [initialSchoolKey]);

  // Load either the requested unique school page OR the School Finder directory
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (schoolKey) {
          const found = await fetchPublicRecordBySlugOrId(schoolKey, demoMode);
          if (!active) return;
          setActiveSchool(found);
          // Canonicalize URL to friendly slug if available
          if (found?.slug && typeof window !== "undefined") {
            const desiredPath = `/records/${encodeURIComponent(found.slug)}`;
            if (window.location.pathname !== desiredPath) {
              window.history.replaceState({}, "", desiredPath);
            }
          }
        } else {
          const list = await fetchAllPublicRecords(demoMode);
          if (!active) return;
          setAllSchools(list);
          setActiveSchool(null);
        }
      } catch (err) {
        if (!active) return;
        console.error("Failed loading public records:", err);
        setError(
          err?.code === "permission-denied"
            ? "Public school records are not enabled in Firestore rules yet. Ask your administrator to publish the latest firestore.rules."
            : err?.message || "Could not load school records."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [schoolKey, demoMode, refreshTick]);

  // Reset per-school filters when switching schools
  useEffect(() => {
    setSelectedExerciseId("ALL");
    setSelectedTeacherUid("ALL");
    setSelectedPeriod("ALL");
    setSelectedGender("ALL");
  }, [activeSchool?.workspaceId]);

  const openSchoolBoard = (school) => {
    const key = school?.slug || school?.workspaceId || "";
    if (!key) return;
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", `/records/${encodeURIComponent(key)}`);
    }
    setActiveSchool(school);
    setSchoolKey(key);
  };

  const openSchoolDirectory = () => {
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/records");
    }
    setSchoolKey("");
    setActiveSchool(null);
  };

  const filteredDirectorySchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return allSchools;
    return allSchools.filter((s) => {
      const hay = `${s.schoolName || ""} ${s.subtitle || ""} ${
        s.slug || ""
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [allSchools, schoolSearch]);

  const exercises = useMemo(
    () => (Array.isArray(activeSchool?.exercises) ? activeSchool.exercises : []),
    [activeSchool]
  );

  const teachers = useMemo(
    () => (Array.isArray(activeSchool?.teachers) ? activeSchool.teachers : []),
    [activeSchool]
  );

  const periods = useMemo(() => {
    if (Array.isArray(activeSchool?.periods) && activeSchool.periods.length > 0) {
      return activeSchool.periods;
    }
    return [1, 2, 3, 4, 5, 6].map((n) => ({ number: n, label: `Period ${n}` }));
  }, [activeSchool]);

  const genders = useMemo(() => {
    const raw = Array.isArray(activeSchool?.genders) ? activeSchool.genders : [];
    return raw.length > 0 ? raw : ["Female", "Male"];
  }, [activeSchool]);

  const visibleExercises = useMemo(() => {
    if (selectedExerciseId === "ALL") return exercises;
    return exercises.filter((ex) => ex.id === selectedExerciseId);
  }, [exercises, selectedExerciseId]);

  const visiblePeriods = useMemo(() => {
    if (selectedPeriod === "ALL") return periods;
    return periods.filter((p) => String(p.number) === String(selectedPeriod));
  }, [periods, selectedPeriod]);

  const visibleTeachers = useMemo(() => {
    if (selectedTeacherUid === "ALL") return teachers;
    return teachers.filter((t) => t.uid === selectedTeacherUid);
  }, [teachers, selectedTeacherUid]);

  const visibleGenders = useMemo(() => {
    if (selectedGender === "ALL") return genders;
    return genders.filter((g) => g === selectedGender);
  }, [genders, selectedGender]);

  const brandColor = activeSchool?.themeColor || "#0f4c81";
  const selectedTeacherObj =
    selectedTeacherUid !== "ALL"
      ? teachers.find((t) => t.uid === selectedTeacherUid) || null
      : null;

  const hasAnyRecordedScore = useMemo(
    () => exercises.some((ex) => Boolean(ex?.schoolRecord?.overall)),
    [exercises]
  );

  // ---------- Mode 1: School Finder Directory (/records) ----------
  if (!schoolKey) {
    return (
      <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
        <header
          className="text-white shadow-md"
          style={{ backgroundColor: "#0f4c81" }}
        >
          <div className="max-w-5xl mx-auto px-4 py-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-xl shrink-0">
                🏆
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  Menifee-Fit • Public Student Records
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Select Your School
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={onExitPublic}
                className="px-3.5 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-xs transition"
              >
                {isSignedIn ? "Back to App" : "Teacher Sign In"}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Find Your School&apos;s PE Records Page
                </h2>
                <p className="text-xs text-slate-500">
                  Choose your school below to view current overall school records, teacher records, period records (1–6), and records by gender—completely anonymous with no student names.
                </p>
              </div>
            </div>

            {allSchools.length > 0 && (
              <input
                type="text"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
                placeholder="Search by school name..."
                className="w-full sm:max-w-sm border border-slate-300 rounded-xl px-3.5 py-2 text-sm bg-white"
              />
            )}
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-semibold text-slate-600">
              Loading participating schools...
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-5 text-sm space-y-1">
              <div className="font-bold">Could not load schools</div>
              <p className="text-xs">{error}</p>
            </div>
          ) : filteredDirectorySchools.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
              <div className="text-2xl">🏫</div>
              <h3 className="text-base font-bold text-slate-900">
                {allSchools.length === 0
                  ? "No Schools Have Published Public Records Yet"
                  : "No Matching Schools Found"}
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                {allSchools.length === 0
                  ? "Teachers can enable their school's public records page anytime from Reports & Progress or Logo & Settings."
                  : "Try clearing your search filter, or ask your PE teacher for your school's direct records link."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDirectorySchools.map((school) => {
                const teacherCount = Array.isArray(school.teachers)
                  ? school.teachers.length
                  : 0;
                const slug = school.slug || school.workspaceId;

                return (
                  <button
                    key={school.workspaceId}
                    type="button"
                    onClick={() => openSchoolBoard(school)}
                    className="text-left bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition overflow-hidden flex flex-col"
                  >
                    <div
                      className="h-2 w-full"
                      style={{ backgroundColor: school.themeColor || "#0f4c81" }}
                    />
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {school.logoDataUrl ? (
                          <img
                            src={school.logoDataUrl}
                            alt={`${school.schoolName} logo`}
                            className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                          />
                        ) : (
                          <div
                            className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-extrabold text-sm shrink-0"
                            style={{
                              backgroundColor: school.themeColor || "#0f4c81",
                            }}
                          >
                            {(school.schoolName || "PE").slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm text-slate-900 leading-snug">
                            {school.schoolName}
                          </div>
                          {school.subtitle &&
                            school.subtitle !== school.schoolName && (
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {school.subtitle}
                              </div>
                            )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {school.schoolYearLabel && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {school.schoolYearLabel}
                              </span>
                            )}
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800">
                              {teacherCount}{" "}
                              {teacherCount === 1 ? "Teacher" : "Teachers"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                        <span className="font-mono text-[11px] text-slate-400 truncate">
                          /records/{slug}
                        </span>
                        <span
                          className="font-bold shrink-0"
                          style={{ color: school.themeColor || "#0f4c81" }}
                        >
                          View Records →
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>

        <footer className="py-4 px-4 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white">
          Menifee-Fit PE &amp; FitnessGram • Anonymous School Records Directory (No student names displayed)
        </footer>
      </div>
    );
  }

  // ---------- Mode 2: Unique School Records Page (/records/<slug>) ----------
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Branded Public Header for This Specific School */}
      <header
        className="text-white shadow-md"
        style={{ backgroundColor: brandColor }}
      >
        <div className="max-w-6xl mx-auto px-4 py-4 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {activeSchool?.logoDataUrl ? (
                <img
                  src={activeSchool.logoDataUrl}
                  alt={`${activeSchool.schoolName} logo`}
                  className="w-12 h-12 rounded-xl object-contain bg-white p-1 border border-white/30 shadow-sm shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-xl shrink-0">
                  🏆
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                    Menifee-Fit • Official School PE Records
                  </span>
                  {activeSchool?.schoolYearLabel && (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white">
                      {activeSchool.schoolYearLabel}
                    </span>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                  {activeSchool?.schoolName || "School PE Records"}
                </h1>
                {activeSchool?.subtitle &&
                  activeSchool.subtitle !== activeSchool.schoolName && (
                    <p className="text-xs text-white/80 truncate">
                      {activeSchool.subtitle}
                    </p>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openSchoolDirectory}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
              >
                All Schools
              </button>
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={onExitPublic}
                className="px-3.5 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold shadow-xs transition"
              >
                {isSignedIn ? "Back to App" : "Teacher Sign In"}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-8 text-center text-sm font-semibold text-slate-600">
            Loading school records...
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-5 text-sm space-y-2">
            <div className="font-bold">Could not load records</div>
            <p className="text-xs">{error}</p>
          </div>
        ) : !activeSchool ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-8 text-center space-y-3">
            <div className="text-2xl">🔒</div>
            <h2 className="text-base font-bold text-slate-900">
              School Records Page Not Available
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              This school&apos;s public records page is either currently private or the link has changed. Ask your PE teacher to enable public records, or browse participating schools below.
            </p>
            <button
              type="button"
              onClick={openSchoolDirectory}
              className="px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
            >
              Browse All Participating Schools
            </button>
          </div>
        ) : (
          <>
            {/* Privacy Notice & Last Updated */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
              <span>
                <strong>Privacy Protected:</strong> All school, teacher, and period records are displayed anonymously—no student names are shown.
              </span>
              {activeSchool.updatedAt && (
                <span className="text-slate-500 font-medium shrink-0">
                  Updated {formatUpdatedAt(activeSchool.updatedAt)}
                </span>
              )}
            </div>

            {/* Section 1: Overall School Records */}
            <section className="space-y-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Overall School Records
                </h2>
                <p className="text-xs text-slate-500">
                  Top marks for {activeSchool.schoolName} across all participating PE teachers and periods (overall and by gender).
                </p>
              </div>

              {!hasAnyRecordedScore ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  No scores have been recorded yet for{" "}
                  <strong>{activeSchool.schoolName}</strong>
                  {activeSchool.schoolYearLabel
                    ? ` (${activeSchool.schoolYearLabel})`
                    : ""}
                  . Check back after your next PE assessment!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {exercises.map((ex) => {
                    const isTimed = ex.activityType === "time";
                    const overallRec = ex.schoolRecord?.overall || null;

                    return (
                      <div
                        key={ex.id}
                        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col"
                      >
                        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/80">
                          <h3 className="font-extrabold text-sm text-slate-900 truncate">
                            {ex.name}
                          </h3>
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 shrink-0">
                            {isTimed ? "Fastest Time" : "Highest Score"}
                          </span>
                        </div>

                        <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                          {/* Overall School Record Highlight */}
                          <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                ★ Overall School Record
                              </div>
                              <div className="text-2xl font-extrabold text-slate-950 tracking-tight mt-0.5">
                                {overallRec ? overallRec.display : "—"}
                              </div>
                            </div>
                            {overallRec?.date && (
                              <span className="text-[11px] font-medium text-amber-900/75 shrink-0">
                                {formatShortDate(overallRec.date)}
                              </span>
                            )}
                          </div>

                          {/* By Gender Records */}
                          <div className="grid grid-cols-2 gap-2">
                            {genders.map((g) => {
                              const gRec = ex.schoolRecord?.byGender?.[g] || null;
                              return (
                                <div
                                  key={g}
                                  className={`rounded-xl border px-3 py-2 ${genderBadgeClasses(
                                    g
                                  )}`}
                                >
                                  <div
                                    className={`text-[10px] font-bold uppercase tracking-wider ${genderAccentText(
                                      g
                                    )}`}
                                  >
                                    {g}
                                  </div>
                                  <div className="text-base font-extrabold mt-0.5">
                                    {gRec ? gRec.display : "—"}
                                  </div>
                                  {gRec?.date && (
                                    <div className="text-[10px] opacity-70">
                                      {formatShortDate(gRec.date)}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 2: Interactive Filter Bar (Teacher, Period, Gender, Activity) */}
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Records by Teacher, Period &amp; Gender
                  </h2>
                  <p className="text-xs text-slate-500">
                    Filter by activity, PE teacher, class period (1–6), or gender.
                  </p>
                </div>
                {(selectedExerciseId !== "ALL" ||
                  selectedTeacherUid !== "ALL" ||
                  selectedPeriod !== "ALL" ||
                  selectedGender !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExerciseId("ALL");
                      setSelectedTeacherUid("ALL");
                      setSelectedPeriod("ALL");
                      setSelectedGender("ALL");
                    }}
                    className="text-xs font-bold text-sky-700 hover:underline"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Activity
                  </label>
                  <select
                    aria-label="Filter by Activity"
                    value={selectedExerciseId}
                    onChange={(e) => setSelectedExerciseId(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">All Activities ({exercises.length})</option>
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Teacher
                  </label>
                  <select
                    aria-label="Filter by Teacher"
                    value={selectedTeacherUid}
                    onChange={(e) => setSelectedTeacherUid(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">All Teachers (School-Wide)</option>
                    {teachers.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Period
                  </label>
                  <select
                    aria-label="Filter by Period"
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">All Periods (1–6)</option>
                    {periods.map((p) => (
                      <option key={p.number} value={String(p.number)}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Gender
                  </label>
                  <select
                    aria-label="Filter by Gender"
                    value={selectedGender}
                    onChange={(e) => setSelectedGender(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">All Genders (Side-by-Side)</option>
                    {genders.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Section 3: Detailed Activity Breakdowns (By Period & By Teacher) */}
            <div className="space-y-5">
              {visibleExercises.map((ex) => {
                const schoolOverallBest = ex.schoolRecord?.overall || null;
                const periodSource =
                  selectedTeacherUid !== "ALL"
                    ? ex.byTeacher?.[selectedTeacherUid]?.byPeriod || {}
                    : ex.byPeriod || {};

                return (
                  <div
                    key={ex.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                  >
                    {/* Activity Header */}
                    <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900">
                          {ex.name}
                        </h3>
                        <span className="text-[11px] font-semibold text-slate-500">
                          ({ex.activityType === "time" ? "Timed" : ex.unit || "Count"})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold">
                          School Record:{" "}
                          {getBucketRecord(ex.schoolRecord, selectedGender)
                            ?.display || "—"}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-5">
                      {/* Table A: Records by Period (for Selected Teacher or School-Wide) */}
                      <div className="space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {selectedTeacherObj
                            ? `${selectedTeacherObj.name} — Records by Period`
                            : "School-Wide Records by Period"}
                        </div>
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                                <th className="py-2.5 px-3.5 font-bold">Period</th>
                                {selectedGender === "ALL" && (
                                  <th className="py-2.5 px-3.5 font-bold">
                                    Overall Record
                                  </th>
                                )}
                                {visibleGenders.map((g) => (
                                  <th
                                    key={g}
                                    className={`py-2.5 px-3.5 font-bold ${genderAccentText(
                                      g
                                    )}`}
                                  >
                                    {g} Record
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {visiblePeriods.map((p) => {
                                const bucket = periodSource[String(p.number)] || null;
                                const pOverall = bucket?.overall || null;
                                const isSchoolOverall = isMatchingRecord(
                                  pOverall,
                                  schoolOverallBest
                                );

                                return (
                                  <tr key={p.number} className="hover:bg-slate-50/70">
                                    <td className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap">
                                      {p.label}
                                    </td>
                                    {selectedGender === "ALL" && (
                                      <td className="py-2.5 px-3.5 font-extrabold text-slate-900 whitespace-nowrap">
                                        {pOverall ? (
                                          <span className="inline-flex items-center gap-1.5">
                                            <span>{pOverall.display}</span>
                                            {isSchoolOverall && (
                                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                                ★ School
                                              </span>
                                            )}
                                          </span>
                                        ) : (
                                          <span className="text-slate-400 font-normal">
                                            —
                                          </span>
                                        )}
                                      </td>
                                    )}
                                    {visibleGenders.map((g) => {
                                      const gRec = bucket?.byGender?.[g] || null;
                                      const isGenderBest = isMatchingRecord(
                                        gRec,
                                        ex.schoolRecord?.byGender?.[g]
                                      );
                                      return (
                                        <td
                                          key={g}
                                          className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap"
                                        >
                                          {gRec ? (
                                            <span className="inline-flex items-center gap-1.5">
                                              <span>{gRec.display}</span>
                                              {isGenderBest && (
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                                  ★ School
                                                </span>
                                              )}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400 font-normal">
                                              —
                                            </span>
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Table B: Records by Teacher (comparing teachers side-by-side) */}
                      {visibleTeachers.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            {selectedPeriod !== "ALL"
                              ? `Records by Teacher — Period ${selectedPeriod}`
                              : "Records by Teacher (All Periods)"}
                          </div>
                          <div className="overflow-x-auto border border-slate-200 rounded-xl">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                                  <th className="py-2.5 px-3.5 font-bold">
                                    Teacher
                                  </th>
                                  {selectedGender === "ALL" && (
                                    <th className="py-2.5 px-3.5 font-bold">
                                      Overall Record
                                    </th>
                                  )}
                                  {visibleGenders.map((g) => (
                                    <th
                                      key={g}
                                      className={`py-2.5 px-3.5 font-bold ${genderAccentText(
                                        g
                                      )}`}
                                    >
                                      {g} Record
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {visibleTeachers.map((t) => {
                                  const tRoot = ex.byTeacher?.[t.uid] || null;
                                  const tBucket =
                                    selectedPeriod !== "ALL"
                                      ? tRoot?.byPeriod?.[String(selectedPeriod)] ||
                                        null
                                      : tRoot;
                                  const tOverall = tBucket?.overall || null;
                                  const isSchoolOverall = isMatchingRecord(
                                    tOverall,
                                    schoolOverallBest
                                  );

                                  return (
                                    <tr key={t.uid} className="hover:bg-slate-50/70">
                                      <td className="py-2.5 px-3.5 font-bold text-slate-900 whitespace-nowrap">
                                        {t.name}
                                      </td>
                                      {selectedGender === "ALL" && (
                                        <td className="py-2.5 px-3.5 font-extrabold text-slate-900 whitespace-nowrap">
                                          {tOverall ? (
                                            <span className="inline-flex items-center gap-1.5">
                                              <span>{tOverall.display}</span>
                                              {isSchoolOverall && (
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                                  ★ School
                                                </span>
                                              )}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400 font-normal">
                                              —
                                            </span>
                                          )}
                                        </td>
                                      )}
                                      {visibleGenders.map((g) => {
                                        const gRec = tBucket?.byGender?.[g] || null;
                                        const isGenderBest = isMatchingRecord(
                                          gRec,
                                          ex.schoolRecord?.byGender?.[g]
                                        );
                                        return (
                                          <td
                                            key={g}
                                            className="py-2.5 px-3.5 font-bold text-slate-800 whitespace-nowrap"
                                          >
                                            {gRec ? (
                                              <span className="inline-flex items-center gap-1.5">
                                                <span>{gRec.display}</span>
                                                {isGenderBest && (
                                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                                                    ★ School
                                                  </span>
                                                )}
                                              </span>
                                            ) : (
                                              <span className="text-slate-400 font-normal">
                                                —
                                              </span>
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      <footer className="py-4 px-4 text-center text-[11px] text-slate-500 border-t border-slate-200 bg-white">
        Menifee-Fit PE &amp; FitnessGram • {activeSchool?.schoolName || "School"} Anonymous Records Board (No student names displayed)
      </footer>
    </div>
  );
}
