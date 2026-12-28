'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Flag,
  FlaskConical,
  GitCompareArrows,
  Layers,
  Minus,
  Navigation,
  Plus,
  Route,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  DOMAINS,
  RELATIONSHIPS,
  RELATIONSHIP_TYPES,
  getNodeRelations,
  groupRelationsByType,
  type FocusState,
  type FocusSubgraph,
  type PathResult,
  type PathTraversalMode,
  type TechCatalog,
  type TechNode,
} from '@/lib/graph';
import { TOKENS } from '@/lib/design-tokens';
import { hasArchitectureModel } from '@/lib/architecture/registry';
import { findScenariosForAtlasNode } from '@/lib/observatory/scenarios/registry';
import { findExperimentsForAtlasNode } from '@/lib/lab/registry';

interface NodeInspectorProps {
  catalog: TechCatalog;
  selectedNode: TechNode | null;
  isSelectedHiddenByFilter: boolean;
  focusState: FocusState;
  focusSubgraph: FocusSubgraph;
  pathStartId: string | null;
  pathTargetId: string | null;
  pathMode: PathTraversalMode;
  pathResult: PathResult | null;
  onSelectNode: (nodeId: string, centerMap?: boolean) => void;
  onEnableDomain: (domainId: TechNode['domain']) => void;
  onEnterFocusMode: (nodeId: string) => void;
  onExitFocusMode: () => void;
  onExpandFocusNode: (nodeId: string) => void;
  onCollapseFocusNode: (nodeId: string) => void;
  onSetPathStart: (nodeId: string | null) => void;
  onSetPathTarget: (nodeId: string | null) => void;
  onSetPathMode: (mode: PathTraversalMode) => void;
  onClearPath: () => void;
  onCloseMobile?: () => void;
}

export function NodeInspector({
  catalog,
  selectedNode,
  isSelectedHiddenByFilter,
  focusState,
  focusSubgraph,
  pathStartId,
  pathTargetId,
  pathMode,
  pathResult,
  onSelectNode,
  onEnableDomain,
  onEnterFocusMode,
  onExitFocusMode,
  onExpandFocusNode,
  onCollapseFocusNode,
  onSetPathStart,
  onSetPathTarget,
  onSetPathMode,
  onClearPath,
  onCloseMobile,
}: NodeInspectorProps) {
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  const relations = useMemo(
    () => (selectedNode ? getNodeRelations(selectedNode.id, catalog) : null),
    [selectedNode, catalog],
  );

  const groupedRelations = useMemo(
    () =>
      relations
        ? groupRelationsByType(relations.outgoing, relations.incoming, RELATIONSHIP_TYPES)
        : [],
    [relations],
  );

  // Resolve active relationship explanation (defaults to first relationship of selected node)
  const activeRelation = useMemo(() => {
    const flat = groupedRelations.flatMap((g) => g.entries);
    if (flat.length === 0) return null;
    if (selectedEdgeId) {
      const match = flat.find((entry) => entry.edge.id === selectedEdgeId);
      if (match) return match;
    }
    return flat[0];
  }, [groupedRelations, selectedEdgeId]);

  const startNode = pathStartId ? catalog.nodes.find((n) => n.id === pathStartId) : undefined;
  const targetNode = pathTargetId ? catalog.nodes.find((n) => n.id === pathTargetId) : undefined;

  return (
    <aside
      aria-label="Technology inspector"
      className="h-full flex flex-col bg-[#101318] border-l border-[#232a35]"
    >
      {/* Inspector header */}
      <div className="flex items-center justify-between px-3.5 h-10 shrink-0 border-b border-[#232a35]">
        <h2 className="font-display text-[11.5px] font-semibold tracking-[0.04em] text-[#d5dce6] whitespace-nowrap">
          Inspector
        </h2>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden h-9 w-9 flex items-center justify-center text-[#949ead] hover:text-[#e6eaf0] rounded-[2px] cursor-pointer"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll">
        {/* Focused exploration mode controls */}
        {focusState.active && focusSubgraph.anchor && (
          <section
            aria-label="Focused exploration controls"
            className="px-3.5 py-3 border-b border-[#232a35] bg-[#141117]"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#fda4af]">
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>Focus mode</span>
              </div>
              <button
                type="button"
                onClick={onExitFocusMode}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d5dce6] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Full atlas</span>
              </button>
            </div>

            <p className="text-[11px] text-[#949ead] mb-2 leading-relaxed tabular-nums">
              Showing {focusSubgraph.nodes.length} nodes and {focusSubgraph.edges.length} direct
              links around {focusSubgraph.anchor.name}.
            </p>

            {focusState.expandedIds.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-mono text-[#8893a3]">Expanded nodes</div>
                <ul className="space-y-1">
                  {focusState.expandedIds.map((id) => {
                    const node = catalog.nodes.find((n) => n.id === id);
                    if (!node) return null;
                    const isAnchor = id === focusState.anchorId;
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-2 text-[11.5px]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectNode(id, true)}
                          className="flex items-center gap-1.5 text-[#d5dce6] hover:text-[#fda4af] truncate cursor-pointer min-w-0"
                        >
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 shrink-0"
                            style={{ backgroundColor: DOMAINS[node.domain].color }}
                          />
                          <span className="truncate">{node.name}</span>
                          {isAnchor && (
                            <span className="font-mono text-[9.5px] text-[#fda4af] shrink-0">
                              (anchor)
                            </span>
                          )}
                        </button>
                        {!isAnchor && (
                          <button
                            type="button"
                            onClick={() => onCollapseFocusNode(id)}
                            className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#8893a3] hover:text-[#fda4af] cursor-pointer shrink-0"
                            aria-label={`Collapse ${node.name}`}
                          >
                            <Minus className="w-3 h-3" />
                            <span>hide</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Active pathfinder readout when start or target is selected in Atlas mode */}
        {!focusState.active && (startNode || targetNode) && (
          <section
            aria-label="Active relationship path"
            className="px-3.5 py-3 border-b border-[#232a35] bg-[#141117]"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#fda4af]">
                <Route className="w-3.5 h-3.5 shrink-0" />
                <span>Relationship path</span>
              </div>
              <button
                type="button"
                onClick={onClearPath}
                className="text-[11px] text-[#949ead] hover:text-[#e6eaf0] transition-colors cursor-pointer whitespace-nowrap"
              >
                Clear
              </button>
            </div>

            <div className="space-y-1 text-xs mb-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8893a3] font-mono text-[10px] w-11 shrink-0">Start</span>
                <span className="text-[#e6eaf0] truncate flex-1">
                  {startNode ? startNode.name : 'Choose a technology'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8893a3] font-mono text-[10px] w-11 shrink-0">Target</span>
                <span className="text-[#e6eaf0] truncate flex-1">
                  {targetNode ? targetNode.name : 'Choose a technology'}
                </span>
              </div>
            </div>

            {/* Traversal mode segmented control */}
            <div className="flex items-center gap-1 p-0.5 bg-[#0c0f14] border border-[#232a35] rounded-[2px] mb-2.5">
              <button
                type="button"
                onClick={() => onSetPathMode('directed')}
                aria-pressed={pathMode === 'directed'}
                className={`flex-1 py-1 text-[11px] font-medium rounded-[1px] transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                  pathMode === 'directed'
                    ? 'bg-[#be123c] text-white'
                    : 'text-[#949ead] hover:text-[#e6eaf0]'
                }`}
              >
                Directed
              </button>
              <button
                type="button"
                onClick={() => onSetPathMode('undirected')}
                aria-pressed={pathMode === 'undirected'}
                className={`flex-1 py-1 text-[11px] font-medium rounded-[1px] transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                  pathMode === 'undirected'
                    ? 'bg-[#be123c] text-white'
                    : 'text-[#949ead] hover:text-[#e6eaf0]'
                }`}
              >
                Undirected
              </button>
            </div>

            {pathResult && pathResult.found && pathResult.steps.length > 0 && (
              <div className="space-y-2">
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[2px] text-[11px] font-mono tabular-nums"
                  style={{
                    backgroundColor: TOKENS.color.successBg,
                    borderColor: TOKENS.color.successBorder,
                    color: TOKENS.color.successText,
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Path found · {pathResult.steps.length}{' '}
                    {pathResult.steps.length === 1 ? 'hop' : 'hops'} ({pathResult.mode})
                  </span>
                </div>
                <ol className="space-y-2">
                  {pathResult.steps.map((step, idx) => {
                    const rel = RELATIONSHIPS[step.edge.type];
                    return (
                      <li
                        key={`${step.edge.id}-${idx}`}
                        className="border border-[#262e3a] bg-[#0f1318] p-2.5 rounded-[2px]"
                      >
                        <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#fda4af] mb-1">
                          <span className="tabular-nums text-[#8893a3]">{idx + 1}.</span>
                          {step.direction === 'forward' ? (
                            <ArrowRight className="w-3 h-3 shrink-0" />
                          ) : (
                            <ArrowLeft className="w-3 h-3 shrink-0" />
                          )}
                          <span>{step.direction === 'forward' ? rel.label : rel.inverseLabel}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 text-[12px] text-[#e6eaf0] mb-1">
                          <button
                            type="button"
                            onClick={() => onSelectNode(step.from.id, true)}
                            className="hover:text-[#fda4af] hover:underline cursor-pointer text-left"
                          >
                            {step.from.name}
                          </button>
                          <span className="text-[#6f7b8d]" aria-hidden="true">
                            {step.direction === 'forward' ? '→' : '←'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectNode(step.to.id, true)}
                            className="hover:text-[#fda4af] hover:underline cursor-pointer text-left"
                          >
                            {step.to.name}
                          </button>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#949ead]">
                          {step.edge.explanation}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            {pathResult && pathResult.found && pathResult.steps.length === 0 && (
              <p className="text-[11.5px] text-[#b0b9c6] leading-relaxed">
                {pathResult.reason ?? 'Start and target are the same node.'}
              </p>
            )}

            {pathResult && !pathResult.found && (
              <div
                className="border p-2.5 rounded-[2px]"
                style={{
                  backgroundColor: TOKENS.color.errorBg,
                  borderColor: TOKENS.color.errorBorder,
                }}
              >
                <div
                  className="flex items-center gap-1.5 text-[11.5px] font-medium mb-1"
                  style={{ color: TOKENS.color.errorText }}
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>No path found</span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#c7cfd9]">
                  {pathResult.reason}
                </p>
                {pathResult.undirectedAlternativeExists && pathMode === 'directed' && (
                  <button
                    type="button"
                    onClick={() => onSetPathMode('undirected')}
                    className="mt-2 px-2.5 py-1 text-[11px] font-medium text-[#e6eaf0] bg-[#161b22] hover:bg-[#1f2633] border border-[#323b4a] rounded-[2px] transition-colors cursor-pointer"
                  >
                    Switch to undirected path
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Selected technology details ordered strictly:
            1. Name & domain  2. Definition  3. Related grouped by type
            4. Selected relationship explanation  5. Sources */}
        {!selectedNode ? (
          <div className="px-3.5 py-7 text-left">
            <p className="text-sm font-medium text-[#e6eaf0] mb-1.5">
              Select a technology node
            </p>
            <p className="text-xs leading-relaxed text-[#8893a3]">
              Click any node on the map or pick an entry from the sidebar list to inspect its
              definition, grouped relationships, and documentation sources. Shift-click a second
              node to trace the shortest relationship path.
            </p>
          </div>
        ) : (
          <motion.div
            key={selectedNode.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
            className="px-3.5 py-4 space-y-4"
          >
            {/* 1. Technology name and domain */}
            <div>
              <div className="flex items-center gap-2 text-[10.5px] text-[#949ead] mb-1.5">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 shrink-0"
                  style={{ backgroundColor: DOMAINS[selectedNode.domain].color }}
                />
                <span>{DOMAINS[selectedNode.domain].label}</span>
                <span aria-hidden="true" className="text-[#566070]">
                  ·
                </span>
                <span className="font-mono tabular-nums">Layer {selectedNode.layer}</span>
              </div>

              <h3 className="font-display text-[18px] font-semibold tracking-[0.015em] text-[#f0f3f7] leading-snug">
                {selectedNode.name}
              </h3>

              <div className="mt-0.5 font-mono text-[10px] text-[#6f7b8d]">
                {selectedNode.id}
              </div>

              {!focusState.active && isSelectedHiddenByFilter && (
                <div
                  className="mt-2.5 p-2.5 border rounded-[2px] text-[11px]"
                  style={{
                    backgroundColor: TOKENS.color.warningBg,
                    borderColor: TOKENS.color.warningBorder,
                    color: TOKENS.color.warningText,
                  }}
                >
                  <div className="flex items-center gap-1.5 font-medium mb-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Hidden by domain filter</span>
                  </div>
                  <p className="leading-relaxed mb-1.5 text-[#d7c299]">
                    Your selection is preserved even though this domain is turned off.
                  </p>
                  <button
                    type="button"
                    onClick={() => onEnableDomain(selectedNode.domain)}
                    className="font-medium underline hover:text-white cursor-pointer"
                  >
                    Show {DOMAINS[selectedNode.domain].shortLabel} domain
                  </button>
                </div>
              )}
            </div>

            {/* 2. Concise definition & aliases */}
            <section className="pt-3.5 border-t border-[#1e242e]">
              <h4 className="text-[11px] font-medium text-[#8893a3] mb-1.5">Definition</h4>
              <p className="text-[12.5px] leading-[1.6] text-[#c7cfd9]">
                {selectedNode.summary}
              </p>

              {selectedNode.aliases.length > 0 && (
                <div className="mt-2.5 text-[11px] text-[#8893a3] leading-relaxed">
                  <span className="text-[#6f7b8d]">Also known as: </span>
                  {selectedNode.aliases.join(' · ')}
                </div>
              )}
            </section>

            {/* Primary exploration actions */}
            <div className="space-y-1.5">
              {focusState.active && focusState.anchorId === selectedNode.id ? (
                <button
                  type="button"
                  onClick={onExitFocusMode}
                  className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11.5px] font-medium rounded-[2px] border bg-[#241219] border-[#be123c] text-[#fda4af] hover:bg-[#be123c] hover:text-white transition-colors duration-120 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                  <span>Return to full atlas</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onEnterFocusMode(selectedNode.id)}
                  className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11.5px] font-medium rounded-[2px] border bg-[#1a1317] border-[#4f2431] text-[#fda4af] hover:bg-[#be123c] hover:border-[#e11d48] hover:text-white transition-colors duration-120 cursor-pointer whitespace-nowrap"
                  title="Explore immediate relationships around this node (E)"
                >
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {focusState.active ? 'Re-center focus here' : 'Explore in focus mode'}
                  </span>
                </button>
              )}

              {!focusState.active && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetPathStart(pathStartId === selectedNode.id ? null : selectedNode.id)
                    }
                    aria-pressed={pathStartId === selectedNode.id}
                    className={`flex-1 flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2 text-[11px] font-medium rounded-[2px] border transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                      pathStartId === selectedNode.id
                        ? 'bg-[#be123c] border-[#e11d48] text-white'
                        : 'bg-[#161b22] border-[#232a35] text-[#d5dce6] hover:bg-[#1c222b]'
                    }`}
                  >
                    <Flag className="w-3 h-3 shrink-0" />
                    <span>{pathStartId === selectedNode.id ? 'Start set' : 'Set start'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetPathTarget(pathTargetId === selectedNode.id ? null : selectedNode.id)
                    }
                    aria-pressed={pathTargetId === selectedNode.id}
                    className={`flex-1 flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2 text-[11px] font-medium rounded-[2px] border transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                      pathTargetId === selectedNode.id
                        ? 'bg-[#be123c] border-[#e11d48] text-white'
                        : 'bg-[#161b22] border-[#232a35] text-[#d5dce6] hover:bg-[#1c222b]'
                    }`}
                  >
                    <Navigation className="w-3 h-3 shrink-0" />
                    <span>{pathTargetId === selectedNode.id ? 'Target set' : 'Set target'}</span>
                  </button>
                </div>
              )}

              <Link
                href={`/explore?a=${encodeURIComponent(selectedNode.id)}`}
                className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11px] font-medium rounded-[2px] border bg-[#0e191d] border-[#28545c] text-[#9ae0e8] hover:bg-[#142930] hover:border-[#3e8c99] transition-colors duration-120 whitespace-nowrap"
              >
                <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
                <span>Compare with another…</span>
              </Link>

              {hasArchitectureModel(selectedNode.id) ? (
                <Link
                  href={`/architecture?node=${encodeURIComponent(selectedNode.id)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNode.id}`)}`}
                  className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11px] font-medium rounded-[2px] border bg-[#19140c] border-[#59431f] text-[#f0cf8e] hover:bg-[#241c10] hover:border-[#d99b38] transition-colors duration-120 whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Explore architecture</span>
                </Link>
              ) : (
                <p className="text-[10.5px] text-[#6d7b8e] text-center pt-0.5">
                  No internal architecture model available yet.
                </p>
              )}

              {(() => {
                const matchedScenarios = findScenariosForAtlasNode(selectedNode.id);
                const href =
                  matchedScenarios.length > 0
                    ? `/observatory?scenario=${encodeURIComponent(matchedScenarios[0].id)}&node=${encodeURIComponent(selectedNode.id)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNode.id}`)}`
                    : `/observatory?from=${encodeURIComponent(selectedNode.id)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNode.id}`)}`;
                return (
                  <Link
                    href={href}
                    className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11px] font-medium rounded-[2px] border bg-[#0f1721] border-[#27405c] text-[#9ec8f0] hover:bg-[#162333] hover:border-[#4ea8de] transition-colors duration-120 whitespace-nowrap"
                  >
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {matchedScenarios.length > 0
                        ? `Trace flow (${matchedScenarios[0].shortTitle})`
                        : 'Open Signal Observatory'}
                    </span>
                  </Link>
                );
              })()}

              {(() => {
                const matchedExperiments = findExperimentsForAtlasNode(selectedNode.id);
                if (matchedExperiments.length === 0) return null;
                const exp = matchedExperiments[0];
                return (
                  <Link
                    href={`/lab?exp=${encodeURIComponent(exp.id)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNode.id}`)}`}
                    className="w-full flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-[11px] font-medium rounded-[2px] border bg-[#0d1917] border-[#25544b] text-[#94e3d2] hover:bg-[#132925] hover:border-[#3c9e8b] transition-colors duration-120 whitespace-nowrap"
                  >
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>Open experiment ({exp.shortTitle})</span>
                  </Link>
                );
              })()}
            </div>

            {/* 3. Related technologies grouped by relationship type */}
            {groupedRelations.length > 0 && (
              <section className="pt-3.5 border-t border-[#1e242e]">
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="text-[11px] font-medium text-[#8893a3]">
                    Related technologies
                  </h4>
                  <span className="font-mono text-[10px] text-[#6f7b8d] tabular-nums">
                    {(relations?.outgoing.length ?? 0) + (relations?.incoming.length ?? 0)}
                  </span>
                </div>

                <div className="space-y-3">
                  {groupedRelations.map((group) => {
                    const meta = RELATIONSHIPS[group.type];
                    return (
                      <div key={group.type}>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#b0b9c6]">
                            <svg width="16" height="6" viewBox="0 0 16 6" aria-hidden="true">
                              <line
                                x1="0"
                                y1="3"
                                x2="16"
                                y2="3"
                                stroke={TOKENS.color.textMuted}
                                strokeWidth="1.5"
                                strokeDasharray={meta.strokeDasharray}
                              />
                            </svg>
                            <span>{meta.label}</span>
                          </div>
                          <span className="font-mono text-[9.5px] text-[#6f7b8d] tabular-nums">
                            {group.entries.length}
                          </span>
                        </div>
                        <ul className="space-y-0.5">
                          {group.entries.map((entry) => {
                            const { edge, peer, direction } = entry;
                            const isActiveRel = activeRelation?.edge.id === edge.id;
                            const isExpanded = focusSubgraph.expandedIds.has(peer.id);
                            const canExpand =
                              focusState.active && focusSubgraph.expandableIds.has(peer.id);
                            return (
                              <li key={edge.id} className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedEdgeId(edge.id)}
                                  aria-pressed={isActiveRel}
                                  className={`flex-1 flex items-center justify-between gap-2 px-2 py-1.5 min-h-[30px] rounded-[2px] border text-left transition-colors duration-100 cursor-pointer min-w-0 ${
                                    isActiveRel
                                      ? 'bg-[#1a1317] border-[#5a2936] text-[#f0f3f7]'
                                      : 'bg-transparent border-transparent text-[#c7cfd9] hover:bg-[#161b22] hover:text-white'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      aria-hidden="true"
                                      className="w-1.5 h-1.5 shrink-0"
                                      style={{ backgroundColor: DOMAINS[peer.domain].color }}
                                    />
                                    <span className="text-[12px] truncate">{peer.name}</span>
                                  </span>
                                  <span className="font-mono text-[9.5px] text-[#8893a3] shrink-0 whitespace-nowrap">
                                    {direction === 'outgoing' ? '→ out' : '← in'}
                                  </span>
                                </button>
                                {focusState.active &&
                                  (canExpand ? (
                                    <button
                                      type="button"
                                      onClick={() => onExpandFocusNode(peer.id)}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[10px] font-mono text-[#fda4af] hover:underline cursor-pointer shrink-0"
                                      aria-label={`Expand ${peer.name}`}
                                    >
                                      <Plus className="w-2.5 h-2.5" />
                                    </button>
                                  ) : isExpanded && peer.id !== focusState.anchorId ? (
                                    <button
                                      type="button"
                                      onClick={() => onCollapseFocusNode(peer.id)}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[10px] font-mono text-[#8893a3] hover:text-[#fda4af] cursor-pointer shrink-0"
                                      aria-label={`Collapse ${peer.name}`}
                                    >
                                      <Minus className="w-2.5 h-2.5" />
                                    </button>
                                  ) : null)}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 4. Selected relationship explanation */}
            {activeRelation && (
              <section className="pt-3.5 border-t border-[#1e242e]">
                <h4 className="text-[11px] font-medium text-[#8893a3] mb-2">
                  Selected relationship
                </h4>
                <div className="p-3 bg-[#0c0f14] border border-[#232a35] rounded-[2px] space-y-2">
                  <div className="text-[11.5px] text-[#f0f3f7] font-medium leading-snug">
                    <span>{selectedNode.name}</span>
                    <span className="mx-1.5 font-mono text-[10.5px] text-[#fda4af]">
                      {activeRelation.direction === 'outgoing'
                        ? `→ ${RELATIONSHIPS[activeRelation.edge.type].label} →`
                        : `← ${RELATIONSHIPS[activeRelation.edge.type].inverseLabel} ←`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectNode(activeRelation.peer.id, true)}
                      className="underline hover:text-[#fda4af] cursor-pointer text-left"
                    >
                      {activeRelation.peer.name}
                    </button>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[#b0b9c6]">
                    {activeRelation.edge.explanation}
                  </p>
                  {activeRelation.peer.sources[0] && (
                    <a
                      href={activeRelation.peer.sources[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#fda4af] hover:underline"
                    >
                      <span>Peer source: {activeRelation.peer.sources[0].publisher}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  )}
                </div>
              </section>
            )}

            {/* 5. Sources */}
            <section className="pt-3.5 border-t border-[#1e242e]">
              <h4 className="text-[11px] font-medium text-[#8893a3] mb-2">
                Authoritative sources
              </h4>
              <ul className="space-y-2">
                {selectedNode.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-2 text-[12px] text-[#c7cfd9] hover:text-[#fda4af] transition-colors"
                    >
                      <span className="min-w-0">
                        <span className="block group-hover:underline leading-snug">
                          {src.label}
                        </span>
                        <span className="block text-[10.5px] text-[#6f7b8d]">
                          {src.publisher}
                        </span>
                      </span>
                      <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#6f7b8d] group-hover:text-[#fda4af]" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </motion.div>
        )}
      </div>
    </aside>
  );
}
