import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../lib/graph';
import {
  DEFAULT_ARCHITECTURE_PREFS,
  buildArchitectureUrl,
  buildBreadcrumbTrail,
  clampWalkthroughStep,
  computeArchitectureLayout,
  getArchitectureSummary,
  getComponentConnections,
  hasArchitectureModel,
  listSupportedArchitectureNodeIds,
  loadArchitectureModel,
  parseArchitectureParams,
  sanitizeReturnPath,
  stepWalkthroughNext,
  stepWalkthroughPrev,
  validateArchitectureModel,
} from '../lib/architecture';
import type { ArchitectureModel } from '../lib/architecture';

const catalog = loadCatalog();
const validAtlasNodeIds = new Set(catalog.nodes.map((n) => n.id));
const EXPECTED_MODEL_IDS = ['cpu', 'gpu', 'os-kernel', 'database'] as const;

describe('architecture registry and model validation', () => {
  it('exposes the four curated models mapped to valid catalog nodes', () => {
    const supported = listSupportedArchitectureNodeIds();
    assert.deepEqual([...supported].sort(), [...EXPECTED_MODEL_IDS].sort());

    for (const id of EXPECTED_MODEL_IDS) {
      assert.equal(hasArchitectureModel(id), true, `Expected ${id} to be supported`);
      assert.ok(validAtlasNodeIds.has(id), `Expected ${id} in catalog.json`);
      const summary = getArchitectureSummary(id);
      assert.ok(summary);
      assert.equal(summary.parentAtlasNodeId, id);
    }

    assert.equal(hasArchitectureModel('transistor'), false);
    assert.equal(hasArchitectureModel('nonexistent-node'), false);
    assert.equal(getArchitectureSummary('nonexistent-node'), null);
  });

  it('validates all four curated models cleanly against the real 68-node catalog', async () => {
    assert.equal(catalog.nodes.length, 68);
    assert.equal(catalog.edges.length, 112);

    for (const id of EXPECTED_MODEL_IDS) {
      const model = await loadArchitectureModel(id);
      assert.ok(model, `Expected model payload for ${id}`);
      const result = validateArchitectureModel(model, validAtlasNodeIds);
      assert.equal(
        result.valid,
        true,
        `Model ${id} failed validation: ${result.issues.map((i) => `${i.code}: ${i.message}`).join(' | ')}`,
      );
      assert.equal(result.issues.length, 0);
    }

    const unsupported = await loadArchitectureModel('nonexistent-node');
    assert.equal(unsupported, null);
  });

  it('distinguishes hardware models from logical software boundary models', async () => {
    const cpu = await loadArchitectureModel('cpu');
    const gpu = await loadArchitectureModel('gpu');
    const os = await loadArchitectureModel('os-kernel');
    const db = await loadArchitectureModel('database');

    assert.equal(cpu?.kind, 'hardware');
    assert.equal(gpu?.kind, 'hardware');
    assert.equal(os?.kind, 'software');
    assert.equal(db?.kind, 'software');

    // CPU separates ISA boundary from microarchitecture
    assert.ok(cpu?.layers.some((l) => l.isBoundary));
    // OS and DB describe logical software boundaries explicitly
    assert.ok(os?.scope.disclaimer.toLowerCase().includes('logical software'));
    assert.ok(db?.scope.disclaimer.toLowerCase().includes('logical software'));
  });

  it('rejects invalid catalog references, duplicates, cycles, and dangling walkthrough refs', async () => {
    const base = await loadArchitectureModel('cpu');
    assert.ok(base);

    const invalid: ArchitectureModel = {
      ...base,
      parentAtlasNodeId: 'not-in-catalog',
      layers: [
        base.layers[0],
        base.layers[0], // duplicate layer ID
      ],
      components: [
        {
          ...base.components[0],
          id: 'comp-a',
          layerId: 'missing-layer',
          parentId: 'comp-b', // cycle A -> B -> A
          relatedAtlasNodeIds: ['missing-atlas-node'],
        },
        {
          ...base.components[1],
          id: 'comp-b',
          layerId: base.layers[0].id,
          parentId: 'comp-a',
        },
        {
          ...base.components[2],
          id: 'comp-self',
          layerId: base.layers[0].id,
          parentId: 'comp-self', // self-cycle
        },
      ],
      connections: [
        {
          ...base.connections[0],
          id: 'conn-bad',
          from: 'comp-a',
          to: 'nonexistent-comp',
        },
      ],
      walkthroughs: [
        {
          ...base.walkthroughs[0],
          steps: [
            {
              ...base.walkthroughs[0].steps[0],
              activeComponentIds: ['ghost-comp'],
              activeConnectionIds: ['ghost-conn'],
            },
          ],
        },
      ],
    };

    const result = validateArchitectureModel(invalid, validAtlasNodeIds);
    assert.equal(result.valid, false);
    const codes = new Set(result.issues.map((i) => i.code));
    assert.ok(codes.has('invalid_parent_atlas_node'), 'Expected invalid_parent_atlas_node');
    assert.ok(codes.has('duplicate_layer_id'), 'Expected duplicate_layer_id');
    assert.ok(codes.has('invalid_layer_ref'), 'Expected invalid_layer_ref');
    assert.ok(codes.has('invalid_related_atlas_node'), 'Expected invalid_related_atlas_node');
    assert.ok(codes.has('containment_cycle'), 'Expected containment_cycle');
    assert.ok(codes.has('containment_self_cycle'), 'Expected containment_self_cycle');
    assert.ok(codes.has('invalid_connection_to'), 'Expected invalid_connection_to');
    assert.ok(codes.has('invalid_walkthrough_component'), 'Expected invalid_walkthrough_component');
    assert.ok(codes.has('invalid_walkthrough_connection'), 'Expected invalid_walkthrough_connection');
  });
});

describe('architecture layout engine', () => {
  it('computes deterministic positions and scales vertical separation with dissectionDepth', async () => {
    const cpu = await loadArchitectureModel('cpu');
    assert.ok(cpu);
    const allLayers = new Set(cpu.layers.map((l) => l.id));

    const runA = computeArchitectureLayout(cpu, 'exploded', 1, allLayers, null);
    const runB = computeArchitectureLayout(cpu, 'exploded', 1, allLayers, null);
    assert.deepEqual(runA, runB);

    const assembled = computeArchitectureLayout(cpu, 'assembled', 0, allLayers, null);

    const span = (ys: number[]) => Math.max(...ys) - Math.min(...ys);
    assert.ok(
      span(assembled.layers.map((l) => l.y)) < span(runA.layers.map((l) => l.y)),
      'Assembled layout should compress layer separation compared to exploded layout',
    );
  });

  it('respects layer visibility filters and nested component drill-down scopes', async () => {
    const cpu = await loadArchitectureModel('cpu');
    assert.ok(cpu);
    const firstLayer = cpu.layers[0].id;
    const filtered = computeArchitectureLayout(cpu, 'exploded', 0.7, new Set([firstLayer]), null);
    assert.equal(filtered.layers.length, 1);
    assert.ok(filtered.components.every((c) => c.component.layerId === firstLayer));

    const allCpuLayers = new Set(cpu.layers.map((l) => l.id));
    const cacheScope = computeArchitectureLayout(
      cpu,
      'exploded',
      0.7,
      allCpuLayers,
      'cpu-cache-hierarchy',
    );
    assert.deepEqual(
      cacheScope.components.map((c) => c.component.id).sort(),
      ['cpu-l1-cache', 'cpu-l2-cache', 'cpu-l3-cache'],
    );

    const gpu = await loadArchitectureModel('gpu');
    assert.ok(gpu);
    const gpuScope = computeArchitectureLayout(
      gpu,
      'flow',
      0.7,
      new Set(gpu.layers.map((l) => l.id)),
      'gpu-clusters',
    );
    assert.deepEqual(
      gpuScope.components.map((c) => c.component.id).sort(),
      ['gpu-exec-lanes', 'gpu-reg-files', 'gpu-shared-mem'],
    );

    const os = await loadArchitectureModel('os-kernel');
    assert.ok(os);
    const osScope = computeArchitectureLayout(
      os,
      'exploded',
      0.7,
      new Set(os.layers.map((l) => l.id)),
      'os-kernel-space',
    );
    assert.deepEqual(
      osScope.components.map((c) => c.component.id).sort(),
      ['os-fs', 'os-net', 'os-scheduler', 'os-vm'],
    );
  });

  it('uses thinner geometry for logical software boundary layers than physical hardware slabs', async () => {
    const cpu = await loadArchitectureModel('cpu');
    const os = await loadArchitectureModel('os-kernel');
    assert.ok(cpu && os);

    const cpuLayout = computeArchitectureLayout(
      cpu,
      'exploded',
      0.7,
      new Set(cpu.layers.map((l) => l.id)),
      null,
    );
    const osLayout = computeArchitectureLayout(
      os,
      'exploded',
      0.7,
      new Set(os.layers.map((l) => l.id)),
      null,
    );

    const hardwareCoreLayer = cpuLayout.layers.find((l) => !l.layer.isBoundary);
    const softwareLayer = osLayout.layers[0];
    assert.ok(hardwareCoreLayer && softwareLayer);
    assert.ok(softwareLayer.thickness < hardwareCoreLayer.thickness);
  });
});

describe('architecture state, breadcrumbs, walkthrough, and URL safety', () => {
  it('builds breadcrumb trails and resolves upstream/downstream connections', async () => {
    const cpu = await loadArchitectureModel('cpu');
    assert.ok(cpu);
    const trail = buildBreadcrumbTrail(cpu, 'cpu-l1-cache');
    assert.deepEqual(
      trail.map((item) => item.id),
      [null, 'cpu-cache-hierarchy', 'cpu-l1-cache'],
    );

    const rootTrail = buildBreadcrumbTrail(cpu, null);
    assert.deepEqual(
      rootTrail.map((item) => item.id),
      [null],
    );

    const conns = getComponentConnections(cpu, 'cpu-l1-cache');
    assert.ok(conns.incoming.length + conns.outgoing.length > 0);
  });

  it('clamps and steps walkthrough indices cleanly', async () => {
    const cpu = await loadArchitectureModel('cpu');
    assert.ok(cpu);
    const wt = cpu.walkthroughs[0];
    const lastIdx = wt.steps.length - 1;

    assert.equal(clampWalkthroughStep(wt, -3), 0);
    assert.equal(clampWalkthroughStep(wt, 99), lastIdx);
    assert.equal(clampWalkthroughStep(wt, 2), 2);
    assert.equal(clampWalkthroughStep(null, 2), 0);

    assert.equal(stepWalkthroughNext(wt, 0), 1);
    assert.equal(stepWalkthroughNext(wt, lastIdx), lastIdx);
    assert.equal(stepWalkthroughPrev(wt, 2), 1);
    assert.equal(stepWalkthroughPrev(wt, 0), 0);
  });

  it('sanitizes returnTo paths and round-trips architecture URL params', () => {
    assert.equal(sanitizeReturnPath('/explore?a=cpu&b=gpu'), '/explore?a=cpu&b=gpu');
    assert.equal(sanitizeReturnPath('/?node=cpu'), '/?node=cpu');
    assert.equal(sanitizeReturnPath('//evil.example/phish'), '/');
    assert.equal(sanitizeReturnPath('https://evil.example'), '/');
    assert.equal(sanitizeReturnPath('javascript:alert(1)'), '/');
    assert.equal(sanitizeReturnPath(null), '/');

    const url = buildArchitectureUrl('gpu', {
      componentId: 'gpu-exec-lanes',
      scopeId: 'gpu-clusters',
      viewMode: 'flow',
      returnTo: '/explore?a=cpu&b=gpu',
    });
    assert.ok(url.startsWith('/architecture?'));
    const parsed = parseArchitectureParams(new URLSearchParams(url.split('?')[1]));
    assert.equal(parsed.nodeId, 'gpu');
    assert.equal(parsed.componentId, 'gpu-exec-lanes');
    assert.equal(parsed.scopeId, 'gpu-clusters');
    assert.equal(parsed.viewMode, 'flow');
    assert.equal(parsed.returnTo, '/explore?a=cpu&b=gpu');

    assert.equal(DEFAULT_ARCHITECTURE_PREFS.rendererMode, 'spatial');
    assert.equal(DEFAULT_ARCHITECTURE_PREFS.viewMode, 'exploded');
  });
});
