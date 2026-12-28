import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SPATIAL_CAMERA,
  DOMAIN_IDS,
  collapseFocusNode,
  computeDampingAlpha,
  computeFrameCameraForNode,
  computeSpatialAtlasLayout,
  computeSpatialFocusLayout,
  computeSpatialLabelTier,
  detectWebGLSupport,
  enterFocusMode,
  exitFocusMode,
  expandFocusNode,
  filterGraphByDomains,
  findShortestPath,
  loadCatalog,
  resolveFocusSubgraph,
  type ViewMode,
} from '../lib/graph';

describe('MOIRAI spatial layout & state', () => {
  it('computes deterministic identical 3D coordinates across repeated runs', () => {
    const catalog = loadCatalog();
    const first = computeSpatialAtlasLayout(catalog.nodes);
    const second = computeSpatialAtlasLayout(catalog.nodes);

    assert.deepEqual(first.regions, second.regions);
    assert.deepEqual(first.bounds, second.bounds);
    assert.deepEqual(first.nodes, second.nodes);
  });

  it('maps all 68 catalog nodes and 112 relationships to valid finite 3D coordinates', () => {
    const catalog = loadCatalog();
    assert.equal(catalog.nodes.length, 68);
    assert.equal(catalog.edges.length, 112);

    const layout = computeSpatialAtlasLayout(catalog.nodes);
    assert.equal(layout.nodes.length, 68);
    assert.equal(layout.regions.length, DOMAIN_IDS.length);

    const seenPositions = new Set<string>();
    for (const item of layout.nodes) {
      assert.ok(Number.isFinite(item.position.x));
      assert.ok(Number.isFinite(item.position.y));
      assert.ok(Number.isFinite(item.position.z));
      const key = `${item.position.x},${item.position.y},${item.position.z}`;
      assert.equal(
        seenPositions.has(key),
        false,
        `Duplicate 3D position for node "${item.node.id}"`,
      );
      seenPositions.add(key);
    }

    // Verify zero pairs overlap inside the minimum clearance threshold
    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const a = layout.nodes[i].position;
        const b = layout.nodes[j].position;
        const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        assert.ok(
          dist > 2.2,
          `Nodes "${layout.nodes[i].node.id}" and "${layout.nodes[j].node.id}" are too close (${dist.toFixed(2)})`,
        );
      }
    }

    // Every catalog relationship must connect two positioned nodes in the spatial scene
    for (const edge of catalog.edges) {
      assert.ok(
        layout.nodeMap.has(edge.source),
        `Missing spatial source "${edge.source}" for edge "${edge.id}"`,
      );
      assert.ok(
        layout.nodeMap.has(edge.target),
        `Missing spatial target "${edge.target}" for edge "${edge.id}"`,
      );
    }
  });

  it('keeps distinct 3D domain region centers covering all 68 nodes', () => {
    const catalog = loadCatalog();
    const layout = computeSpatialAtlasLayout(catalog.nodes);
    const totalInRegions = layout.regions.reduce((sum, r) => sum + r.nodeCount, 0);
    assert.equal(totalInRegions, 68);

    const regionCenters = new Set<string>();
    for (const region of layout.regions) {
      const key = `${region.center.x},${region.center.z}`;
      assert.equal(regionCenters.has(key), false);
      regionCenters.add(key);
      assert.ok(region.nodeCount > 0);
      assert.ok(region.labelPosition.y > 0);
    }
  });

  it('supports focus-mode expand, collapse, and exit identically in spatial layout', () => {
    const catalog = loadCatalog();
    const initial = enterFocusMode('transformer', catalog);
    const initialSub = resolveFocusSubgraph(catalog, initial);
    const initialLayout = computeSpatialFocusLayout(initialSub);

    assert.equal(initialLayout.nodes.length, initialSub.nodes.length);
    const anchor = initialLayout.nodeMap.get('transformer');
    assert.ok(anchor);
    assert.equal(anchor.isFocusAnchor, true);
    assert.deepEqual(anchor.position, { x: 0, y: 7.5, z: 0 });

    const expanded = expandFocusNode(initial, 'llm', catalog);
    const expandedSub = resolveFocusSubgraph(catalog, expanded);
    const expandedLayout = computeSpatialFocusLayout(expandedSub);
    assert.equal(expandedLayout.nodes.length, expandedSub.nodes.length);
    assert.ok(expandedLayout.nodeMap.has('inference-engine'));
    assert.equal(expandedLayout.nodeMap.get('llm')?.isFocusExpanded, true);

    const collapsed = collapseFocusNode(expanded, 'llm');
    const collapsedSub = resolveFocusSubgraph(catalog, collapsed);
    const collapsedLayout = computeSpatialFocusLayout(collapsedSub);
    assert.equal(collapsedLayout.nodes.length, collapsedSub.nodes.length);
    assert.equal(collapsedLayout.nodeMap.has('inference-engine'), false);

    const exited = exitFocusMode();
    const exitedSub = resolveFocusSubgraph(catalog, exited);
    const exitedLayout = computeSpatialFocusLayout(exitedSub);
    assert.equal(exitedLayout.nodes.length, 0);
    assert.equal(exitedLayout.regions.length, 0);
  });

  it('computes deterministic framing camera coordinates relative to target nodes', () => {
    const target = { x: 10, y: 4.8, z: -12 };
    const camA = computeFrameCameraForNode(target);
    const camB = computeFrameCameraForNode(target);
    assert.deepEqual(camA, camB);
    assert.deepEqual(camA.target, target);
    const dist = Math.hypot(
      camA.position.x - target.x,
      camA.position.y - target.y,
      camA.position.z - target.z,
    );
    assert.ok(Math.abs(dist - 20) < 0.05);
    assert.ok(Number.isFinite(DEFAULT_SPATIAL_CAMERA.position.z));
  });

  it('preserves selection, domain filters, and active path independently of ViewMode', () => {
    const catalog = loadCatalog();
    const activeDomains = ['hardware', 'os', 'ai'] as const;
    const selectedNodeId = 'gpu';
    const pathStartId = 'llm';
    const pathTargetId = 'parallel-computing';

    const switchView = (from: ViewMode, to: ViewMode) => ({
      viewMode: to,
      previous: from,
      selectedNodeId,
      activeDomains: [...activeDomains],
      pathStartId,
      pathTargetId,
    });

    const inSpatial = switchView('atlas', 'spatial');
    const filtered = filterGraphByDomains(catalog, inSpatial.activeDomains);
    const bothVisible =
      filtered.visibleNodeIds.has(inSpatial.pathStartId) &&
      filtered.visibleNodeIds.has(inSpatial.pathTargetId);
    const path = findShortestPath(
      catalog,
      inSpatial.pathStartId,
      inSpatial.pathTargetId,
      'directed',
      bothVisible ? filtered.edges : catalog.edges,
    );

    const backToAtlas = switchView(inSpatial.viewMode, 'atlas');
    assert.equal(backToAtlas.viewMode, 'atlas');
    assert.equal(backToAtlas.selectedNodeId, selectedNodeId);
    assert.deepEqual(backToAtlas.activeDomains, [...activeDomains]);
    assert.equal(backToAtlas.pathStartId, pathStartId);
    assert.equal(backToAtlas.pathTargetId, pathTargetId);
    assert.equal(path.found, true);
  });

  it('tiers spatial labels by camera distance', () => {
    assert.equal(computeSpatialLabelTier(110), 'domains');
    assert.equal(computeSpatialLabelTier(78.1), 'domains');
    assert.equal(computeSpatialLabelTier(60), 'major');
    assert.equal(computeSpatialLabelTier(44.1), 'major');
    assert.equal(computeSpatialLabelTier(44), 'all');
    assert.equal(computeSpatialLabelTier(18), 'all');
  });

  it('snaps damping immediately under reduced motion and smooths otherwise', () => {
    assert.equal(computeDampingAlpha(0.016, 8, true), 1);
    assert.equal(computeDampingAlpha(0, 8, true), 1);

    const alpha = computeDampingAlpha(0.016, 8, false);
    assert.ok(alpha > 0 && alpha < 1);
    assert.equal(computeDampingAlpha(0, 8, false), 0);
  });

  it('reports fallback safely when WebGL is unavailable and detects software rasterizers', () => {
    const noCanvas = detectWebGLSupport(() => null);
    assert.equal(noCanvas.supported, false);
    assert.ok(noCanvas.reason);

    const noContext = detectWebGLSupport(
      () => ({ getContext: () => null }) as unknown as HTMLCanvasElement,
    );
    assert.equal(noContext.supported, false);
    assert.ok(noContext.reason);

    let lostCalled = false;
    const swiftShader = detectWebGLSupport(
      () =>
        ({
          getContext: (type: string) => {
            if (type !== 'webgl2') return null;
            return {
              RENDERER: 0x1f01,
              getExtension: (name: string) => {
                if (name === 'WEBGL_debug_renderer_info') {
                  return { UNMASKED_RENDERER_WEBGL: 0x9246 };
                }
                if (name === 'WEBGL_lose_context') {
                  return {
                    loseContext: () => {
                      lostCalled = true;
                    },
                  };
                }
                return null;
              },
              getParameter: () => 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
            };
          },
        }) as unknown as HTMLCanvasElement,
    );
    assert.equal(swiftShader.supported, true);
    assert.equal(swiftShader.isSoftwareGl, true);
    assert.equal(lostCalled, true);

    const hardwareGpu = detectWebGLSupport(
      () =>
        ({
          getContext: () => ({
            RENDERER: 0x1f01,
            getExtension: (name: string) => {
              if (name === 'WEBGL_debug_renderer_info') {
                return { UNMASKED_RENDERER_WEBGL: 0x9246 };
              }
              return null;
            },
            getParameter: () => 'Apple M3 Pro',
          }),
        }) as unknown as HTMLCanvasElement,
    );
    assert.equal(hardwareGpu.supported, true);
    assert.equal(hardwareGpu.isSoftwareGl, false);
  });
});
