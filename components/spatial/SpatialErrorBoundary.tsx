'use client';

import React from 'react';
import { SpatialFallback } from './SpatialFallback';

interface SpatialErrorBoundaryProps {
  children: React.ReactNode;
  selectedNodeName?: string | null;
  onReturnToAtlas: () => void;
}

interface SpatialErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class SpatialErrorBoundary extends React.Component<
  SpatialErrorBoundaryProps,
  SpatialErrorBoundaryState
> {
  constructor(props: SpatialErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): SpatialErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred in Spatial view.',
    };
  }

  componentDidCatch() {
    // Error captured cleanly by getDerivedStateFromError and surfaced in SpatialFallback
  }

  render() {
    if (this.state.hasError) {
      return (
        <SpatialFallback
          reason={`The 3D renderer encountered an error: ${this.state.message}`}
          selectedNodeName={this.props.selectedNodeName}
          onReturnToAtlas={this.props.onReturnToAtlas}
        />
      );
    }
    return this.props.children;
  }
}
