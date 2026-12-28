'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ExternalLink, Search } from 'lucide-react';
import {
  PROTOCOL_CATEGORY_META,
  PROTOCOL_RECORDS,
  getProtocolById,
  type ProtocolCategory,
} from '@/lib/observatory';

interface ProtocolExplorerPanelProps {
  selectedProtocolId: string | null;
  onSelectProtocol: (protocolId: string | null) => void;
}

const CATEGORIES = Object.keys(PROTOCOL_CATEGORY_META) as ProtocolCategory[];

export function ProtocolExplorerPanel({
  selectedProtocolId,
  onSelectProtocol,
}: ProtocolExplorerPanelProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProtocolCategory | 'all'>('all');

  const activeProtocol = selectedProtocolId ? getProtocolById(selectedProtocolId) : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROTOCOL_RECORDS.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.shortName} ${p.layerContext} ${p.purpose} ${p.typicalUseCases.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [query, categoryFilter]);

  if (activeProtocol) {
    return (
      <div className="p-3 space-y-3.5 text-[12px]">
        <button
          type="button"
          onClick={() => onSelectProtocol(null)}
          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#89d6df] hover:text-[#b4e8ef] cursor-pointer"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>All {PROTOCOL_RECORDS.length} protocols</span>
        </button>

        <div>
          <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#7c8c9f]">
            {PROTOCOL_CATEGORY_META[activeProtocol.category].label}
          </div>
          <h3 className="font-display text-[15px] font-semibold text-[#eef4f8] leading-snug mt-0.5">
            {activeProtocol.name}
          </h3>
          <div className="mt-1 text-[11px] font-mono text-[#d99b38]">
            {activeProtocol.layerContext}
          </div>
          {activeProtocol.osiNote && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#b9a781] bg-[#17120a] border border-[#4a3818] px-2 py-1.5 rounded-[2px]">
              {activeProtocol.osiNote}
            </p>
          )}
        </div>

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Purpose</h4>
          <p className="text-[#c7d1dd] leading-relaxed">{activeProtocol.purpose}</p>
        </section>

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Communication model</h4>
          <p className="text-[#b5c2d1] leading-relaxed">{activeProtocol.communicationModel}</p>
        </section>

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Key mechanisms</h4>
          <ul className="space-y-1 text-[11.5px] text-[#c7d1dd]">
            {activeProtocol.keyMechanisms.map((m) => (
              <li key={m} className="leading-snug flex gap-1.5">
                <span className="text-[#56b6c2] shrink-0">·</span>
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Typical use cases</h4>
          <div className="flex flex-wrap gap-1">
            {activeProtocol.typicalUseCases.map((u) => (
              <span
                key={u}
                className="px-1.5 py-0.5 text-[10.5px] bg-[#111720] border border-[#242e3d] text-[#bcc7d4] rounded-[2px]"
              >
                {u}
              </span>
            ))}
          </div>
        </section>

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Limitations</h4>
          <ul className="space-y-1 text-[11.5px] text-[#b4a9a9]">
            {activeProtocol.limitations.map((lim) => (
              <li key={lim} className="leading-snug flex gap-1.5">
                <span className="text-[#d99b38] shrink-0">·</span>
                <span>{lim}</span>
              </li>
            ))}
          </ul>
        </section>

        {activeProtocol.relatedProtocolIds.length > 0 && (
          <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
            <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Related protocols</h4>
            <div className="flex flex-wrap gap-1">
              {activeProtocol.relatedProtocolIds.map((rid) => {
                const rel = getProtocolById(rid);
                if (!rel) return null;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => onSelectProtocol(rid)}
                    className="px-1.5 py-0.5 text-[10.5px] font-mono bg-[#0e1c20] border border-[#28545c] text-[#9ae0e8] hover:bg-[#163138] rounded-[2px] cursor-pointer"
                  >
                    {rel.shortName}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {activeProtocol.atlasNodeId && (
          <div className="pt-2">
            <Link
              href={`/atlas?node=${encodeURIComponent(activeProtocol.atlasNodeId)}`}
              className="w-full h-7 px-2.5 inline-flex items-center justify-center text-[11px] font-medium bg-[#121922] hover:bg-[#192330] border border-[#2a3647] text-[#d5e0ec] rounded-[2px]"
            >
              Open atlas node ({activeProtocol.atlasNodeId})
            </Link>
          </div>
        )}

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Standards references</h4>
          <ul className="space-y-1.5">
            {activeProtocol.standards.map((ref) => (
              <li key={ref.url}>
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-1.5 text-[11px] text-[#b4c0cf] hover:text-[#89d6df]"
                >
                  <span>
                    <span className="group-hover:underline">{ref.label}</span>
                    <span className="block text-[9.5px] text-[#667587]">{ref.publisher}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 mt-0.5 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#667587] absolute left-2 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter protocols & standards…"
          aria-label="Filter protocols and standards"
          className="w-full h-7 pl-7 pr-2 text-[11.5px] bg-[#080b10] border border-[#242e3d] focus:border-[#56b6c2] focus:outline-none rounded-[2px] text-[#e8edf3] placeholder:text-[#5d6c7f]"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          aria-pressed={categoryFilter === 'all'}
          className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-[#163138] border-[#3d7c86] text-[#aee6ed]'
              : 'bg-[#0b0f15] border-[#212a36] text-[#7f8e9f] hover:text-[#d5e0ec]'
          }`}
        >
          All ({PROTOCOL_RECORDS.length})
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            aria-pressed={categoryFilter === cat}
            className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[#163138] border-[#3d7c86] text-[#aee6ed]'
                : 'bg-[#0b0f15] border-[#212a36] text-[#7f8e9f] hover:text-[#d5e0ec]'
            }`}
          >
            {PROTOCOL_CATEGORY_META[cat].label.split(' ')[0]}
          </button>
        ))}
      </div>

      <ul className="space-y-1 pt-1">
        {filtered.map((proto) => (
          <li key={proto.id}>
            <button
              type="button"
              onClick={() => onSelectProtocol(proto.id)}
              className="w-full text-left p-2 bg-[#0a0e14] hover:bg-[#121923] border border-[#1d2532] hover:border-[#2e3d52] rounded-[2px] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#e4ecf4]">{proto.shortName}</span>
                <span className="font-mono text-[9px] text-[#6d7c8f]">
                  {PROTOCOL_CATEGORY_META[proto.category].label.split(' ')[0]}
                </span>
              </div>
              <div className="text-[10.5px] text-[#8493a5] truncate mt-0.5">
                {proto.layerContext}
              </div>
            </button>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="text-[11.5px] text-[#6f7e91] py-4 text-center">
            No matching protocols or standards.
          </li>
        )}
      </ul>
    </div>
  );
}
