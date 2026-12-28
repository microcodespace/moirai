'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ARCHITECTURE_MODEL_SUMMARIES,
  loadArchitectureModel,
  type ArchitectureModel,
} from '@/lib/architecture';
import { MOTION_TIMINGS } from '@/lib/glass-tokens';

interface ArchitecturePreviewSectionProps {
  reducedMotion: boolean;
}

export function ArchitecturePreviewSection({ reducedMotion }: ArchitecturePreviewSectionProps) {
  const [selectedAtlasId, setSelectedAtlasId] = useState<string>('cpu');
  const [model, setModel] = useState<ArchitectureModel | null>(null);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadArchitectureModel(selectedAtlasId).then((loaded) => {
      if (cancelled) return;
      setModel(loaded);
      setSelectedComponentId(loaded?.components[0]?.id ?? null);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAtlasId]);

  const orderedLayers = useMemo(() => {
    if (!model) return [];
    return [...model.layers].sort((a, b) => b.order - a.order);
  }, [model]);

  const selectedComponent = useMemo(() => {
    if (!model || !selectedComponentId) return null;
    return model.components.find((c) => c.id === selectedComponentId) ?? null;
  }, [model, selectedComponentId]);

  const relatedConnectionCount = useMemo(() => {
    if (!model || !selectedComponentId) return 0;
    return model.connections.filter(
      (c) => c.from === selectedComponentId || c.to === selectedComponentId,
    ).length;
  }, [model, selectedComponentId]);

  return (
    <section
      id="architecture"
      aria-labelledby="architecture-heading"
      className="mx-auto max-w-6xl border-t border-white/[0.07] px-4 py-16 sm:px-6 lg:py-24"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-[12px] font-medium text-[#56c2d6]">03 · Inspect the architecture</p>
          <h2
            id="architecture-heading"
            className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#f0f3f7] sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Inspect CPU, GPU, OS, and database internals
          </h2>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#b0b9c6]">
            Switch between the four curated internal architecture models and select any component
            to inspect its role.
          </p>
        </div>

        {/* Compact model selector */}
        <div
          role="tablist"
          aria-label="Architecture models"
          className="glass-control inline-flex w-full flex-wrap gap-1 rounded-[4px] p-1 sm:w-auto"
        >
          {ARCHITECTURE_MODEL_SUMMARIES.map((sum) => {
            const active = selectedAtlasId === sum.parentAtlasNodeId;
            const shortName =
              sum.parentAtlasNodeId === 'cpu'
                ? 'CPU'
                : sum.parentAtlasNodeId === 'gpu'
                  ? 'GPU'
                  : sum.parentAtlasNodeId === 'os-kernel'
                    ? 'OS'
                    : 'Database';
            return (
              <button
                key={sum.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setLoading(true);
                  setSelectedAtlasId(sum.parentAtlasNodeId);
                }}
                className={`min-h-[36px] flex-1 whitespace-nowrap rounded-[3px] px-3 text-xs font-medium transition-colors duration-150 sm:flex-initial ${
                  active
                    ? 'bg-[#56c2d6]/20 text-[#e1f6fa] border border-[#56c2d6]/45'
                    : 'border border-transparent text-[#98a6b8] hover:text-[#f0f3f7]'
                }`}
              >
                {shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main architecture diagram + component inspector */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div
          className="rounded-[4px] border border-white/[0.09] bg-[#0c1016] p-4 sm:p-5 lg:col-span-8"
          style={{ minHeight: 340 }}
        >
          <AnimatePresence mode="wait">
            {loading || !model ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex h-72 items-center justify-center font-mono text-xs text-[#6f7b8d]"
              >
                Loading model…
              </motion.div>
            ) : (
              <motion.div
                key={model.id}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: MOTION_TIMINGS.sectionMs / 1000, ease: MOTION_TIMINGS.ease }}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-white/[0.06]">
                  <h3 className="text-sm font-semibold text-[#f0f3f7]">{model.title}</h3>
                  <span className="font-mono text-[11px] tabular-nums text-[#8893a3]">
                    {model.components.length} components · {model.connections.length} connections ·{' '}
                    {model.layers.length} layers
                  </span>
                </div>

                <div className="space-y-2.5">
                  {orderedLayers.map((layer) => {
                    const layerComponents = model.components.filter(
                      (c) => c.layerId === layer.id,
                    );
                    return (
                      <div
                        key={layer.id}
                        className="rounded-[3px] border border-white/[0.07] bg-[#0f141c] p-3"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#b0b9c6]">
                            {layer.shortLabel}
                          </span>
                          <span className="font-mono text-[10px] text-[#6f7b8d]">
                            Layer {layer.order + 1}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {layerComponents.map((comp) => {
                            const isSelected = selectedComponentId === comp.id;
                            return (
                              <button
                                key={comp.id}
                                type="button"
                                onClick={() => setSelectedComponentId(comp.id)}
                                className={`min-h-[44px] rounded-[3px] border px-3 py-2 text-left transition-colors duration-150 ${
                                  isSelected
                                    ? 'border-[#56c2d6]/70 bg-[#12262e] text-[#eefaff]'
                                    : 'border-white/[0.08] bg-[#131922] text-[#d5dce6] hover:border-white/[0.22]'
                                }`}
                              >
                                <div className="truncate text-xs font-medium">{comp.name}</div>
                                <div className="truncate text-[10.5px] text-[#8893a3]">
                                  {comp.category}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Selected component detail */}
        <div className="flex flex-col justify-between rounded-[4px] border border-white/[0.09] bg-[#0d1117] p-5 lg:col-span-4">
          <div>
            <div className="text-[11px] text-[#8893a3]">Selected component</div>
            {selectedComponent ? (
              <>
                <h3 className="mt-1 text-lg font-semibold text-[#f0f3f7]">
                  {selectedComponent.name}
                </h3>
                <p className="mt-0.5 text-xs text-[#56c2d6]">{selectedComponent.category}</p>
                <p className="mt-3 text-[14px] leading-relaxed text-[#b0b9c6]">
                  {selectedComponent.purpose}
                </p>
                <p className="mt-3 font-mono text-[11px] tabular-nums text-[#8893a3]">
                  {relatedConnectionCount} documented internal connection
                  {relatedConnectionCount === 1 ? '' : 's'}
                </p>
                {model && (
                  <p className="mt-4 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#8893a3]">
                    {model.scope.disclaimer}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-[#8893a3]">
                Select any component in the diagram to inspect its purpose.
              </p>
            )}
          </div>

          <Link
            href={`/architecture?node=${encodeURIComponent(selectedAtlasId)}&returnTo=/`}
            className="mt-6 inline-flex h-10 items-center justify-center gap-1.5 rounded-[3px] border border-[#56c2d6]/45 bg-[#56c2d6]/14 px-4 text-sm font-medium text-[#d8f3f8] transition-colors duration-150 hover:border-[#56c2d6]/80 hover:bg-[#56c2d6]/22"
          >
            Explore architecture
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
