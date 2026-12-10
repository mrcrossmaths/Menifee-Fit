import { useRef } from "react";
import { formatDuration, normalizeGender } from "../lib/formatters";
import { getResultSplits, isResultFinished } from "../lib/splitHelpers";

/**
 * One line per student lap/split timer list — built for iPad (fast tapping),
 * desktop (dense rows) and iPhone (controls wrap below the name).
 *
 * Tapping anywhere on a row records that runner's next split. Each row also
 * gets Undo (last tap), Edit (manual splits), Absent, and Exempt controls.
 */
export default function SplitRunnerList({
  runners = [],
  splitDefinitions = [],
  resultsMap = {},
  running = false,
  onRecordSplit,
  onUndoSplit,
  onEditSplits,
  onSetStatus,
}) {
  const pointerStartRef = useRef(null);
  const didDragScrollRef = useRef(false);

  const handlePointerDown = (e) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    didDragScrollRef.current = false;
  };

  const handlePointerMove = (e) => {
    if (!pointerStartRef.current) return;
    const dx = Math.abs(e.clientX - pointerStartRef.current.x);
    const dy = Math.abs(e.clientY - pointerStartRef.current.y);
    if (dx > 8 || dy > 8) didDragScrollRef.current = true;
  };

  const handleRowTap = (runner) => {
    if (didDragScrollRef.current) {
      didDragScrollRef.current = false;
      return;
    }
    onRecordSplit?.(runner);
  };

  const total = splitDefinitions.length;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        pointerStartRef.current = null;
      }}
      onPointerCancel={() => {
        pointerStartRef.current = null;
        didDragScrollRef.current = false;
      }}
      className="runner-scroll-area max-h-[calc(100vh-175px)] overflow-y-auto pr-2.5"
    >
      {/*
        Each student card is capped at ~iPhone Pro width (390px) and cards flow
        across the page (1 on a phone, 2 on a small tablet, 3 on an iPad, 4 on
        a computer) so teachers see far more runners without scrolling.
      */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-start gap-1.5">
        {runners.map((stu) => {
        const res = resultsMap?.[stu.id];
        const recorded = getResultSplits(res);
        const isAbsent = res?.status === "absent";
        const isExempt = res?.status === "exempt";
        const isFinished = isResultFinished(res);
        const recordedSet = new Set(recorded.map((s) => s.splitNumber));
        const nextIndex = splitDefinitions.findIndex(
          (_, idx) => !recordedSet.has(idx + 1)
        );
        const nextDef = nextIndex >= 0 ? splitDefinitions[nextIndex] : null;
        const isFinishSplit = nextIndex === total - 1;
        const lastSplit = recorded.length
          ? recorded[recorded.length - 1]
          : null;
        const isInactive = isAbsent || isExempt;
        const gender = normalizeGender(stu.gender);
        const accentClass = isFinished
          ? "border-l-emerald-900"
          : isInactive
          ? "border-l-slate-400"
          : gender === "Male"
          ? "border-l-sky-500"
          : gender === "Female"
          ? "border-l-rose-500"
          : "border-l-slate-300";
        const rowClass = isFinished
          ? "bg-emerald-700 border-emerald-900 text-white shadow-xs"
          : isInactive
          ? "bg-slate-100 border-slate-300 text-slate-500"
          : recorded.length > 0
          ? "bg-sky-50 hover:bg-sky-100 border-sky-300 text-slate-900"
          : "bg-white hover:bg-emerald-50/70 border-slate-200 text-slate-900";
        const subtleText = isFinished
          ? "text-emerald-100"
          : isInactive
          ? "text-slate-400"
          : "text-slate-500";
        const metaText = [
          stu.group || "",
          stu.gradeLevel ? `Gr ${stu.gradeLevel}` : "",
        ]
          .filter(Boolean)
          .join(" • ");

        return (
          <div
            key={stu.id}
            onClick={() => handleRowTap(stu)}
            title={`Tap to record ${
              nextDef ? nextDef.label : "split"
            } for ${stu.firstName} ${stu.lastName}`}
            className={`w-full max-w-[390px] rounded-xl border border-l-4 px-2.5 py-2 transition select-none cursor-pointer active:scale-[0.995] ${accentClass} ${rowClass}`}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-bold text-[17px] leading-tight truncate">
                    {stu.lastName}, {stu.firstName}
                  </span>
                  {metaText && (
                    <span className={`text-[11px] ${subtleText}`}>
                      {metaText}
                    </span>
                  )}
                  {isAbsent && (
                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-600 text-white">
                      Absent
                    </span>
                  )}
                  {isExempt && (
                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-600 text-white">
                      Exempt
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={`text-[11px] font-semibold ${
                      isFinished ? "text-emerald-100" : "text-slate-600"
                    }`}
                  >
                    {isFinished
                      ? "✓ Finished all splits"
                      : nextDef
                      ? `Next: ${nextDef.label}`
                      : "No splits configured"}
                  </span>
                  {recorded.map((sp) => (
                    <span
                      key={sp.splitNumber}
                      title={`${sp.label} — ${formatDuration(sp.cumulativeMs)}`}
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                        isFinished
                          ? "bg-emerald-900/60 text-emerald-100"
                          : "bg-white border border-slate-200 text-slate-700"
                      }`}
                    >
                      #{sp.splitNumber} {formatDuration(sp.cumulativeMs)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div
                  className={`font-mono text-[15px] font-bold leading-tight ${
                    isFinished ? "text-white" : "text-slate-900"
                  }`}
                >
                  {lastSplit ? formatDuration(lastSplit.cumulativeMs) : "—"}
                </div>
                <div className={`text-[10px] font-semibold ${subtleText}`}>
                  {recorded.length} / {total} splits
                </div>
              </div>
            </div>

            <div className="mt-1.5 space-y-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRecordSplit?.(stu);
                }}
                disabled={isFinished || !nextDef}
                className={`w-full px-2.5 py-2 rounded-lg text-xs font-extrabold min-h-[40px] transition truncate ${
                  isFinished
                    ? "bg-emerald-900/70 text-emerald-100 cursor-default"
                    : isInactive
                    ? "bg-slate-300 text-slate-600"
                    : isFinishSplit
                    ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                    : "bg-[#0f4c81] hover:bg-[#0c3e69] text-white"
                }`}
              >
                {isFinished
                  ? "✓ Finished"
                  : isFinishSplit
                  ? "Record Finish"
                  : `Record ${nextDef ? nextDef.label : "Split"}`}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUndoSplit?.(stu);
                  }}
                  disabled={recorded.length === 0}
                  title="Undo this runner's last split tap"
                  className={`flex-1 px-1.5 py-1.5 rounded-lg text-[11px] font-semibold min-h-[34px] border transition disabled:opacity-30 ${
                    isFinished
                      ? "bg-emerald-800 border-emerald-900 text-amber-200"
                      : "bg-white border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700"
                  }`}
                >
                  ↶ Undo
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditSplits?.(stu);
                  }}
                  disabled={running}
                  title={
                    running
                      ? "Stop the clock to edit splits manually"
                      : "Edit splits manually"
                  }
                  className={`flex-1 px-1.5 py-1.5 rounded-lg text-[11px] font-semibold min-h-[34px] border transition disabled:opacity-30 ${
                    isFinished
                      ? "bg-emerald-800 border-emerald-900 text-emerald-100"
                      : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  ✎ Edit
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetStatus?.(stu, "absent");
                  }}
                  disabled={running}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold min-h-[34px] border transition disabled:opacity-30 ${
                    isAbsent
                      ? "bg-amber-600 border-amber-700 text-white"
                      : "bg-white border-slate-300 text-slate-500 hover:bg-amber-50"
                  }`}
                >
                  Abs
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetStatus?.(stu, "exempt");
                  }}
                  disabled={running}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold min-h-[34px] border transition disabled:opacity-30 ${
                    isExempt
                      ? "bg-slate-700 border-slate-800 text-white"
                      : "bg-white border-slate-300 text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  Ex
                </button>
              </div>
            </div>
          </div>
        );
        })}
      </div>
    </div>
  );
}