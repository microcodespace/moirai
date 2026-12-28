'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useOnViewportChange,
  useReactFlow,
  useViewport,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
  type Viewport,
} from '@xyflow/react';
import {
  ArrowLeft,
  ExternalLink,
  Map as MapIcon,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react';
import {
  DOMAINS,
  RELATIONSHIPS,
  chooseEdgeHandles,
  type DomainId,
  type FocusLayoutResult,
  type FocusSubgraph,
  type GraphLayoutResult,
  type NeighborHighlight,
  type PathResult,
  type TechEdge,
  type TechNode,
} from '@/lib/graph';
import { DomainBandNode, type DomainBandFlowNode } from './DomainBandNode';
import { RelationEdge, type RelationFlowEdge } from './RelationEdge';
import { TechNodeCard, type TechFlowNode, type TechNodeData, type ZoomTier } from './TechNodeCard';
import {
  TOKENS,
  getMotionDurationMs,
  queryPrefersReducedMotion,
} from '@/lib/design-tokens';

export interface FocusRequest {
  nodeId: string;
  nonce: number;
}

export type MapMode = 'atlas' | 'focus';

interface TechnologyMapProps {
  mode: MapMode;
  layout: GraphLayoutResult;
  focusLayout: FocusLayoutResult;
  focusSubgraph: FocusSubgraph;
  visibleNodes: TechNode[];
  visibleEdges: TechEdge[];
  allNodes: TechNode[];
  activeDomains: DomainId[];
  selectedNodeId: string | null;
  neighbors: NeighborHighlight;
  pathResult: PathResult | null;
  pathStartId: string | null;
  pathTargetId: string | null;
  showMinimap: boolean;
  showEdgeLabels: boolean;
  focusRequest: FocusRequest | null;
  fitViewNonce: number;
  onSelectNode: (nodeId: string | null, shiftKey: boolean) => void;
  onExpandFocusNode: (nodeId: string) => void;
  onCollapseFocusNode: (nodeId: string) => void;
  onExitFocusMode: () => void;
  onToggleMinimap: () => void;
  onToggleEdgeLabels: () => void;
  onResetView: () => void;
}

const NODE_TYPES: NodeTypes = {
  tech: TechNodeCard,
  domainBand: DomainBandNode,
};

const EDGE_TYPES: EdgeTypes = {
  relation: RelationEdge,
};

function prefersReducedMotion(): boolean {
  return queryPrefersReducedMotion();
}

function zoomToTier(zoom: number): ZoomTier {
  if (zoom < 0.62) return 'overview';
  if (zoom < 1.15) return 'standard';
  return 'detail';
}

function ZoomReadout() {
  const { zoom } = useViewport();
  const pct = Math.round(zoom * 100);
  return (
    <span
      className="hidden md:inline-flex items-center px-2 h-8 font-mono text-[10.5px] text-[#8d98a8] tabular-nums select-none"
      aria-label={`Current zoom ${pct} percent`}
    >
      {pct}%
    </span>
  );
}

function TechnologyMapInner({
  mode,
  layout,
  focusLayout,
  focusSubgraph,
  visibleNodes,
  visibleEdges,
  allNodes,
  activeDomains,
  selectedNodeId,
  neighbors,
  pathResult,
  pathStartId,
  pathTargetId,
  showMinimap,
  showEdgeLabels,
  focusRequest,
  fitViewNonce,
  onSelectNode,
  onExpandFocusNode,
  onCollapseFocusNode,
  onExitFocusMode,
  onToggleMinimap,
  onToggleEdgeLabels,
  onResetView,
}: TechnologyMapProps) {
  const { fitView, getViewport, setCenter, setViewport, zoomIn, zoomOut } = useReactFlow();
  const hasFittedRef = useRef(false);
  const prevModeRef = useRef<MapMode>(mode);
  const atlasViewportRef = useRef<Viewport | null>(null);
  const focusViewportRef = useRef<Viewport | null>(null);
  const [inspectedEdgeId, setInspectedEdgeId] = useState<string | null>(null);
  const [zoomTier, setZoomTier] = useState<ZoomTier>('standard');

  useOnViewportChange({
    onChange: (vp) => {
      const next = zoomToTier(vp.zoom);
      setZoomTier((prev) => (prev === next ? prev : next));
    },
  });

  const nodeById = useMemo(() => {
    const map = new Map<string, TechNode>();
    for (const node of allNodes) map.set(node.id, node);
    return map;
  }, [allNodes]);

  const activeNodeList = mode === 'focus' ? focusSubgraph.nodes : visibleNodes;
  const activeEdgeList = mode === 'focus' ? focusSubgraph.edges : visibleEdges;

  const visibleNodeIdSet = useMemo(
    () => new Set(activeNodeList.map((n) => n.id)),
    [activeNodeList],
  );

  const activeDomainSet = useMemo(() => new Set(activeDomains), [activeDomains]);

  const degreeMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const edge of activeEdgeList) {
      counts.set(edge.source, (counts.get(edge.source) ?? 0) + 1);
      counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
    }
    return counts;
  }, [activeEdgeList]);

  const hasActivePath =
    mode === 'atlas' && Boolean(pathResult && pathResult.found && pathResult.nodeIds.length > 0);

  const pathNodeIdSet = useMemo(
    () => new Set(hasActivePath && pathResult ? pathResult.nodeIds : []),
    [hasActivePath, pathResult],
  );

  const pathEdgeMap = useMemo(() => {
    const map = new Map<string, { direction: 'forward' | 'reverse'; stepNumber: number }>();
    if (hasActivePath && pathResult) {
      pathResult.steps.forEach((step, idx) => {
        map.set(step.edge.id, { direction: step.direction, stepNumber: idx + 1 });
      });
    }
    return map;
  }, [hasActivePath, pathResult]);

  const hasFocusDimming =
    mode === 'atlas' &&
    (hasActivePath || (selectedNodeId !== null && visibleNodeIdSet.has(selectedNodeId)));

  // Active box coordinates used by deterministic handle routing
  const positionLookup = useMemo(() => {
    const map = new Map<string, { x: number; y: number; width: number; height: number }>();
    if (mode === 'focus') {
      for (const item of focusLayout.nodes) {
        map.set(item.node.id, {
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
        });
      }
    } else {
      for (const item of layout.nodes) {
        map.set(item.node.id, {
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
        });
      }
    }
    return map;
  }, [mode, focusLayout.nodes, layout.nodes]);

  // Detect reciprocal parallel edges so they curve apart symmetrically
  const parallelOffsetMap = useMemo(() => {
    const map = new Map<string, number>();
    const edgeByKey = new Map<string, TechEdge[]>();
    for (const edge of activeEdgeList) {
      const a = edge.source < edge.target ? edge.source : edge.target;
      const b = edge.source < edge.target ? edge.target : edge.source;
      const pairKey = `${a}::${b}`;
      const list = edgeByKey.get(pairKey);
      if (list) list.push(edge);
      else edgeByKey.set(pairKey, [edge]);
    }
    for (const group of edgeByKey.values()) {
      if (group.length === 1) {
        map.set(group[0].id, 0);
      } else {
        const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
        const mid = (sorted.length - 1) / 2;
        sorted.forEach((edge, idx) => {
          map.set(edge.id, idx - mid);
        });
      }
    }
    return map;
  }, [activeEdgeList]);

  const flowNodes = useMemo(() => {
    if (mode === 'focus') {
      return focusLayout.nodes.map<TechFlowNode>((item) => {
        const id = item.node.id;
        const isSelected = id === selectedNodeId;
        return {
          id,
          type: 'tech',
          position: { x: item.x, y: item.y },
          draggable: false,
          selectable: true,
          zIndex: isSelected ? 30 : item.isAnchor ? 25 : item.isExpanded ? 15 : 5,
          data: {
            tech: item.node,
            zoomTier,
            isSelected,
            isNeighbor: !isSelected && !item.isAnchor,
            isDimmed: false,
            isPathMember: false,
            pathRole: null,
            pathStepIndex: null,
            degree: degreeMap.get(id) ?? 0,
            isFocusMode: true,
            isFocusAnchor: item.isAnchor,
            isFocusExpanded: item.isExpanded,
            hiddenEdgeCount: item.hiddenEdgeCount,
            onExpandFocus: onExpandFocusNode,
            onCollapseFocus: onCollapseFocusNode,
          },
        };
      });
    }

    const nodeCountByDomain = new Map<DomainId, number>();
    for (const node of visibleNodes) {
      nodeCountByDomain.set(node.domain, (nodeCountByDomain.get(node.domain) ?? 0) + 1);
    }

    const bands: DomainBandFlowNode[] = layout.bands
      .filter((band) => activeDomainSet.has(band.domain.id))
      .map((band) => ({
        id: `band-${band.domain.id}`,
        type: 'domainBand',
        position: { x: band.x, y: band.y },
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -10,
        data: {
          domain: band.domain,
          width: band.width,
          height: band.height,
          nodeCount: nodeCountByDomain.get(band.domain.id) ?? 0,
        },
      }));

    const cards: TechFlowNode[] = layout.nodes
      .filter((item) => visibleNodeIdSet.has(item.node.id))
      .map((item) => {
        const id = item.node.id;
        const isSelected = id === selectedNodeId;
        const isPathMember = pathNodeIdSet.has(id);
        const isNeighbor = !hasActivePath && neighbors.nodeIds.has(id) && !isSelected;

        let pathRole: 'start' | 'target' | 'intermediate' | null = null;
        let pathStepIndex: number | null = null;

        if (id === pathStartId) {
          pathRole = 'start';
        } else if (id === pathTargetId) {
          pathRole = 'target';
        } else if (isPathMember && pathResult) {
          pathRole = 'intermediate';
          const idx = pathResult.nodeIds.indexOf(id);
          pathStepIndex = idx >= 0 ? idx : null;
        }

        const isDimmed = hasActivePath
          ? !isPathMember && id !== pathStartId && id !== pathTargetId
          : hasFocusDimming
            ? !neighbors.nodeIds.has(id)
            : false;

        return {
          id,
          type: 'tech',
          position: { x: item.x, y: item.y },
          draggable: false,
          selectable: true,
          zIndex: isSelected ? 30 : isPathMember ? 20 : isNeighbor ? 10 : 1,
          data: {
            tech: item.node,
            zoomTier,
            isSelected,
            isNeighbor,
            isDimmed,
            isPathMember: isPathMember || id === pathStartId || id === pathTargetId,
            pathRole,
            pathStepIndex,
            degree: degreeMap.get(id) ?? 0,
            isFocusMode: false,
            isFocusAnchor: false,
            isFocusExpanded: false,
            hiddenEdgeCount: 0,
          },
        };
      });

    return [...bands, ...cards];
  }, [
    mode,
    focusLayout.nodes,
    layout,
    activeDomainSet,
    visibleNodes,
    visibleNodeIdSet,
    selectedNodeId,
    neighbors.nodeIds,
    hasActivePath,
    hasFocusDimming,
    pathNodeIdSet,
    pathStartId,
    pathTargetId,
    pathResult,
    degreeMap,
    zoomTier,
    onExpandFocusNode,
    onCollapseFocusNode,
  ]);

  const flowEdges = useMemo<RelationFlowEdge[]>(() => {
    return activeEdgeList.map((edge) => {
      const sourceBox = positionLookup.get(edge.source);
      const targetBox = positionLookup.get(edge.target);
      const handles =
        sourceBox && targetBox
          ? chooseEdgeHandles(sourceBox, targetBox)
          : { sourceHandle: 'right-source' as const, targetHandle: 'left-target' as const };

      const pathMeta = pathEdgeMap.get(edge.id);
      const isPathEdge = Boolean(pathMeta);
      const isHighlighted =
        mode === 'atlas' && !hasActivePath && neighbors.edgeIds.has(edge.id);
      const isInspected = inspectedEdgeId === edge.id;
      const isDimmed =
        mode === 'atlas' &&
        (hasActivePath ? !isPathEdge : hasFocusDimming ? !isHighlighted && !isInspected : false);

      const sourceNode = nodeById.get(edge.source);
      const domainColor = sourceNode ? DOMAINS[sourceNode.domain].color : '#6b7788';

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: handles.sourceHandle,
        targetHandle: handles.targetHandle,
        type: 'relation',
        zIndex: isPathEdge ? 25 : isInspected ? 22 : isHighlighted ? 12 : 0,
        data: {
          relType: edge.type,
          explanation: edge.explanation,
          isHighlighted,
          isPathEdge,
          isFocusMode: mode === 'focus',
          isInspected,
          pathDirection: pathMeta?.direction,
          pathStepNumber: pathMeta?.stepNumber,
          isDimmed,
          showLabel: showEdgeLabels,
          domainColor,
          parallelOffset: parallelOffsetMap.get(edge.id) ?? 0,
          onInspectEdge: setInspectedEdgeId,
        },
      };
    });
  }, [
    activeEdgeList,
    positionLookup,
    pathEdgeMap,
    mode,
    hasActivePath,
    hasFocusDimming,
    neighbors.edgeIds,
    inspectedEdgeId,
    nodeById,
    showEdgeLabels,
    parallelOffsetMap,
  ]);

  // Initial fit on mount only
  useEffect(() => {
    if (hasFittedRef.current) return;
    hasFittedRef.current = true;
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.08, duration: 0 });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [fitView]);

  // Preserve viewport when switching between Atlas and Focus mode
  useEffect(() => {
    if (prevModeRef.current === mode) return;
    const prevMode = prevModeRef.current;
    prevModeRef.current = mode;

    // Capture exact viewport synchronously before React Flow adjusts view
    const currentViewport = getViewport();
    if (prevMode === 'atlas' && mode === 'focus') {
      atlasViewportRef.current = currentViewport;
    } else if (prevMode === 'focus' && mode === 'atlas') {
      focusViewportRef.current = currentViewport;
    }

    const timer = window.setTimeout(() => {
      const duration = getMotionDurationMs(TOKENS.motion.panelMs, prefersReducedMotion());
      if (mode === 'focus') {
        void fitView({ padding: 0.2, duration, maxZoom: 1.05 });
      } else if (prevMode === 'focus' && atlasViewportRef.current) {
        void setViewport(atlasViewportRef.current, { duration });
      }
    }, 30);

    return () => window.clearTimeout(timer);
  }, [mode, fitView, getViewport, setViewport]);

  // Save current viewport continuously on pan/zoom stop
  const handleMoveEnd = useCallback(
    (_event: unknown, viewport: Viewport) => {
      if (mode === 'atlas') {
        atlasViewportRef.current = viewport;
      } else {
        focusViewportRef.current = viewport;
      }
    },
    [mode],
  );

  // Capture atlas viewport before focus mode replaces nodes
  const captureCurrentViewport = useCallback(() => {
    const current = getViewport();
    if (mode === 'atlas') {
      atlasViewportRef.current = current;
    } else {
      focusViewportRef.current = current;
    }
  }, [getViewport, mode]);

  // Explicit fit-view trigger (toolbar button or keyboard 'F')
  useEffect(() => {
    if (fitViewNonce === 0) return;
    void fitView({
      padding: mode === 'focus' ? 0.2 : 0.09,
      duration: getMotionDurationMs(TOKENS.motion.framingMs, prefersReducedMotion()),
      maxZoom: mode === 'focus' ? 1.1 : 1.5,
    });
  }, [fitViewNonce, mode, fitView]);

  // Center viewport when a search result or sidebar node is focused
  useEffect(() => {
    if (!focusRequest) return;
    const pos = positionLookup.get(focusRequest.nodeId);
    if (!pos) return;
    void setCenter(pos.x + pos.width / 2, pos.y + pos.height / 2, {
      zoom: 1.05,
      duration: getMotionDurationMs(TOKENS.motion.framingMs, prefersReducedMotion()),
    });
  }, [focusRequest, positionLookup, setCenter]);

  const handleNodeClick: NodeMouseHandler = useCallback(
    (event, node) => {
      if (node.type !== 'tech') return;
      captureCurrentViewport();
      setInspectedEdgeId(null);
      onSelectNode(node.id, event.shiftKey);
    },
    [captureCurrentViewport, onSelectNode],
  );

  const handlePaneClick = useCallback(() => {
    setInspectedEdgeId(null);
    onSelectNode(null, false);
  }, [onSelectNode]);

  const handleFitView = useCallback(() => {
    void fitView({
      padding: mode === 'focus' ? 0.2 : 0.09,
      duration: getMotionDurationMs(TOKENS.motion.framingMs, prefersReducedMotion()),
      maxZoom: mode === 'focus' ? 1.1 : 1.5,
    });
  }, [fitView, mode]);

  const handleZoomIn = useCallback(() => {
    void zoomIn({ duration: getMotionDurationMs(TOKENS.motion.controlMs, prefersReducedMotion()) });
  }, [zoomIn]);

  const handleZoomOut = useCallback(() => {
    void zoomOut({ duration: getMotionDurationMs(TOKENS.motion.controlMs, prefersReducedMotion()) });
  }, [zoomOut]);

  const inspectedEdge = useMemo(
    () => (inspectedEdgeId ? activeEdgeList.find((e) => e.id === inspectedEdgeId) ?? null : null),
    [activeEdgeList, inspectedEdgeId],
  );

  const inspectedSource = inspectedEdge ? nodeById.get(inspectedEdge.source) : undefined;
  const inspectedTarget = inspectedEdge ? nodeById.get(inspectedEdge.target) : undefined;

  return (
    <div
      className="relative w-full h-full bg-[#090b0e]"
      aria-label={mode === 'focus' ? 'Focused relationship map' : 'Interactive technology graph'}
    >
      {/* Shared SVG marker definitions for directional arrows */}
      <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
        <defs>
          <marker
            id="moirai-arrow-muted"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.4 L 8.5 5 L 0 8.6 z" fill={TOKENS.color.edgeMuted} />
          </marker>
          <marker
            id="moirai-arrow-active"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.4 L 8.5 5 L 0 8.6 z" fill={TOKENS.color.edgeActive} />
          </marker>
          <marker
            id="moirai-arrow-crimson"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill={TOKENS.color.accentText} />
          </marker>
        </defs>
      </svg>

      {/* Focused exploration mode banner */}
      {mode === 'focus' && focusSubgraph.anchor && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3 py-1.5 bg-[#12161e]/95 border border-[#be123c]/60 rounded-[2px] max-w-[92%]"
          role="region"
          aria-label="Focused exploration mode"
        >
          <span className="text-[11.5px] font-medium text-[#f0f3f7] truncate">
            Focus: {focusSubgraph.anchor.name}
          </span>
          <span className="hidden sm:inline font-mono text-[10.5px] text-[#8d98a8] tabular-nums whitespace-nowrap">
            {focusSubgraph.nodes.length} nodes · {focusSubgraph.edges.length} links
          </span>
          <button
            type="button"
            onClick={onExitFocusMode}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#fda4af] hover:text-white bg-[#241219] hover:bg-[#be123c] border border-[#5a2936] rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Full atlas</span>
          </button>
        </div>
      )}

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        onMoveEnd={handleMoveEnd}
        minZoom={0.18}
        maxZoom={2.2}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={true}
        proOptions={{ hideAttribution: false }}
        panOnScroll={false}
        zoomOnPinch={true}
        panOnDrag={true}
      >
        <Background
          variant={BackgroundVariant.Lines}
          gap={48}
          lineWidth={0.5}
          color={mode === 'focus' ? '#191f2a' : '#151a22'}
        />

        {showMinimap && mode === 'atlas' && (
          <MiniMap
            position="bottom-right"
            pannable
            zoomable
            className="hidden sm:block !mb-3 !mr-3"
            maskColor="rgba(9, 11, 14, 0.78)"
            nodeColor={(node) => {
              if (node.type === 'domainBand') return 'transparent';
              const d = node.data as TechNodeData | undefined;
              if (!d?.tech) return '#3a4354';
              if (d.isSelected || d.isPathMember) return TOKENS.color.accentBright;
              return DOMAINS[d.tech.domain].color;
            }}
            nodeStrokeWidth={0}
          />
        )}
      </ReactFlow>

      {/* Interactive edge explanation readout (click/hover any edge) */}
      {inspectedEdge && inspectedSource && inspectedTarget && (
        <div
          className="absolute bottom-14 sm:bottom-3 left-3 sm:left-1/2 sm:-translate-x-1/2 z-20 w-[calc(100%-24px)] sm:w-auto sm:max-w-md px-3.5 py-2.5 bg-[#11151d]/95 border border-[#323d4e] rounded-[2px]"
          role="region"
          aria-label="Selected relationship details"
        >
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="text-[11.5px] text-[#f0f3f7] font-medium leading-snug">
              <span>{inspectedSource.name}</span>
              <span className="mx-1.5 font-mono text-[10.5px] text-[#fda4af]">
                → {RELATIONSHIPS[inspectedEdge.type].label} →
              </span>
              <span>{inspectedTarget.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setInspectedEdgeId(null)}
              aria-label="Dismiss relationship readout"
              className="text-[#7f8a9a] hover:text-[#e6eaf0] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-[#a8b2c0] mb-1.5">
            {inspectedEdge.explanation}
          </p>
          {inspectedSource.sources[0] && (
            <a
              href={inspectedSource.sources[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10.5px] text-[#fda4af] hover:underline"
            >
              <span>Source: {inspectedSource.sources[0].label}</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      )}

      {/* Bottom-left compact map instrument controls */}
      <div
        className="absolute bottom-3 left-3 z-10 flex items-center bg-[#10141a]/95 border border-[#232a35] rounded-[2px] divide-x divide-[#232a35]"
        role="toolbar"
        aria-label="Map viewport controls"
      >
        <button
          type="button"
          onClick={handleZoomIn}
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <ZoomReadout />
        <button
          type="button"
          onClick={handleFitView}
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer"
          aria-label="Fit map to view"
          title="Fit to view (F)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        {mode === 'atlas' && (
          <>
            <button
              type="button"
              onClick={onToggleEdgeLabels}
              aria-pressed={showEdgeLabels}
              className={`h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center transition-colors cursor-pointer ${
                showEdgeLabels
                  ? 'bg-[#211118] text-[#fb7185]'
                  : 'text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029]'
              }`}
              aria-label="Toggle edge relationship labels"
              title="Toggle relationship labels"
            >
              <Tag className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMinimap}
              aria-pressed={showMinimap}
              className={`hidden sm:flex h-8 w-8 items-center justify-center transition-colors cursor-pointer ${
                showMinimap
                  ? 'bg-[#211118] text-[#fb7185]'
                  : 'text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029]'
              }`}
              aria-label="Toggle minimap"
              title="Toggle minimap"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onResetView}
          className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer"
          aria-label="Reset view and filters"
          title="Reset view & filters (R)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Empty canvas state when all domains are deselected in atlas mode */}
      {mode === 'atlas' && visibleNodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-sm px-5 py-4 bg-[#10141a] border border-[#2a3342] rounded-[2px] text-center">
            <p className="text-sm font-medium text-[#e6eaf0] mb-1">No domains visible</p>
            <p className="text-xs text-[#949ead] mb-3">
              Enable at least one technology domain from the sidebar to display nodes on the map.
            </p>
            <button
              type="button"
              onClick={onResetView}
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#be123c] hover:bg-[#e11d48] rounded-[2px] transition-colors cursor-pointer"
            >
              Restore all domains
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function TechnologyMap(props: TechnologyMapProps) {
  return (
    <ReactFlowProvider>
      <TechnologyMapInner {...props} />
    </ReactFlowProvider>
  );
}
