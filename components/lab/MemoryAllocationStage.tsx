'use client';

import type { MemoryEventSnapshot } from '@/lib/lab/experiments/memory-allocation';
import type { SimulationEvent } from '@/lib/lab/types';

interface MemoryAllocationStageProps {
  summary: { totalSize: number; policy: string; blocks: MemoryEventSnapshot['blocks'] };
  activeEvent: SimulationEvent | null;
}

export function MemoryAllocationStage({ summary, activeEvent }: MemoryAllocationStageProps) {
  const snapshot = (activeEvent?.snapshot ?? null) as MemoryEventSnapshot | null;
  const blocks = snapshot?.blocks ?? summary.blocks;
  const totalSize = Math.max(1, snapshot?.totalSize ?? summary.totalSize);
  const freeBytes = snapshot?.freeBytes ?? blocks.filter((b) => b.id === null).reduce((s, b) => s + b.size, 0);
  const largestFree = snapshot?.largestFree ?? blocks.filter((b) => b.id === null).reduce((m, b) => Math.max(m, b.size), 0);
  const fragPct = snapshot?.externalFragPct ?? (freeBytes > 0 ? ((freeBytes - largestFree) / freeBytes) * 100 : 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Policy</div>
          <div className="mt-0.5 font-mono text-sm uppercase text-cyan-200">{summary.policy}</div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Total Free</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-slate-100">{freeBytes} u</div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Largest Free</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-emerald-300">{largestFree} u</div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Ext. Frag.</div>
          <div className="mt-0.5 font-mono text-lg tabular-nums text-amber-300">{fragPct.toFixed(1)}%</div>
        </div>
      </div>

      {/* Linear Heap Arena */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Contiguous Linear Heap Arena
          </span>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            0 → {totalSize} units
          </span>
        </div>

        <div className="flex h-16 w-full overflow-hidden rounded border border-white/[0.08] bg-[#0B0F14]">
          {blocks.map((block) => {
            const widthPct = (block.size / totalSize) * 100;
            const isActive = snapshot?.activeBlockStart === block.start;
            const isFree = block.id === null;
            const cls = isFree
              ? isActive
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                : 'border-white/[0.08] bg-[#11161F] text-slate-500'
              : isActive
                ? 'border-cyan-400 bg-cyan-500/35 text-cyan-50'
                : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-100';

            return (
              <div
                key={`${block.start}-${block.id ?? 'free'}`}
                title={`${isFree ? 'FREE' : block.id} [${block.start}..${block.start + block.size}) (${block.size}u)`}
                className={`flex flex-col items-center justify-center overflow-hidden border-r last:border-r-0 font-mono text-[10px] tabular-nums ${cls}`}
                style={{ width: `${widthPct}%` }}
              >
                <span className="truncate font-medium">{isFree ? 'free' : block.id}</span>
                {widthPct >= 6 && <span className="text-[9px] opacity-80">{block.size}u</span>}
              </div>
            );
          })}
        </div>

        {snapshot?.failed && (
          <div className="mt-2.5 rounded border border-rose-400/40 bg-rose-500/10 px-2.5 py-1.5 font-mono text-xs text-rose-200">
            Request failed: {activeEvent?.summary}
          </div>
        )}
      </div>

      {/* Block table */}
      <div className="flex flex-wrap gap-1.5">
        {blocks.map((b) => (
          <div
            key={`pill-${b.start}`}
            className={`rounded border px-2 py-1 font-mono text-[10px] tabular-nums ${
              b.id === null
                ? 'border-white/[0.08] bg-[#11161F] text-slate-400'
                : 'border-cyan-400/30 bg-cyan-500/10 text-cyan-100'
            }`}
          >
            @{b.start}: {b.id ?? 'FREE'} ({b.size}u)
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-cyan-400/40 bg-cyan-500/20" />
          Allocated block
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-white/15 bg-[#11161F]" />
          Free block
        </span>
        <span className="text-[10px] text-slate-500">
          Immediate coalescing on free(); zero allocator header overhead.
        </span>
      </div>
    </div>
  );
}
