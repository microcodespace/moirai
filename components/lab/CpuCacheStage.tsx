'use client';

import { motion } from 'motion/react';
import type { CacheEventSnapshot, CacheSummary } from '@/lib/lab/experiments/cpu-cache';
import type { SimulationEvent } from '@/lib/lab/types';

interface CpuCacheStageProps {
  summary: CacheSummary;
  activeEvent: SimulationEvent | null;
  activeStepIndex: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  onSelectStep: (index: number) => void;
}

function formatBin(value: number, bits: number): string {
  if (bits <= 0) return '—';
  const raw = (value >>> 0).toString(2).padStart(bits, '0');
  if (raw.length <= 12) return raw;
  return `${raw.slice(0, 4)}…${raw.slice(-6)}`;
}

export function CpuCacheStage({
  summary,
  activeEvent,
  activeStepIndex,
  isPlaying,
  reducedMotion,
  onSelectStep,
}: CpuCacheStageProps) {
  const snapshot = (activeEvent?.snapshot ?? null) as CacheEventSnapshot | null;
  const grid = snapshot?.grid ?? summary.finalGrid;
  const sequence = snapshot?.sequence ?? summary.sequence;

  const hits = snapshot?.cumulativeHits ?? 0;
  const misses = snapshot?.cumulativeMisses ?? 0;
  const evictions = snapshot?.cumulativeEvictions ?? 0;
  const totalSoFar = hits + misses;
  const hitRate = totalSoFar > 0 ? (hits / totalSoFar) * 100 : 0;

  const outcomeBadge =
    snapshot?.outcome === 'hit'
      ? { label: 'CACHE HIT', cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' }
      : snapshot?.outcome === 'eviction'
        ? { label: 'MISS + EVICTION', cls: 'border-rose-400/40 bg-rose-500/15 text-rose-200' }
        : snapshot?.outcome === 'miss'
          ? { label: 'CACHE MISS', cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200' }
          : null;

  const shouldAnimate = isPlaying && !reducedMotion;

  return (
    <div className="flex flex-col gap-4">
      {/* Geometry & live counters */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Geometry</div>
          <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-100">
            {summary.numSets} sets × {summary.associativity}-way
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {summary.capacity}B · {summary.lineSize}B line · {summary.policy}
          </div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Hits</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-emerald-300">{hits}</div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Misses</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-amber-300">{misses}</div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Evictions</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-rose-300">{evictions}</div>
        </div>
        <div className="col-span-2 rounded border border-white/[0.08] bg-[#10151D] px-3 py-2 sm:col-span-1">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Hit rate</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-cyan-300">
            {hitRate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* 32-bit address decomposition strip */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
              32-bit Address Decomposition
            </span>
            {snapshot ? (
              <span className="font-mono text-xs tabular-nums text-cyan-200">
                {snapshot.addressHex} ({snapshot.address})
              </span>
            ) : (
              <span className="font-mono text-xs text-slate-500">Select a step</span>
            )}
          </div>
          {outcomeBadge && (
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider ${outcomeBadge.cls}`}
            >
              {outcomeBadge.label}
            </span>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-12 gap-1 font-mono text-[11px]">
          <div
            className="rounded border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-2"
            style={{ gridColumn: 'span 6 / span 6' }}
          >
            <div className="flex items-center justify-between text-[10px] text-cyan-300/90">
              <span>TAG</span>
              <span>{summary.tagBits}b</span>
            </div>
            <div className="mt-0.5 truncate tabular-nums text-slate-100">
              {snapshot ? snapshot.tagHex : '—'}
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {snapshot ? formatBin(snapshot.tag, snapshot.tagBits) : ''}
            </div>
          </div>

          <div
            className="rounded border border-amber-400/35 bg-amber-500/10 px-2.5 py-2"
            style={{ gridColumn: 'span 3 / span 3' }}
          >
            <div className="flex items-center justify-between text-[10px] text-amber-300/90">
              <span>INDEX</span>
              <span>{summary.indexBits}b</span>
            </div>
            <div className="mt-0.5 truncate tabular-nums text-slate-100">
              {snapshot ? `Set ${snapshot.setIndex}` : '—'}
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {snapshot && snapshot.indexBits > 0
                ? formatBin(snapshot.setIndex, snapshot.indexBits)
                : summary.indexBits === 0
                  ? 'fully assoc.'
                  : ''}
            </div>
          </div>

          <div
            className="rounded border border-white/15 bg-white/[0.04] px-2.5 py-2"
            style={{ gridColumn: 'span 3 / span 3' }}
          >
            <div className="flex items-center justify-between text-[10px] text-slate-300">
              <span>OFFSET</span>
              <span>{summary.offsetBits}b</span>
            </div>
            <div className="mt-0.5 truncate tabular-nums text-slate-100">
              {snapshot ? `+${snapshot.offset}B` : '—'}
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {snapshot ? formatBin(snapshot.offset, snapshot.offsetBits) : ''}
            </div>
          </div>
        </div>

        {snapshot?.outcome === 'eviction' && snapshot.replacedTagHex && (
          <div className="mt-2.5 rounded border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-100">
            <span className="font-mono font-medium text-rose-200">
              Replaced {snapshot.replacedTagHex}
            </span>{' '}
            in Set {snapshot.setIndex}, Way {snapshot.wayIndex} —{' '}
            <span className="text-rose-100/90">{snapshot.evictionReason ?? `${summary.policy} victim selection`}</span>
          </div>
        )}
      </div>

      {/* Sets x Ways Grid */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Cache Array (Sets × Ways)
          </div>
          <div className="font-mono text-[10px] text-slate-500">
            {summary.numSets} set{summary.numSets === 1 ? '' : 's'} · {summary.associativity} way
            {summary.associativity === 1 ? '' : 's'}/set
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="w-16 px-2 py-1 text-left font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Set
                </th>
                {Array.from({ length: summary.associativity }).map((_, wayIdx) => (
                  <th
                    key={wayIdx}
                    className="px-2 py-1 text-left font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500"
                  >
                    Way {wayIdx}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.slice(0, 32).map((row, setIdx) => {
                const isTargetSet = snapshot?.setIndex === setIdx;
                return (
                  <tr key={setIdx}>
                    <td
                      className={`rounded border px-2 py-1.5 font-mono text-[11px] tabular-nums ${
                        isTargetSet
                          ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/[0.06] bg-white/[0.02] text-slate-400'
                      }`}
                    >
                      S{setIdx}
                    </td>
                    {row.map((line, wayIdx) => {
                      const isTargetCell = isTargetSet && snapshot?.wayIndex === wayIdx;
                      let cellClass = 'border-white/[0.06] bg-[#121720] text-slate-500';
                      if (line.valid) {
                        cellClass = 'border-white/[0.12] bg-[#151C26] text-slate-100';
                      }
                      if (isTargetCell) {
                        cellClass =
                          snapshot?.outcome === 'hit'
                            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                            : snapshot?.outcome === 'eviction'
                              ? 'border-rose-400/70 bg-rose-500/20 text-rose-100'
                              : 'border-amber-400/70 bg-amber-500/20 text-amber-100';
                      }

                      return (
                        <td key={wayIdx} className="p-0">
                          <motion.div
                            animate={
                              isTargetCell && shouldAnimate
                                ? { scale: [1, 1.03, 1] }
                                : { scale: 1 }
                            }
                            transition={{ duration: 0.22 }}
                            className={`rounded border px-2.5 py-1.5 font-mono text-[11px] tabular-nums ${cellClass}`}
                          >
                            {line.valid ? (
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium">{line.tagHex}</span>
                                <span className="shrink-0 text-[9px] text-slate-400">
                                  {summary.policy === 'LRU'
                                    ? `u:${line.lastUsedAt}`
                                    : `i:${line.insertedAt}`}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-600">invalid</span>
                            )}
                          </motion.div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {grid.length > 32 && (
            <p className="mt-2 font-mono text-[10px] text-slate-500">
              Showing first 32 of {grid.length} sets for readability; simulation covers all {grid.length} sets.
            </p>
          )}
        </div>
      </div>

      {/* Workload access strip */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Memory Access Sequence ({sequence.length})
          </span>
          <span className="text-[10px] text-slate-500">Click any access to inspect</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {sequence.slice(0, 64).map((addr, idx) => {
            const isActive = idx === activeStepIndex;
            const isPast = idx < activeStepIndex;
            return (
              <button
                key={`${idx}-${addr}`}
                type="button"
                onClick={() => onSelectStep(idx)}
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums transition-colors focus:outline-none focus:ring-1 focus:ring-cyan-400 ${
                  isActive
                    ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100'
                    : isPast
                      ? 'border-white/[0.12] bg-white/[0.05] text-slate-300 hover:border-white/25'
                      : 'border-white/[0.06] bg-[#11161F] text-slate-500 hover:border-white/20 hover:text-slate-300'
                }`}
              >
                0x{addr.toString(16).toUpperCase()}
              </button>
            );
          })}
          {sequence.length > 64 && (
            <span className="px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
              +{sequence.length - 64} more in log
            </span>
          )}
        </div>
      </div>

      {/* Visible legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-emerald-400/70 bg-emerald-500/25" />
          Hit
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-400/70 bg-amber-500/25" />
          Cold / empty-slot miss
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-rose-400/70 bg-rose-500/25" />
          Miss + eviction
        </span>
        <span className="font-mono text-[10px] text-slate-500">
          {summary.policy === 'LRU' ? 'u = last used step' : 'i = inserted step'} · AMAT is a cycle-estimate model
        </span>
      </div>
    </div>
  );
}
