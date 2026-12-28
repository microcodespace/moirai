import type { Metadata } from 'next';
import { Suspense } from 'react';
import { loadCatalog } from '@/lib/graph';
import { ArchitectureExplorer } from '@/components/architecture/ArchitectureExplorer';

export const metadata: Metadata = {
  title: 'Architecture Explorer — MOIRAI',
  description:
    'Inspect curated internal component architectures for CPUs, GPUs, operating systems, and relational databases with exploded views, 2D diagrams, and conceptual walkthroughs.',
};

export default function ArchitecturePage() {
  const catalog = loadCatalog();

  return (
    <Suspense
      fallback={
        <div className="h-dvh w-screen bg-[#080b10] flex items-center justify-center">
          <span className="font-mono text-[11px] text-[#7e8e9f]">
            Loading Architecture Explorer…
          </span>
        </div>
      }
    >
      <ArchitectureExplorer catalog={catalog} />
    </Suspense>
  );
}
