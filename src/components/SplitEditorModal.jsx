import { useState } from "react";
import { formatDuration, parseTimeInputToMs } from "../lib/formatters";
import {
  buildManualSplitDrafts,
  buildSplitsFromEntries,
} from "../lib/splitHelpers";

/**
 * Manual lap / split editor for a single runner.
 * Teachers can type either the cumulative clock time or the lap (segment)
 * time — the other field updates automatically. Rows may be left blank when a
 * split was missed (sparse entries are saved as-is).
 */
export default function SplitEditorModal({
  student,
  splitDefinitions = [],
  result = null,
  onSave,
  onClose,
}) {
  const [drafts, setDrafts] = useState(() =>
    buildManualSplitDrafts(result, splitDefinitions).map((d) => ({
      ...d,
      cumulativeText: d.cumulativeMs != null ? formatDuration(d.cumulativeMs) : "",
      segmentText: d.segmentMs != null ? formatDuration(d.segmentMs) : "",
    }))
  );
  const [error, setError] = useState("");

  const recomputeSegments = (list) => {
    let prevCum = 0;
    for (let i = 0; i < list.length; i += 1) {
      const cum = parseTimeInputToMs(list[i].cumulativeText);
      if (!cum) break;
      list[i].segmentText = formatDuration(Math.max(0, cum - prevCum));
      prevCum = cum;
    }
    return list;
  };

  const prevCumulativeFor = (list, idx) => {
    for (let i = idx - 1; i >= 0; i -= 1) {
      const cum = parseTimeInputToMs(list[i].cumulativeText);
      if (cum) return cum;
    }
    return 0;
  };

  const handleCumulativeChange = (idx, text) => {
    setError("");
    setDrafts((prev) => {
      const next = prev.map((d, i) =>
        i === idx ? { ...d, cumulativeText: text } : { ...d }
      );
      if (!parseTimeInputToMs(text)) {
        next[idx].segmentText = "";
      }
      return recomputeSegments(next);
    });
  };

  const handleSegmentChange = (idx, text) => {
    setError("");
    setDrafts((prev) => {
      const next = prev.map((d, i) =>
        i === idx ? { ...d, segmentText: text } : { ...d }
      );
      const segMs = parseTimeInputToMs(text);
      if (!segMs) {
        next[idx].cumulativeText = "";
      } else {
        const cum = prevCumulativeFor(prev, idx) + segMs;
        next[idx].cumulativeText = formatDuration(cum);
      }
      return recomputeSegments(next);
    });
  };

  const clearRow = (idx) => {
    setError("");
    setDrafts((prev) =>
      prev.map((d, i) =>
        i === idx ? { ...d, cumulativeText: "", segmentText: "" } : { ...d }
      )
    );
  };

  const clearAll = () => {
    setError("");
    setDrafts((prev) =>
      prev.map((d) => ({ ...d, cumulativeText: "", segmentText: "" }))
    );
  };

  const handleSave = (e) => {
    e.preventDefault();
    const entries = drafts
      .map((d) => ({
        splitNumber: d.splitNumber,
        cumulativeMs: parseTimeInputToMs(d.cumulativeText),
        rawText: d.cumulativeText.trim(),
      }))
      .filter((entry) => entry.rawText !== "");

    const bad = entries.find((entry) => !entry.cumulativeMs);
    if (bad) {
      const label = drafts[bad.splitNumber - 1]?.label || "Split";
      setError(
        `"${bad.rawText}" is not a valid time for ${label}. Use MM:SS.t (7:42.5) or total seconds (465).`
      );
      return;
    }

    const built = buildSplitsFromEntries(entries, splitDefinitions);
    if (built.error) {
      setError(built.error);
      return;
    }
    onSave(built);
  };

  const finishMs = (() => {
    for (let i = drafts.length - 1; i >= 0; i -= 1) {
      const cum = parseTimeInputToMs(drafts[i].cumulativeText);
      if (cum) return cum;
    }
    return null;
  })();

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto"
      >
        <div className="px-4 py-3 border-b border-slate-200 space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            Edit Laps / Splits — {student?.firstName} {student?.lastName}
          </h3>
          <p className="text-xs text-slate-500 leading-snug">
            Type either the <strong>Cumulative</strong> clock time or the{" "}
            <strong>Split</strong> (lap) time — the other updates automatically.
            The final split becomes the finish time used in reports and records.
          </p>
        </div>

        <div className="px-4 py-3 space-y-2">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center text-[10px] font-bold uppercase tracking-wide text-slate-500">
            <span>Split</span>
            <span className="text-center">Cumulative</span>
            <span className="text-center">Split Time</span>
            <span />
          </div>

          {drafts.map((draft, idx) => {
            const isFinishRow = idx === drafts.length - 1;
            return (
              <div
                key={draft.splitNumber}
                className={`grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center rounded-xl border px-2 py-1.5 ${
                  isFinishRow
                    ? "bg-emerald-50 border-emerald-300"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">
                    #{draft.splitNumber} {draft.label}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {isFinishRow ? "Finish" : "Lap / split mark"}
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.cumulativeText}
                  onChange={(e) =>
                    handleCumulativeChange(idx, e.target.value)
                  }
                  placeholder="00:00.0"
                  aria-label={`Cumulative time for ${draft.label}`}
                  className="w-[5.75rem] border border-slate-300 rounded-lg px-2 py-1.5 text-sm font-mono text-center bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.segmentText}
                  onChange={(e) => handleSegmentChange(idx, e.target.value)}
                  placeholder="0:00.0"
                  aria-label={`Split time for ${draft.label}`}
                  className="w-[4.75rem] border border-slate-300 rounded-lg px-2 py-1.5 text-sm font-mono text-center bg-white focus:outline-none focus:ring-2 focus:ring-[#0f4c81]"
                />
                <button
                  type="button"
                  onClick={() => clearRow(idx)}
                  title="Clear this split"
                  aria-label={`Clear ${draft.label}`}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 font-bold"
                >
                  ✕
                </button>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-semibold text-red-600 hover:underline"
            >
              Clear all splits
            </button>
            <span className="text-xs font-semibold text-slate-700">
              {finishMs
                ? `Latest time: ${formatDuration(finishMs)}`
                : "No times entered"}
            </span>
          </div>

          {error && (
            <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#0f4c81] hover:bg-[#0c3e69] text-white text-xs font-bold"
          >
            Save Splits
          </button>
        </div>
      </form>
    </div>
  );
}