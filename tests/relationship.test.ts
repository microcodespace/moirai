import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, type TechCatalog } from '../lib/graph';
import {
  NO_DOCUMENTED_RELATIONSHIP_MESSAGE,
  analyzeRelationship,
  buildRelationshipSharePath,
  computeRelationshipLayout,
  createGraphAdapter,
  parseRelationshipParams,
} from '../lib/relationship';

function makeDisconnectedCatalog(): TechCatalog {
  return {
    schemaVersion: '1.0.0',
    catalogVersion: 'test',
    title: 'Synthetic disconnected',
    description: 'Isolated test graph',
    nodes: [
      {
        id: 'alpha',
        name: 'Alpha',
        aliases: [],
        domain: 'hardware',
        layer: 0,
        summary: 'Alpha node.',
        sources: [{ label: 'Alpha Doc', url: 'https://example.com/a', publisher: 'PubA' }],
      },
      {
        id: 'alpha-peer',
        name: 'Alpha Peer',
        aliases: [],
        domain: 'hardware',
        layer: 0,
        summary: 'Neighbor of alpha.',
        sources: [{ label: 'Alpha Peer Doc', url: 'https://example.com/ap', publisher: 'PubA' }],
      },
      {
        id: 'beta',
        name: 'Beta',
        aliases: [],
        domain: 'cloud',
        layer: 5,
        summary: 'Isolated beta node.',
        sources: [{ label: 'Beta Doc', url: 'https://example.com/b', publisher: 'PubB' }],
      },
      {
        id: 'beta-peer',
        name: 'Beta Peer',
        aliases: [],
        domain: 'cloud',
        layer: 5,
        summary: 'Neighbor of beta.',
        sources: [{ label: 'Beta Peer Doc', url: 'https://example.com/bp', publisher: 'PubB' }],
      },
      {
        id: 'beta-alt',
        name: 'Beta Alt',
        aliases: [],
        domain: 'cloud',
        layer: 5,
        summary: 'Explicit alternative to beta.',
        sources: [{ label: 'Beta Alt Doc', url: 'https://example.com/ba', publisher: 'PubB' }],
      },
    ],
    edges: [
      {
        id: 'e-alpha-peer',
        source: 'alpha',
        target: 'alpha-peer',
        type: 'uses',
        explanation: 'Alpha uses Alpha Peer.',
      },
      {
        id: 'e-beta-peer',
        source: 'beta',
        target: 'beta-peer',
        type: 'uses',
        explanation: 'Beta uses Beta Peer.',
      },
      {
        id: 'e-beta-alt',
        source: 'beta',
        target: 'beta-alt',
        type: 'alternative_to',
        explanation: 'Explicit alternative relationship.',
      },
    ],
  };
}

describe('MOIRAI Phase 06 relationship engine & layout', () => {
  it('preserves untouched 68-node, 112-relationship catalog and adapts deterministically', () => {
    const catalog = loadCatalog();
    assert.equal(catalog.nodes.length, 68);
    assert.equal(catalog.edges.length, 112);

    const adapter = createGraphAdapter(catalog);
    assert.equal(adapter.nodes.length, 68);
    assert.equal(adapter.records.length, 112);
    assert.equal(adapter.records[0].applicability, 'Not documented');
    assert.equal(adapter.records[0].verificationStatus, 'curated');
  });

  it('detects direct documented relationships and preserves metadata', () => {
    const catalog = loadCatalog();
    const result = analyzeRelationship(catalog, 'transformer', 'attention-mechanism');

    assert.equal(result.status, 'direct');
    assert.ok(result.directRelations.length >= 1);
    assert.ok(result.paths.length >= 1);
    assert.equal(result.paths[0].hopCount, 1);
    assert.ok(result.comparisonRows.length === 11);
  });

  it('distinguishes directed indirect paths from reverse/undirected paths', () => {
    const catalog = loadCatalog();

    // High-level -> low-level follows catalog edge direction
    const forward = analyzeRelationship(catalog, 'kubernetes', 'transistor');
    assert.equal(forward.status, 'indirect_directed');
    assert.ok(forward.paths.length >= 1);
    assert.equal(forward.paths[0].traversalKind, 'directed');
    assert.ok(forward.paths[0].hopCount >= 2);

    // Reverse query explicitly flags reverse traversal rather than claiming forward direction
    const reverse = analyzeRelationship(catalog, 'transistor', 'kubernetes');
    assert.equal(reverse.status, 'indirect_undirected');
    assert.ok(reverse.paths.length >= 1);
    assert.equal(reverse.paths[0].traversalKind, 'undirected');
    assert.ok(reverse.paths[0].steps.some((step) => step.direction === 'reverse'));
  });

  it('returns identical cached analysis and deterministic ranked path ordering', () => {
    const catalog = loadCatalog();
    const first = analyzeRelationship(catalog, 'llm', 'parallel-computing');
    const second = analyzeRelationship(catalog, 'llm', 'parallel-computing');

    assert.equal(first, second);
    assert.ok(first.paths.length >= 1);
    for (let i = 1; i < first.paths.length; i += 1) {
      assert.ok(first.paths[i - 1].score >= first.paths[i].score);
    }
  });

  it('handles identical endpoints (self) and invalid IDs honestly', () => {
    const catalog = loadCatalog();
    const selfRes = analyzeRelationship(catalog, 'cpu', 'cpu');
    assert.equal(selfRes.status, 'self');
    assert.equal(selfRes.directRelations.length, 0);
    assert.equal(selfRes.paths.length, 0);

    const invalidRes = analyzeRelationship(catalog, 'cpu', 'non-existent-node');
    assert.equal(invalidRes.status, 'invalid');
    assert.equal(invalidRes.comparisonRows.length, 0);
  });

  it('reports exact empty message for disconnected nodes without inventing edges', () => {
    const synth = makeDisconnectedCatalog();
    const result = analyzeRelationship(synth, 'alpha', 'beta');

    assert.equal(result.status, 'none');
    assert.equal(result.message, NO_DOCUMENTED_RELATIONSHIP_MESSAGE);
    assert.equal(result.message, 'No documented relationship in the current atlas.');
    assert.equal(result.directRelations.length, 0);
    assert.equal(result.paths.length, 0);
    assert.ok(result.relatedWhenNone.aroundA.some((n) => n.id === 'alpha-peer'));
    assert.ok(result.relatedWhenNone.aroundB.some((n) => n.id === 'beta-peer'));
  });

  it('honestly separates explicit alternatives from domain/layer peers and flags undocumented fields', () => {
    const synth = makeDisconnectedCatalog();
    const result = analyzeRelationship(synth, 'alpha', 'beta');

    const explicitAlt = result.alternatives.find((a) => a.node.id === 'beta-alt');
    const peerAlt = result.alternatives.find((a) => a.node.id === 'beta-peer');

    assert.ok(explicitAlt);
    assert.equal(explicitAlt.basis, 'explicit_edge');
    assert.ok(peerAlt);
    assert.equal(peerAlt.basis, 'domain_and_layer_peer');
    assert.ok(peerAlt.note.includes('Does not imply drop-in interchangeability'));

    const envRow = result.comparisonRows.find((r) => r.property === 'Supported environments');
    assert.ok(envRow);
    assert.equal(envRow.valueA, 'Not documented');
    assert.equal(envRow.documentedA, false);
  });

  it('computes shared context accurately (neighbors, layer delta, sameDomain)', () => {
    const catalog = loadCatalog();
    const res = analyzeRelationship(catalog, 'cpu', 'gpu');

    assert.equal(res.sharedContext.sameDomain, true);
    assert.equal(typeof res.sharedContext.layerDelta, 'number');
    assert.ok(Array.isArray(res.sharedContext.sharedNeighbors));
    assert.ok(Array.isArray(res.sharedContext.sharedPublishers));
  });

  it('computes deterministic 3-layer spatial/2D layouts and respects showContextLayer toggle', () => {
    const catalog = loadCatalog();
    const adapter = createGraphAdapter(catalog);
    const analysis = analyzeRelationship(catalog, 'kubernetes', 'transistor');

    const withContextA = computeRelationshipLayout(
      analysis,
      'path',
      0,
      true,
      adapter.nodes,
      adapter.records,
    );
    const withContextB = computeRelationshipLayout(
      analysis,
      'path',
      0,
      true,
      adapter.nodes,
      adapter.records,
    );
    assert.deepEqual(withContextA.nodes, withContextB.nodes);
    assert.deepEqual(withContextA.edges, withContextB.edges);

    const noContext = computeRelationshipLayout(
      analysis,
      'path',
      0,
      false,
      adapter.nodes,
      adapter.records,
    );
    assert.ok(withContextA.nodes.length > noContext.nodes.length);
    assert.equal(noContext.nodes.filter((n) => n.layerGroup === 'context').length, 0);

    const nodeA = noContext.nodeMap.get('kubernetes');
    const nodeB = noContext.nodeMap.get('transistor');
    assert.ok(nodeA && nodeA.layerGroup === 'endpointA');
    assert.ok(nodeB && nodeB.layerGroup === 'endpointB');
    assert.ok(nodeA.pos3d.x < nodeB.pos3d.x);
    assert.ok(nodeA.pos2d.x < nodeB.pos2d.x);
  });

  it('validates shareable URL params safely against known catalog IDs', () => {
    const catalog = loadCatalog();
    const valid = new Set(catalog.nodes.map((n) => n.id));
    const params = new URLSearchParams('a=cpu&b=invalid-id&mode=shared');
    const parsed = parseRelationshipParams(params, valid);

    assert.equal(parsed.endpointA, 'cpu');
    assert.equal(parsed.endpointB, undefined);
    assert.equal(parsed.mode, 'shared');

    const sharePath = buildRelationshipSharePath('cpu', 'gpu', 'direct');
    assert.equal(sharePath, '/explore?a=cpu&b=gpu&mode=direct');
  });
});
