'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import { DOMAIN_LIST, type TechCatalog } from '@/lib/graph';

interface CategoriesAndAboutSectionProps {
  catalog: TechCatalog;
}

export function CategoriesAndAboutSection({ catalog }: CategoriesAndAboutSectionProps) {
  const [query, setQuery] = useState('');

  const domainCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of catalog.nodes) {
      counts.set(node.domain, (counts.get(node.domain) ?? 0) + 1);
    }
    return counts;
  }, [catalog.nodes]);

  const filteredDomains = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOMAIN_LIST;
    return DOMAIN_LIST.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.shortLabel.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q),
    );
  }, [query]);

  // Quiet live atlas fragment nodes (real catalog edges only)
  const fragmentNodes = useMemo(() => {
    const wanted = ['cpu', 'os-kernel', 'compiler', 'database', 'tcp', 'kubernetes', 'llm'];
    return wanted
      .map((id, i) => {
        const n = catalog.nodes.find((item) => item.id === id);
        if (!n) return null;
        return {
          id: n.id,
          name: n.name,
          x: 70 + i * 115,
          y: i % 2 === 0 ? 52 : 98,
        };
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);
  }, [catalog.nodes]);

  return (
    <>
      {/* Section 05 — Explore the atlas */}
      <section
        id="categories"
        aria-labelledby="categories-heading"
        className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <p className="text-[12px] font-medium text-[#56c2d6]">05 · Explore the technology atlas</p>
            <h2
              id="categories-heading"
              className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#f0f3f7] sm:text-3xl"
            >
              Browse by domain
            </h2>
            <p className="mt-2 text-[15px] text-[#b0b9c6]">
              {catalog.nodes.length} technologies and {catalog.edges.length} documented
              relationships across {DOMAIN_LIST.length} domains.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6f7b8d]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search domains…"
              aria-label="Filter technology domains"
              className="h-10 w-full rounded-[3px] border border-white/[0.1] bg-[#0e131a] pr-3 pl-9 text-sm text-[#e6eaf0] placeholder:text-[#6f7b8d] focus:border-[#56c2d6]/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {filteredDomains.map((domain) => {
            const count = domainCounts.get(domain.id) ?? 0;
            return (
              <Link
                key={domain.id}
                href={`/atlas?domain=${encodeURIComponent(domain.id)}`}
                className="group flex flex-col justify-between rounded-[4px] border border-white/[0.08] bg-[#0c1016] p-4 transition-colors duration-150 hover:border-[#56c2d6]/45 hover:bg-[#101620]"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#f0f3f7] group-hover:text-white">
                      {domain.label}
                    </h3>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#8893a3]">
                      {count}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#8893a3]">
                    {domain.description}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#7dd3e2]">
                  Filter in atlas
                  <ArrowRight className="h-3 w-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>

        {filteredDomains.length === 0 && (
          <p className="mt-6 text-sm text-[#8893a3]">No domains match &ldquo;{query}&rdquo;.</p>
        )}
      </section>

      {/* Section 06 — About MOIRAI */}
      <section
        id="about"
        aria-labelledby="about-heading"
        className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-[12px] font-medium text-[#56c2d6]">06 · About MOIRAI</p>
            <h2
              id="about-heading"
              className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#f0f3f7] sm:text-3xl"
            >
              Scope and design
            </h2>
          </div>

          <div className="max-w-2xl space-y-4 text-[15px] leading-relaxed text-[#b0b9c6] lg:col-span-8">
            <p>
              Modern computing spans transistors, kernels, compilers, databases, network protocols,
              and machine learning systems, yet most learning material treats each topic in
              isolation. MOIRAI helps readers see how those layers depend on and communicate with
              one another in a single navigable map.
            </p>
            <p>
              The Atlas records technologies and their relationships; the Observatory traces how
              signals and requests travel through real systems; Component Dissection opens key
              nodes to reveal internal responsibilities; and the Laboratory runs deterministic
              simulations where changing one parameter shows what shifts and why.
            </p>
            <p>
              This release runs locally in your browser with a curated dataset of{' '}
              {catalog.nodes.length} nodes, {catalog.edges.length} relationships, 4 architecture
              models, 6 signal walkthroughs, and 6 teaching simulations. All quantitative outputs in
              the lab are simplified model estimates rather than live hardware benchmarks. There are
              no user accounts, backend services, or external telemetry.
            </p>
          </div>
        </div>
      </section>

      {/* Final quiet full-width workspace entry */}
      <section
        aria-label="Enter MOIRAI workspace"
        className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6"
      >
        <div className="relative overflow-hidden rounded-[4px] border border-white/[0.09] bg-[#0c1016] px-6 py-10 sm:px-10">
          <svg
            viewBox="0 0 820 140"
            aria-hidden="true"
            className="pointer-events-none h-28 w-full opacity-55"
          >
            {fragmentNodes.slice(0, -1).map((n, i) => {
              const next = fragmentNodes[i + 1];
              return (
                <line
                  key={`${n.id}-${next.id}`}
                  x1={n.x}
                  y1={n.y}
                  x2={next.x}
                  y2={next.y}
                  stroke="#364458"
                  strokeWidth="1.25"
                />
              );
            })}
            {fragmentNodes.map((n) => (
              <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                <circle r="4" fill="#56c2d6" />
                <text
                  y="-12"
                  textAnchor="middle"
                  fill="#8893a3"
                  fontSize="10.5"
                  fontFamily="var(--font-ibm-plex-mono), monospace"
                >
                  {n.name.split(' ')[0]}
                </text>
              </g>
            ))}
          </svg>

          <div className="mt-4 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <p className="text-[15px] text-[#b0b9c6]">
              Resume your saved progress or jump directly into any MOIRAI tool.
            </p>
            <Link
              href="/home"
              className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[3px] border border-[#56c2d6]/55 bg-[#56c2d6]/18 px-5 text-sm font-medium text-[#e1f6fa] transition-colors duration-150 hover:border-[#56c2d6]/90 hover:bg-[#56c2d6]/28"
            >
              Open workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
