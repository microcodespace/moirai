import type {
  ExperimentDefinition,
  ExperimentId,
  ExperimentRunResult,
  LabWorkspacePrefs,
  SavedLabRun,
} from './types';

export const LAB_PREFS_KEY = 'moirai.lab.prefs.v1';
export const LAB_SAVED_RUNS_KEY = 'moirai.lab.runs.v1';

export const DEFAULT_LAB_PREFS: LabWorkspacePrefs = {
  experimentId: 'cpu-cache',
  configByExperiment: {},
  seedByExperiment: {},
  stepByExperiment: {},
  playbackSpeed: 1,
  railOpen: true,
  paramsOpen: true,
};

export function sanitizeReturnPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  return trimmed;
}

export function loadLabPrefs(): LabWorkspacePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_LAB_PREFS };
  try {
    const raw = window.localStorage.getItem(LAB_PREFS_KEY);
    if (!raw) return { ...DEFAULT_LAB_PREFS };
    const parsed = JSON.parse(raw) as Partial<LabWorkspacePrefs>;
    return {
      experimentId:
        typeof parsed.experimentId === 'string'
          ? (parsed.experimentId as ExperimentId)
          : 'cpu-cache',
      configByExperiment:
        parsed.configByExperiment && typeof parsed.configByExperiment === 'object'
          ? parsed.configByExperiment
          : {},
      seedByExperiment:
        parsed.seedByExperiment && typeof parsed.seedByExperiment === 'object'
          ? parsed.seedByExperiment
          : {},
      stepByExperiment:
        parsed.stepByExperiment && typeof parsed.stepByExperiment === 'object'
          ? parsed.stepByExperiment
          : {},
      playbackSpeed:
        typeof parsed.playbackSpeed === 'number' && Number.isFinite(parsed.playbackSpeed)
          ? parsed.playbackSpeed
          : 1,
      railOpen: typeof parsed.railOpen === 'boolean' ? parsed.railOpen : true,
      paramsOpen: typeof parsed.paramsOpen === 'boolean' ? parsed.paramsOpen : true,
    };
  } catch {
    return { ...DEFAULT_LAB_PREFS };
  }
}

export function saveLabPrefs(prefs: LabWorkspacePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAB_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Gracefully ignore private-mode or quota errors
  }
}

export function loadSavedRuns(): SavedLabRun[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LAB_SAVED_RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLabRun[]) : [];
  } catch {
    return [];
  }
}

export function persistSavedRuns(runs: SavedLabRun[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAB_SAVED_RUNS_KEY, JSON.stringify(runs.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportRunAsJson(result: ExperimentRunResult, name?: string): string {
  return JSON.stringify(
    {
      schema: 'moirai-lab-run-v1',
      name: name ?? `${result.experimentId} run`,
      experimentId: result.experimentId,
      modelVersion: result.modelVersion,
      seed: result.seed,
      config: result.config,
      workloadLabel: result.workloadLabel,
      metrics: result.metrics,
      eventCount: result.eventCount,
      events: result.events.map((e) => ({
        index: e.index,
        time: e.time,
        kind: e.kind,
        title: e.title,
        summary: e.summary,
        detail: e.detail,
      })),
      runAtIso: result.runAtIso,
    },
    null,
    2,
  );
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function exportRunAsCsv(result: ExperimentRunResult): string {
  const header = ['index', 'time', 'kind', 'title', 'summary'].join(',');
  const rows = result.events.map((e) =>
    [e.index, e.time, e.kind, e.title, e.summary].map(csvEscape).join(','),
  );
  return [header, ...rows].join('\n');
}

export interface ImportedLabConfig {
  experimentId: ExperimentId;
  modelVersion: string;
  config: Record<string, string | number | boolean>;
  seed: number;
  name?: string;
}

export function parseImportedConfigJson(
  raw: string,
  getDef: (id: string) => ExperimentDefinition | null,
): { ok: true; data: ImportedLabConfig; versionWarning?: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Imported JSON must be an object.' };
    }
    const expId = typeof parsed.experimentId === 'string' ? parsed.experimentId : null;
    if (!expId) {
      return { ok: false, error: 'Missing required "experimentId" field.' };
    }
    const def = getDef(expId);
    if (!def) {
      return { ok: false, error: `Unknown experimentId "${expId}".` };
    }
    if (!parsed.config || typeof parsed.config !== 'object') {
      return { ok: false, error: 'Missing required "config" object.' };
    }
    const rawConfig = parsed.config as Record<string, unknown>;
    const normalized: Record<string, string | number | boolean> = { ...def.defaultConfig };
    for (const param of def.params) {
      if (param.key in rawConfig) {
        const val = rawConfig[param.key];
        if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
          normalized[param.key] = val;
        }
      }
    }
    const issues = def.validate(normalized);
    if (issues.length > 0) {
      return {
        ok: false,
        error: `Invalid configuration: ${issues.map((i) => `${i.field}: ${i.message}`).join('; ')}`,
      };
    }
    const seed =
      typeof parsed.seed === 'number' && Number.isFinite(parsed.seed)
        ? Math.floor(parsed.seed)
        : def.defaultSeed;
    const modelVersion =
      typeof parsed.modelVersion === 'string' ? parsed.modelVersion : 'unknown';
    const versionWarning =
      modelVersion !== def.modelVersion
        ? `Imported from model version "${modelVersion}"; current model is "${def.modelVersion}". Result will be recomputed fresh rather than reinterpreting saved metrics.`
        : undefined;

    return {
      ok: true,
      data: {
        experimentId: def.id,
        modelVersion,
        config: normalized,
        seed,
        name: typeof parsed.name === 'string' ? parsed.name : undefined,
      },
      versionWarning,
    };
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }
}

export function buildLabShareUrl(
  experimentId: ExperimentId,
  config: Record<string, string | number | boolean>,
  seed: number,
  stepIndex: number,
): string {
  const params = new URLSearchParams();
  params.set('exp', experimentId);
  params.set('seed', String(Math.floor(seed)));
  params.set('step', String(Math.max(0, Math.floor(stepIndex))));
  try {
    const cfgJson = JSON.stringify(config);
    if (cfgJson.length <= 1200) {
      params.set('cfg', cfgJson);
    }
  } catch {
    // Skip cfg if unserializable
  }
  return `/lab?${params.toString()}`;
}

export function parseLabShareParams(searchParams: { get: (k: string) => string | null }) {
  const exp = searchParams.get('exp');
  const seedRaw = searchParams.get('seed');
  const stepRaw = searchParams.get('step');
  const cfgRaw = searchParams.get('cfg');
  const returnTo = sanitizeReturnPath(searchParams.get('returnTo'), '');

  let config: Record<string, string | number | boolean> | null = null;
  if (cfgRaw && cfgRaw.length <= 1400) {
    try {
      const parsed = JSON.parse(cfgRaw);
      if (parsed && typeof parsed === 'object') {
        config = parsed as Record<string, string | number | boolean>;
      }
    } catch {
      config = null;
    }
  }

  const seed = seedRaw !== null ? Number.parseInt(seedRaw, 10) : NaN;
  const step = stepRaw !== null ? Number.parseInt(stepRaw, 10) : NaN;

  return {
    expId: exp ? exp.trim() : null,
    seed: Number.isFinite(seed) ? seed : null,
    step: Number.isFinite(step) && step >= 0 ? step : null,
    config,
    returnTo: returnTo || null,
  };
}
