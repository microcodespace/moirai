import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import catalogJson from '../data/catalog.json';
import {
  DOMAIN_IDS,
  computeAtlasLayout,
  filterGraphByDomains,
  loadCatalog,
  searchNodes,
  validateCatalog,
} from '../lib/graph';

describe('MOIRAI catalog validation', () => {
  it('validates the bundled catalog cleanly with zero issues', () => {
    const result = validateCatalog(catalogJson);
    assert.equal(
      result.valid,
      true,
      `Expected valid catalog, got issues: ${JSON.stringify(result.issues)}`,
    );
    assert.equal(result.issues.length, 0);
  });

  it('contains at least 60 documented nodes across all 8 domains', () => {
    const result = validateCatalog(catalogJson);
    assert.ok(result.stats.nodeCount >= 60, `Expected >= 60 nodes, got ${result.stats.nodeCount}`);
    for (const domainId of DOMAIN_IDS) {
      assert.ok(
        result.stats.domainCounts[domainId] >= 1,
        `Expected domain "${domainId}" to contain at least 1 node`,
      );
    }
  });

  it('includes all key documented foundational relationships', () => {
    const catalog = loadCatalog();
    const hasEdge = (source: string, target: string, type: string) =>
      catalog.edges.some((e) => e.source === source && e.target === target && e.type === type);

    assert.equal(hasEdge('cpu', 'isa', 'implements'), true);
    assert.equal(hasEdge('compiler', 'machine-code', 'transforms_into'), true);
    assert.equal(hasEdge('os-kernel', 'hal', 'abstracts'), true);
    assert.equal(hasEdge('gpu', 'parallel-computing', 'enables'), true);
    assert.equal(hasEdge('transformer', 'attention-mechanism', 'uses'), true);
    assert.equal(hasEdge('robot-controller', 'embedded-processor', 'executes_on'), true);
    assert.equal(hasEdge('database', 'storage-engine', 'stores_with'), true);
  });

  it('rejects duplicate node IDs', () => {
    const broken = structuredClone(catalogJson);
    broken.nodes.push({ ...broken.nodes[0] });
    const result = validateCatalog(broken);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((i) => i.message.includes('Duplicate node ID')));
  });

  it('rejects edges referencing missing nodes', () => {
    const broken = structuredClone(catalogJson);
    broken.edges.push({
      id: 'e-dangling',
      source: 'cpu',
      target: 'nonexistent-tech',
      type: 'uses',
      explanation: 'References a missing target node for validation test.',
    });
    const result = validateCatalog(broken);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((i) => i.message.includes('missing target node')));
  });

  it('rejects self-loops and unknown relationship types', () => {
    const broken = structuredClone(catalogJson);
    broken.edges.push({
      id: 'e-self',
      source: 'cpu',
      target: 'cpu',
      type: 'depends_on_invalid',
      explanation: 'Invalid self-loop and unknown relationship type test.',
    });
    const result = validateCatalog(broken);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((i) => i.message.includes('Self-loop')));
    assert.ok(result.issues.some((i) => i.message.includes('Unknown relationship type')));
  });

  it('produces non-overlapping layout coordinates for every node', () => {
    const catalog = loadCatalog();
    const layout = computeAtlasLayout(catalog.nodes);
    assert.equal(layout.nodes.length, catalog.nodes.length);

    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
        const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y;
        assert.equal(
          overlapsX && overlapsY,
          false,
          `Nodes "${a.node.id}" and "${b.node.id}" overlap in layout`,
        );
      }
    }
  });
});

describe('MOIRAI filtering and search', () => {
  it('filters graph by domain while keeping only edges with both endpoints visible', () => {
    const catalog = loadCatalog();
    const filtered = filterGraphByDomains(catalog, ['databases']);
    assert.ok(filtered.nodes.length > 0);
    assert.ok(filtered.nodes.every((n) => n.domain === 'databases'));
    assert.ok(
      filtered.edges.every(
        (e) => filtered.visibleNodeIds.has(e.source) && filtered.visibleNodeIds.has(e.target),
      ),
    );
  });

  it('matches technologies by alias and tracks matches hidden by domain filter', () => {
    const catalog = loadCatalog();
    const fullSearch = searchNodes(catalog, 'K8s', [...DOMAIN_IDS]);
    assert.equal(fullSearch.visible[0]?.node.id, 'kubernetes');
    assert.equal(fullSearch.visible[0]?.matchedAlias, 'K8s');

    const filteredSearch = searchNodes(catalog, 'K8s', ['hardware']);
    assert.equal(filteredSearch.visible.length, 0);
    assert.equal(filteredSearch.hiddenCount, 1);
  });
});
