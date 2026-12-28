import { DOMAIN_IDS, type TechCatalog, type TechEdge, type TechNode } from './types';
import { NODE_HEIGHT, NODE_WIDTH } from './layout';
import { buildNodeMap } from './validate';

export interface FocusState {
  active: boolean;
  anchorId: string | null;
  /** Ordered list of node IDs whose immediate relationships are expanded */
  expandedIds: string[];
}

export interface FocusNodePosition {
  node: TechNode;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  isAnchor: boolean;
  isExpanded: boolean;
  /** Number of catalog edges touching this node not yet shown in the focus subgraph */
  hiddenEdgeCount: number;
}

export interface FocusSubgraph {
  anchor: TechNode | null;
  nodes: TechNode[];
  edges: TechEdge[];
  visibleNodeIds: Set<string>;
  expandedIds: Set<string>;
  expandableIds: Set<string>;
  hiddenEdgeCounts: Map<string, number>;
  /** Shortest hop depth from anchor within the focus subgraph */
  depths: Map<string, number>;
}

export interface FocusLayoutResult {
  nodes: FocusNodePosition[];
  width: number;
  height: number;
}

export const INITIAL_FOCUS_STATE: FocusState = {
  active: false,
  anchorId: null,
  expandedIds: [],
};

/**
 * Enters focused exploration mode anchored on a specific technology node.
 * The anchor begins expanded so its immediate incoming and outgoing
 * relationships are immediately visible.
 */
export function enterFocusMode(nodeId: string, catalog: TechCatalog): FocusState {
  const nodeExists = catalog.nodes.some((n) => n.id === nodeId);
  if (!nodeExists) return INITIAL_FOCUS_STATE;
  return {
    active: true,
    anchorId: nodeId,
    expandedIds: [nodeId],
  };
}

/**
 * Expands a single node's immediate relationships inside focus mode.
 * Idempotent: expanding an already-expanded node leaves state unchanged.
 */
export function expandFocusNode(
  state: FocusState,
  nodeId: string,
  catalog: TechCatalog,
): FocusState {
  if (!state.active || !state.anchorId) return state;
  if (!catalog.nodes.some((n) => n.id === nodeId)) return state;
  if (state.expandedIds.includes(nodeId)) return state;
  return {
    ...state,
    expandedIds: [...state.expandedIds, nodeId],
  };
}

/**
 * Collapses a single node's expansion inside focus mode.
 * The anchor node itself remains visible even if collapsed so the user
 * never drops onto an empty canvas; unshared leaf nodes discovered only
 * through the collapsed node disappear cleanly.
 */
export function collapseFocusNode(state: FocusState, nodeId: string): FocusState {
  if (!state.active || !state.anchorId) return state;
  if (!state.expandedIds.includes(nodeId)) return state;
  return {
    ...state,
    expandedIds: state.expandedIds.filter((id) => id !== nodeId),
  };
}

/**
 * Exits focused exploration mode and returns to the full atlas state.
 */
export function exitFocusMode(): FocusState {
  return INITIAL_FOCUS_STATE;
}

/**
 * Computes the visible subgraph for focus mode.
 * Only relationships attached to at least one currently expanded node are shown,
 * keeping incremental expansion clear and predictable.
 */
export function resolveFocusSubgraph(
  catalog: TechCatalog,
  state: FocusState,
): FocusSubgraph {
  const nodeMap = buildNodeMap(catalog.nodes);
  const visibleNodeIds = new Set<string>();
  const expandedIds = new Set<string>();
  const visibleEdgeIds = new Set<string>();
  const edges: TechEdge[] = [];
  const hiddenEdgeCounts = new Map<string, number>();
  const expandableIds = new Set<string>();
  const depths = new Map<string, number>();

  if (!state.active || !state.anchorId) {
    return {
      anchor: null,
      nodes: [],
      edges: [],
      visibleNodeIds,
      expandedIds,
      expandableIds,
      hiddenEdgeCounts,
      depths,
    };
  }

  const anchor = nodeMap.get(state.anchorId) ?? null;
  if (!anchor) {
    return {
      anchor: null,
      nodes: [],
      edges: [],
      visibleNodeIds,
      expandedIds,
      expandableIds,
      hiddenEdgeCounts,
      depths,
    };
  }

  visibleNodeIds.add(anchor.id);
  for (const id of state.expandedIds) {
    if (nodeMap.has(id)) {
      expandedIds.add(id);
      visibleNodeIds.add(id);
    }
  }

  // Reveal all edges incident to any expanded node
  for (const edge of catalog.edges) {
    if (expandedIds.has(edge.source) || expandedIds.has(edge.target)) {
      edges.push(edge);
      visibleEdgeIds.add(edge.id);
      visibleNodeIds.add(edge.source);
      visibleNodeIds.add(edge.target);
    }
  }

  // Compute deterministic total incident edge counts vs currently visible
  const totalIncident = new Map<string, number>();
  const visibleIncident = new Map<string, number>();
  for (const edge of catalog.edges) {
    totalIncident.set(edge.source, (totalIncident.get(edge.source) ?? 0) + 1);
    totalIncident.set(edge.target, (totalIncident.get(edge.target) ?? 0) + 1);
    if (visibleEdgeIds.has(edge.id)) {
      visibleIncident.set(edge.source, (visibleIncident.get(edge.source) ?? 0) + 1);
      visibleIncident.set(edge.target, (visibleIncident.get(edge.target) ?? 0) + 1);
    }
  }

  for (const id of visibleNodeIds) {
    const hidden = (totalIncident.get(id) ?? 0) - (visibleIncident.get(id) ?? 0);
    hiddenEdgeCounts.set(id, Math.max(0, hidden));
    if (!expandedIds.has(id) && hidden > 0) {
      expandableIds.add(id);
    }
  }

  // Breadth-first hop depth from anchor within the visible focus subgraph
  const adj = new Map<string, string[]>();
  for (const edge of edges) {
    const sList = adj.get(edge.source);
    if (sList) sList.push(edge.target);
    else adj.set(edge.source, [edge.target]);
    const tList = adj.get(edge.target);
    if (tList) tList.push(edge.source);
    else adj.set(edge.target, [edge.source]);
  }

  depths.set(anchor.id, 0);
  const queue: string[] = [anchor.id];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentDepth = depths.get(current) ?? 0;
    const neighbors = (adj.get(current) ?? []).sort();
    for (const next of neighbors) {
      if (!depths.has(next)) {
        depths.set(next, currentDepth + 1);
        queue.push(next);
      }
    }
  }

  const domainRank = new Map<string, number>(DOMAIN_IDS.map((d, i) => [d, i]));
  const nodes = Array.from(visibleNodeIds)
    .map((id) => nodeMap.get(id)!)
    .sort((a, b) => {
      const da = depths.get(a.id) ?? 99;
      const db = depths.get(b.id) ?? 99;
      if (da !== db) return da - db;
      const ra = domainRank.get(a.domain) ?? 99;
      const rb = domainRank.get(b.domain) ?? 99;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  return {
    anchor,
    nodes,
    edges,
    visibleNodeIds,
    expandedIds,
    expandableIds,
    hiddenEdgeCounts,
    depths,
  };
}

/**
 * Deterministic concentric-ring layout for focused exploration mode.
 * Places the anchor node at the center and distributes each BFS depth ring
 * evenly with extra radius when rings grow dense to avoid overlapping nodes.
 */
export function computeFocusLayout(subgraph: FocusSubgraph): FocusLayoutResult {
  if (!subgraph.anchor || subgraph.nodes.length === 0) {
    return { nodes: [], width: 0, height: 0 };
  }

  const byDepth = new Map<number, TechNode[]>();
  let maxDepth = 0;

  for (const node of subgraph.nodes) {
    const depth = subgraph.depths.get(node.id) ?? 1;
    maxDepth = Math.max(maxDepth, depth);
    const list = byDepth.get(depth);
    if (list) list.push(node);
    else byDepth.set(depth, [node]);
  }

  const positioned: FocusNodePosition[] = [];
  let minX = 0;
  let maxX = NODE_WIDTH;
  let minY = 0;
  let maxY = NODE_HEIGHT;

  const anchor = subgraph.anchor;
  positioned.push({
    node: anchor,
    x: -NODE_WIDTH / 2,
    y: -NODE_HEIGHT / 2,
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
    depth: 0,
    isAnchor: true,
    isExpanded: subgraph.expandedIds.has(anchor.id),
    hiddenEdgeCount: subgraph.hiddenEdgeCounts.get(anchor.id) ?? 0,
  });

  // Track angle of placed nodes so deeper rings can fan out cleanly
  const angleById = new Map<string, number>();

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const ringNodes = byDepth.get(depth) ?? [];
    if (ringNodes.length === 0) continue;

    // Sort depth-2+ rings by the angle of their first adjacent node in the previous ring
    if (depth >= 2) {
      ringNodes.sort((a, b) => {
        const parentAngle = (nodeId: string): number => {
          let bestAngle = Infinity;
          for (const edge of subgraph.edges) {
            const peerId =
              edge.source === nodeId
                ? edge.target
                : edge.target === nodeId
                  ? edge.source
                  : null;
            if (!peerId) continue;
            const peerDepth = subgraph.depths.get(peerId);
            if (peerDepth === depth - 1) {
              const ang = angleById.get(peerId);
              if (ang !== undefined && ang < bestAngle) bestAngle = ang;
            }
          }
          return bestAngle === Infinity ? 0 : bestAngle;
        };
        const diff = parentAngle(a.id) - parentAngle(b.id);
        if (Math.abs(diff) > 0.001) return diff;
        return a.name.localeCompare(b.name);
      });
    }

    // Ensure enough circumference for cards + generous label spacing
    const minCircumference = ringNodes.length * (NODE_WIDTH + 90);
    const radiusX = Math.max(depth * 340, minCircumference / (2 * Math.PI));
    const radiusY = Math.max(depth * 230, (ringNodes.length * (NODE_HEIGHT + 78)) / (2 * Math.PI));

    ringNodes.forEach((node, idx) => {
      const baseAngle = -Math.PI / 2 + (idx / ringNodes.length) * Math.PI * 2;
      const cx = Math.cos(baseAngle) * radiusX;
      const cy = Math.sin(baseAngle) * radiusY;
      const x = Math.round(cx - NODE_WIDTH / 2);
      const y = Math.round(cy - NODE_HEIGHT / 2);

      angleById.set(node.id, baseAngle);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + NODE_WIDTH);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + NODE_HEIGHT);

      positioned.push({
        node,
        x,
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        depth,
        isAnchor: false,
        isExpanded: subgraph.expandedIds.has(node.id),
        hiddenEdgeCount: subgraph.hiddenEdgeCounts.get(node.id) ?? 0,
      });
    });
  }

  // Light pairwise collision separation pass so cards never touch even on tight aspect ratios
  const padX = 28;
  const padY = 24;
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < positioned.length; i += 1) {
      for (let j = i + 1; j < positioned.length; j += 1) {
        const a = positioned[i];
        const b = positioned[j];
        const overlapX =
          Math.min(a.x + a.width + padX, b.x + b.width + padX) - Math.max(a.x, b.x);
        const overlapY =
          Math.min(a.y + a.height + padY, b.y + b.height + padY) - Math.max(a.y, b.y);
        if (overlapX > 0 && overlapY > 0) {
          if (b.isAnchor) continue;
          const shiftX = (a.x <= b.x ? 1 : -1) * Math.ceil(overlapX / 2);
          const shiftY = (a.y <= b.y ? 1 : -1) * Math.ceil(overlapY / 2);
          if (overlapX < overlapY) {
            if (!a.isAnchor) a.x -= shiftX;
            b.x += shiftX;
          } else {
            if (!a.isAnchor) a.y -= shiftY;
            b.y += shiftY;
          }
        }
      }
    }
  }

  return {
    nodes: positioned,
    width: Math.max(640, maxX - minX + 160),
    height: Math.max(480, maxY - minY + 160),
  };
}
