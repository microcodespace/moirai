import type {
  BaselineComparison,
  BaselineDiffMetric,
  DifferenceEventNote,
  ExperimentDefinition,
  ExperimentRunResult,
} from './types';

function formatDelta(delta: number, unit?: string): string {
  const rounded = Number(delta.toFixed(2));
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}${unit ? ` ${unit}` : ''}`;
}

/**
 * Compares a pinned baseline run against the current run with full parameter,
 * workload, seed, model-version, and event-level alignment checks.
 */
export function compareRuns(
  def: ExperimentDefinition,
  baseline: ExperimentRunResult,
  current: ExperimentRunResult,
): BaselineComparison {
  const sameModel =
    baseline.experimentId === current.experimentId &&
    baseline.modelVersion === current.modelVersion;

  const changedParams: BaselineComparison['changedParams'] = [];
  for (const param of def.params) {
    const bVal = baseline.config[param.key];
    const cVal = current.config[param.key];
    if (String(bVal) !== String(cVal)) {
      changedParams.push({
        key: param.key,
        label: param.label,
        baselineValue: bVal,
        currentValue: cVal,
      });
    }
  }

  const sameWorkload = baseline.workloadLabel === current.workloadLabel;
  const sameSeed = baseline.seed === current.seed;

  const comparable = sameModel && sameWorkload && sameSeed;
  let reason = 'Runs share the same model version, workload, and random seed.';
  if (!sameModel) {
    reason = `Model mismatch (${baseline.modelVersion} vs. ${current.modelVersion}) — results are not directly comparable.`;
  } else if (!sameWorkload || !sameSeed) {
    reason = 'Different workload or seed — differences reflect both inputs and configuration changes.';
  } else if (changedParams.length === 0) {
    reason = 'Configuration is identical to the pinned baseline.';
  }

  const metrics: BaselineDiffMetric[] = current.metrics.map((m) => {
    const bVal = baseline.metricMap[m.key] ?? 0;
    const cVal = m.value;
    const delta = cVal - bVal;
    const baseEntry = baseline.metrics.find((bm) => bm.key === m.key);
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      baselineValue: bVal,
      currentValue: cVal,
      delta,
      baselineFormatted: baseEntry?.formatted ?? String(bVal),
      currentFormatted: m.formatted,
      deltaFormatted: formatDelta(delta, m.unit),
      polarity: m.polarity,
    };
  });

  // Align events by index when counts match, otherwise compare by overlapping prefix up to 8 largest diffs
  const topDifferences: DifferenceEventNote[] = [];
  const limit = Math.min(baseline.events.length, current.events.length);
  for (let i = 0; i < limit; i++) {
    const bEvt = baseline.events[i];
    const cEvt = current.events[i];
    if (bEvt.kind !== cEvt.kind || bEvt.summary !== cEvt.summary) {
      topDifferences.push({
        eventIndex: i,
        title: cEvt.title,
        baselineSummary: bEvt.summary,
        currentSummary: cEvt.summary,
      });
      if (topDifferences.length >= 8) break;
    }
  }

  const alignmentLabel =
    baseline.events.length === current.events.length
      ? 'Aligned 1:1 by event index'
      : `Aligned by prefix (baseline ${baseline.events.length} events vs. current ${current.events.length} events)`;

  return {
    comparable,
    reason,
    changedParams,
    sameWorkload,
    sameSeed,
    metrics,
    topDifferences,
    alignmentLabel,
  };
}
