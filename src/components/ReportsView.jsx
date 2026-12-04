import { useEffect, useMemo, useState } from "react";
import { fetchAllYearsActivities } from "../lib/dataStore";
import { DEFAULT_EXERCISES, PERIOD_NUMBERS } from "../lib/defaults";
import {
  downloadCsv,
  formatDuration,
  formatScoreValue,
} from "../lib/formatters";

export default function ReportsView({
  workspace,
  schoolYears = [],
  activeYear,
  students = [],
  activities = [],
  selectedPeriod = 1,
  onSelectPeriod,
  demoMode = false,
}) {
  const [subTab, setSubTab] = useState("matrix"); // "matrix" | "studentHistory"
  const [periodFilter, setPeriodFilter] = useState(String(selectedPeriod || 1)); // "ALL" | "1".."6"
  const [scoreMode, setScoreMode] = useState("latest"); // "latest" | "best"
  const [searchQuery, setSearchQuery] = useState("");

  // Cross-year student history state
  const [historySearch, setHistorySearch] = useState("");
  const [allYearData, setAllYearData] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const exercises = useMemo(
    () =>
      Array.isArray(workspace?.exercises) && workspace.exercises.length > 0
        ? workspace.exercises
        : DEFAULT_EXERCISES,
    [workspace?.exercises]
  );

  // Sync periodFilter if user switched period externally
  useEffect(() => {
    if (periodFilter !== "ALL") {
      setPeriodFilter(String(selectedPeriod || 1));
    }
  }, [selectedPeriod]);

  // Fetch cross-year activities when user opens Student History tab
  useEffect(() => {
    if (subTab !== "studentHistory" || !workspace?.id) return;
    let cancelled = false;
    setLoadingHistory(true);
    fetchAllYearsActivities(workspace.id, schoolYears, demoMode)
      .then((res) => {
        if (!cancelled) setAllYearData(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, workspace?.id, schoolYears, demoMode]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (Array.isArray(students) ? students : [])
      .filter((s) => {
        if (periodFilter !== "ALL" && Number(s.period) !== Number(periodFilter)) {
          return false;
        }
        if (!q) return true;
        const hay = `${s.firstName || ""} ${s.lastName || ""} ${
          s.studentId || ""
        } ${s.gradeLevel || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (periodFilter === "ALL" && Number(a.period) !== Number(b.period)) {
          return Number(a.period) - Number(b.period);
        }
        return `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(
          `${b.lastName || ""} ${b.firstName || ""}`
        );
      });
  }, [students, periodFilter, searchQuery]);

  // Build lookup: studentDocId -> exerciseId -> chosen result (latest or best)
  const scoreMatrix = useMemo(() => {
    const map = {};
    // Sort activities chronologically ascending so later ones overwrite for "latest"
    const sortedActivities = [...(activities || [])].sort((a, b) =>
      String(a.date || "").localeCompare(String(b.date || ""))
    );

    sortedActivities.forEach((act) => {
      const exId = act.exerciseId;
      const isTimed = act.activityType === "time";
      Object.entries(act.results || {}).forEach(([stuDocId, res]) => {
        if (!res) return;
        const hasValidScore =
          res.status === "recorded" &&
          (isTimed
            ? Number(res.timeMs) > 0
            : res.count !== null && res.count !== undefined && res.count !== "");
        if (!hasValidScore && res.status !== "absent" && res.status !== "exempt") {
          return;
        }

        if (!map[stuDocId]) map[stuDocId] = {};
        const prev = map[stuDocId][exId];

        if (!prev) {
          map[stuDocId][exId] = {
            ...res,
            activityType: act.activityType,
            unit: act.unit,
            date: act.date,
          };
          return;
        }

        if (scoreMode === "latest") {
          // Prefer a real recorded score over absent/exempt unless newer is recorded
          if (hasValidScore || prev.status !== "recorded") {
            map[stuDocId][exId] = {
              ...res,
              activityType: act.activityType,
              unit: act.unit,
              date: act.date,
            };
          }
          return;
        }

        // scoreMode === "best"
        if (!hasValidScore) return;
        if (prev.status !== "recorded") {
          map[stuDocId][exId] = {
            ...res,
            activityType: act.activityType,
            unit: act.unit,
            date: act.date,
          };
          return;
        }

        if (isTimed) {
          if (Number(res.timeMs) < Number(prev.timeMs)) {
            map[stuDocId][exId] = {
              ...res,
              activityType: act.activityType,
              unit: act.unit,
              date: act.date,
            };
          }
        } else {
          if (Number(res.count) > Number(prev.count)) {
            map[stuDocId][exId] = {
              ...res,
              activityType: act.activityType,
              unit: act.unit,
              date: act.date,
            };
          }
        }
      });
    });

    return map;
  }, [activities, scoreMode]);

  // Cross-year student history flattened rows
  const historicalRecords = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const rows = [];
    allYearData.forEach(({ year, activities: yrActs }) => {
      (yrActs || []).forEach((act) => {
        Object.values(act.results || {}).forEach((res) => {
          if (!res) return;
          const fullName = `${res.firstName || ""} ${res.lastName || ""}`.trim();
          const hay = `${fullName} ${res.studentId || ""} ${
            act.exerciseName || ""
          } ${year.label || ""}`.toLowerCase();
          if (q && !hay.includes(q)) return;
          rows.push({
            yearLabel: year.label,
            period: act.period,
            date: act.date || "",
            exerciseName: act.exerciseName || "",
            activityTitle: act.title || "",
            activityType: act.activityType,
            unit: act.unit || "",
            studentId: res.studentId || "",
            firstName: res.firstName || "",
            lastName: res.lastName || "",
            gender: res.gender || "",
            gradeLevel: res.gradeLevel || "",
            scoreDisplay: formatScoreValue(res, act.activityType, act.unit),
            rawResult: res,
          });
        });
      });
    });

    return rows.sort((a, b) =>
      `${b.yearLabel} ${b.date}`.localeCompare(`${a.yearLabel} ${a.date}`)
    );
  }, [allYearData, historySearch]);

  if (!activeYear) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create or select a School Year first to view FitnessGram reports.
      </div>
    );
  }

  const handleExportMatrixCsv = () => {
    const headers = [
      "School Year",
      "Period",
      "Student ID",
      "Last Name",
      "First Name",
      "Gender",
      "Grade Level",
      "Group",
      ...exercises.map((ex) =>
        ex.defaultType === "time"
          ? `${ex.name} (Time)`
          : `${ex.name} (${ex.unit || "Count"})`
      ),
    ];

    const dataRows = filteredStudents.map((stu) => {
      const stuScores = scoreMatrix[stu.id] || {};
      return [
        activeYear.label,
        stu.period,
        stu.studentId || "",
        stu.lastName || "",
        stu.firstName || "",
        stu.gender || "",
        stu.gradeLevel || "",
        stu.group || "",
        ...exercises.map((ex) => {
          const r = stuScores[ex.id];
          if (!r) return "";
          if (r.status === "absent") return "Absent";
          if (r.status === "exempt") return "Exempt";
          if (r.activityType === "time") {
            return r.timeMs > 0 ? formatDuration(r.timeMs) : "";
          }
          return r.count != null ? String(r.count) : "";
        }),
      ];
    });

    const periodTag =
      periodFilter === "ALL" ? "AllPeriods" : `Period${periodFilter}`;
    downloadCsv(
      `MenifeeFit_${activeYear.label}_${periodTag}_FitnessGram_${scoreMode}.csv`,
      [headers, ...dataRows]
    );
  };

  const handleExportDetailedActivitiesCsv = () => {
    const headers = [
      "School Year",
      "Period",
      "Date",
      "Activity Title",
      "Exercise",
      "Type",
      "Student ID",
      "Last Name",
      "First Name",
      "Gender",
      "Grade Level",
      "Score",
      "Status",
    ];
    const rows = [];
    (activities || [])
      .filter(
        (act) =>
          periodFilter === "ALL" || Number(act.period) === Number(periodFilter)
      )
      .forEach((act) => {
        Object.values(act.results || {}).forEach((r) => {
          rows.push([
            activeYear.label,
            act.period,
            act.date || "",
            act.title || "",
            act.exerciseName || "",
            act.activityType,
            r.studentId || "",
            r.lastName || "",
            r.firstName || "",
            r.gender || "",
            r.gradeLevel || "",
            r.status === "recorded"
              ? act.activityType === "time"
                ? formatDuration(r.timeMs)
                : r.count ?? ""
              : "",
            r.status || "recorded",
          ]);
        });
      });

    downloadCsv(
      `MenifeeFit_${activeYear.label}_Detailed_Log.csv`,
      [headers, ...rows]
    );
  };

  return (
    <div className="space-y-5">
      {/* Report Mode Switcher & Actions */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSubTab("matrix")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subTab === "matrix"
                  ? "bg-[#0f4c81] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              FitnessGram Summary Matrix ({activeYear.label})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("studentHistory")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subTab === "studentHistory"
                  ? "bg-[#0f4c81] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Multi-Year Student History
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportMatrixCsv}
              className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-1.5 rounded-lg"
            >
              Export Summary CSV
            </button>
            <button
              type="button"
              onClick={handleExportDetailedActivitiesCsv}
              className="text-xs border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold px-3 py-1.5 rounded-lg"
            >
              Export Full Activity Log
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="text-xs border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold px-3 py-1.5 rounded-lg"
            >
              Print
            </button>
          </div>
        </div>

        {subTab === "matrix" && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <select
              value={periodFilter}
              onChange={(e) => {
                setPeriodFilter(e.target.value);
                if (e.target.value !== "ALL" && onSelectPeriod) {
                  onSelectPeriod(Number(e.target.value));
                }
              }}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
            >
              <option value="ALL">All 6 Periods</option>
              {PERIOD_NUMBERS.map((n) => (
                <option key={n} value={String(n)}>
                  Period {n}
                </option>
              ))}
            </select>

            <select
              value={scoreMode}
              onChange={(e) => setScoreMode(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
            >
              <option value="latest">Show Latest Score</option>
              <option value="best">Show Personal Best</option>
            </select>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or ID..."
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs ml-auto"
            />
          </div>
        )}
      </div>

      {/* MATRIX VIEW */}
      {subTab === "matrix" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print-sheet">
          <div className="p-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              {workspace?.schoolName || "Menifee-Fit"} • {activeYear.label} •{" "}
              {periodFilter === "ALL" ? "All Periods" : `Period ${periodFilter}`}{" "}
              ({scoreMode === "best" ? "Best Scores" : "Latest Scores"})
            </h3>
            <p className="text-xs text-slate-500">
              {filteredStudents.length} student(s) • {activities.length} total activities in {activeYear.label}
            </p>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No students found for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    {periodFilter === "ALL" && (
                      <th className="py-2.5 px-3">Per</th>
                    )}
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Gen</th>
                    <th className="py-2.5 px-3">Gr</th>
                    {exercises.map((ex) => (
                      <th key={ex.id} className="py-2.5 px-3 whitespace-nowrap">
                        {ex.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((stu) => {
                    const stuScores = scoreMatrix[stu.id] || {};
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        {periodFilter === "ALL" && (
                          <td className="py-2 px-3 font-semibold text-slate-500">
                            P{stu.period}
                          </td>
                        )}
                        <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {stu.lastName}, {stu.firstName}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">
                          {stu.studentId || "—"}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {stu.gender ? stu.gender.charAt(0) : "—"}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {stu.gradeLevel || "—"}
                        </td>
                        {exercises.map((ex) => {
                          const r = stuScores[ex.id];
                          const display = formatScoreValue(
                            r,
                            r?.activityType || ex.defaultType,
                            ""
                          );
                          return (
                            <td
                              key={ex.id}
                              className={`py-2 px-3 font-mono whitespace-nowrap ${
                                r?.status === "recorded"
                                  ? "font-bold text-slate-900"
                                  : "text-slate-400"
                              }`}
                            >
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MULTI-YEAR STUDENT HISTORY VIEW */}
      {subTab === "studentHistory" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Historical FitnessGram Lookup Across All School Years ({schoolYears.length} year{schoolYears.length === 1 ? "" : "s"})
              </h3>
              <p className="text-xs text-slate-500">
                Search by Student ID, Student Name, Exercise, or School Year to track growth across years.
              </p>
            </div>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search Student ID or Name..."
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs w-64"
            />
          </div>

          {loadingHistory ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Loading historical records across school years...
            </div>
          ) : historicalRecords.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No recorded FitnessGram entries match your search yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-2.5 px-3">School Year</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Period</th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-3">Student ID</th>
                    <th className="py-2.5 px-3">Grade</th>
                    <th className="py-2.5 px-3">Exercise</th>
                    <th className="py-2.5 px-3">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historicalRecords.slice(0, 200).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-bold text-[#0f4c81]">
                        {row.yearLabel}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{row.date}</td>
                      <td className="py-2 px-3 text-slate-600">
                        P{row.period}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {row.lastName}, {row.firstName}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-500">
                        {row.studentId || "—"}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {row.gradeLevel || "—"}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        {row.exerciseName}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-800">
                        {row.scoreDisplay}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
