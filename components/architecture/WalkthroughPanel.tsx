'use client';

import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { ArchitectureModel, OperationWalkthrough } from '@/lib/architecture';

interface WalkthroughPanelProps {
  model: ArchitectureModel;
  walkthrough: OperationWalkthrough;
  stepIndex: number;
  isPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onJumpToStep: (index: number) => void;
  onSelectComponent: (componentId: string) => void;
}

export function WalkthroughPanel({
  model,
  walkthrough,
  stepIndex,
  isPlaying,
  onPrev,
  onNext,
  onTogglePlay,
  onRestart,
  onJumpToStep,
  onSelectComponent,
}: WalkthroughPanelProps) {
  const [showTranscript, setShowTranscript] = useState(false);

  const total = walkthrough.steps.length;
  const step = walkthrough.steps[Math.min(stepIndex, Math.max(0, total - 1))];
  if (!step) return null;

  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= total - 1;

  return (
    <section
      aria-label={`Conceptual walkthrough: ${walkthrough.title}`}
      className="shrink-0 bg-[#0d1117] border-t border-[#1f2733]"
    >
      <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#19202b]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[12.5px] font-semibold text-[#eef3f7]">
              {walkthrough.title}
            </span>
            <span className="font-mono text-[10px] text-[#8493a5] tabular-nums">
              Step {stepIndex + 1} of {total}
            </span>
            <span className="text-[10.5px] text-[#d99b38]">
              Conceptual walkthrough (not live telemetry or simulation)
            </span>
          </div>
        </div>

        {/* Playback controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart walkthrough"
            title="Restart"
            className="h-7 w-7 flex items-center justify-center rounded-[2px] border border-[#242e3d] text-[#98a6b8] hover:text-[#eef3f7] hover:bg-[#161e29] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onPrev}
            disabled={isFirst}
            aria-label="Previous step"
            title="Previous step"
            className="h-7 px-2 flex items-center gap-1 rounded-[2px] border border-[#242e3d] text-[11px] text-[#b8c4d2] hover:text-[#eef3f7] hover:bg-[#161e29] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
            className={`h-7 px-2.5 flex items-center gap-1 rounded-[2px] border text-[11px] font-medium cursor-pointer ${
              isPlaying
                ? 'bg-[#2a1f0e] border-[#d99b38] text-[#f0cf8e]'
                : 'bg-[#12262c] border-[#2e5d66] text-[#aee6ed] hover:bg-[#18333b]'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={isLast}
            aria-label="Next step"
            title="Next step"
            className="h-7 px-2 flex items-center gap-1 rounded-[2px] border border-[#242e3d] text-[11px] text-[#b8c4d2] hover:text-[#eef3f7] hover:bg-[#161e29] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            aria-expanded={showTranscript}
            className="h-7 px-2 flex items-center gap-1 rounded-[2px] border border-[#242e3d] text-[11px] text-[#98a6b8] hover:text-[#eef3f7] hover:bg-[#161e29] cursor-pointer ml-1"
          >
            <FileText className="w-3 h-3" />
            <span className="hidden md:inline">Transcript</span>
          </button>
        </div>
      </div>

      {/* Active step readout */}
      <div className="px-3.5 py-2.5 space-y-2">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 max-w-3xl">
            <h3 className="text-[12.5px] font-semibold text-[#f0f4f8]">{step.title}</h3>
            <p className="text-[12px] leading-relaxed text-[#bfc9d6]">{step.description}</p>
            {step.detailNote && (
              <p className="text-[11px] text-[#8d9cae] italic">{step.detailNote}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {step.activeComponentIds.map((compId) => {
              const comp = model.components.find((c) => c.id === compId);
              if (!comp) return null;
              return (
                <button
                  key={compId}
                  type="button"
                  onClick={() => onSelectComponent(compId)}
                  className="px-2 py-0.5 text-[10.5px] font-mono border border-[#5c451e] bg-[#1a140b] text-[#f0cf8e] hover:border-[#d99b38] rounded-[2px] cursor-pointer"
                >
                  {comp.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Complete transcript */}
        {showTranscript && (
          <div className="pt-2.5 border-t border-[#1b222e] max-h-44 overflow-y-auto panel-scroll space-y-2">
            <p className="text-[10.5px] text-[#8493a5]">{walkthrough.caveat}</p>
            <ol className="space-y-1.5">
              {walkthrough.steps.map((s, idx) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onJumpToStep(idx)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-[2px] border transition-colors cursor-pointer ${
                      idx === stepIndex
                        ? 'bg-[#19150d] border-[#664c20] text-[#f2dfb5]'
                        : 'bg-[#090d12] border-[#1a222d] text-[#9aa9ba] hover:text-[#dce5ef]'
                    }`}
                  >
                    <div className="text-[11.5px] font-medium">{s.title}</div>
                    <div className="text-[11px] leading-snug opacity-90">{s.description}</div>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
