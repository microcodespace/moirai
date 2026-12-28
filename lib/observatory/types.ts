export type FlowEdgeKind =
  | 'control_flow'
  | 'data_flow'
  | 'hardware_comm'
  | 'network_comm'
  | 'storage_op'
  | 'dependency';

export type FlowNodeShape =
  | 'endpoint'
  | 'hardware'
  | 'software'
  | 'network'
  | 'storage'
  | 'boundary';

export type FlowLayer =
  | 'physical'
  | 'hardware'
  | 'os'
  | 'network'
  | 'transport'
  | 'security'
  | 'runtime'
  | 'application'
  | 'storage'
  | 'cloud';

export type ProtocolCategory =
  | 'link_local'
  | 'internet_transport'
  | 'application_web'
  | 'security_naming'
  | 'hardware_storage'
  | 'messaging_rpc';

export type ObservatoryViewMode = 'flow' | 'spatial';

export type ObservatoryLeftTab = 'scenarios' | 'search' | 'custom';

export type ObservatoryRightTab = 'inspector' | 'protocols' | 'packet';

export interface DocRef {
  label: string;
  url: string;
  publisher: string;
}

export interface ProtocolRecord {
  id: string;
  name: string;
  shortName: string;
  category: ProtocolCategory;
  /** Honest operating context — avoids forcing cross-layer protocols into rigid OSI boxes */
  layerContext: string;
  osiNote?: string;
  purpose: string;
  communicationModel: string;
  keyMechanisms: string[];
  relatedProtocolIds: string[];
  typicalUseCases: string[];
  limitations: string[];
  standards: DocRef[];
  atlasNodeId?: string;
}

export interface MessageField {
  id: string;
  name: string;
  sizeLabel: string;
  exampleValue: string;
  purpose: string;
  visibility: 'visible_metadata' | 'encrypted_payload' | 'local_unencrypted' | 'handshake_control';
  notes?: string;
}

export interface MessageStructure {
  id: string;
  title: string;
  shortTitle: string;
  protocolId: string;
  summary: string;
  conceptualLabel: string;
  encryptedOnWire: boolean;
  encryptionNote?: string;
  layerContext: string;
  fields: MessageField[];
  references: DocRef[];
}

export interface FlowSubComponent {
  id: string;
  name: string;
  responsibility: string;
  input: string;
  output: string;
  protocolOrInterface: string;
}

export interface FlowNode {
  id: string;
  label: string;
  technology: string;
  component: string;
  responsibility: string;
  input: string;
  output: string;
  protocolOrInterface: string;
  layer: FlowLayer;
  shape: FlowNodeShape;
  /** Optional catalog node ID from data/catalog.json */
  atlasNodeId?: string;
  relatedAtlasNodeIds: string[];
  /** Optional internal expandable sub-components */
  subComponents?: FlowSubComponent[];
  /** Ordering hint along the primary pipeline (0..N) */
  stageIndex: number;
  /** Vertical lane offset for branching paths (-1, 0, +1) */
  laneOffset?: number;
  /** Optional protocol variant applicability */
  variants?: string[];
  subsystem?: string;
  notes?: string;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  kind: FlowEdgeKind;
  label: string;
  direction: 'unidirectional' | 'bidirectional';
  mechanism: string;
  signalType: string;
  protocolIds: string[];
  interfaceLabel?: string;
  conditions: string;
  explanation: string;
  encryptedPayload?: boolean;
  messageIds: string[];
  references: DocRef[];
  /** If specified, edge only appears for these scenario variants */
  variants?: string[];
}

export interface FlowStep {
  id: string;
  stepNumber: number;
  title: string;
  operation: string;
  activeNodeIds: string[];
  activeEdgeIds: string[];
  inputState: string;
  outputState: string;
  protocolIds: string[];
  explanation: string;
  messageId?: string;
  references: DocRef[];
  /** Optional variant override (when omitted, applies to all variants) */
  variants?: string[];
  variantNotes?: Record<string, string>;
}

export interface ScenarioVariant {
  id: string;
  label: string;
  description: string;
}

export interface FlowScenario {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  question: string;
  summary: string;
  caveat: string;
  domainTags: string[];
  sourceNodeId: string;
  destinationNodeId: string;
  variants?: ScenarioVariant[];
  defaultVariant?: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
  steps: FlowStep[];
  references: DocRef[];
  searchKeywords: string[];
}

export interface FlowScenarioSummary {
  id: string;
  code: string;
  title: string;
  shortTitle: string;
  question: string;
  domainTags: string[];
  nodeCount: number;
  stepCount: number;
  relatedAtlasNodeIds: string[];
  hasVariants: boolean;
}

export interface FlowValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface FlowValidationResult {
  valid: boolean;
  issues: FlowValidationIssue[];
}

export interface ObservatoryPrefs {
  scenarioId: string;
  variantId: string | null;
  stepIndex: number;
  viewMode: ObservatoryViewMode;
  playbackSpeed: number;
  leftOpen: boolean;
  rightOpen: boolean;
  timelineOpen: boolean;
}

export interface PositionedFlowNode {
  node: FlowNode;
  x2d: number;
  y2d: number;
  w2d: number;
  h2d: number;
  x3d: number;
  y3d: number;
  z3d: number;
}

export interface FlowLayoutResult {
  nodes: PositionedFlowNode[];
  nodeMap: Map<string, PositionedFlowNode>;
  bounds2d: { width: number; height: number };
  layerBands: Array<{
    layer: FlowLayer;
    label: string;
    y3d: number;
    accentColor: string;
  }>;
}

export const EDGE_KIND_META: Record<
  FlowEdgeKind,
  {
    label: string;
    color: string;
    dasharray?: string;
    description: string;
  }
> = {
  control_flow: {
    label: 'Control flow',
    color: '#d99b38',
    dasharray: '9 3',
    description: 'Scheduling, state transitions, commands, or privilege handoffs.',
  },
  data_flow: {
    label: 'Data flow',
    color: '#56b6c2',
    description: 'Application payloads, events, queries, tensors, or serialized responses.',
  },
  hardware_comm: {
    label: 'Hardware comm',
    color: '#9db8cf',
    dasharray: '3 2',
    description: 'Physical buses, electrical signaling, DMA rings, or controller registers.',
  },
  network_comm: {
    label: 'Network comm',
    color: '#4ea8de',
    dasharray: '7 3 2 3',
    description: 'Frames, packets, datagrams, or streams traversing network links.',
  },
  storage_op: {
    label: 'Storage op',
    color: '#88b88a',
    dasharray: '5 3',
    description: 'Page reads/writes, WAL appends, object fetches, or durable commits.',
  },
  dependency: {
    label: 'Dependency',
    color: '#8f98a6',
    dasharray: '2 4',
    description: 'Structural or runtime reliance (not active signal transfer).',
  },
};

export const FLOW_LAYER_META: Record<
  FlowLayer,
  { label: string; order: number; color: string }
> = {
  physical: { label: 'Physical / Signal', order: 0, color: '#788494' },
  hardware: { label: 'Hardware', order: 1, color: '#94a7ba' },
  os: { label: 'Operating System', order: 2, color: '#b48ead' },
  network: { label: 'Link & Network', order: 3, color: '#5899c4' },
  transport: { label: 'Transport', order: 4, color: '#4ea8de' },
  security: { label: 'Security', order: 5, color: '#d99b38' },
  runtime: { label: 'Runtime / Serving', order: 6, color: '#79b8a0' },
  storage: { label: 'Storage', order: 7, color: '#88b88a' },
  cloud: { label: 'Edge & Cloud', order: 8, color: '#7ca2c9' },
  application: { label: 'Application', order: 9, color: '#56b6c2' },
};

export const PROTOCOL_CATEGORY_META: Record<ProtocolCategory, { label: string }> = {
  link_local: { label: 'Link & Wireless' },
  internet_transport: { label: 'Internet & Transport' },
  security_naming: { label: 'Security & Naming' },
  application_web: { label: 'Application & Web' },
  hardware_storage: { label: 'Hardware & Storage Interfaces' },
  messaging_rpc: { label: 'Messaging & RPC' },
};
