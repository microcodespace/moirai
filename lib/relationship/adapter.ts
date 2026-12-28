import { RELATIONSHIPS, type TechCatalog, type TechNode } from '../graph/types';
import type { GraphAdapter, RelationshipRecord } from './types';

const adapterCache = new WeakMap<TechCatalog, GraphAdapter>();

/**
 * Pure data adapter normalizing MOIRAI's existing static catalog into indexed
 * RelationshipRecord objects without mutating data/catalog.json or inventing facts.
 */
export function createGraphAdapter(catalog: TechCatalog): GraphAdapter {
  const cached = adapterCache.get(catalog);
  if (cached) return cached;

  const nodeMap = new Map<string, TechNode>();
  for (const node of catalog.nodes) {
    nodeMap.set(node.id, node);
  }

  const outgoing = new Map<string, RelationshipRecord[]>();
  const incoming = new Map<string, RelationshipRecord[]>();
  const records: RelationshipRecord[] = [];

  for (const edge of catalog.edges) {
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (!sourceNode || !targetNode) continue;

    const meta = RELATIONSHIPS[edge.type];
    const directionality =
      edge.directionality ?? (meta?.isBidirectional ? 'bidirectional' : 'directed');

    const record: RelationshipRecord = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.type,
      directionality,
      explanation: edge.explanation,
      applicability: edge.applicability?.trim() || 'Not documented',
      verificationStatus: edge.verificationStatus ?? 'curated',
      reference: edge.reference ?? sourceNode.sources[0] ?? null,
      sourceNode,
      targetNode,
    };

    records.push(record);

    const outList = outgoing.get(edge.source);
    if (outList) outList.push(record);
    else outgoing.set(edge.source, [record]);

    const inList = incoming.get(edge.target);
    if (inList) inList.push(record);
    else incoming.set(edge.target, [record]);
  }

  // Deterministic ordering for every adjacency list
  const sortRecords = (list: RelationshipRecord[]) =>
    list.sort((a, b) => {
      if (a.source !== b.source) return a.source.localeCompare(b.source);
      if (a.target !== b.target) return a.target.localeCompare(b.target);
      return a.id.localeCompare(b.id);
    });

  for (const list of outgoing.values()) sortRecords(list);
  for (const list of incoming.values()) sortRecords(list);

  const adapter: GraphAdapter = {
    nodes: catalog.nodes,
    nodeMap,
    records,
    outgoing,
    incoming,
    rawEdges: catalog.edges,
    catalogVersion: catalog.catalogVersion,
  };

  adapterCache.set(catalog, adapter);
  return adapter;
}
