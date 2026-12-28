import { hasArchitectureModel } from './registry';
import type {
  ArchitectureComponent,
  ArchitectureModel,
  ArchitecturePrefs,
  ArchitectureRendererMode,
  ArchitectureViewMode,
  OperationWalkthrough,
} from './types';

export const ARCHITECTURE_STORAGE_KEY = 'moirai.architecture.v1';

export const DEFAULT_ARCHITECTURE_PREFS: ArchitecturePrefs = {
  selectedModelNodeId: 'cpu',
  selectedComponentId: null,
  scopeComponentId: null,
  viewMode: 'exploded',
  rendererMode: 'spatial',
  dissectionDepth: 0.72,
  visibleLayerIds: {},
  walkthroughStepByModel: {},
  inspectorOpen: true,
};

const VALID_VIEW_MODES = new Set<ArchitectureViewMode>(['exploded', 'assembled', 'flow']);
const VALID_RENDERER_MODES = new Set<ArchitectureRendererMode>(['spatial', 'diagram']);

export function loadArchitecturePrefs(): ArchitecturePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_ARCHITECTURE_PREFS };
  try {
    const raw = window.localStorage.getItem(ARCHITECTURE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ARCHITECTURE_PREFS };
    const parsed = JSON.parse(raw) as Partial<ArchitecturePrefs>;

    const selectedModelNodeId =
      typeof parsed.selectedModelNodeId === 'string' &&
      hasArchitectureModel(parsed.selectedModelNodeId)
        ? parsed.selectedModelNodeId
        : DEFAULT_ARCHITECTURE_PREFS.selectedModelNodeId;

    const viewMode: ArchitectureViewMode =
      typeof parsed.viewMode === 'string' && VALID_VIEW_MODES.has(parsed.viewMode as ArchitectureViewMode)
        ? (parsed.viewMode as ArchitectureViewMode)
        : DEFAULT_ARCHITECTURE_PREFS.viewMode;

    const rendererMode: ArchitectureRendererMode =
      typeof parsed.rendererMode === 'string' &&
      VALID_RENDERER_MODES.has(parsed.rendererMode as ArchitectureRendererMode)
        ? (parsed.rendererMode as ArchitectureRendererMode)
        : DEFAULT_ARCHITECTURE_PREFS.rendererMode;

    const dissectionDepth =
      typeof parsed.dissectionDepth === 'number' && Number.isFinite(parsed.dissectionDepth)
        ? Math.max(0, Math.min(1, parsed.dissectionDepth))
        : DEFAULT_ARCHITECTURE_PREFS.dissectionDepth;

    return {
      selectedModelNodeId,
      selectedComponentId:
        typeof parsed.selectedComponentId === 'string' ? parsed.selectedComponentId : null,
      scopeComponentId:
        typeof parsed.scopeComponentId === 'string' ? parsed.scopeComponentId : null,
      viewMode,
      rendererMode,
      dissectionDepth,
      visibleLayerIds:
        parsed.visibleLayerIds && typeof parsed.visibleLayerIds === 'object'
          ? parsed.visibleLayerIds
          : {},
      walkthroughStepByModel:
        parsed.walkthroughStepByModel && typeof parsed.walkthroughStepByModel === 'object'
          ? parsed.walkthroughStepByModel
          : {},
      inspectorOpen: typeof parsed.inspectorOpen === 'boolean' ? parsed.inspectorOpen : true,
    };
  } catch {
    return { ...DEFAULT_ARCHITECTURE_PREFS };
  }
}

export function saveArchitecturePrefs(prefs: ArchitecturePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ARCHITECTURE_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

/**
 * Sanitizes internal returnTo query parameters so return links can only target local app routes.
 */
export function sanitizeReturnPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  return trimmed;
}

/**
 * Builds an ordered breadcrumb chain from the root architecture model down to the active component/scope.
 */
export function buildBreadcrumbTrail(
  model: ArchitectureModel,
  scopeComponentId: string | null,
): Array<{ id: string | null; label: string }> {
  const trail: Array<{ id: string | null; label: string }> = [
    { id: null, label: model.title },
  ];
  if (!scopeComponentId) return trail;

  const byId = new Map<string, ArchitectureComponent>();
  for (const c of model.components) byId.set(c.id, c);

  const chain: ArchitectureComponent[] = [];
  const seen = new Set<string>();
  let curr = byId.get(scopeComponentId);
  while (curr && !seen.has(curr.id)) {
    seen.add(curr.id);
    chain.push(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }

  chain.reverse();
  for (const node of chain) {
    trail.push({ id: node.id, label: node.name });
  }
  return trail;
}

export function clampWalkthroughStep(
  walkthrough: OperationWalkthrough | null | undefined,
  index: number,
): number {
  if (!walkthrough || walkthrough.steps.length === 0) return 0;
  return Math.max(0, Math.min(walkthrough.steps.length - 1, Math.floor(index)));
}

export function stepWalkthroughNext(
  walkthrough: OperationWalkthrough | null | undefined,
  index: number,
): number {
  return clampWalkthroughStep(walkthrough, index + 1);
}

export function stepWalkthroughPrev(
  walkthrough: OperationWalkthrough | null | undefined,
  index: number,
): number {
  return clampWalkthroughStep(walkthrough, index - 1);
}

export function parseArchitectureParams(searchParams: { get: (k: string) => string | null }) {
  const node = searchParams.get('node');
  const component = searchParams.get('component');
  const scope = searchParams.get('scope');
  const view = searchParams.get('view');
  const returnTo = sanitizeReturnPath(searchParams.get('returnTo'), '');

  return {
    nodeId: node ? node.trim() : null,
    componentId: component ? component.trim() : null,
    scopeId: scope ? scope.trim() : null,
    viewMode:
      view && VALID_VIEW_MODES.has(view as ArchitectureViewMode)
        ? (view as ArchitectureViewMode)
        : null,
    returnTo: returnTo || null,
  };
}

export function buildArchitectureUrl(
  atlasNodeId: string,
  options?: {
    componentId?: string | null;
    scopeId?: string | null;
    viewMode?: ArchitectureViewMode;
    returnTo?: string | null;
  },
): string {
  const params = new URLSearchParams();
  params.set('node', atlasNodeId);
  if (options?.componentId) params.set('component', options.componentId);
  if (options?.scopeId) params.set('scope', options.scopeId);
  if (options?.viewMode) params.set('view', options.viewMode);
  if (options?.returnTo) params.set('returnTo', sanitizeReturnPath(options.returnTo));
  return `/architecture?${params.toString()}`;
}

export function getComponentConnections(
  model: ArchitectureModel,
  componentId: string,
) {
  const incoming = model.connections.filter((c) => c.to === componentId);
  const outgoing = model.connections.filter((c) => c.from === componentId);
  return { incoming, outgoing };
}
