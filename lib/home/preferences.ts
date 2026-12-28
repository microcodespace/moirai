import { loadPreferences } from '@/lib/graph/preferences';
import { loadObservatoryPrefs } from '@/lib/observatory/state';
import { loadLabPrefs, loadSavedRuns } from '@/lib/lab/storage';
import { getScenarioSummary } from '@/lib/observatory/scenarios/registry';
import { getExperimentById } from '@/lib/lab/registry';
import type { SavedLabRun } from '@/lib/lab/types';

export type MotionPreference = 'system' | 'reduced' | 'full';
export type VisualPreference = '2d' | 'spatial';

export interface HomeSettings {
  motionMode: MotionPreference;
  visualMode: VisualPreference;
  recentNodeIds: string[];
}

export const HOME_SETTINGS_KEY = 'moirai.home.v1';

export const DEFAULT_HOME_SETTINGS: HomeSettings = {
  motionMode: 'system',
  visualMode: '2d',
  recentNodeIds: [],
};

export function loadHomeSettings(): HomeSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_HOME_SETTINGS };
  try {
    const raw = window.localStorage.getItem(HOME_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_HOME_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<HomeSettings>;
    const motionMode: MotionPreference =
      parsed.motionMode === 'reduced' || parsed.motionMode === 'full' || parsed.motionMode === 'system'
        ? parsed.motionMode
        : 'system';
    const visualMode: VisualPreference =
      parsed.visualMode === 'spatial' || parsed.visualMode === '2d' ? parsed.visualMode : '2d';
    const recentNodeIds = Array.isArray(parsed.recentNodeIds)
      ? parsed.recentNodeIds.filter((id): id is string => typeof id === 'string').slice(0, 12)
      : [];
    return { motionMode, visualMode, recentNodeIds };
  } catch {
    return { ...DEFAULT_HOME_SETTINGS };
  }
}

export function saveHomeSettings(settings: HomeSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HOME_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Gracefully ignore storage errors
  }
}

export function recordRecentNode(nodeId: string): void {
  if (typeof window === 'undefined' || !nodeId) return;
  const current = loadHomeSettings();
  const next = [nodeId, ...current.recentNodeIds.filter((id) => id !== nodeId)].slice(0, 12);
  saveHomeSettings({ ...current, recentNodeIds: next });
}

export function clearAllLocalHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HOME_SETTINGS_KEY);
    window.localStorage.removeItem('moirai.preferences.v1');
    window.localStorage.removeItem('moirai.observatory.prefs.v1');
    window.localStorage.removeItem('moirai.lab.prefs.v1');
    window.localStorage.removeItem('moirai.lab.runs.v1');
    window.localStorage.removeItem('moirai.stars.v1');
  } catch {
    // Gracefully ignore
  }
}

export interface ResumeItem {
  kind: 'node' | 'journey' | 'experiment';
  title: string;
  subtitle: string;
  href: string;
}

export interface HomeLocalSnapshot {
  settings: HomeSettings;
  hasHistory: boolean;
  resumeItems: ResumeItem[];
  savedRuns: SavedLabRun[];
  journeyProgress: Record<string, number>;
  recentNodeIds: string[];
}

export function readHomeLocalSnapshot(validNodeIds: Set<string>, nodeNameMap: Map<string, string>): HomeLocalSnapshot {
  const settings = loadHomeSettings();
  if (typeof window === 'undefined') {
    return {
      settings,
      hasHistory: false,
      resumeItems: [],
      savedRuns: [],
      journeyProgress: {},
      recentNodeIds: [],
    };
  }

  const hasRawAtlas = Boolean(window.localStorage.getItem('moirai.preferences.v1'));
  const hasRawObs = Boolean(window.localStorage.getItem('moirai.observatory.prefs.v1'));
  const hasRawLab = Boolean(window.localStorage.getItem('moirai.lab.prefs.v1'));

  const resumeItems: ResumeItem[] = [];

  if (hasRawAtlas) {
    const atlasPrefs = loadPreferences(validNodeIds);
    if (atlasPrefs.lastSelectedNodeId && validNodeIds.has(atlasPrefs.lastSelectedNodeId)) {
      resumeItems.push({
        kind: 'node',
        title: nodeNameMap.get(atlasPrefs.lastSelectedNodeId) ?? atlasPrefs.lastSelectedNodeId,
        subtitle: 'Last inspected node in Atlas',
        href: `/atlas?node=${encodeURIComponent(atlasPrefs.lastSelectedNodeId)}`,
      });
    }
  }

  const journeyProgress: Record<string, number> = {};
  if (hasRawObs) {
    const obsPrefs = loadObservatoryPrefs();
    const summary = getScenarioSummary(obsPrefs.scenarioId);
    if (summary) {
      const stepIdx = typeof obsPrefs.stepIndex === 'number' ? obsPrefs.stepIndex : 0;
      journeyProgress[summary.id] = stepIdx + 1;
      resumeItems.push({
        kind: 'journey',
        title: summary.title,
        subtitle: `Step ${Math.min(summary.stepCount, stepIdx + 1)} of ${summary.stepCount}`,
        href: `/observatory?scenario=${encodeURIComponent(summary.id)}&step=${stepIdx}&returnTo=/home`,
      });
    }
  }

  if (hasRawLab) {
    const labPrefs = loadLabPrefs();
    const exp = getExperimentById(labPrefs.experimentId);
    if (exp) {
      const step = labPrefs.stepByExperiment[exp.id] ?? 0;
      resumeItems.push({
        kind: 'experiment',
        title: exp.title,
        subtitle: `${exp.code} · Step ${step + 1}`,
        href: `/lab?exp=${encodeURIComponent(exp.id)}&step=${step}&returnTo=/home`,
      });
    }
  }

  const savedRuns = loadSavedRuns();
  const validRecent = settings.recentNodeIds.filter((id) => validNodeIds.has(id));
  const hasHistory = resumeItems.length > 0 || savedRuns.length > 0 || validRecent.length > 0;

  return {
    settings,
    hasHistory,
    resumeItems,
    savedRuns,
    journeyProgress,
    recentNodeIds: validRecent,
  };
}

export function resolveEffectiveReducedMotion(motionMode: MotionPreference): boolean {
  if (motionMode === 'reduced') return true;
  if (motionMode === 'full') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
