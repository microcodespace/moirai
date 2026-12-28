'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { DOMAINS, RELATIONSHIPS } from '@/lib/graph';
import type {
  RelationshipAnalysis,
  RelationshipLayoutEdge,
  RelationshipLayoutNode,
  RelationshipLayoutResult,
  RelationshipMode,
  RelationshipRecord,
} from '@/lib/relationship';
import { RelationshipLegend } from './RelationshipLegend';

interface RelationshipDiagram2DProps {
  layout: RelationshipLayoutResult;
  analysis: RelationshipAnalysis;
  mode: RelationshipMode;
  showContextLayer: boolean;
  selectedEdgeId: string | null;
  focusedNodeId: string | null;
  onSelectEdge: (record: RelationshipRecord | null) => void;
  onSelectNode: (nodeId: string) => void;
  notice?: string | null;
}

function getEdgeStroke(
  edge: RelationshipLayoutEdge,
  isSelected: boolean,
  isHovered: boolean,
): { stroke: string; width: number; opacity: number; dasharray?: string } {
  const meta = RELATIONSHIPS[edge.record.type];
  if (isSelected) {
    return {
      stroke: '#89d6df',
      width: 2.6,
      opacity: 1,
      dasharray: meta.strokeDasharray,
    };
  }
  if (isHovered) {
    return {
      stroke: '#e8edf3',
      width: 2.2,
      opacity: 0.95,
      dasharray: meta.strokeDasharray,
    };
  }

  switch (edge.category) {
    case 'active_path':
      return {
        stroke: '#e8b35a',
        width: 2.1,
        opacity: 0.95,
        dasharray: meta.strokeDasharray,
      };
    case 'direct':
      return {
        stroke: '#56b6c2',
        width: 2.2,
        opacity: 0.96,
        dasharray: meta.strokeDasharray,
      };
    case 'dependency':
      return {
        stroke: '#d99b38',
        width: 1.5,
        opacity: 0.85,
        dasharray: meta.strokeDasharray,
      };
    case 'shared':
      return {
        stroke: '#d99b38',
        width: 1.4,
        opacity: 0.82,
        dasharray: meta.strokeDasharray ?? '4 3',
      };
    case 'alternative':
      return {
        stroke: '#8896a8',
        width: 1.4,
        opacity: 0.78,
        dasharray: meta.strokeDasharray ?? '4 4',
      };
    default:
      return {
        stroke: '#3c485a',
        width: 1,
        opacity: 0.28,
        dasharray: meta.strokeDasharray,
      };
  }
}

function buildCurvedPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  parallelOffset: number,
  nodeRadiusFrom: number,
  nodeRadiusTo: number,
): { d: string; midX: number; midY: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // Trim start/end cleanly outside node marker radii so arrowheads stay crisp
  const startX = from.x + ux * (nodeRadiusFrom + 4);
  const startY = from.y + uy * (nodeRadiusFrom + 4);
  const endX = to.x - ux * (nodeRadiusTo + 6);
  const endY = to.y - uy * (nodeRadiusTo + 6);

  const nx = -uy;
  const ny = ux;
  const bend = parallelOffset !== 0 ? parallelOffset * 38 : Math.min(28, dist * 0.06);
  const cx = (startX + endX) / 2 + nx * bend;
  const cy = (startY + endY) / 2 + ny * bend;

  const midX = 0.25 * startX + 0.5 * cx + 0.25 * endX;
  const midY = 0.25 * startY + 0.5 * cy + 0.25 * endY;

  return {
    d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    midX,
    midY,
  };
}

export function RelationshipDiagram2D({
  layout,
  analysis,
  mode,
  showContextLayer,
  selectedEdgeId,
  focusedNodeId,
  onSelectEdge,
  onSelectNode,
  notice,
}: RelationshipDiagram2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const width = layout.bounds2d.width || 1000;
  const height = layout.bounds2d.height || 620;

  const visibleNodes = useMemo(
    () =>
      layout.nodes.filter((n) => showContextLayer || n.layerGroup !== 'context'),
    [layout.nodes, showContextLayer],
  );

  const visibleEdges = useMemo(
    () =>
      layout.edges.filter((e) => showContextLayer || e.category !== 'context'),
    [layout.edges, showContextLayer],
  );

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if ((event.target as HTMLElement).closest('[data-interactive="true"]')) return;
    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 0.89;
    setZoom((prev) => Math.max(0.55, Math.min(2.6, Number((prev * factor).toFixed(3)))));
  };

  const viewBox = useMemo(() => {
    const vbW = width / zoom;
    const vbH = height / zoom;
    const vbX = (width - vbW) / 2 - pan.x * (vbW / 900);
    const vbY = (height - vbH) / 2 - pan.y * (vbH / 600);
    return `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`;
  }, [width, height, zoom, pan.x, pan.y]);

  const orderedNodes = useMemo(() => {
    const rank = (n: RelationshipLayoutNode) =>
      n.layerGroup === 'context' ? 0 : n.layerGroup === 'intermediate' ? 1 : 2;
    return [...visibleNodes].sort((a, b) => rank(a) - rank(b));
  }, [visibleNodes]);

  const orderedEdges = useMemo(() => {
    const rank = (e: RelationshipLayoutEdge) => {
      if (e.record.id === selectedEdgeId) return 4;
      if (e.category === 'active_path' || e.category === 'direct') return 3;
      if (e.category === 'context') return 0;
      return 2;
    };
    return [...visibleEdges].sort((a, b) => rank(a) - rank(b));
  }, [visibleEdges, selectedEdgeId]);

  const isEmptyState =
    analysis.status === 'none' &&
    mode !== 'shared' &&
    mode !== 'dependencies' &&
    mode !== 'alternatives' &&
    mode !== 'universe';

  return (
    <div
      className="relative w-full h-full bg-[#07090d] overflow-hidden select-none"
      role="region"
      aria-label="2D relationship schematic diagram"
    >
      {/* Subtle notice bar if 2D is active as fallback */}
      {notice && (
        <div className="absolute top-3 left-3 z-20 px-2.5 py-1 bg-[#14110c] border border-[#524022] rounded-[2px] text-[10.5px] text-[#f0cf8e]">
          {notice}
        </div>
      )}

      {/* Top-right compact zoom controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-0.5 p-0.5 bg-[#0c1016]/95 border border-[#242c38] rounded-[2px]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, Number((z * 0.85).toFixed(2))))}
          aria-label="Zoom out diagram"
          className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] hover:bg-[#161d26] rounded-[1px] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 font-mono text-[10px] text-[#98a6b8] tabular-nums min-w-[40px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.6, Number((z * 1.18).toFixed(2))))}
          aria-label="Zoom in diagram"
          className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] hover:bg-[#161d26] rounded-[1px] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset diagram view"
          title="Fit diagram"
          className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#e8edf3] hover:bg-[#161d26] rounded-[1px] cursor-pointer border-l border-[#1f2633] ml-0.5"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>

      {/* Interactive SVG schematic */}
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <defs>
          <pattern id="moirai-rel-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#141a24"
              strokeWidth="0.7"
            />
          </pattern>
          <marker
            id="rel-arrow-cyan"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#56b6c2" />
          </marker>
          <marker
            id="rel-arrow-cyan-bright"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#89d6df" />
          </marker>
          <marker
            id="rel-arrow-amber"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#e8b35a" />
          </marker>
          <marker
            id="rel-arrow-muted"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#6b7a8f" />
          </marker>
          <marker
            id="rel-arrow-white"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#e8edf3" />
          </marker>
        </defs>

        {/* Subtle technical grid */}
        <rect
          x={-width}
          y={-height}
          width={width * 3}
          height={height * 3}
          fill="url(#moirai-rel-grid)"
        />

        {/* Horizontal centerline reference rule */}
        <line
          x1={40}
          y1={height / 2}
          x2={width - 40}
          y2={height / 2}
          stroke="#1b2330"
          strokeWidth="1"
          strokeDasharray="4 6"
        />

        {/* Relationship edges */}
        <g>
          {orderedEdges.map((edge) => {
            const fromNode = layout.nodeMap.get(edge.record.source);
            const toNode = layout.nodeMap.get(edge.record.target);
            if (!fromNode || !toNode) return null;

            const isSelected = selectedEdgeId === edge.record.id;
            const isHovered = hoveredEdgeId === edge.record.id;
            const style = getEdgeStroke(edge, isSelected, isHovered);

            const rFrom =
              fromNode.layerGroup === 'endpointA' || fromNode.layerGroup === 'endpointB'
                ? 22
                : fromNode.layerGroup === 'intermediate'
                  ? 15
                  : 5;
            const rTo =
              toNode.layerGroup === 'endpointA' || toNode.layerGroup === 'endpointB'
                ? 22
                : toNode.layerGroup === 'intermediate'
                  ? 15
                  : 5;

            const { d, midX, midY } = buildCurvedPath(
              fromNode.pos2d,
              toNode.pos2d,
              edge.parallelOffset,
              rFrom,
              rTo,
            );

            const markerEnd =
              edge.category === 'context'
                ? undefined
                : isSelected
                  ? 'url(#rel-arrow-cyan-bright)'
                  : isHovered
                    ? 'url(#rel-arrow-white)'
                    : edge.category === 'direct'
                      ? 'url(#rel-arrow-cyan)'
                      : edge.category === 'active_path' ||
                          edge.category === 'dependency' ||
                          edge.category === 'shared'
                        ? 'url(#rel-arrow-amber)'
                        : 'url(#rel-arrow-muted)';

            const markerStart =
              edge.direction === 'bidirectional' && edge.category !== 'context'
                ? markerEnd
                : undefined;

            const label = RELATIONSHIPS[edge.record.type].label;
            const showLabel =
              edge.category !== 'context' &&
              (isSelected || isHovered || edge.category === 'direct' || edge.category === 'active_path');

            return (
              <g key={edge.record.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={style.stroke}
                  strokeWidth={style.width}
                  strokeOpacity={style.opacity}
                  strokeDasharray={style.dasharray}
                  markerEnd={markerEnd}
                  markerStart={markerStart}
                />
                {edge.category !== 'context' && (
                  <path
                    data-interactive="true"
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="16"
                    className="cursor-pointer focus:outline-none"
                    role="button"
                    tabIndex={0}
                    aria-label={`${fromNode.node.name} ${label} ${toNode.node.name}`}
                    onMouseEnter={() => setHoveredEdgeId(edge.record.id)}
                    onMouseLeave={() => setHoveredEdgeId(null)}
                    onClick={() => onSelectEdge(edge.record)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectEdge(edge.record);
                      }
                    }}
                  />
                )}
                {showLabel && (
                  <g
                    transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)})`}
                    className="pointer-events-none"
                  >
                    <rect
                      x={-Math.max(46, label.length * 3.4 + 14)}
                      y={-9}
                      width={Math.max(92, label.length * 6.8 + 28)}
                      height={18}
                      rx={2}
                      fill={isSelected ? '#102429' : '#0b0f15'}
                      stroke={isSelected ? '#56b6c2' : edge.category === 'active_path' ? '#7a5923' : '#2b3646'}
                      strokeWidth={0.9}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="9.5"
                      fontFamily="var(--font-mono), ui-monospace, monospace"
                      fill={isSelected ? '#aee6ed' : edge.category === 'active_path' ? '#f0cf8e' : '#b8c4d1'}
                    >
                      {edge.stepNumber ? `${edge.stepNumber}. ` : ''}
                      {label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Nodes grouped by visual layer */}
        <g>
          {orderedNodes.map((item) => {
            const { node, layerGroup, pos2d } = item;
            const isEndpointA = layerGroup === 'endpointA';
            const isEndpointB = layerGroup === 'endpointB';
            const isEndpoint = isEndpointA || isEndpointB;
            const isIntermediate = layerGroup === 'intermediate';
            const isContext = layerGroup === 'context';
            const isFocused = focusedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;

            const fill = isEndpoint
              ? '#0f2328'
              : isIntermediate
                ? '#1b160d'
                : '#10151d';
            const stroke = isEndpoint
              ? '#56b6c2'
              : isIntermediate
                ? '#d99b38'
                : isHovered
                  ? '#6f8096'
                  : '#2f3a4a';

            const r = isEndpoint ? 21 : isIntermediate ? 13 : 4.5;

            return (
              <g
                key={node.id}
                data-interactive="true"
                transform={`translate(${pos2d.x.toFixed(1)}, ${pos2d.y.toFixed(1)})`}
                className="cursor-pointer focus:outline-none"
                role="button"
                tabIndex={isContext ? -1 : 0}
                aria-label={`${node.name} (${DOMAINS[node.domain].shortLabel}, Layer ${node.layer})`}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
              >
                {isEndpoint && (
                  <rect
                    x={-r - 4}
                    y={-r - 4}
                    width={(r + 4) * 2}
                    height={(r + 4) * 2}
                    rx={3}
                    fill="none"
                    stroke={isFocused ? '#89d6df' : '#2a565e'}
                    strokeWidth={isFocused ? 1.5 : 1}
                    strokeDasharray="3 3"
                  />
                )}

                {isEndpoint ? (
                  <rect
                    x={-r}
                    y={-r}
                    width={r * 2}
                    height={r * 2}
                    rx={2}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isHovered || isFocused ? 2.2 : 1.7}
                  />
                ) : (
                  <circle
                    r={r}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isIntermediate ? (isHovered || isFocused ? 2 : 1.5) : 1}
                    fillOpacity={isContext ? 0.65 : 1}
                    strokeOpacity={isContext ? 0.5 : 1}
                  />
                )}

                {/* Endpoint slot badge */}
                {isEndpoint && (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="13"
                    fontWeight="600"
                    fontFamily="var(--font-mono), ui-monospace, monospace"
                    fill="#9ae0e8"
                  >
                    {isEndpointA ? 'A' : 'B'}
                  </text>
                )}

                {/* Crisp layer indicator dot for intermediate nodes */}
                {isIntermediate && (
                  <circle r="3" fill="#e8b35a" />
                )}

                {/* Labels for Layer 01, Layer 02, and hovered context nodes */}
                {(!isContext || isHovered) && (
                  <g transform={`translate(0, ${r + 17})`}>
                    <text
                      textAnchor="middle"
                      fontSize={isEndpoint ? 12.5 : isIntermediate ? 11 : 9.5}
                      fontWeight={isEndpoint ? 600 : 500}
                      fill={isEndpoint ? '#eef5f8' : isIntermediate ? '#edd7ad' : '#9ca9ba'}
                    >
                      {node.name}
                    </text>
                    {(isEndpoint || isIntermediate) && (
                      <text
                        y={14}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontFamily="var(--font-mono), ui-monospace, monospace"
                        fill="#738396"
                      >
                        {DOMAINS[node.domain].shortLabel} · L{node.layer}
                      </text>
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Honest empty state overlay when no relationship exists */}
      {isEmptyState && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <div className="max-w-sm px-4 py-3 bg-[#0c1016]/95 border border-[#2a3442] rounded-[2px] text-center">
            <p className="text-[12.5px] font-medium text-[#e8edf3] mb-1">
              {analysis.message}
            </p>
            <p className="text-[11px] text-[#8392a5] leading-relaxed">
              No synthetic or inferred edge was added. Inspect nearby documented peers or switch to
              Shared context.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible semantic legend */}
      <div className="absolute bottom-3 left-3 z-20">
        <RelationshipLegend />
      </div>
    </div>
  );
}
