import type {
  CameraProjection,
  ExplorerViewMode,
  RelationshipMode,
  RelationshipWorkspacePrefs,
} from './types';

export const RELATIONSHIP_STORAGE_KEY = 'moirai.relationship.v1';

const VALID_MODES = new Set<RelationshipMode>([
  'direct',
  'path',
  'dependencies',
  'shared',
  'alternatives',
  'universe',
]);

export const DEFAULT_RELATIONSHIP_PREFS: RelationshipWorkspacePrefs = {
  endpointA: 'cpu',
  endpointB: 'os-kernel',
  mode: 'path',
  selectedPathIndex: 0,
  showContextLayer: true,
  inspectorOpen: true,
  viewMode: 'spatial',
  projection: 'perspective',
};

export function loadRelationshipPrefs(validNodeIds: Set<string>): RelationshipWorkspacePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_RELATIONSHIP_PREFS };
  try {
    const raw = window.localStorage.getItem(RELATIONSHIP_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RELATIONSHIP_PREFS };
    const parsed = JSON.parse(raw) as Partial<RelationshipWorkspacePrefs>;

    const endpointA =
      typeof parsed.endpointA === 'string' && validNodeIds.has(parsed.endpointA)
        ? parsed.endpointA
        : DEFAULT_RELATIONSHIP_PREFS.endpointA;
    const endpointB =
      typeof parsed.endpointB === 'string' && validNodeIds.has(parsed.endpointB)
        ? parsed.endpointB
        : DEFAULT_RELATIONSHIP_PREFS.endpointB;
    const mode: RelationshipMode =
      typeof parsed.mode === 'string' && VALID_MODES.has(parsed.mode as RelationshipMode)
        ? (parsed.mode as RelationshipMode)
        : DEFAULT_RELATIONSHIP_PREFS.mode;
    const viewMode: ExplorerViewMode =
      parsed.viewMode === 'spatial' || parsed.viewMode === 'diagram'
        ? parsed.viewMode
        : DEFAULT_RELATIONSHIP_PREFS.viewMode;
    const projection: CameraProjection =
      parsed.projection === 'perspective' || parsed.projection === 'orthographic'
        ? parsed.projection
        : DEFAULT_RELATIONSHIP_PREFS.projection;

    return {
      endpointA,
      endpointB,
      mode,
      selectedPathIndex:
        typeof parsed.selectedPathIndex === 'number' && parsed.selectedPathIndex >= 0
          ? Math.floor(parsed.selectedPathIndex)
          : 0,
      showContextLayer:
        typeof parsed.showContextLayer === 'boolean' ? parsed.showContextLayer : true,
      inspectorOpen: typeof parsed.inspectorOpen === 'boolean' ? parsed.inspectorOpen : true,
      viewMode,
      projection,
    };
  } catch {
    return { ...DEFAULT_RELATIONSHIP_PREFS };
  }
}

export function saveRelationshipPrefs(prefs: RelationshipWorkspacePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RELATIONSHIP_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-browsing or quota errors gracefully
  }
}

/**
 * Safely parses shareable URL search params (?a=...&b=...&mode=...)
 * without crashing on invalid, missing, or unknown node IDs.
 */
export function parseRelationshipParams(
  searchParams: { get: (key: string) => string | null },
  validNodeIds: Set<string>,
): Partial<Pick<RelationshipWorkspacePrefs, 'endpointA' | 'endpointB' | 'mode'>> {
  const out: Partial<Pick<RelationshipWorkspacePrefs, 'endpointA' | 'endpointB' | 'mode'>> = {};
  const a = searchParams.get('a');
  const b = searchParams.get('b');
  const mode = searchParams.get('mode');

  if (a && validNodeIds.has(a)) out.endpointA = a;
  if (b && validNodeIds.has(b)) out.endpointB = b;
  if (mode && VALID_MODES.has(mode as RelationshipMode)) {
    out.mode = mode as RelationshipMode;
  }
  return out;
}

export function buildRelationshipSharePath(
  endpointA: string,
  endpointB: string,
  mode: RelationshipMode,
): string {
  const params = new URLSearchParams();
  if (endpointA) params.set('a', endpointA);
  if (endpointB) params.set('b', endpointB);
  params.set('mode', mode);
  return `/explore?${params.toString()}`;
}
