import type { FlowScenario, FlowScenarioSummary } from '../types';
import { PROTOCOL_RECORDS } from '../protocols';

export const SCENARIO_SUMMARIES: FlowScenarioSummary[] = [
  {
    id: 'keyboard-to-app',
    code: 'SCN-01',
    title: 'Keyboard to Application',
    shortTitle: 'Keyboard → App',
    question: 'How does a physical keypress reach a running application?',
    domainTags: ['hardware', 'os', 'software'],
    nodeCount: 7,
    stepCount: 6,
    relatedAtlasNodeIds: ['microcontroller', 'hardware-bus', 'cpu', 'device-driver', 'syscall-interface', 'process-scheduler', 'web-browser'],
    hasVariants: false,
  },
  {
    id: 'browser-to-website',
    code: 'SCN-02',
    title: 'Browser to Website (HTTPS)',
    shortTitle: 'Browser → Website',
    question: 'How does an HTTPS request travel from a browser across the internet and back?',
    domainTags: ['networking', 'software'],
    nodeCount: 11,
    stepCount: 6,
    relatedAtlasNodeIds: ['web-browser', 'dns', 'ethernet', 'ip-protocol', 'tcp', 'tls', 'http', 'load-balancer'],
    hasVariants: true,
  },
  {
    id: 'app-to-database',
    code: 'SCN-03',
    title: 'Application to Database',
    shortTitle: 'App → Database',
    question: 'How does an application query a relational database safely and durably?',
    domainTags: ['databases', 'software', 'networking'],
    nodeCount: 10,
    stepCount: 6,
    relatedAtlasNodeIds: ['programming-language', 'sql-engine', 'database', 'tcp', 'tls', 'storage-engine', 'b-tree-index', 'wal'],
    hasVariants: false,
  },
  {
    id: 'ai-inference',
    code: 'SCN-04',
    title: 'AI Inference Pipeline',
    shortTitle: 'AI Inference',
    question: 'How does a client prompt flow through an inference service onto accelerators and back?',
    domainTags: ['ai', 'hardware', 'networking', 'cloud'],
    nodeCount: 10,
    stepCount: 6,
    relatedAtlasNodeIds: ['web-browser', 'load-balancer', 'inference-engine', 'llm', 'transformer', 'gpu', 'tpu', 'rpc'],
    hasVariants: false,
  },
  {
    id: 'gpu-compute',
    code: 'SCN-05',
    title: 'GPU Computation',
    shortTitle: 'GPU Compute',
    question: 'How does a CPU submit parallel work to a GPU and retrieve results?',
    domainTags: ['hardware', 'ai', 'os'],
    nodeCount: 9,
    stepCount: 5,
    relatedAtlasNodeIds: ['parallel-computing', 'cpu', 'device-driver', 'gpu', 'cuda-kernel', 'memory-hierarchy'],
    hasVariants: false,
  },
  {
    id: 'cloud-app',
    code: 'SCN-06',
    title: 'Cloud Application Request',
    shortTitle: 'Cloud App',
    question: 'How does a client reach a distributed cloud service backed by databases and object storage?',
    domainTags: ['cloud', 'networking', 'databases'],
    nodeCount: 9,
    stepCount: 6,
    relatedAtlasNodeIds: ['web-browser', 'dns', 'tls', 'load-balancer', 'kubernetes', 'service-mesh', 'database', 'object-storage'],
    hasVariants: false,
  },
];

const SUMMARY_MAP = new Map<string, FlowScenarioSummary>(
  SCENARIO_SUMMARIES.map((s) => [s.id, s]),
);

const LOADED_CACHE = new Map<string, FlowScenario>();

export function hasScenario(scenarioId: string): boolean {
  return SUMMARY_MAP.has(scenarioId);
}

export function getScenarioSummary(scenarioId: string): FlowScenarioSummary | null {
  return SUMMARY_MAP.get(scenarioId) ?? null;
}

export function findScenariosForAtlasNode(atlasNodeId: string): FlowScenarioSummary[] {
  return SCENARIO_SUMMARIES.filter((s) => s.relatedAtlasNodeIds.includes(atlasNodeId));
}

/**
 * Lazy-loads full scenario definitions so only the active scenario payload is parsed.
 */
export async function loadScenario(scenarioId: string): Promise<FlowScenario | null> {
  if (!SUMMARY_MAP.has(scenarioId)) return null;
  const cached = LOADED_CACHE.get(scenarioId);
  if (cached) return cached;

  let loaded: FlowScenario | null = null;
  switch (scenarioId) {
    case 'keyboard-to-app':
      loaded = (await import('./keyboard-to-app')).KEYBOARD_TO_APP_SCENARIO;
      break;
    case 'browser-to-website':
      loaded = (await import('./browser-to-website')).BROWSER_TO_WEBSITE_SCENARIO;
      break;
    case 'app-to-database':
      loaded = (await import('./app-to-database')).APP_TO_DATABASE_SCENARIO;
      break;
    case 'ai-inference':
      loaded = (await import('./ai-inference')).AI_INFERENCE_SCENARIO;
      break;
    case 'gpu-compute':
      loaded = (await import('./gpu-compute')).GPU_COMPUTE_SCENARIO;
      break;
    case 'cloud-app':
      loaded = (await import('./cloud-app')).CLOUD_APP_SCENARIO;
      break;
    default:
      return null;
  }

  LOADED_CACHE.set(scenarioId, loaded);
  return loaded;
}

export interface ObservatorySearchResult {
  kind: 'scenario' | 'protocol' | 'component';
  id: string;
  label: string;
  subtitle: string;
  scenarioId?: string;
  nodeId?: string;
  protocolId?: string;
}

export function searchObservatory(
  query: string,
  activeScenario: FlowScenario | null,
): ObservatorySearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: ObservatorySearchResult[] = [];

  for (const s of SCENARIO_SUMMARIES) {
    const hay = `${s.title} ${s.question} ${s.code} ${s.domainTags.join(' ')} ${s.relatedAtlasNodeIds.join(' ')}`.toLowerCase();
    if (hay.includes(q)) {
      results.push({
        kind: 'scenario',
        id: `scn:${s.id}`,
        label: s.title,
        subtitle: `${s.code} · ${s.stepCount} steps`,
        scenarioId: s.id,
      });
    }
  }

  for (const p of PROTOCOL_RECORDS) {
    const hay = `${p.name} ${p.shortName} ${p.purpose} ${p.layerContext} ${p.category} ${p.keyMechanisms.join(' ')}`.toLowerCase();
    if (hay.includes(q)) {
      results.push({
        kind: 'protocol',
        id: `proto:${p.id}`,
        label: p.name,
        subtitle: p.layerContext,
        protocolId: p.id,
      });
    }
  }

  if (activeScenario) {
    for (const node of activeScenario.nodes) {
      const hay = `${node.label} ${node.technology} ${node.component} ${node.layer} ${node.protocolOrInterface} ${node.input} ${node.output}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          kind: 'component',
          id: `comp:${activeScenario.id}:${node.id}`,
          label: node.label,
          subtitle: `${activeScenario.shortTitle} · ${node.layer}`,
          scenarioId: activeScenario.id,
          nodeId: node.id,
        });
      }
    }
  }

  return results.slice(0, 24);
}
