import type { ArchitectureModel } from '../types';

export const OS_ARCHITECTURE_MODEL: ArchitectureModel = {
  id: 'arch-os',
  parentAtlasNodeId: 'os-kernel',
  title: 'Operating System',
  subtitle: 'Representative general-purpose kernel & privilege model',
  kind: 'software',
  summary:
    'Logical software architecture illustrating privilege separation between user space and kernel space, controlled system-call transitions, core resource subsystems, and hardware abstraction boundaries.',
  scope: {
    kind: 'representative',
    summary:
      'Models the core software responsibilities found in general-purpose monolithic/hybrid operating systems (such as Linux, BSD, Windows, and macOS).',
    variesByImplementation: [
      'Monolithic kernels run file systems, drivers, and networking in kernel space; microkernels move many services into isolated user-space processes.',
      'Exact syscall ABIs, scheduling policies (CFS/EEVDF, multilevel feedback queues), and virtual memory layouts differ across OS families.',
      'Embedded RTOS designs often omit full virtual memory isolation or complex file systems in favor of deterministic latency.',
    ],
    disclaimer:
      'Logical software boundary diagram — represents execution privileges and control flow, not physical chip geometry.',
  },
  layers: [
    {
      id: 'os-user',
      name: 'User Space',
      shortLabel: 'User Space',
      description: 'Unprivileged application processes and standard libraries isolated from direct hardware access.',
      order: 3,
      accentColor: '#6b9ac4',
      isBoundary: true,
    },
    {
      id: 'os-boundary',
      name: 'Privilege Boundary',
      shortLabel: 'Syscall Boundary',
      description: 'Controlled entry/exit gate validating requests before transitioning into privileged kernel mode.',
      order: 2,
      accentColor: '#d99b38',
      isBoundary: true,
    },
    {
      id: 'os-kernel-core',
      name: 'Kernel Space',
      shortLabel: 'Kernel Space',
      description: 'Privileged subsystems managing CPU time, virtual memory, files, and network protocols.',
      order: 1,
      accentColor: '#4fa8b8',
      isBoundary: true,
    },
    {
      id: 'os-hw-if',
      name: 'Hardware Integration',
      shortLabel: 'Drivers & HAL',
      description: 'Device-specific drivers and low-level hardware abstraction interfaces communicating with platform devices.',
      order: 0,
      accentColor: '#889cb8',
      isBoundary: true,
    },
  ],
  components: [
    {
      id: 'os-user-space',
      name: 'User Space',
      category: 'Privilege domain',
      layerId: 'os-user',
      purpose:
        'Hosts application processes, language runtimes, and user libraries operating with restricted privileges and isolated virtual address spaces.',
      inputs: ['User events', 'System-call return values and data buffers'],
      outputs: ['Application system-call requests'],
      responsibilities: [
        'Execute application logic without directly touching hardware registers or other processes’ memory.',
        'Invoke kernel services through standard library wrappers (libc, runtime bindings).',
      ],
      constraints: [
        'Faults or crashes inside one process are normally isolated from crashing the entire system.',
      ],
      relatedAtlasNodeIds: ['web-browser', 'bytecode-vm', 'linux-container'],
      sources: [
        {
          label: 'Operating Systems: Three Easy Pieces (OSTEP)',
          url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
          publisher: 'Arpaci-Dusseau',
        },
      ],
      slot: { x: 0, z: 0, w: 6.4, h: 0.45, d: 3.0 },
    },
    {
      id: 'os-syscalls',
      name: 'System Call Interface',
      category: 'Boundary gate',
      layerId: 'os-boundary',
      purpose:
        'Provides the documented, validated API boundary allowing user-space programs to request privileged kernel services safely.',
      inputs: ['Trap instruction / syscall number and arguments'],
      outputs: ['Validated kernel dispatch calls', 'Result codes and copied output bytes'],
      responsibilities: [
        'Switch CPU privilege level from user mode to kernel mode and back.',
        'Validate pointers, permissions, and resource limits before dispatching into kernel subsystems.',
      ],
      constraints: [
        'Each mode transition incurs CPU state-saving and cache/branch overhead.',
      ],
      relatedAtlasNodeIds: ['syscall-interface', 'isa'],
      sources: [
        {
          label: 'Linux man-pages — syscalls(2)',
          url: 'https://man7.org/linux/man-pages/man2/syscalls.2.html',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: 0, z: 0, w: 6.0, h: 0.42, d: 2.6 },
    },
    {
      id: 'os-kernel-space',
      name: 'Kernel Space',
      category: 'Logical boundary',
      layerId: 'os-kernel-core',
      purpose:
        'Encloses privileged operating system subsystems sharing direct authority over scheduling, memory mappings, filesystems, and devices.',
      inputs: ['Validated system calls', 'Hardware interrupts and exceptions'],
      outputs: ['Hardware commands', 'Scheduled process execution and syscall returns'],
      responsibilities: [
        'Enforce isolation, fairness, and security policy across competing user processes.',
        'Coordinate asynchronous interrupts cleanly with blocking tasks.',
      ],
      constraints: [
        'An unhandled fault inside kernel mode can compromise the entire operating system.',
      ],
      implementationNotes:
        'Open this component to inspect the Scheduler, Virtual Memory, File Systems, and Networking Stack.',
      relatedAtlasNodeIds: ['os-kernel', 'rtos'],
      sources: [
        {
          label: 'The Linux Kernel documentation',
          url: 'https://docs.kernel.org/',
          publisher: 'Linux Foundation',
        },
      ],
      slot: { x: 0, z: 0, w: 7.8, h: 0.4, d: 3.4 },
    },
    {
      id: 'os-scheduler',
      name: 'Scheduler',
      category: 'Kernel subsystem',
      layerId: 'os-kernel-core',
      parentId: 'os-kernel-space',
      purpose:
        'Decides which runnable processes or threads execute on available CPU cores and when they are preempted or resumed.',
      inputs: ['Runnable thread queues', 'Timer interrupts and blocking I/O events'],
      outputs: ['Context-switch decisions', 'CPU time allocation'],
      responsibilities: [
        'Balance throughput, responsiveness, fairness, and core cache affinity.',
        'Save and restore thread execution context during preemption.',
      ],
      constraints: [
        'Frequent context switches add cache and TLB warm-up overhead.',
      ],
      relatedAtlasNodeIds: ['process-scheduler', 'cpu'],
      sources: [
        {
          label: 'Linux Scheduler Documentation',
          url: 'https://docs.kernel.org/scheduler/',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: -3.4, z: 0, w: 2.3, h: 0.55, d: 2.4 },
    },
    {
      id: 'os-vm',
      name: 'Virtual Memory',
      category: 'Kernel subsystem',
      layerId: 'os-kernel-core',
      parentId: 'os-kernel-space',
      purpose:
        'Gives each process an isolated virtual address space mapped onto physical memory frames and manages page caches and demand paging.',
      inputs: ['Page faults', 'Allocation/mapping syscalls', 'Cached file page requests'],
      outputs: ['Page-table updates', 'Physical page frames and cached buffers'],
      responsibilities: [
        'Enforce read/write/execute page permissions between processes.',
        'Cache recently accessed file blocks in main memory (page cache).',
      ],
      constraints: [
        'Memory overcommit or heavy paging degrades responsiveness sharply.',
      ],
      relatedAtlasNodeIds: ['virtual-memory', 'memory-hierarchy'],
      sources: [
        {
          label: 'Operating Systems: Three Easy Pieces — Virtualization',
          url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
          publisher: 'Arpaci-Dusseau',
        },
      ],
      slot: { x: -1.1, z: 0, w: 2.3, h: 0.55, d: 2.4 },
    },
    {
      id: 'os-fs',
      name: 'File Systems',
      category: 'Kernel subsystem',
      layerId: 'os-kernel-core',
      parentId: 'os-kernel-space',
      purpose:
        'Organizes durable storage into hierarchical directories, files, permissions, and metadata through a unified virtual file system (VFS) layer.',
      inputs: ['File open/read/write/stat calls', 'Block completion callbacks'],
      outputs: ['Logical-to-block read/write requests', 'Buffered bytes via page cache'],
      responsibilities: [
        'Resolve paths, check access permissions, and track open file descriptors.',
        'Coordinate metadata journaling or copy-on-write durability where supported.',
      ],
      constraints: [
        'Crash consistency requires careful ordering of metadata and data flushes.',
      ],
      relatedAtlasNodeIds: ['filesystem', 'database'],
      sources: [
        {
          label: 'Linux Virtual File System (VFS) Documentation',
          url: 'https://docs.kernel.org/filesystems/vfs.html',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: 1.2, z: 0, w: 2.3, h: 0.55, d: 2.4 },
    },
    {
      id: 'os-net',
      name: 'Networking Stack',
      category: 'Kernel subsystem',
      layerId: 'os-kernel-core',
      parentId: 'os-kernel-space',
      purpose:
        'Implements socket abstractions and protocol state machines (IP, TCP, UDP) moving packets between user processes and network interfaces.',
      inputs: ['Socket send/recv syscalls', 'Incoming link-layer frames'],
      outputs: ['Formatted network packets', 'Delivered socket stream bytes'],
      responsibilities: [
        'Manage connection state, congestion control, routing tables, and packet buffering.',
      ],
      constraints: [
        'Copying packets across kernel/user boundaries increases CPU overhead at very high line rates.',
      ],
      relatedAtlasNodeIds: ['tcp', 'ip-protocol', 'ethernet'],
      sources: [
        {
          label: 'Linux Networking Documentation',
          url: 'https://docs.kernel.org/networking/',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: 3.5, z: 0, w: 2.3, h: 0.55, d: 2.4 },
    },
    {
      id: 'os-drivers',
      name: 'Device Drivers',
      category: 'Platform adapter',
      layerId: 'os-hw-if',
      purpose:
        'Translates generic kernel subsystem requests (block I/O, packets, display buffers) into commands understood by specific hardware controllers.',
      inputs: ['Block/network/GPU kernel requests', 'Device interrupts'],
      outputs: ['Controller-specific register/DMA commands', 'Completion notifications'],
      responsibilities: [
        'Initialize hardware devices, manage DMA rings, and handle device interrupts safely.',
      ],
      constraints: [
        'Device driver bugs are a common cause of kernel instability in monolithic OS kernels.',
      ],
      relatedAtlasNodeIds: ['device-driver', 'hardware-bus'],
      sources: [
        {
          label: 'Linux Device Drivers Documentation',
          url: 'https://docs.kernel.org/driver-api/',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: -2.2, z: 0, w: 3.8, h: 0.48, d: 2.5 },
    },
    {
      id: 'os-hal',
      name: 'Hardware Abstraction Layer',
      category: 'Low-level interface',
      layerId: 'os-hw-if',
      purpose:
        'Encapsulates architecture-specific CPU primitives, interrupt controllers, timers, and MMU hooks so higher kernel code stays portable.',
      inputs: ['Generic kernel memory/timer/interrupt requests'],
      outputs: ['Architecture-specific privileged instructions and register writes'],
      responsibilities: [
        'Abstract MMU page-table formats, context-switch assembly, and platform firmware discovery.',
      ],
      constraints: [
        'Porting an OS to a new CPU architecture primarily requires implementing this boundary and boot code.',
      ],
      relatedAtlasNodeIds: ['hal', 'bootloader', 'cpu'],
      sources: [
        {
          label: 'The Linux Kernel — Architecture Support',
          url: 'https://docs.kernel.org/arch/index.html',
          publisher: 'Linux Kernel Project',
        },
      ],
      slot: { x: 2.4, z: 0, w: 4.0, h: 0.48, d: 2.5 },
    },
  ],
  connections: [
    {
      id: 'os-c-user-sys',
      from: 'os-user-space',
      to: 'os-syscalls',
      kind: 'control_flow',
      label: 'System call trap',
      description: 'Application invokes a controlled privilege transition to request a kernel service.',
      bidirectional: true,
    },
    {
      id: 'os-c-sys-kernel',
      from: 'os-syscalls',
      to: 'os-kernel-space',
      kind: 'control_flow',
      label: 'Validated dispatch',
      description: 'Routes verified requests into the appropriate kernel subsystem.',
      bidirectional: true,
    },
    {
      id: 'os-c-contain-sched',
      from: 'os-kernel-space',
      to: 'os-scheduler',
      kind: 'containment',
      label: 'Contains',
      description: 'Scheduler operates inside kernel space.',
    },
    {
      id: 'os-c-contain-vm',
      from: 'os-kernel-space',
      to: 'os-vm',
      kind: 'containment',
      label: 'Contains',
      description: 'Virtual memory manager operates inside kernel space.',
    },
    {
      id: 'os-c-contain-fs',
      from: 'os-kernel-space',
      to: 'os-fs',
      kind: 'containment',
      label: 'Contains',
      description: 'File system subsystems operate inside kernel space.',
    },
    {
      id: 'os-c-contain-net',
      from: 'os-kernel-space',
      to: 'os-net',
      kind: 'containment',
      label: 'Contains',
      description: 'Networking protocol stack operates inside kernel space.',
    },
    {
      id: 'os-c-fs-vm',
      from: 'os-fs',
      to: 'os-vm',
      kind: 'data_flow',
      label: 'Page cache',
      description: 'Checks or populates cached file blocks held in virtual memory frames.',
      bidirectional: true,
    },
    {
      id: 'os-c-fs-drivers',
      from: 'os-fs',
      to: 'os-drivers',
      kind: 'communication',
      label: 'Block I/O request',
      description: 'On cache misses, submits storage block reads/writes to the storage device driver.',
      bidirectional: true,
    },
    {
      id: 'os-c-net-drivers',
      from: 'os-net',
      to: 'os-drivers',
      kind: 'communication',
      label: 'Packet rings',
      description: 'Exchanges framed packets with the network interface driver.',
      bidirectional: true,
    },
    {
      id: 'os-c-sched-hal',
      from: 'os-scheduler',
      to: 'os-hal',
      kind: 'dependency',
      label: 'Timer & switch hooks',
      description: 'Uses low-level timer interrupts and context-switch primitives supplied by the HAL.',
    },
    {
      id: 'os-c-drivers-hal',
      from: 'os-drivers',
      to: 'os-hal',
      kind: 'dependency',
      label: 'Platform I/O access',
      description: 'Relies on HAL abstractions for interrupts, DMA mapping, and platform bus addressing.',
    },
  ],
  walkthroughs: [
    {
      id: 'os-wt-file-read',
      title: 'File read',
      summary:
        'Traces a representative application read() request across user space, the syscall boundary, file system, page cache, and device driver.',
      caveat:
        'Conceptual walkthrough — actual operating systems handle asynchronous I/O (e.g., io_uring), read-ahead, permissions, and interrupt coalescing differently.',
      steps: [
        {
          id: 'os-s1',
          title: '1. Application issues read request',
          description:
            'A user-space process invokes its library wrapper with a file descriptor, destination buffer, and byte count.',
          activeComponentIds: ['os-user-space', 'os-syscalls'],
          activeConnectionIds: ['os-c-user-sys'],
        },
        {
          id: 'os-s2',
          title: '2. Cross syscall boundary',
          description:
            'The CPU switches to kernel privilege mode; the system call interface validates arguments and buffer bounds before dispatching to the VFS.',
          activeComponentIds: ['os-syscalls', 'os-kernel-space', 'os-fs'],
          activeConnectionIds: ['os-c-sys-kernel'],
        },
        {
          id: 'os-s3',
          title: '3. Check page cache in virtual memory',
          description:
            'The file system translates the byte offset to a logical block and checks whether the page already resides in the kernel page cache.',
          activeComponentIds: ['os-fs', 'os-vm'],
          activeConnectionIds: ['os-c-fs-vm'],
          detailNote: 'On a cache hit, disk access is skipped entirely and data is copied straight back to user space.',
        },
        {
          id: 'os-s4',
          title: '4. Submit block read on cache miss',
          description:
            'If the block is absent from memory, the file system issues a block I/O request to the storage device driver while the scheduler may run other threads.',
          activeComponentIds: ['os-fs', 'os-drivers', 'os-hal', 'os-scheduler'],
          activeConnectionIds: ['os-c-fs-drivers', 'os-c-drivers-hal', 'os-c-sched-hal'],
        },
        {
          id: 'os-s5',
          title: '5. Populate cache and return bytes',
          description:
            'When the storage controller completes the DMA transfer, the page is cached, the sleeping thread is rescheduled, bytes are copied to the user buffer, and control returns to user space.',
          activeComponentIds: ['os-drivers', 'os-vm', 'os-fs', 'os-syscalls', 'os-user-space'],
          activeConnectionIds: ['os-c-fs-drivers', 'os-c-fs-vm', 'os-c-user-sys'],
        },
      ],
    },
  ],
  sources: [
    {
      label: 'Operating Systems: Three Easy Pieces',
      url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
      publisher: 'Arpaci-Dusseau',
    },
    {
      label: 'The Linux Kernel Documentation',
      url: 'https://docs.kernel.org/',
      publisher: 'Linux Foundation',
    },
    {
      label: 'Linux man-pages — syscalls(2)',
      url: 'https://man7.org/linux/man-pages/man2/syscalls.2.html',
      publisher: 'Linux Kernel Project',
    },
  ],
};
