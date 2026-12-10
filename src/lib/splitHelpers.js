/**
 * Laps / Splits helpers for timed activities (Mile Run, sprints, XC races).
 *
 * Activity document shape (optional, only for timed activities):
 *   splitDefinitions: [{ id, label }]   // ordered — the LAST split is the Finish
 *
 * Result record shape (per student):
 *   splits: [{ splitNumber, label, cumulativeMs, segmentMs }]
 *
 * `timeMs` on the result record stays the authoritative finish time so all
 * existing reports, records, and rankings keep working unchanged.
 */

export const MAX_SPLITS = 20;

export const MIN_SPLIT_GAP_MS = 50; // guards accidental double-taps

export function createSplitId() {
  return `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const SPLIT_PRESETS = [
  {
    id: "mile-4laps",
    name: "Mile Run — 4 × 400m Laps",
    labels: ["Lap 1", "Lap 2", "Lap 3", "Finish (1 Mile)"],
  },
  {
    id: "1600-4laps",
    name: "1600m — 4 × 400m Laps",
    labels: ["Lap 1", "Lap 2", "Lap 3", "Finish (1600m)"],
  },
  {
    id: "800-2laps",
    name: "800m — 2 × 400m Laps",
    labels: ["Lap 1", "Finish (800m)"],
  },
  {
    id: "400-2x200",
    name: "400m — 200m Split + Finish",
    labels: ["200m Split", "Finish (400m)"],
  },
  {
    id: "200-100finish",
    name: "200m — 100m Split + Finish",
    labels: ["100m Split", "Finish (200m)"],
  },
  {
    id: "3200-8laps",
    name: "3200m — 8 × 400m Laps",
    labels: [
      "Lap 1",
      "Lap 2",
      "Lap 3",
      "Lap 4",
      "Lap 5",
      "Lap 6",
      "Lap 7",
      "Finish (3200m)",
    ],
  },
  {
    id: "xc-3mile",
    name: "3 Mile / 5K XC — Mile Splits",
    labels: ["Mile 1", "Mile 2", "Finish (3 Mile)"],
  },
  {
    id: "sprint-100s",
    name: "100m / 200m / 300m / 400m Splits",
    labels: ["100m", "200m", "300m", "Finish (400m)"],
  },
];

export const SPLIT_LABEL_STYLES = [
  { value: "laps", label: "Laps — Lap 1, Lap 2, Lap 3…" },
  { value: "distance", label: "Distances — 100m, 200m, 300m…" },
  { value: "miles", label: "Miles — Mile 1, Mile 2, Mile 3…" },
  { value: "splits", label: "Generic — Split 1, Split 2, Split 3…" },
];

function clampSplitCount(count) {
  const n = Math.round(Number(count) || 0);
  if (n < 1) return 1;
  return Math.min(MAX_SPLITS, n);
}

/**
 * Builds a fresh ordered list of split labels.
 * The final label is always flagged as the finish.
 */
export function buildSplitLabels(count, style = "laps") {
  const total = clampSplitCount(count);
  const labels = [];
  for (let i = 1; i <= total; i += 1) {
    const isFinish = i === total;
    let base;
    if (style === "distance") {
      base = `${i * 100}m`;
    } else if (style === "miles") {
      base = `Mile ${i}`;
    } else if (style === "splits") {
      base = `Split ${i}`;
    } else {
      base = `Lap ${i}`;
    }
    if (total === 1) {
      labels.push("Finish");
    } else if (isFinish) {
      labels.push(`${base} — Finish`);
    } else {
      labels.push(base);
    }
  }
  return labels;
}

/**
 * Sanitizes stored split definitions into [{ id, label }].
 */
export function normalizeSplitDefinitions(raw, maxSplits = MAX_SPLITS) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") {
        const label = item.trim();
        return label ? { id: createSplitId(), label } : null;
      }
      if (item && typeof item === "object") {
        const label = String(item.label || item.distance || "").trim();
        if (!label) return null;
        return {
          id: String(item.id || "").trim() || createSplitId(),
          label,
        };
      }
      return null;
    })
    .filter(Boolean)
    .slice(0, maxSplits);
}

/**
 * Ordered recorded splits for a single student result (handles sparse data
 * such as a finish-only entry typed in by a teacher).
 */
export function getResultSplits(result) {
  const list = Array.isArray(result?.splits) ? result.splits : [];
  return list
    .map((item, idx) => ({
      splitNumber: Number(item?.splitNumber) || idx + 1,
      label: String(item?.label || ""),
      cumulativeMs: Math.max(0, Math.round(Number(item?.cumulativeMs) || 0)),
      segmentMs: Math.max(0, Math.round(Number(item?.segmentMs) || 0)),
    }))
    .sort((a, b) => a.splitNumber - b.splitNumber);
}

export function isResultFinished(result) {
  return Number(result?.timeMs) > 0;
}

/** First split (1-based) the runner has not recorded yet, or null when done. */
export function getNextSplitNumber(result, splitDefinitions) {
  const defs = normalizeSplitDefinitions(splitDefinitions);
  if (defs.length === 0) return null;
  const recorded = new Set(getResultSplits(result).map((s) => s.splitNumber));
  for (let i = 1; i <= defs.length; i += 1) {
    if (!recorded.has(i)) return i;
  }
  return null;
}

/**
 * Records the runner's next split at `elapsedMs` (cumulative event clock).
 * Returns { splits, timeMs } for the result patch, or null when nothing
 * should be recorded (already finished, no definitions, or a duplicate tap).
 */
export function recordNextSplit(result, splitDefinitions, elapsedMs) {
  const defs = normalizeSplitDefinitions(splitDefinitions);
  if (defs.length === 0) return null;
  if (isResultFinished(result)) return null;

  const nextNumber = getNextSplitNumber(result, defs);
  if (nextNumber == null) return null;

  const cumulativeMs = Math.max(0, Math.round(Number(elapsedMs) || 0));
  if (cumulativeMs <= 0) return null;

  const existing = getResultSplits(result);
  const priorRecorded = existing.filter((s) => s.splitNumber < nextNumber);
  // Do not fill a gap behind an already-recorded later split — ordering would
  // break. Teachers fix those with the manual split editor instead.
  const laterRecorded = existing.filter((s) => s.splitNumber > nextNumber);
  if (laterRecorded.length > 0) return null;
  const prevCumMs = priorRecorded.length
    ? priorRecorded[priorRecorded.length - 1].cumulativeMs
    : 0;

  // Ignore accidental double-taps (same instant) so real splits are not lost.
  if (cumulativeMs - prevCumMs < MIN_SPLIT_GAP_MS) return null;

  const def = defs[nextNumber - 1];
  const entry = {
    splitNumber: nextNumber,
    label: def.label || `Split ${nextNumber}`,
    cumulativeMs,
    segmentMs: Math.max(0, cumulativeMs - prevCumMs),
  };
  const splits = [...existing, entry].sort(
    (a, b) => a.splitNumber - b.splitNumber
  );
  const isFinishSplit = nextNumber === defs.length;

  return {
    splits,
    timeMs: isFinishSplit ? cumulativeMs : null,
  };
}

/**
 * Removes the most recent split tap for one runner.
 * Returns { splits, timeMs } for the result patch, or null when empty.
 */
export function undoLastSplit(result, splitDefinitions) {
  const defs = normalizeSplitDefinitions(splitDefinitions);
  const existing = getResultSplits(result);
  if (existing.length === 0) return null;

  const splits = existing.slice(0, -1);
  if (splits.length === 0) {
    return { splits: [], timeMs: null };
  }
  const last = splits[splits.length - 1];
  const hasFinishSplit = defs.length > 0 && last.splitNumber === defs.length;
  return {
    splits,
    timeMs: hasFinishSplit ? last.cumulativeMs : null,
  };
}

/**
 * Draft rows for manual split editing (one row per configured split).
 */
export function buildManualSplitDrafts(result, splitDefinitions) {
  const defs = normalizeSplitDefinitions(splitDefinitions);
  const recorded = getResultSplits(result);
  return defs.map((def, idx) => {
    const found = recorded.find((s) => s.splitNumber === idx + 1) || null;
    return {
      splitNumber: idx + 1,
      label: def.label || `Split ${idx + 1}`,
      cumulativeMs: found ? found.cumulativeMs : null,
      segmentMs: found ? found.segmentMs : null,
    };
  });
}

/**
 * Converts edited cumulative entries ({ splitNumber, cumulativeMs }) into a
 * result patch. Blank entries are skipped (sparse splits are allowed), and
 * cumulative times must strictly increase in split order.
 *
 * Returns { splits, timeMs } or { error }.
 */
export function buildSplitsFromEntries(entries, splitDefinitions) {
  const defs = normalizeSplitDefinitions(splitDefinitions);
  const clean = (Array.isArray(entries) ? entries : [])
    .filter((e) => e && e.cumulativeMs != null)
    .sort((a, b) => a.splitNumber - b.splitNumber);

  const splits = [];
  let prevCum = 0;
  for (const entry of clean) {
    const cumulativeMs = Math.round(Number(entry.cumulativeMs));
    if (!Number.isFinite(cumulativeMs) || cumulativeMs <= 0) {
      return { error: "Split times must be greater than zero." };
    }
    if (cumulativeMs <= prevCum) {
      const label =
        defs[entry.splitNumber - 1]?.label || `Split ${entry.splitNumber}`;
      return {
        error: `${label} must be later than the previous recorded split.`,
      };
    }
    const def = defs[entry.splitNumber - 1];
    splits.push({
      splitNumber: entry.splitNumber,
      label: def?.label || `Split ${entry.splitNumber}`,
      cumulativeMs,
      segmentMs: cumulativeMs - prevCum,
    });
    prevCum = cumulativeMs;
  }

  if (splits.length === 0) {
    return { splits: [], timeMs: null };
  }

  const last = splits[splits.length - 1];
  const total = defs.length;
  return {
    splits,
    timeMs: total > 0 && last.splitNumber === total ? last.cumulativeMs : null,
  };
}