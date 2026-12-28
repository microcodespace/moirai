'use client';

import dynamic from 'next/dynamic';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RelationshipDiagram2D } from './RelationshipDiagram2D';
import type { RelationshipSpatialSceneProps } from './RelationshipSpatialScene';

const DynamicSpatialScene = dynamic(
  () =>
    import('./RelationshipSpatialScene').then((mod) => ({
      default: mod.RelationshipSpatialScene,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-[#07090d] flex items-center justify-center">
        <span className="font-mono text-[11px] text-[#7c8c9f] tracking-[0.06em]">
          Initializing spatial explorer…
        </span>
      </div>
    ),
  },
);

interface ErrorBoundaryState {
  hasError: boolean;
}

class SpatialErrorBoundary extends Component<
  { fallback: ReactNode; onError: () => void; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function RelationshipSpatialLoader(props: RelationshipSpatialSceneProps) {
  const fallback = (
    <RelationshipDiagram2D
      layout={props.layout}
      analysis={props.analysis}
      mode={props.mode}
      showContextLayer={props.showContextLayer}
      selectedEdgeId={props.selectedEdgeId}
      focusedNodeId={props.focusedNodeId}
      onSelectEdge={props.onSelectEdge}
      onSelectNode={props.onSelectNode}
      notice="3D view unavailable on this device. Displaying interactive 2D schematic."
    />
  );

  return (
    <SpatialErrorBoundary
      fallback={fallback}
      onError={() => props.onFallbackTo2D('3D view encountered a rendering error.')}
    >
      <DynamicSpatialScene {...props} />
    </SpatialErrorBoundary>
  );
}
