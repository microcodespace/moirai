'use client';

import type { SchedulingEventSnapshot, SchedulingSummary } from '@/lib/lab/experiments/cpu-scheduling';
import type { SimulationEvent } from '@/lib/lab/types';

interface CpuSchedulingStageProps {
  summary: SchedulingSummary;
  activeEvent: SimulationEvent | null;
}

const PROCESS_PALETTE = [
  'bg-cyan-500/25 border-cyan-400/50 text-cyan-100',
  'bg-emerald-500/25 border-emerald-400/50 text-emerald-100',
  'bg-amber-500/25 border-amber-400/50 text-amber-100',
  'bg-sky-500/25 border-sky-400/50 text-sky-100',
  'bg-violet-500/25 border-violet-400/50 text-violet-100',
  'bg-teal-500/25 border-teal-400/50 text-teal-100',
];

export function CpuSchedulingStage({ summary, activeEvent }: CpuSchedulingStageProps) {
  const snapshot = (activeEvent?.snapshot ?? null) as SchedulingEventSnapshot | null;
  const segments = snapshot?.segments ?? summary.segments;
  const totalTime = Math.max(1, summary.totalTime);
  const currentTime = snapshot?.time ?? summary.totalTime;

  const colorMap = new Map<string, string>();
  summary.processes.forEach((p, idx) => {
    colorMap.set(p.id, PROCESS_PALETTE[idx % PROCESS_PALETTE.length]);
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Live CPU + Ready Queue Strip */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Active CPU</div>
          <div className="mt-0.5 font-mono text-sm text-cyan-200">
            {snapshot?.running ?? 'Idle / Done'}{' '}
            <span className="text-xs text-slate-500">t = {currentTime}</span>
          </div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Ready Queue</div>
          <div className="mt-0.5 flex flex-wrap gap-1 font-mono text-xs text-slate-200">
            {snapshot && snapshot.readyQueue.length > 0 ? (
              snapshot.readyQueue.map((id) => (
                <span key={id} className="rounded border border-white/15 bg-white/[0.05] px-1.5 py-0.5">
                  {id}
                </span>
              ))
            ) : (
              <span className="text-slate-500">empty</span>
            )}
          </div>
        </div>
        <div className="rounded border border-white/[0.08] bg-[#10151D] px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Policy</div>
          <div className="mt-0.5 font-mono text-sm text-slate-100">
            {summary.algorithm}
            {summary.algorithm === 'RR' ? ` (q=${summary.quantum})` : ''}
            {summary.contextSwitchCost > 0 ? ` · CS ${summary.contextSwitchCost}` : ''}
          </div>
        </div>
      </div>

      {/* Gantt Chart */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
            Execution Gantt Timeline
          </span>
          <span className="font-mono text-[10px] tabular-nums text-slate-500">
            0 → {totalTime} ticks
          </span>
        </div>

        <div className="relative h-14 w-full overflow-hidden rounded border border-white/[0.08] bg-[#121720]">
          {segments.map((seg, idx) => {
            const leftPct = (seg.start / totalTime) * 100;
            const widthPct = Math.max(0.8, ((seg.end - seg.start) / totalTime) * 100);
            const cls =
              seg.kind === 'idle'
                ? 'border-white/[0.08] bg-white/[0.03] text-slate-500'
                : seg.kind === 'context_switch'
                  ? 'border-rose-400/50 bg-rose-500/25 text-rose-200'
                  : colorMap.get(seg.processId) ?? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100';

            return (
              <div
                key={`${seg.processId}-${seg.start}-${idx}`}
                title={`${seg.processId}: ${seg.start} → ${seg.end}`}
                className={`absolute top-1.5 bottom-1.5 flex items-center justify-center overflow-hidden rounded-sm border font-mono text-[10px] ${cls}`}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              >
                <span className="truncate px-0.5">
                  {seg.kind === 'context_switch' ? 'CS' : seg.processId}
                </span>
              </div>
            );
          })}
          {/* Playhead line */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-cyan-300"
            style={{ left: `${Math.min(100, (currentTime / totalTime) * 100)}%` }}
          />
        </div>

        <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-500">
          <span>0</span>
          <span>{Math.round(totalTime * 0.25)}</span>
          <span>{Math.round(totalTime * 0.5)}</span>
          <span>{Math.round(totalTime * 0.75)}</span>
          <span>{totalTime}</span>
        </div>
      </div>

      {/* Per-process metrics table */}
      <div className="overflow-x-auto rounded border border-white/[0.08] bg-[#0D1117]">
        <table className="w-full min-w-[440px] border-collapse text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-slate-400">
              <th className="px-3 py-2">Process</th>
              <th className="px-3 py-2">Arrival</th>
              <th className="px-3 py-2">Burst</th>
              <th className="px-3 py-2">Start</th>
              <th className="px-3 py-2">Done</th>
              <th className="px-3 py-2">Wait</th>
              <th className="px-3 py-2">Turnaround</th>
              <th className="px-3 py-2">Response</th>
            </tr>
          </thead>
          <tbody>
            {summary.processes.map((p) => (
              <tr
                key={p.id}
                className={`border-b border-white/[0.05] tabular-nums last:border-b-0 ${
                  snapshot?.running === p.id ? 'bg-cyan-500/10 text-cyan-100' : 'text-slate-200'
                }`}
              >
                <td className="px-3 py-1.5 font-medium">{p.id}</td>
                <td className="px-3 py-1.5 text-slate-400">{p.arrival}</td>
                <td className="px-3 py-1.5 text-slate-400">{p.burst}</td>
                <td className="px-3 py-1.5">{p.startTime}</td>
                <td className="px-3 py-1.5">{p.completionTime}</td>
                <td className="px-3 py-1.5 text-amber-300">{p.waitingTime}</td>
                <td className="px-3 py-1.5">{p.turnaroundTime}</td>
                <td className="px-3 py-1.5 text-cyan-300">{p.responseTime}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-cyan-400/50 bg-cyan-500/25" />
          Process burst
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-rose-400/50 bg-rose-500/25" />
          Context switch (CS)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm border border-white/10 bg-white/[0.05]" />
          CPU idle
        </span>
        <span className="text-[10px] text-slate-500">
          SJF uses oracle burst lengths for theoretical comparison only.
        </span>
      </div>
    </div>
  );
}
