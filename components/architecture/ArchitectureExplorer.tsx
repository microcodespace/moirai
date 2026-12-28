'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  FlaskConical,
  Layers,
  PanelLeft,
  PanelRight,
  RotateCcw,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { TechCatalog } from '@/lib/graph';
import {
  ARCHITECTURE_MODEL_SUMMARIES,
  DEFAULT_ARCHITECTURE_PREFS,
  buildBreadcrumbTrail,
  clampWalkthroughStep,
  computeArchitectureLayout,
  hasArchitectureModel,
  loadArchitectureModel,
  loadArchitecturePrefs,
  parseArchitectureParams,
  sanitizeReturnPath,
  saveArchitecturePrefs,
  stepWalkthroughNext,
  stepWalkthroughPrev,
  type ArchitectureModel,
  type ArchitecturePrefs,
  type ArchitectureRendererMode,
  type ArchitectureViewMode,
} from '@/lib/architecture';
import { MoiraiMark } from '../brand/MoiraiMark';
import { ArchitectureDiagram2D } from './ArchitectureDiagram2D';
import { ArchitectureSpatialLoader } from './ArchitectureSpatialLoader';
import { ComponentInspector } from './ComponentInspector';
import { WalkthroughPanel } from './WalkthroughPanel';

interface ArchitectureExplorerProps {
  catalog: TechCatalog;
}

const VIEW_MODES: Array<{ id: ArchitectureViewMode; label: string }> = [
  { id: 'exploded', label: 'Exploded' },
  { id: 'assembled', label: 'Assembled' },
  { id: 'flow', label: 'Flow' },
];

export function ArchitectureExplorer({ catalog }: ArchitectureExplorerProps) {
  const searchParams = useSearchParams();

  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<ArchitecturePrefs>(DEFAULT_ARCHITECTURE_PREFS);
  const [unsupportedNodeId, setUnsupportedNodeId] = useState<string | null>(null);
  const [returnToPath, setReturnToPath] = useState<string>('/');

  const [model, setModel] = useState<ArchitectureModel | null>(null);
  const [loadingModel, setLoadingModel] = useState(true);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [focusRequestNonce, setFocusRequestNonce] = useState(0);
  const [resetCameraNonce, setResetCameraNonce] = useState(0);

  const playTimerRef = useRef<number | null>(null);

  // Hydrate saved preferences overridden by validated URL params
  useEffect(() => {
    let cancelled = false;
    const saved = loadArchitecturePrefs();
    const url = parseArchitectureParams(searchParams);

    const safeReturn = url.returnTo
      ? sanitizeReturnPath(url.returnTo, '/')
      : url.nodeId
        ? `/atlas?node=${encodeURIComponent(url.nodeId)}`
        : '/';

    let targetNodeId = saved.selectedModelNodeId;
    let unsupported: string | null = null;
    if (url.nodeId) {
      if (hasArchitectureModel(url.nodeId)) {
        targetNodeId = url.nodeId;
      } else {
        unsupported = url.nodeId;
      }
    }

    const nextPrefs: ArchitecturePrefs = {
      ...saved,
      selectedModelNodeId: targetNodeId,
      selectedComponentId:
        url.componentId ?? (url.nodeId && url.nodeId !== saved.selectedModelNodeId ? null : saved.selectedComponentId),
      scopeComponentId:
        url.scopeId ?? (url.nodeId && url.nodeId !== saved.selectedModelNodeId ? null : saved.scopeComponentId),
      viewMode: url.viewMode ?? saved.viewMode,
    };

    queueMicrotask(() => {
      if (cancelled) return;
      setPrefs(nextPrefs);
      setUnsupportedNodeId(unsupported);
      setReturnToPath(safeReturn);
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Lazy-load the active architecture model on demand
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingModel(true);
    });

    loadArchitectureModel(prefs.selectedModelNodeId).then((loaded) => {
      if (cancelled) return;
      setModel(loaded);
      setLoadingModel(false);
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, prefs.selectedModelNodeId]);

  // Persist prefs locally
  useEffect(() => {
    if (!hydrated) return;
    saveArchitecturePrefs(prefs);
  }, [hydrated, prefs]);

  // Validate selectedComponentId & scopeComponentId gracefully against active model
  const activeComponent = useMemo(() => {
    if (!model || !prefs.selectedComponentId) return null;
    return model.components.find((c) => c.id === prefs.selectedComponentId) ?? null;
  }, [model, prefs.selectedComponentId]);

  const activeScopeId = useMemo(() => {
    if (!model || !prefs.scopeComponentId) return null;
    const hasKids = model.components.some((c) => c.parentId === prefs.scopeComponentId);
    return hasKids ? prefs.scopeComponentId : null;
  }, [model, prefs.scopeComponentId]);

  const visibleLayerIdSet = useMemo(() => {
    if (!model) return new Set<string>();
    const saved = prefs.visibleLayerIds[model.id];
    if (!saved || saved.length === 0) {
      return new Set(model.layers.map((l) => l.id));
    }
    const valid = saved.filter((id) => model.layers.some((l) => l.id === id));
    return valid.length > 0 ? new Set(valid) : new Set(model.layers.map((l) => l.id));
  }, [model, prefs.visibleLayerIds]);

  const layout = useMemo(() => {
    if (!model) return null;
    return computeArchitectureLayout(
      model,
      prefs.viewMode,
      prefs.dissectionDepth,
      visibleLayerIdSet,
      activeScopeId,
    );
  }, [model, prefs.viewMode, prefs.dissectionDepth, visibleLayerIdSet, activeScopeId]);

  const childComponents = useMemo(() => {
    if (!model || !activeComponent) return [];
    return model.components.filter((c) => c.parentId === activeComponent.id);
  }, [model, activeComponent]);

  const breadcrumbs = useMemo(() => {
    if (!model) return [];
    return buildBreadcrumbTrail(model, activeScopeId);
  }, [model, activeScopeId]);

  const activeWalkthrough = model?.walkthroughs[0] ?? null;
  const rawStepIndex = model ? (prefs.walkthroughStepByModel[model.id] ?? 0) : 0;
  const walkthroughStepIndex = clampWalkthroughStep(activeWalkthrough, rawStepIndex);
  const currentStep = activeWalkthrough?.steps[walkthroughStepIndex] ?? null;

  const highlightedComponentIds = useMemo(() => {
    if (prefs.viewMode !== 'flow' || !currentStep) return new Set<string>();
    return new Set(currentStep.activeComponentIds);
  }, [prefs.viewMode, currentStep]);

  const highlightedConnectionIds = useMemo(() => {
    if (prefs.viewMode !== 'flow' || !currentStep) return new Set<string>();
    return new Set(currentStep.activeConnectionIds);
  }, [prefs.viewMode, currentStep]);

  // Deterministic Play/Pause timer for conceptual walkthrough
  useEffect(() => {
    if (!isPlaying || !activeWalkthrough || !model) {
      if (playTimerRef.current) {
        window.clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
      return;
    }

    const modelId = model.id;
    playTimerRef.current = window.setInterval(() => {
      setPrefs((prev) => {
        const curr = clampWalkthroughStep(
          activeWalkthrough,
          prev.walkthroughStepByModel[modelId] ?? 0,
        );
        if (curr >= activeWalkthrough.steps.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return {
          ...prev,
          viewMode: 'flow',
          walkthroughStepByModel: {
            ...prev.walkthroughStepByModel,
            [modelId]: curr + 1,
          },
        };
      });
    }, 2800);

    return () => {
      if (playTimerRef.current) {
        window.clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
    };
  }, [isPlaying, activeWalkthrough, model]);

  const liveAnnouncement = useMemo(() => {
    if (unsupportedNodeId) {
      return `No internal architecture model is available for ${unsupportedNodeId}.`;
    }
    if (!model) return 'Loading architecture model';
    const compPart = activeComponent ? `Selected ${activeComponent.name}.` : 'No component selected.';
    const flowPart =
      prefs.viewMode === 'flow' && currentStep
        ? `Flow step ${walkthroughStepIndex + 1}: ${currentStep.title}.`
        : '';
    return `${model.title}, ${prefs.viewMode} view. ${compPart} ${flowPart}`.trim();
  }, [unsupportedNodeId, model, activeComponent, prefs.viewMode, currentStep, walkthroughStepIndex]);

  const handleSelectModel = useCallback((nodeId: string) => {
    setUnsupportedNodeId(null);
    setIsPlaying(false);
    setPrefs((prev) => ({
      ...prev,
      selectedModelNodeId: nodeId,
      selectedComponentId: null,
      scopeComponentId: null,
    }));
    setResetCameraNonce((n) => n + 1);
  }, []);

  const handleSelectComponent = useCallback(
    (componentId: string) => {
      if (!model) return;
      const target = model.components.find((c) => c.id === componentId);
      if (!target) return;

      // If selecting a nested child while at a parent scope, step smoothly into its parent scope
      const nextScope =
        target.parentId && target.parentId !== activeScopeId
          ? target.parentId
          : !target.parentId && activeScopeId && target.id !== activeScopeId
            ? null
            : activeScopeId;

      setPrefs((prev) => ({
        ...prev,
        selectedComponentId: componentId,
        scopeComponentId: nextScope,
      }));
      setFocusRequestNonce((n) => n + 1);
    },
    [model, activeScopeId],
  );

  const handleDrillIntoComponent = useCallback((componentId: string) => {
    setPrefs((prev) => ({
      ...prev,
      scopeComponentId: componentId,
      selectedComponentId: null,
    }));
    setResetCameraNonce((n) => n + 1);
  }, []);

  const handleNavigateScope = useCallback((scopeId: string | null) => {
    setPrefs((prev) => ({
      ...prev,
      scopeComponentId: scopeId,
      selectedComponentId: scopeId,
    }));
    setResetCameraNonce((n) => n + 1);
  }, []);

  const handleToggleLayer = useCallback(
    (layerId: string) => {
      if (!model) return;
      setPrefs((prev) => {
        const current = prev.visibleLayerIds[model.id] ?? model.layers.map((l) => l.id);
        const set = new Set(current);
        if (set.has(layerId)) {
          if (set.size <= 1) return prev; // Keep at least one layer visible
          set.delete(layerId);
        } else {
          set.add(layerId);
        }
        return {
          ...prev,
          visibleLayerIds: {
            ...prev.visibleLayerIds,
            [model.id]: Array.from(set),
          },
        };
      });
    },
    [model],
  );

  const handleSetViewMode = useCallback((viewMode: ArchitectureViewMode) => {
    if (viewMode !== 'flow') setIsPlaying(false);
    setPrefs((prev) => ({ ...prev, viewMode }));
  }, []);

  const handleSetRendererMode = useCallback((rendererMode: ArchitectureRendererMode) => {
    if (rendererMode === 'spatial') setFallbackNotice(null);
    setPrefs((prev) => ({ ...prev, rendererMode }));
  }, []);

  const handleFallbackTo2D = useCallback((reason: string) => {
    setFallbackNotice(reason);
    setPrefs((prev) => ({ ...prev, rendererMode: 'diagram' }));
  }, []);

  const handleResetView = useCallback(() => {
    if (!model) return;
    setIsPlaying(false);
    setPrefs((prev) => ({
      ...prev,
      selectedComponentId: null,
      scopeComponentId: null,
      dissectionDepth: 0.72,
      visibleLayerIds: {
        ...prev.visibleLayerIds,
        [model.id]: model.layers.map((l) => l.id),
      },
    }));
    setResetCameraNonce((n) => n + 1);
  }, [model]);

  const setWalkthroughStep = useCallback(
    (nextIdx: number) => {
      if (!model || !activeWalkthrough) return;
      const clamped = clampWalkthroughStep(activeWalkthrough, nextIdx);
      setPrefs((prev) => ({
        ...prev,
        viewMode: 'flow',
        walkthroughStepByModel: {
          ...prev.walkthroughStepByModel,
          [model.id]: clamped,
        },
      }));
    },
    [model, activeWalkthrough],
  );

  const unsupportedNodeMeta = unsupportedNodeId
    ? catalog.nodes.find((n) => n.id === unsupportedNodeId)
    : undefined;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh lg:h-dvh w-screen lg:overflow-hidden flex flex-col bg-[#080b10] text-[#e8edf3]">
        <div className="sr-live-region" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Top Bar */}
        <header className="shrink-0 min-h-[44px] flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 lg:py-0 bg-[#0d1117] border-b border-[#1f2733] z-30">
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={returnToPath}
              className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#b4c2d3] hover:text-[#eef4f8] bg-[#121720] hover:bg-[#18202c] border border-[#242e3d] rounded-[2px] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Return</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-[#1f2733]">
              <MoiraiMark size={17} />
              <span className="font-display text-[13px] font-semibold tracking-[0.07em] text-[#e8edf3] whitespace-nowrap">
                ARCHITECTURE
              </span>
            </div>
          </div>

          {/* Model Switcher */}
          <nav
            aria-label="Curated architecture models"
            className="order-3 lg:order-2 w-full lg:w-auto overflow-x-auto flex items-center gap-0.5 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
          >
            {ARCHITECTURE_MODEL_SUMMARIES.map((summary) => {
              const active = !unsupportedNodeId && prefs.selectedModelNodeId === summary.parentAtlasNodeId;
              const shortLabel =
                summary.parentAtlasNodeId === 'cpu'
                  ? 'CPU'
                  : summary.parentAtlasNodeId === 'gpu'
                    ? 'GPU'
                    : summary.parentAtlasNodeId === 'os-kernel'
                      ? 'Operating system'
                      : 'Database';
              return (
                <button
                  key={summary.id}
                  type="button"
                  onClick={() => handleSelectModel(summary.parentAtlasNodeId)}
                  aria-pressed={active}
                  className={`h-6 px-2.5 text-[11px] font-medium rounded-[1px] whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#173239] text-[#aee6ed]'
                      : 'text-[#8493a5] hover:text-[#dce5ef]'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </nav>

          {/* View Mode + Renderer + Panels */}
          <div className="order-2 lg:order-3 flex items-center gap-1 shrink-0">
            <div
              role="group"
              aria-label="Dissection view mode"
              className="inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
            >
              {VIEW_MODES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSetViewMode(opt.id)}
                  aria-pressed={prefs.viewMode === opt.id}
                  className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] transition-colors cursor-pointer ${
                    prefs.viewMode === opt.id
                      ? opt.id === 'flow'
                        ? 'bg-[#312410] text-[#f0cf8e]'
                        : 'bg-[#1c2531] text-[#f0f4f8]'
                      : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Renderer mode"
              className="inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
            >
              <button
                type="button"
                onClick={() => handleSetRendererMode('spatial')}
                aria-pressed={prefs.rendererMode === 'spatial'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] transition-colors cursor-pointer ${
                  prefs.rendererMode === 'spatial'
                    ? 'bg-[#183840] text-[#aee6ed]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                3D
              </button>
              <button
                type="button"
                onClick={() => handleSetRendererMode('diagram')}
                aria-pressed={prefs.rendererMode === 'diagram'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] transition-colors cursor-pointer ${
                  prefs.rendererMode === 'diagram'
                    ? 'bg-[#183840] text-[#aee6ed]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                2D
              </button>
            </div>

            <Link
              href={`/lab?returnTo=${encodeURIComponent(`/architecture${model ? `?node=${encodeURIComponent(model.parentAtlasNodeId)}` : ''}`)}`}
              className="hidden sm:inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-medium border border-[#23323a] bg-[#0e1918] text-[#94e3d2] hover:border-[#3c9e8b] hover:text-[#d6faf2] rounded-[2px]"
              title="Open Interactive Technology Laboratory"
            >
              <FlaskConical className="w-3 h-3" />
              <span>Lab</span>
            </Link>

            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset dissection view"
              title="Reset view"
              className="h-7 w-7 flex items-center justify-center text-[#8f9eb0] hover:text-[#eef4f8] hover:bg-[#161e29] rounded-[2px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              aria-label="Toggle layers and component list"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#8f9eb0] hover:text-[#eef4f8] rounded-[2px] cursor-pointer"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              aria-label="Toggle component inspector"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#8f9eb0] hover:text-[#eef4f8] rounded-[2px] cursor-pointer"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Unsupported / missing node state */}
        {unsupportedNodeId ? (
          <main className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full p-5 bg-[#0d1117] border border-[#242e3d] rounded-[2px] space-y-3">
              <div className="flex items-center gap-2 text-[#d99b38]">
                <Cpu className="w-4 h-4" />
                <h1 className="font-display text-[15px] font-semibold text-[#eef3f7]">
                  No internal model available yet
                </h1>
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#a8b5c5]">
                {unsupportedNodeMeta
                  ? `${unsupportedNodeMeta.name} does not currently have a curated component dissection model.`
                  : `No architecture model matches "${unsupportedNodeId}".`}{' '}
                Choose one of the four curated architectures below or return to your previous view.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {ARCHITECTURE_MODEL_SUMMARIES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectModel(s.parentAtlasNodeId)}
                    className="px-2.5 py-1.5 text-[11.5px] font-medium bg-[#12262c] hover:bg-[#19353e] border border-[#2b5862] text-[#aee6ed] rounded-[2px] cursor-pointer"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </div>
          </main>
        ) : (
          <>
            {/* Breadcrumb bar when model loaded */}
            {model && (
              <div className="shrink-0 h-8 px-3.5 flex items-center justify-between gap-2 bg-[#0b0e14] border-b border-[#1b222e] text-[11px]">
                <nav aria-label="Architecture breadcrumb" className="flex items-center gap-1 min-w-0">
                  {breadcrumbs.map((crumb, idx) => {
                    const isLast = idx === breadcrumbs.length - 1;
                    return (
                      <span key={crumb.id ?? 'root'} className="inline-flex items-center gap-1 min-w-0">
                        {idx > 0 && (
                          <ChevronRight className="w-3 h-3 text-[#5b697c] shrink-0" aria-hidden="true" />
                        )}
                        <button
                          type="button"
                          onClick={() => handleNavigateScope(crumb.id)}
                          aria-current={isLast ? 'location' : undefined}
                          className={`truncate cursor-pointer ${
                            isLast
                              ? 'text-[#eef4f8] font-medium'
                              : 'text-[#8997a8] hover:text-[#89d6df]'
                          }`}
                        >
                          {crumb.label}
                        </button>
                      </span>
                    );
                  })}
                </nav>
                <span className="font-mono text-[10px] text-[#788799] shrink-0 hidden sm:inline">
                  {model.kind === 'software' ? 'Software model' : 'Hardware model'} · Representative scope
                </span>
              </div>
            )}

            {/* Main 3-column workspace */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
              {/* Left Sidebar: Dissection depth, Layer controls, Component list */}
              {leftOpen && model && layout && (
                <aside
                  aria-label="Layers and components"
                  className="w-full lg:w-[258px] shrink-0 bg-[#0c1016] border-b lg:border-b-0 lg:border-r border-[#1f2733] flex flex-col lg:overflow-y-auto panel-scroll"
                >
                  {/* Dissection depth slider */}
                  <div className="p-3 border-b border-[#1b222e] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="dissection-depth" className="font-medium text-[#b8c4d2]">
                        Dissection depth
                      </label>
                      <span className="font-mono text-[10px] text-[#8493a5] tabular-nums">
                        {Math.round(
                          (prefs.viewMode === 'assembled' ? 0 : prefs.dissectionDepth) * 100,
                        )}
                        %
                      </span>
                    </div>
                    <input
                      id="dissection-depth"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={prefs.dissectionDepth}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setPrefs((prev) => ({
                          ...prev,
                          dissectionDepth: val,
                          viewMode: prev.viewMode === 'assembled' && val > 0.15 ? 'exploded' : prev.viewMode,
                        }));
                      }}
                      className="w-full accent-[#56b6c2] cursor-pointer"
                    />
                  </div>

                  {/* Layer visibility controls */}
                  {!activeScopeId && (
                    <div className="p-3 border-b border-[#1b222e] space-y-1.5">
                      <div className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-[#7a899c]">
                        Layers
                      </div>
                      <ul className="space-y-1">
                        {[...model.layers]
                          .sort((a, b) => b.order - a.order)
                          .map((layer) => {
                            const visible = visibleLayerIdSet.has(layer.id);
                            return (
                              <li key={layer.id}>
                                <button
                                  type="button"
                                  onClick={() => handleToggleLayer(layer.id)}
                                  aria-pressed={visible}
                                  className={`w-full px-2 py-1.5 flex items-center justify-between gap-2 text-[11.5px] rounded-[2px] border transition-colors cursor-pointer ${
                                    visible
                                      ? 'bg-[#121822] border-[#253040] text-[#dce4ee]'
                                      : 'bg-transparent border-transparent text-[#657487] hover:text-[#a8b5c5]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      aria-hidden="true"
                                      className="w-2 h-2 shrink-0"
                                      style={{
                                        backgroundColor: visible ? layer.accentColor : '#333f4f',
                                      }}
                                    />
                                    <span className="truncate">{layer.shortLabel}</span>
                                  </span>
                                  {visible ? (
                                    <Eye className="w-3.5 h-3.5 text-[#7f8e9f] shrink-0" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5 text-[#556375] shrink-0" />
                                  )}
                                </button>
                              </li>
                            );
                          })}
                      </ul>
                    </div>
                  )}

                  {/* Accessible component list */}
                  <div className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-[#7a899c]">
                        {activeScopeId ? 'Inside scope' : 'Components'}
                      </span>
                      <span className="font-mono text-[9.5px] text-[#667587] tabular-nums">
                        {layout.components.length}
                      </span>
                    </div>
                    <ul className="space-y-0.5">
                      {layout.components.map((item) => {
                        const isSelected = activeComponent?.id === item.component.id;
                        const isFlowActive = highlightedComponentIds.has(item.component.id);
                        return (
                          <li key={item.component.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSelectComponent(item.component.id)}
                              aria-pressed={isSelected}
                              className={`flex-1 min-w-0 px-2 py-1.5 text-left rounded-[2px] border text-[11.5px] transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0f2329] border-[#56b6c2] text-[#eef6f8]'
                                  : isFlowActive
                                    ? 'bg-[#1c160c] border-[#6b4f21] text-[#f0cf8e]'
                                    : 'bg-transparent border-transparent text-[#c2ccd8] hover:bg-[#141a23]'
                              }`}
                            >
                              <div className="truncate font-medium">{item.component.name}</div>
                              <div className="truncate text-[9.5px] text-[#768598]">
                                {item.component.category}
                              </div>
                            </button>
                            {item.hasChildren && (
                              <button
                                type="button"
                                onClick={() => handleDrillIntoComponent(item.component.id)}
                                aria-label={`Inspect inside ${item.component.name}`}
                                title="Inspect internals"
                                className="h-8 w-7 shrink-0 flex items-center justify-center text-[#89d6df] hover:bg-[#12262c] rounded-[2px] cursor-pointer"
                              >
                                <Layers className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </aside>
              )}

              {/* Center Stage */}
              <main className="flex-1 min-w-0 min-h-[380px] h-[52vh] lg:h-auto relative bg-[#080b10]">
                {loadingModel || !model || !layout ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <span className="font-mono text-[11px] text-[#7e8e9f]">
                      Loading architecture model…
                    </span>
                  </div>
                ) : prefs.rendererMode === 'spatial' ? (
                  <ArchitectureSpatialLoader
                    model={model}
                    layout={layout}
                    viewMode={prefs.viewMode}
                    selectedComponentId={activeComponent?.id ?? null}
                    highlightedComponentIds={highlightedComponentIds}
                    highlightedConnectionIds={highlightedConnectionIds}
                    focusRequestNonce={focusRequestNonce}
                    resetCameraNonce={resetCameraNonce}
                    onSelectComponent={handleSelectComponent}
                    onDrillIntoComponent={handleDrillIntoComponent}
                    onFallbackTo2D={handleFallbackTo2D}
                  />
                ) : (
                  <ArchitectureDiagram2D
                    model={model}
                    layout={layout}
                    viewMode={prefs.viewMode}
                    selectedComponentId={activeComponent?.id ?? null}
                    highlightedComponentIds={highlightedComponentIds}
                    highlightedConnectionIds={highlightedConnectionIds}
                    onSelectComponent={handleSelectComponent}
                    onDrillIntoComponent={handleDrillIntoComponent}
                    notice={fallbackNotice}
                  />
                )}
              </main>

              {/* Right Inspector */}
              {rightOpen && model && (
                <aside
                  aria-label="Component inspector"
                  className="w-full lg:w-[320px] shrink-0 bg-[#0c1016] border-t lg:border-t-0 lg:border-l border-[#1f2733] lg:overflow-y-auto panel-scroll"
                >
                  <ComponentInspector
                    model={model}
                    catalog={catalog}
                    component={activeComponent}
                    childComponents={childComponents}
                    onSelectComponent={handleSelectComponent}
                    onDrillIntoComponent={handleDrillIntoComponent}
                  />
                </aside>
              )}
            </div>

            {/* Bottom Walkthrough Player */}
            {model && activeWalkthrough && (
              <WalkthroughPanel
                model={model}
                walkthrough={activeWalkthrough}
                stepIndex={walkthroughStepIndex}
                isPlaying={isPlaying}
                onPrev={() => {
                  setIsPlaying(false);
                  setWalkthroughStep(stepWalkthroughPrev(activeWalkthrough, walkthroughStepIndex));
                }}
                onNext={() => {
                  setIsPlaying(false);
                  setWalkthroughStep(stepWalkthroughNext(activeWalkthrough, walkthroughStepIndex));
                }}
                onTogglePlay={() => {
                  if (walkthroughStepIndex >= activeWalkthrough.steps.length - 1) {
                    setWalkthroughStep(0);
                    setIsPlaying(true);
                  } else {
                    setPrefs((prev) => ({ ...prev, viewMode: 'flow' }));
                    setIsPlaying((v) => !v);
                  }
                }}
                onRestart={() => {
                  setIsPlaying(false);
                  setWalkthroughStep(0);
                }}
                onJumpToStep={(idx) => {
                  setIsPlaying(false);
                  setWalkthroughStep(idx);
                }}
                onSelectComponent={handleSelectComponent}
              />
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
