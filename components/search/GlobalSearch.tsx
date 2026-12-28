'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Search, X } from 'lucide-react';
import {
  DOMAINS,
  searchNodes,
  type DomainId,
  type TechCatalog,
} from '@/lib/graph';
import { TOKENS } from '@/lib/design-tokens';

interface GlobalSearchProps {
  catalog: TechCatalog;
  activeDomains: DomainId[];
  onSelectResult: (nodeId: string) => void;
  onShowAllDomains: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function GlobalSearch({
  catalog,
  activeDomains,
  onSelectResult,
  onShowAllDomains,
  inputRef,
}: GlobalSearchProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedRef = inputRef ?? internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const searchResult = useMemo(
    () => searchNodes(catalog, query, activeDomains, { includeHidden: false, limit: 16 }),
    [catalog, query, activeDomains],
  );

  const results = searchResult.visible;
  const hiddenMatchesCount = query.trim().length > 0 ? searchResult.hiddenCount : 0;
  const safeActiveIndex =
    results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const commitSelection = (nodeId: string) => {
    onSelectResult(nodeId);
    setIsOpen(false);
    resolvedRef.current?.blur();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0,
      );
    } else if (event.key === 'Enter' && isOpen && results[safeActiveIndex]) {
      event.preventDefault();
      commitSelection(results[safeActiveIndex].node.id);
    } else if (event.key === 'Escape') {
      if (query) {
        setQuery('');
      } else {
        setIsOpen(false);
        resolvedRef.current?.blur();
      }
    }
  };

  const liveStatusText = !isOpen
    ? ''
    : results.length === 0
      ? 'No matching technologies in active domains.'
      : `${results.length} ${results.length === 1 ? 'result' : 'results'} shown${
          hiddenMatchesCount > 0 ? `, ${hiddenMatchesCount} hidden by domain filter` : ''
        }.`;

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md min-w-0">
      <div className="sr-live-region" role="status" aria-live="polite" aria-atomic="true">
        {liveStatusText}
      </div>

      <div className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="absolute left-2.5 w-3.5 h-3.5 text-[#7f8a9a] pointer-events-none"
        />
        <input
          ref={resolvedRef}
          type="text"
          role="combobox"
          aria-label="Search technologies by name or alias"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={
            isOpen && results[safeActiveIndex]
              ? `${listboxId}-opt-${results[safeActiveIndex].node.id}`
              : undefined
          }
          aria-autocomplete="list"
          placeholder="Search technologies or aliases..."
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full h-8 pl-8 pr-10 sm:pr-14 bg-[#0c0f14] border border-[#232a35] hover:border-[#323b4a] focus:border-[#e11d48] rounded-[2px] text-[12.5px] text-[#e6eaf0] placeholder:text-[#6f7b8d] outline-none transition-colors duration-120"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resolvedRef.current?.focus();
            }}
            className="absolute right-1.5 h-6 w-6 flex items-center justify-center text-[#8893a3] hover:text-[#e6eaf0] rounded-[2px] cursor-pointer"
            aria-label="Clear search query"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="hidden sm:inline-flex absolute right-2 px-1.5 py-0.5 font-mono text-[10px] text-[#6f7b8d] bg-[#141922] border border-[#232a35] rounded-[2px] leading-none"
          >
            /
          </kbd>
        )}
      </div>

      {isOpen && (
        <div
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 bg-[#10141a] border border-[#2c3544] rounded-[2px] overflow-hidden"
          style={{ boxShadow: '0 12px 28px rgba(0, 0, 0, 0.52)' }}
        >
          {results.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Search results"
              className="max-h-72 overflow-y-auto panel-scroll divide-y divide-[#1a2029]"
            >
              {results.map((item, idx) => {
                const domain = DOMAINS[item.node.domain];
                const isActive = idx === safeActiveIndex;
                return (
                  <li
                    key={item.node.id}
                    id={`${listboxId}-opt-${item.node.id}`}
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSelection(item.node.id);
                    }}
                    className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer transition-colors duration-100 ${
                      isActive ? 'bg-[#211118]' : 'hover:bg-[#161b22]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 shrink-0"
                        style={{
                          backgroundColor: isActive ? TOKENS.color.accentText : domain.color,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium text-[#e6eaf0] truncate">
                          {item.node.name}
                        </div>
                        {item.matchedAlias ? (
                          <div className="text-[10.5px] text-[#8893a3] truncate">
                            Alias: {item.matchedAlias}
                          </div>
                        ) : (
                          <div className="font-mono text-[10px] text-[#6f7b8d] truncate">
                            {item.node.id}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="text-[10.5px] font-mono text-[#8893a3] shrink-0 whitespace-nowrap">
                      {domain.shortLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-3.5 py-4 text-xs text-[#8893a3]">
              No matching technologies in the active domains.
            </div>
          )}

          {hiddenMatchesCount > 0 && (
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 border-t text-[11px]"
              style={{
                backgroundColor: TOKENS.color.warningBg,
                borderColor: TOKENS.color.warningBorder,
                color: TOKENS.color.warningText,
              }}
            >
              <span className="tabular-nums">
                {hiddenMatchesCount} {hiddenMatchesCount === 1 ? 'match' : 'matches'} hidden by
                domain filter
              </span>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onShowAllDomains();
                }}
                className="font-medium underline hover:text-white whitespace-nowrap cursor-pointer"
              >
                Show all domains
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
