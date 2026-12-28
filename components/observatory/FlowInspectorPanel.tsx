'use client';

import Link from 'next/link';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Focus,
  GitBranch,
  GitCompareArrows,
  Layers,
  Lock,
  Network,
} from 'lucide-react';
import { hasArchitectureModel } from '@/lib/architecture/registry';
import {
  EDGE_KIND_META,
  FLOW_LAYER_META,
  getProtocolById,
  type FlowEdge,
  type FlowNode,
  type FlowScenario,
} from '@/lib/observatory';

interface FlowInspectorPanelProps {
  scenario: FlowScenario;
  selectedNode: FlowNode | null;
  selectedEdge: FlowEdge | null;
  edges: FlowEdge[];
  nodes: FlowNode[];
  expandedNodeIds: Set<string>;
  dependencyFocusNodeId: string | null;
  isolatedSubsystem: string | null;
  returnPath: string;
  onSelectNode: (node: FlowNode) => void;
  onSelectEdge: (edge: FlowEdge) => void;
  onToggleExpandNode: (nodeId: string) => void;
  onToggleDependencyTrace: (nodeId: string) => void;
  onToggleIsolateSubsystem: (subsystem: string) => void;
  onOpenProtocol: (protocolId: string) => void;
  onOpenPacket: (messageId: string) => void;
}

export function FlowInspectorPanel({
  scenario,
  selectedNode,
  selectedEdge,
  edges,
  nodes,
  expandedNodeIds,
  dependencyFocusNodeId,
  isolatedSubsystem,
  returnPath,
  onSelectNode,
  onSelectEdge,
  onToggleExpandNode,
  onToggleDependencyTrace,
  onToggleIsolateSubsystem,
  onOpenProtocol,
  onOpenPacket,
}: FlowInspectorPanelProps) {
  if (selectedEdge) {
    const meta = EDGE_KIND_META[selectedEdge.kind];
    const fromNode = nodes.find((n) => n.id === selectedEdge.from);
    const toNode = nodes.find((n) => n.id === selectedEdge.to);

    return (
      <div className="p-3 space-y-3.5 text-[12px]">
        <div>
          <div className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.06em] mb-1">
            <span
              className="w-2 h-2 shrink-0"
              style={{ backgroundColor: meta.color }}
              aria-hidden="true"
            />
            <span style={{ color: meta.color }}>{meta.label}</span>
            <span className="text-[#4a5566]">·</span>
            <span className="text-[#7c8c9f] capitalize">{selectedEdge.direction}</span>
          </div>
          <h3 className="font-display text-[15px] font-semibold text-[#eef4f8] leading-snug">
            {selectedEdge.label}
          </h3>
          {fromNode && toNode && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => onSelectNode(fromNode)}
                className="text-[#9ae0e8] hover:underline cursor-pointer"
              >
                {fromNode.label}
              </button>
              <ArrowRight className="w-3 h-3 text-[#6c7b8e]" />
              <button
                type="button"
                onClick={() => onSelectNode(toNode)}
                className="text-[#9ae0e8] hover:underline cursor-pointer"
              >
                {toNode.label}
              </button>
            </div>
          )}
        </div>

        {selectedEdge.encryptedPayload && (
          <div className="p-2 bg-[#11191d] border border-[#28545c] rounded-[2px] flex items-center gap-1.5 text-[10.5px] text-[#aee6ed]">
            <Lock className="w-3.5 h-3.5 shrink-0 text-[#56b6c2]" />
            <span>Application payload is encrypted on this link; only transport metadata is visible.</span>
          </div>
        )}

        <section className="pt-2.5 border-t border-[#1b222e] space-y-1">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Explanation</h4>
          <p className="text-[#c7d1dd] leading-relaxed">{selectedEdge.explanation}</p>
        </section>

        <dl className="pt-2.5 border-t border-[#1b222e] space-y-2 text-[11.5px]">
          <div>
            <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Communication mechanism</dt>
            <dd className="text-[#dce5ef] mt-0.5">{selectedEdge.mechanism}</dd>
          </div>
          <div>
            <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Data / signal type</dt>
            <dd className="text-[#dce5ef] mt-0.5">{selectedEdge.signalType}</dd>
          </div>
          <div>
            <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Conditions & constraints</dt>
            <dd className="text-[#b5c2d1] italic mt-0.5">{selectedEdge.conditions}</dd>
          </div>
        </dl>

        {selectedEdge.protocolIds.length > 0 && (
          <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
            <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Protocols</h4>
            <div className="flex flex-wrap gap-1">
              {selectedEdge.protocolIds.map((pid) => {
                const proto = getProtocolById(pid);
                if (!proto) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onOpenProtocol(pid)}
                    className="px-1.5 py-0.5 text-[10.5px] font-mono bg-[#0e1c20] border border-[#28545c] text-[#9ae0e8] hover:bg-[#163138] rounded-[2px] cursor-pointer"
                  >
                    {proto.shortName}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {selectedEdge.messageIds.length > 0 && (
          <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
            <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Inspect message / header</h4>
            <div className="flex flex-wrap gap-1">
              {selectedEdge.messageIds.map((mid) => (
                <button
                  key={mid}
                  type="button"
                  onClick={() => onOpenPacket(mid)}
                  className="px-2 py-1 text-[10.5px] font-mono bg-[#18140b] border border-[#5a431d] text-[#f0cf8e] hover:bg-[#231d10] rounded-[2px] cursor-pointer"
                >
                  Inspect {mid}
                </button>
              ))}
            </div>
          </section>
        )}

        {toNode && (
          <button
            type="button"
            onClick={() => onSelectNode(toNode)}
            className="w-full h-7 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium bg-[#121a24] hover:bg-[#1a2533] border border-[#2b394d] text-[#dce5ef] rounded-[2px] cursor-pointer"
          >
            <span>Follow to {toNode.label}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        {selectedEdge.references.length > 0 && (
          <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
            <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Documentation</h4>
            <ul className="space-y-1">
              {selectedEdge.references.map((ref) => (
                <li key={ref.url}>
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-1.5 text-[11px] text-[#b4c0cf] hover:text-[#89d6df]"
                  >
                    <span className="truncate">{ref.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  if (!selectedNode) {
    return (
      <div className="p-3.5 space-y-2.5 text-[12px]">
        <h3 className="font-display text-[13.5px] font-semibold text-[#dce5ef]">
          {scenario.title}
        </h3>
        <p className="text-[11.5px] text-[#aebbc9] leading-relaxed">{scenario.summary}</p>
        <p className="text-[11px] text-[#8493a5] leading-relaxed">
          Select any node or connection on the diagram to inspect responsibilities, inputs/outputs,
          protocols, conditions, and cross-links to the Atlas and Architecture Explorer.
        </p>
      </div>
    );
  }

  const layerMeta = FLOW_LAYER_META[selectedNode.layer];
  const outgoing = edges.filter((e) => e.from === selectedNode.id);
  const incoming = edges.filter((e) => e.to === selectedNode.id);
  const isTracingDeps = dependencyFocusNodeId === selectedNode.id;
  const isExpanded = expandedNodeIds.has(selectedNode.id);
  const isSubIsolated = Boolean(selectedNode.subsystem && isolatedSubsystem === selectedNode.subsystem);
  const archSupported = Boolean(
    selectedNode.atlasNodeId && hasArchitectureModel(selectedNode.atlasNodeId),
  );
  const comparePeerId =
    outgoing
      .map((e) => nodes.find((n) => n.id === e.to)?.atlasNodeId)
      .find((id): id is string => Boolean(id && id !== selectedNode.atlasNodeId)) ??
    selectedNode.relatedAtlasNodeIds.find((id) => id !== selectedNode.atlasNodeId);

  return (
    <div className="p-3 space-y-3.5 text-[12px]">
      <div>
        <div className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.06em] mb-1">
          <span
            className="w-2 h-2 shrink-0"
            style={{ backgroundColor: layerMeta.color }}
            aria-hidden="true"
          />
          <span style={{ color: layerMeta.color }}>{layerMeta.label}</span>
          {selectedNode.subsystem && (
            <>
              <span className="text-[#4a5566]">·</span>
              <span className="text-[#7c8c9f] truncate">{selectedNode.subsystem}</span>
            </>
          )}
        </div>
        <h3 className="font-display text-[15.5px] font-semibold text-[#eef4f8] leading-snug">
          {selectedNode.label}
        </h3>
        <div className="text-[11px] text-[#8ea0b5] mt-0.5">{selectedNode.technology}</div>
        <div className="text-[10px] font-mono text-[#647488]">{selectedNode.component}</div>
      </div>

      {/* Interactive flow inspection controls */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onToggleDependencyTrace(selectedNode.id)}
          aria-pressed={isTracingDeps}
          className={`h-7 px-2 inline-flex items-center justify-center gap-1 text-[10.5px] font-medium border rounded-[2px] cursor-pointer ${
            isTracingDeps
              ? 'bg-[#211a0e] border-[#d99b38] text-[#f0cf8e]'
              : 'bg-[#10151d] border-[#242e3d] text-[#c7d1dd] hover:bg-[#161e29]'
          }`}
        >
          <GitBranch className="w-3 h-3 shrink-0" />
          <span>{isTracingDeps ? 'Clear trace' : 'Trace deps'}</span>
        </button>

        {selectedNode.subsystem && (
          <button
            type="button"
            onClick={() => onToggleIsolateSubsystem(selectedNode.subsystem!)}
            aria-pressed={isSubIsolated}
            className={`h-7 px-2 inline-flex items-center justify-center gap-1 text-[10.5px] font-medium border rounded-[2px] cursor-pointer ${
              isSubIsolated
                ? 'bg-[#163138] border-[#56b6c2] text-[#aee6ed]'
                : 'bg-[#10151d] border-[#242e3d] text-[#c7d1dd] hover:bg-[#161e29]'
            }`}
          >
            <Focus className="w-3 h-3 shrink-0" />
            <span>{isSubIsolated ? 'Full system' : 'Isolate'}</span>
          </button>
        )}
      </div>

      <section className="pt-2.5 border-t border-[#1b222e] space-y-1">
        <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Processing responsibility</h4>
        <p className="text-[#c7d1dd] leading-relaxed">{selectedNode.responsibility}</p>
      </section>

      <dl className="pt-2.5 border-t border-[#1b222e] space-y-2 text-[11.5px]">
        <div>
          <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Input</dt>
          <dd className="text-[#dce5ef] mt-0.5">{selectedNode.input}</dd>
        </div>
        <div>
          <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Output</dt>
          <dd className="text-[#dce5ef] mt-0.5">{selectedNode.output}</dd>
        </div>
        <div>
          <dt className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Protocol / interface</dt>
          <dd className="font-mono text-[11px] text-[#d99b38] mt-0.5">
            {selectedNode.protocolOrInterface}
          </dd>
        </div>
      </dl>

      {/* Expandable internal sub-components */}
      {selectedNode.subComponents && selectedNode.subComponents.length > 0 && (
        <section className="pt-2.5 border-t border-[#1b222e] space-y-2">
          <button
            type="button"
            onClick={() => onToggleExpandNode(selectedNode.id)}
            aria-expanded={isExpanded}
            className="w-full flex items-center justify-between text-[10.5px] font-mono uppercase text-[#9ae0e8] cursor-pointer"
          >
            <span>Internal components ({selectedNode.subComponents.length})</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {isExpanded && (
            <ul className="space-y-1.5">
              {selectedNode.subComponents.map((sub) => (
                <li
                  key={sub.id}
                  className="p-2 bg-[#0c1418] border border-[#244249] rounded-[2px] space-y-0.5"
                >
                  <div className="text-[11.5px] font-medium text-[#b4e8ef]">{sub.name}</div>
                  <p className="text-[10.5px] text-[#aebbc9] leading-snug">{sub.responsibility}</p>
                  <div className="font-mono text-[9.5px] text-[#7c8c9f]">
                    {sub.input} → {sub.output}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Connected transitions */}
      {(incoming.length > 0 || outgoing.length > 0) && (
        <section className="pt-2.5 border-t border-[#1b222e] space-y-2">
          <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Connected transitions</h4>
          {incoming.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono text-[#d99b38]">Incoming</div>
              {incoming.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onSelectEdge(e)}
                  className="w-full text-left px-2 py-1 text-[11px] bg-[#0b0f15] hover:bg-[#141b26] border border-[#1d2532] rounded-[2px] text-[#d5e0ec] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="truncate">{e.label}</span>
                  <span className="font-mono text-[9px] text-[#6d7c8f]">
                    {EDGE_KIND_META[e.kind].label}
                  </span>
                </button>
              ))}
            </div>
          )}
          {outgoing.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-mono text-[#56b6c2]">Outgoing</div>
              {outgoing.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onSelectEdge(e)}
                  className="w-full text-left px-2 py-1 text-[11px] bg-[#0b0f15] hover:bg-[#141b26] border border-[#1d2532] rounded-[2px] text-[#d5e0ec] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="truncate">{e.label}</span>
                  <span className="font-mono text-[9px] text-[#6d7c8f]">
                    {EDGE_KIND_META[e.kind].label}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Cross-system MOIRAI integration links */}
      <section className="pt-2.5 border-t border-[#1b222e] space-y-1.5">
        <h4 className="font-mono text-[9.5px] uppercase text-[#7c8c9f]">Explore in MOIRAI</h4>
        {selectedNode.atlasNodeId && (
          <Link
            href={`/atlas?node=${encodeURIComponent(selectedNode.atlasNodeId)}`}
            className="w-full h-7 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium bg-[#121922] hover:bg-[#192330] border border-[#2a3647] text-[#dce5ef] rounded-[2px]"
          >
            <Network className="w-3.5 h-3.5 shrink-0" />
            <span>Open atlas node ({selectedNode.atlasNodeId})</span>
          </Link>
        )}

        {archSupported && selectedNode.atlasNodeId && (
          <Link
            href={`/architecture?node=${encodeURIComponent(selectedNode.atlasNodeId)}&returnTo=${encodeURIComponent(returnPath)}`}
            className="w-full h-7 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium bg-[#19140c] hover:bg-[#241c10] border border-[#59431f] text-[#f0cf8e] rounded-[2px]"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Explore architecture</span>
          </Link>
        )}

        {selectedNode.atlasNodeId && comparePeerId && (
          <Link
            href={`/explore?a=${encodeURIComponent(selectedNode.atlasNodeId)}&b=${encodeURIComponent(comparePeerId)}&mode=path`}
            className="w-full h-7 px-2.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium bg-[#0e1c20] hover:bg-[#163138] border border-[#28545c] text-[#9ae0e8] rounded-[2px]"
          >
            <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
            <span>Compare with {comparePeerId}</span>
          </Link>
        )}

        {selectedNode.relatedAtlasNodeIds.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {selectedNode.relatedAtlasNodeIds.map((id) => (
              <Link
                key={id}
                href={`/atlas?node=${encodeURIComponent(id)}`}
                className="px-1.5 py-0.5 font-mono text-[9.5px] bg-[#0a0e14] hover:bg-[#131a24] border border-[#1f2733] text-[#98a6b8] hover:text-[#eef4f8] rounded-[2px]"
              >
                {id}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
