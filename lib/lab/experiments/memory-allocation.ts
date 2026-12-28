import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface MemoryBlock {
  start: number;
  size: number;
  id: string | null; // null = free
}

export interface MemoryOp {
  kind: 'alloc' | 'free';
  id: string;
  size?: number;
}

export interface MemoryEventSnapshot {
  blocks: MemoryBlock[];
  totalSize: number;
  activeBlockStart: number | null;
  failed: boolean;
  freeBytes: number;
  largestFree: number;
  externalFragPct: number;
}

export function parseMemoryOps(raw: string): { ops: MemoryOp[]; error?: string } {
  const parts = raw
    .split(/[;\n,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { ops: [], error: 'Provide at least one operation (e.g., A:20; B:15; free:A).' };
  }
  const ops: MemoryOp[] = [];
  for (const part of parts) {
    const [a, b] = part.split(':').map((s) => s.trim());
    if (!a || !b) {
      return { ops: [], error: `Invalid op "${part}". Use ID:SIZE to allocate or free:ID to free.` };
    }
    if (a.toLowerCase() === 'free') {
      ops.push({ kind: 'free', id: b });
    } else {
      const sz = Number(b);
      if (!Number.isInteger(sz) || sz <= 0) {
        return { ops: [], error: `Allocation size for "${a}" must be a positive integer.` };
      }
      ops.push({ kind: 'alloc', id: a, size: sz });
    }
  }
  return { ops };
}

function coalesce(blocks: MemoryBlock[]): MemoryBlock[] {
  const out: MemoryBlock[] = [];
  for (const b of blocks) {
    const prev = out[out.length - 1];
    if (prev && prev.id === null && b.id === null) {
      prev.size += b.size;
    } else {
      out.push({ ...b });
    }
  }
  return out;
}

function calcFrag(blocks: MemoryBlock[]) {
  const freeBlocks = blocks.filter((b) => b.id === null);
  const freeBytes = freeBlocks.reduce((s, b) => s + b.size, 0);
  const largestFree = freeBlocks.reduce((m, b) => Math.max(m, b.size), 0);
  const externalFragPct = freeBytes > 0 ? ((freeBytes - largestFree) / freeBytes) * 100 : 0;
  return { freeBytes, largestFree, externalFragPct };
}

export const MEMORY_ALLOCATION_EXPERIMENT: ExperimentDefinition = {
  id: 'memory-allocation',
  code: 'LAB-05',
  title: 'Memory Allocation (First-Fit vs. Best-Fit)',
  shortTitle: 'Memory Alloc',
  category: 'Operating Systems',
  modelVersion: '1.0.0',
  summary:
    'Replays an exact sequence of heap allocations and frees under First-Fit or Best-Fit, showing splitting, coalescing, failed requests, and external fragmentation.',
  question: 'Does Best-Fit always reduce external fragmentation compared to First-Fit?',
  assumptions: [
    'Contiguous linear heap with immediate coalescing of adjacent free blocks on free().',
    'No allocator metadata header bytes or alignment rounding overhead.',
    'External fragmentation = (totalFree - largestFreeBlock) / totalFree.',
  ],
  limitations: [
    'Production allocators (jemalloc, mimalloc, glibc malloc) use size-segregated bins, thread caches, and virtual paging.',
  ],
  references: [
    {
      label: 'Operating Systems: Three Easy Pieces — Free-Space Management',
      url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/vm-freespace.pdf',
      publisher: 'OSTEP',
    },
  ],
  links: {
    parentAtlasNodeId: 'virtual-memory',
    relatedAtlasNodeIds: ['virtual-memory', 'runtime-gc', 'os-kernel'],
    architectureNodeId: 'os-kernel',
    relationshipPair: { a: 'virtual-memory', b: 'os-kernel' },
  },
  maxEvents: 64,
  defaultSeed: 1,
  defaultConfig: {
    heapSize: 100,
    policy: 'first-fit',
    sequence: 'A:20; B:30; C:20; D:15; G:15; free:B; free:D; E:12; F:25',
  },
  params: [
    {
      key: 'heapSize',
      label: 'Total heap size',
      type: 'number',
      unit: 'units',
      min: 32,
      max: 1024,
      step: 8,
      defaultValue: 100,
      description: 'Contiguous memory arena size.',
      group: 'Arena',
    },
    {
      key: 'policy',
      label: 'Placement policy',
      type: 'select',
      options: [
        { value: 'first-fit', label: 'First-Fit (lowest address)' },
        { value: 'best-fit', label: 'Best-Fit (smallest sufficient gap)' },
      ],
      defaultValue: 'first-fit',
      description: 'Rule selecting which free block satisfies an allocation.',
      group: 'Policy',
    },
    {
      key: 'sequence',
      label: 'Alloc / Free sequence',
      type: 'text',
      defaultValue: 'A:20; B:30; C:20; D:15; G:15; free:B; free:D; E:12; F:25',
      description: 'ID:SIZE to allocate or free:ID to release.',
      group: 'Workload',
    },
  ],
  prediction: {
    question: 'Will switching between First-Fit and Best-Fit allow the final allocation to succeed with less fragmentation?',
    options: [
      { id: 'less', label: 'Less fragmentation' },
      { id: 'same', label: 'Same fragmentation' },
      { id: 'more', label: 'More fragmentation' },
    ],
    evaluate: (baseline, current) => {
      const cf = current.metricMap.fragPct ?? 0;
      if (!baseline) {
        return {
          outcomeLabel: `Final fragmentation: ${cf.toFixed(1)}%`,
          explanation: 'Pin baseline and flip between First-Fit and Best-Fit to compare block splitting.',
          relatedEventIndices: [Math.max(0, current.events.length - 1)],
        };
      }
      const bf = baseline.metricMap.fragPct ?? 0;
      const diff = cf - bf;
      return {
        outcomeLabel: `Fragmentation ${bf.toFixed(1)}% → ${cf.toFixed(1)}% (${diff > 0 ? '+' : ''}${diff.toFixed(1)}%)`,
        explanation: 'Inspect allocation events after the first free() to see how hole selection altered remaining contiguous space.',
        relatedEventIndices: current.events.slice(-2).map((e) => e.index),
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const sz = Number(config.heapSize);
    if (!Number.isInteger(sz) || sz < 32 || sz > 1024) {
      issues.push({ field: 'heapSize', message: 'Heap size must be an integer between 32 and 1024.' });
    }
    const parsed = parseMemoryOps(String(config.sequence ?? ''));
    if (parsed.error) issues.push({ field: 'sequence', message: parsed.error });
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const totalSize = Math.floor(Number(config.heapSize));
    const policy = config.policy === 'best-fit' ? 'best-fit' : 'first-fit';
    const ops = parseMemoryOps(String(config.sequence ?? '')).ops;

    let blocks: MemoryBlock[] = [{ start: 0, size: totalSize, id: null }];
    let failedAllocs = 0;
    const events: SimulationEvent[] = [];

    ops.forEach((op, idx) => {
      let activeStart: number | null = null;
      let failed = false;
      let kind = op.kind;
      let title = '';
      let summary = '';

      if (op.kind === 'alloc') {
        const size = op.size ?? 1;
        let chosenIdx = -1;
        if (policy === 'first-fit') {
          chosenIdx = blocks.findIndex((b) => b.id === null && b.size >= size);
        } else {
          let bestSize = Infinity;
          for (let i = 0; i < blocks.length; i++) {
            if (blocks[i].id === null && blocks[i].size >= size && blocks[i].size < bestSize) {
              bestSize = blocks[i].size;
              chosenIdx = i;
            }
          }
        }
        if (chosenIdx === -1) {
          failed = true;
          failedAllocs++;
          kind = 'alloc';
          title = `#${idx + 1} ALLOC ${op.id}(${size}) FAILED`;
          summary = `No single contiguous free block >= ${size} units under ${policy}.`;
        } else {
          const target = blocks[chosenIdx];
          activeStart = target.start;
          const rem = target.size - size;
          const inserted: MemoryBlock[] = [{ start: target.start, size, id: op.id }];
          if (rem > 0) inserted.push({ start: target.start + size, size: rem, id: null });
          blocks.splice(chosenIdx, 1, ...inserted);
          title = `#${idx + 1} ALLOC ${op.id}(${size})`;
          summary = `Placed ${op.id} at offset ${activeStart}${rem > 0 ? ` (split remainder ${rem} units)` : ' (exact fit)'}.`;
        }
      } else {
        const freeIdx = blocks.findIndex((b) => b.id === op.id);
        if (freeIdx === -1) {
          failed = true;
          title = `#${idx + 1} FREE ${op.id} (missing)`;
          summary = `Block "${op.id}" is not currently allocated.`;
        } else {
          activeStart = blocks[freeIdx].start;
          const prevCount = blocks.length;
          blocks[freeIdx].id = null;
          blocks = coalesce(blocks);
          const merged = prevCount - blocks.length;
          title = `#${idx + 1} FREE ${op.id}`;
          summary = `Released ${op.id} at offset ${activeStart}${merged > 0 ? ` and coalesced ${merged} adjacent free gap(s)` : ''}.`;
        }
      }

      const frag = calcFrag(blocks);
      events.push({
        index: idx,
        time: idx + 1,
        timeUnit: 'op',
        kind: failed ? 'fail' : kind,
        title,
        summary,
        detail: {
          Policy: policy,
          Free: `${frag.freeBytes} units`,
          'Largest free': `${frag.largestFree} units`,
          Fragmentation: `${frag.externalFragPct.toFixed(1)}%`,
        },
        snapshot: {
          blocks: blocks.map((b) => ({ ...b })),
          totalSize,
          activeBlockStart: activeStart,
          failed,
          ...frag,
        } satisfies MemoryEventSnapshot,
      });
    });

    const finalFrag = calcFrag(blocks);
    const metrics: MetricEntry[] = [
      { key: 'fragPct', label: 'External frag.', value: Number(finalFrag.externalFragPct.toFixed(1)), formatted: `${finalFrag.externalFragPct.toFixed(1)}%`, unit: '%', polarity: 'lower_better' },
      { key: 'largestFree', label: 'Largest free', value: finalFrag.largestFree, formatted: `${finalFrag.largestFree} u`, unit: 'u', polarity: 'higher_better' },
      { key: 'freeBytes', label: 'Total free', value: finalFrag.freeBytes, formatted: `${finalFrag.freeBytes} u`, unit: 'u', polarity: 'neutral' },
      { key: 'failedAllocs', label: 'Failed allocs', value: failedAllocs, formatted: String(failedAllocs), polarity: 'lower_better' },
    ];

    return {
      experimentId: 'memory-allocation',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel: `${ops.length} ops`,
      initialStateSummary: `Single free block of ${totalSize} units (${policy})`,
      metrics,
      metricMap: Object.fromEntries(metrics.map((m) => [m.key, m.value])),
      events,
      eventCount: events.length,
      summary: { totalSize, policy, blocks },
      runAtIso: new Date().toISOString(),
    };
  },
};
