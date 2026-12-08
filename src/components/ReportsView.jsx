import { useEffect, useMemo, useState } from "react";
import {
  createReportBatch,
  deleteReportBatch,
  fetchAllYearsActivities,
  subscribeReportBatches,
} from "../lib/dataStore";
import { DEFAULT_EXERCISES, PERIOD_NUMBERS } from "../lib/defaults";
import {
  downloadCsv,
  formatDuration,
  formatScoreValue,
  normalizeGender,
} from "../lib/formatters";
import {
  buildClassActivitySummary,
  buildStudentProgressSnapshot,
} from "../lib/reportUtils";
import { getResolvedFitnessStandards } from "../lib/fitnessStandards";
import { downloadStudentReportsZip } from "../lib/batchZipPdf";
import {
  getSchoolTeachers,
  getStudentOwnerUid,
  getTeacherLabel,
  isStudentInMyScope,
} from "../lib/schoolHelpers";
import StudentProgressCard from "./StudentProgressCard";
import BatchReportViewer from "./BatchReportViewer";

export default function ReportsView({
  user,
  workspace,
  schoolYears = [],
  activeYear,
  students = [],
  activities = [],
  selectedPeriod = 1,
  onSelectPeriod,
  currentTeacherUid = "",
  isSchoolPublicRecordsLive = false,
  publicRecordsPageUrl = "",
  togglingPublicRecords = false,
  onToggleSchoolPublicRecords,
  onOpenPublicRecords,
  demoMode = false,
}) {
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [subTab, setSubTab] = useState("classSummary"); // classSummary | studentReports | schoolRankings | matrix | studentHistory
  const [teacherScope, setTeacherScope] = useState("mine"); // "mine" | "school"
  const [teacherFilterUid, setTeacherFilterUid] = useState("ALL");
  const [periodFilter, setPeriodFilter] = useState(String(selectedPeriod || 1)); // "ALL" | "1".."6"
  const [scoreMode, setScoreMode] = useState("latest"); // "latest" | "best"
  const [searchQuery, setSearchQuery] = useState("");

  // School Rankings (Gender & Grade) state
  const [rankExerciseId, setRankExerciseId] = useState("");
  const [rankScoreMode, setRankScoreMode] = useState("best"); // "best" | "latest"
  const [rankGenderFilter, setRankGenderFilter] = useState("ALL");
  const [rankGradeFilter, setRankGradeFilter] = useState("ALL");
  const [rankSortOrder, setRankSortOrder] = useState("overall"); // "overall" | "gradeGender"

  // Class Summary per Activity state
  const [summaryMode, setSummaryMode] = useState("activity"); // "activity" | "exercise"
  const [selectedActivityId, setSelectedActivityId] = useState("");
  const [selectedSummaryExerciseId, setSelectedSummaryExerciseId] = useState("");

  // Individual & Batch Progress Reports state
  const [reportScope, setReportScope] = useState("fitness_tests"); // "fitness_tests" | "full_year" | "exercise"
  const [selectedFitnessTestIds, setSelectedFitnessTestIds] = useState([]);
  const [reportExerciseId, setReportExerciseId] = useState("");
  const [batchSelectedIds, setBatchSelectedIds] = useState([]);
  const [previewStudentId, setPreviewStudentId] = useState("");
  const [activeInlineBatch, setActiveInlineBatch] = useState(null);
  const [creatingLink, setCreatingLink] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [zipFeedback, setZipFeedback] = useState("");
  const [latestGeneratedLink, setLatestGeneratedLink] = useState(null);
  const [savedBatches, setSavedBatches] = useState([]);

  // Multi-year student history state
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

  const brandColor = workspace?.themeColor || "#0f4c81";
  const logoDataUrl = workspace?.logoDataUrl || "";
  const schoolStandards = useMemo(
    () => getResolvedFitnessStandards(workspace),
    [workspace]
  );

  const fitnessTests = useMemo(
    () => (Array.isArray(activeYear?.fitnessTests) ? activeYear.fitnessTests : []),
    [activeYear?.fitnessTests]
  );

  // Default selected Fitness Tests to all configured tests in the active school year
  useEffect(() => {
    setSelectedFitnessTestIds((prev) => {
      const valid = prev.filter((id) => fitnessTests.some((t) => t.id === id));
      if (valid.length > 0) return valid;
      if (fitnessTests.length > 0) return [fitnessTests[0].id];
      return [];
    });
  }, [fitnessTests]);

  const effectiveReportScope =
    reportScope === "fitness_tests" && fitnessTests.length === 0
      ? "full_year"
      : reportScope;

  const selectedTestsOrdered = useMemo(
    () => fitnessTests.filter((t) => selectedFitnessTestIds.includes(t.id)),
    [fitnessTests, selectedFitnessTestIds]
  );

  const schoolTeachers = useMemo(
    () => getSchoolTeachers(workspace),
    [workspace]
  );

  const availableGrades = useMemo(() => {
    const set = new Set();
    (Array.isArray(students) ? students : []).forEach((s) => {
      const g = String(s.gradeLevel || "").trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );
  }, [students]);

  useEffect(() => {
    if (!selectedSummaryExerciseId && exercises[0]?.id) {
      setSelectedSummaryExerciseId(exercises[0].id);
    }
    if (!reportExerciseId && exercises[0]?.id) {
      setReportExerciseId(exercises[0].id);
    }
    if (!rankExerciseId && exercises[0]?.id) {
      setRankExerciseId(exercises[0].id);
    }
  }, [exercises, selectedSummaryExerciseId, reportExerciseId, rankExerciseId]);

  useEffect(() => {
    if (periodFilter !== "ALL") {
      setPeriodFilter(String(selectedPeriod || 1));
    }
  }, [selectedPeriod]);

  useEffect(() => {
    if (!workspace?.id) return;
    return subscribeReportBatches(workspace.id, setSavedBatches, demoMode);
  }, [workspace?.id, demoMode]);

  // Activities filtered by selected period and teacher scope
  const periodFilteredActivities = useMemo(() => {
    return (Array.isArray(activities) ? activities : []).filter((a) => {
      if (periodFilter !== "ALL" && Number(a.period) !== Number(periodFilter)) {
        return false;
      }
      if (teacherScope === "mine" && currentTeacherUid) {
        const owner = a.teacherUid || workspace?.ownerUid || "";
        if (owner && owner !== currentTeacherUid) return false;
      } else if (teacherScope === "school" && teacherFilterUid !== "ALL") {
        const owner = a.teacherUid || workspace?.ownerUid || "";
        if (owner !== teacherFilterUid) return false;
      }
      return true;
    });
  }, [
    activities,
    periodFilter,
    teacherScope,
    teacherFilterUid,
    currentTeacherUid,
    workspace?.ownerUid,
  ]);

  // Default selectedActivityId to most recent matching activity
  useEffect(() => {
    if (
      periodFilteredActivities.length > 0 &&
      !periodFilteredActivities.some((a) => a.id === selectedActivityId)
    ) {
      setSelectedActivityId(periodFilteredActivities[0].id);
    } else if (periodFilteredActivities.length === 0) {
      setSelectedActivityId("");
    }
  }, [periodFilteredActivities, selectedActivityId]);

  // Cross-year student history fetch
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
        if (teacherScope === "mine") {
          if (!isStudentInMyScope(s, currentTeacherUid, workspace)) return false;
        } else if (teacherFilterUid !== "ALL") {
          if (getStudentOwnerUid(s, workspace) !== teacherFilterUid) {
            return false;
          }
        }
        if (periodFilter !== "ALL" && Number(s.period) !== Number(periodFilter)) {
          return false;
        }
        if (!q) return true;
        const hay = `${s.firstName || ""} ${s.lastName || ""} ${
          s.gradeLevel || ""
        } ${s.group || ""}`.toLowerCase();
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
  }, [
    students,
    teacherScope,
    teacherFilterUid,
    currentTeacherUid,
    workspace,
    periodFilter,
    searchQuery,
  ]);

  // School-Wide (or Scoped) Rankings by Exercise, Gender & Grade Level
  const selectedRankExercise = useMemo(
    () => exercises.find((e) => e.id === rankExerciseId) || exercises[0],
    [exercises, rankExerciseId]
  );

  const schoolRankingData = useMemo(() => {
    if (!selectedRankExercise) {
      return { isTimed: false, unit: "", rows: [], breakdownCards: [] };
    }
    const exId = selectedRankExercise.id;
    const isTimed = selectedRankExercise.defaultType === "time";
    const unit = selectedRankExercise.unit || "";

    // Gather best or latest score for each student across ALL activities for this exercise
    const chronological = [...(activities || [])]
      .filter((a) => a.exerciseId === exId)
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

    const scoreByStudentId = new Map();
    chronological.forEach((act) => {
      const actTimed = act.activityType === "time";
      Object.entries(act.results || {}).forEach(([stuId, res]) => {
        if (!res || res.status !== "recorded") return;
        const val = actTimed
          ? Number(res.timeMs) > 0
            ? Number(res.timeMs)
            : null
          : res.count !== null && res.count !== undefined && res.count !== ""
          ? Number(res.count)
          : null;
        if (val === null || Number.isNaN(val)) return;

        const prev = scoreByStudentId.get(stuId);
        if (!prev) {
          scoreByStudentId.set(stuId, {
            value: val,
            date: act.date || "",
            isTimed: actTimed,
            unit: act.unit || unit,
          });
          return;
        }
        if (rankScoreMode === "latest") {
          scoreByStudentId.set(stuId, {
            value: val,
            date: act.date || "",
            isTimed: actTimed,
            unit: act.unit || unit,
          });
          return;
        }
        // Personal Best
        const isBetter = actTimed ? val < prev.value : val > prev.value;
        if (isBetter) {
          scoreByStudentId.set(stuId, {
            value: val,
            date: act.date || "",
            isTimed: actTimed,
            unit: act.unit || unit,
          });
        }
      });
    });

    const q = searchQuery.trim().toLowerCase();
    const rawRows = (Array.isArray(students) ? students : [])
      .filter((s) => {
        if (teacherScope === "mine") {
          if (!isStudentInMyScope(s, currentTeacherUid, workspace)) return false;
        } else if (teacherFilterUid !== "ALL") {
          if (getStudentOwnerUid(s, workspace) !== teacherFilterUid) {
            return false;
          }
        }
        if (periodFilter !== "ALL" && Number(s.period) !== Number(periodFilter)) {
          return false;
        }
        const normGen = normalizeGender(s.gender);
        if (rankGenderFilter !== "ALL" && normGen !== rankGenderFilter) {
          return false;
        }
        if (
          rankGradeFilter !== "ALL" &&
          String(s.gradeLevel || "").trim() !== rankGradeFilter
        ) {
          return false;
        }
        if (q) {
          const hay = `${s.firstName || ""} ${s.lastName || ""} ${
            s.gradeLevel || ""
          }`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return scoreByStudentId.has(s.id);
      })
      .map((s) => {
        const hit = scoreByStudentId.get(s.id);
        const normGen = normalizeGender(s.gender) || "Unspecified";
        const gradeStr = String(s.gradeLevel || "").trim() || "—";
        return {
          id: s.id,
          firstName: s.firstName || "",
          lastName: s.lastName || "",
          gender: normGen,
          gradeLevel: gradeStr,
          period: s.period,
          teacherName: getTeacherLabel(
            workspace,
            getStudentOwnerUid(s, workspace),
            s.teacherName
          ),
          value: hit.value,
          date: hit.date,
          isTimed: hit.isTimed,
          displayScore: hit.isTimed
            ? formatDuration(hit.value)
            : `${hit.value}${hit.unit ? ` ${hit.unit}` : ""}`,
        };
      });

    // Sort best-first to assign overall ranks and grade+gender ranks
    const overallSorted = [...rawRows].sort((a, b) =>
      isTimed ? a.value - b.value : b.value - a.value
    );

    const groupCounters = {};
    const groupStats = {};
    const rankedRows = overallSorted.map((row, idx) => {
      const ggKey = `${row.gradeLevel}|${row.gender}`;
      groupCounters[ggKey] = (groupCounters[ggKey] || 0) + 1;
      if (!groupStats[ggKey]) {
        groupStats[ggKey] = {
          key: ggKey,
          gradeLevel: row.gradeLevel,
          gender: row.gender,
          leaderName: `${row.firstName} ${row.lastName}`,
          leaderScore: row.displayScore,
          values: [],
        };
      }
      groupStats[ggKey].values.push(row.value);
      return {
        ...row,
        overallRank: idx + 1,
        groupRank: groupCounters[ggKey],
      };
    });

    const displayRows =
      rankSortOrder === "gradeGender"
        ? [...rankedRows].sort((a, b) => {
            const gCmp = a.gradeLevel.localeCompare(b.gradeLevel, undefined, {
              numeric: true,
            });
            if (gCmp !== 0) return gCmp;
            const genCmp = a.gender.localeCompare(b.gender);
            if (genCmp !== 0) return genCmp;
            return a.groupRank - b.groupRank;
          })
        : rankedRows;

    const breakdownCards = Object.values(groupStats)
      .sort((a, b) => {
        const gCmp = a.gradeLevel.localeCompare(b.gradeLevel, undefined, {
          numeric: true,
        });
        if (gCmp !== 0) return gCmp;
        return a.gender.localeCompare(b.gender);
      })
      .map((grp) => {
        const avg =
          grp.values.reduce((sum, v) => sum + v, 0) / grp.values.length;
        return {
          ...grp,
          count: grp.values.length,
          avgDisplay: isTimed
            ? formatDuration(avg)
            : `${Number(avg.toFixed(1))}${unit ? ` ${unit}` : ""}`,
        };
      });

    return { isTimed, unit, rows: displayRows, breakdownCards };
  }, [
    selectedRankExercise,
    activities,
    students,
    teacherScope,
    teacherFilterUid,
    currentTeacherUid,
    workspace,
    periodFilter,
    rankScoreMode,
    rankGenderFilter,
    rankGradeFilter,
    rankSortOrder,
    searchQuery,
  ]);

  // Class Summary computation
  const selectedActivityObj = useMemo(
    () =>
      periodFilteredActivities.find((a) => a.id === selectedActivityId) || null,
    [periodFilteredActivities, selectedActivityId]
  );

  const selectedSummaryExerciseObj = useMemo(
    () => exercises.find((e) => e.id === selectedSummaryExerciseId) || exercises[0],
    [exercises, selectedSummaryExerciseId]
  );

  const classSummary = useMemo(
    () =>
      buildClassActivitySummary({
        students: filteredStudents,
        activities: periodFilteredActivities,
        mode: summaryMode,
        selectedActivityId,
        selectedExercise: selectedSummaryExerciseObj,
      }),
    [
      filteredStudents,
      periodFilteredActivities,
      summaryMode,
      selectedActivityId,
      selectedSummaryExerciseObj,
    ]
  );

  // Matrix computation
  const scoreMatrix = useMemo(() => {
    const map = {};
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
        } else if (Number(res.count) > Number(prev.count)) {
          map[stuDocId][exId] = {
            ...res,
            activityType: act.activityType,
            unit: act.unit,
            date: act.date,
          };
        }
      });
    });

    return map;
  }, [activities, scoreMode]);

  // Cross-year student history rows
  const historicalRecords = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const rows = [];
    allYearData.forEach(({ year, activities: yrActs }) => {
      (yrActs || []).forEach((act) => {
        Object.values(act.results || {}).forEach((res) => {
          if (!res) return;
          const fullName = `${res.firstName || ""} ${res.lastName || ""}`.trim();
          const hay = `${fullName} ${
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
            firstName: res.firstName || "",
            lastName: res.lastName || "",
            gender: res.gender || "",
            gradeLevel: res.gradeLevel || "",
            scoreDisplay: formatScoreValue(res, act.activityType, act.unit),
          });
        });
      });
    });

    return rows.sort((a, b) =>
      `${b.yearLabel} ${b.date}`.localeCompare(`${a.yearLabel} ${a.date}`)
    );
  }, [allYearData, historySearch]);

  // Single-student preview snapshot
  const previewStudent = useMemo(
    () =>
      (students || []).find((s) => s.id === previewStudentId) ||
      filteredStudents[0] ||
      null,
    [students, previewStudentId, filteredStudents]
  );

  const previewSnapshot = useMemo(() => {
    if (!previewStudent) return null;
    return buildStudentProgressSnapshot({
      student: previewStudent,
      activities,
      exercises,
      scope: effectiveReportScope,
      exerciseIdFilter: reportExerciseId,
      selectedTests: selectedTestsOrdered,
      standards: schoolStandards,
    });
  }, [
    previewStudent,
    activities,
    exercises,
    effectiveReportScope,
    reportExerciseId,
    selectedTestsOrdered,
    schoolStandards,
  ]);

  if (!activeYear) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create or select a School Year first to view FitnessGram reports.
      </div>
    );
  }

  // Full-screen 1-per-page Batch Print View
  if (activeInlineBatch) {
    return (
      <BatchReportViewer
        inlineBatch={activeInlineBatch}
        onClose={() => setActiveInlineBatch(null)}
        demoMode={demoMode}
      />
    );
  }

  const periodLabelText =
    periodFilter === "ALL" ? "All Periods (1–6)" : `Period ${periodFilter}`;

  const buildReportTitle = () => {
    if (effectiveReportScope === "fitness_tests" && selectedTestsOrdered.length > 0) {
      if (selectedTestsOrdered.length === 1) {
        return `${selectedTestsOrdered[0].name} Report`;
      }
      return `Fitness Test Progression (${selectedTestsOrdered
        .map((t) => t.name)
        .join(" vs. ")})`;
    }
    if (effectiveReportScope === "exercise") {
      const ex = exercises.find((e) => e.id === reportExerciseId);
      return `${ex?.name || "Activity"} Progress Report`;
    }
    return "Full-Year FitnessGram Progress Report";
  };

  const buildZipTestSlug = () => {
    if (effectiveReportScope === "fitness_tests" && selectedTestsOrdered.length > 0) {
      if (selectedTestsOrdered.length === 1) {
        return selectedTestsOrdered[0].name;
      }
      if (selectedTestsOrdered.length === 2) {
        return selectedTestsOrdered.map((t) => t.name).join("_vs_");
      }
      return `${selectedTestsOrdered[0].name}_to_${selectedTestsOrdered[selectedTestsOrdered.length - 1].name}`;
    }
    if (effectiveReportScope === "exercise") {
      const ex = exercises.find((e) => e.id === reportExerciseId);
      return ex?.name || "Activity_Report";
    }
    return "Full_Year_Fitness_Report";
  };

  const buildBatchPayloadForStudents = (targetStudents) => {
    const snapshots = targetStudents.map((stu) =>
      buildStudentProgressSnapshot({
        student: stu,
        activities,
        exercises,
        scope: effectiveReportScope,
        exerciseIdFilter: reportExerciseId,
        selectedTests: selectedTestsOrdered,
        standards: schoolStandards,
      })
    );
    return {
      reportTitle: buildReportTitle(),
      scope: effectiveReportScope,
      exerciseId: effectiveReportScope === "exercise" ? reportExerciseId : "",
      fitnessTestIds:
        effectiveReportScope === "fitness_tests"
          ? selectedTestsOrdered.map((t) => t.id)
          : [],
      schoolName: workspace?.schoolName || "Menifee-Fit PE",
      workspaceName: workspace?.name || "",
      logoDataUrl,
      themeColor: brandColor,
      schoolYearLabel: activeYear.label,
      periodLabel: periodLabelText,
      studentCount: snapshots.length,
      generatedDate: new Date().toLocaleDateString(),
      createdByEmail: user?.email || "",
      snapshots,
    };
  };

  const handleToggleFitnessTest = (testId) => {
    setSelectedFitnessTestIds((prev) => {
      if (prev.includes(testId)) {
        if (prev.length === 1) return prev; // Keep at least 1 test checked
        return prev.filter((id) => id !== testId);
      }
      return [...prev, testId];
    });
  };

  const handleDownloadZipBatch = async (targetList) => {
    if (!targetList || targetList.length === 0) {
      alert("Select at least one student first (or click Select ALL).");
      return;
    }
    setExportingZip(true);
    setZipFeedback("");
    try {
      const payload = buildBatchPayloadForStudents(targetList);
      const res = await downloadStudentReportsZip({
        batchPayload: payload,
        testSlug: buildZipTestSlug(),
      });
      setZipFeedback(
        `Downloaded ${res.zipFilename} with ${res.fileCount} individual student PDF report${
          res.fileCount === 1 ? "" : "s"
        } (each named LastName_FirstName_-_Test.pdf for easy emailing).`
      );
    } catch (err) {
      alert("Could not generate ZIP of student PDFs: " + (err?.message || err));
    } finally {
      setExportingZip(false);
    }
  };

  const selectedBatchStudents = filteredStudents.filter((s) =>
    batchSelectedIds.includes(s.id)
  );

  const handleToggleStudentCheck = (id) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleOpenBatchPrintView = (targetList) => {
    if (!targetList || targetList.length === 0) {
      alert("Select at least one student first (or click Select All).");
      return;
    }
    const payload = buildBatchPayloadForStudents(targetList);
    setActiveInlineBatch(payload);
  };

  const handleCreateShareableBatchLink = async (targetList) => {
    if (!targetList || targetList.length === 0) {
      alert("Select at least one student first (or click Select All).");
      return;
    }
    setCreatingLink(true);
    setLatestGeneratedLink(null);
    try {
      const payload = buildBatchPayloadForStudents(targetList);
      const saved = await createReportBatch(workspace.id, payload, demoMode);
      const url = `${window.location.origin}${window.location.pathname}?report=${encodeURIComponent(
        `${workspace.id}:${saved.id}`
      )}`;
      setLatestGeneratedLink({
        id: saved.id,
        url,
        title: payload.reportTitle,
        studentCount: payload.studentCount,
        periodLabel: payload.periodLabel,
        batchData: saved,
      });
    } catch (err) {
      alert("Could not generate shareable report link: " + err.message);
    } finally {
      setCreatingLink(false);
    }
  };

  const buildMailtoHref = (linkInfo) => {
    const to = encodeURIComponent(user?.email || "");
    const subject = encodeURIComponent(
      `Menifee-Fit Batch Report: ${linkInfo.title} — ${linkInfo.periodLabel} (${linkInfo.studentCount} students)`
    );
    const body = encodeURIComponent(
      `Hi,\n\nYour Menifee-Fit batch progress report (${linkInfo.studentCount} student(s) — ${linkInfo.periodLabel}, ${activeYear.label}) is ready to view and print (1 student per page / Save as PDF):\n\n${linkInfo.url}\n\nNote: Sign into Menifee-Fit with your teacher account to open this report link.\n`
    );
    return `mailto:${to}?subject=${subject}&body=${body}`;
  };

  const handleExportClassSummaryCsv = () => {
    const label =
      summaryMode === "activity"
        ? selectedActivityObj?.title || "Activity"
        : selectedSummaryExerciseObj?.name || "Exercise";
    const rows = [
      ["Class Activity Summary", label],
      ["School Year", activeYear.label, "Period", periodLabelText],
      [
        "Assessed",
        `${classSummary.recordedCount} / ${classSummary.totalTargeted}`,
        "Class Average",
        classSummary.avgDisplay,
        "Class Best",
        classSummary.bestDisplay,
      ],
      [],
      [
        "Rank",
        "Last Name",
        "First Name",
        "Gender",
        "Grade",
        "Date",
        "Score",
        "Status",
      ],
      ...classSummary.rows.map((r, idx) => [
        r.value !== null ? idx + 1 : "",
        r.lastName,
        r.firstName,
        normalizeGender(r.gender) || "",
        r.gradeLevel,
        r.date,
        r.displayScore,
        r.status,
      ]),
    ];
    downloadCsv(
      `MenifeeFit_${activeYear.label}_ClassSummary_${label.replace(/\s+/g, "_")}.csv`,
      rows
    );
  };

  const handleExportMatrixCsv = () => {
    const headers = [
      "School Year",
      "Period",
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
        stu.lastName || "",
        stu.firstName || "",
        normalizeGender(stu.gender) || "",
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

  const BrandReportBanner = ({ title, subtitle }) => (
    <div
      className="p-4 border-b-2 flex flex-wrap items-center justify-between gap-3"
      style={{ borderColor: brandColor }}
    >
      <div className="flex items-center gap-3">
        {logoDataUrl && (
          <img
            src={logoDataUrl}
            alt="School logo"
            className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
          />
        )}
        <div>
          <div
            className="text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: brandColor }}
          >
            {workspace?.schoolName || "Menifee-Fit PE"}
          </div>
          <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="text-right text-xs text-slate-500">
        <div className="font-bold text-slate-700">{activeYear.label}</div>
        <div>{periodLabelText}</div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Public Student Records Opt-In Banner */}
      {onToggleSchoolPublicRecords && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900">
                🏆 Public Student Records Page
              </span>
              <span
                className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                  isSchoolPublicRecordsLive
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {isSchoolPublicRecordsLive ? "Live on /records" : "Private"}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              {isSchoolPublicRecordsLive
                ? "Your school's anonymous records (exercise, reps/time by school, period, teacher & gender—zero student names) are publicly viewable at /records with no sign-in required."
                : "Your school's public records page is currently private. Turn this on to publish anonymous school & period records at /records."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={togglingPublicRecords}
              onClick={() =>
                onToggleSchoolPublicRecords(!isSchoolPublicRecordsLive)
              }
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition disabled:opacity-50 ${
                isSchoolPublicRecordsLive
                  ? "bg-emerald-700 hover:bg-emerald-800 text-white"
                  : "bg-[#0f4c81] hover:bg-[#0c3e69] text-white"
              }`}
            >
              {togglingPublicRecords
                ? "Updating..."
                : isSchoolPublicRecordsLive
                ? "✓ Public (Make Private)"
                : "Publish to Public /records"}
            </button>

            {isSchoolPublicRecordsLive && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const directUrl = workspace?.id
                      ? `${publicRecordsPageUrl}?school=${encodeURIComponent(
                          workspace.id
                        )}`
                      : publicRecordsPageUrl;
                    navigator.clipboard.writeText(directUrl);
                    setCopiedPublicLink("link");
                    setTimeout(() => setCopiedPublicLink(false), 2000);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                >
                  {copiedPublicLink === "link" ? "Copied Link!" : "Copy Public Link"}
                </button>
                {onOpenPublicRecords && (
                  <button
                    type="button"
                    onClick={onOpenPublicRecords}
                    className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 text-xs font-bold"
                  >
                    Open Public /records
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Report Mode Switcher & Shared Period Filter */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "classSummary", label: "Class Summary" },
              {
                id: "studentReports",
                label: "Individual & Batch Reports",
              },
              { id: "schoolRankings", label: "School Rankings (Gender & Grade)" },
              { id: "matrix", label: "FitnessGram Matrix" },
              { id: "studentHistory", label: "Multi-Year History" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  if (tab.id === "schoolRankings") {
                    setTeacherScope("school");
                    setPeriodFilter("ALL");
                  }
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                  subTab === tab.id
                    ? "bg-[#0f4c81] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {subTab !== "studentHistory" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setTeacherScope("mine");
                    setTeacherFilterUid("ALL");
                    setBatchSelectedIds([]);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    teacherScope === "mine"
                      ? "bg-[#0f4c81] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  My Classes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTeacherScope("school");
                    setBatchSelectedIds([]);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    teacherScope === "school"
                      ? "bg-[#0f4c81] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All School
                </button>
              </div>

              {teacherScope === "school" && schoolTeachers.length > 1 && (
                <select
                  value={teacherFilterUid}
                  onChange={(e) => {
                    setTeacherFilterUid(e.target.value);
                    setBatchSelectedIds([]);
                  }}
                  className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
                >
                  <option value="ALL">All Teachers</option>
                  {schoolTeachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={periodFilter}
                onChange={(e) => {
                  setPeriodFilter(e.target.value);
                  setBatchSelectedIds([]);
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

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name..."
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* 1. CLASS SUMMARY PER ACTIVITY */}
      {subTab === "classSummary" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-wrap items-end justify-between gap-3 no-print">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Summary Mode
                </label>
                <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setSummaryMode("activity")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      summaryMode === "activity"
                        ? "bg-white text-[#0f4c81] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    Specific Activity Session
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryMode("exercise")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      summaryMode === "exercise"
                        ? "bg-white text-[#0f4c81] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    By Exercise (Latest)
                  </button>
                </div>
              </div>

              {summaryMode === "activity" ? (
                <div className="min-w-[240px]">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Activity Session
                  </label>
                  <select
                    value={selectedActivityId}
                    onChange={(e) => setSelectedActivityId(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                  >
                    {periodFilteredActivities.length === 0 ? (
                      <option value="">No activities recorded yet</option>
                    ) : (
                      periodFilteredActivities.map((act) => (
                        <option key={act.id} value={act.id}>
                          {act.date} — {act.title} (P{act.period})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="min-w-[220px]">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    FitnessGram / PE Exercise
                  </label>
                  <select
                    value={selectedSummaryExerciseId}
                    onChange={(e) => setSelectedSummaryExerciseId(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportClassSummaryCsv}
                className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-2 rounded-xl"
              >
                Export Summary CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-2 rounded-xl"
              >
                Print Summary
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print-sheet">
            <BrandReportBanner
              title={
                summaryMode === "activity"
                  ? `Class Activity Summary — ${
                      selectedActivityObj?.title || "No Activity Selected"
                    }`
                  : `Class Exercise Summary — ${
                      selectedSummaryExerciseObj?.name || ""
                    }`
              }
              subtitle={
                summaryMode === "activity" && selectedActivityObj
                  ? `${selectedActivityObj.exerciseName} • Date: ${selectedActivityObj.date}`
                  : `Latest recorded ${
                      selectedSummaryExerciseObj?.name || ""
                    } score per student`
              }
            />

            {/* KPI Cards */}
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 bg-slate-50 border-b border-slate-200">
              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Assessed
                </div>
                <div className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {classSummary.recordedCount} / {classSummary.totalTargeted}
                </div>
                <div className="text-[11px] text-slate-500">
                  {classSummary.totalTargeted > 0
                    ? `${Math.round(
                        (classSummary.recordedCount / classSummary.totalTargeted) *
                          100
                      )}% complete`
                    : "0%"}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Class Average
                </div>
                <div className="text-lg font-extrabold text-[#0f4c81] font-mono mt-0.5">
                  {classSummary.avgDisplay}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Class Best
                </div>
                <div className="text-lg font-extrabold text-emerald-700 font-mono mt-0.5">
                  {classSummary.bestDisplay}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Range
                </div>
                <div className="text-sm font-extrabold text-slate-800 font-mono mt-1">
                  {classSummary.rangeDisplay}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Female / Male Avg
                </div>
                <div className="text-xs font-bold font-mono text-slate-800 mt-1 space-y-0.5">
                  <div>F: {classSummary.femaleAvgDisplay}</div>
                  <div>M: {classSummary.maleAvgDisplay}</div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Absent / Exempt
                </div>
                <div className="text-lg font-extrabold text-slate-700 mt-0.5">
                  {classSummary.absentCount} / {classSummary.exemptCount}
                </div>
              </div>
            </div>

            {/* Ranked Class Results Table */}
            {classSummary.rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No student scores found for this selection yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 px-3">Rank</th>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Gender</th>
                      <th className="py-2.5 px-3">Grade</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Score</th>
                      <th className="py-2.5 px-3 text-right">vs. Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classSummary.rows.map((r, idx) => {
                      let vsAvg = "—";
                      let vsPositive = null;
                      if (r.value !== null && classSummary.avgNumeric !== null) {
                        const diff = r.value - classSummary.avgNumeric;
                        if (classSummary.isTimed) {
                          const sec = Math.abs(diff) / 1000;
                          vsAvg = `${diff <= 0 ? "-" : "+"}${sec.toFixed(1)}s`;
                          vsPositive = diff <= 0;
                        } else {
                          vsAvg = `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}`;
                          vsPositive = diff >= 0;
                        }
                      }
                      return (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-bold text-slate-400">
                            {r.value !== null ? `#${idx + 1}` : "—"}
                          </td>
                          <td className="py-2 px-3 font-bold text-[17px] print:text-xs text-slate-900">
                            {r.lastName}, {r.firstName}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {normalizeGender(r.gender) || "—"}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {r.gradeLevel || "—"}
                          </td>
                          <td className="py-2 px-3 text-slate-500">
                            {r.date || "—"}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-bold ${
                              r.value !== null
                                ? "text-slate-900"
                                : "text-slate-400 font-normal"
                            }`}
                          >
                            {r.displayScore}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            <span
                              className={
                                vsPositive === true
                                  ? "text-emerald-700 font-semibold"
                                  : vsPositive === false
                                  ? "text-amber-700"
                                  : "text-slate-400"
                              }
                            >
                              {vsAvg}
                            </span>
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
      )}

      {/* 2. INDIVIDUAL & BATCH STUDENT PROGRESS REPORTS */}
      {subTab === "studentReports" && (
        <div className="space-y-5">
          {/* Controls & Batch Selector */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-4 no-print">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Progress Report Scope
                  </label>
                  <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setReportScope("fitness_tests")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        effectiveReportScope === "fitness_tests"
                          ? "bg-white text-[#0f4c81] shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      📋 By Fitness Test(s)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportScope("full_year")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        effectiveReportScope === "full_year"
                          ? "bg-white text-[#0f4c81] shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      Whole-Year Snapshot (All Activities)
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportScope("exercise")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        effectiveReportScope === "exercise"
                          ? "bg-white text-[#0f4c81] shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      By Specific Exercise
                    </button>
                  </div>
                </div>

                {effectiveReportScope === "exercise" && (
                  <div className="min-w-[200px]">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Exercise
                    </label>
                    <select
                      value={reportExerciseId}
                      onChange={(e) => setReportExerciseId(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Batch Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingZip || selectedBatchStudents.length === 0}
                  onClick={() => handleDownloadZipBatch(selectedBatchStudents)}
                  className="px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 text-white text-xs font-bold shadow-xs"
                >
                  {exportingZip
                    ? "Building ZIP..."
                    : `📦 Download ZIP of Student PDFs (${selectedBatchStudents.length})`}
                </button>
                <button
                  type="button"
                  disabled={selectedBatchStudents.length === 0}
                  onClick={() => handleOpenBatchPrintView(selectedBatchStudents)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-bold"
                >
                  Print / Save PDF ({selectedBatchStudents.length})
                </button>
                <button
                  type="button"
                  disabled={creatingLink || selectedBatchStudents.length === 0}
                  onClick={() =>
                    handleCreateShareableBatchLink(selectedBatchStudents)
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-40 text-white text-xs font-bold"
                >
                  {creatingLink
                    ? "Creating Link..."
                    : `Shareable Link (${selectedBatchStudents.length})`}
                </button>
              </div>
            </div>

            {/* Fitness Test Multi-Select Picker (1 Test = Test Report, 2+ Tests = Progression Comparison) */}
            {reportScope === "fitness_tests" && (
              <div className="bg-violet-50/70 border border-violet-200 rounded-xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-violet-950">
                      Select 1 Fitness Test (Single Report) or 2+ Tests (Progression &amp; Differences)
                    </div>
                    <p className="text-[11px] text-violet-900/80">
                      {fitnessTests.length === 0
                        ? "No Fitness Tests configured yet—create them under School Settings & Years (or inside Activities → + New Activity → + New Test)."
                        : selectedTestsOrdered.length === 1
                        ? `Single-Test Report: showing all activities assigned to "${selectedTestsOrdered[0].name}" with your school's Passing / Performance levels.`
                        : `Multi-Test Progression Report: comparing ${selectedTestsOrdered
                            .map((t) => t.name)
                            .join(" → ")} side-by-side with score differences & progression.`}
                    </p>
                  </div>
                  {fitnessTests.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFitnessTestIds(fitnessTests.map((t) => t.id))
                      }
                      className="text-xs font-bold text-violet-800 hover:underline shrink-0"
                    >
                      Select All ({fitnessTests.length})
                    </button>
                  )}
                </div>

                {fitnessTests.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fitnessTests.map((ft) => {
                      const checked = selectedFitnessTestIds.includes(ft.id);
                      const actCount = activities.filter(
                        (a) => a.fitnessTestId === ft.id
                      ).length;
                      return (
                        <button
                          key={ft.id}
                          type="button"
                          onClick={() => handleToggleFitnessTest(ft.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                            checked
                              ? "bg-violet-700 border-violet-800 text-white shadow-xs"
                              : "bg-white border-violet-300 text-violet-900 hover:bg-violet-100"
                          }`}
                        >
                          <span>{checked ? "☑" : "☐"}</span>
                          <span>{ft.name}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                              checked
                                ? "bg-white/20 text-white"
                                : "bg-violet-100 text-violet-800"
                            }`}
                          >
                            {actCount} act
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {zipFeedback && (
              <div className="bg-indigo-50 border border-indigo-200 text-indigo-950 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
                <span>✓ {zipFeedback}</span>
                <button
                  type="button"
                  onClick={() => setZipFeedback("")}
                  className="text-indigo-800 hover:underline font-bold"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Latest Generated Shareable Link Banner */}
            {latestGeneratedLink && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-emerald-900">
                      Batch Report Link Ready ({latestGeneratedLink.studentCount}{" "}
                      student{latestGeneratedLink.studentCount === 1 ? "" : "s"} — 1 page per student)
                    </div>
                    <div className="text-[11px] font-mono text-emerald-800 break-all mt-0.5">
                      {latestGeneratedLink.url}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(latestGeneratedLink.url);
                        alert("Report link copied to clipboard!");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                    >
                      Copy Link
                    </button>
                    <a
                      href={buildMailtoHref(latestGeneratedLink)}
                      className="px-3 py-1.5 rounded-lg bg-[#0f4c81] text-white text-xs font-bold hover:bg-[#0c3e69]"
                    >
                      Email Link to Me
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveInlineBatch(latestGeneratedLink.batchData)
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                    >
                      Open &amp; Print Now
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Student Checkbox Grid */}
            <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Select Students for Batch Report — {periodLabelText} (
                  {selectedBatchStudents.length} / {filteredStudents.length}{" "}
                  selected)
                </span>
                <div className="flex gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setBatchSelectedIds(filteredStudents.map((s) => s.id))
                    }
                    className="text-sky-700 hover:underline font-bold"
                  >
                    Select ALL ({filteredStudents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchSelectedIds([])}
                    className="text-slate-500 hover:underline font-semibold"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">
                  No students in {periodLabelText} match this filter.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-0.5">
                  {filteredStudents.map((stu) => {
                    const isChecked = batchSelectedIds.includes(stu.id);
                    const isPreviewed = previewStudent?.id === stu.id;
                    return (
                      <div
                        key={stu.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                          isChecked
                            ? "bg-sky-50 border-sky-300"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleStudentCheck(stu.id)}
                            className="rounded border-slate-300 text-[#0f4c81] w-4 h-4 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-[17px] leading-tight text-slate-900 truncate">
                              {stu.lastName}, {stu.firstName}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              P{stu.period}
                              {stu.gradeLevel ? ` • Gr ${stu.gradeLevel}` : ""}
                              {stu.group ? ` • ${stu.group}` : ""}
                            </div>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => setPreviewStudentId(stu.id)}
                          className={`text-[11px] px-2 py-1 rounded font-semibold shrink-0 ${
                            isPreviewed
                              ? "bg-[#0f4c81] text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {isPreviewed ? "Viewing" : "Preview"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Saved Report Batch Links */}
            {savedBatches.length > 0 && (
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="text-xs font-bold text-slate-700">
                  Recent Saved Batch Report Links ({savedBatches.length})
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {savedBatches.slice(0, 8).map((b) => {
                    const url = `${window.location.origin}${window.location.pathname}?report=${encodeURIComponent(
                      `${workspace.id}:${b.id}`
                    )}`;
                    return (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-800">
                            {b.reportTitle}
                          </span>{" "}
                          <span className="text-slate-500">
                            • {b.periodLabel} • {b.studentCount} student(s) •{" "}
                            {b.generatedDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveInlineBatch(b)}
                            className="text-sky-700 hover:underline font-bold"
                          >
                            Open / Print
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(url);
                              alert("Copied report link!");
                            }}
                            className="text-slate-600 hover:underline font-semibold"
                          >
                            Copy Link
                          </button>
                          <a
                            href={buildMailtoHref({
                              url,
                              title: b.reportTitle,
                              studentCount: b.studentCount,
                              periodLabel: b.periodLabel,
                            })}
                            className="text-emerald-700 hover:underline font-semibold"
                          >
                            Email
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              deleteReportBatch(workspace.id, b.id, demoMode)
                            }
                            className="text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Single-Student Live Preview & Print */}
          {previewSnapshot && (
            <div className="space-y-3">
              <div className="flex items-center justify-between no-print">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Individual Student Preview — {previewStudent.firstName}{" "}
                  {previewStudent.lastName}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  Print This Student&apos;s Report
                </button>
              </div>
              <StudentProgressCard
                snapshot={previewSnapshot}
                schoolName={workspace?.schoolName || "Menifee-Fit PE"}
                workspaceName={workspace?.name || ""}
                logoDataUrl={logoDataUrl}
                themeColor={brandColor}
                schoolYearLabel={activeYear.label}
                reportTitle={buildReportTitle()}
              />
            </div>
          )}
        </div>
      )}

      {/* 2B. SCHOOL-WIDE RANKINGS BY GENDER & GRADE LEVEL */}
      {subTab === "schoolRankings" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-wrap items-end justify-between gap-3 no-print">
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Exercise
                </label>
                <select
                  value={rankExerciseId}
                  onChange={(e) => setRankExerciseId(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-bold"
                >
                  {exercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender
                </label>
                <select
                  value={rankGenderFilter}
                  onChange={(e) => setRankGenderFilter(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  <option value="ALL">All Genders</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Grade Level
                </label>
                <select
                  value={rankGradeFilter}
                  onChange={(e) => setRankGradeFilter(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  <option value="ALL">All Grades</option>
                  {availableGrades.map((g) => (
                    <option key={g} value={g}>
                      Grade {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Score Basis
                </label>
                <select
                  value={rankScoreMode}
                  onChange={(e) => setRankScoreMode(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  <option value="best">Personal Best</option>
                  <option value="latest">Latest Score</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order
                </label>
                <select
                  value={rankSortOrder}
                  onChange={(e) => setRankSortOrder(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  <option value="overall">Overall Rank (Best First)</option>
                  <option value="gradeGender">Group by Grade &amp; Gender</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const rows = [
                    [
                      "Overall Rank",
                      "Grade/Gender Rank",
                      "Last Name",
                      "First Name",
                      "Gender",
                      "Grade Level",
                      "Teacher",
                      "Period",
                      selectedRankExercise?.name || "Score",
                      "Date",
                    ],
                    ...schoolRankingData.rows.map((r) => [
                      r.overallRank,
                      r.groupRank,
                      r.lastName,
                      r.firstName,
                      normalizeGender(r.gender) || "",
                      r.gradeLevel,
                      r.teacherName,
                      r.period,
                      r.displayScore,
                      r.date,
                    ]),
                  ];
                  downloadCsv(
                    `MenifeeFit_${activeYear.label}_Rankings_${(
                      selectedRankExercise?.name || "Exercise"
                    ).replace(/\s+/g, "_")}.csv`,
                    rows
                  );
                }}
                disabled={schoolRankingData.rows.length === 0}
                className="text-xs bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-semibold px-3 py-2 rounded-xl"
              >
                Export Rankings CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-2 rounded-xl"
              >
                Print Rankings
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print-sheet">
            <BrandReportBanner
              title={`${
                teacherScope === "school" ? "All-School" : "My Classes"
              } Rankings — ${selectedRankExercise?.name || ""}`}
              subtitle={`${
                rankScoreMode === "best" ? "Personal Best" : "Latest Score"
              } • ${
                rankGenderFilter === "ALL" ? "All Genders" : rankGenderFilter
              } • ${
                rankGradeFilter === "ALL"
                  ? "All Grades"
                  : `Grade ${rankGradeFilter}`
              } • ${schoolRankingData.rows.length} student(s) ranked`}
            />

            {/* Grade × Gender Leaders Summary Strip */}
            {schoolRankingData.breakdownCards.length > 0 && (
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border-b border-slate-200">
                {schoolRankingData.breakdownCards.map((card) => (
                  <div
                    key={card.key}
                    className="bg-white rounded-xl border border-slate-200 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-500">
                      <span>
                        Grade {card.gradeLevel} • {card.gender}
                      </span>
                      <span className="text-slate-400">{card.count} stu</span>
                    </div>
                    <div className="text-sm font-extrabold text-emerald-700 font-mono">
                      #1 {card.leaderScore}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate">
                      {card.leaderName}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Avg: {card.avgDisplay}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {schoolRankingData.rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No recorded scores found for{" "}
                <strong>{selectedRankExercise?.name}</strong> with these filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 px-3">Overall</th>
                      <th className="py-2.5 px-3">Gr/Gen Rank</th>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Grade</th>
                      <th className="py-2.5 px-3">Gender</th>
                      <th className="py-2.5 px-3">Teacher / Per</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schoolRankingData.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block font-extrabold px-2 py-0.5 rounded-full text-xs ${
                              r.overallRank === 1
                                ? "bg-amber-200 text-amber-950"
                                : r.overallRank === 2
                                ? "bg-slate-200 text-slate-800"
                                : r.overallRank === 3
                                ? "bg-orange-100 text-orange-900"
                                : "text-slate-500"
                            }`}
                          >
                            #{r.overallRank}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-bold text-[#0f4c81] whitespace-nowrap">
                          #{r.groupRank} (Gr {r.gradeLevel} {r.gender.charAt(0)})
                        </td>
                        <td className="py-2 px-3 font-bold text-[17px] print:text-xs text-slate-900 whitespace-nowrap">
                          {r.lastName}, {r.firstName}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-700">
                          {r.gradeLevel}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{r.gender}</td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {r.teacherName} • P{r.period}
                        </td>
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                          {r.date || "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-extrabold text-sm print:text-xs text-emerald-800 whitespace-nowrap">
                          {r.displayScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. FITNESSGRAM MATRIX */}
      {subTab === "matrix" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <select
              value={scoreMode}
              onChange={(e) => setScoreMode(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
            >
              <option value="latest">Show Latest Score</option>
              <option value="best">Show Personal Best</option>
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportMatrixCsv}
                className="text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-1.5 rounded-lg"
              >
                Export Matrix CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-1.5 rounded-lg"
              >
                Print Matrix
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print-sheet">
            <BrandReportBanner
              title={`FitnessGram Summary Matrix (${
                scoreMode === "best" ? "Personal Best" : "Latest Scores"
              })`}
              subtitle={`${filteredStudents.length} student(s) • ${activities.length} total activities`}
            />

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
                      <th className="py-2.5 px-3">Gen</th>
                      <th className="py-2.5 px-3">Gr</th>
                      {exercises.map((ex) => (
                        <th
                          key={ex.id}
                          className="py-2.5 px-3 whitespace-nowrap"
                        >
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
                          <td className="py-2 px-3 font-bold text-[17px] print:text-xs text-slate-900 whitespace-nowrap">
                            {stu.lastName}, {stu.firstName}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {normalizeGender(stu.gender)
                              ? normalizeGender(stu.gender).charAt(0)
                              : "—"}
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
        </div>
      )}

      {/* 4. MULTI-YEAR STUDENT HISTORY */}
      {subTab === "studentHistory" && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Historical FitnessGram Lookup Across All School Years (
                {schoolYears.length} year{schoolYears.length === 1 ? "" : "s"})
              </h3>
              <p className="text-xs text-slate-500">
                Search by Student Name, Exercise, or School Year to track multi-year growth.
              </p>
            </div>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search Student Name or Exercise..."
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
                      <td className="py-2 px-3 font-semibold text-[17px] print:text-xs text-slate-900">
                        {row.lastName}, {row.firstName}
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
