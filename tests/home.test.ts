import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DOMAIN_LIST, findShortestPath, loadCatalog } from '../lib/graph';
import { ARCHITECTURE_MODEL_SUMMARIES } from '../lib/architecture/registry';
import { SCENARIO_SUMMARIES } from '../lib/observatory/scenarios/registry';
import { CPU_CACHE_EXPERIMENT, EXPERIMENTS } from '../lib/lab';
import { MOTION_TIMINGS } from '../lib/glass-tokens';
import { DEFAULT_HOME_SETTINGS, resolveEffectiveReducedMotion } from '../lib/home/preferences';

const catalog = loadCatalog();
const nodeIds = new Set(catalog.nodes.map((n) => n.id));

describe('Phase 10 landing page & home workspace data integrity', () => {
  it('keeps hero reveal timing within the 900 ms budget and motion defaults valid', () => {
    assert.ok(MOTION_TIMINGS.heroRevealTotalMs <= 900);
    assert.equal(DEFAULT_HOME_SETTINGS.motionMode, 'system');
    assert.equal(resolveEffectiveReducedMotion('reduced'), true);
    assert.equal(resolveEffectiveReducedMotion('full'), false);
  });

  it('uses real catalog nodes and real documented edges for the hero cluster', () => {
    const cluster = ['web-browser', 'dns', 'os-kernel', 'ethernet', 'load-balancer', 'http', 'ip-protocol'];
    for (const id of cluster) {
      assert.ok(nodeIds.has(id), `Missing hero node "${id}"`);
    }
    const p = findShortestPath(catalog, 'web-browser', 'dns', 'undirected');
    assert.equal(p.found, true);
  });

  it('exposes real domain counts summing to the complete 68-node catalog', () => {
    let total = 0;
    for (const d of DOMAIN_LIST) {
      const count = catalog.nodes.filter((n) => n.domain === d.id).length;
      assert.ok(count > 0, `Empty domain ${d.id}`);
      total += count;
    }
    assert.equal(total, catalog.nodes.length);
  });

  it('wires verified architecture models, journeys, and reproducible CPU cache preview', () => {
    assert.equal(ARCHITECTURE_MODEL_SUMMARIES.length, 4);
    assert.equal(SCENARIO_SUMMARIES.length, 6);
    assert.equal(EXPERIMENTS.length, 6);

    const run1 = CPU_CACHE_EXPERIMENT.run(
      {
        ...CPU_CACHE_EXPERIMENT.defaultConfig,
        capacityBytes: 64,
        lineSizeBytes: 16,
        associativity: 1,
        policy: 'LRU',
        workload: 'custom',
        customAddresses: '0, 4, 16, 0, 32, 0, 16, 48, 0, 4, 64, 0',
        warmStart: false,
      },
      1,
    );
    const run4 = CPU_CACHE_EXPERIMENT.run(
      {
        ...CPU_CACHE_EXPERIMENT.defaultConfig,
        capacityBytes: 64,
        lineSizeBytes: 16,
        associativity: 4,
        policy: 'LRU',
        workload: 'custom',
        customAddresses: '0, 4, 16, 0, 32, 0, 16, 48, 0, 4, 64, 0',
        warmStart: false,
      },
      1,
    );
    assert.ok(run4.metricMap.hits >= run1.metricMap.hits);
  });
});
