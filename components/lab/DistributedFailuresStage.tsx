'use client';

import type { DistributedEventSnapshot } from '@/lib/lab/experiments/distributed-failures';
import type { SimulationEvent } from '@/lib/lab/types';

interface DistributedFailuresStageProps {
  activeEvent: SimulationEvent | null;
}

export function DistributedFailuresStage({ activeEvent }: DistributedFailuresStageProps) {
  const snapshot = (activeEvent?.snapshot ?? null) as DistributedEventSnapshot | null;
  if (!snapshot) {
    return (
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-6 text-center text-xs text-slate-400">
        Run the experiment and step through events to inspect replica state and message delivery.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.08] bg-[#0D1117] px-3 py-2">
        <div className="font-mono text-xs text-slate-300">
          Time: <span className="text-slate-100">{snapshot.time} ms</span> · Write quorum required:{' '}
          <span className="text-slate-100">2 / 3</span>
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
            snapshot.quorumAchieved
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
          }`}
        >
          {snapshot.quorumAchieved ? 'QUORUM COMMITTED' : 'QUORUM NOT MET'}
        </span>
      </div>

      {/* 3-node cluster cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {snapshot.nodes.map((node) => {
          const borderCls = !node.alive
            ? 'border-rose-400/40 bg-rose-500/10'
            : node.role === 'leader'
              ? 'border-cyan-400/50 bg-cyan-500/10'
              : 'border-white/[0.12] bg-[#10151D]';
          return (
            <div key={node.id} className={`rounded border p-3.5 ${borderCls}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-slate-100">{node.id}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                    node.alive
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {node.alive ? node.role : 'stopped'}
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between font-mono text-xs tabular-nums">
                <span className="text-slate-400">Version</span>
                <span className="text-slate-100">v{node.knownVersion}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono text-xs">
                <span className="text-slate-400">Stored</span>
                <span className="text-cyan-200">{node.knownValue}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Messages ledger */}
      <div className="rounded border border-white/[0.08] bg-[#0D1117] p-3">
        <div className="mb-2 text-[10px] uppercase tracking-[0.14em] text-slate-400">
          Replication Messages (through t = {snapshot.time} ms)
        </div>
        {snapshot.messages.length === 0 ? (
          <div className="text-xs text-slate-500">No messages dispatched at this step yet.</div>
        ) : (
          <div className="space-y-1.5">
            {snapshot.messages.map((m) => {
              const badge =
                m.status === 'delivered'
                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                  : m.status === 'delayed'
                    ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                    : 'border-rose-400/40 bg-rose-500/10 text-rose-200';
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#10151D] px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <div className="flex items-center gap-2 text-slate-200">
                    <span className="text-cyan-300">{m.from}</span>
                    <span className="text-slate-500">→</span>
                    <span className="text-cyan-300">{m.to}</span>
                    <span className="text-slate-400">{m.label}</span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-[10px] text-slate-500">
                      {m.sendTime}ms → {m.arriveTime}ms
                    </span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] uppercase ${badge}`}>
                      {m.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/35" />
          Delivered before timeout
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500/35" />
          Delayed past timeout
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500/35" />
          Dropped (replica stopped)
        </span>
        <span className="text-[10px] text-slate-500">Simplified quorum model (no full Raft elections).</span>
      </div>
    </div>
  );
}
