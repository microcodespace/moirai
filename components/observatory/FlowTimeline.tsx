'use client';

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  PLAYBACK_SPEEDS,
  getProtocolById,
  type FlowScenario,
  type FlowStep,
} from '@/lib/observatory';

interface FlowTimelineProps {
  scenario: FlowScenario;
  activeVariant: string | null;
  stepIndex: number;
  activeStep: FlowStep | null;
  isPlaying: boolean;
  playbackSpeed: number;
  open: boolean;
  onToggleOpen: () => void;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRestart: () => void;
  onJumpToStep: (idx: number) => void;
  onSpeedChange: (speed: number) => void;
  onOpenProtocol: (protocolId: string) => void;
  onOpenPacket: (messageId: string) => void;
}

export function FlowTimeline({
  scenario,
  activeVariant,
  stepIndex,
  activeStep,
  isPlaying,
  playbackSpeed,
  open,
  onToggleOpen,
  onPlayPause,
  onPrev,
  onNext,
  onRestart,
  onJumpToStep,
  onSpeedChange,
  onOpenProtocol,
  onOpenPacket,
}: FlowTimelineProps) {
  const stepCount = scenario.steps.length;
  const variantNote =
    activeStep && activeVariant && activeStep.variantNotes
      ? activeStep.variantNotes[activeVariant]
      : null;

  return (
    <section
      aria-label="Sequential signal flow timeline"
      className="shrink-0 bg-[#0c1016] border-t border-[#1f2733] flex flex-col"
    >
      {/* Compact control bar */}
      <div className="min-h-[38px] px-3 py-1 flex flex-wrap items-center justify-between gap-2 border-b border-[#19202b]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart playback"
            title="Restart"
            className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] bg-[#11161e] hover:bg-[#19222e] border border-[#242e3d] rounded-[2px] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onPrev}
            disabled={stepIndex <= 0}
            aria-label="Previous step"
            title="Previous step"
            className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] disabled:opacity-35 bg-[#11161e] hover:bg-[#19222e] border border-[#242e3d] rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onPlayPause}
            aria-label={isPlaying ? 'Pause playback' : 'Play conceptual flow'}
            className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium bg-[#143036] hover:bg-[#1c424a] border border-[#2f6670] text-[#b4e8ef] rounded-[2px] cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={stepIndex >= stepCount - 1}
            aria-label="Next step"
            title="Next step"
            className="h-7 w-7 flex items-center justify-center text-[#98a6b8] hover:text-[#eef4f8] disabled:opacity-35 bg-[#11161e] hover:bg-[#19222e] border border-[#242e3d] rounded-[2px] cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <label className="ml-1.5 inline-flex items-center gap-1 text-[10px] font-mono text-[#7c8c9f]">
            <span className="sr-only">Playback speed</span>
            <select
              value={playbackSpeed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              aria-label="Playback speed"
              className="h-7 px-1.5 bg-[#080b10] border border-[#242e3d] rounded-[2px] text-[#c7d1dd] text-[10.5px]"
            >
              {PLAYBACK_SPEEDS.map((spd) => (
                <option key={spd} value={spd}>
                  {spd}×
                </option>
              ))}
            </select>
          </label>

          <span className="ml-2 font-mono text-[10.5px] text-[#98a6b8] tabular-nums">
            Step {stepCount > 0 ? stepIndex + 1 : 0}/{stepCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline font-mono text-[9.5px] text-[#788799]">
            Conceptual playback — not live network traffic or hardware telemetry
          </span>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            className="inline-flex items-center gap-1 h-7 px-2 text-[10.5px] font-mono text-[#8493a5] hover:text-[#e8edf3] cursor-pointer"
          >
            <span>{open ? 'Hide' : 'Timeline'}</span>
            {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {open && activeStep && (
        <div className="p-3 space-y-2.5">
          {/* Clickable step rail */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {scenario.steps.map((step, idx) => {
              const isCurrent = idx === stepIndex;
              const isPast = idx < stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onJumpToStep(idx)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`shrink-0 px-2 py-1 text-[10.5px] font-mono border rounded-[2px] transition-colors cursor-pointer whitespace-nowrap ${
                    isCurrent
                      ? 'bg-[#143036] border-[#56b6c2] text-[#b4e8ef]'
                      : isPast
                        ? 'bg-[#11191d] border-[#264147] text-[#8dbec5]'
                        : 'bg-[#080b10] border-[#1f2733] text-[#7c8c9f] hover:text-[#dce5ef]'
                  }`}
                >
                  <span className="tabular-nums mr-1">{step.stepNumber}.</span>
                  <span>{step.title}</span>
                </button>
              );
            })}
          </div>

          {/* Active step technical detail */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11.5px]">
            <div className="lg:col-span-2 space-y-1">
              <div className="font-medium text-[#eef4f8]">{activeStep.operation}</div>
              <p className="text-[#a8b6c7] leading-relaxed">{activeStep.explanation}</p>
              {variantNote && (
                <p className="text-[11px] text-[#e8c682] font-mono">{variantNote}</p>
              )}
            </div>

            <div className="space-y-1.5 border-t lg:border-t-0 lg:border-l border-[#1c232f] pt-2 lg:pt-0 lg:pl-3">
              <div className="text-[10.5px]">
                <span className="font-mono text-[#7c8c9f]">In: </span>
                <span className="text-[#cfd8e3]">{activeStep.inputState}</span>
              </div>
              <div className="text-[10.5px]">
                <span className="font-mono text-[#7c8c9f]">Out: </span>
                <span className="text-[#cfd8e3]">{activeStep.outputState}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {activeStep.protocolIds.map((pid) => {
                  const proto = getProtocolById(pid);
                  if (!proto) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onOpenProtocol(pid)}
                      className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#0e1c20] border border-[#28545c] text-[#9ae0e8] hover:bg-[#163138] rounded-[2px] cursor-pointer"
                    >
                      {proto.shortName}
                    </button>
                  );
                })}
                {activeStep.messageId && (
                  <button
                    type="button"
                    onClick={() => onOpenPacket(activeStep.messageId!)}
                    className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#18140b] border border-[#5a431d] text-[#f0cf8e] hover:bg-[#231d10] rounded-[2px] cursor-pointer"
                  >
                    Packet: {activeStep.messageId}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
