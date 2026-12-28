'use client';

import { memo } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import type { DomainMeta } from '@/lib/graph/types';

export interface DomainBandData extends Record<string, unknown> {
  domain: DomainMeta;
  width: number;
  height: number;
  nodeCount: number;
}

export type DomainBandFlowNode = Node<DomainBandData, 'domainBand'>;

function DomainBandNodeInner({ data }: NodeProps<DomainBandFlowNode>) {
  const { domain, width, height, nodeCount } = data;

  return (
    <div
      className="pointer-events-none select-none rounded-[2px] border border-[#1a2029]"
      style={{
        width,
        height,
        backgroundColor: 'rgba(14, 17, 22, 0.58)',
      }}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1d242e]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-2 h-2 shrink-0"
            style={{ backgroundColor: domain.color }}
          />
          <span className="font-display text-[12px] font-semibold tracking-[0.06em] text-[#c5cedb] truncate">
            {domain.shortLabel}
          </span>
        </div>
        <span className="font-mono text-[10px] text-[#6d7888] tabular-nums shrink-0">
          {nodeCount}
        </span>
      </div>
    </div>
  );
}

export const DomainBandNode = memo(DomainBandNodeInner);
