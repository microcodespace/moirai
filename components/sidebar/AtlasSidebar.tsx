'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, Route, Search, X } from 'lucide-react';
import {
  DOMAIN_LIST,
  DOMAINS,
  type DomainId,
  type TechCatalog,
  type TechNode,
} from '@/lib/graph';
import { TOKENS } from '@/lib/design-tokens';

interface AtlasSidebarProps {
  catalog: TechCatalog;
  activeDomains: DomainId[];
  selectedNodeId: string | null;
  pathStartId: string | null;
  pathTargetId: string | null;
  onToggleDomain: (domainId: DomainId) => void;
  onSoloDomain: (domainId: DomainId) => void;
  onShowAllDomains: () => void;
  onClearDomains: () => void;
  onSelectNode: (nodeId: string, centerMap?: boolean) => void;
  onSetPathStart: (nodeId: string | null) => void;
  onSetPathTarget: (nodeId: string | null) => void;
  onClearPath: () => void;
  onCloseMobile?: () => void;
}

export function AtlasSidebar({
  catalog,
  activeDomains,
  selectedNodeId,
  pathStartId,
  pathTargetId,
  onToggleDomain,
  onSoloDomain,
  onShowAllDomains,
  onClearDomains,
  onSelectNode,
  onSetPathStart,
  onSetPathTarget,
  onClearPath,
  onCloseMobile,
}: AtlasSidebarProps) {
  const [nodeListExpanded, setNodeListExpanded] = useState(true);
  const [pathfinderExpanded, setPathfinderExpanded] = useState(true);
  const [listFilter, setListFilter] = useState('');

  const activeSet = useMemo(() => new Set<DomainId>(activeDomains), [activeDomains]);
  const normalizedFilter = listFilter.trim().toLowerCase();

  const countsByDomain = useMemo(() => {
    const map = new Map<DomainId, number>();
    for (const node of catalog.nodes) {
      map.set(node.domain, (map.get(node.domain) ?? 0) + 1);
    }
    return map;
  }, [catalog.nodes]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? catalog.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [catalog.nodes, selectedNodeId],
  );
  const isSelectedHidden = Boolean(selectedNode && !activeSet.has(selectedNode.domain));

  const groupedVisibleNodes = useMemo(() => {
    const groups: Array<{ domainId: DomainId; nodes: TechNode[] }> = [];
    for (const domain of DOMAIN_LIST) {
      if (!activeSet.has(domain.id)) continue;
      const nodes = catalog.nodes
        .filter((n) => {
          if (n.domain !== domain.id) return false;
          if (!normalizedFilter) return true;
          return (
            n.name.toLowerCase().includes(normalizedFilter) ||
            n.id.toLowerCase().includes(normalizedFilter) ||
            n.aliases.some((a) => a.toLowerCase().includes(normalizedFilter))
          );
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      if (nodes.length > 0) {
        groups.push({ domainId: domain.id, nodes });
      }
    }
    return groups;
  }, [catalog.nodes, activeSet, normalizedFilter]);

  const sortedAllNodes = useMemo(
    () => [...catalog.nodes].sort((a, b) => a.name.localeCompare(b.name)),
    [catalog.nodes],
  );

  const visibleDomainCount = useMemo(
    () => catalog.nodes.filter((n) => activeSet.has(n.domain)).length,
    [catalog.nodes, activeSet],
  );

  const filteredNodeCount = useMemo(
    () => groupedVisibleNodes.reduce((sum, g) => sum + g.nodes.length, 0),
    [groupedVisibleNodes],
  );

  const allActive = activeDomains.length === DOMAIN_LIST.length;

  return (
    <aside
      aria-label="Domains, filters, and technology list"
      className="h-full flex flex-col bg-[#101318] border-r border-[#232a35]"
    >
      {/* Sidebar header */}
      <div className="flex items-center justify-between px-3.5 h-10 shrink-0 border-b border-[#232a35]">
        <h2 className="font-display text-[11.5px] font-semibold tracking-[0.04em] text-[#d5dce6] whitespace-nowrap">
          Catalog
        </h2>
        <div className="flex items-center gap-2">
          <span
            className="font-mono text-[10.5px] text-[#8893a3] tabular-nums"
            aria-label={`${visibleDomainCount} of ${catalog.nodes.length} technologies visible`}
          >
            {visibleDomainCount}/{catalog.nodes.length}
          </span>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden h-9 w-9 flex items-center justify-center text-[#949ead] hover:text-[#e6eaf0] rounded-[2px] cursor-pointer"
              aria-label="Close catalog sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll">
        {/* Discoverability notice when current selection is hidden by domain filters */}
        {selectedNode && isSelectedHidden && (
          <div
            className="px-3.5 py-2.5 border-b text-[11px]"
            style={{
              backgroundColor: TOKENS.color.warningBg,
              borderColor: TOKENS.color.warningBorder,
              color: TOKENS.color.warningText,
            }}
          >
            <div className="flex items-center gap-1.5 font-medium mb-1">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Selected hidden: {selectedNode.name}</span>
            </div>
            <div className="flex items-center gap-3 text-[10.5px]">
              <button
                type="button"
                onClick={() => onToggleDomain(selectedNode.domain)}
                className="inline-flex items-center gap-1 underline hover:text-white cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                <span>Show {DOMAINS[selectedNode.domain].shortLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectNode(selectedNode.id, false)}
                className="underline hover:text-white cursor-pointer"
              >
                Inspect
              </button>
            </div>
          </div>
        )}

        {/* Domains filter section */}
        <section aria-label="Technology domains" className="px-3.5 py-3 border-b border-[#1e242e]">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[11px] font-medium text-[#8893a3]">Domains</h3>
            <div className="flex items-center gap-2 text-[10.5px]">
              <button
                type="button"
                onClick={onShowAllDomains}
                disabled={allActive}
                className={`transition-colors whitespace-nowrap ${
                  allActive
                    ? 'text-[#4e5868] cursor-default'
                    : 'text-[#b0b9c6] hover:text-[#fda4af] cursor-pointer'
                }`}
              >
                All
              </button>
              <span className="text-[#343e4f]" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={onClearDomains}
                className="text-[#b0b9c6] hover:text-[#fda4af] transition-colors cursor-pointer whitespace-nowrap"
              >
                None
              </button>
            </div>
          </div>

          <ul className="space-y-1">
            {DOMAIN_LIST.map((domain) => {
              const isActive = activeSet.has(domain.id);
              const count = countsByDomain.get(domain.id) ?? 0;
              return (
                <li key={domain.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleDomain(domain.id)}
                    aria-pressed={isActive}
                    className={`flex-1 flex items-center justify-between gap-2 px-2 py-1.5 min-h-[34px] rounded-[2px] text-left border transition-colors duration-120 cursor-pointer min-w-0 ${
                      isActive
                        ? 'bg-[#161b22] border-[#262e3a] text-[#e6eaf0]'
                        : 'bg-transparent border-transparent text-[#6f7b8d] hover:text-[#b0b9c6] hover:bg-[#141820]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 shrink-0 transition-opacity"
                        style={{
                          backgroundColor: domain.color,
                          opacity: isActive ? 1 : 0.25,
                        }}
                      />
                      <span className="text-[12px] truncate">{domain.shortLabel}</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#8893a3] tabular-nums shrink-0">
                      {count}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSoloDomain(domain.id)}
                    title={`Show only ${domain.label}`}
                    aria-label={`Show only ${domain.label}`}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 px-1.5 py-1.5 font-mono text-[9.5px] text-[#8893a3] hover:text-[#fda4af] transition-opacity cursor-pointer shrink-0"
                  >
                    only
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Pathfinder quick selector */}
        <section aria-label="Pathfinder" className="px-3.5 py-3 border-b border-[#1e242e]">
          <button
            type="button"
            onClick={() => setPathfinderExpanded((prev) => !prev)}
            aria-expanded={pathfinderExpanded}
            className="w-full flex items-center justify-between text-[11px] font-medium text-[#8893a3] hover:text-[#e6eaf0] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Route className="w-3.5 h-3.5" />
              <span>Find path</span>
            </span>
            {pathfinderExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {pathfinderExpanded && (
            <div className="mt-2.5 space-y-2">
              <label className="block">
                <span className="block text-[10px] font-mono text-[#8893a3] mb-1">Start</span>
                <select
                  aria-label="Path start technology"
                  value={pathStartId ?? ''}
                  onChange={(e) => onSetPathStart(e.target.value || null)}
                  className="w-full h-9 sm:h-8 px-2 bg-[#0c0f14] border border-[#232a35] focus:border-[#e11d48] rounded-[2px] text-[12px] text-[#e6eaf0] outline-none"
                >
                  <option value="">Select start...</option>
                  {sortedAllNodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[10px] font-mono text-[#8893a3] mb-1">Target</span>
                <select
                  aria-label="Path target technology"
                  value={pathTargetId ?? ''}
                  onChange={(e) => onSetPathTarget(e.target.value || null)}
                  className="w-full h-9 sm:h-8 px-2 bg-[#0c0f14] border border-[#232a35] focus:border-[#e11d48] rounded-[2px] text-[12px] text-[#e6eaf0] outline-none"
                >
                  <option value="">Select target...</option>
                  {sortedAllNodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </label>

              {(pathStartId || pathTargetId) && (
                <button
                  type="button"
                  onClick={onClearPath}
                  className="text-[11px] text-[#949ead] hover:text-[#fda4af] transition-colors cursor-pointer"
                >
                  Clear path selection
                </button>
              )}
            </div>
          )}
        </section>

        {/* Collapsible searchable node list alternative to the canvas */}
        <section aria-label="Node list" className="px-3.5 py-3">
          <button
            type="button"
            onClick={() => setNodeListExpanded((prev) => !prev)}
            aria-expanded={nodeListExpanded}
            className="w-full flex items-center justify-between text-[11px] font-medium text-[#8893a3] hover:text-[#e6eaf0] transition-colors cursor-pointer mb-2"
          >
            <span>Technologies</span>
            <span className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-[#6f7b8d] tabular-nums">
                {normalizedFilter ? `${filteredNodeCount}/${visibleDomainCount}` : visibleDomainCount}
              </span>
              {nodeListExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {nodeListExpanded && (
            <div className="space-y-3">
              {/* Compact inline list filter */}
              <div className="relative flex items-center">
                <Search
                  aria-hidden="true"
                  className="absolute left-2 w-3 h-3 text-[#6f7b8d] pointer-events-none"
                />
                <input
                  type="text"
                  value={listFilter}
                  onChange={(e) => setListFilter(e.target.value)}
                  aria-label="Filter technology list"
                  placeholder="Filter list..."
                  className="w-full h-8 pl-7 pr-7 bg-[#0c0f14] border border-[#232a35] focus:border-[#e11d48] rounded-[2px] text-[11.5px] text-[#e6eaf0] placeholder:text-[#6f7b8d] outline-none"
                />
                {listFilter && (
                  <button
                    type="button"
                    onClick={() => setListFilter('')}
                    aria-label="Clear list filter"
                    className="absolute right-1.5 h-5 w-5 flex items-center justify-center text-[#8893a3] hover:text-[#e6eaf0] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {groupedVisibleNodes.length === 0 ? (
                <p className="text-[11.5px] text-[#8893a3] py-2 leading-relaxed">
                  {activeDomains.length === 0
                    ? 'No domains active. Select a domain above to browse nodes.'
                    : `No technologies match "${listFilter.trim()}" in the active domains.`}
                </p>
              ) : (
                groupedVisibleNodes.map(({ domainId, nodes }) => {
                  const domain = DOMAINS[domainId];
                  return (
                    <div key={domainId}>
                      <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#8893a3] mb-1">
                        <span
                          aria-hidden="true"
                          className="w-1.5 h-1.5 shrink-0"
                          style={{ backgroundColor: domain.color }}
                        />
                        <span>{domain.shortLabel}</span>
                      </div>
                      <ul className="space-y-0.5">
                        {nodes.map((node) => {
                          const isSelected = node.id === selectedNodeId;
                          return (
                            <li key={node.id}>
                              <button
                                type="button"
                                onClick={() => onSelectNode(node.id, true)}
                                aria-current={isSelected ? 'true' : undefined}
                                className={`w-full px-2 py-1.5 min-h-[32px] rounded-[2px] text-left text-[12px] truncate transition-colors duration-100 cursor-pointer flex items-center justify-between gap-2 ${
                                  isSelected
                                    ? 'bg-[#211118] text-[#fda4af] font-medium border border-[#be123c]/60'
                                    : 'text-[#b7c0cc] hover:text-[#e6eaf0] hover:bg-[#161b22] border border-transparent'
                                }`}
                              >
                                <span className="truncate">{node.name}</span>
                                {isSelected && (
                                  <span
                                    aria-hidden="true"
                                    className="font-mono text-[9px] text-[#fda4af] shrink-0"
                                  >
                                    ■
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </div>

      {/* Honest catalog metadata footer */}
      <div className="px-3.5 py-2.5 border-t border-[#1e242e] text-[10.5px] font-mono text-[#6f7b8d] tabular-nums shrink-0">
        {catalog.nodes.length} nodes · {catalog.edges.length} links · v{catalog.catalogVersion}
      </div>
    </aside>
  );
}
