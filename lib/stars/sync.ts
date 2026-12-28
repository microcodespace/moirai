import { fetchAllStarredRepos, normalizeGithubUsername, type FetchAllOptions } from './api';
import type { StarredRepo, StarsDiff, StarsSnapshot, StarsSyncResult } from './types';

/**
 * Computes added, removed, and unchanged repositories between two COMPLETE snapshots
 * for the same GitHub username. Never called on failed or partial fetches.
 */
export function computeStarsDiff(previousRepos: StarredRepo[], nextRepos: StarredRepo[]): StarsDiff {
  const prevMap = new Map<number, StarredRepo>();
  for (const r of previousRepos) prevMap.set(r.id, r);

  const nextIds = new Set<number>();
  const addedIds: number[] = [];
  let unchangedCount = 0;

  for (const r of nextRepos) {
    nextIds.add(r.id);
    if (prevMap.has(r.id)) {
      unchangedCount += 1;
    } else {
      addedIds.push(r.id);
    }
  }

  const removedIds: number[] = [];
  const removedRepos: StarredRepo[] = [];
  for (const r of previousRepos) {
    if (!nextIds.has(r.id)) {
      removedIds.push(r.id);
      removedRepos.push(r);
    }
  }

  return {
    addedIds,
    removedIds,
    removedRepos,
    unchangedCount,
  };
}

export interface SyncStarsOptions extends Omit<FetchAllOptions, 'username'> {
  username: string;
  previousSnapshot: StarsSnapshot | null;
}

/**
 * Runs a full atomic sync against GitHub Stars.
 * - Preserves `previousSnapshot` intact whenever fetching fails or is incomplete.
 * - Suppresses removal diff when capped by `maxPages` (since tail pages weren't fetched).
 * - Only computes incremental diff when syncing the same username as the cached snapshot.
 */
export async function syncGithubStars(options: SyncStarsOptions): Promise<StarsSyncResult> {
  const cleanUser = normalizeGithubUsername(options.username);
  const fetchResult = await fetchAllStarredRepos({
    username: cleanUser,
    fetchImpl: options.fetchImpl,
    perPage: options.perPage,
    maxPages: options.maxPages,
    signal: options.signal,
    onProgress: options.onProgress,
  });

  if (!fetchResult.ok) {
    return {
      ok: false,
      error: fetchResult.error,
      preservedSnapshot: options.previousSnapshot,
      rateLimit: fetchResult.rateLimit,
    };
  }

  const sameUser =
    options.previousSnapshot !== null &&
    options.previousSnapshot.username.toLowerCase() === cleanUser.toLowerCase();

  let lastDiff: StarsDiff | null = null;
  if (sameUser && options.previousSnapshot) {
    const rawDiff = computeStarsDiff(options.previousSnapshot.repos, fetchResult.repos);
    // If maxPages capped pagination, never report un-fetched tail repos as removed!
    lastDiff = fetchResult.truncatedByMaxPages
      ? {
          addedIds: rawDiff.addedIds,
          removedIds: [],
          removedRepos: [],
          unchangedCount: rawDiff.unchangedCount,
        }
      : rawDiff;
  }

  const snapshot: StarsSnapshot = {
    schemaVersion: 1,
    username: cleanUser,
    syncedAtIso: new Date().toISOString(),
    pagesFetched: fetchResult.pagesFetched,
    repos: fetchResult.repos,
    lastDiff,
  };

  return {
    ok: true,
    snapshot,
    rateLimit: fetchResult.rateLimit,
    truncatedByMaxPages: fetchResult.truncatedByMaxPages,
  };
}
