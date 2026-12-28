'use client';

import { ArrowLeft, AlertTriangle } from 'lucide-react';

interface SpatialFallbackProps {
  reason?: string;
  selectedNodeName?: string | null;
  onReturnToAtlas: () => void;
}

export function SpatialFallback({
  reason,
  selectedNodeName,
  onReturnToAtlas,
}: SpatialFallbackProps) {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center p-6 bg-[#090b0e] text-[#e6eaf0]"
    >
      <div className="max-w-md w-full px-6 py-5 bg-[#101318] border border-[#2c3544] rounded-[2px]">
        <div className="flex items-center gap-2.5 text-[#fda4af] mb-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <h2 className="font-display text-[15px] font-semibold tracking-[0.03em]">
            Spatial view unavailable
          </h2>
        </div>

        <p className="text-[12.5px] leading-relaxed text-[#b0b9c6] mb-3">
          {reason ||
            'WebGL could not be initialized on this device or browser. All technologies, relationships, search, filters, and inspector details remain available.'}
        </p>

        {selectedNodeName && (
          <p className="text-[11.5px] font-mono text-[#8d98a8] mb-4">
            Selection preserved: <span className="text-[#e6eaf0]">{selectedNodeName}</span>
          </p>
        )}

        <button
          type="button"
          onClick={onReturnToAtlas}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium text-white bg-[#be123c] hover:bg-[#e11d48] rounded-[2px] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Atlas view</span>
        </button>
      </div>
    </div>
  );
}
