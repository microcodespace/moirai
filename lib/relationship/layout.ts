import type { TechNode } from '../graph/types';
import type {
  RelationshipAnalysis,
  RelationshipLayoutEdge,
  RelationshipLayoutNode,
  RelationshipLayoutResult,
  RelationshipMode,
  RelationshipRecord,
} from './types';

/**
 * Computes deterministic, non-overlapping 3-layer spatial AND 2D coordinates
 * for any relationship analysis mode.
 *
 * Layer 01 — Selected endpoints (Technology A left, Technology B right)
 * Layer 02 — Intermediate path / shared / dependency technologies inside the central corridor
 * Layer 03 — Contextual surrounding universe on a recessed outer ring
 */
export function computeRelationshipLayout(
  analysis: RelationshipAnalysis,
  mode: RelationshipMode,
  selectedPathIndex: number,
  showContextLayer: boolean,
  allNodes: TechNode[],
  allRecords: RelationshipRecord[],
): RelationshipLayoutResult {
  const nodes: RelationshipLayoutNode[] = [];
  const edges: RelationshipLayoutEdge[] = [];
  const nodeMap = new Map<string, RelationshipLayoutNode>();

  const addNode = (item: RelationshipLayoutNode) => {
    if (nodeMap.has(item.node.id)) return;
    nodes.push(item);
    nodeMap.set(item.node.id, item);
  };

  const bounds2d = { width: 920, height: 520 };
  const centerX2d = bounds2d.width / 2;
  const centerY2d = bounds2d.height / 2;

  const { endpointA, endpointB } = analysis;
  if (!endpointA || !endpointB) {
    return { nodes, edges, nodeMap, bounds2d };
  }

  // Layer 01: Anchored endpoints
  if (endpointA.id === endpointB.id) {
    addNode({
      node: endpointA,
      layerGroup: 'endpointA',
      pos3d: { x: 0, y: 2.5 + endpointA.layer * 1.1, z: 0 },
      pos2d: { x: centerX2d, y: centerY2d },
      radius: 1.4,
    });
  } else {
    const yA = Number((2.0 + endpointA.layer * 1.05).toFixed(3));
    const yB = Number((2.0 + endpointB.layer * 1.05).toFixed(3));
    addNode({
      node: endpointA,
      layerGroup: 'endpointA',
      pos3d: { x: -15, y: yA, z: 0 },
      pos2d: { x: 138, y: Number((centerY2d + (2.5 - endpointA.layer) * 28).toFixed(1)) },
      radius: 1.35,
    });
    addNode({
      node: endpointB,
      layerGroup: 'endpointB',
      pos3d: { x: 15, y: yB, z: 0 },
      pos2d: { x: bounds2d.width - 138, y: Number((centerY2d + (2.5 - endpointB.layer) * 28).toFixed(1)) },
      radius: 1.35,
    });
  }

  const activePath =
    analysis.paths.length > 0
      ? analysis.paths[Math.min(selectedPathIndex, analysis.paths.length - 1)]
      : null;

  // Gather Layer 02 intermediate nodes strictly based on active relationship mode
  const intermediateNodes = new Map<string, TechNode>();
  const activeEdgesMap = new Map<string, RelationshipLayoutEdge>();

  const registerEdge = (
    record: RelationshipRecord,
    category: RelationshipLayoutEdge['category'],
    direction: RelationshipLayoutEdge['direction'],
    stepNumber?: number,
  ) => {
    const existing = activeEdgesMap.get(record.id);
    if (existing && existing.category === 'active_path') return;
    activeEdgesMap.set(record.id, {
      record,
      category,
      direction,
      stepNumber,
      parallelOffset: 0,
    });
  };

  if (mode === 'direct' || mode === 'path' || mode === 'universe') {
    for (const r of analysis.directRelations) {
      const dir =
        r.directionality === 'bidirectional'
          ? 'bidirectional'
          : r.source === endpointA.id
            ? 'forward'
            : 'reverse';
      registerEdge(r, 'direct', dir);
    }
  }

  if ((mode === 'path' || mode === 'universe') && activePath) {
    activePath.steps.forEach((step, idx) => {
      if (step.from.id !== endpointA.id && step.from.id !== endpointB.id) {
        intermediateNodes.set(step.from.id, step.from);
      }
      if (step.to.id !== endpointA.id && step.to.id !== endpointB.id) {
        intermediateNodes.set(step.to.id, step.to);
      }
      const dir =
        step.record.directionality === 'bidirectional'
          ? 'bidirectional'
          : step.direction;
      registerEdge(step.record, 'active_path', dir, idx + 1);
    });
  }

  if (mode === 'dependencies') {
    const addChain = (chain: RelationshipAnalysis['dependenciesA']) => {
      for (const item of chain.upstream.slice(0, 5)) {
        if (item.node.id !== endpointA.id && item.node.id !== endpointB.id) {
          intermediateNodes.set(item.node.id, item.node);
        }
        registerEdge(item.via, 'dependency', 'forward');
      }
      for (const item of chain.downstream.slice(0, 4)) {
        if (item.node.id !== endpointA.id && item.node.id !== endpointB.id) {
          intermediateNodes.set(item.node.id, item.node);
        }
        registerEdge(item.via, 'dependency', 'forward');
      }
    };
    addChain(analysis.dependenciesA);
    if (endpointB.id !== endpointA.id) addChain(analysis.dependenciesB);
  }

  if (mode === 'shared') {
    for (const s of analysis.sharedContext.sharedNeighbors) {
      intermediateNodes.set(s.node.id, s.node);
      if (s.relationFromA) registerEdge(s.relationFromA, 'shared', 'forward');
      if (s.relationFromB) registerEdge(s.relationFromB, 'shared', 'forward');
    }
  }

  if (mode === 'alternatives') {
    for (const alt of analysis.alternatives.slice(0, 10)) {
      intermediateNodes.set(alt.node.id, alt.node);
      if (alt.explicitEdge) {
        registerEdge(alt.explicitEdge, 'alternative', 'bidirectional');
      }
    }
  }

  // Deterministic placement of Layer 02 nodes inside the central corridor
  const orderedIntermediates = Array.from(intermediateNodes.values());
  if (mode === 'path' && activePath) {
    // Preserve path sequence cleanly left -> right
    const order = new Map<string, number>();
    activePath.nodeIds.forEach((id, i) => order.set(id, i));
    orderedIntermediates.sort(
      (a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99) || a.id.localeCompare(b.id),
    );
  } else {
    orderedIntermediates.sort((a, b) => a.layer - b.layer || a.id.localeCompare(b.id));
  }

  const interCount = orderedIntermediates.length;
  orderedIntermediates.forEach((node, idx) => {
    const t = interCount > 1 ? idx / (interCount - 1) : 0.5;
    const isSequence = mode === 'path' && activePath && activePath.nodeIds.includes(node.id);

    const x3d = isSequence
      ? Number((-9.5 + t * 19).toFixed(3))
      : Number((Math.sin((t - 0.5) * Math.PI * 1.15) * 9.5).toFixed(3));
    const y3d = Number((1.6 + node.layer * 1.1 + (idx % 2 === 0 ? 0.5 : -0.4)).toFixed(3));
    const z3d = isSequence
      ? Number((Math.sin(t * Math.PI) * 2.2).toFixed(3))
      : Number(((idx % 2 === 0 ? -1 : 1) * (3.2 + Math.floor(idx / 2) * 2.6)).toFixed(3));

    const x2d = isSequence
      ? Number((260 + t * (bounds2d.width - 520)).toFixed(1))
      : Number((centerX2d + Math.sin((idx + 0.5) * 1.7) * 155).toFixed(1));
    const rowSpread = interCount > 1 ? (idx - (interCount - 1) / 2) * Math.min(72, 310 / interCount) : 0;
    const y2d = isSequence
      ? Number((centerY2d + (2.5 - node.layer) * 24 + (idx % 2 === 0 ? -18 : 18)).toFixed(1))
      : Number((Math.max(82, Math.min(bounds2d.height - 82, centerY2d + rowSpread))).toFixed(1));

    addNode({
      node,
      layerGroup: 'intermediate',
      pos3d: { x: x3d, y: y3d, z: z3d },
      pos2d: { x: x2d, y: y2d },
      radius: 0.92,
    });
  });

  // Layer 03: Contextual surrounding universe on recessed outer ring
  if (showContextLayer && (mode === 'universe' || mode === 'path' || mode === 'direct')) {
    const contextNodes = allNodes
      .filter((n) => !nodeMap.has(n.id))
      .sort((a, b) => a.domain.localeCompare(b.domain) || a.id.localeCompare(b.id));

    const ctxLimit = mode === 'universe' ? contextNodes.length : Math.min(26, contextNodes.length);
    const chosen = contextNodes.slice(0, ctxLimit);

    chosen.forEach((node, idx) => {
      const angle = -Math.PI * 0.8 + (idx / Math.max(1, chosen.length)) * Math.PI * 2;
      const ringRadius3d = idx % 2 === 0 ? 25.5 : 31.5;
      const x3d = Number((Math.cos(angle) * ringRadius3d).toFixed(3));
      const z3d = Number((Math.sin(angle) * (ringRadius3d * 0.72)).toFixed(3));
      const y3d = Number((-0.8 + node.layer * 0.65).toFixed(3));

      const rx2d = idx % 2 === 0 ? 375 : 418;
      const ry2d = idx % 2 === 0 ? 198 : 225;
      const x2d = Number((centerX2d + Math.cos(angle) * rx2d).toFixed(1));
      const y2d = Number((centerY2d + Math.sin(angle) * ry2d).toFixed(1));

      addNode({
        node,
        layerGroup: 'context',
        pos3d: { x: x3d, y: y3d, z: z3d },
        pos2d: { x: x2d, y: y2d },
        radius: 0.45,
      });
    });

    // Add subdued contextual edges touching active or visible context nodes in Universe mode
    if (mode === 'universe') {
      for (const rec of allRecords) {
        if (activeEdgesMap.has(rec.id)) continue;
        if (!nodeMap.has(rec.source) || !nodeMap.has(rec.target)) continue;
        activeEdgesMap.set(rec.id, {
          record: rec,
          category: 'context',
          direction: rec.directionality === 'bidirectional' ? 'bidirectional' : 'forward',
          parallelOffset: 0,
        });
      }
    }
  }

  // Symmetrically separate parallel reciprocal edges between identical pairs
  const pairGroups = new Map<string, RelationshipLayoutEdge[]>();
  for (const edge of activeEdgesMap.values()) {
    if (!nodeMap.has(edge.record.source) || !nodeMap.has(edge.record.target)) continue;
    edges.push(edge);
    const a = edge.record.source < edge.record.target ? edge.record.source : edge.record.target;
    const b = edge.record.source < edge.record.target ? edge.record.target : edge.record.source;
    const key = `${a}::${b}`;
    const list = pairGroups.get(key);
    if (list) list.push(edge);
    else pairGroups.set(key, [edge]);
  }

  for (const group of pairGroups.values()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => a.record.id.localeCompare(b.record.id));
    const mid = (sorted.length - 1) / 2;
    sorted.forEach((edge, i) => {
      edge.parallelOffset = i - mid;
    });
  }

  return { nodes, edges, nodeMap, bounds2d };
}
