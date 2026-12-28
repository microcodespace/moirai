import { Suspense } from 'react';
import { loadCatalog } from '@/lib/graph';
import { ObservatoryWorkspace } from '@/components/observatory/ObservatoryWorkspace';

export const metadata = {
  title: 'MOIRAI Observatory — Technology Signal & Data-Flow',
  description:
    'Interactive signal, protocol, and data-flow observatory tracing how information moves across hardware, operating systems, networks, databases, cloud services, and AI pipelines.',
};

export default function ObservatoryPage() {
  const catalog = loadCatalog();

  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#07090d] font-mono text-[12px] text-[#7c8c9f]">
          Loading MOIRAI Observatory…
        </div>
      }
    >
      <ObservatoryWorkspace catalog={catalog} />
    </Suspense>
  );
}
