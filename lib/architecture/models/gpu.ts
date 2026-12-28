import type { ArchitectureModel } from '../types';

export const GPU_ARCHITECTURE_MODEL: ArchitectureModel = {
  id: 'arch-gpu',
  parentAtlasNodeId: 'gpu',
  title: 'Graphics Processing Unit',
  subtitle: 'Representative throughput-oriented parallel processor',
  kind: 'hardware',
  summary:
    'Conceptual architecture of a modern programmable GPU organized around wide parallel compute clusters, massive register files, explicitly managed shared memory, and high-bandwidth device memory.',
  scope: {
    kind: 'representative',
    summary:
      'Captures the general compute organization common across discrete and integrated GPUs using vendor-neutral terminology.',
    variesByImplementation: [
      'Vendors name compute clusters differently: Streaming Multiprocessors (NVIDIA), Compute Units (AMD), or Xe-cores (Intel).',
      'SIMD lockstep groups are called warps (32 lanes), wavefronts (32 or 64 lanes), or subgroups depending on vendor.',
      'Unified memory SoCs share physical DRAM with the CPU instead of attaching dedicated discrete GDDR/HBM memory.',
    ],
    disclaimer:
      'Representative parallel processor model for conceptual understanding; terminology is intentionally vendor-neutral and does not benchmark any specific GPU.',
  },
  layers: [
    {
      id: 'gpu-host-cmd',
      name: 'Host Interface & Scheduling',
      shortLabel: 'Host / Cmd',
      description: 'Command ingestion from the CPU driver and hardware work distribution across clusters.',
      order: 2,
      accentColor: '#6b9ac4',
    },
    {
      id: 'gpu-compute',
      name: 'Compute Array',
      shortLabel: 'Compute',
      description: 'Parallel compute clusters containing execution lanes, register files, and shared memory.',
      order: 1,
      accentColor: '#9b87d6',
    },
    {
      id: 'gpu-memory',
      name: 'Memory Subsystem',
      shortLabel: 'Memory',
      description: 'Coherent L2 cache, wide memory controllers, and high-bandwidth device memory.',
      order: 0,
      accentColor: '#56b6c2',
    },
  ],
  components: [
    {
      id: 'gpu-host-if',
      name: 'Host Interface',
      category: 'Interconnect interface',
      layerId: 'gpu-host-cmd',
      purpose:
        'Connects the GPU to the host CPU and system memory over an external bus (commonly PCIe or an integrated coherent link).',
      inputs: ['Driver command buffers', 'DMA host-to-device data copies'],
      outputs: ['Completion interrupts / fences', 'Device-to-host data transfers'],
      responsibilities: [
        'Transfer kernel launch descriptors and buffers between host and device.',
        'Coordinate asynchronous DMA copy engines alongside compute execution.',
      ],
      constraints: [
        'Host-device link bandwidth is typically much lower than internal GPU device memory bandwidth.',
      ],
      relatedAtlasNodeIds: ['hardware-bus', 'cpu', 'device-driver'],
      sources: [
        {
          label: 'PCI Express Base Specification Overview',
          url: 'https://pcisig.com/specifications',
          publisher: 'PCI-SIG',
        },
      ],
      slot: { x: -2.8, z: 0, w: 3.6, h: 0.8, d: 2.5 },
    },
    {
      id: 'gpu-cmd-proc',
      name: 'Command Processor',
      category: 'Global scheduler',
      layerId: 'gpu-host-cmd',
      purpose:
        'Reads command queues submitted by the driver and dispatches graphics draw calls or compute workgroups across available compute clusters.',
      inputs: ['Queued command buffers from host interface', 'Cluster availability signals'],
      outputs: ['Workgroup/thread-block dispatches', 'Synchronization barriers'],
      responsibilities: [
        'Schedule parallel workgroups onto idle compute clusters.',
        'Manage command streams, queues, and cross-queue synchronization fences.',
      ],
      constraints: [
        'Tiny kernels with insufficient parallelism can leave clusters underutilized.',
      ],
      relatedAtlasNodeIds: ['cuda-kernel', 'parallel-computing'],
      sources: [
        {
          label: 'Vulkan Specification — Command Buffers & Queues',
          url: 'https://registry.khronos.org/vulkan/',
          publisher: 'Khronos Group',
        },
      ],
      slot: { x: 2.2, z: 0, w: 4.0, h: 0.9, d: 2.6 },
    },
    {
      id: 'gpu-clusters',
      name: 'Compute Clusters',
      category: 'Parallel core array',
      layerId: 'gpu-compute',
      purpose:
        'Houses the independent parallel processing engines (vendor-neutrally called compute clusters) that execute thousands of concurrent lightweight threads.',
      inputs: ['Assigned workgroups from command processor', 'Global memory cache fills'],
      outputs: ['Memory read/write transactions', 'Workgroup completion signals'],
      responsibilities: [
        'Run many thread groups concurrently to hide memory latency through fast hardware context switching.',
        'Coordinate local execution lanes, register files, and on-chip shared memory.',
      ],
      constraints: [
        'Occupancy per cluster is bounded by register file usage, shared memory allocation, and lane count.',
      ],
      implementationNotes:
        'Open this component to inspect execution lanes, register files, and shared memory inside a representative compute cluster.',
      relatedAtlasNodeIds: ['parallel-computing', 'cuda-kernel'],
      sources: [
        {
          label: 'CUDA C++ Programming Guide — Hardware Implementation',
          url: 'https://docs.nvidia.com/cuda/cuda-c-programming-guide/',
          publisher: 'NVIDIA',
        },
      ],
      slot: { x: -1.8, z: 0, w: 5.2, h: 1.05, d: 3.1 },
    },
    {
      id: 'gpu-exec-lanes',
      name: 'Execution Lanes',
      category: 'SIMD arithmetic units',
      layerId: 'gpu-compute',
      parentId: 'gpu-clusters',
      purpose:
        'Groups of arithmetic/logic, floating-point, and specialized matrix lanes executing the same instruction in lockstep across multiple data items.',
      inputs: ['Issued warp/subgroup instruction', 'Per-lane register operands'],
      outputs: ['Vectorized results', 'Memory address vectors'],
      responsibilities: [
        'Execute high-throughput FP32, integer, and specialized matrix operations across threads.',
        'Handle branch divergence through predication or masking when threads follow different paths.',
      ],
      constraints: [
        'Divergent control flow within the same lockstep group reduces effective lane utilization.',
      ],
      relatedAtlasNodeIds: ['parallel-computing', 'logic-gate'],
      sources: [
        {
          label: 'AMDGPU Architecture Guides (Wavefronts & CUs)',
          url: 'https://gpuopen.com/learn/amd-lab-notes/',
          publisher: 'AMD GPUOpen',
        },
      ],
      slot: { x: -3.2, z: 0, w: 2.5, h: 0.85, d: 2.4 },
    },
    {
      id: 'gpu-reg-files',
      name: 'Register Files',
      category: 'On-cluster state',
      layerId: 'gpu-compute',
      parentId: 'gpu-clusters',
      purpose:
        'Provides a very large partitioned register bank so hundreds or thousands of active threads can remain resident without spilling to slow memory.',
      inputs: ['Execution lane write-backs', 'Loaded data from cache/shared memory'],
      outputs: ['Operand streams to execution lanes'],
      responsibilities: [
        'Keep per-thread context immediately resident for zero-overhead switching between ready thread groups.',
      ],
      constraints: [
        'Excessive registers per thread limits the number of concurrent resident thread groups.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy'],
      sources: [
        {
          label: 'CUDA C++ Programming Guide — Memory Hierarchy',
          url: 'https://docs.nvidia.com/cuda/cuda-c-programming-guide/',
          publisher: 'NVIDIA',
        },
      ],
      slot: { x: 0, z: 0, w: 2.4, h: 0.9, d: 2.4 },
    },
    {
      id: 'gpu-shared-mem',
      name: 'Shared Memory',
      category: 'Software-managed SRAM',
      layerId: 'gpu-compute',
      parentId: 'gpu-clusters',
      purpose:
        'Fast on-cluster scratchpad memory explicitly managed by parallel kernels to exchange intermediate data among threads in the same workgroup.',
      inputs: ['Workgroup thread stores', 'Tiled loads from cache/device memory'],
      outputs: ['Fast cooperative reads to execution lanes'],
      responsibilities: [
        'Reduce redundant off-chip memory reads through explicit tiling and reuse.',
        'Support local synchronization barriers inside a single workgroup.',
      ],
      constraints: [
        'Scoped only to one workgroup on a single compute cluster; bank conflicts can serialize simultaneous accesses.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy', 'cuda-kernel'],
      sources: [
        {
          label: 'CUDA C++ Programming Guide — Shared Memory',
          url: 'https://docs.nvidia.com/cuda/cuda-c-programming-guide/',
          publisher: 'NVIDIA',
        },
      ],
      slot: { x: 3.2, z: 0, w: 2.5, h: 0.8, d: 2.4 },
    },
    {
      id: 'gpu-cache',
      name: 'Cache Hierarchy',
      category: 'L1 & L2 SRAM caches',
      layerId: 'gpu-compute',
      purpose:
        'Combines per-cluster L1/texture caches with a chip-wide L2 cache to coalesce memory transactions and reuse read-only or shared data.',
      inputs: ['Coalesced lane load/store requests', 'Texture sampling coordinates'],
      outputs: ['Cached blocks to compute clusters', 'Device memory miss requests'],
      responsibilities: [
        'Merge adjacent thread requests into wider memory transactions.',
        'Provide a shared synchronization/visibility point across all compute clusters at L2.',
      ],
      constraints: [
        'Much smaller per thread than CPU caches; GPUs rely primarily on massive parallelism rather than giant per-thread caches to hide latency.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy'],
      sources: [
        {
          label: 'Vulkan Specification — Memory Model',
          url: 'https://registry.khronos.org/vulkan/',
          publisher: 'Khronos Group',
        },
      ],
      slot: { x: 3.4, z: 0, w: 2.9, h: 0.85, d: 2.7 },
    },
    {
      id: 'gpu-mem-ctrl',
      name: 'Memory Controllers',
      category: 'Memory scheduling',
      layerId: 'gpu-memory',
      purpose:
        'Distributes wide parallel read/write channels between the L2 cache slices and high-bandwidth device memory stacks.',
      inputs: ['L2 cache misses and evictions'],
      outputs: ['Wide DRAM/HBM burst commands', 'Returned data lines to L2'],
      responsibilities: [
        'Sustain high aggregate bandwidth across many independent memory channels.',
        'Coordinate atomic operations and DRAM scheduling.',
      ],
      constraints: [
        'Uncoalesced scatter/gather patterns waste memory burst width.',
      ],
      relatedAtlasNodeIds: ['memory-hierarchy', 'hardware-bus'],
      sources: [
        {
          label: 'AMDGPU Architecture Guides',
          url: 'https://gpuopen.com/learn/amd-lab-notes/',
          publisher: 'AMD GPUOpen',
        },
      ],
      slot: { x: -2.4, z: 0, w: 3.8, h: 0.8, d: 2.4 },
    },
    {
      id: 'gpu-device-mem',
      name: 'Device Memory',
      category: 'Bulk off-die memory',
      layerId: 'gpu-memory',
      purpose:
        'High-bandwidth memory pool (discrete GDDR/HBM or carved unified RAM) holding textures, model weights, buffers, and output surfaces.',
      inputs: ['Read/write bursts from memory controllers'],
      outputs: ['Bulk data transfers back through memory controllers'],
      responsibilities: [
        'Store large datasets exceeding on-chip cache and shared memory capacities.',
        'Deliver high peak throughput to feed parallel compute clusters.',
      ],
      constraints: [
        'Higher latency than shared memory or L2; capacity bounds maximum resident working set.',
      ],
      implementationNotes:
        'Discrete GPUs use dedicated GDDR or stacked HBM; integrated GPUs share physical LPDDR/DDR memory with the CPU.',
      relatedAtlasNodeIds: ['memory-hierarchy', 'gpu'],
      sources: [
        {
          label: 'CUDA C++ Programming Guide — Global Memory',
          url: 'https://docs.nvidia.com/cuda/cuda-c-programming-guide/',
          publisher: 'NVIDIA',
        },
      ],
      slot: { x: 2.6, z: 0, w: 4.2, h: 0.9, d: 2.8 },
    },
  ],
  connections: [
    {
      id: 'gpu-c-host-cmd',
      from: 'gpu-host-if',
      to: 'gpu-cmd-proc',
      kind: 'control_flow',
      label: 'Dispatch commands',
      description: 'Delivers kernel launch queues and synchronization descriptors from the host CPU driver.',
    },
    {
      id: 'gpu-c-cmd-clusters',
      from: 'gpu-cmd-proc',
      to: 'gpu-clusters',
      kind: 'control_flow',
      label: 'Workgroup dispatch',
      description: 'Assigns parallel workgroups to available compute clusters across the array.',
    },
    {
      id: 'gpu-c-clusters-cache',
      from: 'gpu-clusters',
      to: 'gpu-cache',
      kind: 'data_flow',
      label: 'Memory transactions',
      description: 'Coalesced global reads and writes pass through the L1/L2 cache hierarchy.',
      bidirectional: true,
    },
    {
      id: 'gpu-c-cache-ctrl',
      from: 'gpu-cache',
      to: 'gpu-mem-ctrl',
      kind: 'data_flow',
      label: 'L2 miss / fill',
      description: 'Unresolved cache lines are serviced across parallel memory controller channels.',
      bidirectional: true,
    },
    {
      id: 'gpu-c-ctrl-vram',
      from: 'gpu-mem-ctrl',
      to: 'gpu-device-mem',
      kind: 'data_flow',
      label: 'Wide memory bursts',
      description: 'Streams bulk data to and from GDDR/HBM or unified system memory.',
      bidirectional: true,
    },
    {
      id: 'gpu-c-contain-lanes',
      from: 'gpu-clusters',
      to: 'gpu-exec-lanes',
      kind: 'containment',
      label: 'Contains lanes',
      description: 'Each compute cluster contains SIMD execution lanes.',
    },
    {
      id: 'gpu-c-contain-regs',
      from: 'gpu-clusters',
      to: 'gpu-reg-files',
      kind: 'containment',
      label: 'Contains registers',
      description: 'Large partitioned register files live inside each cluster.',
    },
    {
      id: 'gpu-c-contain-smem',
      from: 'gpu-clusters',
      to: 'gpu-shared-mem',
      kind: 'containment',
      label: 'Contains shared mem',
      description: 'Fast workgroup-scoped scratchpad memory resides inside each cluster.',
    },
    {
      id: 'gpu-c-reg-lanes',
      from: 'gpu-reg-files',
      to: 'gpu-exec-lanes',
      kind: 'data_flow',
      label: 'Per-lane operands',
      description: 'Feeds registers directly into lockstep execution lanes.',
      bidirectional: true,
    },
    {
      id: 'gpu-c-smem-lanes',
      from: 'gpu-shared-mem',
      to: 'gpu-exec-lanes',
      kind: 'data_flow',
      label: 'Cooperative tile data',
      description: 'Allows threads in a workgroup to exchange intermediate values without hitting off-chip memory.',
      bidirectional: true,
    },
  ],
  walkthroughs: [
    {
      id: 'gpu-wt-compute',
      title: 'Parallel computation',
      summary:
        'Follows a representative compute dispatch from host queue submission to parallel lane execution and memory write-back.',
      caveat:
        'Conceptual walkthrough — actual GPUs overlap DMA transfers, scheduling, and thousands of resident thread groups simultaneously across clusters.',
      steps: [
        {
          id: 'gpu-s1',
          title: '1. Host submits compute dispatch',
          description:
            'The CPU driver writes a kernel launch descriptor and input buffer pointers over the host interface.',
          activeComponentIds: ['gpu-host-if', 'gpu-cmd-proc'],
          activeConnectionIds: ['gpu-c-host-cmd'],
        },
        {
          id: 'gpu-s2',
          title: '2. Command processor schedules workgroups',
          description:
            'The command processor breaks the launch grid into workgroups and dispatches them to available compute clusters.',
          activeComponentIds: ['gpu-cmd-proc', 'gpu-clusters'],
          activeConnectionIds: ['gpu-c-cmd-clusters'],
        },
        {
          id: 'gpu-s3',
          title: '3. Load inputs through cache and memory',
          description:
            'Clusters request global input tiles through the L1/L2 cache hierarchy, which fetches missing blocks via memory controllers from device memory.',
          activeComponentIds: ['gpu-clusters', 'gpu-cache', 'gpu-mem-ctrl', 'gpu-device-mem'],
          activeConnectionIds: ['gpu-c-clusters-cache', 'gpu-c-cache-ctrl', 'gpu-c-ctrl-vram'],
        },
        {
          id: 'gpu-s4',
          title: '4. Execute across SIMD lanes',
          description:
            'Execution lanes process lockstep groups of threads using operands held in the large per-cluster register file and cooperatively staged in shared memory.',
          activeComponentIds: ['gpu-exec-lanes', 'gpu-reg-files', 'gpu-shared-mem'],
          activeConnectionIds: ['gpu-c-reg-lanes', 'gpu-c-smem-lanes'],
          detailNote: 'When threads hit a stall waiting on memory, the cluster switches immediately to another ready group.',
        },
        {
          id: 'gpu-s5',
          title: '5. Commit results to device memory',
          description:
            'Output values are written back through the cache hierarchy and memory controllers into device memory buffers, then signaled complete.',
          activeComponentIds: ['gpu-clusters', 'gpu-cache', 'gpu-mem-ctrl', 'gpu-device-mem', 'gpu-host-if'],
          activeConnectionIds: ['gpu-c-clusters-cache', 'gpu-c-cache-ctrl', 'gpu-c-ctrl-vram'],
        },
      ],
    },
  ],
  sources: [
    {
      label: 'Vulkan Specification',
      url: 'https://registry.khronos.org/vulkan/',
      publisher: 'Khronos Group',
    },
    {
      label: 'CUDA C++ Programming Guide',
      url: 'https://docs.nvidia.com/cuda/cuda-c-programming-guide/',
      publisher: 'NVIDIA',
    },
    {
      label: 'AMDGPU Architecture Notes',
      url: 'https://gpuopen.com/learn/amd-lab-notes/',
      publisher: 'AMD GPUOpen',
    },
  ],
};
