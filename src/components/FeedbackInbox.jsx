import { useEffect, useMemo, useState } from "react";
import {
  deleteFeedbackItem,
  subscribeFeedback,
  updateFeedbackStatus,
} from "../lib/dataStore";

const CATEGORY_LABELS = {
  feature: "💡 Feature Recommendation",
  bug: "🐞 Bug / Issue",
  question: "❓ Question",
  help: "🆘 Need Help",
  suggestion: "💬 Comment / Suggestion",
};

export default function FeedbackInbox({
  brandColor = "#0f4c81",
  demoMode = false,
  onOpenCountChange = null,
  onOpenIdsChange = null,
  collapsible = false,
  isOpen = true,
  onToggle = null,
  needsAttention = false,
}) {
  const [items, setItems] = useState([]);
  const [statusFilter, setStatusFilter] = useState("open"); // "open" | "resolved" | "all"
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const unsub = subscribeFeedback(
      (list) => {
        setItems(list);
        setErrorMsg("");
      },
      (err) => {
        setErrorMsg(
          `Could not load feedback inbox: ${(
            err?.message || "Permission denied"
          ).replace("Firebase: ", "")}`
        );
      },
      demoMode
    );
    return () => unsub();
  }, [demoMode]);

  const openIds = useMemo(
    () =>
      items
        .filter((item) => (item.status || "open") === "open")
        .map((item) => item.id)
        .sort(),
    [items]
  );

  const openCount = openIds.length;

  useEffect(() => {
    if (onOpenCountChange) onOpenCountChange(openCount);
  }, [openCount, onOpenCountChange]);

  useEffect(() => {
    if (onOpenIdsChange) onOpenIdsChange(openIds);
  }, [openIds, onOpenIdsChange]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const st = item.status || "open";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [items, statusFilter, categoryFilter]);

  async function handleToggleResolved(item) {
    const currentStatus = item.status || "open";
    const nextStatus = currentStatus === "resolved" ? "open" : "resolved";
    setBusyId(item.id);
    setErrorMsg("");
    try {
      await updateFeedbackStatus(item.id, nextStatus, demoMode);
    } catch (err) {
      setErrorMsg(
        `Update failed: ${(err?.message || "Permission denied").replace(
          "Firebase: ",
          ""
        )}`
      );
    } finally {
      setBusyId("");
    }
  }

  async function handleDelete(itemId) {
    if (!confirm("Delete this feedback entry permanently?")) return;
    setBusyId(itemId);
    setErrorMsg("");
    try {
      await deleteFeedbackItem(itemId, demoMode);
    } catch (err) {
      setErrorMsg(
        `Delete failed: ${(err?.message || "Permission denied").replace(
          "Firebase: ",
          ""
        )}`
      );
    } finally {
      setBusyId("");
    }
  }

  return (
    <div
      className={`rounded-2xl shadow-sm border overflow-hidden transition ${
        needsAttention
          ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/70 shadow-[0_0_16px_rgba(251,191,36,0.35)]"
          : "bg-white border-slate-200"
      }`}
    >
      <div
        className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
          isOpen ? "border-b border-slate-200" : ""
        } ${
          collapsible
            ? needsAttention
              ? "hover:bg-amber-100/70 transition"
              : "hover:bg-slate-50/80 transition"
            : ""
        }`}
      >
        <div
          role={collapsible ? "button" : undefined}
          tabIndex={collapsible ? 0 : undefined}
          aria-expanded={collapsible ? isOpen : undefined}
          onClick={collapsible && onToggle ? onToggle : undefined}
          onKeyDown={
            collapsible && onToggle
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onToggle();
                  }
                }
              : undefined
          }
          className={collapsible ? "flex-1 min-w-[220px] cursor-pointer select-none" : ""}
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span>📥 Feature Requests, Bug Reports &amp; Help Inbox</span>
            {openCount > 0 ? (
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-sky-100 text-sky-900">
                {openCount} Open
              </span>
            ) : (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {items.length} Total
              </span>
            )}
            {needsAttention && (
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-300 text-amber-950">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-900 animate-pulse" />
                Needs Review
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Feature recommendations, bug reports, questions, and help notes submitted by signed-in teachers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOpen && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter feedback by status"
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
              >
                <option value="open">Open Only ({openCount})</option>
                <option value="resolved">Resolved</option>
                <option value="all">All ({items.length})</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter feedback by type"
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-white"
              >
                <option value="all">All Types</option>
                <option value="feature">💡 Feature Recommendations</option>
                <option value="bug">🐞 Bugs / Issues</option>
                <option value="question">❓ Questions</option>
                <option value="help">🆘 Need Help</option>
                <option value="suggestion">💬 Comments / Suggestions</option>
              </select>
            </>
          )}

          {collapsible && onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={isOpen}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold shrink-0"
            >
              {isOpen ? "Close ▴" : "Open ▾"}
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <div className="p-4 space-y-3">
        {errorMsg && (
          <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
            {errorMsg}
          </div>
        )}

        {filteredItems.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">
            No {statusFilter === "all" ? "" : statusFilter} feedback items match this filter.
          </p>
        ) : (
          filteredItems.map((item) => {
            const isResolved = (item.status || "open") === "resolved";
            const catLabel =
              CATEGORY_LABELS[item.category] || `💬 ${item.category || "Note"}`;
            const formattedDate = item.createdAt
              ? new Date(item.createdAt).toLocaleString()
              : "";

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-2 ${
                  isResolved
                    ? "bg-slate-50 border-slate-200"
                    : "bg-white border-sky-200 shadow-2xs"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800">
                      {catLabel}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        isResolved
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {isResolved ? "✓ Resolved" : "• Open"}
                    </span>
                    {item.schoolName && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {item.schoolName}
                      </span>
                    )}
                    {item.currentTab && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                        Tab: {item.currentTab}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formattedDate}
                  </span>
                </div>

                {item.subject && (
                  <div className="text-sm font-bold text-slate-900">
                    {item.subject}
                  </div>
                )}

                <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {item.message}
                </p>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500">
                    <strong className="text-slate-700">
                      {item.userName || "Signed-In User"}
                    </strong>{" "}
                    ({(item.userRole || "teacher").toUpperCase()})
                    {item.contactEmail ? ` • ${item.contactEmail}` : ""}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleToggleResolved(item)}
                      style={
                        !isResolved ? { backgroundColor: brandColor } : undefined
                      }
                      className={
                        isResolved
                          ? "px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                          : "px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-2xs"
                      }
                    >
                      {busyId === item.id
                        ? "Saving..."
                        : isResolved
                        ? "Reopen"
                        : "✓ Mark Resolved"}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="text-xs font-semibold text-red-600 hover:underline px-1.5"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
        </div>
      )}
    </div>
  );
}
