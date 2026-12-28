'use client';

import { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { RELATIONSHIPS, type RelationshipType } from '@/lib/graph/types';
import { TOKENS } from '@/lib/design-tokens';

export interface RelationEdgeData extends Record<string, unknown> {
  relType: RelationshipType;
  explanation: string;
  isHighlighted: boolean;
  isPathEdge: boolean;
  isFocusMode: boolean;
  isInspected: boolean;
  pathDirection?: 'forward' | 'reverse';
  pathStepNumber?: number;
  isDimmed: boolean;
  showLabel: boolean;
  domainColor: string;
  /** Offset factor (-1, 0, 1) to separate reciprocal parallel edges */
  parallelOffset: number;
  onInspectEdge?: (edgeId: string | null) => void;
}

export type RelationFlowEdge = Edge<RelationEdgeData, 'relation'>;

function RelationEdgeInner({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<RelationFlowEdge>) {
  const parallelOffset = data?.parallelOffset ?? 0;

  // Apply gentle perpendicular offset when two nodes share reciprocal edges
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const offsetPx = parallelOffset * 18;

  const [edgePath, rawLabelX, rawLabelY] = getBezierPath({
    sourceX: sourceX + nx * offsetPx * 0.45,
    sourceY: sourceY + ny * offsetPx * 0.45,
    sourcePosition,
    targetX: targetX + nx * offsetPx * 0.45,
    targetY: targetY + ny * offsetPx * 0.45,
    targetPosition,
    curvature: parallelOffset !== 0 ? 0.34 : 0.22,
  });

  if (!data) return null;

  const relMeta = RELATIONSHIPS[data.relType];
  const {
    isPathEdge,
    isHighlighted,
    isFocusMode,
    isInspected,
    isDimmed,
    showLabel,
    domainColor,
    pathDirection,
    onInspectEdge,
  } = data;

  const stroke = isPathEdge
    ? TOKENS.color.accentBright
    : isInspected
      ? TOKENS.color.accentText
      : isHighlighted || isFocusMode
        ? domainColor
        : TOKENS.color.edgeMuted;

  const strokeWidth = isPathEdge ? 2.3 : isInspected ? 2.1 : isHighlighted ? 1.7 : isFocusMode ? 1.45 : 1.05;
  const strokeOpacity = isPathEdge
    ? 1
    : isInspected
      ? 0.98
      : isHighlighted
        ? 0.92
        : isFocusMode
          ? 0.85
          : isDimmed
            ? 0.08
            : 0.42;

  const shouldRenderLabel = isPathEdge || isInspected || isHighlighted || isFocusMode || showLabel;
  const markerEndId = isPathEdge
    ? 'url(#moirai-arrow-crimson)'
    : isInspected
      ? 'url(#moirai-arrow-crimson)'
      : isHighlighted || isFocusMode
        ? 'url(#moirai-arrow-active)'
        : 'url(#moirai-arrow-muted)';

  const labelX = rawLabelX + nx * offsetPx * 0.9;
  const labelY = rawLabelY + ny * offsetPx * 0.9;

  return (
    <g
      onMouseEnter={() => onInspectEdge?.(id)}
      onClick={(e) => {
        e.stopPropagation();
        onInspectEdge?.(id);
      }}
      className="cursor-pointer"
    >
      {/* Generous invisible hit path so hovering/clicking thin lines is effortless */}
      <path d={edgePath} fill="none" stroke="transparent" strokeWidth={14} />

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEndId}
        style={{
          stroke,
          strokeWidth,
          strokeOpacity,
          strokeDasharray: isPathEdge ? undefined : relMeta.strokeDasharray,
        }}
      />

      {shouldRenderLabel && !isDimmed && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspectEdge?.(id);
            }}
            onMouseEnter={() => onInspectEdge?.(id)}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[9.5px] leading-none whitespace-nowrap border transition-colors cursor-pointer ${
              isPathEdge
                ? 'bg-[#220e15] border-[#e11d48]/80 text-[#fda4af] font-medium z-30'
                : isInspected
                  ? 'bg-[#1f1218] border-[#fb7185] text-[#f0f3f7] z-25'
                  : isHighlighted || isFocusMode
                    ? 'bg-[#11161e]/95 border-[#313b4b] text-[#d5dce6] hover:border-[#fb7185] z-10'
                    : 'bg-[#0e1217]/90 border-[#202733] text-[#8591a2]'
            }`}
          >
            {isPathEdge && data.pathStepNumber !== undefined ? (
              <span>
                {data.pathStepNumber}. {pathDirection === 'reverse' ? '← ' : '→ '}
                {relMeta.label}
              </span>
            ) : (
              <span>{relMeta.label}</span>
            )}
          </button>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}

export const RelationEdge = memo(RelationEdgeInner);
