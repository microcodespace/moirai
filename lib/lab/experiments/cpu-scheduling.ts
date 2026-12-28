import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface ProcessSpec {
  id: string;
  arrival: number;
  burst: number;
}

export interface GanttSegment {
  processId: string;
  start: number;
  end: number;
  kind: 'run' | 'idle' | 'context_switch';
}

export interface ProcessResult {
  id: string;
  arrival: number;
  burst: number;
  startTime: number;
  completionTime: number;
  waitingTime: number;
  turnaroundTime: number;
  responseTime: number;
}

export interface SchedulingSummary {
  algorithm: 'FCFS' | 'SJF' | 'RR';
  quantum: number;
  contextSwitchCost: number;
  totalTime: number;
  segments: GanttSegment[];
  processes: ProcessResult[];
}

export interface SchedulingEventSnapshot {
  time: number;
  running: string | null;
  readyQueue: string[];
  completed: string[];
  segments: GanttSegment[];
}

export function parseProcessWorkload(raw: string): { processes: ProcessSpec[]; error?: string } {
  const parts = raw
    .split(/[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { processes: [], error: 'Provide at least one process (e.g., P1:0:5; P2:1:3).' };
  }
  if (parts.length > 16) {
    return { processes: [], error: 'Maximum 16 processes supported in this teaching model.' };
  }
  const seen = new Set<string>();
  const processes: ProcessSpec[] = [];
  for (const part of parts) {
    const tokens = part.split(':').map((t) => t.trim());
    if (tokens.length !== 3) {
      return { processes: [], error: `Invalid entry "${part}". Use Name:Arrival:Burst (e.g., P1:0:5).` };
    }
    const [id, arrStr, burstStr] = tokens;
    const arrival = Number(arrStr);
    const burst = Number(burstStr);
    if (!id || seen.has(id)) {
      return { processes: [], error: `Process name "${id}" must be non-empty and unique.` };
    }
    if (!Number.isInteger(arrival) || arrival < 0 || arrival > 200) {
      return { processes: [], error: `Arrival for ${id} must be an integer 0–200.` };
    }
    if (!Number.isInteger(burst) || burst < 1 || burst > 100) {
      return { processes: [], error: `Burst for ${id} must be an integer 1–100.` };
    }
    seen.add(id);
    processes.push({ id, arrival, burst });
  }
  return { processes };
}

export const CPU_SCHEDULING_EXPERIMENT: ExperimentDefinition = {
  id: 'cpu-scheduling',
  code: 'LAB-02',
  title: 'CPU Process Scheduling',
  shortTitle: 'CPU Scheduling',
  category: 'Operating Systems',
  modelVersion: '1.0.0',
  summary:
    'Compares FCFS, non-preemptive Shortest-Job-First (SJF), and preemptive Round-Robin (RR) scheduling over identical process arrivals and CPU bursts.',
  question: 'How do scheduling algorithm and time quantum affect waiting, turnaround, and response times?',
  assumptions: [
    'Single CPU core; pure CPU bursts with no I/O blocking.',
    'SJF assumes known exact burst lengths in advance (simplified theoretical reference, not realistic OS prediction).',
    'Tie-breaking: earlier arrival time first, then lexicographical process ID.',
    'Optional context-switch overhead adds the configured cost whenever switching directly from one process to another.',
  ],
  limitations: [
    'Does not model multi-core affinity, priority aging, or CFS/EEVDF virtual runtime fairness.',
  ],
  references: [
    {
      label: 'Operating Systems: Three Easy Pieces — CPU Scheduling',
      url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched.pdf',
      publisher: 'OSTEP',
    },
  ],
  links: {
    parentAtlasNodeId: 'process-scheduler',
    relatedAtlasNodeIds: ['process-scheduler', 'os-kernel', 'cpu'],
    architectureNodeId: 'os-kernel',
    relationshipPair: { a: 'process-scheduler', b: 'cpu' },
    observatoryScenarioId: 'keyboard-to-app',
  },
  maxEvents: 200,
  defaultSeed: 1,
  defaultConfig: {
    algorithm: 'RR',
    quantum: 2,
    contextSwitchCost: 0,
    workload: 'P1:0:5; P2:1:3; P3:2:8; P4:3:2',
  },
  params: [
    {
      key: 'algorithm',
      label: 'Scheduling algorithm',
      type: 'select',
      options: [
        { value: 'FCFS', label: 'FCFS (First-Come, First-Served)' },
        { value: 'SJF', label: 'SJF (Non-preemptive Shortest Job)' },
        { value: 'RR', label: 'Round-Robin (Preemptive)' },
      ],
      defaultValue: 'RR',
      description: 'Policy used to choose the next ready process.',
      group: 'Policy',
    },
    {
      key: 'quantum',
      label: 'Time quantum (RR only)',
      type: 'number',
      unit: 'ticks',
      min: 1,
      max: 20,
      step: 1,
      defaultValue: 2,
      description: 'Maximum continuous slice before preemption in Round-Robin.',
      group: 'Policy',
    },
    {
      key: 'contextSwitchCost',
      label: 'Context-switch overhead',
      type: 'number',
      unit: 'ticks',
      min: 0,
      max: 5,
      step: 1,
      defaultValue: 0,
      description: 'Simulated penalty when switching between two distinct processes.',
      group: 'Model costs',
    },
    {
      key: 'workload',
      label: 'Processes (Name:Arrival:Burst)',
      type: 'text',
      defaultValue: 'P1:0:5; P2:1:3; P3:2:8; P4:3:2',
      description: 'Semicolon-separated process arrivals and CPU bursts.',
      group: 'Workload',
    },
  ],
  prediction: {
    question: 'Compared to FCFS, will Round-Robin reduce average response time on this workload?',
    options: [
      { id: 'lower', label: 'Yes — lower response time' },
      { id: 'same', label: 'No change' },
      { id: 'higher', label: 'Higher response time' },
    ],
    evaluate: (baseline, current) => {
      const curResp = current.metricMap.avgResponse ?? 0;
      if (!baseline) {
        return {
          outcomeLabel: `Avg response time: ${curResp.toFixed(2)} ticks`,
          explanation: 'Pin this run as baseline, switch to another algorithm or quantum, and re-run to compare.',
          relatedEventIndices: [0, Math.min(2, current.events.length - 1)],
        };
      }
      const baseResp = baseline.metricMap.avgResponse ?? 0;
      const diff = curResp - baseResp;
      return {
        outcomeLabel: `Response delta: ${diff > 0 ? '+' : ''}${diff.toFixed(2)} ticks (${baseResp.toFixed(2)} → ${curResp.toFixed(2)})`,
        explanation:
          diff < 0
            ? 'Short or late-arriving processes ran sooner, lowering time to first CPU slice.'
            : diff > 0
              ? 'Longer non-preemptive runs or context-switch costs delayed initial execution.'
              : 'First execution times were unchanged between runs.',
        relatedEventIndices: current.events.slice(0, 3).map((e) => e.index),
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const parsed = parseProcessWorkload(String(config.workload ?? ''));
    if (parsed.error) issues.push({ field: 'workload', message: parsed.error });
    const q = Number(config.quantum);
    if (!Number.isInteger(q) || q < 1 || q > 20) {
      issues.push({ field: 'quantum', message: 'Quantum must be an integer between 1 and 20.' });
    }
    const cs = Number(config.contextSwitchCost);
    if (!Number.isInteger(cs) || cs < 0 || cs > 5) {
      issues.push({ field: 'contextSwitchCost', message: 'Context-switch overhead must be 0–5 ticks.' });
    }
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const algorithm = (config.algorithm === 'FCFS' || config.algorithm === 'SJF' ? config.algorithm : 'RR') as 'FCFS' | 'SJF' | 'RR';
    const quantum = Math.max(1, Math.floor(Number(config.quantum) || 2));
    const cs = Math.max(0, Math.floor(Number(config.contextSwitchCost) || 0));
    const specs = parseProcessWorkload(String(config.workload ?? '')).processes;

    const sorted = [...specs].sort((a, b) => a.arrival - b.arrival || a.id.localeCompare(b.id));
    const remaining = new Map(sorted.map((p) => [p.id, p.burst]));
    const firstStart = new Map<string, number>();
    const completion = new Map<string, number>();
    const addedToQueue = new Set<string>();
    const ready: ProcessSpec[] = [];
    const completed: string[] = [];
    const segments: GanttSegment[] = [];
    const events: SimulationEvent[] = [];

    let time = 0;
    let lastProc: string | null = null;

    const enqueueArrivals = (upTo: number) => {
      for (const p of sorted) {
        if (!addedToQueue.has(p.id) && p.arrival <= upTo) {
          addedToQueue.add(p.id);
          ready.push(p);
        }
      }
    };

    const pushEvent = (kind: string, title: string, summary: string, running: string | null) => {
      events.push({
        index: events.length,
        time,
        timeUnit: 'ticks',
        kind,
        title,
        summary,
        detail: {
          Time: time,
          Algorithm: algorithm,
          Running: running ?? 'idle',
          Ready: ready.map((r) => r.id).join(', ') || 'empty',
          Completed: completed.length,
        },
        snapshot: {
          time,
          running,
          readyQueue: ready.map((r) => r.id),
          completed: [...completed],
          segments: segments.map((s) => ({ ...s })),
        } satisfies SchedulingEventSnapshot,
      });
    };

    let guard = 0;
    while (completed.length < sorted.length && guard < 400) {
      guard++;
      enqueueArrivals(time);

      if (ready.length === 0) {
        const nextArr = sorted.find((p) => !addedToQueue.has(p.id))?.arrival ?? time + 1;
        segments.push({ processId: 'IDLE', start: time, end: nextArr, kind: 'idle' });
        pushEvent('idle', `t=${time}–${nextArr} · IDLE`, `CPU idle waiting for next process arrival at t=${nextArr}.`, null);
        time = nextArr;
        lastProc = null;
        continue;
      }

      if (algorithm === 'SJF') {
        ready.sort(
          (a, b) =>
            (remaining.get(a.id) ?? 0) - (remaining.get(b.id) ?? 0) ||
            a.arrival - b.arrival ||
            a.id.localeCompare(b.id),
        );
      }

      const proc = ready.shift()!;
      if (cs > 0 && lastProc && lastProc !== proc.id) {
        segments.push({ processId: 'CS', start: time, end: time + cs, kind: 'context_switch' });
        time += cs;
        enqueueArrivals(time);
      }

      if (!firstStart.has(proc.id)) firstStart.set(proc.id, time);
      const rem = remaining.get(proc.id) ?? 0;
      const slice = algorithm === 'RR' ? Math.min(quantum, rem) : rem;
      const start = time;
      const end = time + slice;
      segments.push({ processId: proc.id, start, end, kind: 'run' });
      time = end;
      remaining.set(proc.id, rem - slice);
      enqueueArrivals(time);
      lastProc = proc.id;

      if (rem - slice === 0) {
        completion.set(proc.id, time);
        completed.push(proc.id);
        pushEvent(
          'complete',
          `t=${start}–${end} · ${proc.id} DONE`,
          `${proc.id} ran for ${slice} ticks and completed at t=${end}.`,
          proc.id,
        );
      } else {
        ready.push(proc);
        pushEvent(
          'preempt',
          `t=${start}–${end} · ${proc.id} PREEMPT`,
          `${proc.id} consumed quantum (${slice} ticks) and re-entered ready queue with ${rem - slice} ticks remaining.`,
          proc.id,
        );
      }
    }

    const procResults: ProcessResult[] = sorted.map((p) => {
      const comp = completion.get(p.id) ?? time;
      const st = firstStart.get(p.id) ?? p.arrival;
      const turnaround = comp - p.arrival;
      const waiting = turnaround - p.burst;
      const response = st - p.arrival;
      return {
        id: p.id,
        arrival: p.arrival,
        burst: p.burst,
        startTime: st,
        completionTime: comp,
        turnaroundTime: turnaround,
        waitingTime: waiting,
        responseTime: response,
      };
    });

    const n = Math.max(1, procResults.length);
    const avgWait = procResults.reduce((s, p) => s + p.waitingTime, 0) / n;
    const avgTurn = procResults.reduce((s, p) => s + p.turnaroundTime, 0) / n;
    const avgResp = procResults.reduce((s, p) => s + p.responseTime, 0) / n;

    const metrics: MetricEntry[] = [
      { key: 'avgWaiting', label: 'Avg waiting', value: Number(avgWait.toFixed(2)), formatted: `${avgWait.toFixed(2)} ticks`, unit: 'ticks', polarity: 'lower_better' },
      { key: 'avgTurnaround', label: 'Avg turnaround', value: Number(avgTurn.toFixed(2)), formatted: `${avgTurn.toFixed(2)} ticks`, unit: 'ticks', polarity: 'lower_better' },
      { key: 'avgResponse', label: 'Avg response', value: Number(avgResp.toFixed(2)), formatted: `${avgResp.toFixed(2)} ticks`, unit: 'ticks', polarity: 'lower_better' },
      { key: 'totalTime', label: 'Total span', value: time, formatted: `${time} ticks`, unit: 'ticks', polarity: 'lower_better' },
    ];

    const summary: SchedulingSummary = {
      algorithm,
      quantum,
      contextSwitchCost: cs,
      totalTime: time,
      segments,
      processes: procResults,
    };

    return {
      experimentId: 'cpu-scheduling',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel: `${sorted.length} procs (${sorted.map((p) => `${p.id}:${p.arrival}:${p.burst}`).join(',')})`,
      initialStateSummary: `Single core, ${sorted.length} processes, CS overhead ${cs} ticks`,
      metrics,
      metricMap: Object.fromEntries(metrics.map((m) => [m.key, m.value])),
      events,
      eventCount: events.length,
      summary,
      runAtIso: new Date().toISOString(),
    };
  },
};
