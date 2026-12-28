import type { StarredRepo, StarsSnapshot, StarsSortKey, StarsViewFilter } from './types';

export const STARS_STORAGE_KEY = 'moirai.stars.v1';

export function loadStarsSnapshot(): StarsSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STARS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StarsSnapshot>;
    if (
      parsed.schemaVersion !== 1 ||
      typeof parsed.username !== 'string' ||
      typeof parsed.syncedAtIso !== 'string' ||
      !Array.isArray(parsed.repos)
    ) {
      return null;
    }
    return parsed as StarsSnapshot;
  } catch {
    return null;
  }
}

export function saveStarsSnapshot(snapshot: StarsSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Gracefully ignore storage quota or private-mode errors
  }
}

export function clearStarsSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STARS_STORAGE_KEY);
  } catch {
    // Gracefully ignore storage errors
  }
}

export interface FilterReposOptions {
  query: string;
  language: string;
  topic: string;
  sort: StarsSortKey;
  viewFilter: StarsViewFilter;
}

export function filterAndSortRepos(
  snapshot: StarsSnapshot | null,
  options: FilterReposOptions,
): StarredRepo[] {
  if (!snapshot) return [];

  let source: StarredRepo[];
  if (options.viewFilter === 'removed') {
    source = snapshot.lastDiff?.removedRepos ?? [];
  } else if (options.viewFilter === 'added') {
    const addedSet = new Set(snapshot.lastDiff?.addedIds ?? []);
    source = snapshot.repos.filter((r) => addedSet.has(r.id));
  } else {
    source = snapshot.repos;
  }

  const q = options.query.trim().toLowerCase();
  const filtered = source.filter((r) => {
    if (options.language && options.language !== 'all' && (r.language ?? 'Unknown') !== options.language) {
      return false;
    }
    if (options.topic && options.topic !== 'all' && !r.topics.includes(options.topic)) {
      return false;
    }
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.fullName.toLowerCase().includes(q) ||
      (r.description?.toLowerCase().includes(q) ?? false) ||
      (r.language?.toLowerCase().includes(q) ?? false) ||
      r.topics.some((t) => t.toLowerCase().includes(q))
    );
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sort) {
      case 'name_asc':
        return a.fullName.localeCompare(b.fullName);
      case 'updated_desc': {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        return tb - ta;
      }
      case 'language_asc': {
        const la = a.language ?? 'zzz';
        const lb = b.language ?? 'zzz';
        return la.localeCompare(lb) || b.stars - a.stars;
      }
      default:
        return b.stars - a.stars || a.fullName.localeCompare(b.fullName);
    }
  });

  return sorted;
}

export function extractLanguages(repos: StarredRepo[]): Array<{ language: string; count: number }> {
  const counts = new Map<string, number>();
  for (const r of repos) {
    const key = r.language ?? 'Unknown';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([language, count]) => ({ language, count }))
    .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

export function extractTopics(repos: StarredRepo[]): Array<{ topic: string; count: number }> {
  const counts = new Map<string, number>();
  for (const r of repos) {
    for (const t of r.topics) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
    .slice(0, 40);
}
