import { createSeededRng, isPowerOfTwo, log2Int } from '../seeded-random';
import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface CacheLineSnapshot {
  valid: boolean;
  tag: number | null;
  tagHex: string;
  insertedAt: number;
  lastUsedAt: number;
}

export interface CacheEventSnapshot {
  address: number;
  addressHex: string;
  tag: number;
  tagHex: string;
  setIndex: number;
  offset: number;
  offsetBits: number;
  indexBits: number;
  tagBits: number;
  outcome: 'hit' | 'miss' | 'eviction';
  wayIndex: number;
  replacedTagHex: string | null;
  evictionReason: string | null;
  cumulativeHits: number;
  cumulativeMisses: number;
  cumulativeEvictions: number;
  grid: CacheLineSnapshot[][];
  sequence: number[];
}

export interface CacheSummary {
  numSets: number;
  associativity: number;
  lineSize: number;
  capacity: number;
  policy: 'LRU' | 'FIFO';
  offsetBits: number;
  indexBits: number;
  tagBits: number;
  addressWidth: number;
  hitLatencyCycles: number;
  missPenaltyCycles: number;
  sequence: number[];
  finalGrid: CacheLineSnapshot[][];
}

const ADDRESS_WIDTH = 32;
const MAX_ADDRESS = 0xffffffff;
const MAX_ACCESSES = 128;

export function parseAddressSequence(raw: string): { addresses: number[]; error?: string } {
  const cleaned = raw.trim();
  if (!cleaned) return { addresses: [] };
  const tokens = cleaned.split(/[\s,;]+/).filter(Boolean);
  if (tokens.length > MAX_ACCESSES) {
    return { addresses: [], error: `Too many addresses (${tokens.length}); maximum is ${MAX_ACCESSES}.` };
  }
  const addresses: number[] = [];
  for (const tok of tokens) {
    const val = /^0x/i.test(tok) ? Number.parseInt(tok.slice(2), 16) : Number.parseInt(tok, 10);
    if (!Number.isFinite(val) || Number.isNaN(val) || val < 0 || val > MAX_ADDRESS) {
      return {
        addresses: [],
        error: `Invalid 32-bit byte address "${tok}". Use decimal (0–4294967295) or hex (0x0–0xFFFFFFFF).`,
      };
    }
    addresses.push(val >>> 0);
  }
  return { addresses };
}

export function generatePresetWorkload(
  preset: string,
  count: number,
  lineSize: number,
  capacity: number,
  seed: number,
): number[] {
  const n = Math.max(1, Math.min(MAX_ACCESSES, Math.floor(count)));
  const rng = createSeededRng(seed);
  const out: number[] = [];

  switch (preset) {
    case 'strided': {
      // Stride equals cache capacity/2 or 4*lineSize to provoke conflict misses on low associativity
      const stride = Math.max(lineSize * 4, Math.min(capacity, 256));
      for (let i = 0; i < n; i++) {
        out.push(((i % 6) * stride) >>> 0);
      }
      return out;
    }
    case 'working-set': {
      // Small looping set of 4 distinct lines (fits in larger cache, thrashes tiny cache)
      const baseAddrs = [0, lineSize, lineSize * 2, lineSize * 3];
      for (let i = 0; i < n; i++) {
        out.push((baseAddrs[i % baseAddrs.length] + ((i % 2) * 4) % lineSize) >>> 0);
      }
      return out;
    }
    case 'random': {
      const spanLines = Math.max(4, Math.ceil((capacity / lineSize) * 2.5));
      for (let i = 0; i < n; i++) {
        const line = Math.floor(rng() * spanLines);
        const off = Math.floor(rng() * Math.max(1, lineSize / 4)) * 4;
        out.push((line * lineSize + off) >>> 0);
      }
      return out;
    }
    default: {
      // Sequential array traversal (4-byte integer elements)
      for (let i = 0; i < n; i++) {
        out.push((i * 4) >>> 0);
      }
      return out;
    }
  }
}

export function decomposeAddress(
  address: number,
  lineSize: number,
  numSets: number,
): { offset: number; setIndex: number; tag: number; offsetBits: number; indexBits: number; tagBits: number } {
  const offsetBits = log2Int(lineSize);
  const indexBits = log2Int(numSets);
  const tagBits = ADDRESS_WIDTH - offsetBits - indexBits;
  const offsetMask = (1 << offsetBits) - 1;
  const indexMask = numSets > 1 ? (1 << indexBits) - 1 : 0;

  const addr = address >>> 0;
  const offset = addr & offsetMask;
  const setIndex = numSets > 1 ? (addr >>> offsetBits) & indexMask : 0;
  const tag = addr >>> (offsetBits + indexBits);
  return { offset, setIndex, tag, offsetBits, indexBits, tagBits };
}

function toHex(val: number, pad = 2): string {
  return `0x${(val >>> 0).toString(16).toUpperCase().padStart(pad, '0')}`;
}

export const CPU_CACHE_EXPERIMENT: ExperimentDefinition = {
  id: 'cpu-cache',
  code: 'LAB-01',
  title: 'CPU Cache Behavior',
  shortTitle: 'CPU Cache',
  category: 'Hardware & Memory',
  modelVersion: '1.0.0',
  summary:
    'Deterministic single-level, set-associative, read-only byte-addressed cache simulator demonstrating tag/index/offset decoding, conflict misses, spatial/temporal locality, and LRU vs. FIFO eviction.',
  question: 'How do cache capacity, line size, associativity, and replacement policy shape hits, misses, and evictions?',
  assumptions: [
    '32-bit unsigned byte addresses (0x00000000–0xFFFFFFFF), single cache level (L1-style teaching model).',
    'Read-only accesses only — no write-back, dirty bits, or cache coherence protocol.',
    'Power-of-two capacity, cache-line size, and associativity so tag, set index, and offset bits decompose cleanly.',
    'Estimated latency uses fixed user-configured hit cost and miss penalty; it is a simplified model estimate, not measured CPU clock performance.',
  ],
  limitations: [
    'Does not model multi-level hierarchies (L1/L2/L3), hardware prefetchers, out-of-order memory-level parallelism, or virtual-to-physical TLB translation.',
  ],
  references: [
    {
      label: 'Computer Architecture: A Quantitative Approach (Hennessy & Patterson) — Memory Hierarchy',
      url: 'https://www.elsevier.com/books/computer-architecture/hennessy/978-0-12-811905-1',
      publisher: 'Morgan Kaufmann',
    },
    {
      label: 'What Every Programmer Should Know About Memory (Ulrich Drepper)',
      url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
      publisher: 'Red Hat / FreeBSD Archive',
    },
  ],
  links: {
    parentAtlasNodeId: 'memory-hierarchy',
    relatedAtlasNodeIds: ['cpu', 'memory-hierarchy', 'hardware-bus'],
    architectureNodeId: 'cpu',
    relationshipPair: { a: 'cpu', b: 'memory-hierarchy' },
    observatoryScenarioId: 'gpu-compute',
  },
  maxEvents: MAX_ACCESSES,
  defaultSeed: 42,
  defaultConfig: {
    capacityBytes: 256,
    lineSizeBytes: 32,
    associativity: 2,
    policy: 'LRU',
    workload: 'strided',
    accessCount: 16,
    warmStart: false,
    warmAddresses: '0, 32, 64, 96',
    customAddresses: '',
    hitLatencyCycles: 4,
    missPenaltyCycles: 120,
  },
  params: [
    {
      key: 'capacityBytes',
      label: 'Cache capacity',
      type: 'select',
      unit: 'bytes',
      options: [
        { value: '64', label: '64 B' },
        { value: '128', label: '128 B' },
        { value: '256', label: '256 B' },
        { value: '512', label: '512 B' },
        { value: '1024', label: '1024 B' },
      ],
      defaultValue: 256,
      description: 'Total data bytes held across all sets and ways (power of two).',
      group: 'Geometry',
    },
    {
      key: 'lineSizeBytes',
      label: 'Cache-line size',
      type: 'select',
      unit: 'bytes',
      options: [
        { value: '8', label: '8 B' },
        { value: '16', label: '16 B' },
        { value: '32', label: '32 B' },
        { value: '64', label: '64 B' },
      ],
      defaultValue: 32,
      description: 'Bytes fetched per miss; controls offset bit count and spatial locality.',
      group: 'Geometry',
    },
    {
      key: 'associativity',
      label: 'Associativity',
      type: 'select',
      unit: 'ways',
      options: [
        { value: '1', label: '1-way (Direct-mapped)' },
        { value: '2', label: '2-way Set-associative' },
        { value: '4', label: '4-way Set-associative' },
        { value: '8', label: '8-way (or Full when 1 set)' },
      ],
      defaultValue: 2,
      description: 'Number of lines per set. Higher associativity reduces conflict misses.',
      group: 'Geometry',
    },
    {
      key: 'policy',
      label: 'Replacement policy',
      type: 'select',
      options: [
        { value: 'LRU', label: 'LRU (Least Recently Used)' },
        { value: 'FIFO', label: 'FIFO (First In, First Out)' },
      ],
      defaultValue: 'LRU',
      description: 'Victim selection rule when a full set suffers a miss.',
      group: 'Policy',
    },
    {
      key: 'workload',
      label: 'Workload preset',
      type: 'select',
      options: [
        { value: 'sequential', label: 'Sequential array traversal' },
        { value: 'strided', label: 'Strided array traversal' },
        { value: 'working-set', label: 'Repeated small working set' },
        { value: 'random', label: 'Seeded random access' },
        { value: 'custom', label: 'Custom byte sequence' },
      ],
      defaultValue: 'strided',
      description: 'Generates deterministic byte addresses unless Custom is chosen.',
      group: 'Workload',
    },
    {
      key: 'accessCount',
      label: 'Number of accesses',
      type: 'number',
      min: 1,
      max: MAX_ACCESSES,
      step: 1,
      defaultValue: 16,
      description: 'Access count for generated preset workloads (ignored when Custom is active).',
      group: 'Workload',
    },
    {
      key: 'customAddresses',
      label: 'Custom byte addresses',
      type: 'text',
      defaultValue: '',
      description: 'Comma/space-separated decimal or 0x hex addresses (used when workload = Custom).',
      group: 'Workload',
    },
    {
      key: 'warmStart',
      label: 'Warm start cache',
      type: 'boolean',
      defaultValue: false,
      description: 'Pre-populates the cache using the explicit warm-start address list before measuring.',
      group: 'Initial state',
    },
    {
      key: 'warmAddresses',
      label: 'Warm-start addresses',
      type: 'text',
      defaultValue: '0, 32, 64, 96',
      description: 'Explicit byte addresses loaded prior to step 0 when Warm start is enabled.',
      group: 'Initial state',
    },
    {
      key: 'hitLatencyCycles',
      label: 'Assumed hit cost',
      type: 'number',
      unit: 'cycles',
      min: 1,
      max: 50,
      step: 1,
      defaultValue: 4,
      description: 'Teaching model assumption for estimated latency only.',
      group: 'Latency estimate',
    },
    {
      key: 'missPenaltyCycles',
      label: 'Assumed miss penalty',
      type: 'number',
      unit: 'cycles',
      min: 1,
      max: 1000,
      step: 1,
      defaultValue: 120,
      description: 'Extra assumed cycles per cache miss (model estimate, not measured CPU).',
      group: 'Latency estimate',
    },
  ],
  prediction: {
    question: 'Will changing your selected parameter reduce total cache misses for this workload?',
    options: [
      { id: 'fewer', label: 'Yes — fewer misses' },
      { id: 'same', label: 'No change in misses' },
      { id: 'more', label: 'More misses' },
    ],
    evaluate: (baseline, current) => {
      const curMiss = current.metricMap.misses ?? 0;
      if (!baseline) {
        return {
          outcomeLabel: `${curMiss} misses recorded`,
          explanation: 'Pin this run as a baseline, change one parameter, and run again to test whether misses drop.',
          relatedEventIndices: current.events.filter((e) => e.kind !== 'hit').slice(0, 3).map((e) => e.index),
        };
      }
      const baseMiss = baseline.metricMap.misses ?? 0;
      const diff = curMiss - baseMiss;
      const firstDiffs = current.events
        .filter((e, i) => baseline.events[i] && baseline.events[i].kind !== e.kind)
        .slice(0, 4)
        .map((e) => e.index);

      if (diff < 0) {
        return {
          outcomeLabel: `Misses decreased by ${Math.abs(diff)} (${baseMiss} → ${curMiss})`,
          explanation: 'Inspect the highlighted events to see which former conflict/capacity misses became hits.',
          relatedEventIndices: firstDiffs,
        };
      }
      if (diff > 0) {
        return {
          outcomeLabel: `Misses increased by ${diff} (${baseMiss} → ${curMiss})`,
          explanation: 'The updated geometry or replacement order caused additional evictions or fewer spatial hits.',
          relatedEventIndices: firstDiffs,
        };
      }
      return {
        outcomeLabel: `Misses unchanged (${curMiss})`,
        explanation: 'This workload did not cross the threshold where the changed parameter affects conflict or capacity misses.',
        relatedEventIndices: firstDiffs,
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const cap = Number(config.capacityBytes);
    const line = Number(config.lineSizeBytes);
    const assoc = Number(config.associativity);
    const count = Number(config.accessCount);
    const hitLat = Number(config.hitLatencyCycles);
    const missLat = Number(config.missPenaltyCycles);

    if (!isPowerOfTwo(cap)) issues.push({ field: 'capacityBytes', message: 'Capacity must be a power of two.' });
    if (!isPowerOfTwo(line)) issues.push({ field: 'lineSizeBytes', message: 'Line size must be a power of two.' });
    if (!isPowerOfTwo(assoc)) issues.push({ field: 'associativity', message: 'Associativity must be a power of two.' });
    if (cap > 0 && line > 0 && cap < line) {
      issues.push({ field: 'capacityBytes', message: 'Capacity must be at least one cache line.' });
    }
    if (cap > 0 && line > 0 && assoc > 0) {
      const totalLines = cap / line;
      if (assoc > totalLines) {
        issues.push({
          field: 'associativity',
          message: `Associativity (${assoc}) exceeds total cache lines (${totalLines}).`,
        });
      }
    }
    if (!Number.isInteger(count) || count < 1 || count > MAX_ACCESSES) {
      issues.push({ field: 'accessCount', message: `Access count must be an integer between 1 and ${MAX_ACCESSES}.` });
    }
    if (config.workload === 'custom') {
      const parsed = parseAddressSequence(String(config.customAddresses ?? ''));
      if (parsed.error) issues.push({ field: 'customAddresses', message: parsed.error });
      if (!parsed.error && parsed.addresses.length === 0) {
        issues.push({ field: 'customAddresses', message: 'Enter at least one byte address for a custom workload.' });
      }
    }
    if (config.warmStart) {
      const warmParsed = parseAddressSequence(String(config.warmAddresses ?? ''));
      if (warmParsed.error) issues.push({ field: 'warmAddresses', message: warmParsed.error });
    }
    if (!Number.isFinite(hitLat) || hitLat < 1) {
      issues.push({ field: 'hitLatencyCycles', message: 'Hit latency must be >= 1 cycle.' });
    }
    if (!Number.isFinite(missLat) || missLat < 1) {
      issues.push({ field: 'missPenaltyCycles', message: 'Miss penalty must be >= 1 cycle.' });
    }
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const cap = Number(config.capacityBytes);
    const lineSize = Number(config.lineSizeBytes);
    const associativity = Number(config.associativity);
    const policy = (config.policy === 'FIFO' ? 'FIFO' : 'LRU') as 'LRU' | 'FIFO';
    const hitLatencyCycles = Number(config.hitLatencyCycles) || 4;
    const missPenaltyCycles = Number(config.missPenaltyCycles) || 120;
    const workload = String(config.workload ?? 'strided');
    const accessCount = Math.max(1, Math.min(MAX_ACCESSES, Math.floor(Number(config.accessCount) || 16)));

    const numLines = cap / lineSize;
    const numSets = numLines / associativity;
    const { offsetBits, indexBits, tagBits } = decomposeAddress(0, lineSize, numSets);

    const sequence =
      workload === 'custom'
        ? parseAddressSequence(String(config.customAddresses ?? '')).addresses
        : generatePresetWorkload(workload, accessCount, lineSize, cap, seed);

    const grid: CacheLineSnapshot[][] = Array.from({ length: numSets }, () =>
      Array.from({ length: associativity }, () => ({
        valid: false,
        tag: null,
        tagHex: '—',
        insertedAt: -1,
        lastUsedAt: -1,
      })),
    );

    const accessLine = (addr: number, tick: number) => {
      const dec = decomposeAddress(addr, lineSize, numSets);
      const set = grid[dec.setIndex];
      const hitWay = set.findIndex((line) => line.valid && line.tag === dec.tag);
      const tagHex = toHex(dec.tag, Math.max(2, Math.ceil(tagBits / 4)));

      if (hitWay !== -1) {
        if (policy === 'LRU') {
          set[hitWay].lastUsedAt = tick;
        }
        return { dec, outcome: 'hit' as const, wayIndex: hitWay, tagHex, replacedTagHex: null, evictionReason: null };
      }

      const emptyWay = set.findIndex((line) => !line.valid);
      if (emptyWay !== -1) {
        set[emptyWay] = {
          valid: true,
          tag: dec.tag,
          tagHex,
          insertedAt: tick,
          lastUsedAt: tick,
        };
        return { dec, outcome: 'miss' as const, wayIndex: emptyWay, tagHex, replacedTagHex: null, evictionReason: null };
      }

      // Evict victim way
      let victimWay = 0;
      for (let w = 1; w < set.length; w++) {
        if (policy === 'LRU') {
          if (set[w].lastUsedAt < set[victimWay].lastUsedAt) victimWay = w;
        } else {
          if (set[w].insertedAt < set[victimWay].insertedAt) victimWay = w;
        }
      }
      const replacedTagHex = set[victimWay].tagHex;
      const reason =
        policy === 'LRU'
          ? `Way ${victimWay} least recently used (step ${set[victimWay].lastUsedAt})`
          : `Way ${victimWay} oldest inserted line (step ${set[victimWay].insertedAt})`;

      set[victimWay] = {
        valid: true,
        tag: dec.tag,
        tagHex,
        insertedAt: tick,
        lastUsedAt: tick,
      };
      return { dec, outcome: 'eviction' as const, wayIndex: victimWay, tagHex, replacedTagHex, evictionReason: reason };
    };

    // Optional explicit warm start (excluded from measured hits/misses)
    let warmCount = 0;
    if (config.warmStart) {
      const warmList = parseAddressSequence(String(config.warmAddresses ?? '')).addresses;
      for (let w = 0; w < warmList.length; w++) {
        accessLine(warmList[w], -warmList.length + w);
        warmCount++;
      }
    }

    let hits = 0;
    let misses = 0;
    let evictions = 0;
    const events: SimulationEvent[] = [];

    for (let i = 0; i < sequence.length; i++) {
      const addr = sequence[i];
      const res = accessLine(addr, i + 1);
      if (res.outcome === 'hit') hits++;
      else {
        misses++;
        if (res.outcome === 'eviction') evictions++;
      }

      const cloneGrid = grid.map((row) => row.map((cell) => ({ ...cell })));
      const addrHex = toHex(addr, 8);
      const summary =
        res.outcome === 'hit'
          ? `HIT on ${addrHex} in Set ${res.dec.setIndex}, Way ${res.wayIndex} (tag ${res.tagHex}).`
          : res.outcome === 'miss'
            ? `COLD MISS on ${addrHex} → filled Set ${res.dec.setIndex}, Way ${res.wayIndex} (tag ${res.tagHex}).`
            : `EVICTION on ${addrHex} → replaced ${res.replacedTagHex} in Set ${res.dec.setIndex}, Way ${res.wayIndex} with ${res.tagHex} (${res.evictionReason}).`;

      const snapshot: CacheEventSnapshot = {
        address: addr,
        addressHex: addrHex,
        tag: res.dec.tag,
        tagHex: res.tagHex,
        setIndex: res.dec.setIndex,
        offset: res.dec.offset,
        offsetBits,
        indexBits,
        tagBits,
        outcome: res.outcome,
        wayIndex: res.wayIndex,
        replacedTagHex: res.replacedTagHex,
        evictionReason: res.evictionReason,
        cumulativeHits: hits,
        cumulativeMisses: misses,
        cumulativeEvictions: evictions,
        grid: cloneGrid,
        sequence,
      };

      events.push({
        index: i,
        time: i + 1,
        timeUnit: 'access',
        kind: res.outcome,
        title: `#${i + 1} ${addrHex} · ${res.outcome.toUpperCase()}`,
        summary,
        detail: {
          Address: addrHex,
          Tag: `${res.tagHex} (${tagBits}b)`,
          Set: `${res.dec.setIndex} (${indexBits}b)`,
          Offset: `${res.dec.offset} (${offsetBits}b)`,
          Way: res.wayIndex,
          ...(res.replacedTagHex ? { Replaced: res.replacedTagHex } : {}),
          ...(res.evictionReason ? { Reason: res.evictionReason } : {}),
        },
        snapshot,
      });
    }

    const total = sequence.length;
    const hitRate = total > 0 ? (hits / total) * 100 : 0;
    const estCycles = hits * hitLatencyCycles + misses * (hitLatencyCycles + missPenaltyCycles);
    const estAmat = total > 0 ? estCycles / total : 0;

    const metrics: MetricEntry[] = [
      { key: 'hits', label: 'Hits', value: hits, formatted: String(hits), polarity: 'higher_better' },
      { key: 'misses', label: 'Misses', value: misses, formatted: String(misses), polarity: 'lower_better' },
      { key: 'evictions', label: 'Evictions', value: evictions, formatted: String(evictions), polarity: 'lower_better' },
      {
        key: 'hitRate',
        label: 'Hit rate',
        value: Number(hitRate.toFixed(1)),
        formatted: `${hitRate.toFixed(1)}%`,
        unit: '%',
        polarity: 'higher_better',
      },
      {
        key: 'estAmat',
        label: 'Est. AMAT (model)',
        value: Number(estAmat.toFixed(2)),
        formatted: `${estAmat.toFixed(2)} cyc`,
        unit: 'cyc',
        polarity: 'lower_better',
        estimated: true,
      },
    ];

    const metricMap = Object.fromEntries(metrics.map((m) => [m.key, m.value]));
    const summary: CacheSummary = {
      numSets,
      associativity,
      lineSize,
      capacity: cap,
      policy,
      offsetBits,
      indexBits,
      tagBits,
      addressWidth: ADDRESS_WIDTH,
      hitLatencyCycles,
      missPenaltyCycles,
      sequence,
      finalGrid: grid,
    };

    const workloadLabel =
      workload === 'custom'
        ? `custom(${sequence.length})`
        : `${workload}(${sequence.length})`;

    return {
      experimentId: 'cpu-cache',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel,
      initialStateSummary: warmCount > 0 ? `Warm start (${warmCount} preloaded accesses)` : 'Cold start (all ways invalid)',
      metrics,
      metricMap,
      events,
      eventCount: events.length,
      summary,
      runAtIso: new Date().toISOString(),
    };
  },
};
