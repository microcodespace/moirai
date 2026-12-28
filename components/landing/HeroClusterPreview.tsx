'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, X } from 'lucide-react';
import { motion } from 'motion/react';
import { DOMAINS, RELATIONSHIPS, type TechCatalog } from '@/lib/graph';

interface HeroClusterPreviewProps {
  catalog: TechCatalog;
  reducedMotion: boolean;
}

interface PlacedClusterNode {
  id: string;
  shortLabel: string;
  x: number;
  y: number;
  primary: boolean;
}

// Curated cluster of real catalog nodes: Browser, DNS, Operating System, Network Interface, Server/Edge
// connected strictly by real documented edges from data/catalog.json.
const CLUSTER_NODES: PlacedClusterNode[] = [
  { id: 'web-browser', shortLabel: 'Browser', x: 105, y: 120, primary: true },
  { id: 'os-kernel', shortLabel: 'Operating System', x: 135, y: 270, primary: true },
  { id: 'http', shortLabel: 'HTTP Server', x: 275, y: 100, primary: false },
  { id: 'load-balancer', shortLabel: 'Server / Edge', x: 430, y: 115, primary: true },
  { id: 'dns', shortLabel: 'DNS', x: 420, y: 255, primary: true },
  { id: 'ip-protocol', shortLabel: 'IP', x: 280, y: 215, primary: false },
  { id: 'ethernet', shortLabel: 'Network Interface', x: 275, y: 315, primary: true },
];

const CLUSTER_ID_SET = new Set(CLUSTER_NODES.map((n) => n.id));

export function HeroClusterPreview({ catalog, reducedMotion }: HeroClusterPreviewProps) {
  const [stage, setStage] = useState<number>(reducedMotion ? 3 : 0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // 3-stage reveal completes within 850ms (< 900ms budget), then stays still unless interacted with
  useEffect(() => {
    if (reducedMotion) {
      queueMicrotask(() => setStage(3));
      return;
    }
    const t1 = window.setTimeout(() => setStage(1), 40);
    const t2 = window.setTimeout(() => setStage(2), 300);
    const t3 = window.setTimeout(() => setStage(3), 560);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [reducedMotion]);

  const nodeMap = useMemo(
    () => new Map(catalog.nodes.map((n) => [n.id, n])),
    [catalog.nodes],
  );

  const placementMap = useMemo(
    () => new Map(CLUSTER_NODES.map((n) => [n.id, n])),
    [],
  );

  // Only draw real documented edges present in data/catalog.json
  const clusterEdges = useMemo(
    () =>
      catalog.edges.filter(
        (e) => CLUSTER_ID_SET.has(e.source) && CLUSTER_ID_SET.has(e.target),
      ),
    [catalog.edges],
  );

  const focusId = hoveredId ?? selectedId;

  const connectedToFocus = useMemo(() => {
    if (!focusId) return new Set<string>();
    const set = new Set<string>([focusId]);
    for (const e of clusterEdges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, clusterEdges]);

  const selectedNode = selectedId ? nodeMap.get(selectedId) ?? null : null;
  const selectedConnections = useMemo(() => {
    if (!selectedId) return [];
    return clusterEdges
      .filter((e) => e.source === selectedId || e.target === selectedId)
      .map((e) => {
        const otherId = e.source === selectedId ? e.target : e.source;
        const other = nodeMap.get(otherId);
        return {
          id: e.id,
          otherName: other?.name ?? otherId,
          relLabel: RELATIONSHIPS[e.type]?.label ?? e.type,
        };
      });
  }, [selectedId, clusterEdges, nodeMap]);

  return (
    <div
      className="relative w-full overflow-hidden rounded-[4px] border border-white/[0.09] bg-[#0c1016]"
      style={{ minHeight: 360 }}
      onMouseMove={(e) => {
        if (reducedMotion) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setParallax({ x: nx * -8, y: ny * -6 });
      }}
      onMouseLeave={() => {
        setHoveredId(null);
        setParallax({ x: 0, y: 0 });
      }}
    >
      {/* Quiet calibrated coordinate grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.08) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      <motion.div
        animate={reducedMotion ? undefined : { x: parallax.x, y: parallax.y }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="relative h-full w-full p-2 sm:p-4"
      >
        <svg
          viewBox="0 0 540 370"
          className="h-auto w-full max-w-full"
          role="img"
          aria-label="Interactive preview of connected technologies from MOIRAI catalog"
        >
          {/* Stage 2: Documented connections */}
          <g
            style={{
              opacity: stage >= 2 ? 1 : 0,
              transition: reducedMotion ? 'none' : 'opacity 260ms cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            {clusterEdges.map((edge) => {
              const a = placementMap.get(edge.source);
              const b = placementMap.get(edge.target);
              if (!a || !b) return null;
              const isHighlighted =
                focusId !== null && (edge.source === focusId || edge.target === focusId);
              const isDimmed = focusId !== null && !isHighlighted;
              return (
                <g key={edge.id}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isHighlighted ? '#56c2d6' : '#3a4659'}
                    strokeWidth={isHighlighted ? 2 : 1.25}
                    strokeOpacity={isDimmed ? 0.2 : isHighlighted ? 0.95 : 0.72}
                    strokeDasharray={RELATIONSHIPS[edge.type]?.strokeDasharray}
                  />
                </g>
              );
            })}
            {/* Subtle structural link noting OS Kernel governs the host stack (visual dashed guide) */}
            <line
              x1={135}
              y1={270}
              x2={275}
              y2={315}
              stroke="#2a3342"
              strokeWidth={1}
              strokeDasharray="3 5"
              strokeOpacity={focusId === 'os-kernel' || focusId === 'ethernet' ? 0.75 : 0.35}
            />
          </g>

          {/* Stage 1: Nodes */}
          <g
            style={{
              opacity: stage >= 1 ? 1 : 0,
              transition: reducedMotion ? 'none' : 'opacity 240ms cubic-bezier(0.16,1,0.3,1)',
            }}
          >
            {CLUSTER_NODES.map((cn) => {
              const realNode = nodeMap.get(cn.id);
              if (!realNode) return null;
              const domainColor = DOMAINS[realNode.domain]?.color ?? '#56c2d6';
              const isSelected = selectedId === cn.id;
              const isActive = focusId === cn.id;
              const isConnected = connectedToFocus.has(cn.id);
              const isDimmed = focusId !== null && !isConnected;
              const width = cn.primary ? 132 : 84;
              const height = cn.primary ? 44 : 32;

              return (
                <g
                  key={cn.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${realNode.name}, ${DOMAINS[realNode.domain]?.shortLabel}. Press Enter to inspect.`}
                  transform={`translate(${cn.x - width / 2}, ${cn.y - height / 2})`}
                  className="cursor-pointer focus:outline-none"
                  onMouseEnter={() => setHoveredId(cn.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(cn.id)}
                  onBlur={() => setHoveredId(null)}
                  onClick={() => setSelectedId((prev) => (prev === cn.id ? null : cn.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId((prev) => (prev === cn.id ? null : cn.id));
                    }
                  }}
                  style={{
                    opacity: isDimmed ? 0.38 : 1,
                    transition: reducedMotion ? 'none' : 'opacity 180ms cubic-bezier(0.16,1,0.3,1)',
                  }}
                >
                  <rect
                    width={width}
                    height={height}
                    rx={3}
                    fill={isSelected ? '#12262e' : cn.primary ? '#121720' : '#0f131a'}
                    stroke={isSelected || isActive ? '#56c2d6' : isConnected ? domainColor : '#2c3645'}
                    strokeWidth={isSelected || isActive ? 1.75 : 1}
                  />
                  {/* Stage 3: Labels */}
                  <g
                    style={{
                      opacity: stage >= 3 ? 1 : 0,
                      transition: reducedMotion ? 'none' : 'opacity 250ms cubic-bezier(0.16,1,0.3,1)',
                    }}
                  >
                    <text
                      x={width / 2}
                      y={cn.primary ? 20 : 20}
                      textAnchor="middle"
                      fill={isSelected || isActive ? '#eaf9fc' : '#e2e8f0'}
                      fontSize={cn.primary ? 12 : 10.5}
                      fontWeight={cn.primary ? 600 : 500}
                      fontFamily="var(--font-ibm-plex-sans), sans-serif"
                    >
                      {cn.shortLabel}
                    </text>
                    {cn.primary && (
                      <text
                        x={width / 2}
                        y={34}
                        textAnchor="middle"
                        fill="#8893a3"
                        fontSize={9.5}
                        fontFamily="var(--font-ibm-plex-mono), monospace"
                      >
                        {DOMAINS[realNode.domain]?.shortLabel}
                      </text>
                    )}
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
      </motion.div>

      {/* Quiet caption inside preview bottom edge */}
      {!selectedNode && (
        <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#0b0f15] px-3.5 py-2 text-[11px] text-[#8893a3]">
          <span>Select or focus a node to inspect documented connections</span>
          <span className="font-mono tabular-nums text-[#6f7b8d]">
            {clusterEdges.length} direct links shown
          </span>
        </div>
      )}

      {/* Floating glass explanation popover on node selection */}
      {selectedNode && (
        <div className="glass-panel m-3 rounded-[4px] p-3.5 text-xs sm:absolute sm:right-3 sm:bottom-3 sm:m-0 sm:max-w-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] text-[#56c2d6]">
                {DOMAINS[selectedNode.domain]?.label}
              </div>
              <h3 className="mt-0.5 text-sm font-semibold text-[#f0f3f7]">
                {selectedNode.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close node explanation"
              className="rounded-[2px] p-1 text-[#8893a3] hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1.5 leading-relaxed text-[#b0b9c6]">{selectedNode.summary}</p>
          {selectedConnections.length > 0 && (
            <p className="mt-2 font-mono text-[10.5px] text-[#8893a3]">
              {selectedConnections
                .slice(0, 3)
                .map((c) => `${c.relLabel} ${c.otherName}`)
                .join(' · ')}
            </p>
          )}
          <Link
            href={`/atlas?node=${encodeURIComponent(selectedNode.id)}`}
            className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-[#7dd3e2] hover:text-[#c7f2f9]"
          >
            Inspect in atlas
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
