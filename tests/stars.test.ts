import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchAllStarredRepos,
  normalizeGithubUsername,
  parseLinkNextUrl,
  parseRateLimitHeaders,
  validateGithubUsername,
} from '../lib/stars/api';
import { computeStarsDiff, syncGithubStars } from '../lib/stars/sync';
import {
  extractLanguages,
  extractTopics,
  filterAndSortRepos,
} from '../lib/stars/storage';
import type { StarredRepo, StarsSnapshot } from '../lib/stars/types';

function makeRawRepo(id: number, overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id,
    name: `repo-${id}`,
    full_name: `octocat/repo-${id}`,
    owner: { login: 'octocat' },
    description: `Description for repo ${id}`,
    language: 'TypeScript',
    stargazers_count: id * 10,
    forks_count: id,
    topics: ['atlas', 'graph'],
    html_url: `https://github.com/octocat/repo-${id}`,
    homepage: `https://example.com/${id}`,
    license: { spdx_id: 'MIT' },
    updated_at: `2026-01-${String(Math.min(28, id)).padStart(2, '0')}T12:00:00Z`,
    pushed_at: `2026-01-${String(Math.min(28, id)).padStart(2, '0')}T12:00:00Z`,
    archived: false,
    ...overrides,
  };
}

function makeStarredRepo(id: number, overrides: Partial<StarredRepo> = {}): StarredRepo {
  return {
    id,
    name: `repo-${id}`,
    fullName: `octocat/repo-${id}`,
    owner: 'octocat',
    description: `Description for repo ${id}`,
    language: 'TypeScript',
    stars: id * 10,
    forks: id,
    topics: ['atlas'],
    htmlUrl: `https://github.com/octocat/repo-${id}`,
    homepage: null,
    license: 'MIT',
    updatedAt: `2026-01-${String(Math.min(28, id)).padStart(2, '0')}T12:00:00Z`,
    pushedAt: `2026-01-${String(Math.min(28, id)).padStart(2, '0')}T12:00:00Z`,
    archived: false,
    ...overrides,
  };
}

function makeResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

describe('GitHub Stars API helpers', () => {
  it('validates and normalizes GitHub usernames', () => {
    assert.equal(normalizeGithubUsername('  @octocat '), 'octocat');
    assert.deepEqual(validateGithubUsername('@torvalds'), { valid: true, username: 'torvalds' });
    assert.deepEqual(validateGithubUsername('a-b-c123'), { valid: true, username: 'a-b-c123' });

    assert.equal(validateGithubUsername('').valid, false);
    assert.equal(validateGithubUsername('   ').valid, false);
    assert.equal(validateGithubUsername('-leading').valid, false);
    assert.equal(validateGithubUsername('trailing-').valid, false);
    assert.equal(validateGithubUsername('double--hyphen').valid, false);
    assert.equal(validateGithubUsername('bad/name').valid, false);
    assert.equal(validateGithubUsername('a'.repeat(40)).valid, false);
  });

  it('parses Link next header and rate limit headers', () => {
    const link =
      '<https://api.github.com/user/1/starred?per_page=100&page=2>; rel="next", <https://api.github.com/user/1/starred?per_page=100&page=4>; rel="last"';
    assert.equal(
      parseLinkNextUrl(link),
      'https://api.github.com/user/1/starred?per_page=100&page=2',
    );
    assert.equal(parseLinkNextUrl('<https://api.github.com/prev>; rel="prev"'), null);
    assert.equal(parseLinkNextUrl(null), null);

    const resetEpoch = 1767225600;
    const headers = new Headers({
      'x-ratelimit-remaining': '54',
      'x-ratelimit-limit': '60',
      'x-ratelimit-reset': String(resetEpoch),
    });
    assert.deepEqual(parseRateLimitHeaders(headers), {
      remaining: 54,
      limit: 60,
      resetAtIso: new Date(resetEpoch * 1000).toISOString(),
    });
  });

  it('paginates across multiple pages and deduplicates repository ids', async () => {
    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.includes('page=1')) {
        return makeResponse([makeRawRepo(1), makeRawRepo(2)], {
          headers: {
            link: '<https://api.github.com/users/octocat/starred?per_page=2&page=2>; rel="next"',
            'x-ratelimit-remaining': '59',
            'x-ratelimit-limit': '60',
          },
        });
      }
      if (url.includes('page=2')) {
        // Repo 2 duplicated intentionally to verify dedupe
        return makeResponse([makeRawRepo(2), makeRawRepo(3)], {
          headers: {
            'x-ratelimit-remaining': '58',
            'x-ratelimit-limit': '60',
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const result = await fetchAllStarredRepos({
      username: '@octocat',
      fetchImpl: mockFetch,
      perPage: 2,
      maxPages: 5,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(requestedUrls.length, 2);
    assert.equal(result.pagesFetched, 2);
    assert.deepEqual(
      result.repos.map((r) => r.id),
      [1, 2, 3],
    );
    assert.equal(result.truncatedByMaxPages, false);
    assert.equal(result.rateLimit.remaining, 58);
  });

  it('handles non-https/non-github links safely by dropping unsafe entries', async () => {
    const mockFetch: typeof fetch = async () =>
      makeResponse([
        makeRawRepo(1, { html_url: 'https://github.com/octocat/repo-1', homepage: 'javascript:alert(1)' }),
        makeRawRepo(2, { html_url: 'https://evil.example/octocat/repo-2' }),
      ]);

    const result = await fetchAllStarredRepos({
      username: 'octocat',
      fetchImpl: mockFetch,
      perPage: 10,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.repos.length, 1);
    assert.equal(result.repos[0]?.id, 1);
    assert.equal(result.repos[0]?.homepage, null);
  });

  it('returns invalid_username without calling fetch', async () => {
    let called = false;
    const result = await fetchAllStarredRepos({
      username: 'bad username!',
      fetchImpl: async () => {
        called = true;
        return makeResponse([]);
      },
    });
    assert.equal(called, false);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.error.kind, 'invalid_username');
  });
});

describe('GitHub Stars atomic sync & diff detection', () => {
  const prevSnapshot: StarsSnapshot = {
    schemaVersion: 1,
    username: 'octocat',
    syncedAtIso: '2026-01-10T00:00:00.000Z',
    pagesFetched: 1,
    repos: [makeStarredRepo(1), makeStarredRepo(2), makeStarredRepo(3)],
    lastDiff: null,
  };

  it('computes added, removed, and unchanged counts on same-user sync', async () => {
    const rawDiff = computeStarsDiff(
      [makeStarredRepo(1), makeStarredRepo(2)],
      [makeStarredRepo(2), makeStarredRepo(3)],
    );
    assert.deepEqual(rawDiff.addedIds, [3]);
    assert.deepEqual(rawDiff.removedIds, [1]);
    assert.equal(rawDiff.unchangedCount, 1);

    const res = await syncGithubStars({
      username: 'OctoCat',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () => makeResponse([makeRawRepo(2), makeRawRepo(3), makeRawRepo(4)]),
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.deepEqual(res.snapshot.lastDiff?.addedIds, [4]);
    assert.deepEqual(res.snapshot.lastDiff?.removedIds, [1]);
    assert.deepEqual(
      res.snapshot.lastDiff?.removedRepos.map((r) => r.id),
      [1],
    );
    assert.equal(res.snapshot.lastDiff?.unchangedCount, 2);
  });

  it('resets lastDiff to null when syncing a different username', async () => {
    const res = await syncGithubStars({
      username: 'torvalds',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () => makeResponse([makeRawRepo(99)]),
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.snapshot.lastDiff, null);
    assert.equal(res.snapshot.username, 'torvalds');
  });

  it('preserves previous snapshot on 404, 403 rate limit, 429 rate limit, and network errors', async () => {
    const r404 = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () => makeResponse({ message: 'Not Found' }, { status: 404 }),
    });
    assert.equal(r404.ok, false);
    if (!r404.ok) {
      assert.equal(r404.error.kind, 'not_found');
      assert.equal(r404.preservedSnapshot, prevSnapshot);
    }

    const resetEpoch = 1767225600;
    const r403 = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () =>
        makeResponse(
          { message: 'API rate limit exceeded' },
          {
            status: 403,
            headers: {
              'x-ratelimit-remaining': '0',
              'x-ratelimit-limit': '60',
              'x-ratelimit-reset': String(resetEpoch),
            },
          },
        ),
    });
    assert.equal(r403.ok, false);
    if (!r403.ok) {
      assert.equal(r403.error.kind, 'rate_limited');
      assert.equal(r403.error.rateLimitResetAtIso, new Date(resetEpoch * 1000).toISOString());
      assert.equal(r403.preservedSnapshot, prevSnapshot);
    }

    const r429 = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () => makeResponse({ message: 'Too Many Requests' }, { status: 429 }),
    });
    assert.equal(r429.ok, false);
    if (!r429.ok) {
      assert.equal(r429.error.kind, 'rate_limited');
      assert.equal(r429.preservedSnapshot, prevSnapshot);
    }

    const rNet = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot,
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    assert.equal(rNet.ok, false);
    if (!rNet.ok) {
      assert.equal(rNet.error.kind, 'network');
      assert.equal(rNet.preservedSnapshot, prevSnapshot);
    }
  });

  it('treats mid-pagination failure as partial_sync and preserves previous snapshot', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('&page=1')) {
        return makeResponse([makeRawRepo(1)], {
          headers: {
            link: '<https://api.github.com/users/octocat/starred?per_page=1&page=2>; rel="next"',
          },
        });
      }
      return makeResponse({ message: 'Server error' }, { status: 500 });
    };

    const res = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot,
      perPage: 1,
      maxPages: 5,
      fetchImpl: mockFetch,
    });

    assert.equal(res.ok, false);
    if (res.ok) return;
    assert.equal(res.error.kind, 'partial_sync');
    assert.equal(res.error.pagesCompleted, 1);
    assert.equal(res.preservedSnapshot, prevSnapshot);
  });

  it('suppresses removal diffs when truncated by maxPages cap', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('page=1')) {
        return makeResponse([makeRawRepo(2), makeRawRepo(4)], {
          headers: {
            link: '<https://api.github.com/users/octocat/starred?per_page=2&page=2>; rel="next"',
          },
        });
      }
      throw new Error('Should stop after maxPages=1');
    };

    const res = await syncGithubStars({
      username: 'octocat',
      previousSnapshot: prevSnapshot, // contains [1, 2, 3]
      perPage: 2,
      maxPages: 1,
      fetchImpl: mockFetch,
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.truncatedByMaxPages, true);
    assert.deepEqual(res.snapshot.lastDiff?.addedIds, [4]);
    assert.deepEqual(res.snapshot.lastDiff?.removedIds, []);
    assert.deepEqual(res.snapshot.lastDiff?.removedRepos, []);
  });
});

describe('GitHub Stars filtering and sorting helpers', () => {
  const snapshot: StarsSnapshot = {
    schemaVersion: 1,
    username: 'octocat',
    syncedAtIso: '2026-01-20T00:00:00.000Z',
    pagesFetched: 1,
    repos: [
      makeStarredRepo(1, {
        name: 'zeta',
        fullName: 'octocat/zeta',
        language: 'Rust',
        stars: 500,
        topics: ['systems', 'cli'],
        updatedAt: '2026-01-18T00:00:00Z',
      }),
      makeStarredRepo(2, {
        name: 'alpha',
        fullName: 'octocat/alpha',
        language: 'TypeScript',
        stars: 1200,
        topics: ['web', 'atlas'],
        updatedAt: '2026-01-05T00:00:00Z',
      }),
      makeStarredRepo(3, {
        name: 'beta',
        fullName: 'octocat/beta',
        language: null,
        stars: 200,
        topics: ['atlas'],
        updatedAt: '2026-01-22T00:00:00Z',
      }),
    ],
    lastDiff: {
      addedIds: [3],
      removedIds: [9],
      removedRepos: [
        makeStarredRepo(9, {
          name: 'old-repo',
          fullName: 'octocat/old-repo',
          language: 'Go',
          stars: 50,
          topics: ['legacy'],
        }),
      ],
      unchangedCount: 2,
    },
  };

  it('filters by query, language, topic, and diff view mode', () => {
    const byQuery = filterAndSortRepos(snapshot, {
      query: 'zeta',
      language: 'all',
      topic: 'all',
      sort: 'stars_desc',
      viewFilter: 'all',
    });
    assert.deepEqual(byQuery.map((r) => r.id), [1]);

    const byLang = filterAndSortRepos(snapshot, {
      query: '',
      language: 'Unknown',
      topic: 'all',
      sort: 'stars_desc',
      viewFilter: 'all',
    });
    assert.deepEqual(byLang.map((r) => r.id), [3]);

    const byTopic = filterAndSortRepos(snapshot, {
      query: '',
      language: 'all',
      topic: 'atlas',
      sort: 'name_asc',
      viewFilter: 'all',
    });
    assert.deepEqual(byTopic.map((r) => r.id), [2, 3]);

    const addedOnly = filterAndSortRepos(snapshot, {
      query: '',
      language: 'all',
      topic: 'all',
      sort: 'stars_desc',
      viewFilter: 'added',
    });
    assert.deepEqual(addedOnly.map((r) => r.id), [3]);

    const removedOnly = filterAndSortRepos(snapshot, {
      query: '',
      language: 'all',
      topic: 'all',
      sort: 'stars_desc',
      viewFilter: 'removed',
    });
    assert.deepEqual(removedOnly.map((r) => r.id), [9]);
  });

  it('sorts and aggregates languages and topics deterministically', () => {
    assert.deepEqual(
      filterAndSortRepos(snapshot, {
        query: '',
        language: 'all',
        topic: 'all',
        sort: 'stars_desc',
        viewFilter: 'all',
      }).map((r) => r.id),
      [2, 1, 3],
    );
    assert.deepEqual(
      filterAndSortRepos(snapshot, {
        query: '',
        language: 'all',
        topic: 'all',
        sort: 'updated_desc',
        viewFilter: 'all',
      }).map((r) => r.id),
      [3, 1, 2],
    );
    assert.deepEqual(
      filterAndSortRepos(snapshot, {
        query: '',
        language: 'all',
        topic: 'all',
        sort: 'language_asc',
        viewFilter: 'all',
      }).map((r) => r.id),
      [1, 2, 3],
    );

    assert.deepEqual(extractLanguages(snapshot.repos), [
      { language: 'Rust', count: 1 },
      { language: 'TypeScript', count: 1 },
      { language: 'Unknown', count: 1 },
    ]);
    assert.equal(extractTopics(snapshot.repos)[0]?.topic, 'atlas');
    assert.equal(extractTopics(snapshot.repos)[0]?.count, 2);
  });
});
