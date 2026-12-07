import { useMemo, useRef, useState } from "react";
import { bulkImportHistoricalScores } from "../lib/dataStore";
import { PERIOD_NUMBERS } from "../lib/defaults";
import { downloadCsv, getTodayIsoDate } from "../lib/formatters";
import {
  buildHistoricalScoresTemplateRows,
  parseHistoricalScoresText,
} from "../lib/scoreCsvParser";

export default function HistoricalScoreImporter({
  workspaceId,
  schoolYears = [],
  activeYearId = "",
  exercises = [],
  currentTeacherUid = "",
  currentTeacherName = "",
  onSelectYear,
  demoMode = false,
}) {
  const fileInputRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [targetYearId, setTargetYearId] = useState("");
  const [defaultPeriod, setDefaultPeriod] = useState(1);
  const [defaultDate, setDefaultDate] = useState(() => getTodayIsoDate());
  const [titlePrefix, setTitlePrefix] = useState("Historical Import");
  const [fallbackExerciseId, setFallbackExerciseId] = useState("");
  const [rawText, setRawText] = useState("");
  const [filename, setFilename] = useState("");
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState("");

  const resolvedYearId =
    targetYearId && schoolYears.some((y) => y.id === targetYearId)
      ? targetYearId
      : activeYearId || schoolYears[0]?.id || "";

  const resolvedYear = useMemo(
    () => schoolYears.find((y) => y.id === resolvedYearId) || null,
    [schoolYears, resolvedYearId]
  );

  const fallbackExercise = useMemo(
    () =>
      exercises.find((e) => e.id === fallbackExerciseId) ||
      exercises[0] ||
      null,
    [exercises, fallbackExerciseId]
  );

  const parsed = useMemo(() => {
    if (!rawText.trim()) {
      return {
        mode: "empty",
        hasHeader: false,
        detectedExercises: [],
        ignoredStudentIdColumn: false,
        rows: [],
        totalScores: 0,
        warnings: [],
      };
    }
    return parseHistoricalScoresText(rawText, {
      exercises,
      fallbackExercise,
      defaultPeriod,
      defaultDate,
    });
  }, [rawText, exercises, fallbackExercise, defaultPeriod, defaultDate]);

  const handleFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ""));
      setFilename(file.name);
      setFeedback("");
    };
    reader.onerror = () => alert("Could not read that CSV/TXT file.");
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const rows = buildHistoricalScoresTemplateRows(exercises, defaultDate);
    downloadCsv("MenifeeFit_Historical_Scores_Template.csv", rows);
  };

  const handleCommitImport = async () => {
    if (!workspaceId || !resolvedYearId || parsed.rows.length === 0) return;
    setImporting(true);
    setFeedback("");
    try {
      const res = await bulkImportHistoricalScores(
        workspaceId,
        resolvedYearId,
        parsed.rows,
        {
          titlePrefix,
          teacherUid: currentTeacherUid,
          teacherName: currentTeacherName,
        },
        demoMode
      );
      setFeedback(
        `Imported ${res.scoresImported} score(s) across ${res.activitiesCreated} activity sheet(s) into ${
          resolvedYear?.label || "selected school year"
        }${
          res.studentsAdded > 0
            ? ` (${res.studentsAdded} new student(s) added to that year's roster)`
            : " (all students matched existing roster)"
        }.${
          parsed.ignoredStudentIdColumn
            ? " Student IDs were automatically discarded for privacy."
            : ""
        }`
      );
      setRawText("");
      setFilename("");
    } catch (err) {
      alert("Historical score import failed: " + (err?.message || err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Bulk Import Historical Scores (CSV / Spreadsheet)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload a past FitnessGram spreadsheet (or paste from Excel / Google Sheets) into any active or archived school year. Student ID columns are automatically discarded for student privacy.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
          >
            Download CSV Template
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-bold px-3.5 py-1.5 rounded-lg bg-[#0f4c81] hover:bg-[#0c3e69] text-white"
          >
            {expanded ? "Hide Importer" : "Import Scores CSV"}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
          <span>✓ {feedback}</span>
          {resolvedYear && resolvedYear.id !== activeYearId && onSelectYear && (
            <button
              type="button"
              onClick={() => onSelectYear(resolvedYear.id)}
              className="text-xs font-bold text-emerald-900 underline"
            >
              Open {resolvedYear.label} →
            </button>
          )}
        </div>
      )}

      {expanded && (
        <div className="border-t border-slate-200 pt-4 space-y-4">
          {/* Import Target Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target School Year *
              </label>
              <select
                value={resolvedYearId}
                onChange={(e) => setTargetYearId(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
              >
                {schoolYears.map((yr) => (
                  <option key={yr.id} value={yr.id}>
                    {yr.label} {yr.archived ? "(Historical)" : "(Active)"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Period (if not in CSV)
              </label>
              <select
                value={defaultPeriod}
                onChange={(e) => setDefaultPeriod(Number(e.target.value))}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
              >
                {PERIOD_NUMBERS.map((n) => (
                  <option key={n} value={n}>
                    Period {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Test Date
              </label>
              <input
                type="date"
                value={defaultDate}
                onChange={(e) => setDefaultDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Single-Score Exercise
              </label>
              <select
                value={fallbackExercise?.id || ""}
                onChange={(e) => setFallbackExerciseId(e.target.value)}
                title="Used if your CSV has a generic 'Score' column instead of named exercise columns"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold bg-white"
              >
                {exercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.defaultType === "time" ? "Time" : ex.unit || "Count"})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Activity Label Prefix
              </label>
              <input
                type="text"
                value={titlePrefix}
                onChange={(e) => setTitlePrefix(e.target.value)}
                placeholder="e.g., Spring FitnessGram"
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-white"
              />
            </div>
          </div>

          {/* File Drop + Paste Box */}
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
                  Drop a Historical Scores CSV / TXT file
                </p>
                <p className="text-xs text-slate-500">
                  Auto-detects multi-exercise columns (Curl-Ups, Push-Ups, Mile Run, PACER…) or a single Score column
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
                {filename && (
                  <span className="text-xs text-emerald-700 font-semibold">
                    Loaded: {filename}
                  </span>
                )}
              </div>
            </div>

            <div className="md:col-span-7 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Or Paste Rows from Excel / Google Sheets (Comma or Tab-Separated)
              </label>
              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setFeedback("");
                }}
                placeholder={
                  "First Name, Last Name, Gender, Grade, Period, Date, Curl-Ups, Mile Run\nMaya, Lin, Female, 7, 1, 2025-04-15, 42, 07:45.0\nLiam, Vance, Male, 7, 1, 2025-04-15, 50, 06:58.5"
                }
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          {parsed.ignoredStudentIdColumn && (
            <div className="text-xs bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-3 py-2 font-medium">
              Privacy protection: A Student ID column was detected in your file and will be automatically discarded (never imported or saved).
            </div>
          )}

          {parsed.warnings.length > 0 && (
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2.5 space-y-1">
              {parsed.warnings.slice(0, 6).map((w, i) => (
                <div key={i}>{w}</div>
              ))}
              {parsed.warnings.length > 6 && (
                <div className="font-semibold">
                  + {parsed.warnings.length - 6} more warning(s)
                </div>
              )}
            </div>
          )}

          {parsed.rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <div className="text-xs text-slate-800 space-y-0.5">
                  <div className="font-bold">
                    Ready to import {parsed.totalScores} score(s) for{" "}
                    {parsed.rows.length} student(s) into{" "}
                    <span className="text-[#0f4c81]">
                      {resolvedYear?.label || "selected year"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Mode:{" "}
                    <strong>
                      {parsed.mode === "matrix"
                        ? "Multi-Exercise Spreadsheet"
                        : "Single Exercise"}
                    </strong>{" "}
                    • Exercises:{" "}
                    {parsed.detectedExercises.map((e) => e.name).join(", ")}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRawText("");
                      setFilename("");
                    }}
                    className="text-xs border border-slate-300 bg-white px-3 py-1.5 rounded-lg text-slate-600 font-semibold"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={importing || !resolvedYearId}
                    onClick={handleCommitImport}
                    className="text-xs bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg font-bold"
                  >
                    {importing
                      ? "Importing Scores..."
                      : `Import ${parsed.totalScores} Score(s)`}
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase sticky top-0">
                    <tr>
                      <th className="py-1.5 px-3">Student</th>
                      <th className="py-1.5 px-3">Per</th>
                      <th className="py-1.5 px-3">Gen / Gr</th>
                      <th className="py-1.5 px-3">Date</th>
                      <th className="py-1.5 px-3">Scores to Import</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.rows.slice(0, 25).map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-3 font-semibold text-slate-900">
                          {row.lastName}, {row.firstName}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">
                          P{row.period}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600">
                          {[row.gender, row.gradeLevel ? `Gr ${row.gradeLevel}` : ""]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </td>
                        <td className="py-1.5 px-3 text-slate-600 font-mono">
                          {row.date || "—"}
                        </td>
                        <td className="py-1.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {row.scores.map((sc, sIdx) => (
                              <span
                                key={sIdx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[11px]"
                              >
                                <span className="font-sans font-semibold text-emerald-800">
                                  {sc.exerciseName}:
                                </span>
                                <span>{sc.display}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsed.rows.length > 25 && (
                  <div className="text-[11px] text-slate-500 px-3 py-1.5 bg-slate-50 border-t border-slate-200">
                    Showing first 25 of {parsed.rows.length} student rows...
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
