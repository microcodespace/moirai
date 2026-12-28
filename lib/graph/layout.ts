import {
  DOMAIN_IDS,
  DOMAINS,
  type DomainBand,
  type DomainId,
  type GraphLayoutResult,
  type PositionedNode,
  type TechNode,
} from './types';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 66;

const COLUMN_GAP = 128;
const BAND_PADDING_X = 28;
const BAND_TOP_OFFSET = 58;
const BAND_BOTTOM_PADDING = 36;
const ROW_GAP = 118;
const SUBROW_GAP = 92;
const MAX_LAYER = 5;

export type HandleSide = 'left' | 'right' | 'top' | 'bottom';

export interface EdgeHandlePair {
  sourceHandle: `${HandleSide}-source`;
  targetHandle: `${HandleSide}-target`;
}

/**
 * Deterministically picks the cleanest source/target handle pair between two
 * positioned nodes so intra-column edges flow vertically and cross-domain edges
 * travel along direct horizontal lanes without backwards loops.
 */
export function chooseEdgeHandles(
  source: { x: number; y: number; width: number; height: number },
  target: { x: number; y: number; width: number; height: number },
): EdgeHandlePair {
  const scx = source.x + source.width / 2;
  const scy = source.y + source.height / 2;
  const tcx = target.x + target.width / 2;
  const tcy = target.y + target.height / 2;

  const dx = tcx - scx;
  const dy = tcy - scy;

  // Same column (or strongly vertical relationship in radial focus layout)
  if (Math.abs(dx) < 36 || Math.abs(dy) > Math.abs(dx) * 1.45) {
    if (dy >= 0) {
      return { sourceHandle: 'bottom-source', targetHandle: 'top-target' };
    }
    return { sourceHandle: 'top-source', targetHandle: 'bottom-target' };
  }

  if (dx >= 0) {
    return { sourceHandle: 'right-source', targetHandle: 'left-target' };
  }
  return { sourceHandle: 'left-source', targetHandle: 'right-target' };
}

/**
 * Deterministic, renderer-agnostic 2D atlas layout.
 * Places each technology domain in its own calibrated column and stacks
 * nodes vertically from high-level orchestration (layer 5) down to
 * physical/foundational primitives (layer 0).
 *
 * Kept strictly independent of React Flow so future renderers (e.g. 3D)
 * can consume the same domain structure and coordinates.
 */
export function computeAtlasLayout(nodes: TechNode[]): GraphLayoutResult {
  const byDomain = new Map<DomainId, TechNode[]>();
  for (const id of DOMAIN_IDS) {
    byDomain.set(id, []);
  }
  for (const node of nodes) {
    byDomain.get(node.domain)?.push(node);
  }

  const positionedNodes: PositionedNode[] = [];
  const bands: DomainBand[] = [];

  const columnWidth = NODE_WIDTH + BAND_PADDING_X * 2;
  let maxBottomY = 0;

  // First pass: calculate vertical slots per domain column so columns share
  // clean horizontal rhythm while avoiding overlapping nodes sharing a layer.
  const domainSlots = new Map<DomainId, Array<{ node: TechNode; localY: number }>>();
  let globalMaxRows = 0;

  for (const domainId of DOMAIN_IDS) {
    const group = [...(byDomain.get(domainId) ?? [])];
    group.sort((a, b) => {
      if (b.layer !== a.layer) return b.layer - a.layer;
      return a.name.localeCompare(b.name);
    });

    const layerCounts = new Map<number, number>();
    const entries: Array<{ node: TechNode; localY: number }> = [];
    let cursorY = 0;
    let lastPlacedY = -Infinity;

    for (const node of group) {
      const seenInLayer = layerCounts.get(node.layer) ?? 0;
      layerCounts.set(node.layer, seenInLayer + 1);

      const idealLayerY = (MAX_LAYER - node.layer) * ROW_GAP;
      const targetY =
        seenInLayer === 0
          ? Math.max(idealLayerY, lastPlacedY + SUBROW_GAP)
          : Math.max(cursorY + SUBROW_GAP, lastPlacedY + SUBROW_GAP);

      const finalY = entries.length === 0 ? idealLayerY : targetY;
      entries.push({ node, localY: finalY });
      lastPlacedY = finalY;
      cursorY = finalY;
    }

    domainSlots.set(domainId, entries);
    const colBottom = entries.length > 0 ? entries[entries.length - 1].localY + NODE_HEIGHT : NODE_HEIGHT;
    globalMaxRows = Math.max(globalMaxRows, colBottom);
  }

  const marginX = 48;
  const marginY = 48;

  for (let colIdx = 0; colIdx < DOMAIN_IDS.length; colIdx += 1) {
    const domainId = DOMAIN_IDS[colIdx];
    const domainMeta = DOMAINS[domainId];
    const slots = domainSlots.get(domainId) ?? [];

    const bandX = marginX + colIdx * (columnWidth + COLUMN_GAP);
    const bandY = marginY;
    const nodeStartX = bandX + BAND_PADDING_X;
    const nodeStartY = bandY + BAND_TOP_OFFSET;

    for (const slot of slots) {
      positionedNodes.push({
        node: slot.node,
        x: nodeStartX,
        y: nodeStartY + slot.localY,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
      });
    }

    const bandHeight = BAND_TOP_OFFSET + globalMaxRows + BAND_BOTTOM_PADDING;
    maxBottomY = Math.max(maxBottomY, bandY + bandHeight);

    bands.push({
      domain: domainMeta,
      x: bandX,
      y: bandY,
      width: columnWidth,
      height: bandHeight,
    });
  }

  const totalWidth =
    marginX * 2 + DOMAIN_IDS.length * columnWidth + (DOMAIN_IDS.length - 1) * COLUMN_GAP;
  const totalHeight = maxBottomY + marginY;

  return {
    nodes: positionedNodes,
    bands,
    width: totalWidth,
    height: totalHeight,
  };
}
