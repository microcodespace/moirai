import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findShortestPath,
  getImmediateNeighbors,
  loadCatalog,
  type TechCatalog,
} from '../lib/graph';

describe('MOIRAI pathfinding', () => {
  it('finds a valid multi-hop directed path from LLM to Parallel Computing', () => {
    const catalog = loadCatalog();
    const result = findShortestPath(catalog, 'llm', 'parallel-computing', 'directed');
    assert.equal(result.found, true);
    assert.equal(result.nodeIds[0], 'llm');
    assert.equal(result.nodeIds[result.nodeIds.length - 1], 'parallel-computing');
    assert.equal(result.steps.length, result.nodeIds.length - 1);
    assert.ok(result.steps.every((s) => s.direction === 'forward'));
    assert.ok(result.steps.every((s) => s.edge.explanation.length > 0));
  });

  it('finds a valid directed cross-domain path from Kubernetes to MOSFET Transistor', () => {
    const catalog = loadCatalog();
    const result = findShortestPath(catalog, 'kubernetes', 'transistor', 'directed');
    assert.equal(result.found, true);
    assert.ok(result.steps.length >= 3);
    assert.equal(result.nodeIds[0], 'kubernetes');
    assert.equal(result.nodeIds[result.nodeIds.length - 1], 'transistor');
  });

  it('explains when directionality prevents a directed path but undirected path exists', () => {
    const catalog = loadCatalog();
    // Transistor has outgoing edge only to logic-gate, and cannot reach kubernetes along forward edges
    const directed = findShortestPath(catalog, 'transistor', 'kubernetes', 'directed');
    assert.equal(directed.found, false);
    assert.equal(directed.undirectedAlternativeExists, true);
    assert.ok(directed.reason?.includes('undirected'));

    const undirected = findShortestPath(catalog, 'transistor', 'kubernetes', 'undirected');
    assert.equal(undirected.found, true);
    assert.ok(undirected.steps.some((s) => s.direction === 'reverse'));
  });

  it('returns a clear no-path state for disconnected nodes', () => {
    const synthetic: TechCatalog = {
      schemaVersion: '1.0.0',
      catalogVersion: 'test',
      title: 'Test Catalog',
      description: 'Disconnected graph test fixture.',
      nodes: [
        {
          id: 'alpha',
          name: 'Alpha',
          aliases: [],
          domain: 'hardware',
          layer: 0,
          summary: 'Isolated test technology node alpha.',
          sources: [{ label: 'Test', url: 'https://example.com/a', publisher: 'Test' }],
        },
        {
          id: 'beta',
          name: 'Beta',
          aliases: [],
          domain: 'cloud',
          layer: 5,
          summary: 'Isolated test technology node beta.',
          sources: [{ label: 'Test', url: 'https://example.com/b', publisher: 'Test' }],
        },
      ],
      edges: [],
    };

    const result = findShortestPath(synthetic, 'alpha', 'beta', 'undirected');
    assert.equal(result.found, false);
    assert.equal(result.steps.length, 0);
    assert.ok(result.reason?.includes('No undirected relationship path'));
  });

  it('handles start equal to target cleanly', () => {
    const catalog = loadCatalog();
    const result = findShortestPath(catalog, 'cpu', 'cpu', 'directed');
    assert.equal(result.found, true);
    assert.deepEqual(result.nodeIds, ['cpu']);
    assert.equal(result.steps.length, 0);
  });

  it('computes immediate incoming and outgoing neighbors accurately', () => {
    const catalog = loadCatalog();
    const neighbors = getImmediateNeighbors('transformer', catalog.edges);
    assert.equal(neighbors.nodeIds.has('transformer'), true);
    assert.equal(neighbors.nodeIds.has('attention-mechanism'), true);
    assert.equal(neighbors.nodeIds.has('llm'), true);
    assert.equal(neighbors.nodeIds.has('kubernetes'), false);
  });
});
