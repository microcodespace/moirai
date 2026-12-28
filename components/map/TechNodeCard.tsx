'use client';

import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Minus, Plus } from 'lucide-react';
import { DOMAINS, type TechNode } from '@/lib/graph/types';
import { TOKENS, getNodeStateVisuals, type NodeVisualState } from '@/lib/design-tokens';

export type ZoomTier = 'overview' | 'standard' | 'detail';

export interface TechNodeData extends Record<string, unknown> {
  tech: TechNode;
  zoomTier: ZoomTier;
  isSelected: boolean;
  isNeighbor: boolean;
  isDimmed: boolean;
  isPathMember: boolean;
  pathRole: 'start' | 'target' | 'intermediate' | null;
  pathStepIndex: number | null;
  degree: number;
  isFocusMode: boolean;
  isFocusAnchor: boolean;
  isFocusExpanded: boolean;
  hiddenEdgeCount: number;
  onExpandFocus?: (nodeId: string) => void;
  onCollapseFocus?: (nodeId: string) => void;
}

export type TechFlowNode = Node<TechNodeData, 'tech'>;

const HANDLE_CLASS =
  '!w-1.5 !h-1.5 !bg-[#3a4556] !border-0 !opacity-0 group-hover:!opacity-70 transition-opacity pointer-events-none';

function TechNodeCardInner({ data }: NodeProps<TechFlowNode>) {
  const {
    tech,
    zoomTier,
    isSelected,
    isNeighbor,
    isDimmed,
    isPathMember,
    pathRole,
    pathStepIndex,
    degree,
    isFocusMode,
    isFocusAnchor,
    isFocusExpanded,
    hiddenEdgeCount,
    onExpandFocus,
    onCollapseFocus,
  } = data;

  const domain = DOMAINS[tech.domain];
  const primaryAlias = tech.aliases[0];

  const visualState: NodeVisualState = isSelected
    ? 'selected'
    : pathRole === 'start'
      ? 'path-start'
      : pathRole === 'target'
        ? 'path-target'
        : isPathMember
          ? 'path-step'
          : isFocusMode && isFocusAnchor
            ? 'focus-anchor'
            : isFocusMode && isFocusExpanded
              ? 'focus-expanded'
              : isNeighbor
                ? 'neighbor'
                : 'default';

  const stateTokens = getNodeStateVisuals(visualState, domain.borderColor, pathStepIndex);
  const isEmphasized = isSelected || isPathMember || isFocusAnchor;

  const stateBadge = pathRole
    ? pathRole === 'start'
      ? '▲ Start'
      : pathRole === 'target'
        ? '◆ Target'
        : pathStepIndex !== null
          ? `● Step ${pathStepIndex}`
          : null
    : isFocusMode && isFocusAnchor
      ? '◎ Anchor'
      : isFocusMode && isFocusExpanded
        ? '+ Expanded'
        : isSelected
          ? '■ Selected'
          : null;

  const showExpandButton = isFocusMode && !isFocusExpanded && hiddenEdgeCount > 0 && onExpandFocus;
  const showCollapseButton = isFocusMode && isFocusExpanded && !isFocusAnchor && onCollapseFocus;

  return (
    <div
      className="group relative flex flex-col justify-center w-[208px] h-[66px] px-3 py-1.5 rounded-[2px] border transition-[opacity,border-color,background-color] duration-120 select-none"
      style={{
        borderColor: stateTokens.borderColor,
        backgroundColor: stateTokens.bgColor,
        borderStyle: isFocusMode && !isFocusExpanded && !isSelected ? 'dashed' : 'solid',
        opacity: isDimmed ? 0.22 : 1,
        boxShadow: isSelected
          ? `0 0 0 1px rgba(225, 29, 72, 0.45)`
          : isPathMember
            ? `0 0 0 1px rgba(190, 18, 60, 0.30)`
            : isFocusAnchor
              ? `0 0 0 1px rgba(251, 113, 133, 0.25)`
              : 'none',
      }}
      data-node-id={tech.id}
      data-selected={isSelected ? 'true' : 'false'}
      data-visual-state={visualState}
      data-path-role={pathRole ?? undefined}
      data-zoom-tier={zoomTier}
    >
      {/* Instrument corner registration ticks for active focus/selection/path */}
      {isEmphasized && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -left-px w-2 h-2 border-t border-l"
            style={{ borderColor: TOKENS.color.accentText }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -right-px w-2 h-2 border-b border-r"
            style={{ borderColor: TOKENS.color.accentText }}
          />
        </>
      )}

      {/* Symmetric 4-side handles for deterministic crossing-reduced routing */}
      <Handle id="left-target" type="target" position={Position.Left} className={HANDLE_CLASS} />
      <Handle id="left-source" type="source" position={Position.Left} className={HANDLE_CLASS} />
      <Handle id="right-target" type="target" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="right-source" type="source" position={Position.Right} className={HANDLE_CLASS} />
      <Handle id="top-target" type="target" position={Position.Top} className={HANDLE_CLASS} />
      <Handle id="top-source" type="source" position={Position.Top} className={HANDLE_CLASS} />
      <Handle id="bottom-target" type="target" position={Position.Bottom} className={HANDLE_CLASS} />
      <Handle id="bottom-source" type="source" position={Position.Bottom} className={HANDLE_CLASS} />

      {/* Overview zoom keeps cards crisp and uncluttered while retaining state glyphs */}
      {zoomTier === 'overview' ? (
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-2 h-2 shrink-0"
              style={{ backgroundColor: isEmphasized ? TOKENS.color.accentText : domain.color }}
            />
            <div className="text-[13.5px] font-semibold text-[#f0f3f7] leading-tight truncate tracking-[0.005em]">
              {tech.name}
            </div>
          </div>
          {stateTokens.glyph && (
            <span
              aria-hidden="true"
              className="font-mono text-[10px] shrink-0"
              style={{ color: isEmphasized ? TOKENS.color.accentText : TOKENS.color.textSecondary }}
            >
              {stateTokens.glyph}
            </span>
          )}
        </div>
      ) : (
        <>
          {/* Top metadata line */}
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 shrink-0"
                style={{ backgroundColor: isEmphasized ? TOKENS.color.accentText : domain.color }}
              />
              <span className="text-[10px] font-mono text-[#8893a3] truncate leading-none">
                {domain.shortLabel}
              </span>
            </div>

            {stateBadge ? (
              <span
                className="text-[9.5px] font-mono font-medium tabular-nums leading-none shrink-0"
                style={{
                  color:
                    pathRole || isFocusAnchor || isSelected
                      ? TOKENS.color.accentText
                      : TOKENS.color.textSecondary,
                }}
              >
                {stateBadge}
              </span>
            ) : (
              <span className="text-[9.5px] font-mono text-[#6f7b8d] tabular-nums leading-none shrink-0">
                L{tech.layer}
              </span>
            )}
          </div>

          {/* Primary node label */}
          <div className="text-[12.5px] font-medium text-[#eef1f5] leading-tight truncate tracking-[0.005em]">
            {tech.name}
          </div>

          {/* Zoom-in detail row */}
          {zoomTier === 'detail' && (
            <div className="flex items-center justify-between gap-2 mt-1 text-[9.5px] font-mono text-[#768293] leading-none">
              <span className="truncate">{primaryAlias ?? tech.id}</span>
              <span className="tabular-nums shrink-0">{degree} links</span>
            </div>
          )}
        </>
      )}

      {/* Incremental focus-mode expand / collapse affordance */}
      {showExpandButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpandFocus(tech.id);
          }}
          title={`Expand ${hiddenEdgeCount} hidden relationship${hiddenEdgeCount === 1 ? '' : 's'}`}
          aria-label={`Expand ${tech.name} (${hiddenEdgeCount} more links)`}
          className="nodrag nopan absolute -bottom-2.5 right-2 flex items-center gap-0.5 px-1.5 py-0.5 bg-[#161c24] hover:bg-[#be123c] border border-[#323d4e] hover:border-[#e11d48] text-[#c7cfd9] hover:text-white rounded-[2px] font-mono text-[9px] tabular-nums leading-none transition-colors cursor-pointer"
        >
          <Plus className="w-2.5 h-2.5" />
          <span>{hiddenEdgeCount}</span>
        </button>
      )}
      {showCollapseButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCollapseFocus(tech.id);
          }}
          title={`Collapse ${tech.name}`}
          aria-label={`Collapse ${tech.name}`}
          className="nodrag nopan absolute -bottom-2.5 right-2 flex items-center gap-0.5 px-1.5 py-0.5 bg-[#1b1216] hover:bg-[#be123c] border border-[#5a2936] hover:border-[#e11d48] text-[#fda4af] hover:text-white rounded-[2px] font-mono text-[9px] leading-none transition-colors cursor-pointer"
        >
          <Minus className="w-2.5 h-2.5" />
          <span>hide</span>
        </button>
      )}
    </div>
  );
}

export const TechNodeCard = memo(TechNodeCardInner);
