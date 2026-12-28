import type {
  ExperimentDefinition,
  ExperimentRunResult,
  MetricEntry,
  SimulationEvent,
  ValidationIssue,
} from '../types';

export interface LatencyPathBreakdown {
  label: string;
  bandwidthMbps: number;
  oneWayPropMs: number;
  hops: number;
  txPerHopMs: number;
  totalTxMs: number;
  totalPropMs: number;
  queueMs: number;
  oneWayTotalMs: number;
  rttTotalMs: number;
}

export interface NetworkLatencySummary {
  messageBytes: number;
  includeResponse: boolean;
  pathA: LatencyPathBreakdown;
  pathB: LatencyPathBreakdown;
}

function calcPath(
  label: string,
  bandwidthMbps: number,
  oneWayPropMs: number,
  hops: number,
  messageBytes: number,
  queueMsPerHop: number,
): LatencyPathBreakdown {
  const bits = messageBytes * 8;
  const txPerHopMs = bits / (bandwidthMbps * 1000); // Mbps = 1e6 bits/s = 1000 bits/ms
  const totalTxMs = txPerHopMs * hops;
  const totalPropMs = oneWayPropMs;
  const queueMs = queueMsPerHop * hops;
  const oneWayTotalMs = totalTxMs + totalPropMs + queueMs;
  return {
    label,
    bandwidthMbps,
    oneWayPropMs,
    hops,
    txPerHopMs: Number(txPerHopMs.toFixed(4)),
    totalTxMs: Number(totalTxMs.toFixed(4)),
    totalPropMs: Number(totalPropMs.toFixed(4)),
    queueMs: Number(queueMs.toFixed(4)),
    oneWayTotalMs: Number(oneWayTotalMs.toFixed(4)),
    rttTotalMs: Number((oneWayTotalMs * 2).toFixed(4)),
  };
}

export const NETWORK_LATENCY_EXPERIMENT: ExperimentDefinition = {
  id: 'network-latency',
  code: 'LAB-03',
  title: 'Network Latency Breakdown',
  shortTitle: 'Network Latency',
  category: 'Networking',
  modelVersion: '1.0.0',
  summary:
    'Separates transmission (serialization) delay from propagation delay across multi-hop links, comparing Path A against Path B with identical payload size.',
  question: 'When does bandwidth matter more than distance (propagation delay), and vice versa?',
  assumptions: [
    'Store-and-forward switching across symmetric hops (message serialized once per hop).',
    'Excludes TCP/TLS connection handshake, packet loss retransmissions, and router processing jitter unless modeled via fixed queue delay.',
    'Path A and Path B transmit the exact same payload size for fair comparison.',
  ],
  limitations: [
    'Does not simulate congestion control (CUBIC/BBR), packet fragmentation, or dynamic routing asymmetry.',
  ],
  references: [
    {
      label: 'Computer Networking: A Top-Down Approach — Delay, Loss, and Throughput',
      url: 'https://gaia.cs.umass.edu/kurose_ross/',
      publisher: 'Kurose & Ross',
    },
  ],
  links: {
    parentAtlasNodeId: 'ip-protocol',
    relatedAtlasNodeIds: ['ip-protocol', 'tcp', 'ethernet'],
    relationshipPair: { a: 'http', b: 'tcp' },
    observatoryScenarioId: 'browser-to-website',
  },
  maxEvents: 40,
  defaultSeed: 1,
  defaultConfig: {
    messageKB: 128,
    bandwidthMbps: 100,
    oneWayPropMs: 25,
    hops: 4,
    queueMsPerHop: 0.5,
    altBandwidthMbps: 1000,
    altOneWayPropMs: 25,
    altHops: 4,
    altQueueMsPerHop: 0.5,
  },
  params: [
    {
      key: 'messageKB',
      label: 'Message size',
      type: 'number',
      unit: 'KB',
      min: 1,
      max: 16384,
      step: 1,
      defaultValue: 128,
      description: 'Payload size (1 KB = 1000 bytes decimal SI) transmitted on both paths.',
      group: 'Payload',
    },
    {
      key: 'bandwidthMbps',
      label: 'Path A bandwidth',
      type: 'number',
      unit: 'Mbps',
      min: 1,
      max: 100000,
      step: 1,
      defaultValue: 100,
      description: 'Link serialization capacity per hop on Path A.',
      group: 'Path A',
    },
    {
      key: 'oneWayPropMs',
      label: 'Path A one-way propagation',
      type: 'number',
      unit: 'ms',
      min: 0.1,
      max: 1000,
      step: 0.5,
      defaultValue: 25,
      description: 'Physical speed-of-signal travel time across Path A.',
      group: 'Path A',
    },
    {
      key: 'hops',
      label: 'Path A hops',
      type: 'number',
      min: 1,
      max: 16,
      step: 1,
      defaultValue: 4,
      description: 'Number of store-and-forward links on Path A.',
      group: 'Path A',
    },
    {
      key: 'queueMsPerHop',
      label: 'Path A queue delay / hop',
      type: 'number',
      unit: 'ms',
      min: 0,
      max: 50,
      step: 0.5,
      defaultValue: 0.5,
      description: 'Optional fixed per-hop queueing delay assumption (0 = unloaded link).',
      group: 'Path A',
    },
    {
      key: 'altBandwidthMbps',
      label: 'Path B bandwidth',
      type: 'number',
      unit: 'Mbps',
      min: 1,
      max: 100000,
      step: 1,
      defaultValue: 1000,
      description: 'Comparison link capacity per hop on Path B.',
      group: 'Path B (Compare)',
    },
    {
      key: 'altOneWayPropMs',
      label: 'Path B one-way propagation',
      type: 'number',
      unit: 'ms',
      min: 0.1,
      max: 1000,
      step: 0.5,
      defaultValue: 25,
      description: 'Physical propagation delay across Path B.',
      group: 'Path B (Compare)',
    },
    {
      key: 'altHops',
      label: 'Path B hops',
      type: 'number',
      min: 1,
      max: 16,
      step: 1,
      defaultValue: 4,
      description: 'Number of links on Path B.',
      group: 'Path B (Compare)',
    },
    {
      key: 'altQueueMsPerHop',
      label: 'Path B queue delay / hop',
      type: 'number',
      unit: 'ms',
      min: 0,
      max: 50,
      step: 0.5,
      defaultValue: 0.5,
      description: 'Fixed per-hop queueing delay assumption on Path B.',
      group: 'Path B (Compare)',
    },
  ],
  prediction: {
    question: 'For a tiny 1 KB message across 25 ms propagation delay, will 10× bandwidth dramatically reduce RTT?',
    options: [
      { id: 'big', label: 'Yes — cuts RTT roughly in half' },
      { id: 'tiny', label: 'Minimal change — propagation dominates' },
      { id: 'worse', label: 'Increases RTT' },
    ],
    evaluate: (_baseline, current) => {
      const s = current.summary as NetworkLatencySummary;
      const diff = Number((s.pathB.rttTotalMs - s.pathA.rttTotalMs).toFixed(2));
      const dominant = s.pathA.totalPropMs > s.pathA.totalTxMs ? 'propagation' : 'transmission';
      return {
        outcomeLabel: `Path A ${s.pathA.rttTotalMs.toFixed(2)} ms vs. Path B ${s.pathB.rttTotalMs.toFixed(2)} ms (Δ ${diff > 0 ? '+' : ''}${diff} ms)`,
        explanation: `On Path A, ${dominant} delay dominates (${s.pathA.totalPropMs.toFixed(2)} ms prop vs. ${s.pathA.totalTxMs.toFixed(2)} ms tx one-way).`,
        relatedEventIndices: [0, 1],
      };
    },
  },
  validate: (config) => {
    const issues: ValidationIssue[] = [];
    const checks: Array<[string, number, number, number]> = [
      ['messageKB', Number(config.messageKB), 1, 16384],
      ['bandwidthMbps', Number(config.bandwidthMbps), 1, 100000],
      ['oneWayPropMs', Number(config.oneWayPropMs), 0.1, 1000],
      ['hops', Number(config.hops), 1, 16],
      ['altBandwidthMbps', Number(config.altBandwidthMbps), 1, 100000],
      ['altOneWayPropMs', Number(config.altOneWayPropMs), 0.1, 1000],
      ['altHops', Number(config.altHops), 1, 16],
    ];
    for (const [k, v, min, max] of checks) {
      if (!Number.isFinite(v) || v < min || v > max) {
        issues.push({ field: k, message: `Must be between ${min} and ${max}.` });
      }
    }
    return issues;
  },
  run: (config, seed): ExperimentRunResult => {
    const messageBytes = Number(config.messageKB) * 1000;
    const pathA = calcPath(
      'Path A',
      Number(config.bandwidthMbps),
      Number(config.oneWayPropMs),
      Math.floor(Number(config.hops)),
      messageBytes,
      Math.max(0, Number(config.queueMsPerHop) || 0),
    );
    const pathB = calcPath(
      'Path B',
      Number(config.altBandwidthMbps),
      Number(config.altOneWayPropMs),
      Math.floor(Number(config.altHops)),
      messageBytes,
      Math.max(0, Number(config.altQueueMsPerHop) || 0),
    );

    const events: SimulationEvent[] = [
      {
        index: 0,
        time: Number(pathA.totalTxMs.toFixed(2)),
        timeUnit: 'ms',
        kind: 'tx',
        title: `Transmit (${pathA.hops} hops)`,
        summary: `Path A serialization takes ${pathA.totalTxMs.toFixed(2)} ms (${pathA.txPerHopMs.toFixed(3)} ms/hop) vs. Path B ${pathB.totalTxMs.toFixed(2)} ms.`,
        detail: {
          'Path A TX': `${pathA.totalTxMs.toFixed(2)} ms`,
          'Path B TX': `${pathB.totalTxMs.toFixed(2)} ms`,
          Payload: `${config.messageKB} KB`,
        },
        snapshot: { stage: 'tx', pathA, pathB },
      },
      {
        index: 1,
        time: Number((pathA.totalTxMs + pathA.totalPropMs).toFixed(2)),
        timeUnit: 'ms',
        kind: 'prop',
        title: 'Propagate across links',
        summary: `One-way signal travel: Path A ${pathA.totalPropMs.toFixed(2)} ms vs. Path B ${pathB.totalPropMs.toFixed(2)} ms.`,
        detail: {
          'Path A Prop': `${pathA.totalPropMs.toFixed(2)} ms`,
          'Path B Prop': `${pathB.totalPropMs.toFixed(2)} ms`,
        },
        snapshot: { stage: 'prop', pathA, pathB },
      },
      {
        index: 2,
        time: Number(pathA.oneWayTotalMs.toFixed(2)),
        timeUnit: 'ms',
        kind: 'queue',
        title: 'Queueing & arrival',
        summary: `One-way total arrives at Path A ${pathA.oneWayTotalMs.toFixed(2)} ms (queue ${pathA.queueMs.toFixed(2)} ms) vs. Path B ${pathB.oneWayTotalMs.toFixed(2)} ms.`,
        detail: {
          'Path A 1-Way': `${pathA.oneWayTotalMs.toFixed(2)} ms`,
          'Path B 1-Way': `${pathB.oneWayTotalMs.toFixed(2)} ms`,
        },
        snapshot: { stage: 'arrive', pathA, pathB },
      },
      {
        index: 3,
        time: Number(pathA.rttTotalMs.toFixed(2)),
        timeUnit: 'ms',
        kind: 'rtt',
        title: 'Symmetric response (RTT)',
        summary: `Round-trip estimate: Path A ${pathA.rttTotalMs.toFixed(2)} ms vs. Path B ${pathB.rttTotalMs.toFixed(2)} ms (excludes handshake & loss).`,
        detail: {
          'Path A RTT': `${pathA.rttTotalMs.toFixed(2)} ms`,
          'Path B RTT': `${pathB.rttTotalMs.toFixed(2)} ms`,
        },
        snapshot: { stage: 'rtt', pathA, pathB },
      },
    ];

    const metrics: MetricEntry[] = [
      { key: 'pathARtt', label: 'Path A RTT', value: pathA.rttTotalMs, formatted: `${pathA.rttTotalMs.toFixed(2)} ms`, unit: 'ms', polarity: 'lower_better', estimated: true },
      { key: 'pathBRtt', label: 'Path B RTT', value: pathB.rttTotalMs, formatted: `${pathB.rttTotalMs.toFixed(2)} ms`, unit: 'ms', polarity: 'lower_better', estimated: true },
      { key: 'pathATx', label: 'Path A TX (1-way)', value: pathA.totalTxMs, formatted: `${pathA.totalTxMs.toFixed(2)} ms`, unit: 'ms', polarity: 'lower_better' },
      { key: 'pathAProp', label: 'Path A Prop (1-way)', value: pathA.totalPropMs, formatted: `${pathA.totalPropMs.toFixed(2)} ms`, unit: 'ms', polarity: 'lower_better' },
    ];

    return {
      experimentId: 'network-latency',
      modelVersion: '1.0.0',
      config: { ...config },
      seed,
      workloadLabel: `${config.messageKB} KB payload`,
      initialStateSummary: 'Symmetric store-and-forward request/response, no handshake or loss',
      metrics,
      metricMap: Object.fromEntries(metrics.map((m) => [m.key, m.value])),
      events,
      eventCount: events.length,
      summary: { messageBytes, includeResponse: true, pathA, pathB } satisfies NetworkLatencySummary,
      runAtIso: new Date().toISOString(),
    };
  },
};
