import type { ArchitectureModel } from '../types';

export const CPU_ARCHITECTURE_MODEL: ArchitectureModel = {
  id: 'arch-cpu',
  parentAtlasNodeId: 'cpu',
  title: 'Central Processing Unit',
  subtitle: 'Representative superscalar processor organization',
  kind: 'hardware',
  summary:
    'Conceptual organization of a general-purpose processor separating its architectural contract (the instruction set) from microarchitectural execution, prediction, caching, and memory structures.',
  scope: {
    kind: 'representative',
    summary:
      'Models the core functional blocks shared by modern out-of-order, cache-coherent desktop and server processors without claiming to depict any single commercial die.',
    variesByImplementation: [
      'Pipeline stage count, decode width, and reorder-buffer depth differ across microarchitectures (e.g., x86-64 vs. ARM vs. RISC-V cores).',
      'Some designs include unified or victim L3 caches, split L1 instruction/data caches, or an optional L4/package cache.',
      'Integrated graphics, NPUs, memory controllers, and chiplet interconnects vary by product family.',
    ],
    disclaimer:
      'Representative hardware model for conceptual study; it does not represent exact transistor layout, clock timing, or a specific vendor silicon blueprint.',
  },
  layers: [
    {
      id: 'cpu-isa-layer',
      name: 'Architectural Contract',
      shortLabel: 'ISA',
      description: 'Software-visible instruction definitions, registers, and privilege rules — distinct from physical silicon.',
      order: 3,
      accentColor: '#6b9ac4',
      isBoundary: true,
    },
    {
      id: 'cpu-frontend',
      name: 'Front-End & Prediction',
      shortLabel: 'Front-End',
      description: 'Instruction fetch, branch prediction, and decoding into internal operations.',
      order: 2,
      accentColor: '#d99b38',
    },
    {
      id: 'cpu-execution',
      name: 'Execution Core & Registers',
      shortLabel: 'Execution',
      description: 'Arithmetic, logic, vector, and load/store units paired with fast register state.',
      order: 1,
      accentColor: '#56b6c2',
    },
    {
      id: 'cpu-memory-fabric',
      name: 'Cache & Memory Fabric',
      shortLabel: 'Memory Fabric',
      description: 'Multi-level SRAM caches, core interconnect, and external memory controller interface.',
      order: 0,
      accentColor: '#889cb8',
    },
  ],
  components: [
    {
      id: 'cpu-isa',
      name: 'Instruction Set Architecture',
      category: 'Architectural contract',
      layerId: 'cpu-isa-layer',
      purpose:
        'Defines the binary instructions, architectural registers, memory ordering model, and privilege modes visible to software and compilers.',
      inputs: ['Compiled machine code binaries', 'Software privilege/trap requests'],
      outputs: ['Defined opcode semantics', 'Architectural state contract'],
      responsibilities: [
        'Specify legal instructions, encodings, and exception behavior.',
        'Maintain binary compatibility independently of microarchitectural changes.',
        'Expose architectural registers and virtual addressing semantics.',
      ],
      constraints: [
        'An ISA is a specification contract, not a physical circuit block.',
        'Preserving legacy instruction compatibility constrains decoder and execution complexity.',
      ],
      implementationNotes:
        'Distinct CPUs with different microarchitectures (for example, performance and efficiency cores) can implement the exact same ISA.',
      relatedAtlasNodeIds: ['isa', 'machine-code', 'compiler'],
      sources: [
        {
          label: 'RISC-V Unprivileged Specification',
          url: 'https://riscv.org/specifications/',
          publisher: 'RISC-V International',
        },
        {
          label: 'Arm Architecture Reference Manual',
          url: 'https://developer.arm.com/documentation',
          publisher: 'Arm',
        },
      ],
      slot: { x: 0, z: 0, w: 7.4, h: 0.45, d: 3.4 },
    },
    {
      id: 'cpu-branch-pred',
      name: 'Branch Predictor',
      category: 'Speculative control',
      layerId: 'cpu-frontend',
      purpose:
        'Predicts branch outcomes and target addresses before conditional branches resolve so the front-end can keep fetching instructions without stalling.',
      inputs: ['Current program counter (PC)', 'Retired branch resolution outcomes'],
      outputs: ['Predicted next fetch address', 'Confidence hints for speculative fetch'],
      responsibilities: [
        'Track recent branch history patterns and indirect jump targets.',
        'Redirect speculative fetch immediately upon misprediction detection.',
      ],
      constraints: [
        'Mispredictions require flushing speculative work and restarting from the correct PC.',
        'Prediction tables compete for die area, power, and lookup latency.',
      ],
      relatedAtlasNodeIds: ['cpu', 'isa'],
      sources: [
        {
          label: 'Computer Architecture: A Quantitative Approach',
          url: 'https://www.elsevier.com/books/computer-architecture/hennessy/978-0-12-811905-1',
          publisher: 'Hennessy & Patterson',
        },
      ],
      slot: { x: -3.2, z: -0.4, w: 3.2, h: 0.9, d: 2.5 },
    },
    {
      id: 'cpu-fetch-decode',
      name: 'Instruction Fetch & Decode',
      category: 'Front-end pipeline',
      layerId: 'cpu-frontend',
      purpose:
        'Fetches raw instruction bytes from the L1 instruction cache and translates them into internal operations suitable for execution scheduling.',
      inputs: ['Predicted fetch address', 'Instruction bytes from L1 cache'],
      outputs: ['Decoded internal operations (micro-ops)', 'Operand register references'],
      responsibilities: [
        'Align and buffer fetched instruction streams.',
        'Decode architectural opcodes and immediate values into structured internal operations.',
        'Detect invalid encodings and raise architectural traps when required.',
      ],
      constraints: [
        'Variable-length ISAs require more complex length-decoding logic than fixed-width ISAs.',
        'Decode bandwidth limits peak instructions issued per clock cycle.',
      ],
      relatedAtlasNodeIds: ['isa', 'machine-code', 'logic-gate'],
      sources: [
        {
          label: 'Intel 64 and IA-32 Architectures Optimization Reference Manual',
          url: 'https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html',
          publisher: 'Intel',
        },
      ],
      slot: { x: 2.2, z: 0.2, w: 4.4, h: 0.95, d: 2.7 },
    },
    {
      id: 'cpu-exec-units',
      name: 'Execution Units',
      category: 'Compute core',
      layerId: 'cpu-execution',
      purpose:
        'Performs integer arithmetic, bitwise logic, floating-point math, vector SIMD operations, and address calculations.',
      inputs: ['Scheduled operations', 'Source operand values from registers'],
      outputs: ['Computed results', 'Condition flags and branch resolutions', 'Effective memory addresses'],
      responsibilities: [
        'Execute ALU, floating-point, SIMD, and load/store address operations in parallel.',
        'Forward results quickly to dependent operations awaiting operands.',
        'Signal actual branch direction back to the branch predictor and retirement logic.',
      ],
      constraints: [
        'Thermal design power and area constrain the number and width of parallel execution ports.',
        'Multi-cycle operations (division, wide vector ops) have higher latency than simple integer adds.',
      ],
      relatedAtlasNodeIds: ['logic-gate', 'transistor', 'parallel-computing'],
      sources: [
        {
          label: 'Computer Architecture: A Quantitative Approach',
          url: 'https://www.elsevier.com/books/computer-architecture/hennessy/978-0-12-811905-1',
          publisher: 'Hennessy & Patterson',
        },
      ],
      slot: { x: -2.1, z: 0, w: 4.6, h: 1.05, d: 2.8 },
    },
    {
      id: 'cpu-registers',
      name: 'Register File',
      category: 'Fast core state',
      layerId: 'cpu-execution',
      purpose:
        'Holds the small, ultra-low-latency storage slots holding active operands, pointers, and processor flags directly accessible to execution units.',
      inputs: ['Write-back results from execution units', 'Loaded values from L1 cache'],
      outputs: ['Operand reads to execution units', 'Data values for store operations'],
      responsibilities: [
        'Supply multiple concurrent operand reads per cycle.',
        'Maintain mapping between architectural registers and implementation physical registers where renaming is used.',
      ],
      constraints: [
        'Very small capacity compared with caches because multi-ported register arrays scale poorly in area and energy.',
      ],
      implementationNotes:
        'Out-of-order CPUs typically maintain a larger physical register file than the software-visible architectural register set to eliminate false dependencies.',
      relatedAtlasNodeIds: ['isa', 'memory-hierarchy'],
      sources: [
        {
          label: 'Arm Architecture Reference Manual',
          url: 'https://developer.arm.com/documentation',
          publisher: 'Arm',
        },
      ],
      slot: { x: 3.1, z: 0, w: 3.2, h: 1.0, d: 2.6 },
    },
    {
      id: 'cpu-cache-hierarchy',
      name: 'Cache Hierarchy',
      category: 'On-die SRAM subsystem',
      layerId: 'cpu-memory-fabric',
      purpose:
        'Bridges the latency gap between fast execution cores and slower main memory through progressively larger SRAM levels.',
      inputs: ['Core instruction fetch requests', 'Load/store memory addresses'],
      outputs: ['Cached instructions and data lines', 'Cache-miss requests to interconnect'],
      responsibilities: [
        'Exploit temporal and spatial locality to satisfy most memory accesses on die.',
        'Coordinate coherence states across cores sharing memory.',
      ],
      constraints: [
        'Capacity and lookup latency trade off directly: faster caches must stay smaller.',
      ],
      implementationNotes:
        'Open this component to inspect L1, L2, and L3 caches individually.',
      relatedAtlasNodeIds: ['memory-hierarchy', 'hardware-bus'],
      sources: [
        {
          label: 'What Every Programmer Should Know About Memory',
          url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
          publisher: 'Ulrich Drepper / Red Hat',
        },
      ],
      slot: { x: -2.4, z: 0.4, w: 5.0, h: 0.9, d: 3.2 },
    },
    {
      id: 'cpu-l1-cache',
      name: 'L1 Cache',
      category: 'Cache level',
      layerId: 'cpu-memory-fabric',
      parentId: 'cpu-cache-hierarchy',
      purpose:
        'Provides the smallest and lowest-latency on-die cache directly adjacent to each core, commonly split into instruction (L1I) and data (L1D) arrays.',
      inputs: ['Instruction fetch addresses', 'Load/store virtual/physical addresses'],
      outputs: ['Fastest cached lines to front-end and execution units', 'Miss requests to L2'],
      responsibilities: [
        'Serve routine core reads and instruction fetches within a few clock cycles.',
        'Often indexed in parallel with address translation (TLB lookup).',
      ],
      constraints: [
        'Strict area and cycle-time budget keeps L1 capacity modest (typically tens of kilobytes per core).',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy'],
      sources: [
        {
          label: 'What Every Programmer Should Know About Memory',
          url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
          publisher: 'Ulrich Drepper / Red Hat',
        },
      ],
      slot: { x: -3.2, z: 0, w: 2.3, h: 0.72, d: 2.2 },
    },
    {
      id: 'cpu-l2-cache',
      name: 'L2 Cache',
      category: 'Cache level',
      layerId: 'cpu-memory-fabric',
      parentId: 'cpu-cache-hierarchy',
      purpose:
        'Acts as a unified mid-level buffer (usually private per core or shared by a small core cluster) absorbing misses from L1.',
      inputs: ['L1 instruction and data misses', 'Dirty evictions from L1'],
      outputs: ['Filled cache lines to L1', 'Uncached misses to L3'],
      responsibilities: [
        'Hold both instructions and data with higher capacity than L1.',
        'Often host hardware prefetch logic to anticipate sequential or strided access.',
      ],
      constraints: [
        'Higher latency than L1; exact associativity and inclusion policy vary by microarchitecture.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy'],
      sources: [
        {
          label: 'What Every Programmer Should Know About Memory',
          url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
          publisher: 'Ulrich Drepper / Red Hat',
        },
      ],
      slot: { x: 0, z: 0, w: 2.5, h: 0.78, d: 2.4 },
    },
    {
      id: 'cpu-l3-cache',
      name: 'L3 Cache',
      category: 'Cache level',
      layerId: 'cpu-memory-fabric',
      parentId: 'cpu-cache-hierarchy',
      purpose:
        'Serves as a large last-level cache commonly shared across multiple cores to reduce costly trips to off-chip main memory.',
      inputs: ['L2 misses from participating cores', 'Coherence snoop requests'],
      outputs: ['Shared cache lines to L2', 'External DRAM requests on miss'],
      responsibilities: [
        'Amortize shared data traffic among concurrent threads.',
        'Support directory or snoop coherence filtering across the interconnect.',
      ],
      constraints: [
        'Slower than L1/L2 due to larger SRAM slices and interconnect traversal.',
      ],
      implementationNotes:
        'Some low-power embedded processors omit L3 entirely; server parts may partition L3 into slices across a mesh.',
      relatedAtlasNodeIds: ['memory-hierarchy'],
      sources: [
        {
          label: 'What Every Programmer Should Know About Memory',
          url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
          publisher: 'Ulrich Drepper / Red Hat',
        },
      ],
      slot: { x: 3.3, z: 0, w: 2.7, h: 0.85, d: 2.6 },
    },
    {
      id: 'cpu-interconnect',
      name: 'On-Die Interconnect',
      category: 'Fabric & coherence',
      layerId: 'cpu-memory-fabric',
      purpose:
        'Routes cache lines, coherence messages, interrupts, and I/O transactions between cores, shared caches, and memory controllers.',
      inputs: ['Cache miss/snoop packets', 'Memory and I/O transactions'],
      outputs: ['Routed cache fills', 'Coherence invalidations and acknowledgements'],
      responsibilities: [
        'Preserve cache coherence protocol ordering across agents.',
        'Provide scalable bandwidth as core counts grow (ring, crossbar, or mesh).',
      ],
      constraints: [
        'Topology latency and bisection bandwidth strongly influence multi-core scaling.',
      ],
      relatedAtlasNodeIds: ['hardware-bus', 'cpu'],
      sources: [
        {
          label: 'Intel 64 and IA-32 Architectures Software Developer Manuals',
          url: 'https://www.intel.com/content/www/us/en/developer/articles/technical/intel-sdm.html',
          publisher: 'Intel',
        },
      ],
      slot: { x: 1.8, z: -1.1, w: 2.8, h: 0.65, d: 1.8 },
    },
    {
      id: 'cpu-memory-if',
      name: 'Memory Interface',
      category: 'External bus interface',
      layerId: 'cpu-memory-fabric',
      purpose:
        'Translates on-die cache-line reads and writes into electrical protocol commands for external system memory (DRAM).',
      inputs: ['Last-level cache miss addresses', 'Write-back dirty lines'],
      outputs: ['Scheduled DRAM row/column commands', 'Returned memory cache lines'],
      responsibilities: [
        'Manage DRAM timing rules, refresh cycles, and channel interleaving.',
        'Buffer and reorder requests to maximize memory bus utilization.',
      ],
      constraints: [
        'External memory latency is orders of magnitude higher than L1 cache hits.',
        'Physical pin count and signaling integrity cap channel bandwidth.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy', 'hardware-bus'],
      sources: [
        {
          label: 'What Every Programmer Should Know About Memory',
          url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
          publisher: 'Ulrich Drepper / Red Hat',
        },
      ],
      slot: { x: 4.1, z: 0.9, w: 2.9, h: 0.8, d: 2.1 },
    },
  ],
  connections: [
    {
      id: 'cpu-c-isa-decode',
      from: 'cpu-isa',
      to: 'cpu-fetch-decode',
      kind: 'dependency',
      label: 'Defines encoding',
      description: 'Fetch and decode hardware interprets binary bytes strictly according to the ISA contract.',
    },
    {
      id: 'cpu-c-bp-fetch',
      from: 'cpu-branch-pred',
      to: 'cpu-fetch-decode',
      kind: 'control_flow',
      label: 'Predicted PC',
      description: 'Supplies the next speculative fetch address so instructions continue entering the pipeline.',
    },
    {
      id: 'cpu-c-decode-exec',
      from: 'cpu-fetch-decode',
      to: 'cpu-exec-units',
      kind: 'data_flow',
      label: 'Decoded ops',
      description: 'Issues decoded internal operations for arithmetic, vector, branch, or address execution.',
    },
    {
      id: 'cpu-c-reg-exec',
      from: 'cpu-registers',
      to: 'cpu-exec-units',
      kind: 'data_flow',
      label: 'Operands / results',
      description: 'Provides fast source operands and receives write-back outputs from execution units.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-exec-bp',
      from: 'cpu-exec-units',
      to: 'cpu-branch-pred',
      kind: 'control_flow',
      label: 'Branch resolution',
      description: 'Confirms actual branch outcomes so mispredictions redirect fetch and update predictor state.',
    },
    {
      id: 'cpu-c-cache-fetch',
      from: 'cpu-cache-hierarchy',
      to: 'cpu-fetch-decode',
      kind: 'data_flow',
      label: 'Instruction stream',
      description: 'Delivers cached instruction bytes to the front-end fetch stage.',
    },
    {
      id: 'cpu-c-exec-cache',
      from: 'cpu-exec-units',
      to: 'cpu-cache-hierarchy',
      kind: 'data_flow',
      label: 'Load / store',
      description: 'Sends memory read and write requests through the cache hierarchy.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-l1-l2',
      from: 'cpu-l1-cache',
      to: 'cpu-l2-cache',
      kind: 'communication',
      label: 'L1 miss / fill',
      description: 'Requests missing lines from L2 and returns filled cache blocks back to L1.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-l2-l3',
      from: 'cpu-l2-cache',
      to: 'cpu-l3-cache',
      kind: 'communication',
      label: 'L2 miss / fill',
      description: 'Escalates unresolved lines to shared L3 and propagates coherent updates downward.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-cache-ic',
      from: 'cpu-cache-hierarchy',
      to: 'cpu-interconnect',
      kind: 'communication',
      label: 'Coherence traffic',
      description: 'Exchanges cache-line fills and coherence probes across the on-die fabric.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-ic-mem',
      from: 'cpu-interconnect',
      to: 'cpu-memory-if',
      kind: 'data_flow',
      label: 'DRAM requests',
      description: 'Forwards misses unresolved in on-die caches to the external memory controller interface.',
      bidirectional: true,
    },
    {
      id: 'cpu-c-contain-l1',
      from: 'cpu-cache-hierarchy',
      to: 'cpu-l1-cache',
      kind: 'containment',
      label: 'Contains L1',
      description: 'L1 instruction and data caches sit at the top of the on-die cache hierarchy.',
    },
    {
      id: 'cpu-c-contain-l2',
      from: 'cpu-cache-hierarchy',
      to: 'cpu-l2-cache',
      kind: 'containment',
      label: 'Contains L2',
      description: 'L2 forms the intermediate SRAM tier inside the cache hierarchy.',
    },
    {
      id: 'cpu-c-contain-l3',
      from: 'cpu-cache-hierarchy',
      to: 'cpu-l3-cache',
      kind: 'containment',
      label: 'Contains L3',
      description: 'L3 acts as the last-level on-die cache tier before external memory.',
    },
  ],
  walkthroughs: [
    {
      id: 'cpu-wt-instruction',
      title: 'Instruction execution',
      summary:
        'Follows a representative instruction through fetch, decode, execution, memory access, and retirement.',
      caveat:
        'Conceptual walkthrough — actual superscalar processors pipeline, speculate, overlap, and reorder many instructions concurrently before retiring them in architectural order.',
      steps: [
        {
          id: 'cpu-s1',
          title: '1. Predict next address',
          description:
            'The branch predictor estimates the next program counter (PC) so instruction fetch does not pause waiting for prior branches.',
          activeComponentIds: ['cpu-branch-pred', 'cpu-fetch-decode'],
          activeConnectionIds: ['cpu-c-bp-fetch'],
          detailNote: 'On a later misprediction, speculative work after the branch is flushed.',
        },
        {
          id: 'cpu-s2',
          title: '2. Fetch instruction bytes',
          description:
            'The front-end reads raw instruction bytes from the L1 instruction cache inside the cache hierarchy.',
          activeComponentIds: ['cpu-cache-hierarchy', 'cpu-l1-cache', 'cpu-fetch-decode'],
          activeConnectionIds: ['cpu-c-cache-fetch'],
          detailNote: 'If the line misses in L1, it is fetched from L2, L3, or main memory via the interconnect.',
        },
        {
          id: 'cpu-s3',
          title: '3. Decode per ISA contract',
          description:
            'The decoder interprets opcodes and register specifiers as defined by the ISA, translating them into internal operations.',
          activeComponentIds: ['cpu-isa', 'cpu-fetch-decode'],
          activeConnectionIds: ['cpu-c-isa-decode'],
        },
        {
          id: 'cpu-s4',
          title: '4. Read operands and execute',
          description:
            'Source operands are read from the register file and dispatched to an appropriate execution unit for arithmetic, vector, or address computation.',
          activeComponentIds: ['cpu-fetch-decode', 'cpu-registers', 'cpu-exec-units'],
          activeConnectionIds: ['cpu-c-decode-exec', 'cpu-c-reg-exec'],
        },
        {
          id: 'cpu-s5',
          title: '5. Resolve memory or branch',
          description:
            'Load/store instructions exchange data with the cache hierarchy (escalating through L1/L2/L3 to the memory interface on misses), while branches verify predictions.',
          activeComponentIds: [
            'cpu-exec-units',
            'cpu-branch-pred',
            'cpu-cache-hierarchy',
            'cpu-interconnect',
            'cpu-memory-if',
          ],
          activeConnectionIds: ['cpu-c-exec-bp', 'cpu-c-exec-cache', 'cpu-c-cache-ic', 'cpu-c-ic-mem'],
        },
        {
          id: 'cpu-s6',
          title: '6. Write back and retire',
          description:
            'Computed results commit back into the register file in architectural program order so software observes precise execution state.',
          activeComponentIds: ['cpu-exec-units', 'cpu-registers', 'cpu-isa'],
          activeConnectionIds: ['cpu-c-reg-exec'],
          detailNote: 'Modern out-of-order cores execute operations opportunistically but retire them sequentially.',
        },
      ],
    },
  ],
  sources: [
    {
      label: 'Computer Architecture: A Quantitative Approach',
      url: 'https://www.elsevier.com/books/computer-architecture/hennessy/978-0-12-811905-1',
      publisher: 'Hennessy & Patterson',
    },
    {
      label: 'RISC-V Unprivileged Specification',
      url: 'https://riscv.org/specifications/',
      publisher: 'RISC-V International',
    },
    {
      label: 'What Every Programmer Should Know About Memory',
      url: 'https://people.freebsd.org/~lstewart/articles/cpumemory.pdf',
      publisher: 'Ulrich Drepper / Red Hat',
    },
  ],
};
