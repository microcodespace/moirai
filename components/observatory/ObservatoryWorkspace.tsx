'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  FlaskConical,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Search,
} from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { TechCatalog } from '@/lib/graph';
import {
  DEFAULT_OBSERVATORY_PREFS,
  SCENARIO_SUMMARIES,
  buildCustomFlowFromCatalog,
  buildObservatoryUrl,
  clampStepIndex,
  computeFlowLayout,
  filterScenarioGraph,
  findScenariosForAtlasNode,
  hasScenario,
  loadObservatoryPrefs,
  loadScenario,
  parseObservatoryParams,
  saveObservatoryPrefs,
  searchObservatory,
  stepNext,
  stepPrev,
  traceDependencies,
  type FlowEdge,
  type FlowNode,
  type FlowScenario,
  type ObservatoryLeftTab,
  type ObservatoryPrefs,
  type ObservatoryRightTab,
} from '@/lib/observatory';
import { MoiraiMark } from '../brand/MoiraiMark';
import { FlowInspectorPanel } from './FlowInspectorPanel';
import { FlowTimeline } from './FlowTimeline';
import { ObservatoryDiagram2D } from './ObservatoryDiagram2D';
import { ObservatorySpatialLoader } from './ObservatorySpatialLoader';
import { PacketInspectorPanel } from './PacketInspectorPanel';
import { ProtocolExplorerPanel } from './ProtocolExplorerPanel';

interface ObservatoryWorkspaceProps {
  catalog: TechCatalog;
}

export function ObservatoryWorkspace({ catalog }: ObservatoryWorkspaceProps) {
  const searchParams = useSearchParams();
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<ObservatoryPrefs>(DEFAULT_OBSERVATORY_PREFS);
  const [returnTo, setReturnTo] = useState<string>('/');

  const [scenario, setScenario] = useState<FlowScenario | null>(null);
  const [customActive, setCustomActive] = useState(false);
  const [loadingScenario, setLoadingScenario] = useState(true);

  const [leftTab, setLeftTab] = useState<ObservatoryLeftTab>('scenarios');
  const [rightTab, setRightTab] = useState<ObservatoryRightTab>('inspector');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedProtocolId, setSelectedProtocolId] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(() => new Set());
  const [dependencyFocusNodeId, setDependencyFocusNodeId] = useState<string | null>(null);
  const [isolatedSubsystem, setIsolatedSubsystem] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Custom flow state
  const [customSourceId, setCustomSourceId] = useState('web-browser');
  const [customDestId, setCustomDestId] = useState('database');
  const [customMode, setCustomMode] = useState<'directed' | 'undirected'>('directed');
  const [customMessage, setCustomMessage] = useState<string | null>(null);

  const playbackStepRef = useRef(0);
  const stepCountRef = useRef(0);

  // Track reduced motion preference cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    queueMicrotask(update);
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Hydrate persisted preferences & safe URL overrides once
  useEffect(() => {
    let cancelled = false;
    const saved = loadObservatoryPrefs();
    const url = parseObservatoryParams(searchParams);

    let targetScenarioId = hasScenario(saved.scenarioId)
      ? saved.scenarioId
      : DEFAULT_OBSERVATORY_PREFS.scenarioId;

    if (url.scenarioId && hasScenario(url.scenarioId)) {
      targetScenarioId = url.scenarioId;
    } else if (url.nodeId) {
      const matched = findScenariosForAtlasNode(url.nodeId);
      if (matched.length > 0) targetScenarioId = matched[0].id;
    }

    const merged: ObservatoryPrefs = {
      ...saved,
      scenarioId: targetScenarioId,
      variantId: url.variantId ?? saved.variantId,
      stepIndex: url.stepIndex ?? (url.scenarioId ? 0 : saved.stepIndex),
    };

    queueMicrotask(() => {
      if (cancelled) return;
      setPrefs(merged);
      if (url.returnTo) setReturnTo(url.returnTo);
      if (url.sourceId) setCustomSourceId(url.sourceId);
      if (url.targetId) setCustomDestId(url.targetId);
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Persist prefs & mirror scenario/step/variant in address bar
  useEffect(() => {
    if (!hydrated || customActive) return;
    saveObservatoryPrefs(prefs);
    const sharePath = buildObservatoryUrl({
      scenarioId: prefs.scenarioId,
      step: prefs.stepIndex,
      variant: prefs.variantId,
    });
    if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== sharePath) {
      window.history.replaceState(null, '', sharePath);
    }
  }, [hydrated, customActive, prefs]);

  // Lazy-load the selected curated scenario
  useEffect(() => {
    if (!hydrated || customActive) return;
    let cancelled = false;

    queueMicrotask(() => {
      if (!cancelled) setLoadingScenario(true);
    });

    loadScenario(prefs.scenarioId).then((loaded) => {
      if (cancelled) return;
      if (loaded) {
        setScenario(loaded);
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setDependencyFocusNodeId(null);
        setIsolatedSubsystem(null);
        setExpandedNodeIds(new Set());
        setSelectedMessageId(loaded.steps[0]?.messageId ?? null);
        setPrefs((prev) => ({
          ...prev,
          variantId:
            prev.variantId && loaded.variants?.some((v) => v.id === prev.variantId)
              ? prev.variantId
              : loaded.defaultVariant ?? null,
          stepIndex: clampStepIndex(loaded.steps.length, prev.stepIndex),
        }));
      }
      setLoadingScenario(false);
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, customActive, prefs.scenarioId]);

  const activeVariant = useMemo(() => {
    if (!scenario?.variants || scenario.variants.length === 0) return null;
    if (prefs.variantId && scenario.variants.some((v) => v.id === prefs.variantId)) {
      return prefs.variantId;
    }
    return scenario.defaultVariant ?? scenario.variants[0].id;
  }, [scenario, prefs.variantId]);

  const filteredGraph = useMemo(() => {
    if (!scenario) return { nodes: [] as FlowNode[], edges: [] as FlowEdge[] };
    return filterScenarioGraph(scenario, activeVariant, isolatedSubsystem);
  }, [scenario, activeVariant, isolatedSubsystem]);

  const layout = useMemo(() => {
    if (!scenario) {
      return computeFlowLayout('empty', [], new Set());
    }
    return computeFlowLayout(
      `${scenario.id}::${activeVariant ?? 'default'}::${isolatedSubsystem ?? 'all'}`,
      filteredGraph.nodes,
      expandedNodeIds,
    );
  }, [scenario, activeVariant, isolatedSubsystem, filteredGraph.nodes, expandedNodeIds]);

  const clampedStepIndex = scenario ? clampStepIndex(scenario.steps.length, prefs.stepIndex) : 0;
  const activeStep = scenario?.steps[clampedStepIndex] ?? null;

  useEffect(() => {
    playbackStepRef.current = clampedStepIndex;
    stepCountRef.current = scenario?.steps.length ?? 0;
  }, [clampedStepIndex, scenario]);

  // Deterministic interval playback (never calls LLM or live telemetry)
  useEffect(() => {
    if (!isPlaying || !scenario) return;
    const ms = Math.max(900, Math.round(2600 / prefs.playbackSpeed));
    const timer = window.setInterval(() => {
      const curr = playbackStepRef.current;
      const total = stepCountRef.current;
      if (curr >= total - 1) {
        setIsPlaying(false);
        return;
      }
      setPrefs((prev) => ({ ...prev, stepIndex: stepNext(total, prev.stepIndex) }));
    }, ms);
    return () => window.clearInterval(timer);
  }, [isPlaying, scenario, prefs.playbackSpeed]);

  const deps = useMemo(() => {
    if (!dependencyFocusNodeId) {
      return {
        upstreamNodes: new Set<string>(),
        downstreamNodes: new Set<string>(),
        upstreamEdges: new Set<string>(),
        downstreamEdges: new Set<string>(),
      };
    }
    return traceDependencies(dependencyFocusNodeId, filteredGraph.edges);
  }, [dependencyFocusNodeId, filteredGraph.edges]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? filteredGraph.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [selectedNodeId, filteredGraph.nodes],
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? filteredGraph.edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [selectedEdgeId, filteredGraph.edges],
  );

  const searchResults = useMemo(
    () => searchObservatory(searchQuery, scenario),
    [searchQuery, scenario],
  );

  const handleSelectScenario = useCallback((scenarioId: string) => {
    setIsPlaying(false);
    setCustomActive(false);
    setCustomMessage(null);
    setFallbackNotice(null);
    setPrefs((prev) => ({ ...prev, scenarioId, stepIndex: 0 }));
  }, []);

  const handleSelectNode = useCallback((node: FlowNode) => {
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setRightTab('inspector');
  }, []);

  const handleSelectEdge = useCallback((edge: FlowEdge) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
    if (edge.messageIds[0]) setSelectedMessageId(edge.messageIds[0]);
    setRightTab('inspector');
  }, []);

  const handleToggleExpandNode = useCallback((nodeId: string) => {
    setExpandedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  const handleToggleDependencyTrace = useCallback((nodeId: string) => {
    setDependencyFocusNodeId((prev) => (prev === nodeId ? null : nodeId));
  }, []);

  const handleToggleIsolateSubsystem = useCallback((subsystem: string) => {
    setIsolatedSubsystem((prev) => (prev === subsystem ? null : subsystem));
  }, []);

  const handleOpenProtocol = useCallback((protocolId: string) => {
    setSelectedProtocolId(protocolId);
    setRightTab('protocols');
    setPrefs((prev) => ({ ...prev, rightOpen: true }));
  }, []);

  const handleOpenPacket = useCallback((messageId: string) => {
    setSelectedMessageId(messageId);
    setRightTab('packet');
    setPrefs((prev) => ({ ...prev, rightOpen: true }));
  }, []);

  const handleBuildCustomFlow = useCallback(() => {
    setIsPlaying(false);
    const res = buildCustomFlowFromCatalog(catalog, customSourceId, customDestId, customMode);
    setCustomMessage(res.reason);
    if (res.found && res.scenario) {
      setCustomActive(true);
      setScenario(res.scenario);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setDependencyFocusNodeId(null);
      setIsolatedSubsystem(null);
      setExpandedNodeIds(new Set());
      setPrefs((prev) => ({ ...prev, stepIndex: 0 }));
    }
  }, [catalog, customSourceId, customDestId, customMode]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setCustomActive(false);
    setCustomMessage(null);
    setFallbackNotice(null);
    setIsolatedSubsystem(null);
    setDependencyFocusNodeId(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setExpandedNodeIds(new Set());
    setPrefs({ ...DEFAULT_OBSERVATORY_PREFS });
  }, []);

  const currentSharePath = scenario
    ? buildObservatoryUrl({
        scenarioId: customActive ? undefined : scenario.id,
        step: clampedStepIndex,
        variant: activeVariant,
      })
    : '/observatory';

  const liveAnnouncement = scenario && activeStep
    ? `${scenario.title}. Step ${clampedStepIndex + 1} of ${scenario.steps.length}: ${activeStep.operation}`
    : 'MOIRAI Signal and Data-Flow Observatory loaded.';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh lg:h-dvh w-screen lg:overflow-hidden flex flex-col bg-[#07090d] text-[#e8edf3]">
        <div className="sr-live-region" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Top Bar */}
        <header className="shrink-0 min-h-[44px] flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 lg:py-0 bg-[#0c1016] border-b border-[#1f2733] z-30">
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={returnTo}
              className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#b0becf] hover:text-[#eef4f8] bg-[#11161e] hover:bg-[#171f2a] border border-[#242e3d] rounded-[2px] whitespace-nowrap"
              title="Return to previous MOIRAI view"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Atlas</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 pl-1.5 border-l border-[#1f2733]">
              <MoiraiMark size={17} />
              <span className="font-display text-[13px] font-semibold tracking-[0.07em] text-[#e8edf3] whitespace-nowrap">
                OBSERVATORY
              </span>
            </div>
          </div>

          {/* Center: Scenario switcher + optional protocol variant switcher */}
          <div className="order-3 lg:order-2 w-full lg:w-auto flex flex-wrap items-center gap-1.5">
            <label htmlFor="obs-scenario-select" className="sr-only">
              Select signal flow scenario
            </label>
            <select
              id="obs-scenario-select"
              value={customActive ? '__custom__' : prefs.scenarioId}
              onChange={(e) => {
                if (e.target.value !== '__custom__') handleSelectScenario(e.target.value);
              }}
              className="h-7 px-2 text-[11px] bg-[#080b10] border border-[#242e3d] focus:border-[#56b6c2] focus:outline-none rounded-[2px] text-[#e8edf3] max-w-[260px]"
            >
              {SCENARIO_SUMMARIES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {s.shortTitle}
                </option>
              ))}
              {customActive && scenario && (
                <option value="__custom__">CUSTOM · {scenario.shortTitle}</option>
              )}
            </select>

            {scenario?.variants && scenario.variants.length > 0 && (
              <div
                role="group"
                aria-label="HTTP protocol path variant"
                className="inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
              >
                {scenario.variants.map((v) => {
                  const active = activeVariant === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setPrefs((prev) => ({ ...prev, variantId: v.id }))}
                      aria-pressed={active}
                      title={v.description}
                      className={`h-full px-2 text-[10px] font-mono rounded-[1px] cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#163138] text-[#aee6ed]'
                          : 'text-[#8493a5] hover:text-[#d5e0ec]'
                      }`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right controls */}
          <div className="order-2 lg:order-3 flex items-center gap-1 shrink-0">
            <div
              role="group"
              aria-label="Observatory view renderer"
              className="inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
            >
              <button
                type="button"
                onClick={() => {
                  setFallbackNotice(null);
                  setPrefs((prev) => ({ ...prev, viewMode: 'flow' }));
                }}
                aria-pressed={prefs.viewMode === 'flow'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] cursor-pointer ${
                  prefs.viewMode === 'flow'
                    ? 'bg-[#163138] text-[#aee6ed]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                2D Flow
              </button>
              <button
                type="button"
                onClick={() => {
                  setFallbackNotice(null);
                  setPrefs((prev) => ({ ...prev, viewMode: 'spatial' }));
                }}
                aria-pressed={prefs.viewMode === 'spatial'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] cursor-pointer ${
                  prefs.viewMode === 'spatial'
                    ? 'bg-[#163138] text-[#aee6ed]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                Spatial
              </button>
            </div>

            <Link
              href={`/lab?returnTo=${encodeURIComponent(currentSharePath)}`}
              className="hidden sm:inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-medium border border-[#23323a] bg-[#0e1918] text-[#94e3d2] hover:border-[#3c9e8b] hover:text-[#d6faf2] rounded-[2px]"
              title="Open Interactive Technology Laboratory"
            >
              <FlaskConical className="w-3 h-3" />
              <span>Lab</span>
            </Link>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset observatory state"
              title="Reset observatory"
              className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] rounded-[2px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPrefs((prev) => ({ ...prev, leftOpen: !prev.leftOpen }))}
              aria-label="Toggle left scenario panel"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] rounded-[2px] cursor-pointer"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPrefs((prev) => ({ ...prev, rightOpen: !prev.rightOpen }))}
              aria-label="Toggle right inspector panel"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] rounded-[2px] cursor-pointer"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Workspace Row */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left Panel: Scenarios / Search / Custom Flow */}
          {prefs.leftOpen && (
            <aside
              aria-label="Scenario and discovery panel"
              className="w-full lg:w-[272px] shrink-0 bg-[#0c1016] border-b lg:border-b-0 lg:border-r border-[#1f2733] flex flex-col lg:overflow-hidden"
            >
              <div className="flex items-center border-b border-[#19202b] p-1 gap-0.5">
                {(['scenarios', 'search', 'custom'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setLeftTab(tab)}
                    aria-pressed={leftTab === tab}
                    className={`flex-1 h-7 text-[11px] font-medium capitalize rounded-[2px] cursor-pointer ${
                      leftTab === tab
                        ? 'bg-[#16282e] text-[#aee6ed]'
                        : 'text-[#8493a5] hover:text-[#dce5ef]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex-1 lg:overflow-y-auto panel-scroll p-3 space-y-2.5">
                {leftTab === 'scenarios' && (
                  <>
                    <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]">
                      Curated flow library ({SCENARIO_SUMMARIES.length})
                    </div>
                    <ul className="space-y-1.5">
                      {SCENARIO_SUMMARIES.map((item) => {
                        const active = !customActive && prefs.scenarioId === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectScenario(item.id)}
                              aria-pressed={active}
                              className={`w-full text-left p-2.5 border rounded-[2px] transition-colors cursor-pointer space-y-1 ${
                                active
                                  ? 'bg-[#102328] border-[#3d7c86]'
                                  : 'bg-[#090d13] border-[#1c2430] hover:border-[#2d3b4e]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[9.5px] text-[#56b6c2]">
                                  {item.code}
                                </span>
                                <span className="font-mono text-[9.5px] text-[#6d7c8f] tabular-nums">
                                  {item.nodeCount} nodes · {item.stepCount} steps
                                </span>
                              </div>
                              <div className="text-[12px] font-medium text-[#eef4f8] leading-snug">
                                {item.title}
                              </div>
                              <div className="text-[10.5px] text-[#8d9bae] leading-snug">
                                {item.question}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {scenario && (
                      <div className="pt-2 border-t border-[#1b222e] text-[10.5px] text-[#8d9bae] leading-relaxed">
                        <span className="font-mono text-[#d99b38]">Scope caveat: </span>
                        {scenario.caveat}
                      </div>
                    )}
                  </>
                )}

                {leftTab === 'search' && (
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#667587] absolute left-2 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search protocols, layers, flows…"
                        aria-label="Search observatory scenarios, protocols, and components"
                        className="w-full h-8 pl-7 pr-2 text-[11.5px] bg-[#080b10] border border-[#242e3d] focus:border-[#56b6c2] focus:outline-none rounded-[2px] text-[#e8edf3] placeholder:text-[#5d6c7f]"
                      />
                    </div>
                    {!searchQuery.trim() ? (
                      <div className="space-y-1.5 text-[11px] text-[#7c8c9f]">
                        <p>Try searching by technology, protocol, layer, or scenario:</p>
                        <div className="flex flex-wrap gap-1">
                          {['TLS', 'QUIC', 'DNS', 'PCIe', 'NVMe', 'USB', 'GPU', 'gRPC'].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setSearchQuery(chip)}
                              className="px-1.5 py-0.5 font-mono text-[10px] bg-[#10151d] border border-[#222c3a] text-[#9fb0c4] hover:text-[#eef4f8] rounded-[2px] cursor-pointer"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <ul className="space-y-1">
                        {searchResults.map((res) => (
                          <li key={res.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (res.kind === 'scenario' && res.scenarioId) {
                                  handleSelectScenario(res.scenarioId);
                                } else if (res.kind === 'protocol' && res.protocolId) {
                                  handleOpenProtocol(res.protocolId);
                                } else if (res.kind === 'component' && res.nodeId) {
                                  const match = filteredGraph.nodes.find((n) => n.id === res.nodeId);
                                  if (match) handleSelectNode(match);
                                }
                              }}
                              className="w-full text-left p-2 bg-[#0a0e14] hover:bg-[#141c27] border border-[#1d2532] rounded-[2px] cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11.5px] font-medium text-[#e8edf3] truncate">
                                  {res.label}
                                </span>
                                <span className="font-mono text-[9px] uppercase text-[#56b6c2] shrink-0">
                                  {res.kind}
                                </span>
                              </div>
                              <div className="text-[10px] text-[#7c8c9f] truncate">
                                {res.subtitle}
                              </div>
                            </button>
                          </li>
                        ))}
                        {searchResults.length === 0 && (
                          <li className="text-[11px] text-[#6d7c8f] py-3 text-center">
                            No matching scenarios, protocols, or components.
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                )}

                {leftTab === 'custom' && (
                  <div className="space-y-3 text-[11.5px]">
                    <p className="text-[#98a6b8] leading-relaxed">
                      Trace a documented path strictly from MOIRAI&apos;s catalog graph. No edges
                      are ever invented when no route exists.
                    </p>

                    <div className="space-y-1">
                      <label htmlFor="obs-custom-src" className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">
                        Source technology
                      </label>
                      <select
                        id="obs-custom-src"
                        value={customSourceId}
                        onChange={(e) => setCustomSourceId(e.target.value)}
                        className="w-full h-8 px-2 bg-[#080b10] border border-[#242e3d] rounded-[2px] text-[#e8edf3]"
                      >
                        {catalog.nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="obs-custom-dst" className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">
                        Destination technology
                      </label>
                      <select
                        id="obs-custom-dst"
                        value={customDestId}
                        onChange={(e) => setCustomDestId(e.target.value)}
                        className="w-full h-8 px-2 bg-[#080b10] border border-[#242e3d] rounded-[2px] text-[#e8edf3]"
                      >
                        {catalog.nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]">
                      {(['directed', 'undirected'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCustomMode(m)}
                          aria-pressed={customMode === m}
                          className={`flex-1 h-6 text-[10.5px] font-mono capitalize rounded-[1px] cursor-pointer ${
                            customMode === m
                              ? 'bg-[#163138] text-[#aee6ed]'
                              : 'text-[#8493a5] hover:text-[#dce5ef]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleBuildCustomFlow}
                      className="w-full h-8 inline-flex items-center justify-center gap-1.5 font-medium bg-[#143036] hover:bg-[#1c424a] border border-[#2f6670] text-[#b4e8ef] rounded-[2px] cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Trace documented flow</span>
                    </button>

                    {customMessage && (
                      <div className="p-2 bg-[#111720] border border-[#283446] rounded-[2px] text-[11px] text-[#c7d1dd] leading-snug">
                        {customMessage}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* Central Stage */}
          <main className="flex-1 min-w-0 min-h-[360px] h-[52vh] lg:h-auto relative bg-[#07090d]">
            {loadingScenario && !scenario ? (
              <div className="w-full h-full flex items-center justify-center font-mono text-[12px] text-[#7c8c9f]">
                Loading flow scenario…
              </div>
            ) : prefs.viewMode === 'spatial' ? (
              <ObservatorySpatialLoader
                layout={layout}
                edges={filteredGraph.edges}
                activeStep={activeStep}
                selectedNodeId={selectedNodeId}
                selectedEdgeId={selectedEdgeId}
                expandedNodeIds={expandedNodeIds}
                dependencyFocusNodeId={dependencyFocusNodeId}
                upstreamNodes={deps.upstreamNodes}
                downstreamNodes={deps.downstreamNodes}
                upstreamEdges={deps.upstreamEdges}
                downstreamEdges={deps.downstreamEdges}
                isPlaying={isPlaying}
                prefersReducedMotion={prefersReducedMotion}
                onSelectNode={handleSelectNode}
                onSelectEdge={handleSelectEdge}
                onToggleExpandNode={handleToggleExpandNode}
                onFallbackTo2D={(reason) => {
                  setFallbackNotice(reason);
                  setPrefs((prev) => ({ ...prev, viewMode: 'flow' }));
                }}
              />
            ) : (
              <ObservatoryDiagram2D
                layout={layout}
                edges={filteredGraph.edges}
                activeStep={activeStep}
                selectedNodeId={selectedNodeId}
                selectedEdgeId={selectedEdgeId}
                expandedNodeIds={expandedNodeIds}
                dependencyFocusNodeId={dependencyFocusNodeId}
                upstreamNodes={deps.upstreamNodes}
                downstreamNodes={deps.downstreamNodes}
                upstreamEdges={deps.upstreamEdges}
                downstreamEdges={deps.downstreamEdges}
                isPlaying={isPlaying}
                prefersReducedMotion={prefersReducedMotion}
                notice={fallbackNotice}
                onSelectNode={handleSelectNode}
                onSelectEdge={handleSelectEdge}
                onToggleExpandNode={handleToggleExpandNode}
              />
            )}

            {isolatedSubsystem && (
              <button
                type="button"
                onClick={() => setIsolatedSubsystem(null)}
                className="absolute top-3 left-3 z-20 px-2.5 py-1 text-[11px] font-mono bg-[#143036] border border-[#56b6c2] text-[#b4e8ef] rounded-[2px] cursor-pointer"
              >
                Subsystem: {isolatedSubsystem} · Return to full system
              </button>
            )}
          </main>

          {/* Right Panel: Inspector / Protocols / Packet */}
          {prefs.rightOpen && (
            <aside
              aria-label="Observatory inspector panel"
              className="w-full lg:w-[310px] shrink-0 bg-[#0c1016] border-t lg:border-t-0 lg:border-l border-[#1f2733] flex flex-col lg:overflow-hidden"
            >
              <div className="flex items-center border-b border-[#19202b] p-1 gap-0.5">
                {(
                  [
                    { id: 'inspector', label: 'Inspector' },
                    { id: 'protocols', label: 'Protocols' },
                    { id: 'packet', label: 'Packet' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRightTab(tab.id)}
                    aria-pressed={rightTab === tab.id}
                    className={`flex-1 h-7 text-[11px] font-medium rounded-[2px] cursor-pointer ${
                      rightTab === tab.id
                        ? 'bg-[#16282e] text-[#aee6ed]'
                        : 'text-[#8493a5] hover:text-[#dce5ef]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 lg:overflow-y-auto panel-scroll">
                {rightTab === 'inspector' && scenario && (
                  <FlowInspectorPanel
                    scenario={scenario}
                    selectedNode={selectedNode}
                    selectedEdge={selectedEdge}
                    edges={filteredGraph.edges}
                    nodes={filteredGraph.nodes}
                    expandedNodeIds={expandedNodeIds}
                    dependencyFocusNodeId={dependencyFocusNodeId}
                    isolatedSubsystem={isolatedSubsystem}
                    returnPath={currentSharePath}
                    onSelectNode={handleSelectNode}
                    onSelectEdge={handleSelectEdge}
                    onToggleExpandNode={handleToggleExpandNode}
                    onToggleDependencyTrace={handleToggleDependencyTrace}
                    onToggleIsolateSubsystem={handleToggleIsolateSubsystem}
                    onOpenProtocol={handleOpenProtocol}
                    onOpenPacket={handleOpenPacket}
                  />
                )}
                {rightTab === 'protocols' && (
                  <ProtocolExplorerPanel
                    selectedProtocolId={selectedProtocolId}
                    onSelectProtocol={setSelectedProtocolId}
                  />
                )}
                {rightTab === 'packet' && (
                  <PacketInspectorPanel
                    selectedMessageId={selectedMessageId}
                    onSelectMessage={setSelectedMessageId}
                    onOpenProtocol={handleOpenProtocol}
                  />
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Sequential Playback Timeline */}
        {scenario && (
          <FlowTimeline
            scenario={scenario}
            activeVariant={activeVariant}
            stepIndex={clampedStepIndex}
            activeStep={activeStep}
            isPlaying={isPlaying}
            playbackSpeed={prefs.playbackSpeed}
            open={prefs.timelineOpen}
            onToggleOpen={() => setPrefs((prev) => ({ ...prev, timelineOpen: !prev.timelineOpen }))}
            onPlayPause={() => {
              if (clampedStepIndex >= scenario.steps.length - 1 && !isPlaying) {
                setPrefs((prev) => ({ ...prev, stepIndex: 0 }));
              }
              setIsPlaying((v) => !v);
            }}
            onPrev={() => {
              setIsPlaying(false);
              setPrefs((prev) => ({ ...prev, stepIndex: stepPrev(scenario.steps.length, prev.stepIndex) }));
            }}
            onNext={() => {
              setIsPlaying(false);
              setPrefs((prev) => ({ ...prev, stepIndex: stepNext(scenario.steps.length, prev.stepIndex) }));
            }}
            onRestart={() => {
              setIsPlaying(false);
              setPrefs((prev) => ({ ...prev, stepIndex: 0 }));
            }}
            onJumpToStep={(idx) => {
              setIsPlaying(false);
              setPrefs((prev) => ({ ...prev, stepIndex: clampStepIndex(scenario.steps.length, idx) }));
            }}
            onSpeedChange={(speed) => setPrefs((prev) => ({ ...prev, playbackSpeed: speed }))}
            onOpenProtocol={handleOpenProtocol}
            onOpenPacket={handleOpenPacket}
          />
        )}
      </div>
    </MotionConfig>
  );
}
