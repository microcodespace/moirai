import type { DomainId, TechCatalog, TechEdge, TechNode } from './types';

export interface SearchResult {
  node: TechNode;
  score: number;
  matchedAlias?: string;
  isHiddenByDomainFilter: boolean;
}

export interface NeighborHighlight {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

/**
 * Filters nodes and edges by the active domain set.
 * Only edges where both endpoints belong to active domains are kept visible.
 */
export function filterGraphByDomains(
  catalog: TechCatalog,
  activeDomains: DomainId[],
): { nodes: TechNode[]; edges: TechEdge[]; visibleNodeIds: Set<string> } {
  const domainSet = new Set<DomainId>(activeDomains);
  const nodes = catalog.nodes.filter((n) => domainSet.has(n.domain));
  const visibleNodeIds = new Set(nodes.map((n) => n.id));
  const edges = catalog.edges.filter(
    (e) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target),
  );
  return { nodes, edges, visibleNodeIds };
}

/**
 * Returns the selected node plus all immediate incoming/outgoing neighbors
 * and their connecting edges for dimming unrelated graph elements.
 */
export function getImmediateNeighbors(
  nodeId: string | null,
  edges: TechEdge[],
): NeighborHighlight {
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  if (!nodeId) return { nodeIds, edgeIds };

  nodeIds.add(nodeId);
  for (const edge of edges) {
    if (edge.source === nodeId || edge.target === nodeId) {
      edgeIds.add(edge.id);
      nodeIds.add(edge.source);
      nodeIds.add(edge.target);
    }
  }
  return { nodeIds, edgeIds };
}

/**
 * Scores and ranks technologies by name, alias, ID, and summary.
 * Respects active domain filters while also tracking hidden matches so the UI
 * can explain when filters exclude a matching technology.
 */
export function searchNodes(
  catalog: TechCatalog,
  rawQuery: string,
  activeDomains: DomainId[],
  options: { includeHidden?: boolean; limit?: number } = {},
): { visible: SearchResult[]; hiddenCount: number } {
  const query = rawQuery.trim().toLowerCase();
  const domainSet = new Set<DomainId>(activeDomains);
  const limit = options.limit ?? 24;

  if (!query) {
    const visible = catalog.nodes
      .filter((n) => domainSet.has(n.domain))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((node) => ({
        node,
        score: 0,
        isHiddenByDomainFilter: false,
      }));
    const hiddenCount = catalog.nodes.length - catalog.nodes.filter((n) => domainSet.has(n.domain)).length;
    return { visible, hiddenCount };
  }

  const scored: SearchResult[] = [];
  let hiddenCount = 0;

  for (const node of catalog.nodes) {
    const nameLower = node.name.toLowerCase();
    const idLower = node.id.toLowerCase();
    const summaryLower = node.summary.toLowerCase();
    let score = 0;
    let matchedAlias: string | undefined;

    if (nameLower === query || idLower === query) {
      score = 100;
    } else if (nameLower.startsWith(query)) {
      score = 80;
    } else if (node.aliases.some((a) => a.toLowerCase() === query)) {
      score = 78;
      matchedAlias = node.aliases.find((a) => a.toLowerCase() === query);
    } else if (node.aliases.some((a) => a.toLowerCase().startsWith(query))) {
      score = 64;
      matchedAlias = node.aliases.find((a) => a.toLowerCase().startsWith(query));
    } else if (nameLower.includes(query)) {
      score = 52;
    } else if (node.aliases.some((a) => a.toLowerCase().includes(query))) {
      score = 44;
      matchedAlias = node.aliases.find((a) => a.toLowerCase().includes(query));
    } else if (idLower.includes(query)) {
      score = 32;
    } else if (summaryLower.includes(query)) {
      score = 18;
    }

    if (score === 0) continue;

    const isHidden = !domainSet.has(node.domain);
    if (isHidden) {
      hiddenCount += 1;
      if (!options.includeHidden) continue;
    }

    scored.push({
      node,
      score,
      matchedAlias,
      isHiddenByDomainFilter: isHidden,
    });
  }

  scored.sort((a, b) => {
    if (a.isHiddenByDomainFilter !== b.isHiddenByDomainFilter) {
      return a.isHiddenByDomainFilter ? 1 : -1;
    }
    if (b.score !== a.score) return b.score - a.score;
    return a.node.name.localeCompare(b.node.name);
  });

  return { visible: scored.slice(0, limit), hiddenCount };
}

export interface GroupedRelationEntry {
  edge: TechEdge;
  peer: TechNode;
  direction: 'outgoing' | 'incoming';
}

export interface RelationshipTypeGroup {
  type: TechEdge['type'];
  entries: GroupedRelationEntry[];
}

/**
 * Groups a node's incoming and outgoing catalog relationships by relationship type,
 * preserving deterministic ordering by peer name while keeping explicit direction metadata.
 */
export function groupRelationsByType(
  outgoing: Array<{ edge: TechEdge; peer: TechNode }>,
  incoming: Array<{ edge: TechEdge; peer: TechNode }>,
  typeOrder: readonly TechEdge['type'][],
): RelationshipTypeGroup[] {
  const buckets = new Map<TechEdge['type'], GroupedRelationEntry[]>();

  for (const item of outgoing) {
    const list = buckets.get(item.edge.type) ?? [];
    list.push({ edge: item.edge, peer: item.peer, direction: 'outgoing' });
    buckets.set(item.edge.type, list);
  }

  for (const item of incoming) {
    const list = buckets.get(item.edge.type) ?? [];
    list.push({ edge: item.edge, peer: item.peer, direction: 'incoming' });
    buckets.set(item.edge.type, list);
  }

  const groups: RelationshipTypeGroup[] = [];
  for (const type of typeOrder) {
    const entries = buckets.get(type);
    if (!entries || entries.length === 0) continue;
    entries.sort((a, b) => {
      if (a.direction !== b.direction) {
        return a.direction === 'outgoing' ? -1 : 1;
      }
      return a.peer.name.localeCompare(b.peer.name);
    });
    groups.push({ type, entries });
  }

  return groups;
}

