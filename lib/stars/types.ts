export interface StarredRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  topics: string[];
  htmlUrl: string;
  homepage: string | null;
  license: string | null;
  updatedAt: string | null;
  pushedAt: string | null;
  archived: boolean;
}

export interface StarsDiff {
  addedIds: number[];
  removedIds: number[];
  removedRepos: StarredRepo[];
  unchangedCount: number;
}

export interface StarsSnapshot {
  schemaVersion: 1;
  username: string;
  syncedAtIso: string;
  pagesFetched: number;
  repos: StarredRepo[];
  lastDiff: StarsDiff | null;
}

export type StarsSortKey = 'stars_desc' | 'name_asc' | 'updated_desc' | 'language_asc';
export type StarsViewFilter = 'all' | 'added' | 'removed';

export type StarsErrorKind =
  | 'invalid_username'
  | 'not_found'
  | 'rate_limited'
  | 'network'
  | 'http_error'
  | 'partial_sync';

export interface StarsError {
  kind: StarsErrorKind;
  message: string;
  status?: number;
  rateLimitResetAtIso?: string;
  pagesCompleted?: number;
}

export interface StarsRateLimitInfo {
  remaining: number | null;
  limit: number | null;
  resetAtIso: string | null;
}

export interface StarsSyncProgress {
  page: number;
  reposLoaded: number;
  hasMore: boolean;
}

export type StarsSyncResult =
  | {
      ok: true;
      snapshot: StarsSnapshot;
      rateLimit: StarsRateLimitInfo;
      truncatedByMaxPages: boolean;
    }
  | {
      ok: false;
      error: StarsError;
      preservedSnapshot: StarsSnapshot | null;
      rateLimit: StarsRateLimitInfo | null;
    };
