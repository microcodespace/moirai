import {
  FLOW_LAYER_META,
  type FlowLayoutResult,
  type FlowLayer,
  type FlowNode,
  type PositionedFlowNode,
} from './types';

const LAYOUT_CACHE = new Map<string, FlowLayoutResult>();

/**
 * Deterministic 2D schematic + 3D spatial layout engine for signal-flow pipelines.
 * Caches calculations by node/expansion signature for fast re-renders.
 */
export function computeFlowLayout(
  cacheKey: string,
  nodes: FlowNode[],
  expandedNodeIds: Set<string>,
): FlowLayoutResult {
  const fullKey = `${cacheKey}::${[...expandedNodeIds].sort().join(',')}`;
  const cached = LAYOUT_CACHE.get(fullKey);
  if (cached) return cached;

  if (nodes.length === 0) {
    return {
      nodes: [],
      nodeMap: new Map(),
      bounds2d: { width: 960, height: 380 },
      layerBands: [],
    };
  }

  const maxStage = Math.max(0, ...nodes.map((n) => n.stageIndex));
  const stageCount = maxStage + 1;

  // Compact horizontal spacing that scales cleanly for 7..11 node flows
  const nodeW = 148;
  const nodeH = 66;
  const colGap = 54;
  const padX = 58;
  const stepX = nodeW + colGap;

  const hasNegativeLane = nodes.some((n) => (n.laneOffset ?? 0) < 0);
  const hasPositiveLane = nodes.some((n) => (n.laneOffset ?? 0) > 0);
  const hasAnyExpanded = nodes.some(
    (n) => expandedNodeIds.has(n.id) && (n.subComponents?.length ?? 0) > 0,
  );

  const centerY = hasNegativeLane ? 245 : 195;
  const laneSpacing = 122;
  const bottomPad = hasAnyExpanded ? 115 : hasPositiveLane ? 130 : 95;
  const width2d = Math.max(920, padX * 2 + stageCount * nodeW + (stageCount - 1) * colGap);
  const height2d = centerY + (hasPositiveLane ? laneSpacing : 45) + bottomPad;

  const uniqueLayers = Array.from(new Set(nodes.map((n) => n.layer))).sort(
    (a, b) => FLOW_LAYER_META[a].order - FLOW_LAYER_META[b].order,
  );
  const layerIndexMap = new Map<FlowLayer, number>(uniqueLayers.map((l, i) => [l, i]));

  const layerStepY3d = 1.65;
  const midLayer = (uniqueLayers.length - 1) / 2;
  const layerBands = uniqueLayers.map((layer, idx) => ({
    layer,
    label: FLOW_LAYER_META[layer].label,
    y3d: Number(((idx - midLayer) * layerStepY3d).toFixed(2)),
    accentColor: FLOW_LAYER_META[layer].color,
  }));

  const stepX3d = 2.65;
  const midStage = maxStage / 2;

  const positioned: PositionedFlowNode[] = nodes.map((node) => {
    const lane = node.laneOffset ?? 0;
    const x2d = padX + node.stageIndex * stepX + nodeW / 2;
    const y2d = centerY + lane * laneSpacing;

    const layerIdx = layerIndexMap.get(node.layer) ?? 0;
    const x3d = Number(((node.stageIndex - midStage) * stepX3d).toFixed(3));
    const y3d = Number(((layerIdx - midLayer) * layerStepY3d + 0.35).toFixed(3));
    const z3d = Number((lane * 2.4).toFixed(3));

    return {
      node,
      x2d: Number(x2d.toFixed(1)),
      y2d: Number(y2d.toFixed(1)),
      w2d: nodeW,
      h2d: nodeH,
      x3d,
      y3d,
      z3d,
    };
  });

  const nodeMap = new Map(positioned.map((p) => [p.node.id, p]));
  const result: FlowLayoutResult = {
    nodes: positioned,
    nodeMap,
    bounds2d: { width: width2d, height: height2d },
    layerBands,
  };

  if (LAYOUT_CACHE.size > 48) {
    LAYOUT_CACHE.clear();
  }
  LAYOUT_CACHE.set(fullKey, result);
  return result;
}
