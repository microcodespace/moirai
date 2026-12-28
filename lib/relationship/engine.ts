import { DOMAINS, RELATIONSHIPS, type TechCatalog, type TechNode } from '../graph/types';
import { createGraphAdapter } from './adapter';
import {
  NO_DOCUMENTED_RELATIONSHIP_MESSAGE,
  type AlternativeCandidate,
  type ComparisonRow,
  type DependencyChain,
  type GraphAdapter,
  type RankedPath,
  type RankedPathStep,
  type RelationshipAnalysis,
  type RelationshipRecord,
  type SharedContextResult,
  type SharedNeighborEntry,
} from './types';

const analysisCache = new WeakMap<TechCatalog, Map<string, RelationshipAnalysis>>();

const MAX_PATH_DEPTH = 7;
const MAX_RANKED_PATHS = 6;
const MAX_EXPLORED_PATHS = 80;

const ABSTRACTION_LABELS: Record<number, string> = {
  0: 'Physical / hardware foundation',
  1: 'Low-level architecture & firmware',
  2: 'Kernel, storage & transport primitives',
  3: 'Runtimes, compilers & core frameworks',
  4: 'Distributed services & high-level models',
  5: 'Orchestration & end-system applications',
};

function scorePath(
  steps: RankedPathStep[],
  traversalKind: RankedPath['traversalKind'],
): number {
  if (steps.length === 0) return 0;

  // 1. Validity of relationship semantics (directed strictly outranks undirected reverse hops)
  const semanticValidityBase =
    traversalKind === 'direct'
      ? 100
      : traversalKind === 'directed'
        ? 82
        : 58;

  // 2. Average relationship specificity weight
  const avgWeight =
    steps.reduce((sum, s) => sum + (RELATIONSHIPS[s.record.type]?.semanticWeight ?? 0.8), 0) /
    steps.length;

  // 3. Directness / fewer intermediate nodes bonus
  const lengthPenalty = (steps.length - 1) * 9.5;

  // 4. Reverse hops penalty inside undirected traversal
  const reverseCount = steps.filter((s) => s.direction === 'reverse').length;
  const reversePenalty = reverseCount * 6;

  return Number(
    Math.max(1, semanticValidityBase + avgWeight * 14 - lengthPenalty - reversePenalty).toFixed(2),
  );
}

function summarizePath(steps: RankedPathStep[]): string {
  if (steps.length === 0) return '';
  if (steps.length === 1) {
    const step = steps[0];
    const rel = RELATIONSHIPS[step.record.type];
    return `${step.from.name} ${
      step.direction === 'forward' ? rel.label : rel.inverseLabel
    } ${step.to.name}`;
  }
  const labels = steps.map((s) => {
    const rel = RELATIONSHIPS[s.record.type];
    return s.direction === 'forward' ? rel.label : rel.inverseLabel;
  });
  return `${steps[0].from.name} → ${labels.join(' → ')} → ${steps[steps.length - 1].to.name}`;
}

function findSimplePaths(
  adapter: GraphAdapter,
  startId: string,
  targetId: string,
  allowReverse: boolean,
  maxDepth = MAX_PATH_DEPTH,
): RankedPath[] {
  const results: RankedPath[] = [];
  const seenSignatures = new Set<string>();
  let explored = 0;

  const visited = new Set<string>([startId]);
  const stack: RankedPathStep[] = [];

  const getMoves = (nodeId: string): Array<{ nextId: string; record: RelationshipRecord; direction: 'forward' | 'reverse' }> => {
    const moves: Array<{ nextId: string; record: RelationshipRecord; direction: 'forward' | 'reverse' }> = [];
    for (const rec of adapter.outgoing.get(nodeId) ?? []) {
      moves.push({ nextId: rec.target, record: rec, direction: 'forward' });
    }
    if (allowReverse) {
      for (const rec of adapter.incoming.get(nodeId) ?? []) {
        moves.push({
          nextId: rec.source,
          record: rec,
          direction: rec.directionality === 'bidirectional' ? 'forward' : 'reverse',
        });
      }
    } else {
      // Even in strict directed mode, bidirectional edges allow traversal both ways
      for (const rec of adapter.incoming.get(nodeId) ?? []) {
        if (rec.directionality === 'bidirectional') {
          moves.push({ nextId: rec.source, record: rec, direction: 'forward' });
        }
      }
    }
    moves.sort((a, b) => {
      if (a.nextId !== b.nextId) return a.nextId.localeCompare(b.nextId);
      if (a.direction !== b.direction) return a.direction === 'forward' ? -1 : 1;
      return a.record.id.localeCompare(b.record.id);
    });
    return moves;
  };

  function dfs(currentId: string, depth: number): void {
    if (explored >= MAX_EXPLORED_PATHS) return;
    if (depth > maxDepth) return;

    const moves = getMoves(currentId);
    for (const move of moves) {
      if (visited.has(move.nextId)) continue;
      const fromNode = adapter.nodeMap.get(currentId);
      const toNode = adapter.nodeMap.get(move.nextId);
      if (!fromNode || !toNode) continue;

      const step: RankedPathStep = {
        from: fromNode,
        to: toNode,
        record: move.record,
        direction: move.direction,
      };
      stack.push(step);

      if (move.nextId === targetId) {
        explored += 1;
        const edgeIds = stack.map((s) => s.record.id);
        const signature = edgeIds.join('|');
        if (!seenSignatures.has(signature)) {
          seenSignatures.add(signature);
          const stepsCopy = [...stack];
          const hasReverse = stepsCopy.some((s) => s.direction === 'reverse');
          const traversalKind: RankedPath['traversalKind'] =
            stepsCopy.length === 1 && !hasReverse
              ? 'direct'
              : hasReverse
                ? 'undirected'
                : 'directed';
          results.push({
            id: `path-${traversalKind}-${signature}`,
            nodeIds: [startId, ...stepsCopy.map((s) => s.to.id)],
            edgeIds,
            steps: stepsCopy,
            traversalKind,
            hopCount: stepsCopy.length,
            intermediateCount: Math.max(0, stepsCopy.length - 1),
            score: scorePath(stepsCopy, traversalKind),
            semanticSummary: summarizePath(stepsCopy),
          });
        }
      } else if (depth < maxDepth) {
        visited.add(move.nextId);
        dfs(move.nextId, depth + 1);
        visited.delete(move.nextId);
      }

      stack.pop();
    }
  }

  dfs(startId, 1);

  return results;
}

function buildDependencyChain(
  adapter: GraphAdapter,
  nodeId: string,
  maxDepth = 2,
): DependencyChain {
  const upstream: DependencyChain['upstream'] = [];
  const downstream: DependencyChain['downstream'] = [];

  const upVisited = new Set<string>([nodeId]);
  const upQueue: Array<{ id: string; depth: number }> = [{ id: nodeId, depth: 0 }];
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    if (curr.depth >= maxDepth) continue;
    for (const rec of adapter.outgoing.get(curr.id) ?? []) {
      if (upVisited.has(rec.target)) continue;
      upVisited.add(rec.target);
      const node = adapter.nodeMap.get(rec.target);
      if (node) {
        upstream.push({ node, depth: curr.depth + 1, via: rec });
        upQueue.push({ id: rec.target, depth: curr.depth + 1 });
      }
    }
  }

  const downVisited = new Set<string>([nodeId]);
  const downQueue: Array<{ id: string; depth: number }> = [{ id: nodeId, depth: 0 }];
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    if (curr.depth >= maxDepth) continue;
    for (const rec of adapter.incoming.get(curr.id) ?? []) {
      if (downVisited.has(rec.source)) continue;
      downVisited.add(rec.source);
      const node = adapter.nodeMap.get(rec.source);
      if (node) {
        downstream.push({ node, depth: curr.depth + 1, via: rec });
        downQueue.push({ id: rec.source, depth: curr.depth + 1 });
      }
    }
  }

  upstream.sort((a, b) => a.depth - b.depth || a.node.name.localeCompare(b.node.name));
  downstream.sort((a, b) => a.depth - b.depth || a.node.name.localeCompare(b.node.name));

  return { upstream, downstream };
}

function findSharedContext(
  adapter: GraphAdapter,
  nodeA: TechNode,
  nodeB: TechNode,
): SharedContextResult {
  const outA = new Map<string, RelationshipRecord>();
  const inA = new Map<string, RelationshipRecord>();
  const outB = new Map<string, RelationshipRecord>();
  const inB = new Map<string, RelationshipRecord>();

  for (const r of adapter.outgoing.get(nodeA.id) ?? []) outA.set(r.target, r);
  for (const r of adapter.incoming.get(nodeA.id) ?? []) inA.set(r.source, r);
  for (const r of adapter.outgoing.get(nodeB.id) ?? []) outB.set(r.target, r);
  for (const r of adapter.incoming.get(nodeB.id) ?? []) inB.set(r.source, r);

  const peerIds = new Set<string>([
    ...outA.keys(),
    ...inA.keys(),
  ]);

  const sharedNeighbors: SharedNeighborEntry[] = [];
  for (const peerId of peerIds) {
    if (peerId === nodeA.id || peerId === nodeB.id) continue;
    const touchesB = outB.has(peerId) || inB.has(peerId);
    if (!touchesB) continue;
    const peerNode = adapter.nodeMap.get(peerId);
    if (!peerNode) continue;

    let role: SharedNeighborEntry['role'] = 'shared_bridge';
    if (outA.has(peerId) && outB.has(peerId)) {
      role = 'common_dependency';
    } else if (inA.has(peerId) && inB.has(peerId)) {
      role = 'common_consumer';
    }

    sharedNeighbors.push({
      node: peerNode,
      relationFromA: outA.get(peerId) ?? inA.get(peerId) ?? null,
      relationFromB: outB.get(peerId) ?? inB.get(peerId) ?? null,
      role,
    });
  }

  sharedNeighbors.sort((a, b) => a.node.name.localeCompare(b.node.name));

  const pubA = new Set(nodeA.sources.map((s) => s.publisher));
  const sharedPublishers = Array.from(
    new Set(nodeB.sources.map((s) => s.publisher).filter((p) => pubA.has(p))),
  ).sort();

  return {
    sharedNeighbors,
    sameDomain: nodeA.domain === nodeB.domain,
    sameLayer: nodeA.layer === nodeB.layer,
    layerDelta: Math.abs(nodeA.layer - nodeB.layer),
    sharedPublishers,
  };
}

function findAlternatives(
  adapter: GraphAdapter,
  nodeA: TechNode,
  nodeB: TechNode,
): AlternativeCandidate[] {
  const candidates = new Map<string, AlternativeCandidate>();

  const checkExplicit = (sourceId: string) => {
    for (const r of adapter.outgoing.get(sourceId) ?? []) {
      if (r.type !== 'alternative_to') continue;
      if (r.target === nodeA.id || r.target === nodeB.id) continue;
      const peer = adapter.nodeMap.get(r.target);
      if (peer) {
        candidates.set(peer.id, {
          node: peer,
          basis: 'explicit_edge',
          note: r.explanation,
          explicitEdge: r,
        });
      }
    }
    for (const r of adapter.incoming.get(sourceId) ?? []) {
      if (r.type !== 'alternative_to') continue;
      if (r.source === nodeA.id || r.source === nodeB.id) continue;
      const peer = adapter.nodeMap.get(r.source);
      if (peer) {
        candidates.set(peer.id, {
          node: peer,
          basis: 'explicit_edge',
          note: r.explanation,
          explicitEdge: r,
        });
      }
    }
  };

  checkExplicit(nodeA.id);
  checkExplicit(nodeB.id);

  // Add domain + layer peers honestly labeled as non-interchangeable candidates
  const domains = new Set([nodeA.domain, nodeB.domain]);
  for (const node of adapter.nodes) {
    if (node.id === nodeA.id || node.id === nodeB.id || candidates.has(node.id)) continue;
    if (!domains.has(node.domain)) continue;
    const nearA = node.domain === nodeA.domain && Math.abs(node.layer - nodeA.layer) <= 0;
    const nearB = node.domain === nodeB.domain && Math.abs(node.layer - nodeB.layer) <= 0;
    if (nearA || nearB) {
      candidates.set(node.id, {
        node,
        basis: 'domain_and_layer_peer',
        note: `Same domain (${DOMAINS[node.domain].shortLabel}) and conceptual layer (Layer ${node.layer}). Does not imply drop-in interchangeability.`,
      });
    }
  }

  return Array.from(candidates.values()).sort((a, b) => {
    if (a.basis !== b.basis) return a.basis === 'explicit_edge' ? -1 : 1;
    return a.node.name.localeCompare(b.node.name);
  });
}

export function buildComparisonRows(
  nodeA: TechNode,
  nodeB: TechNode,
  adapter: GraphAdapter,
): ComparisonRow[] {
  const formatDeps = (id: string) => {
    const out = adapter.outgoing.get(id) ?? [];
    if (out.length === 0) return { text: 'Not documented', documented: false };
    return {
      text: out
        .map((r) => `${r.targetNode.name} (${RELATIONSHIPS[r.type].label})`)
        .join(', '),
      documented: true,
    };
  };

  const formatIncoming = (id: string) => {
    const inc = adapter.incoming.get(id) ?? [];
    if (inc.length === 0) return { text: 'Not documented', documented: false };
    return {
      text: inc
        .map((r) => `${r.sourceNode.name} (${RELATIONSHIPS[r.type].label})`)
        .join(', '),
      documented: true,
    };
  };

  const formatStandards = (node: TechNode) => {
    const std = node.sources
      .filter((s) => /rfc|iso|ieee|spec|standard|khronos|w3c|ietf|posix/i.test(`${s.label} ${s.publisher}`))
      .map((s) => s.label);
    if (std.length === 0) return { text: 'Not documented', documented: false };
    return { text: std.join('; '), documented: true };
  };

  const formatRelated = (id: string) => {
    const set = new Set<string>();
    for (const r of adapter.outgoing.get(id) ?? []) set.add(r.targetNode.name);
    for (const r of adapter.incoming.get(id) ?? []) set.add(r.sourceNode.name);
    if (set.size === 0) return { text: 'Not documented', documented: false };
    return { text: Array.from(set).sort().join(', '), documented: true };
  };

  const depsA = formatDeps(nodeA.id);
  const depsB = formatDeps(nodeB.id);
  const incA = formatIncoming(nodeA.id);
  const incB = formatIncoming(nodeB.id);
  const stdA = formatStandards(nodeA);
  const stdB = formatStandards(nodeB);
  const relA = formatRelated(nodeA.id);
  const relB = formatRelated(nodeB.id);

  return [
    {
      property: 'Technology category',
      valueA: DOMAINS[nodeA.domain].label,
      valueB: DOMAINS[nodeB.domain].label,
      documentedA: true,
      documentedB: true,
    },
    {
      property: 'Primary purpose',
      valueA: nodeA.summary,
      valueB: nodeB.summary,
      documentedA: true,
      documentedB: true,
    },
    {
      property: 'Architectural layer',
      valueA: `Layer ${nodeA.layer} of 5`,
      valueB: `Layer ${nodeB.layer} of 5`,
      documentedA: true,
      documentedB: true,
    },
    {
      property: 'Abstraction level',
      valueA: ABSTRACTION_LABELS[nodeA.layer] ?? 'Not documented',
      valueB: ABSTRACTION_LABELS[nodeB.layer] ?? 'Not documented',
      documentedA: Boolean(ABSTRACTION_LABELS[nodeA.layer]),
      documentedB: Boolean(ABSTRACTION_LABELS[nodeB.layer]),
    },
    {
      property: 'Dependencies (outgoing)',
      valueA: depsA.text,
      valueB: depsB.text,
      documentedA: depsA.documented,
      documentedB: depsB.documented,
    },
    {
      property: 'Consumers / dependents',
      valueA: incA.text,
      valueB: incB.text,
      documentedA: incA.documented,
      documentedB: incB.documented,
    },
    {
      property: 'Supported environments',
      valueA: 'Not documented',
      valueB: 'Not documented',
      documentedA: false,
      documentedB: false,
    },
    {
      property: 'Standards & specifications',
      valueA: stdA.text,
      valueB: stdB.text,
      documentedA: stdA.documented,
      documentedB: stdB.documented,
    },
    {
      property: 'Typical use cases',
      valueA: 'Not documented',
      valueB: 'Not documented',
      documentedA: false,
      documentedB: false,
    },
    {
      property: 'Limitations',
      valueA: 'Not documented',
      valueB: 'Not documented',
      documentedA: false,
      documentedB: false,
    },
    {
      property: 'Related technologies',
      valueA: relA.text,
      valueB: relB.text,
      documentedA: relA.documented,
      documentedB: relB.documented,
    },
  ];
}

function getDirectNeighbors(adapter: GraphAdapter, nodeId: string): TechNode[] {
  const map = new Map<string, TechNode>();
  for (const r of adapter.outgoing.get(nodeId) ?? []) map.set(r.target, r.targetNode);
  for (const r of adapter.incoming.get(nodeId) ?? []) map.set(r.source, r.sourceNode);
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function emptyShared(): SharedContextResult {
  return {
    sharedNeighbors: [],
    sameDomain: false,
    sameLayer: false,
    layerDelta: 0,
    sharedPublishers: [],
  };
}

/**
 * Deterministic, cached relationship analyzer over MOIRAI's static catalog.
 * Never invents relationships, specifications, or unsupported compatibility claims.
 */
export function analyzeRelationship(
  catalog: TechCatalog,
  endpointAId: string | null,
  endpointBId: string | null,
): RelationshipAnalysis {
  const adapter = createGraphAdapter(catalog);
  const cacheKey = `${endpointAId ?? ''}::${endpointBId ?? ''}`;

  let catMap = analysisCache.get(catalog);
  if (!catMap) {
    catMap = new Map();
    analysisCache.set(catalog, catMap);
  }
  const hit = catMap.get(cacheKey);
  if (hit) return hit;

  const nodeA = endpointAId ? adapter.nodeMap.get(endpointAId) ?? null : null;
  const nodeB = endpointBId ? adapter.nodeMap.get(endpointBId) ?? null : null;

  if (!nodeA || !nodeB) {
    const result: RelationshipAnalysis = {
      status: 'invalid',
      endpointA: nodeA,
      endpointB: nodeB,
      directRelations: [],
      paths: [],
      dependenciesA: nodeA ? buildDependencyChain(adapter, nodeA.id) : { upstream: [], downstream: [] },
      dependenciesB: nodeB ? buildDependencyChain(adapter, nodeB.id) : { upstream: [], downstream: [] },
      sharedContext: emptyShared(),
      alternatives: [],
      comparisonRows: [],
      relatedWhenNone: {
        aroundA: nodeA ? getDirectNeighbors(adapter, nodeA.id) : [],
        aroundB: nodeB ? getDirectNeighbors(adapter, nodeB.id) : [],
      },
      message: 'Select two valid technologies from the catalog to analyze their relationship.',
    };
    catMap.set(cacheKey, result);
    return result;
  }

  if (nodeA.id === nodeB.id) {
    const result: RelationshipAnalysis = {
      status: 'self',
      endpointA: nodeA,
      endpointB: nodeB,
      directRelations: [],
      paths: [],
      dependenciesA: buildDependencyChain(adapter, nodeA.id),
      dependenciesB: buildDependencyChain(adapter, nodeB.id),
      sharedContext: findSharedContext(adapter, nodeA, nodeB),
      alternatives: findAlternatives(adapter, nodeA, nodeB),
      comparisonRows: buildComparisonRows(nodeA, nodeB, adapter),
      relatedWhenNone: {
        aroundA: getDirectNeighbors(adapter, nodeA.id),
        aroundB: [],
      },
      message: `${nodeA.name} is selected for both endpoints. Choose a different second technology to compare connections.`,
    };
    catMap.set(cacheKey, result);
    return result;
  }

  const directRelations = adapter.records.filter(
    (r) =>
      (r.source === nodeA.id && r.target === nodeB.id) ||
      (r.source === nodeB.id && r.target === nodeA.id),
  );

  // Strict directed paths first (A -> B), then reverse directed (B -> A), then undirected structural paths
  const forwardDirected = findSimplePaths(adapter, nodeA.id, nodeB.id, false, MAX_PATH_DEPTH);
  const reverseDirected = findSimplePaths(adapter, nodeB.id, nodeA.id, false, MAX_PATH_DEPTH).map(
    (p) => ({
      ...p,
      id: `rev-${p.id}`,
      // Reverse node sequence so UI displays from A to B with explicit reverse direction flags
      nodeIds: [...p.nodeIds].reverse(),
      edgeIds: [...p.edgeIds].reverse(),
      steps: [...p.steps]
        .reverse()
        .map((s) => ({ from: s.to, to: s.from, record: s.record, direction: 'reverse' as const })),
      traversalKind: 'undirected' as const,
      score: Math.max(1, Number((p.score - 12).toFixed(2))),
    }),
  );
  const undirectedPaths =
    forwardDirected.length === 0 && reverseDirected.length === 0
      ? findSimplePaths(adapter, nodeA.id, nodeB.id, true, 6)
      : [];

  const merged = new Map<string, RankedPath>();
  for (const p of [...forwardDirected, ...reverseDirected, ...undirectedPaths]) {
    const key = p.edgeIds.join('|');
    const existing = merged.get(key);
    if (!existing || p.score > existing.score) {
      merged.set(key, p);
    }
  }

  const rankedPaths = Array.from(merged.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.hopCount !== b.hopCount) return a.hopCount - b.hopCount;
      return a.id.localeCompare(b.id);
    })
    .slice(0, MAX_RANKED_PATHS);

  const hasDirect = directRelations.length > 0;
  const hasDirectedIndirect = rankedPaths.some(
    (p) => p.traversalKind === 'directed' || p.traversalKind === 'direct',
  );
  const hasUndirected = rankedPaths.length > 0;

  let status: RelationshipAnalysis['status'] = 'none';
  let message = NO_DOCUMENTED_RELATIONSHIP_MESSAGE;

  if (hasDirect) {
    status = 'direct';
    message = `${directRelations.length} direct documented ${
      directRelations.length === 1 ? 'relationship links' : 'relationships link'
    } ${nodeA.name} and ${nodeB.name}.`;
  } else if (hasDirectedIndirect) {
    status = 'indirect_directed';
    message = `${nodeA.name} connects to ${nodeB.name} indirectly across ${
      rankedPaths[0].hopCount
    } documented ${rankedPaths[0].hopCount === 1 ? 'step' : 'steps'}.`;
  } else if (hasUndirected) {
    status = 'indirect_undirected';
    message = `No single-direction path runs from ${nodeA.name} to ${nodeB.name}; ${rankedPaths.length} structural ${
      rankedPaths.length === 1 ? 'path connects' : 'paths connect'
    } them via reverse links.`;
  }

  const result: RelationshipAnalysis = {
    status,
    endpointA: nodeA,
    endpointB: nodeB,
    directRelations,
    paths: rankedPaths,
    dependenciesA: buildDependencyChain(adapter, nodeA.id),
    dependenciesB: buildDependencyChain(adapter, nodeB.id),
    sharedContext: findSharedContext(adapter, nodeA, nodeB),
    alternatives: findAlternatives(adapter, nodeA, nodeB),
    comparisonRows: buildComparisonRows(nodeA, nodeB, adapter),
    relatedWhenNone: {
      aroundA: getDirectNeighbors(adapter, nodeA.id),
      aroundB: getDirectNeighbors(adapter, nodeB.id),
    },
    message,
  };

  catMap.set(cacheKey, result);
  return result;
}
