'use client';

import React, { Component } from 'react';
import dynamic from 'next/dynamic';
import type { FlowEdge, FlowLayoutResult, FlowNode, FlowStep } from '@/lib/observatory';
import { ObservatoryDiagram2D } from './ObservatoryDiagram2D';

interface ObservatorySpatialLoaderProps {
  layout: FlowLayoutResult;
  edges: FlowEdge[];
  activeStep: FlowStep | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  expandedNodeIds: Set<string>;
  dependencyFocusNodeId: string | null;
  upstreamNodes: Set<string>;
  downstreamNodes: Set<string>;
  upstreamEdges: Set<string>;
  downstreamEdges: Set<string>;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  onSelectNode: (node: FlowNode) => void;
  onSelectEdge: (edge: FlowEdge) => void;
  onToggleExpandNode: (nodeId: string) => void;
  onFallbackTo2D: (reason: string) => void;
}

const LazySpatialScene = dynamic(() => import('./ObservatorySpatialScene'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#07090d] text-[12px] font-mono text-[#7c8c9f]">
      Initializing 3D spatial observatory…
    </div>
  ),
});

class SpatialErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function ObservatorySpatialLoader(props: ObservatorySpatialLoaderProps) {
  const fallback2D = (
    <ObservatoryDiagram2D
      layout={props.layout}
      edges={props.edges}
      activeStep={props.activeStep}
      selectedNodeId={props.selectedNodeId}
      selectedEdgeId={props.selectedEdgeId}
      expandedNodeIds={props.expandedNodeIds}
      dependencyFocusNodeId={props.dependencyFocusNodeId}
      upstreamNodes={props.upstreamNodes}
      downstreamNodes={props.downstreamNodes}
      upstreamEdges={props.upstreamEdges}
      downstreamEdges={props.downstreamEdges}
      isPlaying={props.isPlaying}
      prefersReducedMotion={props.prefersReducedMotion}
      notice="3D view unavailable — showing full-parity 2D schematic."
      onSelectNode={props.onSelectNode}
      onSelectEdge={props.onSelectEdge}
      onToggleExpandNode={props.onToggleExpandNode}
    />
  );

  return (
    <SpatialErrorBoundary fallback={fallback2D}>
      <LazySpatialScene
        layout={props.layout}
        edges={props.edges}
        activeStep={props.activeStep}
        selectedNodeId={props.selectedNodeId}
        selectedEdgeId={props.selectedEdgeId}
        isPlaying={props.isPlaying}
        prefersReducedMotion={props.prefersReducedMotion}
        onSelectNode={props.onSelectNode}
        onSelectEdge={props.onSelectEdge}
        onFallbackTo2D={props.onFallbackTo2D}
      />
    </SpatialErrorBoundary>
  );
}
