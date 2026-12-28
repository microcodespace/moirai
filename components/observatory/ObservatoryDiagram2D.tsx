'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  EDGE_KIND_META,
  FLOW_LAYER_META,
  type FlowEdge,
  type FlowLayoutResult,
  type FlowNode,
  type FlowStep,
} from '@/lib/observatory';

interface ObservatoryDiagram2DProps {
  layout: FlowLayoutResult;
  edges: FlowEdge[];
  activeStep: FlowStep | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  expandedNodeIds: Set<string>;
  dependencyFocusNodeId: string | null;
  upstreamNodes: Set<string>;
  downstreamNodes: Set<string>;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  notice?: string | null;
  onSelectNode: (node: FlowNode) => void;
  onSelectEdge: (edge: FlowEdge) => void;
  onToggleExpandNode: (nodeId: string) => void;
}

function renderNodeShape(
  shape: FlowNode['shape'],
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
  strokeDasharray?: string,
) {
  const rx = x - w / 2;
  const ry = y - h / 2;

  switch (shape) {
    case 'hardware': {
      // Chamfered technical block
      const cut = 8;
      const pts = [
        `${rx + cut},${ry}`,
        `${rx + w - cut},${ry}`,
        `${rx + w},${ry + cut}`,
        `${rx + w},${ry + h - cut}`,
        `${rx + w - cut},${ry + h}`,
        `${rx + cut},${ry + h}`,
        `${rx},${ry + h - cut}`,
        `${rx},${ry + cut}`,
      ].join(' ');
      return (
        <polygon
          points={pts}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
        />
      );
    }
    case 'network': {
      // Hexagonal routing node
      const cut = 12;
      const pts = [
        `${rx + cut},${ry}`,
        `${rx + w - cut},${ry}`,
        `${rx + w},${y}`,
        `${rx + w - cut},${ry + h}`,
        `${rx + cut},${ry + h}`,
        `${rx},${y}`,
      ].join(' ');
      return (
        <polygon
          points={pts}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
        />
      );
    }
    case 'storage': {
      // Layered storage capsule with top band
      return (
        <g>
          <rect
            x={rx}
            y={ry}
            width={w}
            height={h}
            rx={10}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={strokeDasharray}
          />
          <line
            x1={rx + 10}
            y1={ry + 12}
            x2={rx + w - 10}
            y2={ry + 12}
            stroke={stroke}
            strokeWidth={0.8}
            strokeOpacity={0.55}
          />
        </g>
      );
    }
    case 'boundary': {
      return (
        <rect
          x={rx}
          y={ry}
          width={w}
          height={h}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray ?? '5 3'}
        />
      );
    }
    case 'endpoint': {
      return (
        <rect
          x={rx}
          y={ry}
          width={w}
          height={h}
          rx={4}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }
    default: {
      return (
        <rect
          x={rx}
          y={ry}
          width={w}
          height={h}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={strokeDasharray}
        />
      );
    }
  }
}

export function ObservatoryDiagram2D({
  layout,
  edges,
  activeStep,
  selectedNodeId,
  selectedEdgeId,
  expandedNodeIds,
  dependencyFocusNodeId,
  upstreamNodes,
  downstreamNodes,
  upstreamEdges,
  downstreamEdges,
  isPlaying,
  prefersReducedMotion,
  notice,
  onSelectNode,
  onSelectEdge,
  onToggleExpandNode,
}: ObservatoryDiagram2DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const activeNodeSet = useMemo(
    () => new Set(activeStep?.activeNodeIds ?? []),
    [activeStep],
  );
  const activeEdgeSet = useMemo(
    () => new Set(activeStep?.activeEdgeIds ?? []),
    [activeStep],
  );

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if ((e.target as Element).closest('[data-interactive="true"]')) return;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [pan],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  }, []);

  const handlePointerUp = useCallback(() => {
    dragRef.current.active = false;
  }, []);

  const viewW = layout.bounds2d.width / zoom;
  const viewH = layout.bounds2d.height / zoom;
  const viewX = (layout.bounds2d.width - viewW) / 2 - pan.x / zoom;
  const viewY = (layout.bounds2d.height - viewH) / 2 - pan.y / zoom;

  const animateSignal = isPlaying && !prefersReducedMotion;

  return (
    <div className="relative w-full h-full bg-[#07090d] overflow-hidden select-none flex flex-col">
      {notice && (
        <div
          role="status"
          className="absolute top-3 left-3 z-20 px-2.5 py-1.5 text-[11px] bg-[#1a140b] border border-[#5a431d] text-[#f0cf8e] rounded-[2px] max-w-md"
        >
          {notice}
        </div>
      )}

      {/* Top-right compact diagram controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 bg-[#0c1016] border border-[#1f2733] p-0.5 rounded-[2px]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
          aria-label="Zoom out diagram"
          className="h-6 w-6 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] hover:bg-[#161e29] rounded-[1px] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-1 font-mono text-[10px] text-[#8493a5] tabular-nums min-w-[36px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
          aria-label="Zoom in diagram"
          className="h-6 w-6 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] hover:bg-[#161e29] rounded-[1px] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label="Fit diagram to viewport"
          title="Fit diagram"
          className="h-6 px-1.5 flex items-center gap-1 text-[10px] text-[#98a6b8] hover:text-[#eef4f8] hover:bg-[#161e29] rounded-[1px] cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label="Reset pan and zoom"
          title="Reset view"
          className="h-6 w-6 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] hover:bg-[#161e29] rounded-[1px] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Interactive SVG Stage */}
      <svg
        role="img"
        aria-label="Interactive signal and data-flow schematic diagram"
        className="w-full h-full flex-1 cursor-grab active:cursor-grabbing touch-none"
        viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          <pattern id="obs-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#131922" strokeWidth="0.8" />
          </pattern>
          {Object.entries(EDGE_KIND_META).map(([kind, meta]) => (
            <marker
              key={kind}
              id={`obs-arrow-${kind}`}
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0.7, 7 3.5, 0 6.3" fill={meta.color} />
            </marker>
          ))}
          <marker
            id="obs-arrow-active"
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <polygon points="0 0.8, 8 4, 0 7.2" fill="#89d6df" />
          </marker>
        </defs>

        <rect
          x={-600}
          y={-600}
          width={layout.bounds2d.width + 1200}
          height={layout.bounds2d.height + 1200}
          fill="url(#obs-grid)"
        />

        {/* Edges */}
        <g>
          {edges.map((edge) => {
            const src = layout.nodeMap.get(edge.from);
            const dst = layout.nodeMap.get(edge.to);
            if (!src || !dst) return null;

            const meta = EDGE_KIND_META[edge.kind];
            const isStepActive = activeEdgeSet.has(edge.id);
            const isSelected = selectedEdgeId === edge.id;
            const isUp = upstreamEdges.has(edge.id);
            const isDown = downstreamEdges.has(edge.id);

            const dimmed =
              Boolean(dependencyFocusNodeId)
                ? !isUp && !isDown && !isSelected
                : activeStep !== null && !isStepActive && !isSelected;

            const x1 = src.x2d + (dst.x2d > src.x2d ? src.w2d / 2 : dst.x2d < src.x2d ? -src.w2d / 2 : 0);
            const y1 = src.y2d + (dst.x2d === src.x2d ? (dst.y2d > src.y2d ? src.h2d / 2 : -src.h2d / 2) : 0);
            const x2 = dst.x2d - (dst.x2d > src.x2d ? dst.w2d / 2 + 2 : dst.x2d < src.x2d ? -(dst.w2d / 2 + 2) : 0);
            const y2 = dst.y2d - (dst.x2d === src.x2d ? (dst.y2d > src.y2d ? dst.h2d / 2 + 2 : -(dst.h2d / 2 + 2)) : 0);

            const dx = Math.abs(x2 - x1);
            const cx1 = x1 + Math.max(24, dx * 0.42);
            const cx2 = x2 - Math.max(24, dx * 0.42);
            const pathD =
              Math.abs(src.x2d - dst.x2d) < 10
                ? `M ${x1} ${y1} L ${x2} ${y2}`
                : `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;

            const strokeColor = isSelected
              ? '#b4e8ef'
              : isStepActive
                ? '#89d6df'
                : isUp
                  ? '#d99b38'
                  : isDown
                    ? '#56b6c2'
                    : meta.color;

            const strokeOpacity = dimmed ? 0.2 : isSelected || isStepActive ? 0.96 : 0.72;
            const strokeW = isSelected ? 2.6 : isStepActive ? 2.3 : 1.5;

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2 - 9;

            return (
              <g
                key={edge.id}
                data-interactive="true"
                role="button"
                tabIndex={0}
                aria-label={`Connection: ${edge.label} (${meta.label})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEdge(edge);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectEdge(edge);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* Wide transparent hit target */}
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={14} />

                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeOpacity={strokeOpacity}
                  strokeDasharray={isStepActive ? undefined : meta.dasharray}
                  markerEnd={isStepActive || isSelected ? 'url(#obs-arrow-active)' : `url(#obs-arrow-${edge.kind})`}
                />

                {/* Selective conceptual signal pulse ONLY during active playback */}
                {animateSignal && isStepActive && (
                  <circle r={4} fill="#aee6ed">
                    <animateMotion dur="1.6s" repeatCount="indefinite" path={pathD} />
                  </circle>
                )}

                {/* Edge label */}
                <text
                  x={midX}
                  y={midY}
                  textAnchor="middle"
                  fill={dimmed ? '#4b5563' : isSelected || isStepActive ? '#d5f3f7' : '#8d9bae'}
                  fontSize="9.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {edge.label}
                </text>
              </g>
            );
          })}
        </g>

        {/* Nodes */}
        <g>
          {layout.nodes.map((pos) => {
            const { node, x2d, y2d, w2d, h2d } = pos;
            const layerMeta = FLOW_LAYER_META[node.layer];
            const isSelected = selectedNodeId === node.id;
            const isStepActive = activeNodeSet.has(node.id);
            const isUp = upstreamNodes.has(node.id);
            const isDown = downstreamNodes.has(node.id);
            const isDepFocus = dependencyFocusNodeId === node.id;
            const isExpanded = expandedNodeIds.has(node.id);
            const hasSubs = Boolean(node.subComponents && node.subComponents.length > 0);

            const dimmed =
              Boolean(dependencyFocusNodeId)
                ? !isDepFocus && !isUp && !isDown && !isSelected
                : activeStep !== null && !isStepActive && !isSelected;

            const fill = isSelected
              ? '#11252b'
              : isStepActive
                ? '#0f1d23'
                : isUp
                  ? '#1c160c'
                  : isDown
                    ? '#0e1b1f'
                    : '#0e131a';
            const stroke = isSelected
              ? '#89d6df'
              : isStepActive
                ? '#56b6c2'
                : isUp
                  ? '#d99b38'
                  : isDown
                    ? '#4ea8de'
                    : dimmed
                      ? '#242c38'
                      : layerMeta.color;

            return (
              <g
                key={node.id}
                data-interactive="true"
                role="button"
                tabIndex={0}
                aria-label={`${node.label}, ${node.layer} layer`}
                aria-pressed={isSelected}
                opacity={dimmed ? 0.36 : 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectNode(node);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {renderNodeShape(
                  node.shape,
                  x2d,
                  y2d,
                  w2d,
                  h2d,
                  fill,
                  stroke,
                  isSelected ? 2.1 : isStepActive ? 1.7 : 1.15,
                )}

                {/* Layer accent bar */}
                <text
                  x={x2d}
                  y={y2d - 14}
                  textAnchor="middle"
                  fill={layerMeta.color}
                  fontSize="8.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {node.layer.toUpperCase()}
                </text>

                {/* Primary node label */}
                <text
                  x={x2d}
                  y={y2d + 2}
                  textAnchor="middle"
                  fill={isSelected || isStepActive ? '#eef4f8' : '#d5dfe9'}
                  fontSize="11.5"
                  fontWeight={isSelected || isStepActive ? 600 : 500}
                >
                  {node.label}
                </text>

                {/* Short tech descriptor */}
                <text
                  x={x2d}
                  y={y2d + 17}
                  textAnchor="middle"
                  fill="#7c8b9e"
                  fontSize="8.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {node.technology.length > 21
                    ? `${node.technology.slice(0, 20)}…`
                    : node.technology}
                </text>

                {/* Expandable internal sub-components badge */}
                {hasSubs && (
                  <g
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleExpandNode(node.id);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x2d - 34}
                      y={y2d + h2d / 2 - 8}
                      width={68}
                      height={15}
                      rx={2}
                      fill={isExpanded ? '#173238' : '#151c26'}
                      stroke={isExpanded ? '#56b6c2' : '#313d4f'}
                      strokeWidth={0.9}
                    />
                    <text
                      x={x2d}
                      y={y2d + h2d / 2 + 2.5}
                      textAnchor="middle"
                      fill={isExpanded ? '#aee6ed' : '#9fb0c4'}
                      fontSize="8"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {isExpanded ? '− internals' : `+ ${node.subComponents?.length} parts`}
                    </text>
                  </g>
                )}

                {/* Inline expanded internal components stack */}
                {hasSubs && isExpanded && node.subComponents && (
                  <g>
                    {node.subComponents.map((sub, sIdx) => {
                      const sy = y2d + h2d / 2 + 20 + sIdx * 34;
                      return (
                        <g key={sub.id}>
                          <line
                            x1={x2d}
                            y1={sIdx === 0 ? y2d + h2d / 2 + 7 : sy - 6}
                            x2={x2d}
                            y2={sy}
                            stroke="#56b6c2"
                            strokeWidth={0.9}
                            strokeDasharray="2 2"
                          />
                          <rect
                            x={x2d - 66}
                            y={sy}
                            width={132}
                            height={28}
                            rx={2}
                            fill="#0c1519"
                            stroke="#28545c"
                            strokeWidth={0.9}
                          />
                          <text
                            x={x2d}
                            y={sy + 12}
                            textAnchor="middle"
                            fill="#b4e8ef"
                            fontSize="8.8"
                            fontWeight={500}
                          >
                            {sub.name}
                          </text>
                          <text
                            x={x2d}
                            y={sy + 22}
                            textAnchor="middle"
                            fill="#7990a3"
                            fontSize="7.4"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            {sub.protocolOrInterface.length > 22
                              ? `${sub.protocolOrInterface.slice(0, 21)}…`
                              : sub.protocolOrInterface}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Bottom edge-type semantic legend */}
      <div className="shrink-0 flex flex-wrap items-center gap-x-3.5 gap-y-1 px-3 py-1.5 bg-[#0a0e13] border-t border-[#1b222e] text-[10px] font-mono text-[#8493a5]">
        {Object.entries(EDGE_KIND_META).map(([kind, meta]) => (
          <span key={kind} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <svg width="16" height="6" viewBox="0 0 16 6" aria-hidden="true">
              <line
                x1="0"
                y1="3"
                x2="16"
                y2="3"
                stroke={meta.color}
                strokeWidth="1.6"
                strokeDasharray={meta.dasharray}
              />
            </svg>
            <span>{meta.label}</span>
          </span>
        ))}
        <span className="ml-auto text-[#667587] hidden sm:inline">
          Conceptual diagram — not live telemetry
        </span>
      </div>
    </div>
  );
}
