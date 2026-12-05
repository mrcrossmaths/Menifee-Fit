import { useMemo, useRef, useState } from "react";
import {
  addStudent,
  bulkDeleteStudents,
  bulkImportStudents,
  bulkMoveStudentsToTeacher,
  bulkShareStudents,
  bulkUpdateStudentGroups,
  deleteStudent,
  updateSchoolYear,
  updateStudent,
} from "../lib/dataStore";
import {
  isAeriesClassListText,
  parseAeriesClassList,
  parseRosterText,
  SAMPLE_ROSTER_CSV,
} from "../lib/csvParser";
import { PERIOD_NUMBERS } from "../lib/defaults";
import { downloadCsv, normalizeGender, normalizeGrade } from "../lib/formatters";
import {
  getSchoolTeachers,
  getStudentOwnerUid,
  getTeacherLabel,
  isStudentInMyScope,
  isStudentOwnedBy,
  isStudentSharedWith,
} from "../lib/schoolHelpers";

export default function PeriodRosterManager({
  workspace,
  workspaceId,
  activeYear,
  students = [],
  selectedPeriod = 1,
  onSelectPeriod,
  currentTeacherUid = "",
  currentTeacherName = "",
  demoMode = false,
}) {
  const fileInputRef = useRef(null);
  const aeriesFileInputRef = useRef(null);

  // Single student form
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [gender, setGender] = useState("Female");
  const [gradeLevel, setGradeLevel] = useState("7");
  const [group, setGroup] = useState("");
  const [savingSingle, setSavingSingle] = useState(false);

  // Upload / Bulk import state ("": hidden, "aeries": Aeries multi-period, "csv": single-period CSV/paste)
  const [importMode, setImportMode] = useState("");
  const [rawImportText, setRawImportText] = useState("");
  const [importFilename, setImportFilename] = useState("");
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState("");

  // Aeries multi-period import state
  const [rawAeriesText, setRawAeriesText] = useState("");
  const [aeriesFilename, setAeriesFilename] = useState("");
  const [aeriesSelectedKeys, setAeriesSelectedKeys] = useState({});
  const [aeriesTargetPeriods, setAeriesTargetPeriods] = useState({});
  const [aeriesExpandedSection, setAeriesExpandedSection] = useState("");
  const [importingAeries, setImportingAeries] = useState(false);
  const [aeriesAutoSwitched, setAeriesAutoSwitched] = useState(false);

  // Period label & group management
  const [editingPeriodLabel, setEditingPeriodLabel] = useState(false);
  const [periodLabelDraft, setPeriodLabelDraft] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [savingGroups, setSavingGroups] = useState(false);

  // School teacher scope & sharing state
  const [rosterScope, setRosterScope] = useState("mine"); // "mine" | "school"
  const [filterTeacherUid, setFilterTeacherUid] = useState("ALL");
  const [shareTargetUid, setShareTargetUid] = useState("");
  const [sharingBusy, setSharingBusy] = useState(false);
  const [shareStatusMsg, setShareStatusMsg] = useState("");
  const [shareModalStudent, setShareModalStudent] = useState(null);

  // Roster filters, bulk selection, move modal & inline edit
  const [searchQuery, setSearchQuery] = useState("");
  const [filterGender, setFilterGender] = useState("ALL");
  const [filterGroup, setFilterGroup] = useState("ALL");
  const [selectedStudentIds, setSelectedStudentIds] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMoveTeacherUid, setBulkMoveTeacherUid] = useState("");
  const [bulkMovePeriod, setBulkMovePeriod] = useState("");
  const [rosterActionMsg, setRosterActionMsg] = useState("");
  const [moveModalStudent, setMoveModalStudent] = useState(null);
  const [moveModalTeacherUid, setMoveModalTeacherUid] = useState("");
  const [moveModalPeriod, setMoveModalPeriod] = useState(1);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  const schoolTeachers = useMemo(
    () => getSchoolTeachers(workspace),
    [workspace]
  );

  const activeSchoolTeachers = useMemo(
    () => schoolTeachers.filter((t) => !t.isSuspended),
    [schoolTeachers]
  );

  const coTeachers = useMemo(
    () => activeSchoolTeachers.filter((t) => t.uid !== currentTeacherUid),
    [activeSchoolTeachers, currentTeacherUid]
  );

  const periodsConfig = useMemo(() => {
    const raw = Array.isArray(activeYear?.periods) ? activeYear.periods : [];
    return PERIOD_NUMBERS.map((num) => {
      const found = raw.find((p) => Number(p.number) === num);
      return (
        found || {
          number: num,
          label: `Period ${num}`,
          groups: ["Group A", "Group B"],
        }
      );
    });
  }, [activeYear]);

  const currentPeriodConfig = useMemo(
    () =>
      periodsConfig.find((p) => p.number === selectedPeriod) || {
        number: selectedPeriod,
        label: `Period ${selectedPeriod}`,
        groups: ["Group A", "Group B"],
      },
    [periodsConfig, selectedPeriod]
  );

  const periodGroups = useMemo(
    () =>
      Array.isArray(currentPeriodConfig.groups)
        ? currentPeriodConfig.groups
        : [],
    [currentPeriodConfig]
  );

  const scopedAllStudents = useMemo(() => {
    const list = Array.isArray(students) ? students : [];
    if (rosterScope === "mine") {
      return list.filter((s) =>
        isStudentInMyScope(s, currentTeacherUid, workspace)
      );
    }
    if (filterTeacherUid !== "ALL") {
      return list.filter(
        (s) => getStudentOwnerUid(s, workspace) === filterTeacherUid
      );
    }
    return list;
  }, [students, rosterScope, currentTeacherUid, workspace, filterTeacherUid]);

  const periodStudents = useMemo(
    () =>
      scopedAllStudents
        .filter((s) => Number(s.period) === Number(selectedPeriod))
        .sort((a, b) =>
          `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(
            `${b.lastName || ""} ${b.firstName || ""}`
          )
        ),
    [scopedAllStudents, selectedPeriod]
  );

  const myOwnedPeriodStudents = useMemo(
    () =>
      (Array.isArray(students) ? students : []).filter(
        (s) =>
          Number(s.period) === Number(selectedPeriod) &&
          isStudentOwnedBy(s, currentTeacherUid, workspace)
      ),
    [students, selectedPeriod, currentTeacherUid, workspace]
  );

  const myOwnedAllStudents = useMemo(
    () =>
      (Array.isArray(students) ? students : []).filter((s) =>
        isStudentOwnedBy(s, currentTeacherUid, workspace)
      ),
    [students, currentTeacherUid, workspace]
  );

  const countsByPeriod = useMemo(() => {
    const counts = {};
    PERIOD_NUMBERS.forEach((n) => {
      counts[n] = 0;
    });
    scopedAllStudents.forEach((s) => {
      if (s.active !== false) {
        const p = Number(s.period);
        if (counts[p] !== undefined) counts[p] += 1;
      }
    });
    return counts;
  }, [scopedAllStudents]);

  const parsedPreview = useMemo(() => {
    if (!rawImportText.trim()) {
      return { students: [], hasHeader: false, warnings: [] };
    }
    return parseRosterText(rawImportText);
  }, [rawImportText]);

  const parsedAeries = useMemo(() => {
    if (!rawAeriesText.trim()) {
      return {
        isAeries: false,
        meta: { schoolName: "", schoolYear: "", reportDate: "", teacher: "" },
        sections: [],
        totalStudents: 0,
        warnings: [],
      };
    }
    return parseAeriesClassList(rawAeriesText);
  }, [rawAeriesText]);

  const aeriesSelectionSummary = useMemo(() => {
    const selectedSections = parsedAeries.sections.filter((sec) => {
      if (aeriesSelectedKeys[sec.key] !== undefined) {
        return Boolean(aeriesSelectedKeys[sec.key]);
      }
      return sec.period !== null && PERIOD_NUMBERS.includes(sec.period);
    });
    const periodSet = new Set();
    let studentCount = 0;
    selectedSections.forEach((sec) => {
      const target =
        aeriesTargetPeriods[sec.key] !== undefined
          ? Number(aeriesTargetPeriods[sec.key])
          : sec.period !== null && PERIOD_NUMBERS.includes(sec.period)
          ? sec.period
          : Number(selectedPeriod);
      if (PERIOD_NUMBERS.includes(target)) {
        periodSet.add(target);
        studentCount += sec.students.length;
      }
    });
    return {
      selectedSections,
      periodCount: periodSet.size,
      studentCount,
    };
  }, [parsedAeries.sections, aeriesSelectedKeys, aeriesTargetPeriods, selectedPeriod]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodStudents.filter((s) => {
      const matchesGender =
        filterGender === "ALL" || normalizeGender(s.gender) === filterGender;
      const matchesGroup =
        filterGroup === "ALL" ||
        (filterGroup === "__UNASSIGNED__"
          ? !s.group
          : s.group === filterGroup);
      const hay = `${s.firstName || ""} ${s.lastName || ""} ${
        s.studentId || ""
      } ${s.gradeLevel || ""}`.toLowerCase();
      const matchesSearch = !q || hay.includes(q);
      return matchesGender && matchesGroup && matchesSearch;
    });
  }, [periodStudents, searchQuery, filterGender, filterGroup]);

  const visibleSelectedIds = useMemo(
    () =>
      filteredStudents
        .filter((s) => selectedStudentIds.has(s.id))
        .map((s) => s.id),
    [filteredStudents, selectedStudentIds]
  );

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    visibleSelectedIds.length === filteredStudents.length;

  const removablePeriodStudents = useMemo(
    () => (rosterScope === "mine" ? myOwnedPeriodStudents : periodStudents),
    [rosterScope, myOwnedPeriodStudents, periodStudents]
  );

  const removableAllPeriodsStudents = useMemo(
    () => (rosterScope === "mine" ? myOwnedAllStudents : scopedAllStudents),
    [rosterScope, myOwnedAllStudents, scopedAllStudents]
  );

  if (!activeYear) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
        Create or select a School Year first to manage your 6 period rosters.
      </div>
    );
  }

  const handleSavePeriodConfig = async (updatedPeriodObj) => {
    const nextPeriods = periodsConfig.map((p) =>
      p.number === updatedPeriodObj.number ? updatedPeriodObj : p
    );
    await updateSchoolYear(
      workspaceId,
      activeYear.id,
      { periods: nextPeriods },
      demoMode
    );
  };

  const handleAddGroup = async (e) => {
    e.preventDefault();
    const clean = newGroupName.trim();
    if (!clean) return;
    if (periodGroups.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      alert(`Group "${clean}" already exists in Period ${selectedPeriod}.`);
      return;
    }
    setSavingGroups(true);
    try {
      await handleSavePeriodConfig({
        ...currentPeriodConfig,
        groups: [...periodGroups, clean],
      });
      setNewGroupName("");
    } catch (err) {
      alert("Could not add group: " + err.message);
    } finally {
      setSavingGroups(false);
    }
  };

  const handleRemoveGroup = async (groupToRemove) => {
    if (
      !confirm(
        `Remove "${groupToRemove}" from Period ${selectedPeriod}? Students in this group will become unassigned.`
      )
    ) {
      return;
    }
    setSavingGroups(true);
    try {
      await handleSavePeriodConfig({
        ...currentPeriodConfig,
        groups: periodGroups.filter((g) => g !== groupToRemove),
      });
      const affected = periodStudents
        .filter((s) => s.group === groupToRemove)
        .map((s) => ({ id: s.id, group: "" }));
      if (affected.length > 0) {
        await bulkUpdateStudentGroups(
          workspaceId,
          activeYear.id,
          affected,
          demoMode
        );
      }
    } catch (err) {
      alert("Could not remove group: " + err.message);
    } finally {
      setSavingGroups(false);
    }
  };

  const handleAutoSplitGroups = async (numGroups) => {
    const activeList = periodStudents.filter((s) => s.active !== false);
    if (activeList.length === 0) {
      alert("Add students to this period first before splitting into groups.");
      return;
    }
    const labels = Array.from(
      { length: numGroups },
      (_, idx) => `Group ${String.fromCharCode(65 + idx)}`
    );
    setSavingGroups(true);
    try {
      const mergedGroups = Array.from(new Set([...periodGroups, ...labels]));
      await handleSavePeriodConfig({
        ...currentPeriodConfig,
        groups: mergedGroups,
      });
      const updates = activeList.map((stu, idx) => ({
        id: stu.id,
        group: labels[idx % numGroups],
      }));
      await bulkUpdateStudentGroups(workspaceId, activeYear.id, updates, demoMode);
    } catch (err) {
      alert("Could not split students into groups: " + err.message);
    } finally {
      setSavingGroups(false);
    }
  };

  const handleAddSingle = async (e) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    setSavingSingle(true);
    try {
      await addStudent(
        workspaceId,
        activeYear.id,
        {
          period: selectedPeriod,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          studentId: studentId.trim(),
          gender: normalizeGender(gender),
          gradeLevel: normalizeGrade(gradeLevel),
          group,
          teacherUid: currentTeacherUid,
          teacherName: currentTeacherName,
          sharedWithUids: [],
          active: true,
        },
        demoMode
      );
      setFirstName("");
      setLastName("");
      setStudentId("");
    } catch (err) {
      alert("Error adding student: " + err.message);
    } finally {
      setSavingSingle(false);
    }
  };

  const loadAeriesText = (text, filename = "", autoSwitched = false) => {
    const parsed = parseAeriesClassList(text);
    const nextSelected = {};
    const nextTargets = {};
    parsed.sections.forEach((sec) => {
      const validPeriod =
        sec.period !== null && PERIOD_NUMBERS.includes(sec.period);
      nextSelected[sec.key] = validPeriod;
      nextTargets[sec.key] = validPeriod ? sec.period : Number(selectedPeriod);
    });
    setRawAeriesText(text);
    setAeriesFilename(filename);
    setAeriesSelectedKeys(nextSelected);
    setAeriesTargetPeriods(nextTargets);
    setAeriesExpandedSection("");
    setAeriesAutoSwitched(autoSwitched);
    setImportFeedback("");
  };

  const handleAeriesFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadAeriesText(String(reader.result || ""), file.name, false);
    };
    reader.onerror = () => alert("Could not read that file.");
    reader.readAsText(file);
  };

  const handleCommitAeriesImport = async () => {
    const sectionsToImport = parsedAeries.sections.filter((sec) =>
      aeriesSelectedKeys[sec.key] !== undefined
        ? Boolean(aeriesSelectedKeys[sec.key])
        : sec.period !== null && PERIOD_NUMBERS.includes(sec.period)
    );
    if (sectionsToImport.length === 0) {
      alert("Select at least one period to import.");
      return;
    }

    // Group students by target period (1-6) in case multiple sections map to one period
    const rowsByPeriod = new Map();
    sectionsToImport.forEach((sec) => {
      const targetPeriod =
        aeriesTargetPeriods[sec.key] !== undefined
          ? Number(aeriesTargetPeriods[sec.key])
          : sec.period !== null && PERIOD_NUMBERS.includes(sec.period)
          ? sec.period
          : Number(selectedPeriod);
      if (!PERIOD_NUMBERS.includes(targetPeriod)) return;
      if (!rowsByPeriod.has(targetPeriod)) {
        rowsByPeriod.set(targetPeriod, []);
      }
      rowsByPeriod.get(targetPeriod).push(...sec.students);
    });

    if (rowsByPeriod.size === 0) {
      alert("Select a valid target period (1–6) for at least one section.");
      return;
    }

    setImportingAeries(true);
    setImportFeedback("");
    try {
      const allStudentsList = Array.isArray(students) ? students : [];
      let totalAdded = 0;
      let totalUpdated = 0;
      const periodSummaries = [];
      const sortedPeriods = Array.from(rowsByPeriod.keys()).sort((a, b) => a - b);

      for (const pNum of sortedPeriods) {
        const rows = rowsByPeriod.get(pNum);
        const existingOwnedInPeriod = allStudentsList.filter(
          (s) =>
            Number(s.period) === pNum &&
            isStudentOwnedBy(s, currentTeacherUid, workspace)
        );
        const { addedCount, updatedCount } = await bulkImportStudents(
          workspaceId,
          activeYear.id,
          pNum,
          rows,
          existingOwnedInPeriod,
          demoMode,
          { uid: currentTeacherUid, name: currentTeacherName }
        );
        totalAdded += addedCount;
        totalUpdated += updatedCount;
        periodSummaries.push(`P${pNum}: ${addedCount + updatedCount}`);
      }

      setImportFeedback(
        `Imported Aeries Class List across ${sortedPeriods.length} period${
          sortedPeriods.length === 1 ? "" : "s"
        }: ${totalAdded} added${
          totalUpdated > 0 ? `, ${totalUpdated} existing updated by Student ID` : ""
        } (${periodSummaries.join(", ")}).`
      );
      setRawAeriesText("");
      setAeriesFilename("");
      setAeriesSelectedKeys({});
      setAeriesTargetPeriods({});
      setAeriesExpandedSection("");
      setAeriesAutoSwitched(false);
      setImportMode("");
      if (sortedPeriods.length > 0 && onSelectPeriod) {
        onSelectPeriod(sortedPeriods[0]);
      }
    } catch (err) {
      alert("Aeries roster import failed: " + err.message);
    } finally {
      setImportingAeries(false);
    }
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      if (isAeriesClassListText(text)) {
        loadAeriesText(text, file.name, true);
        setImportMode("aeries");
        return;
      }
      setRawImportText(text);
      setImportFilename(file.name);
      setImportFeedback("");
    };
    reader.onerror = () => alert("Could not read that file.");
    reader.readAsText(file);
  };

  const handleCommitImport = async () => {
    if (parsedPreview.students.length === 0) {
      alert("No valid student rows found to import.");
      return;
    }
    setImporting(true);
    setImportFeedback("");
    try {
      const { addedCount, updatedCount } = await bulkImportStudents(
        workspaceId,
        activeYear.id,
        selectedPeriod,
        parsedPreview.students,
        myOwnedPeriodStudents,
        demoMode,
        { uid: currentTeacherUid, name: currentTeacherName }
      );
      setImportFeedback(
        `Imported into Period ${selectedPeriod}: ${addedCount} added${
          updatedCount > 0 ? `, ${updatedCount} existing updated by Student ID` : ""
        }.`
      );
      setRawImportText("");
      setImportFilename("");
    } catch (err) {
      alert("Roster import failed: " + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleExportPeriodRoster = () => {
    const rows = [
      ["First Name", "Last Name", "Student ID", "Gender", "Grade Level", "Group"],
      ...periodStudents.map((s) => [
        s.firstName || "",
        s.lastName || "",
        s.studentId || "",
        s.gender || "",
        s.gradeLevel || "",
        s.group || "",
      ]),
    ];
    downloadCsv(
      `MenifeeFit_${activeYear.label}_Period${selectedPeriod}_Roster.csv`,
      rows
    );
  };

  const startEditStudent = (stu) => {
    setEditingStudentId(stu.id);
    setEditDraft({
      firstName: stu.firstName || "",
      lastName: stu.lastName || "",
      studentId: stu.studentId || "",
      gender: normalizeGender(stu.gender) || "Female",
      gradeLevel: stu.gradeLevel || "",
      group: stu.group || "",
      period: Number(stu.period) || selectedPeriod,
    });
  };

  const saveEditStudent = async (stuId) => {
    try {
      await updateStudent(
        workspaceId,
        activeYear.id,
        stuId,
        {
          firstName: editDraft.firstName.trim(),
          lastName: editDraft.lastName.trim(),
          studentId: editDraft.studentId.trim(),
          gender: normalizeGender(editDraft.gender),
          gradeLevel: normalizeGrade(editDraft.gradeLevel),
          group: editDraft.group,
          period: Number(editDraft.period) || selectedPeriod,
        },
        demoMode
      );
      setEditingStudentId(null);
    } catch (err) {
      alert("Could not save student changes: " + err.message);
    }
  };

  const handleShareWholePeriod = async (shouldShare) => {
    const targetUid = shareTargetUid || coTeachers[0]?.uid;
    if (!targetUid) {
      alert("Select a co-teacher from your school first.");
      return;
    }
    if (myOwnedPeriodStudents.length === 0) {
      alert(`You don't have any students in Period ${selectedPeriod} to share.`);
      return;
    }
    setSharingBusy(true);
    setShareStatusMsg("");
    try {
      await bulkShareStudents(
        workspaceId,
        activeYear.id,
        myOwnedPeriodStudents.map((s) => s.id),
        targetUid,
        shouldShare,
        demoMode
      );
      const tName = getTeacherLabel(workspace, targetUid);
      setShareStatusMsg(
        shouldShare
          ? `Shared ${myOwnedPeriodStudents.length} Period ${selectedPeriod} student(s) with ${tName}.`
          : `Removed ${tName}'s shared access to Period ${selectedPeriod}.`
      );
    } catch (err) {
      alert("Could not update sharing: " + err.message);
    } finally {
      setSharingBusy(false);
    }
  };

  const handleToggleStudentShare = async (stu, targetUid) => {
    const current = Array.isArray(stu.sharedWithUids) ? stu.sharedWithUids : [];
    const isShared = current.includes(targetUid);
    const next = isShared
      ? current.filter((id) => id !== targetUid)
      : [...current, targetUid];
    await updateStudent(
      workspaceId,
      activeYear.id,
      stu.id,
      { sharedWithUids: next },
      demoMode
    );
    if (shareModalStudent?.id === stu.id) {
      setShareModalStudent({ ...stu, sharedWithUids: next });
    }
  };

  const handleReassignStudentTeacher = async (stu, newTeacherUid) => {
    const newName = getTeacherLabel(workspace, newTeacherUid);
    await bulkMoveStudentsToTeacher(
      workspaceId,
      activeYear.id,
      [stu.id],
      newTeacherUid,
      newName,
      null,
      demoMode
    );
    setShareModalStudent((prev) =>
      prev && prev.id === stu.id
        ? { ...prev, teacherUid: newTeacherUid, teacherName: newName }
        : prev
    );
    setRosterActionMsg(
      `Moved ${stu.firstName} ${stu.lastName} to ${newName}.`
    );
  };

  const toggleSelectStudent = (stuId) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(stuId)) {
        next.delete(stuId);
      } else {
        next.add(stuId);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredStudents.forEach((s) => next.delete(s.id));
      } else {
        filteredStudents.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedStudentIds(new Set());
  };

  const handleBulkRemoveSelected = async () => {
    if (visibleSelectedIds.length === 0) return;
    if (
      !confirm(
        `Remove ${visibleSelectedIds.length} selected student${
          visibleSelectedIds.length === 1 ? "" : "s"
        } from ${currentPeriodConfig.label}?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    setRosterActionMsg("");
    try {
      const removed = await bulkDeleteStudents(
        workspaceId,
        activeYear.id,
        visibleSelectedIds,
        demoMode
      );
      clearSelection();
      setRosterActionMsg(
        `Removed ${removed} student${removed === 1 ? "" : "s"} from ${
          currentPeriodConfig.label
        }.`
      );
    } catch (err) {
      alert("Could not remove selected students: " + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRemoveAllInPeriod = async () => {
    if (removablePeriodStudents.length === 0) return;
    const scopeText =
      rosterScope === "mine"
        ? `all ${removablePeriodStudents.length} of your student(s)`
        : `all ${removablePeriodStudents.length} student(s) in this view`;
    if (
      !confirm(
        `Permanently remove ${scopeText} from ${currentPeriodConfig.label}?\n\nExisting recorded activity history is preserved, but these students will be deleted from ${currentPeriodConfig.label}.`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    setRosterActionMsg("");
    try {
      const removed = await bulkDeleteStudents(
        workspaceId,
        activeYear.id,
        removablePeriodStudents.map((s) => s.id),
        demoMode
      );
      clearSelection();
      setRosterActionMsg(
        `Removed all ${removed} student${removed === 1 ? "" : "s"} from ${
          currentPeriodConfig.label
        }.`
      );
    } catch (err) {
      alert("Could not remove all students in period: " + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleRemoveAllPeriods = async () => {
    if (removableAllPeriodsStudents.length === 0) return;
    const scopeLabel =
      rosterScope === "mine"
        ? `ALL ${removableAllPeriodsStudents.length} of your student(s) across Periods 1–6`
        : `ALL ${removableAllPeriodsStudents.length} student(s) across Periods 1–6 in this school view`;
    const typed = prompt(
      `This will permanently remove ${scopeLabel} for ${activeYear.label}.\n\nType REMOVE to confirm:`
    );
    if (String(typed || "").trim().toUpperCase() !== "REMOVE") {
      return;
    }
    setBulkBusy(true);
    setRosterActionMsg("");
    try {
      const removed = await bulkDeleteStudents(
        workspaceId,
        activeYear.id,
        removableAllPeriodsStudents.map((s) => s.id),
        demoMode
      );
      clearSelection();
      setRosterActionMsg(
        `Removed all ${removed} student${removed === 1 ? "" : "s"} across Periods 1–6.`
      );
    } catch (err) {
      alert("Could not remove all students: " + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkMoveSelected = async () => {
    if (visibleSelectedIds.length === 0) return;
    const targetUid = bulkMoveTeacherUid || coTeachers[0]?.uid || activeSchoolTeachers[0]?.uid;
    if (!targetUid) {
      alert("Select a teacher in your school first.");
      return;
    }
    const targetName = getTeacherLabel(workspace, targetUid);
    const targetPeriodNum = bulkMovePeriod ? Number(bulkMovePeriod) : null;
    const periodNote = targetPeriodNum ? ` (Period ${targetPeriodNum})` : "";
    if (
      !confirm(
        `Move ${visibleSelectedIds.length} selected student${
          visibleSelectedIds.length === 1 ? "" : "s"
        } to ${targetName}${periodNote}?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    setRosterActionMsg("");
    try {
      const moved = await bulkMoveStudentsToTeacher(
        workspaceId,
        activeYear.id,
        visibleSelectedIds,
        targetUid,
        targetName,
        targetPeriodNum,
        demoMode
      );
      clearSelection();
      setRosterActionMsg(
        `Moved ${moved} student${
          moved === 1 ? "" : "s"
        } to ${targetName}${periodNote}.`
      );
    } catch (err) {
      alert("Could not move selected students: " + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const openMoveStudentModal = (stu) => {
    const ownerUid = getStudentOwnerUid(stu, workspace);
    const otherTeachers = activeSchoolTeachers.filter((t) => t.uid !== ownerUid);
    setMoveModalStudent(stu);
    setMoveModalTeacherUid(otherTeachers[0]?.uid || ownerUid || "");
    setMoveModalPeriod(Number(stu.period) || selectedPeriod);
  };

  const handleConfirmMoveSingleStudent = async (e) => {
    e.preventDefault();
    if (!moveModalStudent || !moveModalTeacherUid) return;
    const targetName = getTeacherLabel(workspace, moveModalTeacherUid);
    setBulkBusy(true);
    setRosterActionMsg("");
    try {
      await bulkMoveStudentsToTeacher(
        workspaceId,
        activeYear.id,
        [moveModalStudent.id],
        moveModalTeacherUid,
        targetName,
        Number(moveModalPeriod) || Number(moveModalStudent.period) || selectedPeriod,
        demoMode
      );
      setRosterActionMsg(
        `Moved ${moveModalStudent.firstName} ${moveModalStudent.lastName} to ${targetName} (Period ${moveModalPeriod}).`
      );
      setMoveModalStudent(null);
    } catch (err) {
      alert("Could not move student: " + err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* School Scope Switcher & 6 Period Tabs */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {activeYear.label} — Class Rosters (Periods 1–6)
            </h2>
            <p className="text-xs text-slate-500">
              Manage your own students by default, switch to All School Students anytime, or share students with co-teachers at your school.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* My Students vs All School Toggle */}
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => {
                  setRosterScope("mine");
                  setFilterTeacherUid("ALL");
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  rosterScope === "mine"
                    ? "bg-[#0f4c81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                My Students
              </button>
              <button
                type="button"
                onClick={() => setRosterScope("school")}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  rosterScope === "school"
                    ? "bg-[#0f4c81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All School ({(students || []).filter((s) => s.active !== false).length})
              </button>
            </div>

            {rosterScope === "school" && schoolTeachers.length > 1 && (
              <select
                value={filterTeacherUid}
                onChange={(e) => setFilterTeacherUid(e.target.value)}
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

            <button
              type="button"
              onClick={() =>
                downloadCsv("MenifeeFit_Roster_Template.csv", SAMPLE_ROSTER_CSV)
              }
              className="text-xs border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold px-3 py-1.5 rounded-lg"
            >
              CSV Template
            </button>
            <button
              type="button"
              onClick={handleExportPeriodRoster}
              disabled={periodStudents.length === 0}
              className="text-xs border border-slate-300 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold px-3 py-1.5 rounded-lg"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleRemoveAllPeriods}
              disabled={bulkBusy || removableAllPeriodsStudents.length === 0}
              className="text-xs border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-40 text-red-700 font-semibold px-3 py-1.5 rounded-lg"
            >
              Remove All Periods ({removableAllPeriodsStudents.length})
            </button>
          </div>
        </div>

        {/* Share Period With Co-Teacher Bar */}
        {coTeachers.length > 0 && (
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sky-900">
                Share Period {selectedPeriod} with Co-Teacher:
              </span>
              <select
                value={shareTargetUid || coTeachers[0]?.uid || ""}
                onChange={(e) => setShareTargetUid(e.target.value)}
                className="border border-sky-300 rounded-lg px-2 py-1 text-xs bg-white font-semibold"
              >
                {coTeachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name} ({t.email || "Teacher"})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={sharingBusy || myOwnedPeriodStudents.length === 0}
                onClick={() => handleShareWholePeriod(true)}
                className="px-2.5 py-1 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-40 text-white font-bold"
              >
                Share Period
              </button>
              <button
                type="button"
                disabled={sharingBusy || myOwnedPeriodStudents.length === 0}
                onClick={() => handleShareWholePeriod(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 font-semibold"
              >
                Unshare
              </button>
            </div>
            {shareStatusMsg && (
              <span className="font-semibold text-emerald-700">
                {shareStatusMsg}
              </span>
            )}
          </div>
        )}

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {periodsConfig.map((p) => {
            const isSelected = p.number === selectedPeriod;
            return (
              <button
                key={p.number}
                type="button"
                onClick={() => onSelectPeriod(p.number)}
                className={`rounded-xl px-3 py-2.5 border text-left transition ${
                  isSelected
                    ? "bg-[#0f4c81] border-[#0f4c81] text-white shadow-sm"
                    : "bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100"
                }`}
              >
                <div className="font-bold text-xs sm:text-sm truncate">
                  {p.label}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    isSelected ? "text-sky-100" : "text-slate-500"
                  }`}
                >
                  {countsByPeriod[p.number] || 0} students
                </div>
              </button>
            );
          })}
        </div>

        {/* Period Label Editor & Groups */}
        <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {editingPeriodLabel ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await handleSavePeriodConfig({
                    ...currentPeriodConfig,
                    label: periodLabelDraft.trim() || `Period ${selectedPeriod}`,
                  });
                  setEditingPeriodLabel(false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={periodLabelDraft}
                  onChange={(e) => setPeriodLabelDraft(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold"
                  placeholder={`Period ${selectedPeriod}`}
                />
                <button
                  type="submit"
                  className="text-xs bg-[#0f4c81] text-white px-2.5 py-1 rounded-lg font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPeriodLabel(false)}
                  className="text-xs text-slate-500 px-2 py-1"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span className="text-sm font-bold text-slate-900">
                  {currentPeriodConfig.label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodLabelDraft(currentPeriodConfig.label);
                    setEditingPeriodLabel(true);
                  }}
                  className="text-xs text-sky-700 hover:underline font-medium"
                >
                  Rename Period
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Auto-split class:
            </span>
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                disabled={savingGroups || periodStudents.length === 0}
                onClick={() => handleAutoSplitGroups(n)}
                className="text-xs px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-sky-50 text-slate-700 font-semibold disabled:opacity-40"
              >
                {n} Groups
              </button>
            ))}
          </div>
        </div>

        {/* Period Student Groups */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">
            Student Groups:
          </span>
          {periodGroups.map((g) => {
            const count = periodStudents.filter(
              (s) => s.active !== false && s.group === g
            ).length;
            return (
              <span
                key={g}
                className="inline-flex items-center gap-1.5 text-xs bg-sky-50 border border-sky-200 text-sky-900 px-2.5 py-1 rounded-full font-semibold"
              >
                {g} ({count})
                <button
                  type="button"
                  onClick={() => handleRemoveGroup(g)}
                  title={`Remove ${g}`}
                  className="text-sky-600 hover:text-red-600 font-bold"
                >
                  ✕
                </button>
              </span>
            );
          })}
          <form onSubmit={handleAddGroup} className="inline-flex gap-1.5">
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="New group name..."
              className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs w-36"
            />
            <button
              type="submit"
              disabled={savingGroups || !newGroupName.trim()}
              className="text-xs bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white px-2.5 py-1 rounded-lg font-semibold"
            >
              + Group
            </button>
          </form>
        </div>
      </div>

      {/* Upload Aeries Class List / CSV / Paste Roster Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Upload Class Roster — {currentPeriodConfig.label}
            </h3>
            <p className="text-xs text-slate-500">
              Upload an <strong>Aeries Class List (.txt)</strong> to import all periods at once, or upload/paste a single-period CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setImportMode((m) => (m === "aeries" ? "" : "aeries"))
              }
              className={`text-xs font-bold px-3.5 py-2 rounded-lg transition ${
                importMode === "aeries"
                  ? "bg-emerald-800 text-white"
                  : "bg-emerald-700 hover:bg-emerald-800 text-white"
              }`}
            >
              {importMode === "aeries"
                ? "Hide Aeries Uploader"
                : "Upload Class List from Aeries"}
            </button>
            <button
              type="button"
              onClick={() => setImportMode((m) => (m === "csv" ? "" : "csv"))}
              className={`text-xs font-semibold px-3.5 py-2 rounded-lg transition ${
                importMode === "csv"
                  ? "bg-[#0c3e69] text-white"
                  : "bg-[#0f4c81] hover:bg-[#0c3e69] text-white"
              }`}
            >
              {importMode === "csv"
                ? "Hide CSV Uploader"
                : "Upload CSV / Bulk Paste"}
            </button>
          </div>
        </div>

        {importFeedback && (
          <div className="text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-lg">
            ✓ {importFeedback}
          </div>
        )}

        {importMode === "aeries" && (
          <div className="border-t border-slate-200 pt-4 space-y-4">
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 space-y-1.5 text-xs text-sky-950">
              <div className="font-bold flex items-center justify-between gap-2">
                <span>How to export your Class List from Aeries (All Periods in One File)</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                  Periods 1–6 Auto-Detected
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-sky-900">
                <li>
                  In <strong>Aeries</strong>, go to <strong>Reports → Class List by Section</strong>.
                </li>
                <li>
                  Select <strong>Text File</strong> (or comma-delimited <code>.txt</code> / <code>.csv</code>) as the export format and run the report.
                </li>
                <li>
                  Upload that downloaded file below—Menifee-Fit automatically reads each <strong>Period</strong>, splits <code>Last, First</code> names, and maps <strong>Student ID, Grade, and Gender</strong>.
                </li>
              </ol>
            </div>

            {aeriesAutoSwitched && (
              <div className="text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-2">
                Aeries &ldquo;Class List by Section&rdquo; format detected—all periods are ready to review below.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleAeriesFileUpload(file);
                  }}
                  className="border-2 border-dashed border-emerald-300 rounded-xl p-5 text-center bg-emerald-50/40 hover:bg-emerald-50 transition flex flex-col items-center justify-center gap-2 h-full"
                >
                  <p className="text-sm font-bold text-slate-800">
                    Drop Aeries Class List (.txt / .csv)
                  </p>
                  <p className="text-xs text-slate-600">
                    Imports all sections &amp; periods in one upload
                  </p>
                  <input
                    ref={aeriesFileInputRef}
                    type="file"
                    accept=".txt,.csv,text/plain,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) handleAeriesFileUpload(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => aeriesFileInputRef.current?.click()}
                    className="mt-1 text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-4 py-2 rounded-lg shadow-xs"
                  >
                    Choose Aeries File
                  </button>
                  {aeriesFilename && (
                    <span className="text-xs text-emerald-800 font-semibold">
                      Loaded: {aeriesFilename}
                    </span>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Or Paste Aeries Class List Text Directly
                </label>
                <textarea
                  rows={6}
                  value={rawAeriesText}
                  onChange={(e) => loadAeriesText(e.target.value, aeriesFilename, false)}
                  placeholder={
                    '2026-2027,Class List by Section,Page 1\nSection:,0082,Period:,6,Semester:,Y,Course: PE 8\n"Teacher: Cross, R",Room:,203,Primary Class:,No\nStu Id,Student Name,Grade,Gndr\n201620493,"Bambao, Aubree",8,F'
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            {rawAeriesText.trim() && !parsedAeries.isAeries && (
              <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3">
                No Aeries <strong>Class List by Section</strong> sections were detected in that file. Make sure you exported <em>Class List by Section</em> as a text/CSV file from Aeries, or use <strong>Upload CSV / Bulk Paste</strong> for a standard spreadsheet.
              </div>
            )}

            {parsedAeries.warnings.length > 0 && (
              <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2.5 space-y-1">
                {parsedAeries.warnings.slice(0, 6).map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            {parsedAeries.sections.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-slate-900">
                      Found {parsedAeries.totalStudents} student(s) across{" "}
                      {parsedAeries.sections.length} section
                      {parsedAeries.sections.length === 1 ? "" : "s"}
                      {parsedAeries.meta.schoolYear
                        ? ` (${parsedAeries.meta.schoolYear})`
                        : ""}
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      {parsedAeries.meta.schoolName && (
                        <span>School: {parsedAeries.meta.schoolName}</span>
                      )}
                      {parsedAeries.meta.teacher && (
                        <span>Teacher: {parsedAeries.meta.teacher}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawAeriesText("");
                        setAeriesFilename("");
                        setAeriesSelectedKeys({});
                        setAeriesTargetPeriods({});
                        setAeriesExpandedSection("");
                        setAeriesAutoSwitched(false);
                      }}
                      className="text-xs border border-slate-300 bg-white px-3 py-1.5 rounded-lg text-slate-600 font-semibold"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={
                        importingAeries ||
                        aeriesSelectionSummary.studentCount === 0
                      }
                      onClick={handleCommitAeriesImport}
                      className="text-xs bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg font-bold"
                    >
                      {importingAeries
                        ? "Importing Periods..."
                        : `Import ${aeriesSelectionSummary.studentCount} Student(s) into ${aeriesSelectionSummary.periodCount} Period${
                            aeriesSelectionSummary.periodCount === 1 ? "" : "s"
                          }`}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {parsedAeries.sections.map((sec) => {
                    const isChecked =
                      aeriesSelectedKeys[sec.key] !== undefined
                        ? Boolean(aeriesSelectedKeys[sec.key])
                        : sec.period !== null &&
                          PERIOD_NUMBERS.includes(sec.period);
                    const targetPeriod =
                      aeriesTargetPeriods[sec.key] !== undefined
                        ? Number(aeriesTargetPeriods[sec.key])
                        : sec.period !== null &&
                          PERIOD_NUMBERS.includes(sec.period)
                        ? sec.period
                        : Number(selectedPeriod);
                    const femaleCount = sec.students.filter(
                      (s) => s.gender === "Female"
                    ).length;
                    const maleCount = sec.students.filter(
                      (s) => s.gender === "Male"
                    ).length;
                    const isExpanded = aeriesExpandedSection === sec.key;

                    return (
                      <div
                        key={sec.key}
                        className={`border rounded-xl overflow-hidden transition ${
                          isChecked
                            ? "border-emerald-300 bg-white"
                            : "border-slate-200 bg-slate-50 opacity-75"
                        }`}
                      >
                        <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                setAeriesSelectedKeys((prev) => ({
                                  ...prev,
                                  [sec.key]: e.target.checked,
                                }))
                              }
                              className="w-4 h-4 rounded border-slate-300 text-emerald-700"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-extrabold text-slate-900">
                                  Period {sec.period ?? (sec.periodRaw || "?")}
                                </span>
                                {sec.course && (
                                  <span className="font-semibold text-slate-700">
                                    • {sec.course}
                                  </span>
                                )}
                                {sec.section && (
                                  <span className="text-[11px] font-mono text-slate-500">
                                    Sec {sec.section}
                                  </span>
                                )}
                                {sec.room && (
                                  <span className="text-[11px] text-slate-500">
                                    Rm {sec.room}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                <strong className="text-slate-700">
                                  {sec.students.length} students
                                </strong>{" "}
                                ({femaleCount}F / {maleCount}M)
                                {sec.period !== null &&
                                  !PERIOD_NUMBERS.includes(sec.period) && (
                                    <span className="ml-1.5 text-amber-700 font-semibold">
                                      • Period {sec.period} is outside 1–6 (choose target period to import)
                                    </span>
                                  )}
                              </div>
                            </div>
                          </label>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                              <span>Import to:</span>
                              <select
                                value={targetPeriod}
                                onChange={(e) =>
                                  setAeriesTargetPeriods((prev) => ({
                                    ...prev,
                                    [sec.key]: Number(e.target.value),
                                  }))
                                }
                                className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white font-semibold text-slate-800"
                              >
                                {periodsConfig.map((p) => (
                                  <option key={p.number} value={p.number}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setAeriesExpandedSection((cur) =>
                                  cur === sec.key ? "" : sec.key
                                )
                              }
                              className="text-xs font-semibold text-sky-700 hover:underline px-1.5"
                            >
                              {isExpanded ? "Hide Students" : "Preview"}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="border-t border-slate-200 max-h-52 overflow-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase sticky top-0">
                                <tr>
                                  <th className="py-1.5 px-3">First Name</th>
                                  <th className="py-1.5 px-3">Last Name</th>
                                  <th className="py-1.5 px-3">Student ID</th>
                                  <th className="py-1.5 px-3">Gender</th>
                                  <th className="py-1.5 px-3">Grade</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {sec.students.map((stu, idx) => (
                                  <tr key={stu.studentId || idx}>
                                    <td className="py-1 px-3 font-medium">
                                      {stu.firstName}
                                    </td>
                                    <td className="py-1 px-3 font-medium">
                                      {stu.lastName}
                                    </td>
                                    <td className="py-1 px-3 font-mono text-slate-600">
                                      {stu.studentId || "—"}
                                    </td>
                                    <td className="py-1 px-3">
                                      {stu.gender || "—"}
                                    </td>
                                    <td className="py-1 px-3">
                                      {stu.gradeLevel || "—"}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {importMode === "csv" && (
          <div className="border-t border-slate-200 pt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                  className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50 hover:bg-sky-50/40 transition flex flex-col items-center justify-center gap-2 h-full"
                >
                  <p className="text-sm font-bold text-slate-800">
                    Drop a CSV / TXT file here
                  </p>
                  <p className="text-xs text-slate-500">
                    Columns: First Name, Last Name, Student ID, Gender, Grade Level
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,.tsv,text/csv,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) handleFileUpload(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 text-xs bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold px-3.5 py-2 rounded-lg shadow-xs"
                  >
                    Choose CSV File
                  </button>
                  {importFilename && (
                    <span className="text-xs text-emerald-700 font-semibold">
                      Loaded: {importFilename}
                    </span>
                  )}
                </div>
              </div>

              <div className="md:col-span-7 space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Or Paste Roster Rows (Comma or Tab-Separated)
                </label>
                <textarea
                  rows={6}
                  value={rawImportText}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isAeriesClassListText(val)) {
                      loadAeriesText(val, "", true);
                      setImportMode("aeries");
                      return;
                    }
                    setRawImportText(val);
                    setImportFeedback("");
                  }}
                  placeholder={
                    "First Name, Last Name, Student ID, Gender, Grade Level\nMaya, Lin, 104821, Female, 7\nLiam, Vance, 104822, Male, 7"
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            {parsedPreview.warnings.length > 0 && (
              <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2.5 space-y-1">
                {parsedPreview.warnings.slice(0, 5).map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            {parsedPreview.students.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Preview: {parsedPreview.students.length} student(s) ready for{" "}
                    {currentPeriodConfig.label}
                    {parsedPreview.hasHeader
                      ? " (headers auto-detected)"
                      : " (using default column order)"}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRawImportText("");
                        setImportFilename("");
                      }}
                      className="text-xs border border-slate-300 px-3 py-1.5 rounded-lg text-slate-600 font-semibold"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleCommitImport}
                      className="text-xs bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg font-bold"
                    >
                      {importing
                        ? "Importing..."
                        : `Import ${parsedPreview.students.length} Student(s)`}
                    </button>
                  </div>
                </div>

                <div className="max-h-48 overflow-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase sticky top-0">
                      <tr>
                        <th className="py-1.5 px-3">First Name</th>
                        <th className="py-1.5 px-3">Last Name</th>
                        <th className="py-1.5 px-3">Student ID</th>
                        <th className="py-1.5 px-3">Gender</th>
                        <th className="py-1.5 px-3">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedPreview.students.slice(0, 25).map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-3 font-medium">
                            {row.firstName}
                          </td>
                          <td className="py-1.5 px-3 font-medium">
                            {row.lastName}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-slate-600">
                            {row.studentId || "—"}
                          </td>
                          <td className="py-1.5 px-3">{row.gender || "—"}</td>
                          <td className="py-1.5 px-3">
                            {row.gradeLevel || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {parsedPreview.students.length > 25 && (
                    <div className="text-[11px] text-slate-500 px-3 py-1.5 bg-slate-50 border-t border-slate-200">
                      Showing first 25 of {parsedPreview.students.length} rows...
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick Add Single Student */}
        <form
          onSubmit={handleAddSingle}
          className="border-t border-slate-200 pt-3 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              First Name *
            </label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Maya"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Last Name *
            </label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Lin"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Student ID
            </label>
            <input
              type="text"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="104821"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gender
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-Binary">Non-Binary</option>
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Grade
            </label>
            <input
              type="text"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder="7"
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Group
            </label>
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
            >
              <option value="">Unassigned</option>
              {periodGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <button
              type="submit"
              disabled={savingSingle}
              className="w-full py-2 px-3 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white font-semibold text-sm disabled:opacity-50"
            >
              {savingSingle ? "..." : "+ Add"}
            </button>
          </div>
        </form>
      </div>

      {/* Period Roster Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              {currentPeriodConfig.label} Roster ({filteredStudents.length} /{" "}
              {periodStudents.length})
            </h3>
            {removablePeriodStudents.length > 0 && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleRemoveAllInPeriod}
                className="text-xs px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-40 text-red-700 font-semibold"
              >
                Remove All in {currentPeriodConfig.label} (
                {removablePeriodStudents.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or ID..."
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <select
              value={filterGender}
              onChange={(e) => setFilterGender(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">All Genders</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-Binary">Non-Binary</option>
            </select>
            <select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="ALL">All Groups</option>
              <option value="__UNASSIGNED__">Unassigned</option>
              {periodGroups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rosterActionMsg && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800">
            <span>✓ {rosterActionMsg}</span>
            <button
              type="button"
              onClick={() => setRosterActionMsg("")}
              className="text-emerald-700 hover:underline font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Bulk Selection Action Bar */}
        {visibleSelectedIds.length > 0 && (
          <div className="px-4 py-2.5 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="font-extrabold text-sky-950">
                {visibleSelectedIds.length} student
                {visibleSelectedIds.length === 1 ? "" : "s"} selected
              </span>
              <button
                type="button"
                onClick={clearSelection}
                className="text-sky-700 hover:underline font-semibold"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeSchoolTeachers.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 bg-white border border-sky-200 rounded-lg px-2 py-1">
                  <span className="font-semibold text-slate-600">
                    Move to:
                  </span>
                  <select
                    aria-label="Select destination teacher"
                    value={
                      bulkMoveTeacherUid ||
                      coTeachers[0]?.uid ||
                      activeSchoolTeachers[0]?.uid ||
                      ""
                    }
                    onChange={(e) => setBulkMoveTeacherUid(e.target.value)}
                    className="border border-slate-300 rounded px-2 py-1 text-xs bg-white font-semibold"
                  >
                    {activeSchoolTeachers.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.name}
                        {t.uid === currentTeacherUid ? " (Me)" : ""}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select destination period"
                    value={bulkMovePeriod}
                    onChange={(e) => setBulkMovePeriod(e.target.value)}
                    className="border border-slate-300 rounded px-2 py-1 text-xs bg-white font-semibold"
                  >
                    <option value="">Keep Period</option>
                    {periodsConfig.map((p) => (
                      <option key={p.number} value={p.number}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={handleBulkMoveSelected}
                    className="px-2.5 py-1 rounded-md bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-40 text-white font-bold"
                  >
                    {bulkBusy ? "Moving..." : "Move"}
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={bulkBusy}
                onClick={handleBulkRemoveSelected}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-bold"
              >
                {bulkBusy
                  ? "Removing..."
                  : `Remove Selected (${visibleSelectedIds.length})`}
              </button>
            </div>
          </div>
        )}

        {filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No students in {currentPeriodConfig.label} match this filter. Click{" "}
            <strong>Upload Class List from Aeries</strong> or{" "}
            <strong>Upload CSV / Bulk Paste</strong> above, or add a student manually.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="py-2.5 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label={`Select all students in ${currentPeriodConfig.label}`}
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="w-4 h-4 rounded border-slate-300 text-[#0f4c81] cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Student ID</th>
                  <th className="py-2.5 px-4">Gender</th>
                  <th className="py-2.5 px-4">Grade</th>
                  <th className="py-2.5 px-4">Group</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((stu) => {
                  const isActive = stu.active !== false;
                  const isEditing = editingStudentId === stu.id;
                  const isSelected = selectedStudentIds.has(stu.id);
                  const canMoveToOtherTeacher = activeSchoolTeachers.some(
                    (t) => t.uid !== getStudentOwnerUid(stu, workspace)
                  );

                  if (isEditing) {
                    return (
                      <tr key={stu.id} className="bg-sky-50/60">
                        <td className="py-2 pl-4 pr-2" />
                        <td className="py-2 px-4">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={editDraft.firstName}
                              onChange={(e) =>
                                setEditDraft((d) => ({
                                  ...d,
                                  firstName: e.target.value,
                                }))
                              }
                              className="w-24 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                              placeholder="First"
                            />
                            <input
                              type="text"
                              value={editDraft.lastName}
                              onChange={(e) =>
                                setEditDraft((d) => ({
                                  ...d,
                                  lastName: e.target.value,
                                }))
                              }
                              className="w-24 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                              placeholder="Last"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            value={editDraft.studentId}
                            onChange={(e) =>
                              setEditDraft((d) => ({
                                ...d,
                                studentId: e.target.value,
                              }))
                            }
                            className="w-24 border border-slate-300 rounded px-2 py-1 text-xs font-mono bg-white"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <select
                            value={editDraft.gender}
                            onChange={(e) =>
                              setEditDraft((d) => ({
                                ...d,
                                gender: e.target.value,
                              }))
                            }
                            className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                          >
                            <option value="Female">Female</option>
                            <option value="Male">Male</option>
                            <option value="Non-Binary">Non-Binary</option>
                          </select>
                        </td>
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            value={editDraft.gradeLevel}
                            onChange={(e) =>
                              setEditDraft((d) => ({
                                ...d,
                                gradeLevel: e.target.value,
                              }))
                            }
                            className="w-14 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <select
                            value={editDraft.period}
                            onChange={(e) =>
                              setEditDraft((d) => ({
                                ...d,
                                period: Number(e.target.value),
                              }))
                            }
                            className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                          >
                            {PERIOD_NUMBERS.map((n) => (
                              <option key={n} value={n}>
                                Period {n}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-4 text-xs text-slate-500">
                          Editing
                        </td>
                        <td className="py-2 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => saveEditStudent(stu.id)}
                            className="text-xs bg-emerald-700 text-white px-2.5 py-1 rounded font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingStudentId(null)}
                            className="text-xs text-slate-600 hover:underline"
                          >
                            Cancel
                          </button>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={stu.id}
                      className={`${!isActive ? "opacity-50 bg-slate-50" : ""} ${
                        isSelected ? "bg-sky-50/50" : ""
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${stu.firstName} ${stu.lastName}`}
                          checked={isSelected}
                          onChange={() => toggleSelectStudent(stu.id)}
                          className="w-4 h-4 rounded border-slate-300 text-[#0f4c81] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[17px] text-slate-900">
                        <div>
                          {stu.lastName}, {stu.firstName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {getTeacherLabel(
                              workspace,
                              getStudentOwnerUid(stu, workspace),
                              stu.teacherName
                            )}
                          </span>
                          {isStudentSharedWith(stu, currentTeacherUid, workspace) && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                              Shared With Me
                            </span>
                          )}
                          {isStudentOwnedBy(stu, currentTeacherUid, workspace) &&
                            Array.isArray(stu.sharedWithUids) &&
                            stu.sharedWithUids.length > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                Shared ({stu.sharedWithUids.length})
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-600">
                        {stu.studentId || "—"}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">
                        {stu.gender || "—"}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">
                        {stu.gradeLevel || "—"}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={stu.group || ""}
                          onChange={(e) =>
                            updateStudent(
                              workspaceId,
                              activeYear.id,
                              stu.id,
                              { group: e.target.value },
                              demoMode
                            )
                          }
                          className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white"
                        >
                          <option value="">Unassigned</option>
                          {stu.group && !periodGroups.includes(stu.group) && (
                            <option value={stu.group}>{stu.group}</option>
                          )}
                          {periodGroups.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            updateStudent(
                              workspaceId,
                              activeYear.id,
                              stu.id,
                              { active: !isActive },
                              demoMode
                            )
                          }
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {isActive ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2.5 whitespace-nowrap">
                        {canMoveToOtherTeacher && (
                          <button
                            type="button"
                            onClick={() => openMoveStudentModal(stu)}
                            className="text-xs text-amber-700 hover:underline font-semibold"
                          >
                            Move
                          </button>
                        )}
                        {coTeachers.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShareModalStudent(stu)}
                            className="text-xs text-indigo-700 hover:underline font-semibold"
                          >
                            Share
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditStudent(stu)}
                          className="text-xs text-sky-700 hover:underline font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              confirm(
                                `Remove ${stu.firstName} ${stu.lastName} from Period ${selectedPeriod}?`
                              )
                            ) {
                              deleteStudent(
                                workspaceId,
                                activeYear.id,
                                stu.id,
                                demoMode
                              );
                            }
                          }}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Move Student to Another Teacher in Same School Modal */}
      {moveModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmMoveSingleStudent}
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Move Student — {moveModalStudent.firstName}{" "}
                  {moveModalStudent.lastName}
                </h3>
                <p className="text-xs text-slate-500">
                  Current Teacher:{" "}
                  <strong>
                    {getTeacherLabel(
                      workspace,
                      getStudentOwnerUid(moveModalStudent, workspace),
                      moveModalStudent.teacherName
                    )}
                  </strong>{" "}
                  • Period {moveModalStudent.period}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoveModalStudent(null)}
                className="text-slate-400 hover:text-slate-700 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  New Teacher (Same School)
                </label>
                <select
                  required
                  value={moveModalTeacherUid}
                  onChange={(e) => setMoveModalTeacherUid(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  {activeSchoolTeachers.map((t) => (
                    <option key={t.uid} value={t.uid}>
                      {t.name}
                      {t.email ? ` (${t.email})` : ""}
                      {t.uid === getStudentOwnerUid(moveModalStudent, workspace)
                        ? " — Current"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Period
                </label>
                <select
                  value={moveModalPeriod}
                  onChange={(e) => setMoveModalPeriod(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  {periodsConfig.map((p) => (
                    <option key={p.number} value={p.number}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                This transfers primary ownership of the student (along with their FitnessGram history) to the selected teacher at{" "}
                <strong>{workspace?.name || "your school"}</strong>.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMoveModalStudent(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkBusy || !moveModalTeacherUid}
                className="px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] disabled:opacity-50 text-white text-xs font-bold"
              >
                {bulkBusy ? "Moving..." : "Move Student"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Individual Student Sharing / Reassign Modal */}
      {shareModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Share Student — {shareModalStudent.firstName}{" "}
                  {shareModalStudent.lastName}
                </h3>
                <p className="text-xs text-slate-500">
                  Primary Teacher:{" "}
                  <strong>
                    {getTeacherLabel(
                      workspace,
                      getStudentOwnerUid(shareModalStudent, workspace),
                      shareModalStudent.teacherName
                    )}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalStudent(null)}
                className="text-slate-400 hover:text-slate-700 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700">
                Share Access With School Co-Teachers
              </div>
              <div className="space-y-1.5">
                {schoolTeachers
                  .filter(
                    (t) =>
                      t.uid !== getStudentOwnerUid(shareModalStudent, workspace)
                  )
                  .map((t) => {
                    const isShared = (
                      shareModalStudent.sharedWithUids || []
                    ).includes(t.uid);
                    return (
                      <label
                        key={t.uid}
                        className="flex items-center justify-between gap-2 border border-slate-200 rounded-xl px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {t.email}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={isShared}
                          onChange={() =>
                            handleToggleStudentShare(shareModalStudent, t.uid)
                          }
                          className="w-4 h-4 rounded text-[#0f4c81]"
                        />
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Transfer Primary Teacher (if student changed classes)
              </label>
              <select
                value={getStudentOwnerUid(shareModalStudent, workspace)}
                onChange={(e) =>
                  handleReassignStudentTeacher(shareModalStudent, e.target.value)
                }
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
              >
                {schoolTeachers.map((t) => (
                  <option key={t.uid} value={t.uid}>
                    {t.name} ({t.email || "Teacher"})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShareModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-[#0f4c81] text-white text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
