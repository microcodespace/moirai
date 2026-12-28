'use client';

import type { LatencyPathBreakdown, NetworkLatencySummary } from '@/lib/lab/experiments/network-latency';
import type { SimulationEvent } from '@/lib/lab/types';

interface NetworkLatencyStageProps {
  summary: NetworkLatencySummary;
  activeEvent: SimulationEvent | null;
}

function PathBar({
  path,
  maxOneWay,
  highlightStage,
}: {
  path: LatencyPathBreakdown;
  maxOneWay: number;
  highlightStage: string | null;
}) {
  const safeMax = Math.max(0.01, maxOneWay);
  const txPct = (path.totalTxMs / safeMax) * 100;
  const propPct = (path.totalPropMs / safeMax) * 100;
  const qPct = (path.queueMs / safeMax) * 100;

  return (
    <div className="rounded border border-white/[0.08] bg-[#10151D] p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-slate-100">{path.label}</span>
          <span className="ml-2 font-mono text-[10px] text-slate-400">
            {path.bandwidthMbps} Mbps · {path.hops} hop{path.hops === 1 ? '' : 's'} · {path.oneWayPropMs} ms prop
          </span>
        </div>
        <div className="font-mono text-xs tabular-nums">
          <span className="text-slate-400">1-way </span>
          <span className="text-slate-100">{path.oneWayTotalMs.toFixed(2)} ms</span>
          <span className="mx-2 text-slate-600">|</span>
          <span className="text-slate-400">RTT </span>
          <span className="text-cyan-300">{path.rttTotalMs.toFixed(2)} ms</span>
        </div>
      </div>

      {/* Stacked bar */}
      <div className="flex h-7 w-full overflow-hidden rounded border border-white/[0.08] bg-[#0B0F14]">
        <div
          title={`Transmission: ${path.totalTxMs.toFixed(2)} ms`}
          className={`flex items-center justify-center border-r border-[#0B0F14] font-mono text-[10px] text-cyan-100 transition-opacity ${
            highlightStage === 'tx' ? 'bg-cyan-500/45' : 'bg-cyan-500/25'
          }`}
          style={{ width: `${Math.max(path.totalTxMs > 0 ? 1 : 0, txPct)}%` }}
        >
          {txPct >= 14 ? `TX ${path.totalTxMs.toFixed(1)}` : ''}
        </div>
        <div
          title={`Propagation: ${path.totalPropMs.toFixed(2)} ms`}
          className={`flex items-center justify-center border-r border-[#0B0F14] font-mono text-[10px] text-amber-100 transition-opacity ${
            highlightStage === 'prop' ? 'bg-amber-500/45' : 'bg-amber-500/25'
          }`}
          style={{ width: `${Math.max(path.totalPropMs > 0 ? 1 : 0, propPct)}%` }}
        >
          {propPct >= 14 ? `Prop ${path.totalPropMs.toFixed(1)}` : ''}
        </div>
        <div
          title={`Queue: ${path.queueMs.toFixed(2)} ms`}
          className={`flex items-center justify-center font-mono text-[10px] text-rose-100 transition-opacity ${
            highlightStage === 'queue' ? 'bg-rose-500/45' : 'bg-rose-500/25'
          }`}
          style={{ width: `${Math.max(path.queueMs > 0 ? 1 : 0, qPct)}%` }}
        >
          {qPct >= 14 ? `Q ${path.queueMs.toFixed(1)}` : ''}
        </div>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
        <div className="rounded bg-white/[0.03] px-2 py-1">
          <div className="text-[9px] uppercase text-cyan-300/80">Transmission</div>
          <div className="text-slate-100">{path.totalTxMs.toFixed(2)} ms</div>
        </div>
        <div className="rounded bg-white/[0.03] px-2 py-1">
          <div className="text-[9px] uppercase text-amber-300/80">Propagation</div>
          <div className="text-slate-100">{path.totalPropMs.toFixed(2)} ms</div>
        </div>
        <div className="rounded bg-white/[0.03] px-2 py-1">
          <div className="text-[9px] uppercase text-rose-300/80">Queueing</div>
          <div className="text-slate-100">{path.queueMs.toFixed(2)} ms</div>
        </div>
      </div>
    </div>
  );
}

export function NetworkLatencyStage({ summary, activeEvent }: NetworkLatencyStageProps) {
  const maxOneWay = Math.max(summary.pathA.oneWayTotalMs, summary.pathB.oneWayTotalMs, 0.01);
  const diffRtt = summary.pathB.rttTotalMs - summary.pathA.rttTotalMs;
  const fasterLabel =
    Math.abs(diffRtt) < 0.01
      ? 'Equal RTT'
      : diffRtt < 0
        ? `Path B faster by ${Math.abs(diffRtt).toFixed(2)} ms RTT`
        : `Path A faster by ${Math.abs(diffRtt).toFixed(2)} ms RTT`;

  const highlightStage = activeEvent?.kind ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.08] bg-[#0D1117] px-3 py-2">
        <div className="font-mono text-xs text-slate-300">
          Payload: <span className="text-slate-100">{(summary.messageBytes / 1000).toFixed(1)} KB</span> (symmetric 1-way &amp; RTT model)
        </div>
        <div className="rounded border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] text-cyan-200">
          {fasterLabel}
        </div>
      </div>

      <PathBar path={summary.pathA} maxOneWay={maxOneWay} highlightStage={highlightStage} />
      <PathBar path={summary.pathB} maxOneWay={maxOneWay} highlightStage={highlightStage} />

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-cyan-500/35" />
          Transmission (serialization = bits / bandwidth × hops)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500/35" />
          Propagation (signal travel delay)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500/35" />
          Fixed queueing delay
        </span>
        <span className="text-[10px] text-slate-500">Model estimate — excludes handshake &amp; loss.</span>
      </div>
    </div>
  );
}
