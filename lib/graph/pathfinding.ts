import type {
  PathResult,
  PathStep,
  PathTraversalMode,
  TechCatalog,
  TechEdge,
} from './types';
import { buildNodeMap } from './validate';

interface AdjacencyEntry {
  neighborId: string;
  edge: TechEdge;
  direction: 'forward' | 'reverse';
}

function buildAdjacency(
  edges: TechEdge[],
  mode: PathTraversalMode,
): Map<string, AdjacencyEntry[]> {
  const adj = new Map<string, AdjacencyEntry[]>();

  const push = (from: string, entry: AdjacencyEntry) => {
    const list = adj.get(from);
    if (list) list.push(entry);
    else adj.set(from, [entry]);
  };

  for (const edge of edges) {
    push(edge.source, { neighborId: edge.target, edge, direction: 'forward' });
    if (mode === 'undirected') {
      push(edge.target, { neighborId: edge.source, edge, direction: 'reverse' });
    }
  }

  // Deterministic tie-breaking by neighbor ID then edge ID
  for (const list of adj.values()) {
    list.sort((a, b) => {
      if (a.neighborId !== b.neighborId) return a.neighborId.localeCompare(b.neighborId);
      if (a.direction !== b.direction) return a.direction === 'forward' ? -1 : 1;
      return a.edge.id.localeCompare(b.edge.id);
    });
  }

  return adj;
}

function bfs(
  startId: string,
  targetId: string,
  adj: Map<string, AdjacencyEntry[]>,
): AdjacencyEntry[] | null {
  const visited = new Set<string>([startId]);
  const parent = new Map<string, { prevNodeId: string; entry: AdjacencyEntry }>();
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === targetId) {
      const pathEntries: AdjacencyEntry[] = [];
      let cursor = targetId;
      while (cursor !== startId) {
        const record = parent.get(cursor);
        if (!record) break;
        pathEntries.push(record.entry);
        cursor = record.prevNodeId;
      }
      pathEntries.reverse();
      return pathEntries;
    }

    const neighbors = adj.get(current) ?? [];
    for (const entry of neighbors) {
      if (!visited.has(entry.neighborId)) {
        visited.add(entry.neighborId);
        parent.set(entry.neighborId, { prevNodeId: current, entry });
        queue.push(entry.neighborId);
      }
    }
  }

  return null;
}

/**
 * Finds the shortest valid relationship path between two nodes using BFS.
 * Supports strict directed traversal (default) or undirected structural traversal.
 * When no path exists, returns a human-readable explanation and indicates
 * whether an undirected path exists in case directionality prevented a match.
 */
export function findShortestPath(
  catalog: TechCatalog,
  startId: string,
  targetId: string,
  mode: PathTraversalMode = 'directed',
  edgeSubset?: TechEdge[],
): PathResult {
  const nodeMap = buildNodeMap(catalog.nodes);
  const startNode = nodeMap.get(startId);
  const targetNode = nodeMap.get(targetId);

  if (!startNode || !targetNode) {
    return {
      found: false,
      startId,
      targetId,
      mode,
      nodeIds: [],
      edgeIds: [],
      steps: [],
      reason: 'One or both selected technologies do not exist in the active catalog.',
    };
  }

  if (startId === targetId) {
    return {
      found: true,
      startId,
      targetId,
      mode,
      nodeIds: [startId],
      edgeIds: [],
      steps: [],
      reason: 'Start and target refer to the same technology.',
    };
  }

  const edges = edgeSubset ?? catalog.edges;
  const primaryAdj = buildAdjacency(edges, mode);
  const pathEntries = bfs(startId, targetId, primaryAdj);

  if (!pathEntries) {
    let undirectedAlternativeExists = false;
    if (mode === 'directed') {
      const undirectedAdj = buildAdjacency(edges, 'undirected');
      undirectedAlternativeExists = bfs(startId, targetId, undirectedAdj) !== null;
    }

    const reason =
      mode === 'directed' && undirectedAlternativeExists
        ? `No directed path leads from ${startNode.name} to ${targetNode.name} following edge direction alone. An undirected structural connection exists if you allow reverse traversal.`
        : edgeSubset && edgeSubset.length < catalog.edges.length
          ? `No ${mode} path connects ${startNode.name} and ${targetNode.name} within the currently visible domains. Enable more domains to inspect cross-domain links.`
          : `No ${mode} relationship path connects ${startNode.name} to ${targetNode.name} in this catalog.`;

    return {
      found: false,
      startId,
      targetId,
      mode,
      nodeIds: [],
      edgeIds: [],
      steps: [],
      reason,
      undirectedAlternativeExists,
    };
  }

  const steps: PathStep[] = [];
  const nodeIds: string[] = [startId];
  const edgeIds: string[] = [];

  let currentId = startId;
  for (const entry of pathEntries) {
    const fromNode = nodeMap.get(currentId)!;
    const toNode = nodeMap.get(entry.neighborId)!;
    steps.push({
      from: fromNode,
      to: toNode,
      edge: entry.edge,
      direction: entry.direction,
    });
    nodeIds.push(entry.neighborId);
    edgeIds.push(entry.edge.id);
    currentId = entry.neighborId;
  }

  return {
    found: true,
    startId,
    targetId,
    mode,
    nodeIds,
    edgeIds,
    steps,
  };
}
