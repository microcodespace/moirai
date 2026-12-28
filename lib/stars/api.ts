import type { StarredRepo, StarsError, StarsRateLimitInfo } from './types';

export const GITHUB_API_BASE = 'https://api.github.com';
export const DEFAULT_PER_PAGE = 100;
export const DEFAULT_MAX_PAGES = 10; // Cap unauthenticated fetch at 1,000 stars to protect rate limits

const USERNAME_RE = /^(?!-)[a-zA-Z0-9-]{1,39}(?<!-)$/;

export function normalizeGithubUsername(raw: string): string {
  return raw.trim().replace(/^@/, '');
}

export function validateGithubUsername(raw: string): { valid: true; username: string } | { valid: false; error: string } {
  const cleaned = normalizeGithubUsername(raw);
  if (!cleaned) {
    return { valid: false, error: 'Enter a GitHub username.' };
  }
  if (!USERNAME_RE.test(cleaned) || cleaned.includes('--')) {
    return {
      valid: false,
      error: 'GitHub usernames may only contain letters, numbers, and single hyphens (max 39 chars).',
    };
  }
  return { valid: true, username: cleaned };
}

export function sanitizeRepoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

export function parseLinkNextUrl(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

export function parseRateLimitHeaders(headers: Headers): StarsRateLimitInfo {
  const remRaw = headers.get('x-ratelimit-remaining');
  const limRaw = headers.get('x-ratelimit-limit');
  const rstRaw = headers.get('x-ratelimit-reset');

  const remaining = remRaw !== null ? Number.parseInt(remRaw, 10) : NaN;
  const limit = limRaw !== null ? Number.parseInt(limRaw, 10) : NaN;
  const resetSec = rstRaw !== null ? Number.parseInt(rstRaw, 10) : NaN;

  return {
    remaining: Number.isFinite(remaining) ? remaining : null,
    limit: Number.isFinite(limit) ? limit : null,
    resetAtIso: Number.isFinite(resetSec) ? new Date(resetSec * 1000).toISOString() : null,
  };
}

export function normalizeGithubRepo(raw: unknown): StarredRepo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'number' && Number.isFinite(r.id) ? r.id : null;
  const fullName = typeof r.full_name === 'string' ? r.full_name : null;
  const name = typeof r.name === 'string' ? r.name : null;
  if (id === null || !fullName || !name) return null;

  const ownerObj = r.owner && typeof r.owner === 'object' ? (r.owner as Record<string, unknown>) : null;
  const owner = typeof ownerObj?.login === 'string' ? ownerObj.login : fullName.split('/')[0] ?? '';

  const htmlUrl = sanitizeRepoUrl(r.html_url);
  if (!htmlUrl || !htmlUrl.startsWith('https://github.com/')) return null;

  const licenseObj = r.license && typeof r.license === 'object' ? (r.license as Record<string, unknown>) : null;
  const spdx = typeof licenseObj?.spdx_id === 'string' && licenseObj.spdx_id !== 'NOASSERTION' ? licenseObj.spdx_id : null;

  const topics = Array.isArray(r.topics)
    ? r.topics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 12)
    : [];

  return {
    id,
    name,
    fullName,
    owner,
    description: typeof r.description === 'string' && r.description.trim() ? r.description.trim() : null,
    language: typeof r.language === 'string' && r.language.trim() ? r.language.trim() : null,
    stars: typeof r.stargazers_count === 'number' && Number.isFinite(r.stargazers_count) ? r.stargazers_count : 0,
    forks: typeof r.forks_count === 'number' && Number.isFinite(r.forks_count) ? r.forks_count : 0,
    topics,
    htmlUrl,
    homepage: sanitizeRepoUrl(r.homepage),
    license: spdx,
    updatedAt: typeof r.updated_at === 'string' ? r.updated_at : null,
    pushedAt: typeof r.pushed_at === 'string' ? r.pushed_at : null,
    archived: Boolean(r.archived),
  };
}

function buildHttpError(status: number, username: string, rateLimit: StarsRateLimitInfo, pagesCompleted: number): StarsError {
  if (status === 404) {
    return {
      kind: 'not_found',
      status,
      pagesCompleted,
      message: `GitHub user "${username}" was not found or has no public profile.`,
    };
  }
  if (status === 403 || status === 429) {
    const isRateLimit = rateLimit.remaining === 0 || status === 429;
    if (isRateLimit) {
      const resetNote = rateLimit.resetAtIso
        ? ` Resets around ${new Date(rateLimit.resetAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
        : '';
      return {
        kind: 'rate_limited',
        status,
        pagesCompleted,
        rateLimitResetAtIso: rateLimit.resetAtIso ?? undefined,
        message: `GitHub unauthenticated API rate limit reached.${resetNote} Previous snapshot preserved.`,
      };
    }
    return {
      kind: 'http_error',
      status,
      pagesCompleted,
      message: `GitHub API refused the request (HTTP ${status}). Previous snapshot preserved.`,
    };
  }
  return {
    kind: pagesCompleted > 0 ? 'partial_sync' : 'http_error',
    status,
    pagesCompleted,
    message:
      pagesCompleted > 0
        ? `Synchronization stopped on page ${pagesCompleted + 1} (HTTP ${status}). Incomplete fetch ignored; previous snapshot preserved.`
        : `GitHub API returned HTTP ${status}. Previous snapshot preserved.`,
  };
}

export interface FetchAllOptions {
  username: string;
  fetchImpl?: typeof fetch;
  perPage?: number;
  maxPages?: number;
  signal?: AbortSignal;
  onProgress?: (page: number, reposLoaded: number, hasMore: boolean) => void;
}

export type FetchAllResult =
  | {
      ok: true;
      repos: StarredRepo[];
      pagesFetched: number;
      rateLimit: StarsRateLimitInfo;
      truncatedByMaxPages: boolean;
    }
  | {
      ok: false;
      error: StarsError;
      rateLimit: StarsRateLimitInfo | null;
    };

/**
 * Fetches all public starred repositories for a GitHub username via unauthenticated REST API.
 * Strictly atomic: returns ok:false if ANY page fails so partial results are never treated as removals.
 */
export async function fetchAllStarredRepos(options: FetchAllOptions): Promise<FetchAllResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const perPage = Math.max(1, Math.min(100, options.perPage ?? DEFAULT_PER_PAGE));
  const maxPages = Math.max(1, Math.min(20, options.maxPages ?? DEFAULT_MAX_PAGES));

  const validation = validateGithubUsername(options.username);
  if (!validation.valid) {
    return {
      ok: false,
      error: { kind: 'invalid_username', message: validation.error },
      rateLimit: null,
    };
  }

  const username = validation.username;
  const deduped = new Map<number, StarredRepo>();
  let nextUrl: string | null = `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/starred?per_page=${perPage}&page=1`;
  let pagesFetched = 0;
  let lastRateLimit: StarsRateLimitInfo = { remaining: null, limit: null, resetAtIso: null };
  let truncatedByMaxPages = false;

  while (nextUrl) {
    if (pagesFetched >= maxPages) {
      truncatedByMaxPages = true;
      break;
    }

    let response: Response;
    try {
      response = await fetchFn(nextUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal: options.signal,
      });
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        rateLimit: lastRateLimit,
        error: {
          kind: pagesFetched > 0 ? 'partial_sync' : 'network',
          pagesCompleted: pagesFetched,
          message: aborted
            ? 'Synchronization was canceled before completing. Previous snapshot preserved.'
            : pagesFetched > 0
              ? `Network failure on page ${pagesFetched + 1}. Incomplete fetch discarded; previous snapshot preserved.`
              : 'Could not reach api.github.com. Check your network connection and try again.',
        },
      };
    }

    lastRateLimit = parseRateLimitHeaders(response.headers);

    if (!response.ok) {
      return {
        ok: false,
        rateLimit: lastRateLimit,
        error: buildHttpError(response.status, username, lastRateLimit, pagesFetched),
      };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return {
        ok: false,
        rateLimit: lastRateLimit,
        error: {
          kind: pagesFetched > 0 ? 'partial_sync' : 'http_error',
          pagesCompleted: pagesFetched,
          message: 'Received malformed JSON from GitHub API. Previous snapshot preserved.',
        },
      };
    }

    if (!Array.isArray(payload)) {
      return {
        ok: false,
        rateLimit: lastRateLimit,
        error: {
          kind: 'http_error',
          pagesCompleted: pagesFetched,
          message: 'Unexpected response structure from GitHub API. Previous snapshot preserved.',
        },
      };
    }

    for (const item of payload) {
      const normalized = normalizeGithubRepo(item);
      if (normalized && !deduped.has(normalized.id)) {
        deduped.set(normalized.id, normalized);
      }
    }

    pagesFetched += 1;
    const parsedNext = parseLinkNextUrl(response.headers.get('link'));
    // Guard against servers repeating the same URL or returning an unexpected host
    const safeNext: string | null =
      parsedNext && parsedNext.startsWith(`${GITHUB_API_BASE}/`) && parsedNext !== nextUrl
        ? parsedNext
        : null;

    options.onProgress?.(pagesFetched, deduped.size, Boolean(safeNext));

    if (!safeNext || payload.length < perPage) {
      nextUrl = null;
    } else {
      nextUrl = safeNext;
    }
  }

  return {
    ok: true,
    repos: Array.from(deduped.values()),
    pagesFetched,
    rateLimit: lastRateLimit,
    truncatedByMaxPages,
  };
}
