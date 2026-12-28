import type { ArchitectureModel } from '../types';

export const DATABASE_ARCHITECTURE_MODEL: ArchitectureModel = {
  id: 'arch-database',
  parentAtlasNodeId: 'database',
  title: 'Relational Database',
  subtitle: 'Representative SQL database management architecture',
  kind: 'software',
  summary:
    'Logical software pipeline showing how a relational database parses declarative queries, plans execution strategies, enforces transactional isolation, buffers pages, indexes keys, and guarantees durability.',
  scope: {
    kind: 'representative',
    summary:
      'Models the core components common to disk-oriented ACID relational databases (such as PostgreSQL, MySQL/InnoDB, and SQLite) without asserting one fixed storage layout.',
    variesByImplementation: [
      'Storage engines differ sharply: heap/B+ tree pages (PostgreSQL, InnoDB) vs. append-only LSM-trees (RocksDB-based engines) vs. columnar analytic formats.',
      'Concurrency control ranges from multi-version concurrency control (MVCC) to strict two-phase locking (2PL) or optimistic validation.',
      'Execution engines vary across row-at-a-time Volcano iterators, vectorized batches, and JIT-compiled query pipelines.',
    ],
    disclaimer:
      'Logical software architecture model; component names and exact boundaries vary across concrete database implementations.',
  },
  layers: [
    {
      id: 'db-query',
      name: 'Query Front-End',
      shortLabel: 'Query Layer',
      description: 'Syntax parsing, semantic binding, and cost-based query optimization.',
      order: 3,
      accentColor: '#c49d5a',
      isBoundary: true,
    },
    {
      id: 'db-exec-txn',
      name: 'Execution & Transactions',
      shortLabel: 'Exec & Txn',
      description: 'Physical plan execution coordinated with ACID transaction and concurrency managers.',
      order: 2,
      accentColor: '#56b6c2',
      isBoundary: true,
    },
    {
      id: 'db-mem-index',
      name: 'Memory & Access Methods',
      shortLabel: 'Buffer & Index',
      description: 'In-memory buffer pool caching data pages alongside auxiliary search indexes.',
      order: 1,
      accentColor: '#6b9ac4',
      isBoundary: true,
    },
    {
      id: 'db-storage',
      name: 'Storage & Durability',
      shortLabel: 'Storage & WAL',
      description: 'Page-oriented storage engine, write-ahead durability log, and persistent storage files.',
      order: 0,
      accentColor: '#cf7455',
      isBoundary: true,
    },
  ],
  components: [
    {
      id: 'db-parser',
      name: 'Query Parser',
      category: 'Query front-end',
      layerId: 'db-query',
      purpose:
        'Tokenizes and parses declarative SQL text into a structured syntax tree while resolving table and column names against the catalog.',
      inputs: ['SQL query string and bind parameters'],
      outputs: ['Validated logical query tree'],
      responsibilities: [
        'Reject malformed syntax and unauthorized or missing schema references early.',
        'Normalize expressions for downstream planning.',
      ],
      constraints: [
        'Schema metadata changes require careful cache invalidation or catalog locking.',
      ],
      relatedAtlasNodeIds: ['sql-engine', 'compiler'],
      sources: [
        {
          label: 'PostgreSQL Documentation — The Path of a Query',
          url: 'https://www.postgresql.org/docs/current/query-path.html',
          publisher: 'PostgreSQL Global Development Group',
        },
      ],
      slot: { x: -2.4, z: 0, w: 3.6, h: 0.48, d: 2.5 },
    },
    {
      id: 'db-planner',
      name: 'Query Planner',
      category: 'Cost-based optimizer',
      layerId: 'db-query',
      purpose:
        'Evaluates candidate access paths and join orders using table statistics to pick an efficient physical execution plan.',
      inputs: ['Validated logical query tree', 'Table/index statistics'],
      outputs: ['Physical execution plan tree'],
      responsibilities: [
        'Decide between index scans, sequential scans, hash/merge/nested-loop joins, and aggregations.',
        'Rewrite predicates where semantically safe to minimize scanned pages.',
      ],
      constraints: [
        'Stale or skewed statistics can lead to suboptimal plan choices.',
      ],
      implementationNotes:
        'Some databases rely heavily on rule-based rewrites while modern OLTP/OLAP engines combine dynamic-programming cost optimization with adaptive runtime feedback.',
      relatedAtlasNodeIds: ['sql-engine'],
      sources: [
        {
          label: 'Architecture of a Database System',
          url: 'https://dsf.berkeley.edu/papers/fntdb07-architecture.pdf',
          publisher: 'Hellerstein, Stonebraker & Hamilton',
        },
      ],
      slot: { x: 2.4, z: 0, w: 3.8, h: 0.5, d: 2.5 },
    },
    {
      id: 'db-executor',
      name: 'Execution Engine',
      category: 'Query evaluation',
      layerId: 'db-exec-txn',
      purpose:
        'Executes the physical plan operators (scans, filters, joins, sorts, updates) to produce result rows or apply modifications.',
      inputs: ['Physical execution plan', 'Visible tuples from storage/indexes'],
      outputs: ['Result row stream', 'Tuple insert/update/delete operations'],
      responsibilities: [
        'Coordinate operator pipelines and manage spill-to-disk work memory for large sorts or hashes.',
      ],
      constraints: [
        'Memory budgets govern whether sorts and hash joins complete in RAM or spill to temporary files.',
      ],
      implementationNotes:
        'Implemented as Volcano pull-based iterators, vectorized column batches, or compiled native code depending on workload focus.',
      relatedAtlasNodeIds: ['sql-engine', 'database'],
      sources: [
        {
          label: 'PostgreSQL Documentation — Executor',
          url: 'https://www.postgresql.org/docs/current/executor.html',
          publisher: 'PostgreSQL Global Development Group',
        },
      ],
      slot: { x: -3.2, z: 0, w: 2.7, h: 0.55, d: 2.4 },
    },
    {
      id: 'db-txn-mgr',
      name: 'Transaction Manager',
      category: 'ACID coordination',
      layerId: 'db-exec-txn',
      purpose:
        'Tracks transaction lifecycles (begin, commit, abort) to ensure groups of operations succeed or roll back atomically.',
      inputs: ['Transaction control statements', 'Log flush confirmations'],
      outputs: ['Commit/abort visibility markers', 'Rollback instructions'],
      responsibilities: [
        'Assign transaction identifiers and coordinate durable commit ordering with the write-ahead log.',
      ],
      constraints: [
        'Long-running open transactions can delay garbage collection of obsolete row versions.',
      ],
      relatedAtlasNodeIds: ['database', 'wal'],
      sources: [
        {
          label: 'Architecture of a Database System',
          url: 'https://dsf.berkeley.edu/papers/fntdb07-architecture.pdf',
          publisher: 'Hellerstein, Stonebraker & Hamilton',
        },
      ],
      slot: { x: 0, z: 0, w: 2.6, h: 0.55, d: 2.4 },
    },
    {
      id: 'db-concurrency',
      name: 'Concurrency Control',
      category: 'Isolation manager',
      layerId: 'db-exec-txn',
      purpose:
        'Coordinates concurrent readers and writers to uphold the configured isolation level without corrupting shared data.',
      inputs: ['Row/page access intents', 'Transaction snapshots or lock requests'],
      outputs: ['Visibility verdicts', 'Lock grants or serialization abort signals'],
      responsibilities: [
        'Prevent dirty reads, lost updates, or write skew according to isolation guarantees.',
      ],
      constraints: [
        'Stricter isolation levels trade concurrency or abort/retry rates for stronger correctness guarantees.',
      ],
      implementationNotes:
        'Common strategies include MVCC snapshots (PostgreSQL, InnoDB), two-phase locking (2PL), and optimistic concurrency control.',
      relatedAtlasNodeIds: ['database', 'consensus-protocol'],
      sources: [
        {
          label: 'PostgreSQL Documentation — Concurrency Control',
          url: 'https://www.postgresql.org/docs/current/mvcc.html',
          publisher: 'PostgreSQL Global Development Group',
        },
      ],
      slot: { x: 3.3, z: 0, w: 2.7, h: 0.55, d: 2.4 },
    },
    {
      id: 'db-buffer',
      name: 'Buffer Manager',
      category: 'Memory pool',
      layerId: 'db-mem-index',
      purpose:
        'Caches frequently accessed table and index pages in RAM to minimize expensive persistent storage reads and coordinate safe dirty-page writeback.',
      inputs: ['Page pin/unpin requests from executor & indexes', 'Pages read from storage'],
      outputs: ['In-memory page frames', 'Evicted dirty pages flushed to storage'],
      responsibilities: [
        'Enforce write-ahead logging discipline (WAL flushed before corresponding dirty page eviction).',
        'Select victim pages for eviction (clock, LRU variants, or 2Q).',
      ],
      constraints: [
        'Pool sizing balances database caching against operating system memory pressure.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy', 'virtual-memory'],
      sources: [
        {
          label: 'CMU 15-445 Database Systems Notes — Buffer Pool',
          url: 'https://15445.courses.cs.cmu.edu/',
          publisher: 'Carnegie Mellon University',
        },
      ],
      slot: { x: -2.4, z: 0, w: 3.7, h: 0.52, d: 2.5 },
    },
    {
      id: 'db-indexes',
      name: 'Indexes',
      category: 'Access methods',
      layerId: 'db-mem-index',
      purpose:
        'Maintains auxiliary lookup structures (commonly B+ trees or hash/LSM indexes) allowing selective queries to locate rows without scanning every page.',
      inputs: ['Lookup predicates/keys', 'Key insert/update/delete events'],
      outputs: ['Matching tuple identifiers / record pointers'],
      responsibilities: [
        'Support fast point lookups, ordered range scans, and uniqueness enforcement.',
      ],
      constraints: [
        'Every additional index consumes storage space and adds maintenance overhead on writes.',
      ],
      implementationNotes:
        'B+ trees dominate general-purpose OLTP; LSM-trees excel for write-heavy workloads; GIN/GiST/vector indexes serve specialized search types.',
      relatedAtlasNodeIds: ['b-tree-index', 'lsm-tree'],
      sources: [
        {
          label: 'PostgreSQL Documentation — Indexes',
          url: 'https://www.postgresql.org/docs/current/indexes.html',
          publisher: 'PostgreSQL Global Development Group',
        },
      ],
      slot: { x: 2.4, z: 0, w: 3.7, h: 0.52, d: 2.5 },
    },
    {
      id: 'db-storage-engine',
      name: 'Storage Engine',
      category: 'Physical data organization',
      layerId: 'db-storage',
      purpose:
        'Manages how tables, rows/columns, free space, and page headers are laid out and updated across persistent files.',
      inputs: ['Page read/write commands from buffer manager'],
      outputs: ['Formatted storage pages', 'Write-ahead log records for mutations'],
      responsibilities: [
        'Organize slotted pages or SSTable files and reclaim deleted row space (compaction/vacuum).',
      ],
      constraints: [
        'Write amplification and fragmentation vary heavily between in-place page updates and append-only engines.',
      ],
      relatedAtlasNodeIds: ['storage-engine', 'b-tree-index', 'lsm-tree'],
      sources: [
        {
          label: 'Architecture of a Database System',
          url: 'https://dsf.berkeley.edu/papers/fntdb07-architecture.pdf',
          publisher: 'Hellerstein, Stonebraker & Hamilton',
        },
      ],
      slot: { x: -3.2, z: 0, w: 2.8, h: 0.52, d: 2.5 },
    },
    {
      id: 'db-wal',
      name: 'Write-Ahead Log',
      category: 'Durability log',
      layerId: 'db-storage',
      purpose:
        'Sequentially records state changes before modified data pages are flushed in place, enabling crash recovery and replication.',
      inputs: ['Mutation log records', 'Commit flush requests'],
      outputs: ['Durable log segments flushed to storage', 'Replay stream on recovery'],
      responsibilities: [
        'Ensure committed transactions survive crashes without forcing random full-page disk writes at commit time.',
        'Provide an ordered change stream for replicas or point-in-time recovery.',
      ],
      constraints: [
        'Synchronous fsync latency at commit time limits single-transaction write rate without group commit.',
      ],
      relatedAtlasNodeIds: ['wal', 'storage-engine'],
      sources: [
        {
          label: 'PostgreSQL Documentation — Write-Ahead Logging',
          url: 'https://www.postgresql.org/docs/current/wal-intro.html',
          publisher: 'PostgreSQL Global Development Group',
        },
      ],
      slot: { x: 0, z: 0, w: 2.7, h: 0.52, d: 2.5 },
    },
    {
      id: 'db-persistent',
      name: 'Persistent Storage',
      category: 'Durable media / OS files',
      layerId: 'db-storage',
      purpose:
        'Underlying non-volatile files or block volumes holding table data files, indexes, and write-ahead log segments across restarts.',
      inputs: ['Sequential WAL appends', 'Random or batched page reads/writes'],
      outputs: ['Durable bytes retrieved after restarts or cache misses'],
      responsibilities: [
        'Retain committed records through power loss via operating system file APIs or direct I/O.',
      ],
      constraints: [
        'Durability guarantees depend on honest hardware write-cache flush behavior (fsync / FUA).',
      ],
      relatedAtlasNodeIds: ['filesystem', 'object-storage'],
      sources: [
        {
          label: 'CMU 15-445 Database Systems Notes',
          url: 'https://15445.courses.cs.cmu.edu/',
          publisher: 'Carnegie Mellon University',
        },
      ],
      slot: { x: 3.3, z: 0, w: 2.8, h: 0.52, d: 2.5 },
    },
  ],
  connections: [
    {
      id: 'db-c-parse-plan',
      from: 'db-parser',
      to: 'db-planner',
      kind: 'data_flow',
      label: 'Logical query tree',
      description: 'Passes validated relational algebra / AST representation to the cost-based optimizer.',
    },
    {
      id: 'db-c-plan-exec',
      from: 'db-planner',
      to: 'db-executor',
      kind: 'control_flow',
      label: 'Physical plan',
      description: 'Hands off the chosen scan, index, and join plan to the execution engine.',
    },
    {
      id: 'db-c-exec-txn',
      from: 'db-executor',
      to: 'db-txn-mgr',
      kind: 'dependency',
      label: 'Txn context',
      description: 'Runs statements inside an active transaction lifecycle.',
      bidirectional: true,
    },
    {
      id: 'db-c-txn-conc',
      from: 'db-txn-mgr',
      to: 'db-concurrency',
      kind: 'control_flow',
      label: 'Snapshots / locks',
      description: 'Coordinates visibility rules and conflict detection across concurrent transactions.',
      bidirectional: true,
    },
    {
      id: 'db-c-exec-idx',
      from: 'db-executor',
      to: 'db-indexes',
      kind: 'data_flow',
      label: 'Index lookup',
      description: 'Probes index keys to retrieve matching record pointers efficiently.',
      bidirectional: true,
    },
    {
      id: 'db-c-exec-buf',
      from: 'db-executor',
      to: 'db-buffer',
      kind: 'data_flow',
      label: 'Fetch pages',
      description: 'Pins and reads table pages through the in-memory buffer pool.',
      bidirectional: true,
    },
    {
      id: 'db-c-idx-buf',
      from: 'db-indexes',
      to: 'db-buffer',
      kind: 'dependency',
      label: 'Cached index pages',
      description: 'Loads and pins B+ tree / index nodes inside the buffer manager.',
      bidirectional: true,
    },
    {
      id: 'db-c-buf-storage',
      from: 'db-buffer',
      to: 'db-storage-engine',
      kind: 'data_flow',
      label: 'Page read / flush',
      description: 'Requests missing pages and flushes dirty pages back through the storage engine.',
      bidirectional: true,
    },
    {
      id: 'db-c-storage-wal',
      from: 'db-storage-engine',
      to: 'db-wal',
      kind: 'data_flow',
      label: 'Append log records',
      description: 'Records state modifications sequentially before in-place page updates reach disk.',
    },
    {
      id: 'db-c-txn-wal',
      from: 'db-txn-mgr',
      to: 'db-wal',
      kind: 'control_flow',
      label: 'Durable commit flush',
      description: 'Waits for commit log record durability before acknowledging commit to clients.',
    },
    {
      id: 'db-c-wal-disk',
      from: 'db-wal',
      to: 'db-persistent',
      kind: 'data_flow',
      label: 'Sequential fsync',
      description: 'Persists log segments onto non-volatile storage.',
    },
    {
      id: 'db-c-storage-disk',
      from: 'db-storage-engine',
      to: 'db-persistent',
      kind: 'data_flow',
      label: 'Data file I/O',
      description: 'Reads and writes table and index files on persistent storage.',
      bidirectional: true,
    },
  ],
  walkthroughs: [
    {
      id: 'db-wt-indexed-query',
      title: 'Indexed query',
      summary:
        'Traces a representative SELECT query with an indexed predicate through parsing, planning, index lookup, visibility checking, and result delivery.',
      caveat:
        'Conceptual walkthrough — real engines optimize, batch, cache plans, and differ in whether they use MVCC snapshots or locking.',
      steps: [
        {
          id: 'db-s1',
          title: '1. Parse SQL statement',
          description:
            'The query parser validates SQL syntax and resolves referenced tables and columns into a structured logical query tree.',
          activeComponentIds: ['db-parser'],
          activeConnectionIds: ['db-c-parse-plan'],
        },
        {
          id: 'db-s2',
          title: '2. Choose indexed execution plan',
          description:
            'The query planner inspects table statistics and selects an index scan rather than scanning every table page.',
          activeComponentIds: ['db-parser', 'db-planner'],
          activeConnectionIds: ['db-c-parse-plan', 'db-c-plan-exec'],
        },
        {
          id: 'db-s3',
          title: '3. Probe index via buffer manager',
          description:
            'The execution engine requests matching record pointers from the index, pinning cached index pages in the buffer manager (reading from storage only on misses).',
          activeComponentIds: ['db-executor', 'db-indexes', 'db-buffer'],
          activeConnectionIds: ['db-c-exec-idx', 'db-c-idx-buf'],
        },
        {
          id: 'db-s4',
          title: '4. Fetch target data pages',
          description:
            'Using record pointers returned by the index, the executor fetches target pages through the buffer manager and storage engine from persistent storage if uncached.',
          activeComponentIds: ['db-executor', 'db-buffer', 'db-storage-engine', 'db-persistent'],
          activeConnectionIds: ['db-c-exec-buf', 'db-c-buf-storage', 'db-c-storage-disk'],
        },
        {
          id: 'db-s5',
          title: '5. Verify visibility and deliver rows',
          description:
            'Concurrency control and the transaction manager confirm which row versions are visible to the active snapshot/locks before streaming matching rows back to the caller.',
          activeComponentIds: ['db-executor', 'db-txn-mgr', 'db-concurrency'],
          activeConnectionIds: ['db-c-exec-txn', 'db-c-txn-conc'],
          detailNote: 'On read-only queries, the write-ahead log is typically untouched unless recovery or replication occurs.',
        },
      ],
    },
  ],
  sources: [
    {
      label: 'Architecture of a Database System',
      url: 'https://dsf.berkeley.edu/papers/fntdb07-architecture.pdf',
      publisher: 'Hellerstein, Stonebraker & Hamilton',
    },
    {
      label: 'PostgreSQL Current Documentation',
      url: 'https://www.postgresql.org/docs/current/',
      publisher: 'PostgreSQL Global Development Group',
    },
    {
      label: 'CMU 15-445 Database Systems',
      url: 'https://15445.courses.cs.cmu.edu/',
      publisher: 'Carnegie Mellon University',
    },
  ],
};
