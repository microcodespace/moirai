'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Play } from 'lucide-react';
import { CPU_CACHE_EXPERIMENT } from '@/lib/lab/experiments/cpu-cache';
import { buildLabShareUrl } from '@/lib/lab/storage';

const REPRODUCIBLE_SEQUENCE = '0, 4, 16, 0, 32, 0, 16, 48, 0, 4, 64, 0';

export function CacheLabPreviewSection() {
  const [draftAssociativity, setDraftAssociativity] = useState<number>(1);
  const [appliedAssociativity, setAppliedAssociativity] = useState<number>(1);

  const buildConfig = (associativity: number) => ({
    ...CPU_CACHE_EXPERIMENT.defaultConfig,
    capacityBytes: 64,
    lineSizeBytes: 16,
    associativity,
    policy: 'LRU',
    workload: 'custom',
    customAddresses: REPRODUCIBLE_SEQUENCE,
    warmStart: false,
  });

  const runResult = useMemo(
    () => CPU_CACHE_EXPERIMENT.run(buildConfig(appliedAssociativity), 1),
    [appliedAssociativity],
  );

  const isStale = draftAssociativity !== appliedAssociativity;
  const fullLabUrl = useMemo(
    () => `${buildLabShareUrl('cpu-cache', buildConfig(appliedAssociativity), 1, 0)}&returnTo=/`,
    [appliedAssociativity],
  );

  return (
    <section
      id="lab-preview"
      aria-labelledby="lab-heading"
      className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6 lg:py-24"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <p className="text-[12px] font-medium text-[#56c2d6]">04 · Run a cache experiment</p>
          <h2
            id="lab-heading"
            className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#f0f3f7] sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Test CPU cache associativity
          </h2>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#b0b9c6]">
            Change one parameter on a fixed 64-byte cache with 16-byte lines and re-run the same
            reproducible memory trace. Results are simulated by MOIRAI&apos;s model, not measured
            hardware performance.
          </p>

          <div className="mt-6 space-y-3">
            <div>
              <span className="text-xs text-[#8893a3]">Associativity (one variable)</span>
              <div className="mt-2 inline-flex w-full gap-1 rounded-[4px] border border-white/[0.09] bg-[#0c1016] p-1">
                {[1, 2, 4].map((ways) => {
                  const active = draftAssociativity === ways;
                  return (
                    <button
                      key={ways}
                      type="button"
                      onClick={() => setDraftAssociativity(ways)}
                      className={`min-h-[40px] flex-1 rounded-[3px] font-mono text-xs tabular-nums transition-colors duration-150 ${
                        active
                          ? 'border border-[#56c2d6]/45 bg-[#56c2d6]/18 text-[#e1f6fa]'
                          : 'border border-transparent text-[#98a6b8] hover:text-white'
                      }`}
                    >
                      {ways === 1 ? '1-way' : `${ways}-way`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setAppliedAssociativity(draftAssociativity)}
                className="inline-flex h-10 items-center gap-1.5 rounded-[3px] border border-[#56c2d6]/55 bg-[#56c2d6]/18 px-4 text-sm font-medium text-[#e1f6fa] transition-colors duration-150 hover:bg-[#56c2d6]/28"
              >
                <Play className="h-3.5 w-3.5" />
                Run simulation
              </button>
              <Link
                href={fullLabUrl}
                className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[#7dd3e2] hover:text-[#c7f2f9]"
              >
                Open full experiment
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {isStale && (
              <p className="text-xs text-[#f0cf8e]">
                Parameter changed to {draftAssociativity}-way — click Run simulation to update
                results.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-[4px] border border-white/[0.09] bg-[#0c1016] p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.06] pb-3">
            <span className="text-xs font-medium text-[#d5dce6]">
              64B cache · 16B line · {appliedAssociativity}-way · LRU
            </span>
            <span className="font-mono text-[11px] text-[#8893a3]">
              Simulated model estimate
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[3px] border border-white/[0.07] bg-[#10151d] p-3">
              <div className="text-[11px] text-[#8893a3]">Hits</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#86efac]">
                {runResult.metricMap.hits}
              </div>
            </div>
            <div className="rounded-[3px] border border-white/[0.07] bg-[#10151d] p-3">
              <div className="text-[11px] text-[#8893a3]">Misses</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#f0cf8e]">
                {runResult.metricMap.misses}
              </div>
            </div>
            <div className="rounded-[3px] border border-white/[0.07] bg-[#10151d] p-3">
              <div className="text-[11px] text-[#8893a3]">Evictions</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#fca5a5]">
                {runResult.metricMap.evictions}
              </div>
            </div>
            <div className="rounded-[3px] border border-white/[0.07] bg-[#10151d] p-3">
              <div className="text-[11px] text-[#8893a3]">Hit rate</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#7dd3e2]">
                {runResult.metricMap.hitRate}%
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-2 text-[11px] text-[#8893a3]">
              Access trace outcome (byte offsets)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {runResult.events.map((ev) => {
                const cls =
                  ev.kind === 'hit'
                    ? 'border-[#38a169]/45 bg-[#0e1914] text-[#86efac]'
                    : ev.kind === 'eviction'
                      ? 'border-[#ef4444]/45 bg-[#1c1113] text-[#fca5a5]'
                      : 'border-[#d99b38]/45 bg-[#19150e] text-[#f0cf8e]';
                return (
                  <div
                    key={ev.index}
                    className={`rounded-[3px] border px-2 py-1 font-mono text-[10.5px] tabular-nums ${cls}`}
                  >
                    {String(ev.detail.Address ?? ev.title)} · {ev.kind}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
