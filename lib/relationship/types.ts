import type {
  RelationshipType,
  SourceLink,
  TechEdge,
  TechNode,
  VerificationStatus,
} from '../graph/types';

export type RelationshipMode =
  | 'direct'
  | 'path'
  | 'dependencies'
  | 'shared'
  | 'alternatives'
  | 'universe';

export type ExplorerViewMode = 'spatial' | 'diagram';
export type CameraProjection = 'perspective' | 'orthographic';
export type InspectionTab = 'overview' | 'path' | 'technical' | 'compare';

export interface RelationshipRecord {
  id: string;
  source: string;
  target: string;
  type: RelationshipType;
  directionality: 'directed' | 'bidirectional';
  explanation: string;
  applicability: string;
  verificationStatus: VerificationStatus;
  reference: SourceLink | null;
  sourceNode: TechNode;
  targetNode: TechNode;
}

export interface RankedPathStep {
  from: TechNode;
  to: TechNode;
  record: RelationshipRecord;
  direction: 'forward' | 'reverse';
}

export interface RankedPath {
  id: string;
  nodeIds: string[];
  edgeIds: string[];
  steps: RankedPathStep[];
  traversalKind: 'direct' | 'directed' | 'undirected';
  hopCount: number;
  intermediateCount: number;
  /** Deterministic score derived from semantic validity, directness, specificity, and length */
  score: number;
  semanticSummary: string;
}

export interface SharedNeighborEntry {
  node: TechNode;
  relationFromA: RelationshipRecord | null;
  relationFromB: RelationshipRecord | null;
  role: 'common_dependency' | 'common_consumer' | 'shared_bridge';
}

export interface SharedContextResult {
  sharedNeighbors: SharedNeighborEntry[];
  sameDomain: boolean;
  sameLayer: boolean;
  layerDelta: number;
  sharedPublishers: string[];
}

export interface AlternativeCandidate {
  node: TechNode;
  basis: 'explicit_edge' | 'domain_and_layer_peer';
  note: string;
  explicitEdge?: RelationshipRecord;
}

export interface DependencyChain {
  upstream: Array<{ node: TechNode; depth: number; via: RelationshipRecord }>;
  downstream: Array<{ node: TechNode; depth: number; via: RelationshipRecord }>;
}

export interface ComparisonRow {
  property: string;
  valueA: string;
  valueB: string;
  documentedA: boolean;
  documentedB: boolean;
}

export type RelationshipStatus =
  | 'invalid'
  | 'self'
  | 'direct'
  | 'indirect_directed'
  | 'indirect_undirected'
  | 'none';

export interface RelationshipAnalysis {
  status: RelationshipStatus;
  endpointA: TechNode | null;
  endpointB: TechNode | null;
  directRelations: RelationshipRecord[];
  paths: RankedPath[];
  dependenciesA: DependencyChain;
  dependenciesB: DependencyChain;
  sharedContext: SharedContextResult;
  alternatives: AlternativeCandidate[];
  comparisonRows: ComparisonRow[];
  relatedWhenNone: {
    aroundA: TechNode[];
    aroundB: TechNode[];
  };
  message: string;
}

export interface RelationshipLayoutNode {
  node: TechNode;
  layerGroup: 'endpointA' | 'endpointB' | 'intermediate' | 'context';
  pos3d: { x: number; y: number; z: number };
  pos2d: { x: number; y: number };
  radius: number;
}

export interface RelationshipLayoutEdge {
  record: RelationshipRecord;
  category: 'active_path' | 'direct' | 'dependency' | 'shared' | 'alternative' | 'context';
  direction: 'forward' | 'reverse' | 'bidirectional';
  stepNumber?: number;
  parallelOffset: number;
}

export interface RelationshipLayoutResult {
  nodes: RelationshipLayoutNode[];
  edges: RelationshipLayoutEdge[];
  nodeMap: Map<string, RelationshipLayoutNode>;
  bounds2d: { width: number; height: number };
}

export interface RelationshipWorkspacePrefs {
  endpointA: string;
  endpointB: string;
  mode: RelationshipMode;
  selectedPathIndex: number;
  showContextLayer: boolean;
  inspectorOpen: boolean;
  viewMode: ExplorerViewMode;
  projection: CameraProjection;
}

export const NO_DOCUMENTED_RELATIONSHIP_MESSAGE =
  'No documented relationship in the current atlas.';

export interface GraphAdapter {
  nodes: TechNode[];
  nodeMap: Map<string, TechNode>;
  records: RelationshipRecord[];
  outgoing: Map<string, RelationshipRecord[]>;
  incoming: Map<string, RelationshipRecord[]>;
  rawEdges: TechEdge[];
  catalogVersion: string;
}
