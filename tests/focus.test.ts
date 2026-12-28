import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_FOCUS_STATE,
  chooseEdgeHandles,
  collapseFocusNode,
  computeFocusLayout,
  enterFocusMode,
  exitFocusMode,
  expandFocusNode,
  loadCatalog,
  resolveFocusSubgraph,
} from '../lib/graph';

describe('MOIRAI focus exploration mode', () => {
  it('starts focused on the selected node and reveals its immediate relationships', () => {
    const catalog = loadCatalog();
    const state = enterFocusMode('transformer', catalog);

    assert.equal(state.active, true);
    assert.equal(state.anchorId, 'transformer');
    assert.deepEqual(state.expandedIds, ['transformer']);

    const subgraph = resolveFocusSubgraph(catalog, state);
    assert.equal(subgraph.anchor?.id, 'transformer');
    assert.equal(subgraph.visibleNodeIds.has('transformer'), true);
    assert.equal(subgraph.visibleNodeIds.has('attention-mechanism'), true);
    assert.equal(subgraph.visibleNodeIds.has('llm'), true);
    // Distant unrelated nodes must not appear in initial single-node focus
    assert.equal(subgraph.visibleNodeIds.has('kubernetes'), false);
    // Every visible edge must touch an expanded node
    assert.ok(
      subgraph.edges.every(
        (e) => subgraph.expandedIds.has(e.source) || subgraph.expandedIds.has(e.target),
      ),
    );
  });

  it('ignores invalid node IDs when entering focus mode', () => {
    const catalog = loadCatalog();
    const state = enterFocusMode('does-not-exist', catalog);
    assert.deepEqual(state, INITIAL_FOCUS_STATE);
  });

  it('expands one node at a time idempotently and adds only its direct neighborhood', () => {
    const catalog = loadCatalog();
    const initial = enterFocusMode('transformer', catalog);
    const before = resolveFocusSubgraph(catalog, initial);
    assert.equal(before.visibleNodeIds.has('inference-engine'), false);

    // Expanding 'llm' brings in 'inference-engine'
    const expanded = expandFocusNode(initial, 'llm', catalog);
    assert.deepEqual(expanded.expandedIds, ['transformer', 'llm']);

    const after = resolveFocusSubgraph(catalog, expanded);
    assert.equal(after.visibleNodeIds.has('inference-engine'), true);
    assert.ok(after.nodes.length > before.nodes.length);
    assert.ok(after.edges.length > before.edges.length);

    // Expanding again is a no-op
    const repeated = expandFocusNode(expanded, 'llm', catalog);
    assert.equal(repeated, expanded);
  });

  it('collapses an expanded node and hides unshared leaf nodes while preserving anchor', () => {
    const catalog = loadCatalog();
    const initial = enterFocusMode('transformer', catalog);
    const expanded = expandFocusNode(initial, 'llm', catalog);
    const withLlm = resolveFocusSubgraph(catalog, expanded);
    assert.equal(withLlm.visibleNodeIds.has('inference-engine'), true);

    const collapsed = collapseFocusNode(expanded, 'llm');
    assert.deepEqual(collapsed.expandedIds, ['transformer']);

    const afterCollapse = resolveFocusSubgraph(catalog, collapsed);
    assert.equal(afterCollapse.visibleNodeIds.has('transformer'), true);
    assert.equal(afterCollapse.visibleNodeIds.has('llm'), true);
    assert.equal(afterCollapse.visibleNodeIds.has('inference-engine'), false);
  });

  it('keeps the anchor node visible even if the anchor itself is collapsed', () => {
    const catalog = loadCatalog();
    const entered = enterFocusMode('cpu', catalog);
    const collapsedAnchor = collapseFocusNode(entered, 'cpu');
    const subgraph = resolveFocusSubgraph(catalog, collapsedAnchor);

    assert.equal(collapsedAnchor.active, true);
    assert.deepEqual(collapsedAnchor.expandedIds, []);
    assert.deepEqual(subgraph.nodes.map((n) => n.id), ['cpu']);
    assert.equal(subgraph.edges.length, 0);
    assert.equal(subgraph.expandableIds.has('cpu'), true);
  });

  it('returns cleanly to full atlas state on exit', () => {
    const exited = exitFocusMode();
    assert.equal(exited.active, false);
    assert.equal(exited.anchorId, null);
    assert.deepEqual(exited.expandedIds, []);

    const catalog = loadCatalog();
    const subgraph = resolveFocusSubgraph(catalog, exited);
    assert.equal(subgraph.anchor, null);
    assert.equal(subgraph.nodes.length, 0);
    assert.equal(subgraph.edges.length, 0);
  });

  it('produces non-overlapping concentric positions for focus layout', () => {
    const catalog = loadCatalog();
    const s1 = enterFocusMode('os-kernel', catalog);
    const s2 = expandFocusNode(s1, 'cpu', catalog);
    const subgraph = resolveFocusSubgraph(catalog, s2);
    const layout = computeFocusLayout(subgraph);

    assert.equal(layout.nodes.length, subgraph.nodes.length);

    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
        const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y;
        assert.equal(
          overlapsX && overlapsY,
          false,
          `Focus layout nodes "${a.node.id}" and "${b.node.id}" overlap`,
        );
      }
    }
  });

  it('routes intra-column edges vertically and cross-domain edges horizontally', () => {
    const vertical = chooseEdgeHandles(
      { x: 100, y: 100, width: 208, height: 66 },
      { x: 100, y: 260, width: 208, height: 66 },
    );
    assert.deepEqual(vertical, {
      sourceHandle: 'bottom-source',
      targetHandle: 'top-target',
    });

    const verticalUp = chooseEdgeHandles(
      { x: 100, y: 300, width: 208, height: 66 },
      { x: 100, y: 100, width: 208, height: 66 },
    );
    assert.deepEqual(verticalUp, {
      sourceHandle: 'top-source',
      targetHandle: 'bottom-target',
    });

    const rightwards = chooseEdgeHandles(
      { x: 0, y: 100, width: 208, height: 66 },
      { x: 400, y: 120, width: 208, height: 66 },
    );
    assert.deepEqual(rightwards, {
      sourceHandle: 'right-source',
      targetHandle: 'left-target',
    });

    const leftwards = chooseEdgeHandles(
      { x: 400, y: 100, width: 208, height: 66 },
      { x: 0, y: 120, width: 208, height: 66 },
    );
    assert.deepEqual(leftwards, {
      sourceHandle: 'left-source',
      targetHandle: 'right-target',
    });
  });
});
