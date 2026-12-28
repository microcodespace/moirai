import type {
  FlowEdge,
  FlowNode,
  FlowScenario,
  ObservatoryPrefs,
  ObservatoryViewMode,
} from './types';

export const OBSERVATORY_STORAGE_KEY = 'moirai.observatory.v1';

export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;

export const DEFAULT_OBSERVATORY_PREFS: ObservatoryPrefs = {
  scenarioId: 'browser-to-website',
  variantId: 'http2',
  stepIndex: 0,
  viewMode: 'flow',
  playbackSpeed: 1,
  leftOpen: true,
  rightOpen: true,
  timelineOpen: true,
};

const VALID_VIEW_MODES = new Set<ObservatoryViewMode>(['flow', 'spatial']);

export function sanitizeReturnPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  return trimmed;
}

export function loadObservatoryPrefs(): ObservatoryPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_OBSERVATORY_PREFS };
  try {
    const raw = window.localStorage.getItem(OBSERVATORY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OBSERVATORY_PREFS };
    const parsed = JSON.parse(raw) as Partial<ObservatoryPrefs>;
    return {
      scenarioId:
        typeof parsed.scenarioId === 'string' && parsed.scenarioId.trim()
          ? parsed.scenarioId.trim()
          : DEFAULT_OBSERVATORY_PREFS.scenarioId,
      variantId: typeof parsed.variantId === 'string' ? parsed.variantId : null,
      stepIndex:
        typeof parsed.stepIndex === 'number' && Number.isFinite(parsed.stepIndex)
          ? Math.max(0, Math.floor(parsed.stepIndex))
          : 0,
      viewMode:
        typeof parsed.viewMode === 'string' && VALID_VIEW_MODES.has(parsed.viewMode as ObservatoryViewMode)
          ? (parsed.viewMode as ObservatoryViewMode)
          : 'flow',
      playbackSpeed:
        typeof parsed.playbackSpeed === 'number' &&
        (PLAYBACK_SPEEDS as readonly number[]).includes(parsed.playbackSpeed)
          ? parsed.playbackSpeed
          : 1,
      leftOpen: typeof parsed.leftOpen === 'boolean' ? parsed.leftOpen : true,
      rightOpen: typeof parsed.rightOpen === 'boolean' ? parsed.rightOpen : true,
      timelineOpen: typeof parsed.timelineOpen === 'boolean' ? parsed.timelineOpen : true,
    };
  } catch {
    return { ...DEFAULT_OBSERVATORY_PREFS };
  }
}

export function saveObservatoryPrefs(prefs: ObservatoryPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OBSERVATORY_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private browsing / storage quota errors gracefully
  }
}

export function clampStepIndex(stepCount: number, index: number): number {
  if (stepCount <= 0) return 0;
  return Math.max(0, Math.min(stepCount - 1, Math.floor(index)));
}

export function stepNext(stepCount: number, index: number): number {
  return clampStepIndex(stepCount, index + 1);
}

export function stepPrev(stepCount: number, index: number): number {
  return clampStepIndex(stepCount, index - 1);
}

/**
 * Filters scenario nodes and edges for the active protocol variant and optional isolated subsystem.
 */
export function filterScenarioGraph(
  scenario: FlowScenario,
  variantId: string | null,
  isolatedSubsystem: string | null = null,
): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const effectiveVariant = variantId ?? scenario.defaultVariant ?? null;

  const nodes = scenario.nodes.filter((node) => {
    if (node.variants && effectiveVariant && !node.variants.includes(effectiveVariant)) {
      return false;
    }
    if (isolatedSubsystem && node.subsystem !== isolatedSubsystem) {
      return false;
    }
    return true;
  });

  const nodeIdSet = new Set(nodes.map((n) => n.id));
  const edges = scenario.edges.filter((edge) => {
    if (edge.variants && effectiveVariant && !edge.variants.includes(effectiveVariant)) {
      return false;
    }
    return nodeIdSet.has(edge.from) && nodeIdSet.has(edge.to);
  });

  return { nodes, edges };
}

/**
 * Traces all upstream and downstream nodes and edges reachable from a given node.
 */
export function traceDependencies(
  nodeId: string,
  edges: FlowEdge[],
): {
  upstreamNodes: Set<string>;
  downstreamNodes: Set<string>;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
} {
  const upstreamNodes = new Set<string>();
  const downstreamNodes = new Set<string>();
  const upstreamEdges = new Set<string>();
  const downstreamEdges = new Set<string>();

  const upQueue = [nodeId];
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    for (const edge of edges) {
      if (edge.to === curr && !upstreamEdges.has(edge.id)) {
        upstreamEdges.add(edge.id);
        if (!upstreamNodes.has(edge.from) && edge.from !== nodeId) {
          upstreamNodes.add(edge.from);
          upQueue.push(edge.from);
        }
      }
    }
  }

  const downQueue = [nodeId];
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    for (const edge of edges) {
      if (edge.from === curr && !downstreamEdges.has(edge.id)) {
        downstreamEdges.add(edge.id);
        if (!downstreamNodes.has(edge.to) && edge.to !== nodeId) {
          downstreamNodes.add(edge.to);
          downQueue.push(edge.to);
        }
      }
    }
  }

  return { upstreamNodes, downstreamNodes, upstreamEdges, downstreamEdges };
}

export function buildObservatoryUrl(options: {
  scenarioId?: string;
  step?: number;
  variant?: string | null;
  nodeId?: string | null;
  returnTo?: string | null;
}): string {
  const params = new URLSearchParams();
  if (options.scenarioId) params.set('scenario', options.scenarioId);
  if (typeof options.step === 'number' && options.step >= 0) {
    params.set('step', String(Math.floor(options.step)));
  }
  if (options.variant) params.set('variant', options.variant);
  if (options.nodeId) params.set('node', options.nodeId);
  if (options.returnTo) params.set('returnTo', sanitizeReturnPath(options.returnTo));
  const qs = params.toString();
  return qs ? `/observatory?${qs}` : '/observatory';
}

export function parseObservatoryParams(searchParams: { get: (k: string) => string | null }) {
  const scenario = searchParams.get('scenario');
  const variant = searchParams.get('variant');
  const stepRaw = searchParams.get('step');
  const node = searchParams.get('node');
  const source = searchParams.get('from');
  const target = searchParams.get('to');
  const returnTo = sanitizeReturnPath(searchParams.get('returnTo'), '');

  const parsedStep = stepRaw !== null ? Number.parseInt(stepRaw, 10) : NaN;

  return {
    scenarioId: scenario ? scenario.trim() : null,
    variantId: variant ? variant.trim() : null,
    stepIndex: Number.isFinite(parsedStep) && parsedStep >= 0 ? parsedStep : null,
    nodeId: node ? node.trim() : null,
    sourceId: source ? source.trim() : null,
    targetId: target ? target.trim() : null,
    returnTo: returnTo || null,
  };
}
