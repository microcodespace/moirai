'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface LegendEntry {
  id: string;
  label: string;
  detail: string;
  stroke: string;
  dasharray?: string;
  marker: 'arrow' | 'both' | 'none' | 'converge';
}

const LEGEND_ENTRIES: LegendEntry[] = [
  {
    id: 'depends',
    label: 'Depends / uses / transforms',
    detail: 'Solid directed',
    stroke: '#89d6df',
    marker: 'arrow',
  },
  {
    id: 'implements',
    label: 'Implements / extends',
    detail: 'Continuous direct',
    stroke: '#d99b38',
    marker: 'arrow',
  },
  {
    id: 'layered',
    label: 'Runs / executes on / abstracts',
    detail: 'Layered directed',
    stroke: '#c9d3df',
    dasharray: '7 3',
    marker: 'arrow',
  },
  {
    id: 'bidirectional',
    label: 'Communicates / interoperates',
    detail: 'Bidirectional',
    stroke: '#56b6c2',
    dasharray: '8 2 2 2',
    marker: 'both',
  },
  {
    id: 'hierarchical',
    label: 'Contains / orchestrates / controls',
    detail: 'Hierarchical',
    stroke: '#e8b35a',
    dasharray: '10 2',
    marker: 'arrow',
  },
  {
    id: 'alternative',
    label: 'Alternative to',
    detail: 'Dashed peer',
    stroke: '#8896a8',
    dasharray: '4 4',
    marker: 'both',
  },
  {
    id: 'shared',
    label: 'Shared dependency / context',
    detail: 'Converging lines',
    stroke: '#d99b38',
    dasharray: '3 3',
    marker: 'converge',
  },
];

interface RelationshipLegendProps {
  defaultOpen?: boolean;
  className?: string;
}

export function RelationshipLegend({
  defaultOpen = false,
  className = '',
}: RelationshipLegendProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={`bg-[#0c1016]/95 border border-[#242c38] rounded-[2px] text-[11px] ${className}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-2.5 h-7 flex items-center justify-between gap-3 text-[#b8c4d1] hover:text-[#e8edf3] transition-colors cursor-pointer"
      >
        <span className="font-mono text-[10px] tracking-[0.06em] uppercase">
          Legend
        </span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-[#7c8a9d]" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-[#7c8a9d]" />
        )}
      </button>

      {open && (
        <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#1e2631] space-y-2 min-w-[238px]">
          <div className="flex items-center gap-3 pb-1.5 border-b border-[#1a212b] text-[10px] text-[#98a6b8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[1px] bg-[#56b6c2]" aria-hidden="true" />
              Endpoints A &amp; B
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[1px] bg-[#d99b38]" aria-hidden="true" />
              Intermediate
            </span>
          </div>

          <ul className="space-y-1.5">
            {LEGEND_ENTRIES.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2">
                <svg
                  width="30"
                  height="10"
                  viewBox="0 0 30 10"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  {entry.marker === 'converge' ? (
                    <>
                      <line
                        x1="1"
                        y1="2"
                        x2="18"
                        y2="5"
                        stroke={entry.stroke}
                        strokeWidth="1.3"
                        strokeDasharray={entry.dasharray}
                      />
                      <line
                        x1="1"
                        y1="8"
                        x2="18"
                        y2="5"
                        stroke={entry.stroke}
                        strokeWidth="1.3"
                        strokeDasharray={entry.dasharray}
                      />
                      <circle cx="22" cy="5" r="2.2" fill={entry.stroke} />
                    </>
                  ) : (
                    <>
                      <line
                        x1={entry.marker === 'both' ? 5 : 1}
                        y1="5"
                        x2={entry.marker === 'none' ? 29 : 24}
                        y2="5"
                        stroke={entry.stroke}
                        strokeWidth="1.5"
                        strokeDasharray={entry.dasharray}
                      />
                      {(entry.marker === 'arrow' || entry.marker === 'both') && (
                        <polygon points="29,5 23,2 23,8" fill={entry.stroke} />
                      )}
                      {entry.marker === 'both' && (
                        <polygon points="1,5 7,2 7,8" fill={entry.stroke} />
                      )}
                    </>
                  )}
                </svg>
                <div className="min-w-0 leading-tight">
                  <div className="text-[10.5px] text-[#cfd8e3] truncate">{entry.label}</div>
                  <div className="text-[9.5px] text-[#728093] font-mono">{entry.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
