import { Suspense } from 'react';
import { loadCatalog } from '@/lib/graph';
import { LabWorkspace } from '@/components/lab/LabWorkspace';

export const metadata = {
  title: 'MOIRAI Laboratory — Interactive Technology Experiments',
  description:
    'Deterministic, hands-on simulations for CPU caching, process scheduling, network latency, database B-tree indexing, memory allocation, and distributed replication.',
};

export default function LabPage() {
  const catalog = loadCatalog();

  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#07090D] font-mono text-[12px] text-[#7c8c9f]">
          Loading MOIRAI Laboratory…
        </div>
      }
    >
      <LabWorkspace catalog={catalog} />
    </Suspense>
  );
}
