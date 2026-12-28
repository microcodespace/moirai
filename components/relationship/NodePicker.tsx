'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { DOMAINS, type TechNode } from '@/lib/graph';

interface NodePickerProps {
  label: string;
  slot: 'A' | 'B';
  nodes: TechNode[];
  selectedNode: TechNode | null;
  excludeId?: string | null;
  onSelect: (nodeId: string) => void;
  onClear?: () => void;
}

const ACCENT_STYLES = {
  A: {
    bar: 'bg-[#56b6c2]',
    badge: 'text-[#89d6df] border-[#28545c] bg-[#0e1c20]',
    ring: 'focus-within:border-[#56b6c2]',
    activeOption: 'bg-[#112429] text-[#eef6f8]',
  },
  B: {
    bar: 'bg-[#3e9aa6]',
    badge: 'text-[#89d6df] border-[#28545c] bg-[#0e1c20]',
    ring: 'focus-within:border-[#3e9aa6]',
    activeOption: 'bg-[#112429] text-[#eef6f8]',
  },
} as const;

export function NodePicker({
  label,
  slot,
  nodes,
  selectedNode,
  excludeId,
  onSelect,
  onClear,
}: NodePickerProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const accent = ACCENT_STYLES[slot];

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...nodes].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted.slice(0, 32);

    const exact: TechNode[] = [];
    const prefix: TechNode[] = [];
    const aliasOrDomain: TechNode[] = [];

    for (const node of sorted) {
      const nameLower = node.name.toLowerCase();
      const idLower = node.id.toLowerCase();
      const domainLabel = DOMAINS[node.domain].label.toLowerCase();
      const domainShort = DOMAINS[node.domain].shortLabel.toLowerCase();
      const aliasHit = node.aliases.some((alias) => alias.toLowerCase().includes(q));

      if (nameLower === q || idLower === q) {
        exact.push(node);
      } else if (nameLower.startsWith(q) || idLower.startsWith(q)) {
        prefix.push(node);
      } else if (
        nameLower.includes(q) ||
        idLower.includes(q) ||
        aliasHit ||
        domainLabel.includes(q) ||
        domainShort.includes(q)
      ) {
        aliasOrDomain.push(node);
      }
    }

    return [...exact, ...prefix, ...aliasOrDomain].slice(0, 24);
  }, [nodes, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const handleChoose = (nodeId: string) => {
    onSelect(nodeId);
    setQuery('');
    setOpen(false);
    setActiveIndex(0);
    inputRef.current?.blur();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
        return;
      }
      setActiveIndex((prev) => (matches.length === 0 ? 0 : (prev + 1) % matches.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(Math.max(0, matches.length - 1));
        return;
      }
      setActiveIndex((prev) =>
        matches.length === 0 ? 0 : (prev - 1 + matches.length) % matches.length,
      );
    } else if (event.key === 'Enter') {
      if (open && matches[activeIndex]) {
        event.preventDefault();
        handleChoose(matches[activeIndex].id);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setQuery('');
      inputRef.current?.blur();
    }
  };

  const clampedActiveIndex = matches.length > 0 ? Math.min(activeIndex, matches.length - 1) : -1;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.03em] text-[#b8c4d1]"
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-3 shrink-0 rounded-[1px] ${accent.bar}`}
          />
          <span>{label}</span>
          <span
            className={`px-1 py-px font-mono text-[9.5px] leading-none border rounded-[2px] ${accent.badge}`}
          >
            {slot}
          </span>
        </label>

        {selectedNode && (
          <Link
            href={`/atlas?node=${encodeURIComponent(selectedNode.id)}`}
            className="inline-flex items-center gap-0.5 text-[10.5px] text-[#8896a8] hover:text-[#89d6df] transition-colors whitespace-nowrap"
            title={`Open ${selectedNode.name} in the main Atlas`}
          >
            <span>Atlas</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {/* Searchable combobox input */}
      <div
        className={`flex items-center gap-1.5 h-8 px-2 bg-[#090c11] border border-[#242c38] rounded-[2px] transition-colors ${accent.ring}`}
      >
        <Search className="w-3.5 h-3.5 text-[#6d7b8e] shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && clampedActiveIndex >= 0
              ? `${listboxId}-opt-${clampedActiveIndex}`
              : undefined
          }
          value={open ? query : (selectedNode?.name ?? '')}
          placeholder="Search name, alias, or domain…"
          autoComplete="off"
          spellCheck={false}
          onFocus={() => {
            setOpen(true);
            setQuery('');
            setActiveIndex(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-w-0 bg-transparent text-[12px] text-[#e8edf3] placeholder:text-[#5b6778] focus:outline-none"
        />
        {selectedNode && onClear && !open && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`Clear ${label}`}
            className="p-0.5 text-[#6d7b8e] hover:text-[#e8edf3] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        {open && query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="p-0.5 text-[#6d7b8e] hover:text-[#e8edf3] transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Results listbox */}
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} options`}
          className="absolute left-0 right-0 top-[calc(100%+4px)] max-h-60 overflow-y-auto panel-scroll bg-[#0d1219] border border-[#2d3848] rounded-[2px] py-1 z-50"
          style={{ boxShadow: '0 12px 28px rgba(0, 0, 0, 0.62)' }}
        >
          {matches.length === 0 ? (
            <li className="px-2.5 py-2 text-[11.5px] text-[#7e8c9e]">
              No matching technology in the catalog.
            </li>
          ) : (
            matches.map((node, idx) => {
              const isActive = idx === clampedActiveIndex;
              const isSelected = selectedNode?.id === node.id;
              const isOther = excludeId === node.id;
              return (
                <li
                  key={node.id}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    handleChoose(node.id);
                  }}
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isActive ? accent.activeOption : 'text-[#c9d3df] hover:bg-[#141a23]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 shrink-0"
                        style={{ backgroundColor: DOMAINS[node.domain].color }}
                      />
                      <span className="text-[12px] font-medium truncate">{node.name}</span>
                    </div>
                    <div className="text-[10px] text-[#768496] truncate pl-3">
                      {DOMAINS[node.domain].shortLabel} · Layer {node.layer}
                    </div>
                  </div>
                  {isOther && (
                    <span className="font-mono text-[9px] text-[#7c8a9d] shrink-0">
                      other
                    </span>
                  )}
                  {isSelected && !isOther && (
                    <span className="font-mono text-[9px] text-[#89d6df] shrink-0">
                      active
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
