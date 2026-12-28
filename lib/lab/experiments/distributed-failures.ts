import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface NodeStateSnapshot {
  id: string;
  alive: boolean;
  knownVersion: number;
  knownValue: string;
  role: 'leader' | 'follower';
}

export interface DistMessageSnapshot {
  id: string;
  from: string;
  to: string;
  label: string;
  status: 'delivered' | 'delayed' | 'dropped';
  sendTime: number;
  arriveTime: number;
}

export interface DistributedEventSnapshot {
  time: number;
  nodes: NodeStateSnapshot[];
  messages: DistMessageSnapshot[];
  quorumAchieved: boolean;
}

export const DISTRIBUTED_FAILURES_EXPERIMENT: ExperimentDefinition = {
  id: 'distributed-failures',
  code: 'LAB-06',
  title: 'Distributed Replication & Failures',
  shortTitle: 'Distributed Faults',
  category: 'Distributed Systems',
  modelVersion: '1.0.0',
  summary:
    'Models a 3-node leader-based replicated store using majority quorum (2 of 3). Delay links, stop a follower or leader, or recover connectivity to observe committed vs. stale state.',
  question: 'Can a 3-node quorum cluster commit a write when one follower is unreachable, and what happens if two nodes fail?',
  assumptions: [
    '3 replicas: N1 (leader), N2 (follower), N3 (follower); majority write quorum = 2 acknowledgments (including leader).',
    'Leader waits until timeoutMs for follower acknowledgments; delayed packets arriving after timeout do not count toward the initial ack.',
    'Single fixed teaching scenario — does NOT implement full Raft elections or log truncation.',
  ],
  limitations: [
    'Does not represent every distributed database (e.g., dynamo-style sloppy quorums, CRDTs, or multi-region consensus).',
  ],
  references: [
    {
      label: 'In Search of an Understandable Consensus Algorithm (Raft)',
      url: 'https://raft.github.io/raft.pdf',
      publisher: 'Ongaro & Ousterhout',
    },
  ],
  links: {
    parentAtlasNodeId: 'consensus-protocol',
    relatedAtlasNodeIds: ['consensus-protocol', 'database', 'kubernetes'],
    relationshipPair: { a: 'consensus-protocol', b: 'database' },
    observatoryScenarioId: 'cloud-app',
  },
  maxEvents: 20,
  defaultSeed: 1,
  defaultConfig: {
    linkDelayMs: 40,
    timeoutMs: 100,
    n2State: 'healthy',
    n3State: 'delayed',
    recoverAfterWrite: true,
  },
  params: [
    {
      key: 'linkDelayMs',
      label: 'Normal link delay',
      type: 'number',
      unit: 'ms',
      min: 5,
      max: 200,
      step: 5,
      defaultValue: 40,
      description: 'One-way message latency on healthy links.',
      group: 'Timing',
    },
    {
      key: 'timeoutMs',
      label: 'Replication ack timeout',
      type: 'number',
      unit: 'ms',
      min: 30,
      max: 500,
      step: 10,
      defaultValue: 100,
      description: 'Deadline for follower ACK before write marks replica unreachable.',
      group: 'Timing',
    },
    {
      key: 'n2State',
      label: 'Replica N2 status',
      type: 'select',
      options: [
        { value: 'healthy', label: 'Healthy' },
        { value: 'delayed', label: 'Slow link (3× delay)' },
        { value: 'stopped', label: 'Stopped (down)' },
      ],
      defaultValue: 'healthy',
      description: 'Fault injection state for follower N2.',
      group: 'Fault injection',
    },
    {
      key: 'n3State',
      label: 'Replica N3 status',
      type: 'select',
      options: [
        { value: 'healthy', label: 'Healthy' },
        { value: 'delayed', label: 'Slow link (3× delay)' },
        { value: 'stopped', label: 'Stopped (down)' },
      ],
      defaultValue: 'delayed',
      description: 'Fault injection state for follower N3.',
      group: 'Fault injection',
    },
    {
      key: 'recoverAfterWrite',
      label: 'Recover after write',
      type: 'boolean',
      defaultValue: true,
      description: 'Simulates delayed/restarted replicas catching up via leader sync after timeout.',
      group: 'Recovery',
    },
  ],
  prediction: {
    question: 'If N2 is stopped and N3 is delayed past the timeout, will the leader commit write v2?',
    options: [
      { id: 'commit', label: 'Yes — commits locally' },
      { id: 'abort', label: 'No — quorum lost' },
      { id: 'split', label: 'Commits on N3 only' },
    ],
    evaluate: (_baseline, current) => {
      const committed = (current.metricMap.committed ?? 0) === 1;
      return {
        outcomeLabel: committed ? 'COMMITTED (majority quorum met)' : 'NOT COMMITTED (quorum unavailable)',
        explanation: committed
          ? 'Leader N1 plus at least one responsive follower acknowledged v2 before timeout.'
          : 'Only 1 of 3 replicas acknowledged within timeout; strict majority quorum refused to commit.',
        relatedEventIndices: [1, 2],
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const delay = Number(config.linkDelayMs);
    const timeout = Number(config.timeoutMs);
    if (!Number.isFinite(delay) || delay < 5 || delay > 200) {
      issues.push({ field: 'linkDelayMs', message: 'Link delay must be 5–200 ms.' });
    }
    if (!Number.isFinite(timeout) || timeout < 30 || timeout > 500) {
      issues.push({ field: 'timeoutMs', message: 'Timeout must be 30–500 ms.' });
    }
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const linkDelay = Number(config.linkDelayMs);
    const timeout = Number(config.timeoutMs);
    const n2State = String(config.n2State ?? 'healthy');
    const n3State = String(config.n3State ?? 'delayed');
    const recover = Boolean(config.recoverAfterWrite);

    const nodes: NodeStateSnapshot[] = [
      { id: 'N1', alive: true, knownVersion: 1, knownValue: 'v1', role: 'leader' },
      { id: 'N2', alive: n2State !== 'stopped', knownVersion: 1, knownValue: 'v1', role: 'follower' },
      { id: 'N3', alive: n3State !== 'stopped', knownVersion: 1, knownValue: 'v1', role: 'follower' },
    ];
    const msgs: DistMessageSnapshot[] = [];
    const events: SimulationEvent[] = [];

    const cloneState = (time: number, quorumAchieved: boolean): DistributedEventSnapshot => ({
      time,
      nodes: nodes.map((n) => ({ ...n })),
      messages: msgs.map((m) => ({ ...m })),
      quorumAchieved,
    });

    // Step 0: Client write arrives at N1
    nodes[0].knownVersion = 2;
    nodes[0].knownValue = 'v2 (pending)';
    events.push({
      index: 0,
      time: 0,
      timeUnit: 'ms',
      kind: 'write',
      title: 't=0 ms · Client WRITE v2 → N1',
      summary: 'Leader N1 records tentative write v2 and prepares replication RPCs to N2 and N3.',
      detail: { Leader: 'N1', Quorum: '2 of 3', Timeout: `${timeout} ms` },
      snapshot: cloneState(0, false),
    });

    // Step 1: Dispatch AppendEntries
    const n2Status: DistMessageSnapshot['status'] =
      n2State === 'stopped' ? 'dropped' : n2State === 'delayed' ? 'delayed' : 'delivered';
    const n3Status: DistMessageSnapshot['status'] =
      n3State === 'stopped' ? 'dropped' : n3State === 'delayed' ? 'delayed' : 'delivered';
    const n2Rtt = n2State === 'delayed' ? linkDelay * 6 : linkDelay * 2;
    const n3Rtt = n3State === 'delayed' ? linkDelay * 6 : linkDelay * 2;

    msgs.push(
      { id: 'm-n2', from: 'N1', to: 'N2', label: 'replicate(v2)', status: n2Status, sendTime: 0, arriveTime: n2Rtt },
      { id: 'm-n3', from: 'N1', to: 'N3', label: 'replicate(v2)', status: n3Status, sendTime: 0, arriveTime: n3Rtt },
    );

    const n2AckedInTime = n2Status !== 'dropped' && n2Rtt <= timeout;
    const n3AckedInTime = n3Status !== 'dropped' && n3Rtt <= timeout;
    if (n2AckedInTime) {
      nodes[1].knownVersion = 2;
      nodes[1].knownValue = 'v2';
    }
    if (n3AckedInTime) {
      nodes[2].knownVersion = 2;
      nodes[2].knownValue = 'v2';
    }

    const ackCount = 1 + (n2AckedInTime ? 1 : 0) + (n3AckedInTime ? 1 : 0);
    const committed = ackCount >= 2;
    events.push({
      index: 1,
      time: Math.min(timeout, Math.max(n2AckedInTime ? n2Rtt : 0, n3AckedInTime ? n3Rtt : 0) || timeout),
      timeUnit: 'ms',
      kind: committed ? 'deliver' : 'drop',
      title: `Replication check (${ackCount}/3 acks)`,
      summary: `N2: ${n2Status}${n2Status !== 'dropped' ? ` (RTT ${n2Rtt} ms)` : ''}. N3: ${n3Status}${n3Status !== 'dropped' ? ` (RTT ${n3Rtt} ms)` : ''}.`,
      detail: { N2: n2Status, N3: n3Status, 'Acks in time': `${ackCount}/3` },
      snapshot: cloneState(timeout, committed),
    });

    // Step 2: Quorum commit decision
    if (committed) {
      nodes[0].knownValue = 'v2 (committed)';
    } else {
      nodes[0].knownVersion = 1;
      nodes[0].knownValue = 'v1 (write aborted)';
    }
    events.push({
      index: 2,
      time: timeout,
      timeUnit: 'ms',
      kind: committed ? 'commit' : 'abort',
      title: committed ? 'COMMIT v2 (Quorum Met)' : 'ABORT v2 (No Quorum)',
      summary: committed
        ? `Leader N1 achieved majority quorum (${ackCount}/3) and committed v2.`
        : `Only ${ackCount}/3 nodes responded within ${timeout} ms. Leader refused to commit v2 to avoid split-brain divergence.`,
      detail: { Decision: committed ? 'COMMIT' : 'ABORT', Quorum: `${ackCount}/3` },
      snapshot: cloneState(timeout, committed),
    });

    // Step 3: Optional recovery sync
    let finalSynced = nodes.filter((n) => n.knownVersion === 2).length;
    if (recover && committed) {
      nodes[1].alive = true;
      nodes[2].alive = true;
      nodes[1].knownVersion = 2;
      nodes[1].knownValue = 'v2 (synced)';
      nodes[2].knownVersion = 2;
      nodes[2].knownValue = 'v2 (synced)';
      msgs.push(
        { id: 'r-sync', from: 'N1', to: 'N2/N3', label: 'catch-up(v2)', status: 'delivered', sendTime: timeout + 20, arriveTime: timeout + 20 + linkDelay },
      );
      finalSynced = 3;
      events.push({
        index: 3,
        time: timeout + 20 + linkDelay,
        timeUnit: 'ms',
        kind: 'recover',
        title: 'Recovery & catch-up sync',
        summary: 'Reconnected/slow replicas caught up to committed state v2 from leader N1.',
        detail: { Synced: '3/3 nodes', Version: 'v2' },
        snapshot: cloneState(timeout + 20 + linkDelay, true),
      });
    }

    const metrics: MetricEntry[] = [
      { key: 'committed', label: 'Write committed', value: committed ? 1 : 0, formatted: committed ? 'Yes' : 'No', polarity: 'higher_better' },
      { key: 'acksInTime', label: 'Acks before timeout', value: ackCount, formatted: `${ackCount}/3`, polarity: 'higher_better' },
      { key: 'finalSynced', label: 'Nodes at v2', value: finalSynced, formatted: `${finalSynced}/3`, polarity: 'higher_better' },
      { key: 'droppedCount', label: 'Dropped msgs', value: msgs.filter((m) => m.status === 'dropped').length, formatted: String(msgs.filter((m) => m.status === 'dropped').length), polarity: 'lower_better' },
    ];

    return {
      experimentId: 'distributed-failures',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel: `N2=${n2State}, N3=${n3State}`,
      initialStateSummary: '3-node leader/follower cluster at v1, majority quorum = 2',
      metrics,
      metricMap: Object.fromEntries(metrics.map((m) => [m.key, m.value])),
      events,
      eventCount: events.length,
      summary: { committed, ackCount, finalSynced, timeout, linkDelay },
      runAtIso: new Date().toISOString(),
    };
  },
};
