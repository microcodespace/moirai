import type { Metadata } from 'next';
import { Suspense } from 'react';
import { loadCatalog } from '@/lib/graph';
import { RelationshipExplorer } from '@/components/relationship/RelationshipExplorer';

export const metadata: Metadata = {
  title: 'Relationship Explorer — MOIRAI',
  description:
    'Compare any two technologies in MOIRAI to explore direct links, ranked indirect paths, shared dependencies, stack layers, and documented references.',
};

export default function ExplorePage() {
  const catalog = loadCatalog();

  return (
    <Suspense
      fallback={
        <div className="h-dvh w-screen bg-[#07090d] flex items-center justify-center">
          <span className="font-mono text-[11px] text-[#7c8c9f] tracking-[0.06em]">
            Loading Relationship Explorer…
          </span>
        </div>
      }
    >
      <RelationshipExplorer catalog={catalog} />
    </Suspense>
  );
}
