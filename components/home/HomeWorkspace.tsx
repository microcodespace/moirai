'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bookmark,
  Clock,
  FlaskConical,
  Network,
  Search,
  Settings,
  Star,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { DOMAIN_LIST, type TechCatalog } from '@/lib/graph';
import { SCENARIO_SUMMARIES } from '@/lib/observatory/scenarios/registry';
import { EXPERIMENTS } from '@/lib/lab/registry';
import { buildLabShareUrl } from '@/lib/lab/storage';
import { loadStarsSnapshot } from '@/lib/stars/storage';
import type { StarsSnapshot } from '@/lib/stars/types';
import {
  DEFAULT_HOME_SETTINGS,
  clearAllLocalHistory,
  loadHomeSettings,
  readHomeLocalSnapshot,
  saveHomeSettings,
  type HomeLocalSnapshot,
  type MotionPreference,
  type VisualPreference,
} from '@/lib/home/preferences';
import { MOTION_TIMINGS } from '@/lib/glass-tokens';
import { MoiraiMark } from '../brand/MoiraiMark';
import { applyMotionAttribute } from '../shared/MotionPreferenceSync';
import { SiteFooter } from '../landing/SiteFooter';

interface HomeWorkspaceProps {
  catalog: TechCatalog;
}

interface SearchHit {
  id: string;
  label: string;
  meta: string;
  href: string;
}

export function HomeWorkspace({ catalog }: HomeWorkspaceProps) {
  const validNodeIds = useMemo(() => new Set(catalog.nodes.map((n) => n.id)), [catalog.nodes]);
  const nodeNameMap = useMemo(
    () => new Map(catalog.nodes.map((n) => [n.id, n.name])),
    [catalog.nodes],
  );
  const domainCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of catalog.nodes) map.set(n.domain, (map.get(n.domain) ?? 0) + 1);
    return map;
  }, [catalog.nodes]);

  const [snapshot, setSnapshot] = useState<HomeLocalSnapshot>({
    settings: DEFAULT_HOME_SETTINGS,
    hasHistory: false,
    resumeItems: [],
    savedRuns: [],
    journeyProgress: {},
    recentNodeIds: [],
  });
  const [starsSnapshot, setStarsSnapshot] = useState<StarsSnapshot | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmClearRecent, setConfirmClearRecent] = useState(false);

  const searchRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loaded = readHomeLocalSnapshot(validNodeIds, nodeNameMap);
    const loadedStars = loadStarsSnapshot();
    applyMotionAttribute(loaded.settings.motionMode);
    queueMicrotask(() => {
      if (cancelled) return;
      setSnapshot(loaded);
      setStarsSnapshot(loadedStars);
    });
    return () => {
      cancelled = true;
    };
  }, [validNodeIds, nodeNameMap]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const searchResults = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];

    for (const n of catalog.nodes) {
      const hay = `${n.name} ${n.aliases.join(' ')} ${n.domain}`.toLowerCase();
      if (hay.includes(q)) {
        hits.push({
          id: `node:${n.id}`,
          label: n.name,
          meta: `Atlas · ${n.domain}`,
          href: `/atlas?node=${encodeURIComponent(n.id)}`,
        });
      }
      if (hits.length >= 6) break;
    }

    for (const s of SCENARIO_SUMMARIES) {
      if (`${s.title} ${s.question}`.toLowerCase().includes(q)) {
        hits.push({
          id: `scn:${s.id}`,
          label: s.title,
          meta: `Journey · ${s.stepCount} steps`,
          href: `/observatory?scenario=${encodeURIComponent(s.id)}&returnTo=/home`,
        });
      }
    }

    for (const exp of EXPERIMENTS) {
      if (`${exp.title} ${exp.summary} ${exp.category}`.toLowerCase().includes(q)) {
        hits.push({
          id: `exp:${exp.id}`,
          label: exp.title,
          meta: `Lab · ${exp.code}`,
          href: `/lab?exp=${encodeURIComponent(exp.id)}&returnTo=/home`,
        });
      }
    }

    return hits.slice(0, 12);
  }, [searchQuery, catalog.nodes]);

  const handleMotionChange = (next: MotionPreference) => {
    const updated = { ...snapshot.settings, motionMode: next };
    saveHomeSettings(updated);
    applyMotionAttribute(next);
    setSnapshot((prev) => ({ ...prev, settings: updated }));
  };

  const handleVisualChange = (next: VisualPreference) => {
    const updated = { ...snapshot.settings, visualMode: next };
    saveHomeSettings(updated);
    setSnapshot((prev) => ({ ...prev, settings: updated }));
  };

  const handleClearRecent = () => {
    const current = loadHomeSettings();
    const updated = { ...current, recentNodeIds: [] };
    saveHomeSettings(updated);
    setConfirmClearRecent(false);
    setSnapshot((prev) => ({
      ...prev,
      settings: updated,
      recentNodeIds: [],
      hasHistory: prev.resumeItems.length > 0 || prev.savedRuns.length > 0,
    }));
  };

  const handleHistoryCleared = () => {
    clearAllLocalHistory();
    setStarsSnapshot(null);
    setSnapshot({
      settings: { ...DEFAULT_HOME_SETTINGS },
      hasHistory: false,
      resumeItems: [],
      savedRuns: [],
      journeyProgress: {},
      recentNodeIds: [],
    });
  };

  return (
    <MotionConfig
      reducedMotion={
        snapshot.settings.motionMode === 'reduced'
          ? 'always'
          : snapshot.settings.motionMode === 'full'
            ? 'never'
            : 'user'
      }
    >
      <div className="flex min-h-dvh flex-col bg-[#090b0e] text-[#e6eaf0]">
        {/* Header */}
        <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0b0e14]/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[#f0f3f7] hover:text-white"
            >
              <MoiraiMark size={18} />
              <span className="font-display text-sm font-semibold tracking-[0.2em]">MOIRAI</span>
            </Link>

            {/* Global search */}
            <div ref={searchRef} className="relative min-w-0 max-w-md flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6f7b8d]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search nodes, journeys, experiments…"
                aria-label="Global MOIRAI search"
                className="h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#11161f] pr-8 pl-9 text-xs text-[#e6eaf0] placeholder:text-[#6f7b8d] focus:border-[#56c2d6]/60 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 p-0.5 text-[#6f7b8d] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              <AnimatePresence>
                {searchOpen && searchQuery.trim().length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.99 }}
                    transition={{ duration: MOTION_TIMINGS.controlMs / 1000 }}
                    className="glass-panel absolute top-[calc(100%+6px)] right-0 left-0 z-50 max-h-80 overflow-y-auto rounded-[4px] p-1.5"
                  >
                    {searchResults.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-[#8893a3]">
                        No matches for &ldquo;{searchQuery}&rdquo;.
                      </div>
                    ) : (
                      searchResults.map((hit) => (
                        <Link
                          key={hit.id}
                          href={hit.href}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between gap-2 rounded-[3px] px-3 py-2 text-xs hover:bg-white/[0.06]"
                        >
                          <span className="truncate font-medium text-[#f0f3f7]">{hit.label}</span>
                          <span className="shrink-0 font-mono text-[10px] text-[#8893a3]">
                            {hit.meta}
                          </span>
                        </Link>
                      ))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <nav aria-label="Workspace navigation" className="hidden items-center gap-5 md:flex">
              <Link
                href="/atlas"
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] hover:text-white"
              >
                Atlas
              </Link>
              <Link
                href="/observatory?scenario=browser-to-website&returnTo=/home"
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] hover:text-white"
              >
                Journeys
              </Link>
              <Link
                href="/observatory?returnTo=/home"
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] hover:text-white"
              >
                Observatory
              </Link>
              <Link
                href="/lab?returnTo=/home"
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] hover:text-white"
              >
                Laboratory
              </Link>
              <Link
                href="/stars"
                className="shrink-0 whitespace-nowrap text-[13px] font-medium text-[#b0b9c6] hover:text-white"
              >
                Stars
              </Link>
            </nav>

            {/* Settings dropdown */}
            <div ref={settingsRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-expanded={settingsOpen}
                aria-label="Motion and visualization settings"
                className="glass-control flex h-9 w-9 items-center justify-center rounded-[3px] text-[#b0b9c6] hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </button>

              <AnimatePresence>
                {settingsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: MOTION_TIMINGS.controlMs / 1000 }}
                    className="glass-panel absolute top-[calc(100%+6px)] right-0 z-50 w-64 rounded-[4px] p-3.5 text-xs"
                  >
                    <div className="font-semibold text-[#f0f3f7]">Preferences</div>
                    <div className="mt-3 space-y-3">
                      <div>
                        <label htmlFor="home-motion" className="block text-[11px] text-[#8893a3]">
                          Motion
                        </label>
                        <select
                          id="home-motion"
                          value={snapshot.settings.motionMode}
                          onChange={(e) => handleMotionChange(e.target.value as MotionPreference)}
                          className="mt-1 h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#e6eaf0]"
                        >
                          <option value="system">System default</option>
                          <option value="reduced">Reduced motion</option>
                          <option value="full">Full motion</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="home-visual" className="block text-[11px] text-[#8893a3]">
                          Visualization mode
                        </label>
                        <select
                          id="home-visual"
                          value={snapshot.settings.visualMode}
                          onChange={(e) => handleVisualChange(e.target.value as VisualPreference)}
                          className="mt-1 h-9 w-full rounded-[3px] border border-white/[0.1] bg-[#10151d] px-2 text-xs text-[#e6eaf0]"
                        >
                          <option value="2d">2D schematic</option>
                          <option value="spatial">Spatial 3D when supported</option>
                        </select>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-10 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#f4f7fa] sm:text-3xl">
                Home workspace
              </h1>
              <p className="mt-1 text-sm text-[#8893a3]">
                Local-first hub across the atlas, walkthroughs, architecture models, and lab.
              </p>
            </div>
            <Link
              href="/atlas"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[3px] border border-[#56c2d6]/55 bg-[#56c2d6]/16 px-4 text-sm font-medium text-[#e1f6fa] hover:bg-[#56c2d6]/26"
            >
              Open atlas
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Continue exploring — hidden entirely when there is no local history */}
          {snapshot.resumeItems.length > 0 && (
            <section aria-labelledby="continue-heading">
              <h2 id="continue-heading" className="text-sm font-semibold text-[#f0f3f7]">
                Continue exploring
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                {snapshot.resumeItems.map((item) => {
                  const Icon =
                    item.kind === 'node'
                      ? Network
                      : item.kind === 'journey'
                        ? Activity
                        : FlaskConical;
                  return (
                    <div
                      key={`${item.kind}-${item.title}`}
                      className="flex flex-col justify-between rounded-[4px] border border-[#56c2d6]/30 bg-[#0d141c] p-4"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#56c2d6]">
                          <Icon className="h-3.5 w-3.5" />
                          <span className="capitalize">{item.kind}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-[#f0f3f7]">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 font-mono text-[11px] text-[#8893a3]">
                          {item.subtitle}
                        </p>
                      </div>
                      <Link
                        href={item.href}
                        className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#7dd3e2] hover:text-[#c7f2f9]"
                      >
                        Resume
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Explore the atlas */}
          <section aria-labelledby="home-atlas-heading">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="home-atlas-heading" className="text-sm font-semibold text-[#f0f3f7]">
                Explore the atlas
              </h2>
              <Link href="/atlas" className="text-xs font-medium text-[#7dd3e2] hover:underline">
                View all {catalog.nodes.length} nodes
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {DOMAIN_LIST.map((domain) => (
                <Link
                  key={domain.id}
                  href={`/atlas?domain=${encodeURIComponent(domain.id)}`}
                  className="flex items-baseline justify-between gap-2 rounded-[4px] border border-white/[0.08] bg-[#0c1016] px-3.5 py-3 transition-colors hover:border-[#56c2d6]/45 hover:bg-[#101620]"
                >
                  <span className="truncate text-xs font-medium text-[#e6eaf0]">
                    {domain.shortLabel}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums text-[#8893a3]">
                    {domainCounts.get(domain.id) ?? 0}
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Guided journeys (Observatory walkthroughs) */}
          <section aria-labelledby="home-journeys-heading">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="home-journeys-heading" className="text-sm font-semibold text-[#f0f3f7]">
                Guided journeys
              </h2>
              <Link
                href="/observatory?returnTo=/home"
                className="text-xs font-medium text-[#7dd3e2] hover:underline"
              >
                Open observatory
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SCENARIO_SUMMARIES.map((scn) => {
                const savedStep = snapshot.journeyProgress[scn.id];
                return (
                  <Link
                    key={scn.id}
                    href={`/observatory?scenario=${encodeURIComponent(scn.id)}&returnTo=/home`}
                    className="flex flex-col justify-between rounded-[4px] border border-white/[0.08] bg-[#0c1016] p-4 transition-colors hover:border-[#56c2d6]/45 hover:bg-[#101620]"
                  >
                    <div>
                      <div className="flex items-center justify-between font-mono text-[10.5px] text-[#8893a3]">
                        <span>{scn.code}</span>
                        <span className="tabular-nums">
                          {savedStep
                            ? `Step ${Math.min(savedStep, scn.stepCount)}/${scn.stepCount}`
                            : `${scn.stepCount} steps`}
                        </span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-[#f0f3f7]">{scn.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#8893a3]">{scn.question}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Laboratory & Saved Runs */}
          <section aria-labelledby="home-lab-heading">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="home-lab-heading" className="text-sm font-semibold text-[#f0f3f7]">
                Laboratory
              </h2>
              <Link
                href="/lab?returnTo=/home"
                className="text-xs font-medium text-[#7dd3e2] hover:underline"
              >
                Open lab workspace
              </Link>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {EXPERIMENTS.map((exp) => (
                <Link
                  key={exp.id}
                  href={`/lab?exp=${encodeURIComponent(exp.id)}&returnTo=/home`}
                  className="flex flex-col justify-between rounded-[4px] border border-white/[0.08] bg-[#0c1016] p-4 transition-colors hover:border-[#56c2d6]/45 hover:bg-[#101620]"
                >
                  <div>
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-[#8893a3]">
                      <span>{exp.code}</span>
                      <span>{exp.category}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#f0f3f7]">{exp.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#8893a3]">
                      {exp.summary}
                    </p>
                  </div>
                </Link>
              ))}
            </div>

            {snapshot.savedRuns.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#b0b9c6]">
                  <Bookmark className="h-3.5 w-3.5 text-[#56c2d6]" />
                  Saved lab runs ({snapshot.savedRuns.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {snapshot.savedRuns.slice(0, 6).map((run) => {
                    const url = `${buildLabShareUrl(run.experimentId, run.config, run.seed, 0)}&returnTo=/home`;
                    return (
                      <Link
                        key={run.id}
                        href={url}
                        className="flex items-center justify-between gap-2 rounded-[4px] border border-white/[0.08] bg-[#0e131b] px-3 py-2.5 text-xs hover:border-[#56c2d6]/45"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#f0f3f7]">{run.name}</div>
                          <div className="font-mono text-[10px] text-[#8893a3]">
                            {run.experimentId} · seed {run.seed}
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#7dd3e2]">Reopen</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* GitHub Stars Sync summary */}
          <section aria-labelledby="home-stars-heading">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="home-stars-heading" className="text-sm font-semibold text-[#f0f3f7]">
                GitHub Stars
              </h2>
              <Link href="/stars" className="text-xs font-medium text-[#7dd3e2] hover:underline">
                {starsSnapshot ? 'Manage sync' : 'Import public stars'}
              </Link>
            </div>
            <Link
              href="/stars"
              className="mt-3 flex flex-col gap-3 rounded-[4px] border border-white/[0.08] bg-[#0c1016] p-4 transition-colors hover:border-[#56c2d6]/45 hover:bg-[#101620] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[#56c2d6]/30 bg-[#0d1820] text-[#56c2d6]">
                  <Star className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#f0f3f7]">
                    {starsSnapshot
                      ? `@${starsSnapshot.username} · ${starsSnapshot.repos.length.toLocaleString()} starred repositories`
                      : 'Sync public GitHub starred repositories'}
                  </div>
                  <p className="mt-0.5 text-xs text-[#8893a3]">
                    {starsSnapshot
                      ? `Last synced ${new Date(starsSnapshot.syncedAtIso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                      : 'Client-side unauthenticated import with search, filters, and change detection.'}
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#7dd3e2]">
                {starsSnapshot ? 'Open collection' : 'Open Stars'}
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          </section>

          {/* Recently viewed */}
          {snapshot.recentNodeIds.length > 0 && (
            <section aria-labelledby="recent-heading">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="recent-heading"
                  className="flex items-center gap-1.5 text-sm font-semibold text-[#f0f3f7]"
                >
                  <Clock className="h-3.5 w-3.5 text-[#8893a3]" />
                  Recently viewed
                </h2>
                {!confirmClearRecent ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearRecent(true)}
                    className="text-xs text-[#8893a3] hover:text-[#fca5a5]"
                  >
                    Clear history
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleClearRecent}
                      className="rounded-[2px] border border-[#ef4444]/50 bg-[#1c1113] px-2 py-0.5 text-[#fca5a5]"
                    >
                      Confirm clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearRecent(false)}
                      className="text-[#8893a3] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {snapshot.recentNodeIds.map((id) => (
                  <Link
                    key={id}
                    href={`/atlas?node=${encodeURIComponent(id)}`}
                    className="rounded-[3px] border border-white/[0.08] bg-[#0c1016] px-3 py-1.5 text-xs text-[#d5dce6] hover:border-[#56c2d6]/45 hover:text-white"
                  >
                    {nodeNameMap.get(id) ?? id}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>

        <SiteFooter
          motionMode={snapshot.settings.motionMode}
          visualMode={snapshot.settings.visualMode}
          onMotionChange={handleMotionChange}
          onVisualChange={handleVisualChange}
          onHistoryCleared={handleHistoryCleared}
        />
      </div>
    </MotionConfig>
  );
}
