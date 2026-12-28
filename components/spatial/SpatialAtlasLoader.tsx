'use client';

import dynamic from 'next/dynamic';
import { SpatialErrorBoundary } from './SpatialErrorBoundary';
import type { SpatialAtlasProps } from './SpatialAtlas';

const DynamicSpatialAtlas = dynamic(
  () => import('./SpatialAtlas').then((mod) => mod.SpatialAtlas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#090b0e] text-[#949ead]">
        <div className="px-4 py-3 border border-[#232a35] bg-[#101318] rounded-[2px] font-mono text-[11.5px]">
          Loading Spatial view...
        </div>
      </div>
    ),
  },
);

export function SpatialAtlasLoader(props: SpatialAtlasProps) {
  const selectedName = props.selectedNodeId
    ? props.allNodes.find((n) => n.id === props.selectedNodeId)?.name ?? null
    : null;

  return (
    <SpatialErrorBoundary
      selectedNodeName={selectedName}
      onReturnToAtlas={props.onReturnToAtlas}
    >
      <DynamicSpatialAtlas {...props} />
    </SpatialErrorBoundary>
  );
}
