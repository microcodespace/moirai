import {
  DEFAULT_PREFERENCES,
  DOMAIN_IDS,
  type DomainId,
  type UserPreferences,
} from './types';

export const PREFERENCES_STORAGE_KEY = 'moirai.preferences.v1';

const VALID_DOMAIN_SET = new Set<string>(DOMAIN_IDS);

export function loadPreferences(validNodeIds: Set<string>): UserPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFERENCES };

  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;

    const activeDomains = Array.isArray(parsed.activeDomains)
      ? parsed.activeDomains.filter((d): d is DomainId => typeof d === 'string' && VALID_DOMAIN_SET.has(d))
      : [...DOMAIN_IDS];

    const lastSelectedNodeId =
      parsed.lastSelectedNodeId === null
        ? null
        : typeof parsed.lastSelectedNodeId === 'string' && validNodeIds.has(parsed.lastSelectedNodeId)
          ? parsed.lastSelectedNodeId
          : DEFAULT_PREFERENCES.lastSelectedNodeId;

    return {
      showMinimap:
        typeof parsed.showMinimap === 'boolean' ? parsed.showMinimap : DEFAULT_PREFERENCES.showMinimap,
      showEdgeLabels:
        typeof parsed.showEdgeLabels === 'boolean'
          ? parsed.showEdgeLabels
          : DEFAULT_PREFERENCES.showEdgeLabels,
      pathMode:
        parsed.pathMode === 'directed' || parsed.pathMode === 'undirected'
          ? parsed.pathMode
          : DEFAULT_PREFERENCES.pathMode,
      activeDomains: activeDomains.length > 0 ? activeDomains : [...DOMAIN_IDS],
      leftPanelOpen:
        typeof parsed.leftPanelOpen === 'boolean'
          ? parsed.leftPanelOpen
          : DEFAULT_PREFERENCES.leftPanelOpen,
      rightPanelOpen:
        typeof parsed.rightPanelOpen === 'boolean'
          ? parsed.rightPanelOpen
          : DEFAULT_PREFERENCES.rightPanelOpen,
      lastSelectedNodeId,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

export function clearPreferences(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
