export const DOMAIN_IDS = [
  'hardware',
  'os',
  'software',
  'ai',
  'networking',
  'databases',
  'robotics',
  'cloud',
] as const;

export type DomainId = (typeof DOMAIN_IDS)[number];

export interface DomainMeta {
  id: DomainId;
  label: string;
  shortLabel: string;
  description: string;
  /** Restrained instrument accent hex tuned for graphite backgrounds */
  color: string;
  /** Subtle tinted fill for nodes and active domain controls */
  surfaceTint: string;
  /** High-contrast border hex when highlighted */
  borderColor: string;
  /** Column index in the deterministic 2D atlas layout */
  columnOrder: number;
}

export const DOMAINS: Record<DomainId, DomainMeta> = {
  hardware: {
    id: 'hardware',
    label: 'Hardware and electronics',
    shortLabel: 'Hardware',
    description: 'Silicon primitives, processors, accelerators, memory, and interconnects.',
    color: '#d99b38',
    surfaceTint: 'rgba(217, 155, 56, 0.11)',
    borderColor: '#b87f24',
    columnOrder: 0,
  },
  os: {
    id: 'os',
    label: 'Operating systems',
    shortLabel: 'OS',
    description: 'Bootstrapping, kernels, hardware abstraction, scheduling, and drivers.',
    color: '#6b9ac4',
    surfaceTint: 'rgba(107, 154, 196, 0.11)',
    borderColor: '#4e79a1',
    columnOrder: 1,
  },
  software: {
    id: 'software',
    label: 'Software and programming languages',
    shortLabel: 'Software',
    description: 'Languages, compilers, virtual machines, runtimes, and developer tooling.',
    color: '#4ea898',
    surfaceTint: 'rgba(78, 168, 152, 0.11)',
    borderColor: '#398074',
    columnOrder: 2,
  },
  ai: {
    id: 'ai',
    label: 'AI and machine learning',
    shortLabel: 'AI & ML',
    description: 'Neural architectures, parallel compute kernels, training, and inference.',
    color: '#9b87d6',
    surfaceTint: 'rgba(155, 135, 214, 0.11)',
    borderColor: '#7b68b3',
    columnOrder: 3,
  },
  databases: {
    id: 'databases',
    label: 'Databases and storage',
    shortLabel: 'Databases',
    description: 'Storage engines, indexing structures, durability logs, and query engines.',
    color: '#c49d5a',
    surfaceTint: 'rgba(196, 157, 90, 0.11)',
    borderColor: '#9e7d43',
    columnOrder: 4,
  },
  networking: {
    id: 'networking',
    label: 'Networking and distributed systems',
    shortLabel: 'Networking',
    description: 'Protocols, transport security, service routing, and fault-tolerant consensus.',
    color: '#4fa8b8',
    surfaceTint: 'rgba(79, 168, 184, 0.11)',
    borderColor: '#39818f',
    columnOrder: 5,
  },
  cloud: {
    id: 'cloud',
    label: 'Cloud infrastructure',
    shortLabel: 'Cloud',
    description: 'Virtualization, containers, cluster orchestration, and infrastructure tooling.',
    color: '#889cb8',
    surfaceTint: 'rgba(136, 156, 184, 0.11)',
    borderColor: '#677a94',
    columnOrder: 6,
  },
  robotics: {
    id: 'robotics',
    label: 'Robotics and embedded systems',
    shortLabel: 'Robotics',
    description: 'Embedded processors, real-time control loops, sensors, and actuation.',
    color: '#cf7455',
    surfaceTint: 'rgba(207, 116, 85, 0.11)',
    borderColor: '#a6593f',
    columnOrder: 7,
  },
};

export const DOMAIN_LIST: DomainMeta[] = DOMAIN_IDS.map((id) => DOMAINS[id]);

export const RELATIONSHIP_TYPES = [
  // Core Phase 01–05 catalog relationship types (preserved verbatim for 100% compatibility)
  'implements',
  'executes_on',
  'transforms_into',
  'abstracts',
  'enables',
  'uses',
  'communicates_via',
  'orchestrates',
  'stores_with',
  'controls',
  // Extended Phase 06 semantic relationship types (optional for future catalog entries)
  'depends_on',
  'runs_on',
  'communicates_with',
  'contains',
  'extends',
  'interoperates_with',
  'alternative_to',
  'standardizes',
  'manages',
] as const;

export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export interface RelationshipMeta {
  type: RelationshipType;
  label: string;
  inverseLabel: string;
  description: string;
  /** Optional SVG dasharray for non-hue-only visual distinction */
  strokeDasharray?: string;
  /** Whether the relationship is inherently bidirectional */
  isBidirectional?: boolean;
  /** Visual rendering category for the Relationship Explorer legend */
  renderStyle:
    | 'depends'
    | 'bidirectional'
    | 'implements'
    | 'alternative'
    | 'hierarchical'
    | 'layered'
    | 'standard';
  /** Relative semantic specificity weight used when ranking multiple valid paths (0..1) */
  semanticWeight: number;
}

export const RELATIONSHIPS: Record<RelationshipType, RelationshipMeta> = {
  implements: {
    type: 'implements',
    label: 'implements',
    inverseLabel: 'implemented by',
    description: 'Realizes a specification, architecture, or formal protocol in hardware or software.',
    renderStyle: 'implements',
    semanticWeight: 1.0,
  },
  executes_on: {
    type: 'executes_on',
    label: 'executes on',
    inverseLabel: 'hosts execution of',
    description: 'Runs instructions or processes directly atop a target substrate or runtime.',
    strokeDasharray: '7 3',
    renderStyle: 'layered',
    semanticWeight: 0.96,
  },
  transforms_into: {
    type: 'transforms_into',
    label: 'transforms into',
    inverseLabel: 'produced from',
    description: 'Translates or lowers one representation of code or data into another.',
    strokeDasharray: '2 3',
    renderStyle: 'depends',
    semanticWeight: 0.94,
  },
  abstracts: {
    type: 'abstracts',
    label: 'abstracts',
    inverseLabel: 'abstracted by',
    description: 'Provides a simplified, uniform interface over lower-level details.',
    strokeDasharray: '10 3',
    renderStyle: 'layered',
    semanticWeight: 0.92,
  },
  enables: {
    type: 'enables',
    label: 'enables',
    inverseLabel: 'enabled by',
    description: 'Supplies the physical, mathematical, or architectural capability required by another concept.',
    strokeDasharray: '4 2 1 2',
    renderStyle: 'depends',
    semanticWeight: 0.9,
  },
  uses: {
    type: 'uses',
    label: 'uses',
    inverseLabel: 'used by',
    description: 'Incorporates or calls another technology as an internal building block.',
    renderStyle: 'depends',
    semanticWeight: 0.88,
  },
  communicates_via: {
    type: 'communicates_via',
    label: 'communicates via',
    inverseLabel: 'carries traffic for',
    description: 'Exchanges messages, packets, or signals using a defined bus or protocol.',
    strokeDasharray: '9 3 2 3',
    isBidirectional: true,
    renderStyle: 'bidirectional',
    semanticWeight: 0.91,
  },
  orchestrates: {
    type: 'orchestrates',
    label: 'orchestrates',
    inverseLabel: 'orchestrated by',
    description: 'Schedules, configures, or coordinates the lifecycle of lower-level components.',
    strokeDasharray: '12 3 3 3',
    renderStyle: 'hierarchical',
    semanticWeight: 0.93,
  },
  stores_with: {
    type: 'stores_with',
    label: 'stores with',
    inverseLabel: 'persists data for',
    description: 'Persists, indexes, or retrieves durable state through a storage component.',
    strokeDasharray: '5 2',
    renderStyle: 'depends',
    semanticWeight: 0.91,
  },
  controls: {
    type: 'controls',
    label: 'controls',
    inverseLabel: 'controlled by',
    description: 'Issues commands or closed-loop signals that govern physical or system behavior.',
    strokeDasharray: '3 2 3 5',
    renderStyle: 'hierarchical',
    semanticWeight: 0.95,
  },
  depends_on: {
    type: 'depends_on',
    label: 'depends on',
    inverseLabel: 'required by',
    description: 'Requires another technology, runtime, or specification to function properly.',
    renderStyle: 'depends',
    semanticWeight: 0.95,
  },
  runs_on: {
    type: 'runs_on',
    label: 'runs on',
    inverseLabel: 'runs',
    description: 'Executes directly within or atop a specific hardware or software layer.',
    strokeDasharray: '7 3',
    renderStyle: 'layered',
    semanticWeight: 0.96,
  },
  communicates_with: {
    type: 'communicates_with',
    label: 'communicates with',
    inverseLabel: 'communicates with',
    description: 'Exchanges structured messages or signals bidirectionally with another component.',
    strokeDasharray: '9 3 2 3',
    isBidirectional: true,
    renderStyle: 'bidirectional',
    semanticWeight: 0.9,
  },
  contains: {
    type: 'contains',
    label: 'contains',
    inverseLabel: 'contained by',
    description: 'Structurally encapsulates or composes another component within its boundary.',
    strokeDasharray: '12 3 3 3',
    renderStyle: 'hierarchical',
    semanticWeight: 0.93,
  },
  extends: {
    type: 'extends',
    label: 'extends',
    inverseLabel: 'extended by',
    description: 'Builds additional capabilities or interfaces onto an existing foundation.',
    strokeDasharray: '6 2',
    renderStyle: 'implements',
    semanticWeight: 0.9,
  },
  interoperates_with: {
    type: 'interoperates_with',
    label: 'interoperates with',
    inverseLabel: 'interoperates with',
    description: 'Exchanges compatible data or commands across distinct implementations.',
    strokeDasharray: '8 3',
    isBidirectional: true,
    renderStyle: 'bidirectional',
    semanticWeight: 0.87,
  },
  alternative_to: {
    type: 'alternative_to',
    label: 'alternative to',
    inverseLabel: 'alternative to',
    description: 'Addresses a similar architectural role without implying drop-in interchangeability.',
    strokeDasharray: '4 4',
    isBidirectional: true,
    renderStyle: 'alternative',
    semanticWeight: 0.65,
  },
  standardizes: {
    type: 'standardizes',
    label: 'standardizes',
    inverseLabel: 'standardized by',
    description: 'Defines a formal convention or interoperability contract for other systems.',
    strokeDasharray: '10 2 2 2',
    renderStyle: 'standard',
    semanticWeight: 0.94,
  },
  manages: {
    type: 'manages',
    label: 'manages',
    inverseLabel: 'managed by',
    description: 'Allocates resources, schedules execution, or administers operational state.',
    strokeDasharray: '10 3',
    renderStyle: 'hierarchical',
    semanticWeight: 0.92,
  },
};

export interface SourceLink {
  label: string;
  url: string;
  publisher: string;
}

export interface TechNode {
  id: string;
  name: string;
  aliases: string[];
  domain: DomainId;
  /** Conceptual stack depth: 0 (physical/foundational) to 5 (high-level systems) */
  layer: number;
  summary: string;
  sources: SourceLink[];
}

export type VerificationStatus = 'verified' | 'curated' | 'unverified';

export interface TechEdge {
  id: string;
  source: string;
  target: string;
  type: RelationshipType;
  explanation: string;
  /** Optional Phase 06 metadata — existing catalog edges remain fully valid without these */
  directionality?: 'directed' | 'bidirectional';
  applicability?: string;
  reference?: SourceLink;
  verificationStatus?: VerificationStatus;
}

export interface TechCatalog {
  schemaVersion: string;
  catalogVersion: string;
  title: string;
  description: string;
  nodes: TechNode[];
  edges: TechEdge[];
}

export interface PositionedNode {
  node: TechNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DomainBand {
  domain: DomainMeta;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphLayoutResult {
  nodes: PositionedNode[];
  bands: DomainBand[];
  width: number;
  height: number;
}

export type PathTraversalMode = 'directed' | 'undirected';

export interface PathStep {
  from: TechNode;
  to: TechNode;
  edge: TechEdge;
  /** Whether the traversal moved along edge.source -> edge.target or in reverse */
  direction: 'forward' | 'reverse';
}

export interface PathResult {
  found: boolean;
  startId: string;
  targetId: string;
  mode: PathTraversalMode;
  nodeIds: string[];
  edgeIds: string[];
  steps: PathStep[];
  reason?: string;
  /** True when directed search failed, but an undirected path does exist */
  undirectedAlternativeExists?: boolean;
}

export interface UserPreferences {
  showMinimap: boolean;
  showEdgeLabels: boolean;
  pathMode: PathTraversalMode;
  activeDomains: DomainId[];
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  lastSelectedNodeId: string | null;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  showMinimap: true,
  showEdgeLabels: false,
  pathMode: 'directed',
  activeDomains: [...DOMAIN_IDS],
  leftPanelOpen: true,
  rightPanelOpen: true,
  lastSelectedNodeId: 'cpu',
};
