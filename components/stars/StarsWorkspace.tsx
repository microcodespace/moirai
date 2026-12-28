'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GitFork,
  Globe,
  Loader2,
  PanelRight,
  RefreshCw,
  Scale,
  Search,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { MoiraiMark } from '@/components/brand/MoiraiMark';
import { MOTION_TIMINGS } from '@/lib/glass-tokens';
import { loadHomeSettings, type MotionPreference } from '@/lib/home/preferences';
import { DEFAULT_MAX_PAGES, DEFAULT_PER_PAGE } from '@/lib/stars/api';
import { syncGithubStars } from '@/lib/stars/sync';
import {
  clearStarsSnapshot,
  extractLanguages,
  extractTopics,
  filterAndSortRepos,
  loadStarsSnapshot,
  saveStarsSnapshot,
} from '@/lib/stars/storage';
import type {
  StarredRepo,
  StarsError,
  StarsRateLimitInfo,
  StarsSnapshot,
  StarsSortKey,
  StarsSyncProgress,
  StarsViewFilter,
} from '@/lib/stars/types';

const PAGE_SIZE = 25;

function formatNumber(value: number): string {
  return value.toLocaleString();
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatSyncTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Unknown';
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StarsWorkspace() {
  const [motionMode, setMotionMode] = useState<MotionPreference>('system');
  const [hydrated, setHydrated] = useState(false);

  const [snapshot, setSnapshot] = useState<StarsSnapshot | null>(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<StarsSyncProgress | null>(null);
  const [syncError, setSyncError] = useState<StarsError | null>(null);
  const [truncatedWarning, setTruncatedWarning] = useState(false);
  const [rateLimit, setRateLimit] = useState<StarsRateLimitInfo | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('all');
  const [topic, setTopic] = useState('all');
  const [sort, setSort] = useState<StarsSortKey>('stars_desc');
  const [viewFilter, setViewFilter] = useState<StarsViewFilter>('all');
  const [page, setPage] = useState(1);

  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const usernameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const saved = loadStarsSnapshot();
    const homeSettings = loadHomeSettings();
    queueMicrotask(() => {
      if (cancelled) return;
      setMotionMode(homeSettings.motionMode);
      if (saved) {
        setSnapshot(saved);
        setUsernameInput(saved.username);
        if (saved.repos.length > 0) {
          setSelectedRepoId(saved.repos[0].id);
        }
      }
      setHydrated(true);
    });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, []);

  const addedIdSet = useMemo(
    () => new Set(snapshot?.lastDiff?.addedIds ?? []),
    [snapshot?.lastDiff?.addedIds],
  );
  const removedIdSet = useMemo(
    () => new Set(snapshot?.lastDiff?.removedIds ?? []),
    [snapshot?.lastDiff?.removedIds],
  );

  const languages = useMemo(
    () => (snapshot ? extractLanguages(snapshot.repos) : []),
    [snapshot],
  );
  const topics = useMemo(
    () => (snapshot ? extractTopics(snapshot.repos) : []),
    [snapshot],
  );

  const filteredRepos = useMemo(
    () =>
      filterAndSortRepos(snapshot, {
        query,
        language,
        topic,
        sort,
        viewFilter,
      }),
    [snapshot, query, language, topic, sort, viewFilter],
  );

  const totalPages = Math.max(1, Math.ceil(filteredRepos.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pageRepos = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRepos.slice(start, start + PAGE_SIZE);
  }, [filteredRepos, safePage]);

  const selectedRepo = useMemo<StarredRepo | null>(() => {
    if (selectedRepoId === null) return null;
    const fromActive = filteredRepos.find((r) => r.id === selectedRepoId);
    if (fromActive) return fromActive;
    const fromAll = snapshot?.repos.find((r) => r.id === selectedRepoId);
    if (fromAll) return fromAll;
    return snapshot?.lastDiff?.removedRepos.find((r) => r.id === selectedRepoId) ?? null;
  }, [selectedRepoId, filteredRepos, snapshot]);

  const hasActiveFilters =
    query.trim().length > 0 || language !== 'all' || topic !== 'all' || viewFilter !== 'all';

  const resetFilters = useCallback(() => {
    setQuery('');
    setLanguage('all');
    setTopic('all');
    setViewFilter('all');
    setPage(1);
  }, []);

  const handleSync = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (syncing) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setSyncing(true);
      setSyncError(null);
      setTruncatedWarning(false);
      setConfirmClear(false);
      setProgress({ page: 1, reposLoaded: 0, hasMore: false });

      const result = await syncGithubStars({
        username: usernameInput,
        previousSnapshot: snapshot,
        perPage: DEFAULT_PER_PAGE,
        maxPages: DEFAULT_MAX_PAGES,
        signal: controller.signal,
        onProgress: (p, reposLoaded, hasMore) => {
          setProgress({ page: p, reposLoaded, hasMore });
        },
      });

      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSyncing(false);
      setProgress(null);

      if (result.rateLimit) {
        setRateLimit(result.rateLimit);
      }

      if (!result.ok) {
        setSyncError(result.error);
        return;
      }

      saveStarsSnapshot(result.snapshot);
      setSnapshot(result.snapshot);
      setUsernameInput(result.snapshot.username);
      setTruncatedWarning(result.truncatedByMaxPages);
      setPage(1);
      setLanguage('all');
      setTopic('all');
      setViewFilter('all');

      if (result.snapshot.repos.length > 0) {
        setSelectedRepoId(result.snapshot.repos[0].id);
      } else {
        setSelectedRepoId(null);
      }
    },
    [syncing, usernameInput, snapshot],
  );

  const handleCancelSync = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleClearCollection = useCallback(() => {
    abortRef.current?.abort();
    clearStarsSnapshot();
    setSnapshot(null);
    setSyncError(null);
    setTruncatedWarning(false);
    setSelectedRepoId(null);
    setMobileDetailOpen(false);
    setConfirmClear(false);
    resetFilters();
    setRateLimit(null);
  }, [resetFilters]);

  const handleSelectRepo = useCallback((repo: StarredRepo) => {
    setSelectedRepoId(repo.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  }, []);

  const handleListKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (pageRepos.length === 0) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;

      const currentIdx = pageRepos.findIndex((r) => r.id === selectedRepoId);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIdx = currentIdx < pageRepos.length - 1 ? currentIdx + 1 : 0;
        setSelectedRepoId(pageRepos[nextIdx].id);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIdx = currentIdx > 0 ? currentIdx - 1 : pageRepos.length - 1;
        setSelectedRepoId(pageRepos[prevIdx].id);
      } else if (e.key === 'Enter' && currentIdx >= 0) {
        handleSelectRepo(pageRepos[currentIdx]);
      }
    },
    [pageRepos, selectedRepoId, handleSelectRepo],
  );

  const addedCount = snapshot?.lastDiff?.addedIds.length ?? 0;
  const removedCount = snapshot?.lastDiff?.removedIds.length ?? 0;
  const rangeStart = filteredRepos.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredRepos.length);

  return (
    <MotionConfig
      reducedMotion={
        motionMode === 'reduced' ? 'always' : motionMode === 'full' ? 'never' : 'user'
      }
    >
      <div className="flex min-h-dvh flex-col bg-[#07090D] text-[#e6eaf0]">
        {/* Top bar */}
        <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0E14]/95 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/home"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] border border-white/[0.08] bg-[#0f141c] px-2.5 text-xs text-[#b0b9c6] transition-colors hover:border-white/[0.16] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Home</span>
              </Link>
              <div className="flex items-center gap-2 whitespace-nowrap">
                <MoiraiMark size={17} />
                <span className="font-display text-sm font-semibold tracking-[0.18em] text-[#f0f3f7]">
                  STARS
                </span>
              </div>
              <span className="hidden border-l border-white/[0.1] pl-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#6f7b8d] md:inline">
                GitHub Sync
              </span>
            </div>

            <nav aria-label="Workspace links" className="hidden items-center gap-5 md:flex">
              <Link href="/atlas" className="text-[12.5px] font-medium text-[#b0b9c6] hover:text-white">
                Atlas
              </Link>
              <Link href="/observatory?returnTo=/stars" className="text-[12.5px] font-medium text-[#b0b9c6] hover:text-white">
                Observatory
              </Link>
              <Link href="/lab?returnTo=/stars" className="text-[12.5px] font-medium text-[#b0b9c6] hover:text-white">
                Laboratory
              </Link>
            </nav>

            <div className="flex items-center gap-2 lg:hidden">
              {selectedRepo && (
                <button
                  type="button"
                  onClick={() => setMobileDetailOpen((v) => !v)}
                  aria-expanded={mobileDetailOpen}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2.5 text-xs text-[#d5dce6]"
                >
                  <PanelRight className="h-3.5 w-3.5" />
                  Details
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main container */}
        <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-5 sm:px-6">
          {/* Sync controls header */}
          <section className="rounded-[4px] border border-white/[0.08] bg-[#0c1016] p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <h1 className="font-display text-lg font-semibold tracking-tight text-[#f4f7fa] sm:text-xl">
                  GitHub Stars Sync
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#8893a3]">
                  Import public starred repositories by username using unauthenticated GitHub REST access.
                  Stored locally in your browser — no account, server, or token required.
                </p>
              </div>

              <form onSubmit={handleSync} className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-[#6f7b8d]">
                    @
                  </span>
                  <input
                    ref={usernameRef}
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="github-username"
                    aria-label="GitHub username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-9 w-full rounded-[3px] border border-white/[0.12] bg-[#07090D] pr-3 pl-7 font-mono text-xs text-[#f0f3f7] placeholder:text-[#5c6778] focus:border-[#56c2d6]/70 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {syncing ? (
                    <button
                      type="button"
                      onClick={handleCancelSync}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] border border-[#f59e0b]/45 bg-[#1b160d] px-3.5 text-xs font-medium text-[#fcd34d] transition-colors hover:bg-[#261f12]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] border border-[#56c2d6]/55 bg-[#56c2d6]/16 px-4 text-xs font-medium text-[#e1f6fa] transition-colors hover:bg-[#56c2d6]/26 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!hydrated}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {snapshot ? 'Sync stars' : 'Import stars'}
                    </button>
                  )}

                  {snapshot && !confirmClear && (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      aria-label="Clear local collection"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-3 text-xs text-[#9aa5b4] transition-colors hover:border-[#ef4444]/45 hover:text-[#fca5a5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Clear</span>
                    </button>
                  )}

                  {snapshot && confirmClear && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleClearCollection}
                        className="h-9 rounded-[3px] border border-[#ef4444]/55 bg-[#231215] px-3 text-xs font-medium text-[#fca5a5] hover:bg-[#2e171b]"
                      >
                        Confirm clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-9 rounded-[3px] border border-white/[0.1] px-2.5 text-xs text-[#9aa5b4] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </form>
            </div>

            {/* Live sync progress */}
            <AnimatePresence>
              {syncing && progress && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: MOTION_TIMINGS.controlMs / 1000 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 flex items-center gap-2.5 rounded-[3px] border border-[#56c2d6]/30 bg-[#0b151b] px-3 py-2 text-xs text-[#c7eef5]">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#56c2d6]" />
                    <span className="font-mono tabular-nums">
                      Fetching page {progress.page} · {formatNumber(progress.reposLoaded)} repositories loaded…
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Sync error */}
            <AnimatePresence>
              {syncError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: MOTION_TIMINGS.controlMs / 1000 }}
                  role="alert"
                  className="mt-3 flex items-start gap-2.5 rounded-[3px] border border-[#ef4444]/40 bg-[#1a0f12] px-3 py-2.5 text-xs text-[#fecaca]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f87171]" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="leading-relaxed">{syncError.message}</p>
                    {syncError.kind === 'rate_limited' && (
                      <p className="text-[11px] text-[#fca5a5]/80">
                        GitHub limits unauthenticated requests to 60 per hour per IP address.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSyncError(null)}
                    aria-label="Dismiss error"
                    className="p-0.5 text-[#fca5a5]/70 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Truncation safety notice */}
            {truncatedWarning && (
              <div className="mt-3 flex items-start gap-2.5 rounded-[3px] border border-[#f59e0b]/40 bg-[#1b160d] px-3 py-2 text-xs text-[#fde68a]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fbbf24]" />
                <p className="leading-relaxed">
                  Stopped after {DEFAULT_MAX_PAGES} pages ({DEFAULT_MAX_PAGES * DEFAULT_PER_PAGE} repositories)
                  to protect the unauthenticated API quota. Removal detection was skipped for this sync so
                  unfetched repositories are not misreported as removed.
                </p>
              </div>
            )}

            {/* Real sync telemetry strip */}
            {snapshot && (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.06] pt-3 text-[11.5px] text-[#9aa5b4]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#6f7b8d]">Account</span>
                  <span className="font-mono text-[#f0f3f7]">@{snapshot.username}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#6f7b8d]">Cached</span>
                  <span className="font-mono tabular-nums text-[#f0f3f7]">
                    {formatNumber(snapshot.repos.length)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3 w-3 text-[#6f7b8d]" />
                  <span>Synced {formatSyncTime(snapshot.syncedAtIso)}</span>
                </div>
                {snapshot.lastDiff && (addedCount > 0 || removedCount > 0) && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setViewFilter(viewFilter === 'added' ? 'all' : 'added');
                        setPage(1);
                      }}
                      className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums transition-colors ${
                        viewFilter === 'added'
                          ? 'border-[#22c55e]/60 bg-[#0f2419] text-[#86efac]'
                          : 'border-[#22c55e]/25 bg-[#0b1912] text-[#86efac]/90 hover:border-[#22c55e]/50'
                      }`}
                    >
                      +{addedCount} added
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewFilter(viewFilter === 'removed' ? 'all' : 'removed');
                        setPage(1);
                      }}
                      className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums transition-colors ${
                        viewFilter === 'removed'
                          ? 'border-[#f59e0b]/60 bg-[#23190c] text-[#fcd34d]'
                          : 'border-[#f59e0b]/25 bg-[#19130a] text-[#fcd34d]/90 hover:border-[#f59e0b]/50'
                      }`}
                    >
                      −{removedCount} removed
                    </button>
                  </div>
                )}
                {rateLimit && rateLimit.remaining !== null && rateLimit.limit !== null && (
                  <div className="ml-auto flex items-center gap-1.5 font-mono text-[10.5px] tabular-nums text-[#7c8c9f]">
                    <span>API quota</span>
                    <span className={rateLimit.remaining <= 10 ? 'text-[#fca5a5]' : 'text-[#b0b9c6]'}>
                      {rateLimit.remaining}/{rateLimit.limit}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Empty state before first sync */}
          {!snapshot && (
            <section className="mt-5 flex flex-1 flex-col items-center justify-center rounded-[4px] border border-white/[0.08] bg-[#0a0d12] px-6 py-16 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-[4px] border border-[#56c2d6]/30 bg-[#0d1820] text-[#56c2d6]">
                <Star className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold text-[#f0f3f7]">
                No starred repositories cached yet
              </h2>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-[#8893a3]">
                Enter any public GitHub username above to fetch its starred repositories directly from{' '}
                <span className="font-mono text-[#c5d0dc]">api.github.com</span>. Re-sync later to detect
                newly starred and removed repositories.
              </p>
              <dl className="mt-6 grid w-full max-w-lg grid-cols-1 gap-2 text-left text-[11.5px] sm:grid-cols-3">
                <div className="rounded-[3px] border border-white/[0.06] bg-[#0f131a] p-3">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6f7b8d]">Storage</dt>
                  <dd className="mt-1 text-[#d5dce6]">Browser localStorage only</dd>
                </div>
                <div className="rounded-[3px] border border-white/[0.06] bg-[#0f131a] p-3">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6f7b8d]">Access</dt>
                  <dd className="mt-1 text-[#d5dce6]">Public data, no OAuth/PAT</dd>
                </div>
                <div className="rounded-[3px] border border-white/[0.06] bg-[#0f131a] p-3">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6f7b8d]">Safety cap</dt>
                  <dd className="mt-1 text-[#d5dce6]">{DEFAULT_MAX_PAGES * DEFAULT_PER_PAGE} repos / sync</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => usernameRef.current?.focus()}
                className="mt-6 inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#56c2d6]/45 bg-[#56c2d6]/12 px-4 text-xs font-medium text-[#d8f3f8] hover:bg-[#56c2d6]/20"
              >
                Enter GitHub username
              </button>
            </section>
          )}

          {/* Loaded repository list + detail inspector */}
          {snapshot && (
            <div className="mt-4 grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
              {/* Left pane: search, filters, paginated list */}
              <section className="flex min-w-0 flex-col rounded-[4px] border border-white/[0.08] bg-[#0b0f15]">
                {/* Filter toolbar */}
                <div className="space-y-2.5 border-b border-white/[0.08] p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6f7b8d]" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Filter by name, description, language, or topic…"
                        aria-label="Filter repositories"
                        className="h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#07090D] pr-8 pl-8 text-xs text-[#f0f3f7] placeholder:text-[#5c6778] focus:border-[#56c2d6]/65 focus:outline-none"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('');
                            setPage(1);
                          }}
                          aria-label="Clear filter query"
                          className="absolute top-1/2 right-2 -translate-y-1/2 p-0.5 text-[#6f7b8d] hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Segmented diff filter */}
                    <div
                      role="group"
                      aria-label="Sync status filter"
                      className="inline-flex h-9 shrink-0 items-center rounded-[3px] border border-white/[0.1] bg-[#07090D] p-0.5"
                    >
                      {([
                        { id: 'all', label: 'All', count: snapshot.repos.length },
                        { id: 'added', label: 'Added', count: addedCount },
                        { id: 'removed', label: 'Removed', count: removedCount },
                      ] as const).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setViewFilter(tab.id);
                            setPage(1);
                          }}
                          aria-pressed={viewFilter === tab.id}
                          className={`inline-flex h-full items-center gap-1 rounded-[2px] px-2.5 text-[11px] font-medium transition-colors ${
                            viewFilter === tab.id
                              ? 'bg-[#1a2431] text-[#f0f3f7]'
                              : 'text-[#8893a3] hover:text-[#d5dce6]'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className="font-mono text-[10px] tabular-nums text-[#6f7b8d]">
                            {tab.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by language"
                      value={language}
                      onChange={(e) => {
                        setLanguage(e.target.value);
                        setPage(1);
                      }}
                      className="h-8 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-[11.5px] text-[#d5dce6] focus:border-[#56c2d6]/60 focus:outline-none"
                    >
                      <option value="all">All languages</option>
                      {languages.map((item) => (
                        <option key={item.language} value={item.language}>
                          {item.language} ({item.count})
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filter by topic"
                      value={topic}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        setPage(1);
                      }}
                      className="h-8 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-[11.5px] text-[#d5dce6] focus:border-[#56c2d6]/60 focus:outline-none"
                    >
                      <option value="all">All topics</option>
                      {topics.map((item) => (
                        <option key={item.topic} value={item.topic}>
                          #{item.topic} ({item.count})
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Sort repositories"
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value as StarsSortKey);
                        setPage(1);
                      }}
                      className="h-8 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-[11.5px] text-[#d5dce6] focus:border-[#56c2d6]/60 focus:outline-none"
                    >
                      <option value="stars_desc">Most stars</option>
                      <option value="updated_desc">Recently updated</option>
                      <option value="name_asc">Name (A–Z)</option>
                      <option value="language_asc">Language (A–Z)</option>
                    </select>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="ml-auto text-[11.5px] text-[#7dd3e2] hover:underline"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                </div>

                {/* Repository rows */}
                <div
                  role="listbox"
                  aria-label="Starred repositories"
                  tabIndex={0}
                  onKeyDown={handleListKeyDown}
                  className="flex-1 divide-y divide-white/[0.06] focus:outline-none"
                >
                  {pageRepos.length === 0 ? (
                    <div className="px-6 py-12 text-center text-xs text-[#8893a3]">
                      {viewFilter === 'added'
                        ? 'No newly starred repositories were detected in the last sync.'
                        : viewFilter === 'removed'
                          ? 'No removed repositories were detected in the last sync.'
                          : 'No repositories match your current search and filters.'}
                    </div>
                  ) : (
                    pageRepos.map((repo) => {
                      const isSelected = repo.id === selectedRepoId;
                      const isAdded = viewFilter !== 'removed' && addedIdSet.has(repo.id);
                      const isRemoved = viewFilter === 'removed' || removedIdSet.has(repo.id);

                      return (
                        <button
                          key={repo.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectRepo(repo)}
                          className={`block w-full px-4 py-3 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#101c24] shadow-[inset_2px_0_0_#56c2d6]'
                              : 'hover:bg-white/[0.025]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`truncate font-mono text-[12.5px] font-medium ${
                                    isSelected ? 'text-[#e1f6fa]' : 'text-[#f0f3f7]'
                                  }`}
                                >
                                  {repo.fullName}
                                </span>
                                {isAdded && (
                                  <span className="rounded-[2px] border border-[#22c55e]/35 bg-[#0f2419] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#86efac]">
                                    New
                                  </span>
                                )}
                                {isRemoved && (
                                  <span className="rounded-[2px] border border-[#f59e0b]/35 bg-[#23190c] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#fcd34d]">
                                    Removed
                                  </span>
                                )}
                                {repo.archived && (
                                  <span className="inline-flex items-center gap-1 rounded-[2px] border border-white/[0.12] bg-[#141922] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9aa5b4]">
                                    <Archive className="h-2.5 w-2.5" />
                                    Archived
                                  </span>
                                )}
                              </div>
                              {repo.description && (
                                <p className="mt-1 line-clamp-1 text-xs text-[#8e99aa]">
                                  {repo.description}
                                </p>
                              )}
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#7c8c9f]">
                                {repo.language && <span>{repo.language}</span>}
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <Star className="h-3 w-3 text-[#6f7b8d]" />
                                  {formatNumber(repo.stars)}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <GitFork className="h-3 w-3 text-[#6f7b8d]" />
                                  {formatNumber(repo.forks)}
                                </span>
                                {repo.topics.slice(0, 3).map((t) => (
                                  <span
                                    key={t}
                                    className="font-mono text-[10px] text-[#6d94a3]"
                                  >
                                    #{t}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Pagination bar */}
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-2.5 text-[11.5px] text-[#8893a3]">
                  <span className="font-mono tabular-nums">
                    {filteredRepos.length === 0
                      ? '0 results'
                      : `${formatNumber(rangeStart)}–${formatNumber(rangeEnd)} of ${formatNumber(filteredRepos.length)}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#d5dce6] hover:border-white/[0.2] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <span className="min-w-[68px] text-center font-mono text-[11px] tabular-nums text-[#b0b9c6]">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#d5dce6] hover:border-white/[0.2] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </section>

              {/* Desktop sticky detail inspector */}
              <aside
                aria-label="Repository details"
                className="hidden h-fit rounded-[4px] border border-white/[0.08] bg-[#0b0f15] p-4 lg:sticky lg:top-[76px] lg:block"
              >
                <RepoDetailPanel
                  repo={selectedRepo}
                  isAdded={selectedRepo ? addedIdSet.has(selectedRepo.id) : false}
                  isRemoved={selectedRepo ? removedIdSet.has(selectedRepo.id) : false}
                  onSelectTopic={(t) => {
                    setTopic(t);
                    setPage(1);
                  }}
                />
              </aside>
            </div>
          )}
        </main>

        {/* Mobile/tablet detail drawer */}
        <AnimatePresence>
          {mobileDetailOpen && selectedRepo && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.button
                type="button"
                aria-label="Close repository details"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION_TIMINGS.controlMs / 1000 }}
                onClick={() => setMobileDetailOpen(false)}
                className="absolute inset-0 bg-black/65"
              />
              <motion.aside
                aria-label="Repository details"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: MOTION_TIMINGS.sectionMs / 1000, ease: MOTION_TIMINGS.ease }}
                className="absolute top-0 right-0 bottom-0 w-full max-w-sm overflow-y-auto border-l border-white/[0.1] bg-[#0b0f15] p-4"
              >
                <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7c8c9f]">
                    Repository details
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileDetailOpen(false)}
                    aria-label="Close details panel"
                    className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-white/[0.1] text-[#b0b9c6]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <RepoDetailPanel
                  repo={selectedRepo}
                  isAdded={addedIdSet.has(selectedRepo.id)}
                  isRemoved={removedIdSet.has(selectedRepo.id)}
                  onSelectTopic={(t) => {
                    setTopic(t);
                    setPage(1);
                    setMobileDetailOpen(false);
                  }}
                />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

interface RepoDetailPanelProps {
  repo: StarredRepo | null;
  isAdded: boolean;
  isRemoved: boolean;
  onSelectTopic: (topic: string) => void;
}

function RepoDetailPanel({ repo, isAdded, isRemoved, onSelectTopic }: RepoDetailPanelProps) {
  if (!repo) {
    return (
      <div className="py-10 text-center text-xs text-[#7c8c9f]">
        Select a repository from the list to inspect its metadata and links.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#6f7b8d]">
            {repo.owner}
          </span>
          {isAdded && (
            <span className="rounded-[2px] border border-[#22c55e]/35 bg-[#0f2419] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#86efac]">
              Newly starred
            </span>
          )}
          {isRemoved && (
            <span className="rounded-[2px] border border-[#f59e0b]/35 bg-[#23190c] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#fcd34d]">
              Removed on last sync
            </span>
          )}
          {repo.archived && (
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-white/[0.12] bg-[#141922] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9aa5b4]">
              <Archive className="h-2.5 w-2.5" />
              Archived
            </span>
          )}
        </div>
        <h2 className="mt-1 break-all font-display text-lg font-semibold text-[#f4f7fa]">
          {repo.name}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#a6b1c0]">
          {repo.description ?? 'No description provided.'}
        </p>
      </div>

      {/* Primary actions */}
      <div className="flex flex-wrap gap-2">
        <a
          href={repo.htmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-[#56c2d6]/50 bg-[#56c2d6]/14 px-3.5 text-xs font-medium text-[#e1f6fa] transition-colors hover:bg-[#56c2d6]/24"
        >
          <span>View on GitHub</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {repo.homepage && (
          <a
            href={repo.homepage}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-white/[0.12] bg-[#10151d] px-3 text-xs text-[#d5dce6] transition-colors hover:border-white/[0.24] hover:text-white"
          >
            <Globe className="h-3.5 w-3.5 text-[#7c8c9f]" />
            <span>Homepage</span>
          </a>
        )}
      </div>

      {/* Structured metadata grid */}
      <dl className="grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-4 text-xs">
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            <Star className="h-3 w-3" />
            Stars
          </dt>
          <dd className="mt-1 font-mono text-sm tabular-nums text-[#f0f3f7]">
            {formatNumber(repo.stars)}
          </dd>
        </div>
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            <GitFork className="h-3 w-3" />
            Forks
          </dt>
          <dd className="mt-1 font-mono text-sm tabular-nums text-[#f0f3f7]">
            {formatNumber(repo.forks)}
          </dd>
        </div>
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            Language
          </dt>
          <dd className="mt-1 text-[#e6eaf0]">{repo.language ?? 'Unknown'}</dd>
        </div>
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            <Scale className="h-3 w-3" />
            License
          </dt>
          <dd className="mt-1 font-mono text-[#e6eaf0]">{repo.license ?? '—'}</dd>
        </div>
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            Updated
          </dt>
          <dd className="mt-1 font-mono text-[11.5px] tabular-nums text-[#d5dce6]">
            {formatDate(repo.updatedAt)}
          </dd>
        </div>
        <div className="rounded-[3px] border border-white/[0.06] bg-[#0f141c] p-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6f7b8d]">
            Last push
          </dt>
          <dd className="mt-1 font-mono text-[11.5px] tabular-nums text-[#d5dce6]">
            {formatDate(repo.pushedAt)}
          </dd>
        </div>
      </dl>

      {/* Topics */}
      <div className="border-t border-white/[0.06] pt-4">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6f7b8d]">
          <Tag className="h-3 w-3" />
          Topics ({repo.topics.length})
        </div>
        {repo.topics.length === 0 ? (
          <p className="mt-2 text-xs text-[#6f7b8d]">No topics tagged.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {repo.topics.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onSelectTopic(t)}
                className="rounded-[2px] border border-[#56c2d6]/25 bg-[#0c161c] px-2 py-1 font-mono text-[10.5px] text-[#9adbe8] transition-colors hover:border-[#56c2d6]/60 hover:text-white"
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
