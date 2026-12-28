'use client';

import type { DbIndexSummary } from '@/lib/lab/experiments/db-indexing';
import type { SimulationEvent } from '@/lib/lab/types';

interface DbIndexingStageProps {
  summary: DbIndexSummary;
  activeEvent: SimulationEvent | null;
}

export function DbIndexingStage({ summary, activeEvent }: DbIndexingStageProps) {
  const maxReads = Math.max(summary.fullScanPageReads, summary.indexTotalPageReads, 1);
  const fullPct = (summary.fullScanPageReads / maxReads) * 100;
  const intPct = (summary.indexInternalReads / maxReads) * 100;
  const leafPct = (summary.indexLeafReads / maxReads) * 100;
  const heapPct = (summary.heapFetchReads / maxReads) * 100;
  const stage = activeEvent?.kind ?? 'heap';

  return (
    <div className="flex flex-col gap-4">
      {/* Winner banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.08] bg-[#0D1117] px-3 py-2">
        <div className="font-mono text-xs text-slate-300">
          {summary.matchedRows.toLocaleString()} matching rows ({summary.selectivityPct}%) ·{' '}
          {summary.totalHeapPages.toLocaleString()} heap pages · tree height {summary.treeHeight}
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
            summary.winner === 'B-Tree Index'
              ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              : summary.winner === 'Full Scan'
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                : 'border-white/20 bg-white/[0.05] text-slate-200'
          }`}
        >
          Fewer modeled reads: {summary.winner}
        </span>
      </div>

      {/* B-Tree Traversal Schematic */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-4">
        <div className="mb-3 text-[10px] uppercase tracking-[0.14em] text-slate-400">
          Simplified B-Tree Lookup Path
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div
            className={`rounded border p-3 ${
              stage === 'traverse'
                ? 'border-cyan-400/60 bg-cyan-500/15'
                : 'border-white/[0.08] bg-[#11161F]'
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
              1. Internal Nodes
            </div>
            <div className="mt-1 font-mono text-lg tabular-nums text-slate-100">
              {summary.indexInternalReads} pgs
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {summary.cacheState === 'warm_internal'
                ? 'Warm buffer pool (0 reads)'
                : `Descend ${summary.treeHeight} level(s), fanout ${summary.fanout}`}
            </div>
          </div>

          <div
            className={`rounded border p-3 ${
              stage === 'leaf'
                ? 'border-amber-400/60 bg-amber-500/15'
                : 'border-white/[0.08] bg-[#11161F]'
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
              2. Leaf Scan
            </div>
            <div className="mt-1 font-mono text-lg tabular-nums text-slate-100">
              {summary.indexLeafReads} pgs
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Collects {summary.matchedRows.toLocaleString()} row pointers
            </div>
          </div>

          <div
            className={`rounded border p-3 ${
              stage === 'heap'
                ? 'border-emerald-400/60 bg-emerald-500/15'
                : 'border-white/[0.08] bg-[#11161F]'
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              3. Heap Fetches
            </div>
            <div className="mt-1 font-mono text-lg tabular-nums text-slate-100">
              {summary.heapFetchReads} pgs
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Distinct unclustered page hits (capped)
            </div>
          </div>
        </div>
      </div>

      {/* Stacked Page-Read Comparison */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-3 text-[10px] uppercase tracking-[0.14em] text-slate-400">
          Modeled Logical Page Reads (NOT wall-clock ms)
        </div>

        <div className="space-y-3">
          <div>
            <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
              <span className="text-slate-200">B-Tree Index Path</span>
              <span className="text-cyan-300">{summary.indexTotalPageReads.toLocaleString()} pages</span>
            </div>
            <div className="flex h-7 w-full overflow-hidden rounded border border-white/[0.08] bg-[#0B0F14]">
              <div
                className="bg-cyan-500/40"
                style={{ width: `${Math.max(summary.indexInternalReads > 0 ? 1 : 0, intPct)}%` }}
                title={`Internal: ${summary.indexInternalReads} pages`}
              />
              <div
                className="bg-amber-500/40"
                style={{ width: `${Math.max(summary.indexLeafReads > 0 ? 1 : 0, leafPct)}%` }}
                title={`Leaf: ${summary.indexLeafReads} pages`}
              />
              <div
                className="bg-emerald-500/35"
                style={{ width: `${Math.max(summary.heapFetchReads > 0 ? 1 : 0, heapPct)}%` }}
                title={`Heap fetch: ${summary.heapFetchReads} pages`}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between font-mono text-xs tabular-nums">
              <span className="text-slate-200">Sequential Full Table Scan</span>
              <span className="text-amber-300">{summary.fullScanPageReads.toLocaleString()} pages</span>
            </div>
            <div className="flex h-7 w-full overflow-hidden rounded border border-white/[0.08] bg-[#0B0F14]">
              <div
                className="bg-slate-400/35"
                style={{ width: `${fullPct}%` }}
                title={`Full scan: ${summary.fullScanPageReads} pages`}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-cyan-500/45" />
          Internal index pages
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500/45" />
          Leaf index pages
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/40" />
          Heap table fetches
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-400/40" />
          Full table scan
        </span>
      </div>
    </div>
  );
}
