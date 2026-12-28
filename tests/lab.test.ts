import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../lib/graph';
import {
  CPU_CACHE_EXPERIMENT,
  CPU_SCHEDULING_EXPERIMENT,
  DB_INDEXING_EXPERIMENT,
  DISTRIBUTED_FAILURES_EXPERIMENT,
  EXPERIMENTS,
  MEMORY_ALLOCATION_EXPERIMENT,
  NETWORK_LATENCY_EXPERIMENT,
  buildLabShareUrl,
  compareRuns,
  decomposeAddress,
  exportRunAsCsv,
  exportRunAsJson,
  findExperimentsForAtlasNode,
  getExperimentById,
  parseImportedConfigJson,
  parseLabShareParams,
  sanitizeReturnPath,
} from '../lib/lab';
import type { NetworkLatencySummary } from '../lib/lab';

const catalog = loadCatalog();
const validAtlasIds = new Set(catalog.nodes.map((n) => n.id));

describe('Phase 09 registry & catalog integrity', () => {
  it('registers all 6 experiments with valid atlas links and clean default configs', () => {
    assert.equal(EXPERIMENTS.length, 6);
    for (const exp of EXPERIMENTS) {
      assert.ok(validAtlasIds.has(exp.links.parentAtlasNodeId), `Invalid parentAtlasNodeId on ${exp.id}`);
      for (const rel of exp.links.relatedAtlasNodeIds) {
        assert.ok(validAtlasIds.has(rel), `Invalid relatedAtlasNodeId "${rel}" on ${exp.id}`);
      }
      const issues = exp.validate(exp.defaultConfig);
      assert.equal(issues.length, 0, `${exp.id} defaultConfig invalid: ${issues.map((i) => i.message).join('; ')}`);
    }

    assert.ok(findExperimentsForAtlasNode('cpu').some((e) => e.id === 'cpu-cache'));
    assert.ok(findExperimentsForAtlasNode('process-scheduler').some((e) => e.id === 'cpu-scheduling'));
    assert.ok(findExperimentsForAtlasNode('b-tree-index').some((e) => e.id === 'db-indexing'));
  });
});

describe('Phase 09 CPU cache reference traces', () => {
  it('decomposes 32-bit addresses accurately across direct-mapped and fully-associative geometries', () => {
    // 64B cache, 16B lines, 1-way => 4 sets => offset=4b, index=2b, tag=26b
    const d1 = decomposeAddress(0x0000005c, 16, 4);
    assert.equal(d1.offsetBits, 4);
    assert.equal(d1.indexBits, 2);
    assert.equal(d1.tagBits, 26);
    assert.equal(d1.offset, 0x0c); // 12
    assert.equal(d1.setIndex, 1); // (0x5c >> 4) & 3 = 5 & 3 = 1
    assert.equal(d1.tag, 1); // 0x5c >> 6 = 1

    // Fully associative (1 set) => indexBits = 0
    const d2 = decomposeAddress(0x0000005c, 16, 1);
    assert.equal(d2.indexBits, 0);
    assert.equal(d2.setIndex, 0);
    assert.equal(d2.tag, 5);
  });

  it('matches hand-calculated cold misses, spatial hits, and conflict misses (direct-mapped)', () => {
    // 64B cache, 16B lines, 1-way => 4 sets (stride 64 maps to same set 0!)
    // Sequence: 0 (miss set0 tag0), 4 (hit set0 tag0), 64 (evict set0 tag0->tag1), 0 (evict set0 tag1->tag0)
    const run = CPU_CACHE_EXPERIMENT.run(
      {
        ...CPU_CACHE_EXPERIMENT.defaultConfig,
        capacityBytes: 64,
        lineSizeBytes: 16,
        associativity: 1,
        policy: 'LRU',
        workload: 'custom',
        customAddresses: '0, 4, 64, 0',
        warmStart: false,
      },
      1,
    );

    assert.deepEqual(
      run.events.map((e) => e.kind),
      ['miss', 'hit', 'eviction', 'eviction'],
    );
    assert.equal(run.metricMap.hits, 1);
    assert.equal(run.metricMap.misses, 3);
    assert.equal(run.metricMap.evictions, 2);
    assert.equal(run.metricMap.hitRate, 25);
  });

  it('distinguishes LRU vs FIFO eviction order on a hand-calculated 2-way trace', () => {
    // 1 set (fully associative), 2 ways, lineSize=16 => cap=32
    // Sequence: 0 (miss->0), 16 (miss->16), 0 (hit: refreshes 0 in LRU, NOT in FIFO), 32 (eviction!)
    //   Under LRU: evicts 16 (keeps 0). Next access to 0 => HIT!
    //   Under FIFO: evicts 0 (oldest inserted). Next access to 0 => EVICTION!
    const baseCfg = {
      ...CPU_CACHE_EXPERIMENT.defaultConfig,
      capacityBytes: 32,
      lineSizeBytes: 16,
      associativity: 2,
      workload: 'custom',
      customAddresses: '0, 16, 0, 32, 0',
      warmStart: false,
    };

    const lruRun = CPU_CACHE_EXPERIMENT.run({ ...baseCfg, policy: 'LRU' }, 1);
    const fifoRun = CPU_CACHE_EXPERIMENT.run({ ...baseCfg, policy: 'FIFO' }, 1);

    assert.deepEqual(lruRun.events.map((e) => e.kind), ['miss', 'miss', 'hit', 'eviction', 'hit']);
    assert.deepEqual(fifoRun.events.map((e) => e.kind), ['miss', 'miss', 'hit', 'eviction', 'eviction']);
    assert.equal(lruRun.metricMap.hits, 2);
    assert.equal(fifoRun.metricMap.hits, 1);
  });

  it('supports explicit warm start and rejects invalid geometry or out-of-range addresses', () => {
    const warm = CPU_CACHE_EXPERIMENT.run(
      {
        ...CPU_CACHE_EXPERIMENT.defaultConfig,
        capacityBytes: 64,
        lineSizeBytes: 16,
        associativity: 2,
        workload: 'custom',
        customAddresses: '0, 16',
        warmStart: true,
        warmAddresses: '0, 16',
      },
      1,
    );
    assert.equal(warm.metricMap.hits, 2);
    assert.equal(warm.metricMap.misses, 0);

    const badGeom = CPU_CACHE_EXPERIMENT.validate({
      ...CPU_CACHE_EXPERIMENT.defaultConfig,
      capacityBytes: 100, // not power of 2
      lineSizeBytes: 32,
      associativity: 8, // 8 > 100/32
    });
    assert.ok(badGeom.length >= 2);

    const badAddr = CPU_CACHE_EXPERIMENT.validate({
      ...CPU_CACHE_EXPERIMENT.defaultConfig,
      workload: 'custom',
      customAddresses: '0x1FFFFFFFF', // > 32-bit max
    });
    assert.ok(badAddr.some((i) => i.field === 'customAddresses'));
  });

  it('produces identical seeded random traces and supports baseline comparison', () => {
    const cfg = { ...CPU_CACHE_EXPERIMENT.defaultConfig, workload: 'random', accessCount: 24, associativity: 1 };
    const r1 = CPU_CACHE_EXPERIMENT.run(cfg, 99);
    const r2 = CPU_CACHE_EXPERIMENT.run(cfg, 99);
    assert.deepEqual(
      r1.events.map((e) => e.title),
      r2.events.map((e) => e.title),
    );

    const rBetter = CPU_CACHE_EXPERIMENT.run({ ...cfg, associativity: 4 }, 99);
    const cmp = compareRuns(CPU_CACHE_EXPERIMENT, r1, rBetter);
    assert.equal(cmp.comparable, true);
    assert.equal(cmp.changedParams.length, 1);
    assert.equal(cmp.changedParams[0].key, 'associativity');
  });
});

describe('Phase 09 extension experiments reference cases', () => {
  it('CPU scheduling: hand-calculated FCFS vs SJF outcome', () => {
    const fcfs = CPU_SCHEDULING_EXPERIMENT.run(
      { algorithm: 'FCFS', quantum: 2, contextSwitchCost: 0, workload: 'P1:0:8; P2:0:2; P3:0:2' },
      1,
    );
    // FCFS wait: P1=0, P2=8, P3=10 => avg = 6
    assert.equal(fcfs.metricMap.avgWaiting, 6);

    const sjf = CPU_SCHEDULING_EXPERIMENT.run(
      { algorithm: 'SJF', quantum: 2, contextSwitchCost: 0, workload: 'P1:0:8; P2:0:2; P3:0:2' },
      1,
    );
    // SJF order: P2(2), P3(2), P1(8) => wait: P2=0, P3=2, P1=4 => avg = 2
    assert.equal(sjf.metricMap.avgWaiting, 2);
  });

  it('Network latency: separates transmission and propagation delay accurately', () => {
    // 100 KB = 800,000 bits on 100 Mbps => 8 ms/hop * 2 hops = 16 ms tx + 10 ms prop = 26 ms 1-way => 52 ms RTT
    const run = NETWORK_LATENCY_EXPERIMENT.run(
      {
        messageKB: 100,
        bandwidthMbps: 100,
        oneWayPropMs: 10,
        hops: 2,
        queueMsPerHop: 0,
        altBandwidthMbps: 1000,
        altOneWayPropMs: 10,
        altHops: 2,
        altQueueMsPerHop: 0,
      },
      1,
    );
    const s = run.summary as NetworkLatencySummary;
    assert.equal(s.pathA.totalTxMs, 16);
    assert.equal(s.pathA.totalPropMs, 10);
    assert.equal(s.pathA.rttTotalMs, 52);
    assert.equal(s.pathB.totalTxMs, 1.6);
    assert.equal(s.pathB.rttTotalMs, 23.2);
  });

  it('DB indexing: favors B-tree at low selectivity and full scan at high selectivity', () => {
    const selective = DB_INDEXING_EXPERIMENT.run(
      { rowCount: 100000, pageCapacity: 100, fanout: 64, selectivityPct: 0.1, cacheState: 'cold' },
      1,
    );
    assert.ok(selective.metricMap.indexPages < selective.metricMap.fullScanPages);

    const broad = DB_INDEXING_EXPERIMENT.run(
      { rowCount: 100000, pageCapacity: 100, fanout: 64, selectivityPct: 50, cacheState: 'cold' },
      1,
    );
    assert.ok(broad.metricMap.fullScanPages < broad.metricMap.indexPages);
  });

  it('Memory allocation: splits, coalesces, and compares First-Fit vs Best-Fit', () => {
    const cfg = {
      heapSize: 100,
      policy: 'first-fit',
      sequence: 'A:20; B:30; C:20; D:15; G:15; free:B; free:D; E:12; F:25',
    };
    const ff = MEMORY_ALLOCATION_EXPERIMENT.run(cfg, 1);
    const bf = MEMORY_ALLOCATION_EXPERIMENT.run({ ...cfg, policy: 'best-fit' }, 1);
    // Under Best-Fit E(12) fits inside D's 15-unit hole leaving B(30) intact for F(25) => 0 failed allocs!
    // Under First-Fit E(12) splits B(30) leaving 18+15 => F(25) fails!
    assert.equal(ff.metricMap.failedAllocs, 1);
    assert.equal(bf.metricMap.failedAllocs, 0);
  });

  it('Distributed failures: commits with 2/3 quorum and aborts when quorum lost', () => {
    const okRun = DISTRIBUTED_FAILURES_EXPERIMENT.run(
      { linkDelayMs: 40, timeoutMs: 100, n2State: 'healthy', n3State: 'stopped', recoverAfterWrite: true },
      1,
    );
    assert.equal(okRun.metricMap.committed, 1);

    const lostQuorum = DISTRIBUTED_FAILURES_EXPERIMENT.run(
      { linkDelayMs: 40, timeoutMs: 100, n2State: 'stopped', n3State: 'delayed', recoverAfterWrite: true },
      1,
    );
    assert.equal(lostQuorum.metricMap.committed, 0);
  });
});

describe('Phase 09 export, import validation, and URL safety', () => {
  it('exports JSON/CSV, validates imported configs, flags legacy versions, and sanitizes URLs', () => {
    const run = CPU_CACHE_EXPERIMENT.run(CPU_CACHE_EXPERIMENT.defaultConfig, 42);
    const json = exportRunAsJson(run, 'Test Run');
    const csv = exportRunAsCsv(run);
    assert.ok(csv.startsWith('index,time,kind,title,summary'));

    const imported = parseImportedConfigJson(json, getExperimentById);
    assert.equal(imported.ok, true);
    if (imported.ok) {
      assert.equal(imported.data.experimentId, 'cpu-cache');
      assert.equal(imported.versionWarning, undefined);
    }

    const legacyJson = JSON.stringify({
      experimentId: 'cpu-cache',
      modelVersion: '0.9.0',
      seed: 42,
      config: CPU_CACHE_EXPERIMENT.defaultConfig,
    });
    const legacyRes = parseImportedConfigJson(legacyJson, getExperimentById);
    assert.equal(legacyRes.ok, true);
    if (legacyRes.ok) {
      assert.ok(legacyRes.versionWarning?.includes('0.9.0'));
    }

    const badImport = parseImportedConfigJson('{bad json', getExperimentById);
    assert.equal(badImport.ok, false);

    assert.equal(sanitizeReturnPath('//evil.example'), '/');
    assert.equal(sanitizeReturnPath('/architecture?node=cpu'), '/architecture?node=cpu');

    const url = buildLabShareUrl('cpu-cache', CPU_CACHE_EXPERIMENT.defaultConfig, 42, 3);
    const parsed = parseLabShareParams(new URLSearchParams(url.split('?')[1]));
    assert.equal(parsed.expId, 'cpu-cache');
    assert.equal(parsed.seed, 42);
    assert.equal(parsed.step, 3);
  });
});
