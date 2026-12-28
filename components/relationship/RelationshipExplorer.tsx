'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Layers,
  PanelLeft,
  PanelRight,
  RotateCcw,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import {
  DOMAINS,
  RELATIONSHIPS,
  type TechCatalog,
  type TechNode,
} from '@/lib/graph';
import { TOKENS } from '@/lib/design-tokens';
import {
  DEFAULT_RELATIONSHIP_PREFS,
  NO_DOCUMENTED_RELATIONSHIP_MESSAGE,
  analyzeRelationship,
  buildRelationshipSharePath,
  computeRelationshipLayout,
  createGraphAdapter,
  loadRelationshipPrefs,
  parseRelationshipParams,
  saveRelationshipPrefs,
  type CameraProjection,
  type DependencyChain,
  type ExplorerViewMode,
  type InspectionTab,
  type RelationshipMode,
  type RelationshipRecord,
  type RelationshipWorkspacePrefs,
} from '@/lib/relationship';
import { hasArchitectureModel } from '@/lib/architecture/registry';
import { MoiraiMark } from '../brand/MoiraiMark';
import { ComparisonTable } from './ComparisonTable';
import { NodePicker } from './NodePicker';
import { RelationshipDiagram2D } from './RelationshipDiagram2D';
import { RelationshipSpatialLoader } from './RelationshipSpatialLoader';

interface RelationshipExplorerProps {
  catalog: TechCatalog;
}

const MODE_OPTIONS: Array<{ id: RelationshipMode; label: string; title: string }> = [
  { id: 'direct', label: 'Direct', title: 'Direct documented connections only' },
  { id: 'path', label: 'Path', title: 'Ranked shortest connection paths' },
  { id: 'dependencies', label: 'Dependencies', title: 'Upstream and downstream dependency chains' },
  { id: 'shared', label: 'Shared', title: 'Shared neighbors, domains, layers, and sources' },
  { id: 'alternatives', label: 'Alternatives', title: 'Explicit alternatives and layer peers' },
  { id: 'universe', label: 'Universe', title: 'Endpoints framed within the full catalog ring' },
];

const INSPECTION_TABS: Array<{ id: InspectionTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'path', label: 'Connection path' },
  { id: 'technical', label: 'Technical detail' },
  { id: 'compare', label: 'Compare' },
];

function EndpointSummaryCard({
  node,
  slot,
  dependencies,
  returnTo,
  onSelectAsOther,
  onInspectNode,
}: {
  node: TechNode | null;
  slot: 'A' | 'B';
  dependencies: DependencyChain;
  returnTo?: string;
  onSelectAsOther: (nodeId: string) => void;
  onInspectNode: (nodeId: string) => void;
}) {
  if (!node) {
    return (
      <p className="text-[11.5px] text-[#788799] leading-relaxed">
        Choose a technology from the picker above to inspect its documented stack role, dependencies,
        and authoritative sources.
      </p>
    );
  }

  const domain = DOMAINS[node.domain];
  const barColor = slot === 'A' ? 'bg-[#56b6c2]' : 'bg-[#3e9aa6]';
  const architectureSupported = hasArchitectureModel(node.id);

  return (
    <div className="space-y-3.5">
      <div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-[#98a6b8] mb-1">
          <span
            aria-hidden="true"
            className="w-2 h-2 shrink-0"
            style={{ backgroundColor: domain.color }}
          />
          <span className="truncate">{domain.shortLabel}</span>
          <span aria-hidden="true" className="text-[#4a5566]">
            ·
          </span>
          <span className="font-mono tabular-nums">Layer {node.layer}</span>
        </div>
        <button
          type="button"
          onClick={() => onInspectNode(node.id)}
          className="text-left font-display text-[16px] font-semibold text-[#eef4f8] hover:text-[#89d6df] transition-colors leading-snug cursor-pointer"
        >
          {node.name}
        </button>
        <div className="mt-0.5 font-mono text-[9.5px] text-[#667587]">{node.id}</div>
      </div>

      <p className="text-[12px] leading-[1.58] text-[#bcc7d4]">{node.summary}</p>

      {architectureSupported && (
        <Link
          href={`/architecture?node=${encodeURIComponent(node.id)}&returnTo=${encodeURIComponent(
            returnTo ?? '/explore',
          )}`}
          className="w-full h-7 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium bg-[#112429] hover:bg-[#163138] border border-[#28545c] text-[#aee6ed] rounded-[2px] transition-colors"
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>Explore architecture</span>
        </Link>
      )}

      {node.aliases.length > 0 && (
        <div className="text-[10.5px] text-[#7f8e9f] leading-relaxed">
          <span className="text-[#617082]">Aliases: </span>
          {node.aliases.join(' · ')}
        </div>
      )}

      {/* Compact upstream / downstream preview */}
      <div className="pt-3 border-t border-[#1c232f] space-y-2.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-[#7d8b9e]">
              Depends on / uses
            </span>
            <span className="font-mono text-[9.5px] text-[#637184] tabular-nums">
              {dependencies.upstream.filter((d) => d.depth === 1).length}
            </span>
          </div>
          {dependencies.upstream.filter((d) => d.depth === 1).length === 0 ? (
            <p className="text-[11px] text-[#5e6c7f] italic">Not documented</p>
          ) : (
            <ul className="space-y-0.5">
              {dependencies.upstream
                .filter((d) => d.depth === 1)
                .slice(0, 6)
                .map((item) => (
                  <li key={`${item.via.id}-u`}>
                    <button
                      type="button"
                      onClick={() => onSelectAsOther(item.node.id)}
                      className="w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-[2px] text-left text-[11.5px] text-[#c7d1dd] hover:bg-[#141a23] hover:text-[#eef4f8] transition-colors cursor-pointer"
                      title={`Compare with ${item.node.name}`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-1 h-1 shrink-0 ${barColor}`} aria-hidden="true" />
                        <span className="truncate">{item.node.name}</span>
                      </span>
                      <span className="font-mono text-[9px] text-[#6c7b8e] shrink-0">
                        {RELATIONSHIPS[item.via.type].label}
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-[#7d8b9e]">
              Used / required by
            </span>
            <span className="font-mono text-[9.5px] text-[#637184] tabular-nums">
              {dependencies.downstream.filter((d) => d.depth === 1).length}
            </span>
          </div>
          {dependencies.downstream.filter((d) => d.depth === 1).length === 0 ? (
            <p className="text-[11px] text-[#5e6c7f] italic">Not documented</p>
          ) : (
            <ul className="space-y-0.5">
              {dependencies.downstream
                .filter((d) => d.depth === 1)
                .slice(0, 6)
                .map((item) => (
                  <li key={`${item.via.id}-d`}>
                    <button
                      type="button"
                      onClick={() => onSelectAsOther(item.node.id)}
                      className="w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded-[2px] text-left text-[11.5px] text-[#c7d1dd] hover:bg-[#141a23] hover:text-[#eef4f8] transition-colors cursor-pointer"
                      title={`Compare with ${item.node.name}`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-1 h-1 shrink-0 bg-[#d99b38]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.node.name}</span>
                      </span>
                      <span className="font-mono text-[9px] text-[#6c7b8e] shrink-0">
                        {RELATIONSHIPS[item.via.type].inverseLabel}
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </div>

      {/* Authoritative references */}
      {node.sources.length > 0 && (
        <div className="pt-3 border-t border-[#1c232f]">
          <span className="block font-mono text-[9.5px] uppercase tracking-[0.05em] text-[#7d8b9e] mb-1.5">
            Sources
          </span>
          <ul className="space-y-1.5">
            {node.sources.map((src) => (
              <li key={src.url}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-1.5 text-[11px] text-[#b4c0cf] hover:text-[#89d6df] transition-colors"
                >
                  <span className="min-w-0">
                    <span className="block group-hover:underline leading-snug">{src.label}</span>
                    <span className="block text-[9.5px] text-[#667587]">{src.publisher}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#667587] group-hover:text-[#89d6df]" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function RelationshipExplorer({ catalog }: RelationshipExplorerProps) {
  const searchParams = useSearchParams();
  const validNodeIds = useMemo(
    () => new Set(catalog.nodes.map((n) => n.id)),
    [catalog.nodes],
  );
  const adapter = useMemo(() => createGraphAdapter(catalog), [catalog]);

  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<RelationshipWorkspacePrefs>(DEFAULT_RELATIONSHIP_PREFS);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectionTab, setInspectionTab] = useState<InspectionTab>('overview');
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [focusRequestNonce, setFocusRequestNonce] = useState(0);
  const [resetCameraNonce, setResetCameraNonce] = useState(0);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  // Hydrate saved preferences overridden by validated URL params
  useEffect(() => {
    let cancelled = false;
    const saved = loadRelationshipPrefs(validNodeIds);
    const urlOverrides = parseRelationshipParams(searchParams, validNodeIds);
    const merged: RelationshipWorkspacePrefs = {
      ...saved,
      ...urlOverrides,
      selectedPathIndex: 0,
    };

    queueMicrotask(() => {
      if (cancelled) return;
      setPrefs(merged);
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, [searchParams, validNodeIds]);

  // Persist local state and mirror shareable params in address bar without navigation reload
  useEffect(() => {
    if (!hydrated) return;
    saveRelationshipPrefs(prefs);
    const sharePath = buildRelationshipSharePath(prefs.endpointA, prefs.endpointB, prefs.mode);
    if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== sharePath) {
      window.history.replaceState(null, '', sharePath);
    }
  }, [hydrated, prefs]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const analysis = useMemo(
    () => analyzeRelationship(catalog, prefs.endpointA, prefs.endpointB),
    [catalog, prefs.endpointA, prefs.endpointB],
  );

  const clampedPathIndex =
    analysis.paths.length > 0 ? Math.min(prefs.selectedPathIndex, analysis.paths.length - 1) : 0;
  const activePath = analysis.paths[clampedPathIndex] ?? null;

  const layout = useMemo(
    () =>
      computeRelationshipLayout(
        analysis,
        prefs.mode,
        clampedPathIndex,
        prefs.showContextLayer,
        adapter.nodes,
        adapter.records,
      ),
    [analysis, prefs.mode, clampedPathIndex, prefs.showContextLayer, adapter],
  );

  const selectedRecord = useMemo(() => {
    if (selectedEdgeId) {
      const exact = adapter.records.find((r) => r.id === selectedEdgeId);
      if (exact) return exact;
    }
    if (analysis.directRelations.length > 0) return analysis.directRelations[0];
    if (activePath && activePath.steps.length > 0) return activePath.steps[0].record;
    return null;
  }, [selectedEdgeId, adapter.records, analysis.directRelations, activePath]);

  const liveAnnouncement = useMemo(() => {
    const aName = analysis.endpointA?.name ?? 'None';
    const bName = analysis.endpointB?.name ?? 'None';
    return `${aName} compared with ${bName}. Mode: ${prefs.mode}. ${analysis.message}`;
  }, [analysis.endpointA, analysis.endpointB, analysis.message, prefs.mode]);

  const handleSetEndpointA = useCallback((nodeId: string) => {
    setPrefs((prev) => ({ ...prev, endpointA: nodeId, selectedPathIndex: 0 }));
    setSelectedEdgeId(null);
    setFocusedNodeId(nodeId);
  }, []);

  const handleSetEndpointB = useCallback((nodeId: string) => {
    setPrefs((prev) => ({ ...prev, endpointB: nodeId, selectedPathIndex: 0 }));
    setSelectedEdgeId(null);
    setFocusedNodeId(nodeId);
  }, []);

  const handleSwapEndpoints = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      endpointA: prev.endpointB,
      endpointB: prev.endpointA,
      selectedPathIndex: 0,
    }));
    setSelectedEdgeId(null);
  }, []);

  const handleSetMode = useCallback((mode: RelationshipMode) => {
    setPrefs((prev) => ({ ...prev, mode }));
    setSelectedEdgeId(null);
  }, []);

  const handleSetViewMode = useCallback((viewMode: ExplorerViewMode) => {
    if (viewMode === 'spatial') {
      setFallbackNotice(null);
    }
    setPrefs((prev) => ({ ...prev, viewMode }));
  }, []);

  const handleSetProjection = useCallback((projection: CameraProjection) => {
    setPrefs((prev) => ({ ...prev, projection }));
  }, []);

  const handleToggleContext = useCallback(() => {
    setPrefs((prev) => ({ ...prev, showContextLayer: !prev.showContextLayer }));
  }, []);

  const handleToggleInspector = useCallback(() => {
    setPrefs((prev) => ({ ...prev, inspectorOpen: !prev.inspectorOpen }));
  }, []);

  const handleSelectEdge = useCallback((record: RelationshipRecord | null) => {
    if (!record) {
      setSelectedEdgeId(null);
      return;
    }
    setSelectedEdgeId(record.id);
    setInspectionTab('technical');
    setPrefs((prev) => ({ ...prev, inspectorOpen: true }));
  }, []);

  const handleSelectCanvasNode = useCallback((nodeId: string) => {
    setFocusedNodeId(nodeId);
    setFocusRequestNonce((n) => n + 1);
  }, []);

  const handleFallbackTo2D = useCallback((reason: string) => {
    setFallbackNotice(reason);
    setPrefs((prev) => ({ ...prev, viewMode: 'diagram' }));
  }, []);

  const handleReset = useCallback(() => {
    setPrefs({ ...DEFAULT_RELATIONSHIP_PREFS });
    setSelectedEdgeId(null);
    setFocusedNodeId(null);
    setFallbackNotice(null);
    setInspectionTab('overview');
    setResetCameraNonce((n) => n + 1);
  }, []);

  const handleCopyShareLink = useCallback(() => {
    if (typeof window === 'undefined') return;
    const sharePath = buildRelationshipSharePath(prefs.endpointA, prefs.endpointB, prefs.mode);
    const fullUrl = `${window.location.origin}${sharePath}`;
    navigator.clipboard?.writeText(fullUrl).then(() => {
      setCopyStatus('copied');
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopyStatus('idle'), 2000);
    }).catch(() => {
      setCopyStatus('idle');
    });
  }, [prefs.endpointA, prefs.endpointB, prefs.mode]);

  const statusTone =
    analysis.status === 'direct'
      ? 'border-[#28545c] bg-[#0d1c20] text-[#9ae0e8]'
      : analysis.status === 'indirect_directed' || analysis.status === 'indirect_undirected'
        ? 'border-[#5a431d] bg-[#17120a] text-[#f0cf8e]'
        : 'border-[#2a3442] bg-[#0f141c] text-[#a9b7c8]';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh lg:h-dvh w-screen lg:overflow-hidden flex flex-col bg-[#07090d] text-[#e8edf3]">
        <div className="sr-live-region" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Top Instrument Toolbar */}
        <header className="shrink-0 min-h-[44px] flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 lg:py-0 bg-[#0c1016] border-b border-[#1f2733] z-30">
          {/* Left: Back to Atlas + Identity */}
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={
                prefs.endpointA
                  ? `/atlas?node=${encodeURIComponent(prefs.endpointA)}`
                  : '/'
              }
              className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#b0becf] hover:text-[#eef4f8] bg-[#11161e] hover:bg-[#171f2a] border border-[#242e3d] rounded-[2px] transition-colors whitespace-nowrap"
              title="Return to MOIRAI Atlas"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Atlas</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 pl-1 border-l border-[#1f2733]">
              <MoiraiMark size={17} />
              <span className="font-display text-[13px] font-semibold tracking-[0.08em] text-[#e8edf3] whitespace-nowrap">
                RELATIONSHIP EXPLORER
              </span>
            </div>
            <Link
              href={`/observatory?returnTo=${encodeURIComponent(
                buildRelationshipSharePath(prefs.endpointA, prefs.endpointB, prefs.mode),
              )}`}
              className="hidden xl:inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-medium text-[#9ec8f0] hover:text-[#dceeff] bg-[#0f1721] hover:bg-[#162333] border border-[#27405c] rounded-[2px] whitespace-nowrap"
              title="Open Signal & Data-Flow Observatory"
            >
              <Activity className="w-3 h-3 shrink-0" />
              <span>Observatory</span>
            </Link>
          </div>

          {/* Center: Mode selector tabs */}
          <nav
            aria-label="Relationship analysis modes"
            className="order-3 lg:order-2 w-full lg:w-auto overflow-x-auto flex items-center gap-0.5 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
          >
            {MODE_OPTIONS.map((opt) => {
              const active = prefs.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSetMode(opt.id)}
                  aria-pressed={active}
                  title={opt.title}
                  className={`h-6 px-2 text-[11px] font-medium rounded-[1px] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#163138] text-[#aee6ed]'
                      : 'text-[#8493a5] hover:text-[#d5e0ec]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>

          {/* Right: View, Projection, Context, Actions */}
          <div className="order-2 lg:order-3 flex items-center gap-1 shrink-0">
            <div
              role="group"
              aria-label="Visualization renderer"
              className="inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('spatial')}
                aria-pressed={prefs.viewMode === 'spatial'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] transition-colors cursor-pointer ${
                  prefs.viewMode === 'spatial'
                    ? 'bg-[#1a3a42] text-[#b4e8ef]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                Spatial
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('diagram')}
                aria-pressed={prefs.viewMode === 'diagram'}
                className={`h-full px-2 text-[10.5px] font-medium rounded-[1px] transition-colors cursor-pointer ${
                  prefs.viewMode === 'diagram'
                    ? 'bg-[#1a3a42] text-[#b4e8ef]'
                    : 'text-[#7f8e9f] hover:text-[#d5e0ec]'
                }`}
              >
                2D
              </button>
            </div>

            {prefs.viewMode === 'spatial' && (
              <div
                role="group"
                aria-label="Camera projection"
                className="hidden sm:inline-flex items-center h-7 p-0.5 bg-[#080b10] border border-[#1f2733] rounded-[2px]"
              >
                <button
                  type="button"
                  onClick={() => handleSetProjection('perspective')}
                  aria-pressed={prefs.projection === 'perspective'}
                  className={`h-full px-1.5 text-[10px] font-mono rounded-[1px] transition-colors cursor-pointer ${
                    prefs.projection === 'perspective'
                      ? 'bg-[#1d2531] text-[#e8edf3]'
                      : 'text-[#748396] hover:text-[#c7d1dd]'
                  }`}
                >
                  Persp
                </button>
                <button
                  type="button"
                  onClick={() => handleSetProjection('orthographic')}
                  aria-pressed={prefs.projection === 'orthographic'}
                  className={`h-full px-1.5 text-[10px] font-mono rounded-[1px] transition-colors cursor-pointer ${
                    prefs.projection === 'orthographic'
                      ? 'bg-[#1d2531] text-[#e8edf3]'
                      : 'text-[#748396] hover:text-[#c7d1dd]'
                  }`}
                >
                  Ortho
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleContext}
              aria-pressed={prefs.showContextLayer}
              title="Toggle Layer 03 contextual catalog ring"
              className={`h-7 px-2 inline-flex items-center gap-1 text-[10.5px] font-medium border rounded-[2px] transition-colors cursor-pointer ${
                prefs.showContextLayer
                  ? 'bg-[#171d26] border-[#2e3a4b] text-[#e8edf3]'
                  : 'bg-transparent border-[#1f2733] text-[#7c8c9f] hover:text-[#d5e0ec]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span className="hidden md:inline">Context</span>
            </button>

            <button
              type="button"
              onClick={handleSwapEndpoints}
              title="Swap Technology A and Technology B"
              aria-label="Swap Technology A and Technology B"
              className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#89d6df] bg-[#11161e] hover:bg-[#171f2a] border border-[#242e3d] rounded-[2px] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              title="Copy shareable link to this comparison"
              aria-label={copyStatus === 'copied' ? 'Share link copied' : 'Copy share link'}
              className="hidden sm:inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-medium text-[#98a6b8] hover:text-[#e8edf3] bg-[#11161e] hover:bg-[#171f2a] border border-[#242e3d] rounded-[2px] transition-colors cursor-pointer"
            >
              {copyStatus === 'copied' ? (
                <>
                  <Check className="w-3 h-3 text-[#86efac]" />
                  <span className="text-[#86efac]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span className="hidden xl:inline">Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="Reset explorer state"
              aria-label="Reset explorer state"
              className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] hover:bg-[#11161e] rounded-[2px] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              aria-label="Toggle Technology A panel"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] rounded-[2px] cursor-pointer"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              aria-label="Toggle Technology B panel"
              className="hidden lg:flex h-7 w-7 items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] border border-transparent hover:border-[#242e3d] rounded-[2px] cursor-pointer"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main workspace row: Panel A | Central Stage | Panel B */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left Panel: Technology A */}
          {leftOpen && (
            <aside
              aria-label="Technology A panel"
              className="w-full lg:w-[272px] shrink-0 bg-[#0c1016] border-b lg:border-b-0 lg:border-r border-[#1f2733] flex flex-col lg:overflow-hidden"
            >
              <div className="p-3 border-b border-[#1b222e]">
                <NodePicker
                  label="Technology A"
                  slot="A"
                  nodes={catalog.nodes}
                  selectedNode={analysis.endpointA}
                  excludeId={prefs.endpointB}
                  onSelect={handleSetEndpointA}
                />
              </div>
              <div className="flex-1 lg:overflow-y-auto panel-scroll p-3">
                <EndpointSummaryCard
                  node={analysis.endpointA}
                  slot="A"
                  dependencies={analysis.dependenciesA}
                  returnTo={buildRelationshipSharePath(prefs.endpointA, prefs.endpointB, prefs.mode)}
                  onSelectAsOther={handleSetEndpointB}
                  onInspectNode={handleSelectCanvasNode}
                />
              </div>
            </aside>
          )}

          {/* Central Canvas Stage */}
          <main className="flex-1 min-w-0 min-h-[380px] h-[52vh] lg:h-auto relative bg-[#07090d]">
            {/* Compact relationship verdict strip */}
            <div className="absolute top-3 left-3 z-20 max-w-[calc(100%-150px)] pointer-events-none">
              <div
                className={`inline-flex items-center gap-2 px-2.5 py-1 border rounded-[2px] text-[11px] leading-snug ${statusTone}`}
              >
                <span className="truncate">{analysis.message}</span>
              </div>
            </div>

            {prefs.viewMode === 'spatial' ? (
              <RelationshipSpatialLoader
                layout={layout}
                analysis={analysis}
                mode={prefs.mode}
                projection={prefs.projection}
                showContextLayer={prefs.showContextLayer}
                selectedEdgeId={selectedEdgeId}
                focusedNodeId={focusedNodeId}
                focusRequestNonce={focusRequestNonce}
                resetCameraNonce={resetCameraNonce}
                onSelectEdge={handleSelectEdge}
                onSelectNode={handleSelectCanvasNode}
                onFallbackTo2D={handleFallbackTo2D}
              />
            ) : (
              <RelationshipDiagram2D
                layout={layout}
                analysis={analysis}
                mode={prefs.mode}
                showContextLayer={prefs.showContextLayer}
                selectedEdgeId={selectedEdgeId}
                focusedNodeId={focusedNodeId}
                onSelectEdge={handleSelectEdge}
                onSelectNode={handleSelectCanvasNode}
                notice={fallbackNotice}
              />
            )}
          </main>

          {/* Right Panel: Technology B */}
          {rightOpen && (
            <aside
              aria-label="Technology B panel"
              className="w-full lg:w-[272px] shrink-0 bg-[#0c1016] border-t lg:border-t-0 lg:border-l border-[#1f2733] flex flex-col lg:overflow-hidden"
            >
              <div className="p-3 border-b border-[#1b222e]">
                <NodePicker
                  label="Technology B"
                  slot="B"
                  nodes={catalog.nodes}
                  selectedNode={analysis.endpointB}
                  excludeId={prefs.endpointA}
                  onSelect={handleSetEndpointB}
                />
              </div>
              <div className="flex-1 lg:overflow-y-auto panel-scroll p-3">
                <EndpointSummaryCard
                  node={analysis.endpointB}
                  slot="B"
                  dependencies={analysis.dependenciesB}
                  returnTo={buildRelationshipSharePath(prefs.endpointA, prefs.endpointB, prefs.mode)}
                  onSelectAsOther={handleSetEndpointA}
                  onInspectNode={handleSelectCanvasNode}
                />
              </div>
            </aside>
          )}
        </div>

        {/* Bottom Expandable Inspection Panel */}
        <section
          aria-label="Relationship inspection panel"
          className="shrink-0 bg-[#0c1016] border-t border-[#1f2733] flex flex-col"
        >
          <div className="h-9 px-3 flex items-center justify-between gap-2 border-b border-[#19202b]">
            <div className="flex items-center gap-0.5 overflow-x-auto">
              {INSPECTION_TABS.map((tab) => {
                const active = inspectionTab === tab.id && prefs.inspectorOpen;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setInspectionTab(tab.id);
                      if (!prefs.inspectorOpen) {
                        setPrefs((prev) => ({ ...prev, inspectorOpen: true }));
                      }
                    }}
                    aria-pressed={active}
                    className={`h-7 px-2.5 text-[11px] font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#16282e] text-[#aee6ed]'
                        : 'text-[#8493a5] hover:text-[#dce5ef]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleInspector}
              aria-expanded={prefs.inspectorOpen}
              className="inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-mono text-[#8493a5] hover:text-[#e8edf3] cursor-pointer whitespace-nowrap"
            >
              <span>{prefs.inspectorOpen ? 'Collapse' : 'Inspect'}</span>
              {prefs.inspectorOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {prefs.inspectorOpen && (
            <motion.div
              key={inspectionTab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
              className="max-h-[250px] overflow-y-auto panel-scroll p-3.5"
            >
              {inspectionTab === 'overview' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12px]">
                  <div className="space-y-1.5">
                    <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]">
                      Connection summary
                    </div>
                    <p className="text-[#dce5ef] leading-relaxed">{analysis.message}</p>
                    <p className="text-[11px] text-[#8392a5] font-mono tabular-nums">
                      Layer separation: {analysis.sharedContext.layerDelta}{' '}
                      {analysis.sharedContext.layerDelta === 1 ? 'layer' : 'layers'} ·{' '}
                      {analysis.sharedContext.sameDomain ? 'Same domain' : 'Cross-domain'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]">
                      Shared context
                    </div>
                    {analysis.sharedContext.sharedNeighbors.length > 0 ? (
                      <ul className="space-y-1">
                        {analysis.sharedContext.sharedNeighbors.slice(0, 4).map((entry) => (
                          <li
                            key={entry.node.id}
                            className="flex items-center justify-between gap-2 text-[11.5px] text-[#cfd8e3]"
                          >
                            <span className="truncate">{entry.node.name}</span>
                            <span className="font-mono text-[9.5px] text-[#d99b38] shrink-0">
                              {entry.role.replace('_', ' ')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11.5px] text-[#6d7c8f]">
                        No direct shared neighbors documented.
                      </p>
                    )}
                    {analysis.sharedContext.sharedPublishers.length > 0 && (
                      <p className="text-[10.5px] text-[#8997a8]">
                        Shared publishers: {analysis.sharedContext.sharedPublishers.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]">
                      {analysis.status === 'none'
                        ? 'Nearby documented peers'
                        : 'Alternatives note'}
                    </div>
                    {analysis.status === 'none' ? (
                      <div className="space-y-1 text-[11px] text-[#98a6b8]">
                        <p>{NO_DOCUMENTED_RELATIONSHIP_MESSAGE}</p>
                        {analysis.relatedWhenNone.aroundA.length > 0 && (
                          <p>
                            Near A:{' '}
                            {analysis.relatedWhenNone.aroundA
                              .slice(0, 3)
                              .map((n) => n.name)
                              .join(', ')}
                          </p>
                        )}
                        {analysis.relatedWhenNone.aroundB.length > 0 && (
                          <p>
                            Near B:{' '}
                            {analysis.relatedWhenNone.aroundB
                              .slice(0, 3)
                              .map((n) => n.name)
                              .join(', ')}
                          </p>
                        )}
                      </div>
                    ) : analysis.alternatives.length > 0 ? (
                      <ul className="space-y-1">
                        {analysis.alternatives.slice(0, 4).map((alt) => (
                          <li
                            key={alt.node.id}
                            className="flex items-center justify-between gap-2 text-[11.5px] text-[#cfd8e3]"
                          >
                            <span className="truncate">{alt.node.name}</span>
                            <span className="font-mono text-[9px] text-[#7e8d9f] shrink-0">
                              {alt.basis === 'explicit_edge' ? 'explicit alt' : 'layer peer'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11.5px] text-[#6d7c8f]">
                        No alternative technologies documented in the same domain and layer.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {inspectionTab === 'path' && (
                <div className="space-y-3">
                  {analysis.paths.length === 0 ? (
                    <p className="text-[12px] text-[#98a6b8]">{analysis.message}</p>
                  ) : (
                    <>
                      {/* Ranked path selector */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {analysis.paths.map((path, idx) => {
                          const active = idx === clampedPathIndex;
                          return (
                            <button
                              key={path.id}
                              type="button"
                              onClick={() =>
                                setPrefs((prev) => ({ ...prev, selectedPathIndex: idx }))
                              }
                              aria-pressed={active}
                              className={`px-2 py-1 text-[10.5px] font-mono border rounded-[2px] transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#211a0e] border-[#d99b38] text-[#f0cf8e]'
                                  : 'bg-[#090d13] border-[#212936] text-[#8f9eb0] hover:text-[#dce5ef]'
                              }`}
                            >
                              Path {idx + 1} · {path.hopCount}{' '}
                              {path.hopCount === 1 ? 'hop' : 'hops'} · {path.traversalKind}
                            </button>
                          );
                        })}
                      </div>

                      {activePath && (
                        <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {activePath.steps.map((step, idx) => {
                            const rel = RELATIONSHIPS[step.record.type];
                            const isSelected = selectedEdgeId === step.record.id;
                            return (
                              <li key={`${step.record.id}-${idx}`}>
                                <button
                                  type="button"
                                  onClick={() => handleSelectEdge(step.record)}
                                  className={`w-full h-full text-left p-2.5 border rounded-[2px] transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#0e1e23] border-[#56b6c2]'
                                      : 'bg-[#090d13] border-[#1f2733] hover:border-[#344256]'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#e8b35a] mb-1">
                                    <span className="text-[#7c8c9f] tabular-nums">{idx + 1}.</span>
                                    {step.direction === 'forward' ? (
                                      <ArrowRight className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <ArrowLeft className="w-3 h-3 shrink-0" />
                                    )}
                                    <span>
                                      {step.direction === 'forward' ? rel.label : rel.inverseLabel}
                                    </span>
                                  </div>
                                  <div className="text-[12px] font-medium text-[#e8edf3] mb-1">
                                    {step.from.name} → {step.to.name}
                                  </div>
                                  <p className="text-[11px] leading-relaxed text-[#9aa8ba]">
                                    {step.record.explanation}
                                  </p>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </>
                  )}
                </div>
              )}

              {inspectionTab === 'technical' && (
                <div>
                  {selectedRecord ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
                      <div className="space-y-2">
                        <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#7c8c9f]">
                          Selected connection
                        </div>
                        <div className="text-[13px] font-medium text-[#eef4f8]">
                          {selectedRecord.sourceNode.name}{' '}
                          <span className="mx-1 font-mono text-[11px] text-[#89d6df]">
                            {RELATIONSHIPS[selectedRecord.type].label}
                          </span>{' '}
                          {selectedRecord.targetNode.name}
                        </div>
                        <p className="text-[#bcc7d4] leading-relaxed">
                          {selectedRecord.explanation}
                        </p>
                      </div>

                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11.5px]">
                        <div>
                          <dt className="font-mono text-[9.5px] uppercase text-[#758497]">
                            Directionality
                          </dt>
                          <dd className="text-[#dce5ef] capitalize">
                            {selectedRecord.directionality}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[9.5px] uppercase text-[#758497]">
                            Verification
                          </dt>
                          <dd className="text-[#dce5ef] capitalize">
                            {selectedRecord.verificationStatus}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[9.5px] uppercase text-[#758497]">
                            Applicability
                          </dt>
                          <dd className="text-[#b5c2d1] italic">
                            {selectedRecord.applicability}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[9.5px] uppercase text-[#758497]">
                            Reference
                          </dt>
                          <dd>
                            {selectedRecord.reference ? (
                              <a
                                href={selectedRecord.reference.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#89d6df] hover:underline"
                              >
                                <span className="truncate">{selectedRecord.reference.publisher}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-[#5e6c7f] italic">Not documented</span>
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <p className="text-[12px] text-[#7f8e9f]">
                      Click any connection in the 3D scene or 2D schematic to inspect its semantic
                      meaning, directionality, applicability, and source reference.
                    </p>
                  )}
                </div>
              )}

              {inspectionTab === 'compare' && (
                <ComparisonTable
                  endpointA={analysis.endpointA}
                  endpointB={analysis.endpointB}
                  rows={analysis.comparisonRows}
                />
              )}
            </motion.div>
          )}
        </section>
      </div>
    </MotionConfig>
  );
}
