'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ExternalLink,
  GitCompareArrows,
  Layers,
} from 'lucide-react';
import { DOMAINS, type TechCatalog } from '@/lib/graph';
import {
  CONNECTION_KIND_META,
  getComponentConnections,
  type ArchitectureComponent,
  type ArchitectureModel,
} from '@/lib/architecture';

interface ComponentInspectorProps {
  model: ArchitectureModel;
  catalog: TechCatalog;
  component: ArchitectureComponent | null;
  childComponents: ArchitectureComponent[];
  onSelectComponent: (componentId: string) => void;
  onDrillIntoComponent: (componentId: string) => void;
}

export function ComponentInspector({
  model,
  catalog,
  component,
  childComponents,
  onSelectComponent,
  onDrillIntoComponent,
}: ComponentInspectorProps) {
  if (!component) {
    return (
      <div className="p-4 space-y-4">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-[#eef3f7] mb-1">
            {model.title}
          </h2>
          <p className="text-[12px] leading-relaxed text-[#a8b5c5]">{model.summary}</p>
        </div>

        <div className="pt-3 border-t border-[#1e2632] space-y-2">
          <h3 className="font-mono text-[10px] tracking-[0.05em] uppercase text-[#7d8d9f]">
            Implementation scope
          </h3>
          <p className="text-[11.5px] leading-relaxed text-[#b8c4d2]">{model.scope.summary}</p>
          <ul className="space-y-1.5 text-[11.5px] text-[#95a4b6] leading-relaxed list-disc pl-4">
            {model.scope.variesByImplementation.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
          <p className="text-[10.5px] text-[#788799] italic">{model.scope.disclaimer}</p>
        </div>

        <p className="text-[11.5px] text-[#7f8e9f]">
          Select any component in the diagram or component list to inspect its purpose, inputs,
          outputs, responsibilities, and documented connections.
        </p>

        {model.sources.length > 0 && (
          <div className="pt-3 border-t border-[#1e2632]">
            <h3 className="font-mono text-[10px] tracking-[0.05em] uppercase text-[#7d8d9f] mb-2">
              References
            </h3>
            <ul className="space-y-1.5">
              {model.sources.map((src) => (
                <li key={src.url}>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-2 text-[11.5px] text-[#bcc7d4] hover:text-[#89d6df]"
                  >
                    <span className="min-w-0">
                      <span className="block group-hover:underline leading-snug">{src.label}</span>
                      <span className="block text-[10px] text-[#6d7c8f]">{src.publisher}</span>
                    </span>
                    <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#6d7c8f] group-hover:text-[#89d6df]" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const layer = model.layers.find((l) => l.id === component.layerId);
  const { incoming, outgoing } = getComponentConnections(model, component.id);
  const relatedNodes = component.relatedAtlasNodeIds
    .map((id) => catalog.nodes.find((n) => n.id === id))
    .filter((n): n is NonNullable<typeof n> => Boolean(n));

  const primaryAtlasLinkId = relatedNodes[0]?.id ?? model.parentAtlasNodeId;

  return (
    <div className="p-3.5 space-y-4">
      {/* Header */}
      <div>
        <div className="flex items-center gap-1.5 text-[10.5px] text-[#8d9cae] mb-1">
          {layer && (
            <>
              <span
                aria-hidden="true"
                className="w-2 h-2 shrink-0"
                style={{ backgroundColor: layer.accentColor }}
              />
              <span>{layer.shortLabel}</span>
              <span aria-hidden="true" className="text-[#4a5566]">
                ·
              </span>
            </>
          )}
          <span>{component.category}</span>
        </div>

        <h2 className="font-display text-[17px] font-semibold text-[#f0f4f8] leading-snug">
          {component.name}
        </h2>

        {childComponents.length > 0 && (
          <button
            type="button"
            onClick={() => onDrillIntoComponent(component.id)}
            className="mt-2.5 w-full h-8 px-2.5 flex items-center justify-between gap-2 text-[11.5px] font-medium bg-[#0e1c21] hover:bg-[#142a32] border border-[#28545c] text-[#9ae0e8] rounded-[2px] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Inspect {childComponents.length} internal components</span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}
      </div>

      {/* Purpose */}
      <section className="pt-3 border-t border-[#1e2632]">
        <h3 className="text-[11px] font-medium text-[#8493a5] mb-1">Purpose</h3>
        <p className="text-[12px] leading-[1.6] text-[#c8d2de]">{component.purpose}</p>
        {component.implementationNotes && (
          <p className="mt-2 text-[11px] leading-relaxed text-[#98a6b8] italic">
            {component.implementationNotes}
          </p>
        )}
      </section>

      {/* Inputs & Outputs */}
      <section className="pt-3 border-t border-[#1e2632] grid grid-cols-1 gap-3">
        <div>
          <h3 className="text-[11px] font-medium text-[#8493a5] mb-1">Inputs</h3>
          <ul className="space-y-1 text-[11.5px] text-[#c1cbd7] list-disc pl-4">
            {component.inputs.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[11px] font-medium text-[#8493a5] mb-1">Outputs</h3>
          <ul className="space-y-1 text-[11.5px] text-[#c1cbd7] list-disc pl-4">
            {component.outputs.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Responsibilities */}
      <section className="pt-3 border-t border-[#1e2632]">
        <h3 className="text-[11px] font-medium text-[#8493a5] mb-1">
          Internal responsibilities
        </h3>
        <ul className="space-y-1 text-[11.5px] text-[#c1cbd7] leading-relaxed list-disc pl-4">
          {component.responsibilities.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </section>

      {/* Upstream / Downstream documented connections */}
      {(incoming.length > 0 || outgoing.length > 0) && (
        <section className="pt-3 border-t border-[#1e2632] space-y-2.5">
          <h3 className="text-[11px] font-medium text-[#8493a5]">
            Documented connections
          </h3>

          {incoming.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.04em] text-[#748396]">
                Upstream (incoming)
              </div>
              <ul className="space-y-1">
                {incoming.map((conn) => {
                  const peer = model.components.find((c) => c.id === conn.from);
                  if (!peer) return null;
                  return (
                    <li key={conn.id}>
                      <button
                        type="button"
                        onClick={() => onSelectComponent(peer.id)}
                        className="w-full px-2 py-1.5 text-left rounded-[2px] border border-[#1d2530] hover:border-[#304054] hover:bg-[#141a23] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#dce4ee]">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <ArrowLeft className="w-3 h-3 text-[#7d8d9f] shrink-0" />
                            <span className="truncate">{peer.name}</span>
                          </span>
                          <span className="font-mono text-[9px] text-[#d99b38] shrink-0">
                            {CONNECTION_KIND_META[conn.kind].label}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#8392a5] mt-0.5 leading-snug">
                          {conn.label}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {outgoing.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.04em] text-[#748396]">
                Downstream (outgoing)
              </div>
              <ul className="space-y-1">
                {outgoing.map((conn) => {
                  const peer = model.components.find((c) => c.id === conn.to);
                  if (!peer) return null;
                  return (
                    <li key={conn.id}>
                      <button
                        type="button"
                        onClick={() => onSelectComponent(peer.id)}
                        className="w-full px-2 py-1.5 text-left rounded-[2px] border border-[#1d2530] hover:border-[#304054] hover:bg-[#141a23] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#dce4ee]">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <ArrowRight className="w-3 h-3 text-[#7d8d9f] shrink-0" />
                            <span className="truncate">{peer.name}</span>
                          </span>
                          <span className="font-mono text-[9px] text-[#89d6df] shrink-0">
                            {CONNECTION_KIND_META[conn.kind].label}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-[#8392a5] mt-0.5 leading-snug">
                          {conn.label}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Constraints */}
      {component.constraints.length > 0 && (
        <section className="pt-3 border-t border-[#1e2632]">
          <h3 className="text-[11px] font-medium text-[#8493a5] mb-1">
            Relevant constraints
          </h3>
          <ul className="space-y-1 text-[11.5px] text-[#b8c4d1] leading-relaxed list-disc pl-4">
            {component.constraints.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Related atlas technologies & relationship explorer integration */}
      {relatedNodes.length > 0 && (
        <section className="pt-3 border-t border-[#1e2632] space-y-2">
          <h3 className="text-[11px] font-medium text-[#8493a5]">
            Related technologies in atlas
          </h3>
          <ul className="space-y-1">
            {relatedNodes.map((node) => (
              <li key={node.id} className="flex items-center justify-between gap-2">
                <Link
                  href={`/atlas?node=${encodeURIComponent(node.id)}`}
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[#cfd8e3] hover:text-[#89d6df] min-w-0 truncate"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 shrink-0"
                    style={{ backgroundColor: DOMAINS[node.domain].color }}
                  />
                  <span className="truncate">{node.name}</span>
                </Link>
                {node.id !== model.parentAtlasNodeId && (
                  <Link
                    href={`/explore?a=${encodeURIComponent(model.parentAtlasNodeId)}&b=${encodeURIComponent(node.id)}&mode=path`}
                    className="inline-flex items-center gap-1 text-[10px] font-mono text-[#89d6df] hover:underline shrink-0"
                    title={`Compare ${model.title} and ${node.name} in Relationship Explorer`}
                  >
                    <GitCompareArrows className="w-3 h-3" />
                    <span>Compare</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
          <Link
            href={`/explore?a=${encodeURIComponent(primaryAtlasLinkId)}&b=${encodeURIComponent(
              relatedNodes.find((n) => n.id !== primaryAtlasLinkId)?.id ?? model.parentAtlasNodeId,
            )}`}
            className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#89d6df] hover:underline"
          >
            <GitCompareArrows className="w-3 h-3" />
            <span>Open in Relationship Explorer</span>
          </Link>
        </section>
      )}

      {/* Documentation references */}
      {component.sources.length > 0 && (
        <section className="pt-3 border-t border-[#1e2632]">
          <h3 className="text-[11px] font-medium text-[#8493a5] mb-1.5">
            Documentation references
          </h3>
          <ul className="space-y-1.5">
            {component.sources.map((src) => (
              <li key={src.url}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 text-[11.5px] text-[#bcc7d4] hover:text-[#89d6df]"
                >
                  <span className="min-w-0">
                    <span className="block group-hover:underline leading-snug">{src.label}</span>
                    <span className="block text-[10px] text-[#6d7c8f]">{src.publisher}</span>
                  </span>
                  <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#6d7c8f] group-hover:text-[#89d6df]" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
