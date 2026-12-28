import { Suspense } from 'react';
import { StarsWorkspace } from '@/components/stars/StarsWorkspace';

export const metadata = {
  title: 'MOIRAI — GitHub Stars Sync',
  description:
    'Import, search, filter, and track changes in public GitHub starred repositories locally in your browser without accounts or tokens.',
};

export default function StarsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#07090D] font-mono text-[12px] text-[#7c8c9f]">
          Loading GitHub Stars…
        </div>
      }
    >
      <StarsWorkspace />
    </Suspense>
  );
}
