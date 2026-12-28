'use client';

import dynamic from 'next/dynamic';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ArchitectureDiagram2D } from './ArchitectureDiagram2D';
import type { ArchitectureSpatialSceneProps } from './ArchitectureSpatialScene';

const DynamicArchitectureSpatial = dynamic(
  () =>
    import('./ArchitectureSpatialScene').then((mod) => ({
      default: mod.ArchitectureSpatialScene,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-[#080b10] flex items-center justify-center">
        <span className="font-mono text-[11px] text-[#7e8e9f] tracking-[0.04em]">
          Loading 3D architecture model…
        </span>
      </div>
    ),
  },
);

class ArchitectureErrorBoundary extends Component<
  { fallback: ReactNode; onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function ArchitectureSpatialLoader(props: ArchitectureSpatialSceneProps) {
  const fallback = (
    <ArchitectureDiagram2D
      model={props.model}
      layout={props.layout}
      viewMode={props.viewMode}
      selectedComponentId={props.selectedComponentId}
      highlightedComponentIds={props.highlightedComponentIds}
      highlightedConnectionIds={props.highlightedConnectionIds}
      onSelectComponent={props.onSelectComponent}
      onDrillIntoComponent={props.onDrillIntoComponent}
      notice="3D view unavailable on this device. Showing accessible 2D architecture diagram."
    />
  );

  return (
    <ArchitectureErrorBoundary
      fallback={fallback}
      onError={() => props.onFallbackTo2D('3D renderer encountered an error.')}
    >
      <DynamicArchitectureSpatial {...props} />
    </ArchitectureErrorBoundary>
  );
}
