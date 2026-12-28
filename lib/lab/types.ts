export type ExperimentId =
  | 'cpu-cache'
  | 'cpu-scheduling'
  | 'network-latency'
  | 'db-indexing'
  | 'memory-allocation'
  | 'distributed-failures';

export type ExperimentCategory =
  | 'Hardware & Memory'
  | 'Operating Systems'
  | 'Networking'
  | 'Databases'
  | 'Distributed Systems';

export type ParamInputType = 'number' | 'select' | 'boolean' | 'text';

export interface ExperimentParamSchema {
  key: string;
  label: string;
  type: ParamInputType;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  defaultValue: string | number | boolean;
  description: string;
  group?: string;
}

export interface ExperimentReference {
  label: string;
  url: string;
  publisher: string;
}

export interface ExperimentLinks {
  parentAtlasNodeId: string;
  relatedAtlasNodeIds: string[];
  architectureNodeId?: string;
  relationshipPair?: { a: string; b: string };
  observatoryScenarioId?: string;
}

export interface MetricEntry {
  key: string;
  label: string;
  value: number;
  formatted: string;
  unit?: string;
  /** Optional polarity so comparison knows whether lower or higher is better */
  polarity?: 'higher_better' | 'lower_better' | 'neutral';
  estimated?: boolean;
}

export interface SimulationEvent {
  index: number;
  time: number;
  timeUnit?: string;
  kind: string;
  title: string;
  summary: string;
  /** Key/value breakdown displayed when inspecting a paused event */
  detail: Record<string, string | number | boolean>;
  /** Optional visual snapshot payload consumed by the experiment renderer */
  snapshot: unknown;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface ExperimentRunResult {
  experimentId: ExperimentId;
  modelVersion: string;
  config: Record<string, string | number | boolean>;
  seed: number;
  workloadLabel: string;
  initialStateSummary: string;
  metrics: MetricEntry[];
  metricMap: Record<string, number>;
  events: SimulationEvent[];
  eventCount: number;
  /** Optional static summary object (e.g., Gantt segments, final cache grid, latency bars) */
  summary: unknown;
  truncated?: boolean;
  warnings?: string[];
  runAtIso: string;
}

export interface SavedLabRun {
  id: string;
  name: string;
  experimentId: ExperimentId;
  modelVersion: string;
  config: Record<string, string | number | boolean>;
  seed: number;
  savedAtIso: string;
  isBaseline?: boolean;
  /** Summary metrics captured at save time so legacy versions remain visibly marked */
  metricsSnapshot: MetricEntry[];
}

export interface BaselineDiffMetric {
  key: string;
  label: string;
  unit?: string;
  baselineValue: number;
  currentValue: number;
  delta: number;
  deltaFormatted: string;
  baselineFormatted: string;
  currentFormatted: string;
  polarity?: 'higher_better' | 'lower_better' | 'neutral';
}

export interface DifferenceEventNote {
  eventIndex: number;
  title: string;
  baselineSummary: string;
  currentSummary: string;
}

export interface BaselineComparison {
  comparable: boolean;
  reason: string;
  changedParams: Array<{
    key: string;
    label: string;
    baselineValue: string | number | boolean;
    currentValue: string | number | boolean;
  }>;
  sameWorkload: boolean;
  sameSeed: boolean;
  metrics: BaselineDiffMetric[];
  topDifferences: DifferenceEventNote[];
  alignmentLabel: string;
}

export interface PredictionPrompt {
  question: string;
  options: Array<{ id: string; label: string }>;
  evaluate: (
    baseline: ExperimentRunResult | null,
    current: ExperimentRunResult,
  ) => {
    outcomeLabel: string;
    explanation: string;
    relatedEventIndices: number[];
  };
}

export interface ExperimentDefinition {
  id: ExperimentId;
  code: string;
  title: string;
  shortTitle: string;
  category: ExperimentCategory;
  modelVersion: string;
  summary: string;
  question: string;
  assumptions: string[];
  limitations: string[];
  references: ExperimentReference[];
  links: ExperimentLinks;
  params: ExperimentParamSchema[];
  prediction: PredictionPrompt;
  maxEvents: number;
  defaultConfig: Record<string, string | number | boolean>;
  defaultSeed: number;
  /** Returns validation issues for a candidate config */
  validate: (config: Record<string, string | number | boolean>) => ValidationIssue[];
  /** Pure deterministic simulator: same version + config + seed => identical output */
  run: (config: Record<string, string | number | boolean>, seed: number) => ExperimentRunResult;
}

export interface LabWorkspacePrefs {
  experimentId: ExperimentId;
  configByExperiment: Record<string, Record<string, string | number | boolean>>;
  seedByExperiment: Record<string, number>;
  stepByExperiment: Record<string, number>;
  playbackSpeed: number;
  railOpen: boolean;
  paramsOpen: boolean;
}
