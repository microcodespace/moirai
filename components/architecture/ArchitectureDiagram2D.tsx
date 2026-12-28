'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  CONNECTION_KIND_META,
  type ArchitectureConnection,
  type ArchitectureLayoutResult,
  type ArchitectureModel,
  type ArchitectureViewMode,
} from '@/lib/architecture';

interface ArchitectureDiagram2DProps {
  model: ArchitectureModel;
  layout: ArchitectureLayoutResult;
  viewMode: ArchitectureViewMode;
  selectedComponentId: string | null;
  highlightedComponentIds: Set<string>;
  highlightedConnectionIds: Set<string>;
  onSelectComponent: (componentId: string) => void;
  onDrillIntoComponent: (componentId: string) => void;
  notice?: string | null;
}

function getConnectionColor(
  conn: ArchitectureConnection,
  isHighlighted: boolean,
  isNeighbor: boolean,
): { stroke: string; opacity: number; width: number } {
  if (isHighlighted) {
    return { stroke: '#e8b35a', opacity: 1, width: 2.3 };
  }
  if (isNeighbor) {
    return { stroke: '#89d6df', opacity: 0.92, width: 1.9 };
  }
  switch (conn.kind) {
    case 'data_flow':
      return { stroke: '#56b6c2', opacity: 0.52, width: 1.4 };
    case 'control_flow':
      return { stroke: '#d99b38', opacity: 0.52, width: 1.4 };
    case 'communication':
      return { stroke: '#7fa8cc', opacity: 0.5, width: 1.35 };
    case 'dependency':
      return { stroke: '#8e9eb3', opacity: 0.48, width: 1.3 };
    case 'containment':
    default:
      return { stroke: '#526073', opacity: 0.4, width: 1.2 };
  }
}

export function ArchitectureDiagram2D({
  model,
  layout,
  viewMode,
  selectedComponentId,
  highlightedComponentIds,
  highlightedConnectionIds,
  onSelectComponent,
  onDrillIntoComponent,
  notice,
}: ArchitectureDiagram2DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const width = layout.bounds2d.width;
  const height = layout.bounds2d.height;
  const isSoftware = model.kind === 'software';

  const activeConnections = useMemo(() => {
    return model.connections.filter(
      (c) => layout.componentMap.has(c.from) && layout.componentMap.has(c.to),
    );
  }, [model.connections, layout.componentMap]);

  const neighborConnIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedComponentId) return set;
    for (const c of activeConnections) {
      if (c.from === selectedComponentId || c.to === selectedComponentId) {
        set.add(c.id);
      }
    }
    return set;
  }, [activeConnections, selectedComponentId]);

  const hasFlowHighlight = highlightedComponentIds.size > 0;

  const viewBox = useMemo(() => {
    const vbW = width / zoom;
    const vbH = height / zoom;
    const vbX = (width - vbW) / 2 - pan.x * (vbW / 900);
    const vbY = (height - vbH) / 2 - pan.y * (vbH / 540);
    return `${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`;
  }, [width, height, zoom, pan.x, pan.y]);

  const handleReset = useCallback(() => {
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
    setPan({
      x: dragRef.current.origX + (event.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (event.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.6, Math.min(2.4, Number((z * factor).toFixed(2)))));
  };

  return (
    <div
      className="relative w-full h-full bg-[#080b10] overflow-hidden select-none"
      role="region"
      aria-label={`${model.title} 2D architecture diagram`}
    >
      {notice && (
        <div className="absolute top-3 left-3 z-20 px-2.5 py-1 bg-[#16120b] border border-[#524022] rounded-[2px] text-[10.5px] text-[#f0cf8e]">
          {notice}
        </div>
      )}

      {/* Zoom controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-0.5 p-0.5 bg-[#0e1218] border border-[#232b37] rounded-[2px]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.6, Number((z * 0.86).toFixed(2))))}
          aria-label="Zoom out diagram"
          className="h-7 w-7 flex items-center justify-center text-[#96a4b7] hover:text-[#e6edf5] hover:bg-[#161d27] rounded-[1px] cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 font-mono text-[10px] text-[#96a4b7] tabular-nums min-w-[38px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.4, Number((z * 1.16).toFixed(2))))}
          aria-label="Zoom in diagram"
          className="h-7 w-7 flex items-center justify-center text-[#96a4b7] hover:text-[#e6edf5] hover:bg-[#161d27] rounded-[1px] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Fit diagram"
          title="Fit diagram"
          className="h-7 w-7 flex items-center justify-center text-[#96a4b7] hover:text-[#e6edf5] hover:bg-[#161d27] rounded-[1px] border-l border-[#1f2633] cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>

      {/* Model kind caption */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-2 py-1 bg-[#0e1218] border border-[#232b37] rounded-[2px] text-[10px] font-mono text-[#8896a8]">
        {isSoftware ? 'Logical software boundaries' : 'Physical hardware organization'} ·{' '}
        {viewMode}
      </div>

      <svg
        viewBox={viewBox}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <defs>
          <pattern id="moirai-arch-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#131922" strokeWidth="0.6" />
          </pattern>
          <marker
            id="arch-arrow-cyan"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#89d6df" />
          </marker>
          <marker
            id="arch-arrow-amber"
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
            id="arch-arrow-muted"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#708196" />
          </marker>
        </defs>

        <rect
          x={-width}
          y={-height}
          width={width * 3}
          height={height * 3}
          fill="url(#moirai-arch-grid)"
        />

        {/* Layer bands */}
        {layout.layers.map((entry) => {
          const isBoundary = isSoftware || entry.layer.isBoundary;
          return (
            <g key={entry.layer.id}>
              <rect
                x={26}
                y={entry.y2d}
                width={width - 52}
                height={entry.height2d}
                rx={2}
                fill={isBoundary ? '#0c1118' : '#10141c'}
                fillOpacity={isBoundary ? 0.68 : 0.92}
                stroke={entry.layer.accentColor}
                strokeOpacity={isBoundary ? 0.36 : 0.28}
                strokeWidth={1}
                strokeDasharray={isBoundary ? '5 4' : undefined}
              />
              <text
                x={38}
                y={entry.y2d + 20}
                fontSize="10"
                fontFamily="var(--font-mono), ui-monospace, monospace"
                fill={entry.layer.accentColor}
              >
                {entry.layer.shortLabel}
              </text>
              <text
                x={38}
                y={entry.y2d + 34}
                fontSize="8.5"
                fill="#6d7c8f"
              >
                {isBoundary ? 'Boundary' : 'Hardware'}
              </text>
            </g>
          );
        })}

        {/* Documented connections */}
        <g>
          {activeConnections.map((conn) => {
            const from = layout.componentMap.get(conn.from);
            const to = layout.componentMap.get(conn.to);
            if (!from || !to) return null;

            const isHighlighted = highlightedConnectionIds.has(conn.id);
            const isNeighbor = neighborConnIds.has(conn.id);
            const style = getConnectionColor(conn, isHighlighted, isNeighbor);
            const dimmed =
              (hasFlowHighlight && !isHighlighted) ||
              (!hasFlowHighlight && selectedComponentId !== null && !isNeighbor);

            const sx = from.pos2d.x;
            const sy = from.pos2d.y;
            const tx = to.pos2d.x;
            const ty = to.pos2d.y;
            const midX = (sx + tx) / 2;
            const midY = (sy + ty) / 2;
            const sameLayer = Math.abs(sy - ty) < 8;
            const curveY = sameLayer ? sy - 30 : midY;

            const markerEnd = isHighlighted
              ? 'url(#arch-arrow-amber)'
              : isNeighbor
                ? 'url(#arch-arrow-cyan)'
                : 'url(#arch-arrow-muted)';

            return (
              <g key={conn.id} opacity={dimmed ? 0.16 : 1}>
                <path
                  d={`M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${midX.toFixed(1)} ${curveY.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`}
                  fill="none"
                  stroke={style.stroke}
                  strokeWidth={style.width}
                  strokeOpacity={style.opacity}
                  strokeDasharray={CONNECTION_KIND_META[conn.kind].dasharray}
                  markerEnd={markerEnd}
                  markerStart={conn.bidirectional ? markerEnd : undefined}
                />
                {(isHighlighted || isNeighbor) && (
                  <g
                    transform={`translate(${midX.toFixed(1)}, ${((sy + curveY + ty) / 3).toFixed(1)})`}
                    className="pointer-events-none"
                  >
                    <rect
                      x={-Math.max(38, conn.label.length * 3.1 + 10)}
                      y={-8}
                      width={Math.max(76, conn.label.length * 6.2 + 20)}
                      height={16}
                      rx={2}
                      fill="#0a0e14"
                      stroke={isHighlighted ? '#d99b38' : '#3a6d77'}
                      strokeWidth={0.85}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="8.5"
                      fontFamily="var(--font-mono), ui-monospace, monospace"
                      fill={isHighlighted ? '#f0cf8e' : '#aee6ed'}
                    >
                      {conn.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Components */}
        <g>
          {layout.components.map((item) => {
            const { component, pos2d, size2d, hasChildren, childCount } = item;
            const isSelected = selectedComponentId === component.id;
            const isFlowActive = highlightedComponentIds.has(component.id);
            const isDimmed =
              hasFlowHighlight && !isFlowActive && !isSelected;

            const fill = isSelected
              ? '#11252b'
              : isFlowActive
                ? '#1f180d'
                : isSoftware
                  ? '#10161f'
                  : '#151b24';

            const stroke = isSelected
              ? '#56b6c2'
              : isFlowActive
                ? '#d99b38'
                : '#303b4b';

            return (
              <g
                key={component.id}
                data-interactive="true"
                transform={`translate(${pos2d.x.toFixed(1)}, ${pos2d.y.toFixed(1)})`}
                role="button"
                tabIndex={0}
                aria-label={`${component.name} — ${component.category}${hasChildren ? `, contains ${childCount} subcomponents` : ''}`}
                className="cursor-pointer focus:outline-none"
                opacity={isDimmed ? 0.32 : 1}
                onClick={() => onSelectComponent(component.id)}
                onDoubleClick={() => {
                  if (hasChildren) onDrillIntoComponent(component.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectComponent(component.id);
                  }
                }}
              >
                <rect
                  x={-size2d.w / 2}
                  y={-size2d.h / 2}
                  width={size2d.w}
                  height={size2d.h}
                  rx={isSoftware ? 3 : 1}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected || isFlowActive ? 2 : 1.1}
                />
                <text
                  y={hasChildren ? -5 : -3}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={isSelected ? '#eef6f8' : isFlowActive ? '#f5e1b8' : '#dde5ee'}
                >
                  {component.name}
                </text>
                <text
                  y={11}
                  textAnchor="middle"
                  fontSize="8.8"
                  fontFamily="var(--font-mono), ui-monospace, monospace"
                  fill={hasChildren ? '#89d6df' : '#7a8a9e'}
                >
                  {hasChildren ? `${component.category} · ${childCount} inside` : component.category}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
