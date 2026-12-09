import { useEffect, useState } from "react";
import { getReportBatch } from "../lib/dataStore";
import StudentProgressCard from "./StudentProgressCard";

export default function BatchReportViewer({
  workspaceId,
  batchId,
  inlineBatch = null,
  onClose,
  demoMode = false,
}) {
  const [batch, setBatch] = useState(inlineBatch);
  const [loading, setLoading] = useState(!inlineBatch);
  const [error, setError] = useState("");

  useEffect(() => {
    if (inlineBatch) {
      setBatch(inlineBatch);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    getReportBatch(workspaceId, batchId, demoMode)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setError(
            "Report batch not found. Make sure you are signed in to the teacher account (or Super Admin) that created this report link."
          );
        } else {
          setBatch(data);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, batchId, inlineBatch, demoMode]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 px-6 py-5 text-sm font-semibold text-slate-700">
          Loading batch progress reports...
        </div>
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 p-6 space-y-4">
          <h2 className="text-base font-bold text-red-700">
            Could Not Open Report Link
          </h2>
          <p className="text-xs text-slate-600">{error || "Batch not found."}</p>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 rounded-xl bg-[#0f4c81] text-white font-bold text-xs"
            >
              Return to Menifee-Fit
            </button>
          )}
        </div>
      </div>
    );
  }

  const snapshots = Array.isArray(batch.snapshots) ? batch.snapshots : [];

  return (
    <div className="batch-print-root min-h-screen bg-slate-100 py-5 px-4">
      {/* Sticky Print Control Bar (hidden when printing) */}
      <div className="max-w-4xl mx-auto mb-5 bg-slate-900 text-white rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3 no-print sticky top-3 z-20">
        <div>
          <div className="text-[11px] uppercase tracking-wider font-bold text-sky-300">
            Batch Student Progress Report ({snapshots.length} student
            {snapshots.length === 1 ? "" : "s"} • US Letter • 1 Page Per Student • Ink-Saving Print)
          </div>
          <div className="text-sm font-bold">{batch.reportTitle}</div>
          <div className="text-xs text-slate-300">
            {batch.schoolName} • {batch.schoolYearLabel} • {batch.periodLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs"
          >
            Print / Save All as PDF
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
            >
              ← Back to App
            </button>
          )}
        </div>
      </div>

      {/* 1-Student-Per-Page Print Stack */}
      <div className="batch-print-stack max-w-4xl mx-auto space-y-6">
        {snapshots.map((snap, idx) => (
          <StudentProgressCard
            key={snap?.student?.id || idx}
            snapshot={snap}
            schoolName={batch.schoolName}
            workspaceName={batch.workspaceName}
            logoDataUrl={batch.logoDataUrl}
            themeColor={batch.themeColor}
            schoolYearLabel={batch.schoolYearLabel}
            reportTitle={batch.reportTitle}
            generatedDate={batch.generatedDate}
          />
        ))}
      </div>
    </div>
  );
}
