export type ArchitectureKind = 'hardware' | 'software';

export type ArchitectureViewMode = 'exploded' | 'assembled' | 'flow';

export type ArchitectureRendererMode = 'spatial' | 'diagram';

export type ArchitectureConnectionKind =
  | 'containment'
  | 'communication'
  | 'dependency'
  | 'data_flow'
  | 'control_flow';

export interface ArchitectureSource {
  label: string;
  url: string;
  publisher: string;
}

export interface ImplementationScope {
  kind: 'representative';
  summary: string;
  /** Explicitly notes what is architecture-general vs. vendor/implementation-specific */
  variesByImplementation: string[];
  disclaimer: string;
}

export interface ArchitectureLayer {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  /** Visual vertical stacking order: 0 (bottom / foundation) to N (top / interface) */
  order: number;
  /** Muted graphite/instrument accent color tuned for dark surfaces */
  accentColor: string;
  /** Whether this layer represents a logical boundary rather than physical hardware */
  isBoundary?: boolean;
}

export interface ArchitectureComponent {
  id: string;
  name: string;
  category: string;
  layerId: string;
  /** Optional parent component ID for nested inspection (e.g. CPU -> Cache Hierarchy -> L1 Cache) */
  parentId?: string;
  purpose: string;
  inputs: string[];
  outputs: string[];
  responsibilities: string[];
  constraints: string[];
  implementationNotes?: string;
  /** Related node IDs present in data/catalog.json */
  relatedAtlasNodeIds: string[];
  sources: ArchitectureSource[];
  /** Relative grid placement within its layer for deterministic layout */
  slot: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
  };
}

export interface ArchitectureConnection {
  id: string;
  from: string;
  to: string;
  kind: ArchitectureConnectionKind;
  label: string;
  description: string;
  bidirectional?: boolean;
}

export interface WalkthroughStep {
  id: string;
  title: string;
  description: string;
  activeComponentIds: string[];
  activeConnectionIds: string[];
  detailNote?: string;
}

export interface OperationWalkthrough {
  id: string;
  title: string;
  summary: string;
  caveat: string;
  steps: WalkthroughStep[];
}

export interface ArchitectureModel {
  id: string;
  parentAtlasNodeId: string;
  title: string;
  subtitle: string;
  kind: ArchitectureKind;
  summary: string;
  scope: ImplementationScope;
  layers: ArchitectureLayer[];
  components: ArchitectureComponent[];
  connections: ArchitectureConnection[];
  walkthroughs: OperationWalkthrough[];
  sources: ArchitectureSource[];
}

export interface ArchitectureModelSummary {
  id: string;
  parentAtlasNodeId: string;
  title: string;
  kind: ArchitectureKind;
  componentCount: number;
  layerCount: number;
  walkthroughCount: number;
}

export interface ArchitectureValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface ArchitectureValidationResult {
  valid: boolean;
  issues: ArchitectureValidationIssue[];
}

export interface ArchitecturePrefs {
  selectedModelNodeId: string;
  selectedComponentId: string | null;
  scopeComponentId: string | null;
  viewMode: ArchitectureViewMode;
  rendererMode: ArchitectureRendererMode;
  dissectionDepth: number;
  visibleLayerIds: Record<string, string[]>;
  walkthroughStepByModel: Record<string, number>;
  inspectorOpen: boolean;
}

export interface PositionedArchitectureLayer {
  layer: ArchitectureLayer;
  y: number;
  thickness: number;
  width: number;
  depth: number;
  y2d: number;
  height2d: number;
}

export interface PositionedArchitectureComponent {
  component: ArchitectureComponent;
  pos3d: { x: number; y: number; z: number };
  size3d: { w: number; h: number; d: number };
  pos2d: { x: number; y: number };
  size2d: { w: number; h: number };
  hasChildren: boolean;
  childCount: number;
}

export interface ArchitectureLayoutResult {
  layers: PositionedArchitectureLayer[];
  components: PositionedArchitectureComponent[];
  componentMap: Map<string, PositionedArchitectureComponent>;
  bounds2d: { width: number; height: number };
}

export const CONNECTION_KIND_META: Record<
  ArchitectureConnectionKind,
  { label: string; dasharray?: string; description: string }
> = {
  containment: {
    label: 'Containment',
    dasharray: '2 3',
    description: 'Structural parent-child grouping or boundary ownership.',
  },
  communication: {
    label: 'Communication',
    dasharray: '8 3 2 3',
    description: 'Structured message, signal, or bus exchange between components.',
  },
  dependency: {
    label: 'Dependency',
    dasharray: '6 3',
    description: 'Functional reliance on another component contract or resource.',
  },
  data_flow: {
    label: 'Data flow',
    description: 'Movement of instructions, operands, pages, or query rows.',
  },
  control_flow: {
    label: 'Control flow',
    dasharray: '10 3',
    description: 'Scheduling, dispatch, branch, or privilege-transfer control.',
  },
};
