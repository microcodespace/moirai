import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface DbIndexSummary {
  rowCount: number;
  pageCapacity: number;
  fanout: number;
  selectivityPct: number;
  cacheState: 'cold' | 'warm_internal';
  totalHeapPages: number;
  matchedRows: number;
  treeHeight: number;
  fullScanPageReads: number;
  indexInternalReads: number;
  indexLeafReads: number;
  heapFetchReads: number;
  indexTotalPageReads: number;
  winner: 'B-Tree Index' | 'Full Scan' | 'Tie';
}

export const DB_INDEXING_EXPERIMENT: ExperimentDefinition = {
  id: 'db-indexing',
  code: 'LAB-04',
  title: 'Database Indexing (Full Scan vs. B-Tree)',
  shortTitle: 'DB Indexing',
  category: 'Databases',
  modelVersion: '1.0.0',
  summary:
    'Compares modeled page reads for a sequential full table scan against a simplified B-tree index lookup across row counts, fanout, selectivity, and internal-page cache warmth.',
  question: 'At what predicate selectivity does a B-tree index stop beating a sequential table scan in modeled page reads?',
  assumptions: [
    'Uniformly distributed rows across heap pages; worst-case unclustered random heap fetch cap bounded at total heap pages.',
    'Counts logical page reads only — does NOT predict wall-clock query time (sequential vs. random I/O speeds, OS readahead, and SIMD differ dramatically).',
    'Warm internal cache assumes root and internal B-tree nodes are already resident in the buffer pool.',
  ],
  limitations: [
    'Does not model covering/index-only scans, bitmap heap scans, LSM-trees, or MVCC dead-tuple bloat.',
  ],
  references: [
    {
      label: 'PostgreSQL Query Planner — Index Cost Estimates',
      url: 'https://www.postgresql.org/docs/current/using-explain.html',
      publisher: 'PostgreSQL',
    },
  ],
  links: {
    parentAtlasNodeId: 'b-tree-index',
    relatedAtlasNodeIds: ['b-tree-index', 'database', 'storage-engine', 'sql-engine'],
    architectureNodeId: 'database',
    relationshipPair: { a: 'sql-engine', b: 'b-tree-index' },
    observatoryScenarioId: 'app-to-database',
  },
  maxEvents: 20,
  defaultSeed: 1,
  defaultConfig: {
    rowCount: 100000,
    pageCapacity: 100,
    fanout: 64,
    selectivityPct: 1,
    cacheState: 'cold',
  },
  params: [
    {
      key: 'rowCount',
      label: 'Synthetic table rows',
      type: 'number',
      min: 100,
      max: 10000000,
      step: 1000,
      defaultValue: 100000,
      description: 'Total rows stored in the synthetic table.',
      group: 'Dataset',
    },
    {
      key: 'pageCapacity',
      label: 'Rows per heap page',
      type: 'number',
      unit: 'rows/pg',
      min: 5,
      max: 1000,
      step: 5,
      defaultValue: 100,
      description: 'Number of table tuples packed inside one data page.',
      group: 'Storage',
    },
    {
      key: 'fanout',
      label: 'B-tree index fanout',
      type: 'number',
      unit: 'keys/pg',
      min: 4,
      max: 512,
      step: 4,
      defaultValue: 64,
      description: 'Approximate branching factor per index node page.',
      group: 'Index',
    },
    {
      key: 'selectivityPct',
      label: 'Predicate selectivity',
      type: 'number',
      unit: '%',
      min: 0.01,
      max: 100,
      step: 0.5,
      defaultValue: 1,
      description: 'Percentage of table rows matching the WHERE predicate.',
      group: 'Query',
    },
    {
      key: 'cacheState',
      label: 'Buffer pool cache state',
      type: 'select',
      options: [
        { value: 'cold', label: 'Cold (all pages counted)' },
        { value: 'warm_internal', label: 'Warm root & internal nodes' },
      ],
      defaultValue: 'cold',
      description: 'Whether upper B-tree pages are assumed cached in memory.',
      group: 'Cache',
    },
  ],
  prediction: {
    question: 'At 25% selectivity on an unclustered table, which reads fewer pages?',
    options: [
      { id: 'btree', label: 'B-Tree index lookup' },
      { id: 'scan', label: 'Full table scan' },
      { id: 'tie', label: 'Same page count' },
    ],
    evaluate: (_baseline, current) => {
      const s = current.summary as DbIndexSummary;
      return {
        outcomeLabel: `${s.winner} wins (${s.indexTotalPageReads} index vs. ${s.fullScanPageReads} full scan pages)`,
        explanation:
          s.winner === 'Full Scan'
            ? 'Fetching many matching rows across random heap pages touches nearly every table page plus index overhead.'
            : 'Selective predicates skip most heap pages by descending the compact B-tree index first.',
        relatedEventIndices: [0, 1, 2],
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const rows = Number(config.rowCount);
    const cap = Number(config.pageCapacity);
    const fanout = Number(config.fanout);
    const sel = Number(config.selectivityPct);
    if (!Number.isFinite(rows) || rows < 100) issues.push({ field: 'rowCount', message: 'Rows must be >= 100.' });
    if (!Number.isFinite(cap) || cap < 5) issues.push({ field: 'pageCapacity', message: 'Page capacity must be >= 5.' });
    if (!Number.isFinite(fanout) || fanout < 4) issues.push({ field: 'fanout', message: 'Fanout must be >= 4.' });
    if (!Number.isFinite(sel) || sel <= 0 || sel > 100) issues.push({ field: 'selectivityPct', message: 'Selectivity must be between 0.01% and 100%.' });
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const rowCount = Math.floor(Number(config.rowCount));
    const pageCapacity = Math.floor(Number(config.pageCapacity));
    const fanout = Math.floor(Number(config.fanout));
    const selectivityPct = Number(config.selectivityPct);
    const cacheState = config.cacheState === 'warm_internal' ? 'warm_internal' : 'cold';

    const totalHeapPages = Math.ceil(rowCount / pageCapacity);
    const matchedRows = Math.max(1, Math.round((rowCount * selectivityPct) / 100));
    const leafPagesTotal = Math.max(1, Math.ceil(rowCount / fanout));
    const treeHeight = Math.max(1, Math.ceil(Math.log(Math.max(fanout, rowCount)) / Math.log(fanout)));
    const internalDepth = Math.max(0, treeHeight - 1);

    const indexInternalReads = cacheState === 'warm_internal' ? 0 : internalDepth;
    const indexLeafReads = Math.max(1, Math.ceil((leafPagesTotal * selectivityPct) / 100));
    // Expected distinct heap pages touched (coupon-collector / Cardenas approximation)
    const probNotHit = Math.pow(1 - 1 / totalHeapPages, matchedRows);
    const heapFetchReads = Math.min(totalHeapPages, Math.max(1, Math.round(totalHeapPages * (1 - probNotHit))));

    const indexTotalPageReads = indexInternalReads + indexLeafReads + heapFetchReads;
    const fullScanPageReads = totalHeapPages;
    const winner: DbIndexSummary['winner'] =
      indexTotalPageReads < fullScanPageReads
        ? 'B-Tree Index'
        : fullScanPageReads < indexTotalPageReads
          ? 'Full Scan'
          : 'Tie';

    const events: SimulationEvent[] = [
      {
        index: 0,
        time: indexInternalReads,
        timeUnit: 'reads',
        kind: 'traverse',
        title: `Descend B-tree (${treeHeight} levels)`,
        summary:
          cacheState === 'warm_internal'
            ? `Root/internal nodes cached in buffer pool (0 disk reads); reached leaf level.`
            : `Read ${indexInternalReads} root/internal index page(s) descending height-${treeHeight} tree.`,
        detail: { Height: treeHeight, 'Internal reads': indexInternalReads, Cache: cacheState },
        snapshot: { stage: 'traverse', indexInternalReads, indexLeafReads, heapFetchReads, totalHeapPages },
      },
      {
        index: 1,
        time: indexInternalReads + indexLeafReads,
        timeUnit: 'reads',
        kind: 'leaf',
        title: `Scan ${indexLeafReads} leaf page(s)`,
        summary: `Scanned ${indexLeafReads} index leaf page(s) to collect ${matchedRows} matching row pointers.`,
        detail: { 'Matched rows': matchedRows, 'Leaf reads': indexLeafReads },
        snapshot: { stage: 'leaf', indexInternalReads, indexLeafReads, heapFetchReads, totalHeapPages },
      },
      {
        index: 2,
        time: indexTotalPageReads,
        timeUnit: 'reads',
        kind: 'heap',
        title: `Fetch ${heapFetchReads} heap page(s)`,
        summary: `Expected distinct heap page fetches: ${heapFetchReads} (total index path = ${indexTotalPageReads} vs. full scan = ${fullScanPageReads}).`,
        detail: { 'Heap fetches': heapFetchReads, 'Index total': indexTotalPageReads, 'Full scan': fullScanPageReads },
        snapshot: { stage: 'heap', indexInternalReads, indexLeafReads, heapFetchReads, totalHeapPages },
      },
    ];

    const metrics: MetricEntry[] = [
      { key: 'fullScanPages', label: 'Full scan reads', value: fullScanPageReads, formatted: `${fullScanPageReads} pgs`, unit: 'pgs', polarity: 'lower_better', estimated: true },
      { key: 'indexPages', label: 'B-tree reads', value: indexTotalPageReads, formatted: `${indexTotalPageReads} pgs`, unit: 'pgs', polarity: 'lower_better', estimated: true },
      { key: 'treeHeight', label: 'Tree height', value: treeHeight, formatted: `${treeHeight} levels`, unit: 'levels', polarity: 'lower_better' },
      { key: 'matchedRows', label: 'Matched rows', value: matchedRows, formatted: String(matchedRows), polarity: 'neutral' },
    ];

    const summary: DbIndexSummary = {
      rowCount,
      pageCapacity,
      fanout,
      selectivityPct,
      cacheState,
      totalHeapPages,
      matchedRows,
      treeHeight,
      fullScanPageReads,
      indexInternalReads,
      indexLeafReads,
      heapFetchReads,
      indexTotalPageReads,
      winner,
    };

    return {
      experimentId: 'db-indexing',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel: `${rowCount} rows @ ${selectivityPct}% sel`,
      initialStateSummary: `Cache: ${cacheState}, ${totalHeapPages} heap pages, fanout ${fanout}`,
      metrics,
      metricMap: Object.fromEntries(metrics.map((m) => [m.key, m.value])),
      events,
      eventCount: events.length,
      summary,
      runAtIso: new Date().toISOString(),
    };
  },
};
