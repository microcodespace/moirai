import type {
  ArchitectureComponent,
  ArchitectureLayoutResult,
  ArchitectureModel,
  ArchitectureViewMode,
  PositionedArchitectureComponent,
  PositionedArchitectureLayer,
} from './types';

/**
 * Computes deterministic 3D spatial and 2D SVG coordinates for an architecture model.
 *
 * - Supports top-level view (direct root components with no parentId) OR nested drill-down
 *   (all children sharing scopeComponentId).
 * - Scales vertical separation smoothly from dissectionDepth (0 = assembled, 1 = exploded).
 * - Renders physical hardware blocks thicker than logical software boundary plates.
 */
export function computeArchitectureLayout(
  model: ArchitectureModel,
  viewMode: ArchitectureViewMode,
  dissectionDepth: number,
  visibleLayerIds: Set<string>,
  scopeComponentId: string | null = null,
): ArchitectureLayoutResult {
  const effectiveDepth =
    viewMode === 'assembled'
      ? Math.max(0, Math.min(0.18, dissectionDepth * 0.12))
      : viewMode === 'flow'
        ? Math.max(0.45, Math.min(1, dissectionDepth * 0.72 + 0.25))
        : Math.max(0, Math.min(1, dissectionDepth));

  // Count children per parentId so drill-down badges are always accurate
  const childCountMap = new Map<string, number>();
  for (const comp of model.components) {
    if (comp.parentId) {
      childCountMap.set(comp.parentId, (childCountMap.get(comp.parentId) ?? 0) + 1);
    }
  }

  const validScope =
    scopeComponentId &&
    model.components.some((c) => c.id === scopeComponentId) &&
    (childCountMap.get(scopeComponentId) ?? 0) > 0
      ? scopeComponentId
      : null;

  const isSoftware = model.kind === 'software';
  const baseSpacing = isSoftware ? 2.15 : 1.95;
  const maxExplosion = isSoftware ? 3.1 : 3.4;
  const layerSpacing = baseSpacing + effectiveDepth * maxExplosion;

  const activeComponents: ArchitectureComponent[] = model.components.filter((comp) => {
    if (validScope) {
      return comp.parentId === validScope;
    }
    if (comp.parentId) return false;
    return visibleLayerIds.has(comp.layerId);
  });

  const activeLayerSet = new Set(
    validScope
      ? activeComponents.map((c) => c.layerId)
      : model.layers.filter((l) => visibleLayerIds.has(l.id)).map((l) => l.id),
  );

  const orderedLayers = [...model.layers]
    .filter((l) => activeLayerSet.has(l.id))
    .sort((a, b) => a.order - b.order);

  const bounds2d = { width: 920, height: 540 };
  const topPad2d = 56;
  const bottomPad2d = 46;
  const usableH2d = bounds2d.height - topPad2d - bottomPad2d;
  const layerCount = Math.max(1, orderedLayers.length);
  const bandStep2d = usableH2d / layerCount;

  const layerMap = new Map<string, PositionedArchitectureLayer>();
  const layers: PositionedArchitectureLayer[] = orderedLayers.map((layer, idx) => {
    const y = Number((idx * layerSpacing).toFixed(3));
    const width = isSoftware ? 11.4 : 11.8;
    const depth = isSoftware ? 4.8 : 5.2;
    const thickness = isSoftware ? 0.14 : layer.isBoundary ? 0.12 : 0.24;

    // 2D stacks higher order layers near the top
    const revIdx = layerCount - 1 - idx;
    const y2d = Number((topPad2d + revIdx * bandStep2d + 6).toFixed(1));
    const height2d = Number(Math.max(66, bandStep2d - 16).toFixed(1));

    const entry: PositionedArchitectureLayer = {
      layer,
      y,
      thickness,
      width,
      depth,
      y2d,
      height2d,
    };
    layerMap.set(layer.id, entry);
    return entry;
  });

  // Group active components by layer for clean horizontal 2D positioning
  const compsByLayer = new Map<string, ArchitectureComponent[]>();
  for (const comp of activeComponents) {
    const list = compsByLayer.get(comp.layerId);
    if (list) list.push(comp);
    else compsByLayer.set(comp.layerId, [comp]);
  }

  const components: PositionedArchitectureComponent[] = [];
  const componentMap = new Map<string, PositionedArchitectureComponent>();

  for (const [layerId, list] of compsByLayer.entries()) {
    const posLayer = layerMap.get(layerId);
    if (!posLayer) continue;

    const sorted = [...list].sort((a, b) => a.slot.x - b.slot.x || a.id.localeCompare(b.id));
    const count = sorted.length;
    const innerWidth = bounds2d.width - 170;
    const slotGap = 16;
    const compW2d = Math.min(250, Math.max(132, (innerWidth - slotGap * (count - 1)) / count));
    const totalRowW = count * compW2d + (count - 1) * slotGap;
    const rowStartX = 118 + (innerWidth - totalRowW) / 2;

    sorted.forEach((comp, idx) => {
      const childCount = childCountMap.get(comp.id) ?? 0;
      const h3d = isSoftware ? Math.min(0.55, comp.slot.h) : comp.slot.h;
      const spreadX =
        validScope && count > 1
          ? (idx - (count - 1) / 2) * 3.45
          : comp.slot.x;

      const x2d = Number((rowStartX + idx * (compW2d + slotGap) + compW2d / 2).toFixed(1));
      const y2d = Number((posLayer.y2d + posLayer.height2d / 2).toFixed(1));
      const h2d = Number(Math.min(54, Math.max(42, posLayer.height2d - 22)).toFixed(1));

      const positioned: PositionedArchitectureComponent = {
        component: comp,
        pos3d: {
          x: Number(spreadX.toFixed(3)),
          y: Number((posLayer.y + posLayer.thickness / 2 + h3d / 2).toFixed(3)),
          z: comp.slot.z,
        },
        size3d: {
          w: validScope && count > 1 ? Math.min(2.85, comp.slot.w) : comp.slot.w,
          h: h3d,
          d: comp.slot.d,
        },
        pos2d: { x: x2d, y: y2d },
        size2d: { w: Number(compW2d.toFixed(1)), h: h2d },
        hasChildren: childCount > 0,
        childCount,
      };

      components.push(positioned);
      componentMap.set(comp.id, positioned);
    });
  }

  return {
    layers,
    components,
    componentMap,
    bounds2d,
  };
}
