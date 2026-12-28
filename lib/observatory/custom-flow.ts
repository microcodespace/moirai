import { DOMAINS, RELATIONSHIPS, findShortestPath, type TechCatalog } from '@/lib/graph';
import type { FlowEdge, FlowEdgeKind, FlowLayer, FlowNode, FlowScenario, FlowStep } from './types';

function domainToLayer(domain: string): FlowLayer {
  switch (domain) {
    case 'hardware':
      return 'hardware';
    case 'os':
      return 'os';
    case 'networking':
      return 'network';
    case 'databases':
      return 'storage';
    case 'cloud':
      return 'cloud';
    case 'ai':
      return 'runtime';
    case 'robotics':
      return 'physical';
    default:
      return 'application';
  }
}

function relationToEdgeKind(type: string): FlowEdgeKind {
  switch (type) {
    case 'runs_on':
    case 'implemented_with':
      return 'dependency';
    case 'communicates_with':
      return 'network_comm';
    case 'controls':
      return 'control_flow';
    case 'stores_in':
      return 'storage_op';
    default:
      return 'data_flow';
  }
}

export interface CustomFlowResult {
  found: boolean;
  scenario: FlowScenario | null;
  modeUsed: 'directed' | 'undirected' | null;
  reason: string;
}

/**
 * Constructs a truthful custom flow ONLY when the MOIRAI catalog graph contains
 * a documented path between sourceId and destinationId. Never invents edges.
 */
export function buildCustomFlowFromCatalog(
  catalog: TechCatalog,
  sourceId: string,
  destinationId: string,
  mode: 'directed' | 'undirected' = 'directed',
): CustomFlowResult {
  const sourceNode = catalog.nodes.find((n) => n.id === sourceId);
  const targetNode = catalog.nodes.find((n) => n.id === destinationId);

  if (!sourceNode || !targetNode) {
    return {
      found: false,
      scenario: null,
      modeUsed: null,
      reason: 'Select two valid catalog technologies to construct a documented flow.',
    };
  }

  if (sourceId === destinationId) {
    return {
      found: false,
      scenario: null,
      modeUsed: null,
      reason: 'Choose two distinct technologies to inspect a transition path between them.',
    };
  }

  const path = findShortestPath(catalog, sourceId, destinationId, mode);
  if (!path.found || path.steps.length === 0) {
    const undirectedCheck =
      mode === 'directed'
        ? findShortestPath(catalog, sourceId, destinationId, 'undirected')
        : null;
    const extra =
      undirectedCheck && undirectedCheck.found
        ? ' An undirected structural connection exists across catalog relationships — switch mode to Undirected to inspect it.'
        : ' No documented path exists in the MOIRAI catalog between these two technologies.';
    return {
      found: false,
      scenario: null,
      modeUsed: null,
      reason: `${path.reason ?? 'No documented path found.'}${extra}`,
    };
  }

  const orderedNodes = [path.steps[0].from, ...path.steps.map((s) => s.to)];
  const flowNodes: FlowNode[] = orderedNodes.map((n, idx) => ({
    id: `custom-${n.id}`,
    label: n.name,
    technology: DOMAINS[n.domain].label,
    component: n.name,
    responsibility: n.summary,
    input: idx === 0 ? 'Starting technology in custom catalog trace' : `Connected from ${orderedNodes[idx - 1].name}`,
    output: idx === orderedNodes.length - 1 ? 'Selected destination technology' : `Connects toward ${orderedNodes[idx + 1].name}`,
    protocolOrInterface: `Catalog Layer ${n.layer} (${DOMAINS[n.domain].shortLabel})`,
    layer: domainToLayer(n.domain),
    shape: idx === 0 || idx === orderedNodes.length - 1 ? 'endpoint' : 'software',
    atlasNodeId: n.id,
    relatedAtlasNodeIds: [n.id],
    stageIndex: idx,
    subsystem: DOMAINS[n.domain].shortLabel,
  }));

  const flowEdges: FlowEdge[] = path.steps.map((step, idx) => {
    const relMeta = RELATIONSHIPS[step.edge.type];
    return {
      id: `custom-e-${idx}`,
      from: `custom-${step.from.id}`,
      to: `custom-${step.to.id}`,
      kind: relationToEdgeKind(step.edge.type),
      label: step.direction === 'forward' ? relMeta.label : relMeta.inverseLabel,
      direction: step.direction === 'forward' ? 'unidirectional' : 'bidirectional',
      mechanism: `Documented catalog relationship (${relMeta.label})`,
      signalType: `${step.direction === 'forward' ? 'Forward' : 'Reverse'} catalog link`,
      protocolIds: [],
      conditions: 'Derived directly from MOIRAI catalog relationships (structural graph, not live wire capture).',
      explanation: step.edge.explanation,
      messageIds: [],
      references: step.to.sources.slice(0, 1),
    };
  });

  const flowSteps: FlowStep[] = path.steps.map((step, idx) => ({
    id: `custom-s-${idx}`,
    stepNumber: idx + 1,
    title: `${step.from.name} → ${step.to.name}`,
    operation: `${step.from.name} (${step.direction === 'forward' ? RELATIONSHIPS[step.edge.type].label : RELATIONSHIPS[step.edge.type].inverseLabel}) ${step.to.name}`,
    activeNodeIds: [`custom-${step.from.id}`, `custom-${step.to.id}`],
    activeEdgeIds: [`custom-e-${idx}`],
    inputState: step.from.name,
    outputState: step.to.name,
    protocolIds: [],
    explanation: step.edge.explanation,
    references: step.to.sources.slice(0, 1),
  }));

  const scenario: FlowScenario = {
    id: `custom-${sourceId}-${destinationId}-${mode}`,
    code: 'CUSTOM',
    title: `${sourceNode.name} → ${targetNode.name}`,
    shortTitle: `${sourceNode.name} → ${targetNode.name}`,
    question: `How does the MOIRAI catalog connect ${sourceNode.name} and ${targetNode.name}?`,
    summary: `Documented ${mode} ${path.steps.length}-hop relationship chain derived directly from data/catalog.json. Note: catalog links describe structural/architectural relationships rather than a single protocol wire trace.`,
    caveat:
      'Generated strictly from documented catalog relationships — no edges have been invented. Structural dependencies do not imply identical runtime packet flows.',
    domainTags: Array.from(new Set(orderedNodes.map((n) => n.domain))),
    sourceNodeId: flowNodes[0].id,
    destinationNodeId: flowNodes[flowNodes.length - 1].id,
    nodes: flowNodes,
    edges: flowEdges,
    steps: flowSteps,
    references: [...sourceNode.sources.slice(0, 1), ...targetNode.sources.slice(0, 1)],
    searchKeywords: orderedNodes.map((n) => n.name.toLowerCase()),
  };

  return {
    found: true,
    scenario,
    modeUsed: mode,
    reason: `Documented ${mode} path found (${path.steps.length} ${path.steps.length === 1 ? 'hop' : 'hops'}).`,
  };
}
