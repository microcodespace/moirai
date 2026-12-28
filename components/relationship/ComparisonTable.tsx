'use client';

import type { TechNode } from '@/lib/graph';
import type { ComparisonRow } from '@/lib/relationship';

interface ComparisonTableProps {
  endpointA: TechNode | null;
  endpointB: TechNode | null;
  rows: ComparisonRow[];
}

export function ComparisonTable({ endpointA, endpointB, rows }: ComparisonTableProps) {
  if (!endpointA || !endpointB) {
    return (
      <p className="text-[12px] text-[#7f8e9f]">
        Select both Technology A and Technology B to inspect their structured comparison.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto border border-[#222a36] rounded-[2px] bg-[#0a0e14]">
      <table className="w-full border-collapse text-left text-[11.5px]">
        <thead>
          <tr className="border-b border-[#222a36] bg-[#10151d]">
            <th
              scope="col"
              className="py-2 px-3 font-mono text-[10px] font-medium tracking-[0.05em] uppercase text-[#8896a8] w-[24%]"
            >
              Property
            </th>
            <th
              scope="col"
              className="py-2 px-3 font-medium text-[#89d6df] border-l border-[#1c232e] w-[38%]"
            >
              <span className="font-mono text-[9.5px] text-[#56b6c2] mr-1.5">A</span>
              {endpointA.name}
            </th>
            <th
              scope="col"
              className="py-2 px-3 font-medium text-[#89d6df] border-l border-[#1c232e] w-[38%]"
            >
              <span className="font-mono text-[9.5px] text-[#3e9aa6] mr-1.5">B</span>
              {endpointB.name}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr
              key={row.property}
              className={idx < rows.length - 1 ? 'border-b border-[#19202a]' : ''}
            >
              <th
                scope="row"
                className="py-2 px-3 font-medium text-[#98a6b8] align-top whitespace-nowrap"
              >
                {row.property}
              </th>
              <td
                className={`py-2 px-3 border-l border-[#19202a] align-top leading-relaxed ${
                  row.documentedA ? 'text-[#dbe3ec]' : 'text-[#5d6a7c] italic'
                }`}
              >
                {row.valueA}
              </td>
              <td
                className={`py-2 px-3 border-l border-[#19202a] align-top leading-relaxed ${
                  row.documentedB ? 'text-[#dbe3ec]' : 'text-[#5d6a7c] italic'
                }`}
              >
                {row.valueB}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
