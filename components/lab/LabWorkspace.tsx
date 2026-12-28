'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  FlaskConical,
  GitCompare,
  Layers,
  Network,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { TechCatalog } from '@/lib/graph';
import {
  DEFAULT_LAB_PREFS,
  EXPERIMENTS,
  buildLabShareUrl,
  compareRuns,
  exportRunAsCsv,
  exportRunAsJson,
  getExperimentById,
  isValidExperimentId,
  loadLabPrefs,
  loadSavedRuns,
  parseImportedConfigJson,
  parseLabShareParams,
  persistSavedRuns,
  sanitizeReturnPath,
  saveLabPrefs,
  type CacheSummary,
  type DbIndexSummary,
  type ExperimentCategory,
  type ExperimentDefinition,
  type ExperimentId,
  type ExperimentRunResult,
  type LabWorkspacePrefs,
  type NetworkLatencySummary,
  type SavedLabRun,
  type SchedulingSummary,
} from '@/lib/lab';
import type { MemoryBlock } from '@/lib/lab/experiments/memory-allocation';
import { MoiraiMark } from '../brand/MoiraiMark';
import { CpuCacheStage } from './CpuCacheStage';
import { CpuSchedulingStage } from './CpuSchedulingStage';
import { DbIndexingStage } from './DbIndexingStage';
import { DistributedFailuresStage } from './DistributedFailuresStage';
import { MemoryAllocationStage } from './MemoryAllocationStage';
import { NetworkLatencyStage } from './NetworkLatencyStage';

interface LabWorkspaceProps {
  catalog: TechCatalog;
}

type DockTab = 'timeline' | 'comparison' | 'log';

const CATEGORIES: Array<'All' | ExperimentCategory> = [
  'All',
  'Hardware & Memory',
  'Operating Systems',
  'Networking',
  'Databases',
  'Distributed Systems',
];

function configsEqual(
  def: ExperimentDefinition,
  a: Record<string, string | number | boolean>,
  b: Record<string, string | number | boolean>,
): boolean {
  for (const p of def.params) {
    if (String(a[p.key] ?? '') !== String(b[p.key] ?? '')) return false;
  }
  return true;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function LabWorkspace({ catalog }: LabWorkspaceProps) {
  const searchParams = useSearchParams();
  const nodeLabelMap = useMemo(
    () => new Map(catalog.nodes.map((n) => [n.id, n.name])),
    [catalog.nodes],
  );

  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<LabWorkspacePrefs>(DEFAULT_LAB_PREFS);
  const [returnTo, setReturnTo] = useState<string>('/');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const [experimentId, setExperimentId] = useState<ExperimentId>('cpu-cache');
  const [draftConfig, setDraftConfig] = useState<Record<string, string | number | boolean>>(
    () => ({ ...EXPERIMENTS[0].defaultConfig }),
  );
  const [draftSeed, setDraftSeed] = useState<number>(EXPERIMENTS[0].defaultSeed);

  const [runResult, setRunResult] = useState<ExperimentRunResult | null>(null);
  const [baselineByExp, setBaselineByExp] = useState<Partial<Record<ExperimentId, ExperimentRunResult>>>({});
  const [savedRuns, setSavedRuns] = useState<SavedLabRun[]>([]);

  const [activeStep, setActiveStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const [railOpen, setRailOpen] = useState(true);
  const [paramsOpen, setParamsOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('timeline');

  const [expSearch, setExpSearch] = useState('');
  const [expCategory, setExpCategory] = useState<'All' | ExperimentCategory>('All');
  const [selectedPrediction, setSelectedPrediction] = useState<string | null>(null);
  const [predictionRevealed, setPredictionRevealed] = useState(false);

  const [notice, setNotice] = useState<{ kind: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [saveName, setSaveName] = useState('');
  const [logFilter, setLogFilter] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDef = useMemo(
    () => getExperimentById(experimentId) ?? EXPERIMENTS[0],
    [experimentId],
  );

  // Track reduced motion preference cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    queueMicrotask(update);
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Hydrate saved preferences, saved runs, and safe URL overrides
  useEffect(() => {
    let cancelled = false;
    const loadedPrefs = loadLabPrefs();
    const loadedRuns = loadSavedRuns();
    const url = parseLabShareParams(searchParams);

    const targetId: ExperimentId =
      url.expId && isValidExperimentId(url.expId)
        ? url.expId
        : isValidExperimentId(loadedPrefs.experimentId)
          ? loadedPrefs.experimentId
          : 'cpu-cache';

    const def = getExperimentById(targetId) ?? EXPERIMENTS[0];
    const savedCfg = loadedPrefs.configByExperiment[targetId];
    const initialCfg: Record<string, string | number | boolean> = {
      ...def.defaultConfig,
      ...(savedCfg && typeof savedCfg === 'object' ? savedCfg : {}),
      ...(url.config ?? {}),
    };
    const initialSeed =
      url.seed ??
      (typeof loadedPrefs.seedByExperiment[targetId] === 'number'
        ? loadedPrefs.seedByExperiment[targetId]
        : def.defaultSeed);

    const validIssues = def.validate(initialCfg);
    const safeCfg = validIssues.length === 0 ? initialCfg : { ...def.defaultConfig };
    const computed = def.run(safeCfg, initialSeed);
    const initialStep = Math.min(
      Math.max(0, url.step ?? loadedPrefs.stepByExperiment[targetId] ?? 0),
      Math.max(0, computed.events.length - 1),
    );

    queueMicrotask(() => {
      if (cancelled) return;
      setPrefs(loadedPrefs);
      setSavedRuns(loadedRuns);
      setExperimentId(targetId);
      setDraftConfig(safeCfg);
      setDraftSeed(initialSeed);
      setRunResult(computed);
      setBaselineByExp({ [targetId]: computed });
      setActiveStep(initialStep);
      setPlaybackSpeed(loadedPrefs.playbackSpeed || 1);
      setRailOpen(typeof window !== 'undefined' && window.innerWidth < 1024 ? false : loadedPrefs.railOpen);
      setParamsOpen(typeof window !== 'undefined' && window.innerWidth < 1280 ? false : loadedPrefs.paramsOpen);
      if (url.returnTo) {
        setReturnTo(sanitizeReturnPath(url.returnTo, '/'));
      }
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Persist workspace prefs on changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    const nextPrefs: LabWorkspacePrefs = {
      experimentId,
      configByExperiment: {
        ...prefs.configByExperiment,
        [experimentId]: draftConfig,
      },
      seedByExperiment: {
        ...prefs.seedByExperiment,
        [experimentId]: draftSeed,
      },
      stepByExperiment: {
        ...prefs.stepByExperiment,
        [experimentId]: activeStep,
      },
      playbackSpeed,
      railOpen,
      paramsOpen,
    };
    saveLabPrefs(nextPrefs);
    // Keep only primitive/stable values in deps; avoid feedback loop with setPrefs
  }, [hydrated, experimentId, draftConfig, draftSeed, activeStep, playbackSpeed, railOpen, paramsOpen, prefs.configByExperiment, prefs.seedByExperiment, prefs.stepByExperiment]);

  // Auto-advance playback timer
  const eventCount = runResult?.events.length ?? 0;
  useEffect(() => {
    if (!isPlaying || eventCount <= 1) return;
    const intervalMs = Math.max(180, Math.round(900 / playbackSpeed));
    const timer = window.setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= eventCount - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, eventCount, playbackSpeed]);

  const validationIssues = useMemo(
    () => activeDef.validate(draftConfig),
    [activeDef, draftConfig],
  );

  const isStale = useMemo(() => {
    if (!runResult || runResult.experimentId !== activeDef.id) return false;
    return (
      draftSeed !== runResult.seed || !configsEqual(activeDef, draftConfig, runResult.config)
    );
  }, [activeDef, draftConfig, draftSeed, runResult]);

  const baselineRun = baselineByExp[activeDef.id] ?? null;

  const comparison = useMemo(() => {
    if (!baselineRun || !runResult || runResult.experimentId !== activeDef.id) return null;
    return compareRuns(activeDef, baselineRun, runResult);
  }, [activeDef, baselineRun, runResult]);

  const activeEvent = runResult?.events[activeStep] ?? null;

  const predictionOutcome = useMemo(() => {
    if (!predictionRevealed || !runResult || runResult.experimentId !== activeDef.id) return null;
    return activeDef.prediction.evaluate(baselineRun, runResult);
  }, [predictionRevealed, activeDef, baselineRun, runResult]);

  const filteredExperiments = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return EXPERIMENTS.filter((exp) => {
      if (expCategory !== 'All' && exp.category !== expCategory) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.summary.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.code.toLowerCase().includes(q)
      );
    });
  }, [expSearch, expCategory]);

  const experimentSavedRuns = useMemo(
    () => savedRuns.filter((r) => r.experimentId === activeDef.id),
    [savedRuns, activeDef.id],
  );

  const filteredEvents = useMemo(() => {
    const list = runResult?.events ?? [];
    const q = logFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.kind.toLowerCase().includes(q),
    );
  }, [runResult, logFilter]);

  const groupedParams = useMemo(() => {
    const groups = new Map<string, ExperimentDefinition['params']>();
    for (const p of activeDef.params) {
      const g = p.group ?? 'Parameters';
      const arr = groups.get(g) ?? [];
      arr.push(p);
      groups.set(g, arr);
    }
    return Array.from(groups.entries());
  }, [activeDef]);

  const switchExperiment = useCallback(
    (nextId: ExperimentId) => {
      const def = getExperimentById(nextId);
      if (!def) return;
      setIsPlaying(false);
      setNotice(null);
      setSelectedPrediction(null);
      setPredictionRevealed(false);
      setLogFilter('');

      const savedCfg = prefs.configByExperiment[nextId];
      const nextCfg = {
        ...def.defaultConfig,
        ...(savedCfg && typeof savedCfg === 'object' ? savedCfg : {}),
      };
      const nextSeed = prefs.seedByExperiment[nextId] ?? def.defaultSeed;
      const valid = def.validate(nextCfg).length === 0 ? nextCfg : { ...def.defaultConfig };
      const nextRun = def.run(valid, nextSeed);

      setExperimentId(nextId);
      setDraftConfig(valid);
      setDraftSeed(nextSeed);
      setRunResult(nextRun);
      setActiveStep(0);
      setBaselineByExp((prev) => ({
        ...prev,
        [nextId]: prev[nextId] ?? nextRun,
      }));
    },
    [prefs.configByExperiment, prefs.seedByExperiment],
  );

  const handleRun = useCallback(() => {
    const issues = activeDef.validate(draftConfig);
    if (issues.length > 0) {
      setNotice({
        kind: 'error',
        text: `Fix ${issues.length} validation issue(s) before running.`,
      });
      return;
    }
    setIsPlaying(false);
    const nextRun = activeDef.run(draftConfig, draftSeed);
    setRunResult(nextRun);
    setActiveStep(0);
    setBaselineByExp((prev) => ({
      ...prev,
      [activeDef.id]: prev[activeDef.id] ?? nextRun,
    }));
    if (selectedPrediction) {
      setPredictionRevealed(true);
    }
    setNotice({
      kind: 'info',
      text: `Ran ${activeDef.code} (${nextRun.eventCount} event${nextRun.eventCount === 1 ? '' : 's'}).`,
    });
  }, [activeDef, draftConfig, draftSeed, selectedPrediction]);

  const handlePinBaseline = useCallback(() => {
    if (!runResult) return;
    setBaselineByExp((prev) => ({ ...prev, [activeDef.id]: runResult }));
    setNotice({
      kind: 'info',
      text: 'Pinned current run as baseline for comparison.',
    });
  }, [activeDef.id, runResult]);

  const handleCloneBaselineToDraft = useCallback(() => {
    if (!baselineRun) return;
    setDraftConfig({ ...baselineRun.config });
    setDraftSeed(baselineRun.seed);
    setIsPlaying(false);
    setNotice({
      kind: 'info',
      text: 'Copied baseline config into draft. Adjust one variable and click Run.',
    });
  }, [baselineRun]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    const defCfg = { ...activeDef.defaultConfig };
    setDraftConfig(defCfg);
    setDraftSeed(activeDef.defaultSeed);
    const fresh = activeDef.run(defCfg, activeDef.defaultSeed);
    setRunResult(fresh);
    setBaselineByExp((prev) => ({ ...prev, [activeDef.id]: fresh }));
    setActiveStep(0);
    setSelectedPrediction(null);
    setPredictionRevealed(false);
    setNotice({ kind: 'info', text: `Reset ${activeDef.code} to default parameters.` });
  }, [activeDef]);

  const handleSaveRun = useCallback(() => {
    if (!runResult) return;
    const label = saveName.trim() || `${activeDef.shortTitle} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const entry: SavedLabRun = {
      id: `${activeDef.id}-${Date.now()}`,
      name: label,
      experimentId: activeDef.id,
      modelVersion: runResult.modelVersion,
      config: { ...runResult.config },
      seed: runResult.seed,
      savedAtIso: new Date().toISOString(),
      metricsSnapshot: runResult.metrics,
    };
    const next = [entry, ...savedRuns].slice(0, 40);
    setSavedRuns(next);
    persistSavedRuns(next);
    setSaveName('');
    setNotice({ kind: 'info', text: `Saved run "${label}" locally.` });
  }, [activeDef, runResult, saveName, savedRuns]);

  const handleRestoreRun = useCallback(
    (saved: SavedLabRun, pinAsBaseline = false) => {
      const def = getExperimentById(saved.experimentId);
      if (!def) return;
      const validCfg =
        def.validate(saved.config).length === 0 ? saved.config : { ...def.defaultConfig };
      const recomputed = def.run(validCfg, saved.seed);
      setIsPlaying(false);
      if (pinAsBaseline) {
        setBaselineByExp((prev) => ({ ...prev, [def.id]: recomputed }));
        setNotice({
          kind: saved.modelVersion !== def.modelVersion ? 'warning' : 'info',
          text:
            saved.modelVersion !== def.modelVersion
              ? `Pinned "${saved.name}" as baseline (recomputed from v${saved.modelVersion} → v${def.modelVersion}).`
              : `Pinned "${saved.name}" as baseline.`,
        });
      } else {
        setExperimentId(def.id);
        setDraftConfig({ ...validCfg });
        setDraftSeed(saved.seed);
        setRunResult(recomputed);
        setActiveStep(0);
        setNotice({
          kind: saved.modelVersion !== def.modelVersion ? 'warning' : 'info',
          text:
            saved.modelVersion !== def.modelVersion
              ? `Loaded "${saved.name}" and recomputed under model v${def.modelVersion}.`
              : `Restored "${saved.name}".`,
        });
      }
    },
    [],
  );

  const handleDeleteSavedRun = useCallback(
    (id: string) => {
      const next = savedRuns.filter((r) => r.id !== id);
      setSavedRuns(next);
      persistSavedRuns(next);
    },
    [savedRuns],
  );

  const handleShareUrl = useCallback(async () => {
    if (!runResult) return;
    const relUrl = buildLabShareUrl(activeDef.id, runResult.config, runResult.seed, activeStep);
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${relUrl}` : relUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setNotice({ kind: 'info', text: 'Copied shareable lab URL to clipboard.' });
    } catch {
      setNotice({ kind: 'warning', text: `Share URL: ${relUrl}` });
    }
  }, [activeDef.id, activeStep, runResult]);

  const handleExportJson = useCallback(() => {
    if (!runResult) return;
    triggerDownload(
      `moirai-${activeDef.id}-run.json`,
      exportRunAsJson(runResult, activeDef.title),
      'application/json',
    );
  }, [activeDef.id, activeDef.title, runResult]);

  const handleExportCsv = useCallback(() => {
    if (!runResult) return;
    triggerDownload(
      `moirai-${activeDef.id}-events.csv`,
      exportRunAsCsv(runResult),
      'text/csv;charset=utf-8',
    );
  }, [activeDef.id, runResult]);

  const handleImportSubmit = useCallback(
    (raw: string) => {
      const res = parseImportedConfigJson(raw, getExperimentById);
      if (!res.ok) {
        setNotice({ kind: 'error', text: res.error });
        return;
      }
      const def = getExperimentById(res.data.experimentId);
      if (!def) return;
      const computed = def.run(res.data.config, res.data.seed);
      setIsPlaying(false);
      setExperimentId(def.id);
      setDraftConfig({ ...res.data.config });
      setDraftSeed(res.data.seed);
      setRunResult(computed);
      setBaselineByExp((prev) => ({ ...prev, [def.id]: prev[def.id] ?? computed }));
      setActiveStep(0);
      setImportOpen(false);
      setImportText('');
      setNotice({
        kind: res.versionWarning ? 'warning' : 'info',
        text: res.versionWarning ?? `Imported configuration for ${def.shortTitle} and recomputed fresh.`,
      });
    },
    [],
  );

  const currentLabReturnUrl = useMemo(() => {
    if (!runResult) return `/lab?exp=${activeDef.id}`;
    return buildLabShareUrl(activeDef.id, runResult.config, runResult.seed, activeStep);
  }, [activeDef.id, activeStep, runResult]);

  const handleParamChange = useCallback(
    (key: string, value: string | number | boolean) => {
      setDraftConfig((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col bg-[#07090D] text-slate-100">
        {/* Top Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B0E14] px-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href={returnTo}
              className="flex shrink-0 items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-white/20 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5">
              <MoiraiMark size={16} />
              <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-slate-200">
                LAB
              </span>
            </div>
            <span className="text-slate-600">/</span>
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-[10px] text-cyan-300">{activeDef.code}</span>
              <h1 className="truncate text-xs font-medium text-slate-100 sm:text-sm">
                {activeDef.title}
              </h1>
              <span className="hidden shrink-0 font-mono text-[10px] text-slate-500 md:inline">
                v{activeDef.modelVersion}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setRailOpen((v) => !v)}
              title="Toggle experiments rail"
              className="rounded border border-white/[0.08] bg-white/[0.03] p-1.5 text-slate-300 hover:border-white/20 hover:text-white"
            >
              <PanelLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleShareUrl}
              title="Copy shareable URL"
              className="hidden items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 hover:border-white/20 hover:text-white sm:flex"
            >
              <Share2 className="h-3 w-3" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              title="Export run as JSON"
              className="hidden items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 hover:border-white/20 hover:text-white md:flex"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              title="Export event log as CSV"
              className="hidden items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 hover:border-white/20 hover:text-white md:flex"
            >
              <Download className="h-3 w-3" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="Reset parameters to defaults"
              className="flex items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 hover:border-white/20 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setParamsOpen((v) => !v)}
              title="Toggle parameters panel"
              className="rounded border border-white/[0.08] bg-white/[0.03] p-1.5 text-slate-300 hover:border-white/20 hover:text-white"
            >
              <PanelRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Inline non-blocking notification */}
        {notice && (
          <div
            role="status"
            className={`flex items-center justify-between gap-2 border-b px-3 py-1.5 text-xs ${
              notice.kind === 'error'
                ? 'border-rose-400/30 bg-rose-500/15 text-rose-100'
                : notice.kind === 'warning'
                  ? 'border-amber-400/30 bg-amber-500/15 text-amber-100'
                  : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-100'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="font-mono text-[10px] uppercase tracking-wider opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 3-Column Body */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left Experiment Rail */}
          {railOpen && (
            <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#0B0E14] lg:w-64 lg:border-r lg:border-b-0">
              <div className="border-b border-white/[0.08] p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={expSearch}
                    onChange={(e) => setExpSearch(e.target.value)}
                    placeholder="Filter experiments…"
                    aria-label="Filter experiments"
                    className="w-full rounded border border-white/[0.08] bg-[#11161F] py-1.5 pr-2 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setExpCategory(cat)}
                      className={`rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                        expCategory === cat
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat === 'Hardware & Memory'
                        ? 'Hardware'
                        : cat === 'Operating Systems'
                          ? 'OS'
                          : cat === 'Distributed Systems'
                            ? 'Distributed'
                            : cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Experiment list */}
              <div className="flex-1 overflow-y-auto p-2">
                <div className="px-1.5 pb-1 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  Experiments ({filteredExperiments.length})
                </div>
                <div className="space-y-1">
                  {filteredExperiments.map((exp) => {
                    const active = exp.id === activeDef.id;
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => switchExperiment(exp.id)}
                        className={`w-full rounded border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-cyan-400/50 bg-cyan-500/12 text-slate-50'
                            : 'border-transparent bg-transparent text-slate-300 hover:border-white/[0.08] hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-cyan-300">{exp.code}</span>
                          <span className="text-[10px] text-slate-500">{exp.category}</span>
                        </div>
                        <div className="mt-0.5 text-xs font-medium">{exp.shortTitle}</div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-400">
                          {exp.summary}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Saved runs */}
                <div className="mt-4 border-t border-white/[0.08] pt-3">
                  <div className="mb-2 flex items-center justify-between px-1.5">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                      Saved Runs ({experimentSavedRuns.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setImportOpen((v) => !v)}
                      className="flex items-center gap-1 rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-white/20"
                    >
                      <Upload className="h-2.5 w-2.5" />
                      Import
                    </button>
                  </div>

                  {importOpen && (
                    <div className="mb-2 rounded border border-white/[0.12] bg-[#10151D] p-2">
                      <textarea
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                        rows={4}
                        placeholder='Paste exported JSON run here…'
                        className="w-full rounded border border-white/[0.08] bg-[#0B0F14] p-1.5 font-mono text-[10px] text-slate-200 focus:border-cyan-400/50 focus:outline-none"
                      />
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="application/json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              handleImportSubmit(String(reader.result ?? ''));
                            };
                            reader.readAsText(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded border border-white/[0.08] px-2 py-1 text-[10px] text-slate-300 hover:bg-white/[0.05]"
                        >
                          File…
                        </button>
                        <button
                          type="button"
                          onClick={() => handleImportSubmit(importText)}
                          className="rounded border border-cyan-400/40 bg-cyan-500/20 px-2 py-1 text-[10px] text-cyan-100 hover:bg-cyan-500/30"
                        >
                          Load JSON
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mb-2 flex gap-1 px-1">
                    <input
                      type="text"
                      value={saveName}
                      onChange={(e) => setSaveName(e.target.value)}
                      placeholder="Label current run…"
                      aria-label="Save run label"
                      className="min-w-0 flex-1 rounded border border-white/[0.08] bg-[#11161F] px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRun}
                      title="Save current run locally"
                      className="shrink-0 rounded border border-white/[0.1] bg-white/[0.05] px-2 py-1 text-[11px] text-slate-200 hover:border-cyan-400/40 hover:text-cyan-100"
                    >
                      <Bookmark className="h-3 w-3" />
                    </button>
                  </div>

                  {experimentSavedRuns.length === 0 ? (
                    <p className="px-1.5 text-[11px] text-slate-500">
                      No saved runs for this experiment yet.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {experimentSavedRuns.map((sr) => (
                        <div
                          key={sr.id}
                          className="rounded border border-white/[0.07] bg-[#10151D] p-2 text-[11px]"
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="truncate font-medium text-slate-200">{sr.name}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedRun(sr.id)}
                              title="Delete saved run"
                              className="text-slate-500 hover:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          {sr.modelVersion !== activeDef.modelVersion && (
                            <div className="mt-0.5 font-mono text-[10px] text-amber-300">
                              Model v{sr.modelVersion} → recomputes on load
                            </div>
                          )}
                          <div className="mt-1.5 flex gap-1">
                            <button
                              type="button"
                              onClick={() => handleRestoreRun(sr, false)}
                              className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-cyan-400/40"
                            >
                              Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRestoreRun(sr, true)}
                              className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-amber-400/40"
                            >
                              Pin baseline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </aside>
          )}

          {/* Central Main Stage + Bottom Dock */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {/* Research Question & Quick Metric Strip */}
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-cyan-300">
                    <FlaskConical className="h-3 w-3" />
                    <span>{activeDef.category}</span>
                    {runResult && (
                      <span className="font-mono text-slate-500">
                        · seed {runResult.seed} · {runResult.workloadLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-200">{activeDef.question}</p>
                </div>

                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={validationIssues.length > 0}
                    className="flex items-center gap-1.5 rounded border border-cyan-400/60 bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-50 transition-colors hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-3 w-3" />
                    Run experiment
                  </button>
                  <button
                    type="button"
                    onClick={handlePinBaseline}
                    disabled={!runResult}
                    className="rounded border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-200 hover:border-amber-400/40 hover:text-amber-100 disabled:opacity-45"
                  >
                    Pin baseline
                  </button>
                </div>
              </div>

              {/* Stale Result Notice */}
              {isStale && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400/40 bg-amber-500/12 px-3 py-2 text-xs text-amber-100">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>
                      Parameters changed — showing previous run output until you re-run.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRun}
                    disabled={validationIssues.length > 0}
                    className="rounded border border-amber-400/60 bg-amber-500/25 px-2.5 py-1 font-mono text-[11px] text-amber-50 hover:bg-amber-500/35 disabled:opacity-40"
                  >
                    Re-run now
                  </button>
                </div>
              )}

              {/* Validation Error Notice */}
              {validationIssues.length > 0 && (
                <div className="mb-3 rounded border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-xs text-rose-100">
                  <div className="font-medium text-rose-200">Configuration needs adjustment:</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                    {validationIssues.map((iss, i) => (
                      <li key={`${iss.field}-${i}`}>
                        <span className="font-mono text-rose-200">{iss.field}:</span> {iss.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Summary Metric Cards */}
              {runResult && runResult.experimentId === activeDef.id && (
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {runResult.metrics.map((m) => (
                    <div
                      key={m.key}
                      className="rounded border border-white/[0.08] bg-[#0D1117] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                          {m.label}
                        </span>
                        {m.estimated && (
                          <span className="font-mono text-[9px] uppercase text-amber-300/80">
                            est.
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-base tabular-nums text-slate-100">
                        {m.formatted}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Active Stage Component */}
              {runResult && runResult.experimentId === activeDef.id ? (
                <div className="rounded border border-white/[0.08] bg-[#0A0E14] p-3 sm:p-4">
                  {activeDef.id === 'cpu-cache' && (
                    <CpuCacheStage
                      summary={runResult.summary as CacheSummary}
                      activeEvent={activeEvent}
                      activeStepIndex={activeStep}
                      isPlaying={isPlaying}
                      reducedMotion={prefersReducedMotion}
                      onSelectStep={(idx) => {
                        setIsPlaying(false);
                        setActiveStep(idx);
                      }}
                    />
                  )}
                  {activeDef.id === 'cpu-scheduling' && (
                    <CpuSchedulingStage
                      summary={runResult.summary as SchedulingSummary}
                      activeEvent={activeEvent}
                    />
                  )}
                  {activeDef.id === 'network-latency' && (
                    <NetworkLatencyStage
                      summary={runResult.summary as NetworkLatencySummary}
                      activeEvent={activeEvent}
                    />
                  )}
                  {activeDef.id === 'db-indexing' && (
                    <DbIndexingStage
                      summary={runResult.summary as DbIndexSummary}
                      activeEvent={activeEvent}
                    />
                  )}
                  {activeDef.id === 'memory-allocation' && (
                    <MemoryAllocationStage
                      summary={
                        runResult.summary as {
                          totalSize: number;
                          policy: string;
                          blocks: MemoryBlock[];
                        }
                      }
                      activeEvent={activeEvent}
                    />
                  )}
                  {activeDef.id === 'distributed-failures' && (
                    <DistributedFailuresStage activeEvent={activeEvent} />
                  )}
                </div>
              ) : (
                <div className="rounded border border-white/[0.08] bg-[#0D1117] p-8 text-center font-mono text-xs text-slate-500">
                  Initializing simulation…
                </div>
              )}

              {/* Active Event Detail Callout */}
              {activeEvent && (
                <div className="mt-3 rounded border border-white/[0.08] bg-[#0D1117] p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-cyan-300">
                        STEP {activeEvent.index + 1}/{runResult?.events.length ?? 0}
                      </span>
                      <span className="text-xs font-medium text-slate-100">{activeEvent.title}</span>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-slate-500">
                      t = {activeEvent.time} {activeEvent.timeUnit ?? ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{activeEvent.summary}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(activeEvent.detail).map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px]"
                      >
                        <span className="text-slate-400">{k}: </span>
                        <span className="text-slate-100">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings from engine */}
              {runResult?.warnings && runResult.warnings.length > 0 && (
                <div className="mt-3 rounded border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                  {runResult.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Timeline / Comparison / Event Log Dock */}
            <section className="shrink-0 border-t border-white/[0.08] bg-[#0B0E14]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5">
                <div className="flex items-center gap-1">
                  {(['timeline', 'comparison', 'log'] as DockTab[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDockTab(tab)}
                      className={`rounded px-2.5 py-1 text-[11px] capitalize transition-colors ${
                        dockTab === tab
                          ? 'bg-cyan-500/20 font-medium text-cyan-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab === 'log' ? `Event log (${eventCount})` : tab}
                    </button>
                  ))}
                </div>

                {/* Transport controls always reachable */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous step"
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveStep((s) => Math.max(0, s - 1));
                    }}
                    disabled={activeStep <= 0}
                    className="rounded border border-white/[0.08] bg-white/[0.03] p-1 text-slate-300 hover:border-white/20 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                    onClick={() => {
                      if (activeStep >= eventCount - 1) setActiveStep(0);
                      setIsPlaying((p) => !p);
                    }}
                    disabled={eventCount <= 1}
                    className="flex items-center gap-1 rounded border border-cyan-400/50 bg-cyan-500/20 px-2.5 py-1 text-[11px] text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40"
                  >
                    {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next step"
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveStep((s) => Math.min(Math.max(0, eventCount - 1), s + 1));
                    }}
                    disabled={activeStep >= eventCount - 1}
                    className="rounded border border-white/[0.08] bg-white/[0.03] p-1 text-slate-300 hover:border-white/20 disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <select
                    aria-label="Playback speed"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="rounded border border-white/[0.08] bg-[#11161F] px-1.5 py-1 font-mono text-[10px] text-slate-200 focus:outline-none"
                  >
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1×</option>
                    <option value={2}>2×</option>
                    <option value={4}>4×</option>
                  </select>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto px-3 py-2.5">
                {dockTab === 'timeline' && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="w-16 shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                        {eventCount > 0 ? `${activeStep + 1} / ${eventCount}` : '0 / 0'}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, eventCount - 1)}
                        value={Math.min(activeStep, Math.max(0, eventCount - 1))}
                        onChange={(e) => {
                          setIsPlaying(false);
                          setActiveStep(Number(e.target.value));
                        }}
                        aria-label="Scrub simulation step"
                        className="h-1.5 flex-1 cursor-pointer accent-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setActiveStep(0);
                        }}
                        className="rounded border border-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-slate-400 hover:text-slate-100"
                      >
                        Start
                      </button>
                    </div>

                    {comparison && comparison.changedParams.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>vs. baseline:</span>
                        {comparison.metrics.map((m) => (
                          <span
                            key={m.key}
                            className="rounded border border-white/[0.07] bg-[#10151D] px-2 py-0.5 font-mono text-[10px] tabular-nums"
                          >
                            {m.label}: <span className="text-slate-100">{m.deltaFormatted}</span>
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => setDockTab('comparison')}
                          className="text-[11px] text-cyan-300 hover:underline"
                        >
                          Inspect diff
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {dockTab === 'comparison' && (
                  <div className="space-y-3 text-xs">
                    {!comparison ? (
                      <p className="text-slate-400">Pin a baseline run to compare results.</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                comparison.comparable
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {comparison.comparable ? 'Comparable' : 'Caution'}
                            </span>
                            <span className="text-slate-300">{comparison.reason}</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-500">
                            {comparison.alignmentLabel}
                          </span>
                        </div>

                        {comparison.changedParams.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {comparison.changedParams.map((cp) => (
                              <span
                                key={cp.key}
                                className="rounded border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-100"
                              >
                                {cp.label}: {String(cp.baselineValue)} → {String(cp.currentValue)}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {comparison.metrics.map((m) => {
                            const improved =
                              m.delta !== 0 &&
                              ((m.polarity === 'higher_better' && m.delta > 0) ||
                                (m.polarity === 'lower_better' && m.delta < 0));
                            const worsened =
                              m.delta !== 0 &&
                              ((m.polarity === 'higher_better' && m.delta < 0) ||
                                (m.polarity === 'lower_better' && m.delta > 0));
                            const deltaCls = improved
                              ? 'text-emerald-300'
                              : worsened
                                ? 'text-rose-300'
                                : 'text-slate-300';
                            return (
                              <div
                                key={m.key}
                                className="rounded border border-white/[0.08] bg-[#10151D] px-2.5 py-1.5 font-mono"
                              >
                                <div className="text-[10px] text-slate-400">{m.label}</div>
                                <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
                                  <span className="text-slate-400">{m.baselineFormatted}</span>
                                  <span className="text-slate-100">→ {m.currentFormatted}</span>
                                </div>
                                <div className={`text-[10px] tabular-nums ${deltaCls}`}>
                                  Δ {m.deltaFormatted}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {comparison.topDifferences.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                              First differing events
                            </div>
                            {comparison.topDifferences.map((d) => (
                              <button
                                key={d.eventIndex}
                                type="button"
                                onClick={() => {
                                  setIsPlaying(false);
                                  setActiveStep(d.eventIndex);
                                  setDockTab('timeline');
                                }}
                                className="flex w-full items-start justify-between gap-2 rounded border border-white/[0.06] bg-[#10151D] px-2.5 py-1.5 text-left hover:border-cyan-400/40"
                              >
                                <div className="min-w-0">
                                  <div className="font-mono text-[10px] text-cyan-300">
                                    Step {d.eventIndex + 1} · {d.title}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-400">
                                    Base: {d.baselineSummary}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-200">
                                    Curr: {d.currentSummary}
                                  </div>
                                </div>
                                <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                                  Jump →
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {dockTab === 'log' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={logFilter}
                      onChange={(e) => setLogFilter(e.target.value)}
                      placeholder="Filter event log…"
                      aria-label="Filter event log"
                      className="w-full rounded border border-white/[0.08] bg-[#11161F] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none sm:w-64"
                    />
                    <div className="space-y-1">
                      {filteredEvents.map((e) => {
                        const active = e.index === activeStep;
                        return (
                          <button
                            key={e.index}
                            type="button"
                            onClick={() => {
                              setIsPlaying(false);
                              setActiveStep(e.index);
                            }}
                            className={`flex w-full items-start justify-between gap-2 rounded border px-2.5 py-1 text-left font-mono text-[11px] ${
                              active
                                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                                : 'border-white/[0.05] bg-[#10151D] text-slate-300 hover:border-white/20'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="mr-2 text-slate-500">#{e.index + 1}</span>
                              <span className="font-medium">{e.title}</span>
                              <span className="ml-2 text-[10px] text-slate-400">{e.summary}</span>
                            </span>
                            <span className="shrink-0 text-[10px] uppercase text-slate-500">
                              {e.kind}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </main>

          {/* Right Parameter, Prediction & Assumptions Panel */}
          {paramsOpen && (
            <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-t border-white/[0.08] bg-[#0B0E14] p-3 lg:w-80 lg:border-t-0 lg:border-l">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">
                  Parameters
                </span>
                <button
                  type="button"
                  onClick={handleCloneBaselineToDraft}
                  disabled={!baselineRun}
                  className="rounded border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] text-cyan-200 hover:border-cyan-400/40 disabled:opacity-40"
                >
                  Change one variable
                </button>
              </div>

              <div className="space-y-4">
                {groupedParams.map(([groupName, params]) => (
                  <div key={groupName} className="space-y-2.5">
                    <div className="border-b border-white/[0.06] pb-1 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                      {groupName}
                    </div>
                    {params.map((p) => {
                      const val = draftConfig[p.key] ?? p.defaultValue;
                      return (
                        <div key={p.key} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <label
                              htmlFor={`param-${p.key}`}
                              className="text-xs text-slate-200"
                            >
                              {p.label}
                            </label>
                            {p.unit && (
                              <span className="font-mono text-[10px] text-slate-500">{p.unit}</span>
                            )}
                          </div>

                          {p.type === 'select' && (
                            <select
                              id={`param-${p.key}`}
                              value={String(val)}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const isNumDefault = typeof p.defaultValue === 'number';
                                handleParamChange(p.key, isNumDefault ? Number(raw) : raw);
                              }}
                              className="w-full rounded border border-white/[0.1] bg-[#11161F] px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400/50 focus:outline-none"
                            >
                              {p.options?.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {p.type === 'number' && (
                            <input
                              id={`param-${p.key}`}
                              type="number"
                              min={p.min}
                              max={p.max}
                              step={p.step ?? 1}
                              value={String(val)}
                              onChange={(e) => handleParamChange(p.key, Number(e.target.value))}
                              className="w-full rounded border border-white/[0.1] bg-[#11161F] px-2 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-cyan-400/50 focus:outline-none"
                            />
                          )}

                          {p.type === 'boolean' && (
                            <label className="flex cursor-pointer items-center gap-2 rounded border border-white/[0.08] bg-[#11161F] px-2.5 py-1.5 text-xs text-slate-200">
                              <input
                                id={`param-${p.key}`}
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) => handleParamChange(p.key, e.target.checked)}
                                className="accent-cyan-400"
                              />
                              <span>{Boolean(val) ? 'Enabled' : 'Disabled'}</span>
                            </label>
                          )}

                          {p.type === 'text' && (
                            <textarea
                              id={`param-${p.key}`}
                              rows={2}
                              value={String(val)}
                              onChange={(e) => handleParamChange(p.key, e.target.value)}
                              className="w-full rounded border border-white/[0.1] bg-[#11161F] px-2 py-1.5 font-mono text-[11px] text-slate-100 focus:border-cyan-400/50 focus:outline-none"
                            />
                          )}

                          <p className="text-[10px] leading-snug text-slate-500">{p.description}</p>
                        </div>
                      );
                    })}
                  </div>
                ))}

                {/* Deterministic Seed */}
                <div className="space-y-1 border-t border-white/[0.06] pt-3">
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="param-seed" className="text-xs text-slate-200">
                      Random seed
                    </label>
                    <span className="font-mono text-[10px] text-slate-500">deterministic</span>
                  </div>
                  <input
                    id="param-seed"
                    type="number"
                    value={draftSeed}
                    onChange={(e) => setDraftSeed(Number(e.target.value) || 0)}
                    className="w-full rounded border border-white/[0.1] bg-[#11161F] px-2 py-1.5 font-mono text-xs tabular-nums text-slate-100 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>

                {/* Optional Prediction Card */}
                <div className="rounded border border-white/[0.08] bg-[#10151D] p-2.5">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-amber-300">
                    Optional Prediction
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-200">
                    {activeDef.prediction.question}
                  </p>
                  <div className="mt-2 space-y-1">
                    {activeDef.prediction.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedPrediction(opt.id);
                          setPredictionRevealed(true);
                        }}
                        className={`w-full rounded border px-2 py-1 text-left text-[11px] transition-colors ${
                          selectedPrediction === opt.id
                            ? 'border-amber-400/60 bg-amber-500/15 text-amber-100'
                            : 'border-white/[0.08] bg-white/[0.02] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {predictionOutcome && (
                    <div className="mt-2 rounded border border-white/[0.08] bg-[#0B0F14] p-2 text-[11px]">
                      <div className="font-mono text-[10px] text-cyan-300">
                        {predictionOutcome.outcomeLabel}
                      </div>
                      <p className="mt-0.5 text-slate-300">{predictionOutcome.explanation}</p>
                      {predictionOutcome.relatedEventIndices.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {predictionOutcome.relatedEventIndices.slice(0, 4).map((idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setIsPlaying(false);
                                setActiveStep(idx);
                              }}
                              className="rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200"
                            >
                              Step {idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Model Assumptions & Limitations */}
                <div className="space-y-2 border-t border-white/[0.06] pt-3 text-[11px]">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      Model Assumptions
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-400">
                      {activeDef.assumptions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      Limitations
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-500">
                      {activeDef.limitations.map((l, i) => (
                        <li key={i}>{l}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Cross-links into MOIRAI */}
                <div className="space-y-1.5 border-t border-white/[0.06] pt-3">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    Connected in MOIRAI
                  </div>
                  <Link
                    href={`/atlas?node=${encodeURIComponent(activeDef.links.parentAtlasNodeId)}`}
                    className="flex items-center justify-between rounded border border-white/[0.08] bg-[#10151D] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-400/40"
                  >
                    <span className="flex items-center gap-1.5">
                      <Network className="h-3 w-3 text-cyan-300" />
                      Atlas: {nodeLabelMap.get(activeDef.links.parentAtlasNodeId) ?? activeDef.links.parentAtlasNodeId}
                    </span>
                    <ExternalLink className="h-3 w-3 text-slate-500" />
                  </Link>

                  {activeDef.links.architectureNodeId && (
                    <Link
                      href={`/architecture?node=${encodeURIComponent(activeDef.links.architectureNodeId)}&returnTo=${encodeURIComponent(currentLabReturnUrl)}`}
                      className="flex items-center justify-between rounded border border-white/[0.08] bg-[#10151D] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-400/40"
                    >
                      <span className="flex items-center gap-1.5">
                        <Cpu className="h-3 w-3 text-cyan-300" />
                        Architecture dissection
                      </span>
                      <ExternalLink className="h-3 w-3 text-slate-500" />
                    </Link>
                  )}

                  {activeDef.links.relationshipPair && (
                    <Link
                      href={`/explore?a=${encodeURIComponent(activeDef.links.relationshipPair.a)}&b=${encodeURIComponent(activeDef.links.relationshipPair.b)}&returnTo=${encodeURIComponent(currentLabReturnUrl)}`}
                      className="flex items-center justify-between rounded border border-white/[0.08] bg-[#10151D] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-400/40"
                    >
                      <span className="flex items-center gap-1.5">
                        <GitCompare className="h-3 w-3 text-amber-300" />
                        Relationship explorer
                      </span>
                      <ExternalLink className="h-3 w-3 text-slate-500" />
                    </Link>
                  )}

                  {activeDef.links.observatoryScenarioId && (
                    <Link
                      href={`/observatory?scenario=${encodeURIComponent(activeDef.links.observatoryScenarioId)}&returnTo=${encodeURIComponent(currentLabReturnUrl)}`}
                      className="flex items-center justify-between rounded border border-white/[0.08] bg-[#10151D] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-400/40"
                    >
                      <span className="flex items-center gap-1.5">
                        <Activity className="h-3 w-3 text-emerald-300" />
                        Data-flow observatory
                      </span>
                      <ExternalLink className="h-3 w-3 text-slate-500" />
                    </Link>
                  )}
                </div>

                {/* References */}
                {activeDef.references.length > 0 && (
                  <div className="space-y-1 border-t border-white/[0.06] pt-3">
                    <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                      References
                    </div>
                    {activeDef.references.map((ref) => (
                      <a
                        key={ref.url}
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-white/20 hover:text-white"
                      >
                        <span className="truncate">
                          {ref.label} <span className="text-slate-500">({ref.publisher})</span>
                        </span>
                        <Layers className="h-3 w-3 shrink-0 text-slate-500" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
