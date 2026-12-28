'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Crosshair,
  FlaskConical,
  GitCompareArrows,
  HelpCircle,
  Maximize2,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Star,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { recordRecentNode } from '@/lib/home/preferences';
import {
  DEFAULT_PREFERENCES,
  DOMAIN_IDS,
  INITIAL_FOCUS_STATE,
  clearPreferences,
  collapseFocusNode,
  computeFocusLayout,
  enterFocusMode,
  exitFocusMode,
  expandFocusNode,
  filterGraphByDomains,
  findShortestPath,
  getImmediateNeighbors,
  loadPreferences,
  resolveFocusSubgraph,
  savePreferences,
  type DomainId,
  type FocusState,
  type GraphLayoutResult,
  type PathTraversalMode,
  type SpatialLayoutResult,
  type TechCatalog,
  type UserPreferences,
  type ViewMode,
} from '@/lib/graph';
import { MoiraiMark } from './brand/MoiraiMark';
import { HelpModal } from './HelpModal';
import { NodeInspector } from './inspector/NodeInspector';
import { TechnologyMap, type FocusRequest } from './map/TechnologyMap';
import { GlobalSearch } from './search/GlobalSearch';
import { AtlasSidebar } from './sidebar/AtlasSidebar';
import { SpatialAtlasLoader } from './spatial/SpatialAtlasLoader';
import type { SpatialFocusRequest } from './spatial/SpatialAtlas';
import { TOKENS } from '@/lib/design-tokens';

interface MoiraiWorkspaceProps {
  catalog: TechCatalog;
  layout: GraphLayoutResult;
  spatialLayout: SpatialLayoutResult;
}

export function MoiraiWorkspace({ catalog, layout, spatialLayout }: MoiraiWorkspaceProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const validNodeIds = useMemo(
    () => new Set(catalog.nodes.map((n) => n.id)),
    [catalog.nodes],
  );

  // Start with deterministic defaults matching SSR, then hydrate saved local preferences
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    DEFAULT_PREFERENCES.lastSelectedNodeId,
  );
  const [focusState, setFocusState] = useState<FocusState>(INITIAL_FOCUS_STATE);
  const [pathStartId, setPathStartId] = useState<string | null>(null);
  const [pathTargetId, setPathTargetId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [fitViewNonce, setFitViewNonce] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('atlas');
  const [spatialOpenedOnce, setSpatialOpenedOnce] = useState(false);
  const [spatialFocusRequest, setSpatialFocusRequest] = useState<SpatialFocusRequest | null>(
    null,
  );
  const [spatialResetNonce, setSpatialResetNonce] = useState(0);
  const [spatialFrameNonce, setSpatialFrameNonce] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);

  // Mobile drawer visibility (below lg breakpoint) & narrow-screen overflow menu
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    let cancelled = false;
    const loaded = loadPreferences(validNodeIds);
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const paramNode = params?.get('node') ?? null;
    const paramDomain = params?.get('domain') ?? null;
    const validDomain =
      paramDomain && (DOMAIN_IDS as readonly string[]).includes(paramDomain)
        ? (paramDomain as DomainId)
        : null;
    const nextPrefs: UserPreferences = validDomain
      ? { ...loaded, activeDomains: [validDomain] }
      : loaded;
    const initialSelected =
      paramNode && validNodeIds.has(paramNode) ? paramNode : loaded.lastSelectedNodeId;
    queueMicrotask(() => {
      if (cancelled) return;
      setPrefs(nextPrefs);
      setSelectedNodeId(initialSelected);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [validNodeIds]);

  useEffect(() => {
    if (!hydrated) return;
    savePreferences({ ...prefs, lastSelectedNodeId: selectedNodeId });
    if (selectedNodeId) recordRecentNode(selectedNodeId);
  }, [hydrated, prefs, selectedNodeId]);

  const { nodes: visibleNodes, edges: visibleEdges, visibleNodeIds } = useMemo(
    () => filterGraphByDomains(catalog, prefs.activeDomains),
    [catalog, prefs.activeDomains],
  );

  const focusSubgraph = useMemo(
    () => resolveFocusSubgraph(catalog, focusState),
    [catalog, focusState],
  );

  const focusLayout = useMemo(
    () => computeFocusLayout(focusSubgraph),
    [focusSubgraph],
  );

  const selectedNode = useMemo(
    () => (selectedNodeId ? catalog.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [catalog.nodes, selectedNodeId],
  );

  const isSelectedHiddenByFilter = Boolean(
    selectedNode && !visibleNodeIds.has(selectedNode.id),
  );

  const neighbors = useMemo(
    () => getImmediateNeighbors(selectedNodeId, visibleEdges),
    [selectedNodeId, visibleEdges],
  );

  const pathResult = useMemo(() => {
    if (!pathStartId || !pathTargetId) return null;
    const bothVisible = visibleNodeIds.has(pathStartId) && visibleNodeIds.has(pathTargetId);
    const edgeScope = bothVisible ? visibleEdges : catalog.edges;
    return findShortestPath(catalog, pathStartId, pathTargetId, prefs.pathMode, edgeScope);
  }, [catalog, pathStartId, pathTargetId, prefs.pathMode, visibleEdges, visibleNodeIds]);

  const liveAnnouncement = useMemo(() => {
    const viewLabel = viewMode === 'spatial' ? 'Spatial 3D view' : 'Atlas 2D view';
    const focusLabel = focusState.active ? 'Focus mode active' : '';
    const selectionLabel = selectedNode ? `Selected ${selectedNode.name}` : 'No technology selected';
    const pathLabel =
      pathResult && pathResult.found && pathResult.steps.length > 0
        ? `Path found with ${pathResult.steps.length} ${pathResult.steps.length === 1 ? 'hop' : 'hops'}`
        : pathResult && !pathResult.found
          ? 'No relationship path found'
          : '';
    return [viewLabel, focusLabel, selectionLabel, pathLabel].filter(Boolean).join('. ');
  }, [viewMode, focusState.active, selectedNode, pathResult]);

  const handleEnterFocusMode = useCallback(
    (nodeId: string) => {
      setFocusState(enterFocusMode(nodeId, catalog));
      setSelectedNodeId(nodeId);
    },
    [catalog],
  );

  const handleExitFocusMode = useCallback(() => {
    setFocusState(exitFocusMode());
  }, []);

  const handleExpandFocusNode = useCallback(
    (nodeId: string) => {
      setFocusState((prev) => expandFocusNode(prev, nodeId, catalog));
    },
    [catalog],
  );

  const handleCollapseFocusNode = useCallback((nodeId: string) => {
    setFocusState((prev) => collapseFocusNode(prev, nodeId));
  }, []);

  const handleToggleMode = useCallback(() => {
    if (focusState.active) {
      setFocusState(exitFocusMode());
    } else if (selectedNodeId) {
      setFocusState(enterFocusMode(selectedNodeId, catalog));
    } else if (catalog.nodes[0]) {
      setSelectedNodeId(catalog.nodes[0].id);
      setFocusState(enterFocusMode(catalog.nodes[0].id, catalog));
    }
  }, [focusState.active, selectedNodeId, catalog]);

  const handleSetViewMode = useCallback((next: ViewMode) => {
    if (next === 'spatial') {
      setSpatialOpenedOnce(true);
    }
    setViewMode(next);
  }, []);

  const handleToggleViewMode = useCallback(() => {
    setViewMode((prev) => {
      const next: ViewMode = prev === 'atlas' ? 'spatial' : 'atlas';
      if (next === 'spatial') {
        setSpatialOpenedOnce(true);
      }
      return next;
    });
  }, []);

  const handleFitOrFrame = useCallback(() => {
    if (viewMode === 'spatial') {
      setSpatialFrameNonce((n) => n + 1);
    } else {
      setFitViewNonce((n) => n + 1);
    }
  }, [viewMode]);

  const handleSelectNode = useCallback(
    (nodeId: string | null, centerMap = false) => {
      setSelectedNodeId(nodeId);
      if (nodeId) {
        if (centerMap) {
          // If user picks a node outside the current focus subgraph while in focus mode,
          // re-anchor focus cleanly around that selection.
          if (focusState.active && !focusSubgraph.visibleNodeIds.has(nodeId)) {
            setFocusState(enterFocusMode(nodeId, catalog));
          } else if (viewMode === 'spatial') {
            setSpatialFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }));
          } else {
            setFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }));
          }
        }
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setMobileRightOpen(true);
          setMobileLeftOpen(false);
        }
      }
    },
    [focusState.active, focusSubgraph.visibleNodeIds, catalog, viewMode],
  );

  const handleCanvasNodeClick = useCallback(
    (nodeId: string | null, shiftKey: boolean) => {
      if (!nodeId) {
        setSelectedNodeId(null);
        return;
      }

      if (shiftKey && !focusState.active) {
        if (!pathStartId && selectedNodeId && selectedNodeId !== nodeId) {
          setPathStartId(selectedNodeId);
          setPathTargetId(nodeId);
        } else if (!pathStartId) {
          setPathStartId(nodeId);
        } else {
          setPathTargetId(nodeId);
        }
        setSelectedNodeId(nodeId);
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setMobileRightOpen(true);
        }
        return;
      }

      handleSelectNode(nodeId, false);
    },
    [focusState.active, handleSelectNode, pathStartId, selectedNodeId],
  );

  const handleSearchSelect = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      if (focusState.active && !focusSubgraph.visibleNodeIds.has(nodeId)) {
        setFocusState(enterFocusMode(nodeId, catalog));
      } else if (viewMode === 'spatial') {
        setSpatialFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }));
      } else {
        setFocusRequest((prev) => ({ nodeId, nonce: (prev?.nonce ?? 0) + 1 }));
      }
      setPrefs((prev) => ({ ...prev, rightPanelOpen: true }));
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileRightOpen(true);
        setMobileLeftOpen(false);
      }
    },
    [focusState.active, focusSubgraph.visibleNodeIds, catalog, viewMode],
  );

  const handleToggleDomain = useCallback((domainId: DomainId) => {
    setPrefs((prev) => {
      const exists = prev.activeDomains.includes(domainId);
      const nextDomains = exists
        ? prev.activeDomains.filter((d) => d !== domainId)
        : [...prev.activeDomains, domainId];
      return { ...prev, activeDomains: nextDomains };
    });
  }, []);

  const handleSoloDomain = useCallback((domainId: DomainId) => {
    setPrefs((prev) => ({ ...prev, activeDomains: [domainId] }));
  }, []);

  const handleEnableDomain = useCallback((domainId: DomainId) => {
    setPrefs((prev) => ({
      ...prev,
      activeDomains: prev.activeDomains.includes(domainId)
        ? prev.activeDomains
        : [...prev.activeDomains, domainId],
    }));
  }, []);

  const handleShowAllDomains = useCallback(() => {
    setPrefs((prev) => ({ ...prev, activeDomains: [...DOMAIN_IDS] }));
  }, []);

  const handleClearDomains = useCallback(() => {
    setPrefs((prev) => ({ ...prev, activeDomains: [] }));
  }, []);

  const handleToggleMinimap = useCallback(() => {
    setPrefs((prev) => ({ ...prev, showMinimap: !prev.showMinimap }));
  }, []);

  const handleToggleEdgeLabels = useCallback(() => {
    setPrefs((prev) => ({ ...prev, showEdgeLabels: !prev.showEdgeLabels }));
  }, []);

  const handleSetPathMode = useCallback((mode: PathTraversalMode) => {
    setPrefs((prev) => ({ ...prev, pathMode: mode }));
  }, []);

  const handleClearPath = useCallback(() => {
    setPathStartId(null);
    setPathTargetId(null);
  }, []);

  const handleResetView = useCallback(() => {
    setPrefs((prev) => ({ ...prev, activeDomains: [...DOMAIN_IDS] }));
    setFocusState(exitFocusMode());
    setPathStartId(null);
    setPathTargetId(null);
    if (viewMode === 'spatial') {
      setSpatialResetNonce((n) => n + 1);
    } else {
      setFitViewNonce((n) => n + 1);
    }
  }, [viewMode]);

  const handleResetLocalData = useCallback(() => {
    clearPreferences();
    setPrefs({ ...DEFAULT_PREFERENCES });
    setFocusState(exitFocusMode());
    setSelectedNodeId(DEFAULT_PREFERENCES.lastSelectedNodeId);
    setPathStartId(null);
    setPathTargetId(null);
    setFitViewNonce((n) => n + 1);
    setSpatialResetNonce((n) => n + 1);
  }, []);

  const handleToggleLeftPanel = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileLeftOpen((v) => !v);
      setMobileRightOpen(false);
    } else {
      setPrefs((prev) => ({ ...prev, leftPanelOpen: !prev.leftPanelOpen }));
    }
  }, []);

  const handleToggleRightPanel = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileRightOpen((v) => !v);
      setMobileLeftOpen(false);
    } else {
      setPrefs((prev) => ({ ...prev, rightPanelOpen: !prev.rightPanelOpen }));
    }
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (isTyping) return;

      if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === '?') {
        event.preventDefault();
        setHelpOpen((v) => !v);
      } else if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        handleToggleViewMode();
      } else if (event.key.toLowerCase() === 'e') {
        event.preventDefault();
        handleToggleMode();
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        handleFitOrFrame();
      } else if (event.key.toLowerCase() === 'r') {
        event.preventDefault();
        handleResetView();
      } else if (event.key === 'Escape') {
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        } else if (helpOpen) {
          setHelpOpen(false);
        } else if (mobileLeftOpen || mobileRightOpen) {
          setMobileLeftOpen(false);
          setMobileRightOpen(false);
        } else if (focusState.active) {
          setFocusState(exitFocusMode());
        } else if (pathStartId || pathTargetId) {
          handleClearPath();
        } else {
          setSelectedNodeId(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mobileMenuOpen,
    helpOpen,
    mobileLeftOpen,
    mobileRightOpen,
    focusState.active,
    pathStartId,
    pathTargetId,
    handleToggleViewMode,
    handleToggleMode,
    handleFitOrFrame,
    handleResetView,
    handleClearPath,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#090b0e] text-[#e6eaf0]">
        {/* Screen-reader live state announcer */}
        <div className="sr-live-region" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Compact top bar ordered strictly by task:
            1. Identity  2. Search  3. Atlas/Spatial switch  4. Exploration  5. Help & panels */}
        <header className="h-11 shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 instrument-chrome border-b border-[#232a35] z-30">
          {/* 1. Identity + catalog drawer toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleLeftPanel}
              aria-label="Toggle catalog sidebar"
              title="Toggle catalog"
              className={`h-8 w-8 flex items-center justify-center rounded-[2px] border transition-colors duration-120 cursor-pointer ${
                prefs.leftPanelOpen
                  ? 'border-[#2c3544] bg-[#161b22] text-[#e6eaf0]'
                  : 'border-transparent text-[#8893a3] hover:text-[#e6eaf0] hover:bg-[#161b22]'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <Link
              href="/home"
              title="Return to MOIRAI Home workspace"
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none hover:opacity-90"
            >
              <MoiraiMark size={19} />
              <span className="hidden xs:inline sm:inline font-display text-[15px] font-bold tracking-[0.12em] text-[#f0f3f7]">
                MOIRAI
              </span>
            </Link>
          </div>

          {/* 2. Global search */}
          <GlobalSearch
            catalog={catalog}
            activeDomains={prefs.activeDomains}
            onSelectResult={handleSearchSelect}
            onShowAllDomains={handleShowAllDomains}
            inputRef={searchInputRef}
          />

          {/* 3–5. View switch, exploration controls, overflow menu, help & inspector */}
          <div className="flex items-center gap-1 shrink-0">
            {/* 3. Atlas / Spatial view switch */}
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex items-center h-8 p-0.5 rounded-[2px] border border-[#232a35] bg-[#0c0f14] shrink-0"
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('atlas')}
                aria-pressed={viewMode === 'atlas'}
                className={`h-full px-2 text-[11px] font-medium rounded-[1px] transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                  viewMode === 'atlas'
                    ? 'bg-[#1f2633] text-[#f0f3f7]'
                    : 'text-[#8893a3] hover:text-[#d5dce6]'
                }`}
                title="2D Atlas view (V)"
              >
                Atlas
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('spatial')}
                aria-pressed={viewMode === 'spatial'}
                className={`h-full px-2 text-[11px] font-medium rounded-[1px] transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                  viewMode === 'spatial'
                    ? 'bg-[#be123c] text-white'
                    : 'text-[#8893a3] hover:text-[#d5dce6]'
                }`}
                title="3D Spatial view (V)"
              >
                Spatial
              </button>
            </div>

            {/* 4. Exploration controls (desktop) */}
            <Link
              href={
                selectedNodeId
                  ? `/explore?a=${encodeURIComponent(selectedNodeId)}`
                  : '/explore'
              }
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium border rounded-[2px] transition-colors duration-120 whitespace-nowrap text-[#b0b9c6] hover:text-[#89d6df] hover:bg-[#0e1c20] border-[#232a35] hover:border-[#2e5d66]"
              title="Open Spatial Relationship Explorer"
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>Compare</span>
            </Link>
            <Link
              href={
                selectedNodeId
                  ? `/observatory?node=${encodeURIComponent(selectedNodeId)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNodeId}`)}`
                  : '/observatory?returnTo=/atlas'
              }
              className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium border rounded-[2px] transition-colors duration-120 whitespace-nowrap text-[#9ec8f0] hover:text-[#dceeff] hover:bg-[#132030] border-[#232a35] hover:border-[#3c6991]"
              title="Open Signal & Data-Flow Observatory"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Observatory</span>
            </Link>
            <Link
              href="/lab"
              className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium border rounded-[2px] transition-colors duration-120 whitespace-nowrap text-[#94e3d2] hover:text-[#d6faf2] hover:bg-[#102420] border-[#232a35] hover:border-[#3c9e8b]"
              title="Open Interactive Technology Laboratory"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Lab</span>
            </Link>
            <Link
              href="/stars"
              className="hidden xl:inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium border rounded-[2px] transition-colors duration-120 whitespace-nowrap text-[#d7dfea] hover:text-white hover:bg-[#151c26] border-[#232a35] hover:border-[#56c2d6]/50"
              title="Open GitHub Stars Sync"
            >
              <Star className="w-3.5 h-3.5" />
              <span>Stars</span>
            </Link>
            <button
              type="button"
              onClick={handleToggleMode}
              aria-pressed={focusState.active}
              className={`hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-medium border rounded-[2px] transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                focusState.active
                  ? 'bg-[#be123c] border-[#e11d48] text-white'
                  : 'text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#161b22] border-[#232a35]'
              }`}
              title="Toggle focused exploration mode (E)"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{focusState.active ? 'Full atlas' : 'Focus'}</span>
            </button>
            <button
              type="button"
              onClick={handleFitOrFrame}
              className="hidden lg:flex items-center gap-1 h-8 px-2 text-[11px] font-medium text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#161b22] border border-[#232a35] rounded-[2px] transition-colors duration-120 cursor-pointer whitespace-nowrap"
              title={viewMode === 'spatial' ? 'Frame selected node (F)' : 'Fit graph to view (F)'}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{viewMode === 'spatial' ? 'Frame' : 'Fit'}</span>
            </button>

            {/* Narrow-screen accessible overflow menu for secondary workspace actions */}
            <div ref={mobileMenuRef} className="relative lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-haspopup="menu"
                aria-label="More workspace actions"
                title="More actions"
                className="h-8 w-8 flex items-center justify-center rounded-[2px] text-[#949ead] hover:text-[#e6eaf0] hover:bg-[#161b22] border border-transparent hover:border-[#232a35] transition-colors duration-120 cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {mobileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Workspace actions"
                  className="absolute right-0 top-[calc(100%+4px)] w-44 py-1 bg-[#101318] border border-[#2c3544] rounded-[2px] z-50"
                  style={{ boxShadow: '0 10px 24px rgba(0, 0, 0, 0.52)' }}
                >
                  <Link
                    role="menuitem"
                    href={
                      selectedNodeId
                        ? `/explore?a=${encodeURIComponent(selectedNodeId)}`
                        : '/explore'
                    }
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#89d6df] hover:bg-[#161b22] text-left"
                  >
                    <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
                    <span>Relationship explorer</span>
                  </Link>
                  <Link
                    role="menuitem"
                    href={
                      selectedNodeId
                        ? `/observatory?node=${encodeURIComponent(selectedNodeId)}&returnTo=${encodeURIComponent(`/atlas?node=${selectedNodeId}`)}`
                        : '/observatory?returnTo=/atlas'
                    }
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#9ec8f0] hover:bg-[#161b22] text-left"
                  >
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    <span>Signal observatory</span>
                  </Link>
                  <Link
                    role="menuitem"
                    href="/lab"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#94e3d2] hover:bg-[#161b22] text-left"
                  >
                    <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                    <span>Laboratory</span>
                  </Link>
                  <Link
                    role="menuitem"
                    href="/stars"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#d7dfea] hover:bg-[#161b22] text-left"
                  >
                    <Star className="w-3.5 h-3.5 shrink-0" />
                    <span>GitHub Stars</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleToggleMode();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#d5dce6] hover:bg-[#161b22] text-left cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5 shrink-0" />
                    <span>{focusState.active ? 'Exit focus mode' : 'Focus mode'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleFitOrFrame();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#d5dce6] hover:bg-[#161b22] text-left cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{viewMode === 'spatial' ? 'Frame selected' : 'Fit graph'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleResetView();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#d5dce6] hover:bg-[#161b22] text-left cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Reset view & filters</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHelpOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 text-[12px] text-[#d5dce6] hover:bg-[#161b22] text-left cursor-pointer border-t border-[#1e242e] mt-1 pt-2"
                  >
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Guide & shortcuts</span>
                  </button>
                </div>
              )}
            </div>

            {/* 5. Help & inspector toggle */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Open help and keyboard shortcuts"
              title="Help & shortcuts (?)"
              className="hidden lg:flex h-8 w-8 items-center justify-center rounded-[2px] text-[#949ead] hover:text-[#e6eaf0] hover:bg-[#161b22] border border-transparent hover:border-[#232a35] transition-colors duration-120 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleRightPanel}
              aria-label="Toggle technology inspector"
              title="Toggle inspector"
              className={`h-8 w-8 flex items-center justify-center rounded-[2px] border transition-colors duration-120 cursor-pointer ${
                prefs.rightPanelOpen
                  ? 'border-[#2c3544] bg-[#161b22] text-[#e6eaf0]'
                  : 'border-transparent text-[#8893a3] hover:text-[#e6eaf0] hover:bg-[#161b22]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 3-column workspace */}
        <div className="relative flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop Left Sidebar */}
          {prefs.leftPanelOpen && (
            <div className="hidden lg:block w-[256px] shrink-0 h-full overflow-hidden">
              <AtlasSidebar
                catalog={catalog}
                activeDomains={prefs.activeDomains}
                selectedNodeId={selectedNodeId}
                pathStartId={pathStartId}
                pathTargetId={pathTargetId}
                onToggleDomain={handleToggleDomain}
                onSoloDomain={handleSoloDomain}
                onShowAllDomains={handleShowAllDomains}
                onClearDomains={handleClearDomains}
                onSelectNode={(id, center) => handleSelectNode(id, center)}
                onSetPathStart={setPathStartId}
                onSetPathTarget={setPathTargetId}
                onClearPath={handleClearPath}
              />
            </div>
          )}

          {/* Central Canvas (keeps both views mounted after Spatial is first opened so camera & viewport never reset) */}
          <main className="flex-1 min-w-0 h-full relative">
            <motion.div
              animate={{ opacity: viewMode === 'atlas' ? 1 : 0 }}
              transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
              className={
                viewMode === 'atlas'
                  ? 'w-full h-full relative z-10'
                  : 'absolute inset-0 pointer-events-none invisible z-0'
              }
              aria-hidden={viewMode !== 'atlas'}
            >
              <TechnologyMap
                mode={focusState.active ? 'focus' : 'atlas'}
                layout={layout}
                focusLayout={focusLayout}
                focusSubgraph={focusSubgraph}
                visibleNodes={visibleNodes}
                visibleEdges={visibleEdges}
                allNodes={catalog.nodes}
                activeDomains={prefs.activeDomains}
                selectedNodeId={selectedNodeId}
                neighbors={neighbors}
                pathResult={pathResult}
                pathStartId={pathStartId}
                pathTargetId={pathTargetId}
                showMinimap={prefs.showMinimap}
                showEdgeLabels={prefs.showEdgeLabels}
                focusRequest={focusRequest}
                fitViewNonce={fitViewNonce}
                onSelectNode={handleCanvasNodeClick}
                onExpandFocusNode={handleExpandFocusNode}
                onCollapseFocusNode={handleCollapseFocusNode}
                onExitFocusMode={handleExitFocusMode}
                onToggleMinimap={handleToggleMinimap}
                onToggleEdgeLabels={handleToggleEdgeLabels}
                onResetView={handleResetView}
              />
            </motion.div>

            {spatialOpenedOnce && (
              <motion.div
                animate={{ opacity: viewMode === 'spatial' ? 1 : 0 }}
                transition={{ duration: TOKENS.motion.panelMs / 1000, ease: TOKENS.motion.ease }}
                className={
                  viewMode === 'spatial'
                    ? 'w-full h-full relative z-10'
                    : 'absolute inset-0 pointer-events-none invisible z-0'
                }
                aria-hidden={viewMode !== 'spatial'}
              >
                <SpatialAtlasLoader
                  isActive={viewMode === 'spatial'}
                  isFocusMode={focusState.active}
                  spatialLayout={spatialLayout}
                  focusSubgraph={focusSubgraph}
                  visibleNodes={visibleNodes}
                  visibleEdges={visibleEdges}
                  allNodes={catalog.nodes}
                  activeDomains={prefs.activeDomains}
                  selectedNodeId={selectedNodeId}
                  neighbors={neighbors}
                  pathResult={pathResult}
                  pathStartId={pathStartId}
                  pathTargetId={pathTargetId}
                  focusRequest={spatialFocusRequest}
                  resetCameraNonce={spatialResetNonce}
                  frameSelectedNonce={spatialFrameNonce}
                  onSelectNode={handleCanvasNodeClick}
                  onExpandFocusNode={handleExpandFocusNode}
                  onCollapseFocusNode={handleCollapseFocusNode}
                  onExitFocusMode={handleExitFocusMode}
                  onToggleFocusMode={handleToggleMode}
                  onReturnToAtlas={() => handleSetViewMode('atlas')}
                />
              </motion.div>
            )}
          </main>

          {/* Desktop Right Inspector */}
          {prefs.rightPanelOpen && (
            <div className="hidden lg:block w-[312px] shrink-0 h-full overflow-hidden">
              <NodeInspector
                catalog={catalog}
                selectedNode={selectedNode}
                isSelectedHiddenByFilter={isSelectedHiddenByFilter}
                focusState={focusState}
                focusSubgraph={focusSubgraph}
                pathStartId={pathStartId}
                pathTargetId={pathTargetId}
                pathMode={prefs.pathMode}
                pathResult={pathResult}
                onSelectNode={(id, center) => handleSelectNode(id, center)}
                onEnableDomain={handleEnableDomain}
                onEnterFocusMode={handleEnterFocusMode}
                onExitFocusMode={handleExitFocusMode}
                onExpandFocusNode={handleExpandFocusNode}
                onCollapseFocusNode={handleCollapseFocusNode}
                onSetPathStart={setPathStartId}
                onSetPathTarget={setPathTargetId}
                onSetPathMode={handleSetPathMode}
                onClearPath={handleClearPath}
              />
            </div>
          )}

          {/* Mobile Drawer Backdrops & Slide-overs (never alters map viewport) */}
          <AnimatePresence>
            {(mobileLeftOpen || mobileRightOpen) && (
              <motion.div
                key="drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="lg:hidden fixed inset-0 top-11 bg-black/60 z-40"
                onClick={() => {
                  setMobileLeftOpen(false);
                  setMobileRightOpen(false);
                }}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mobileLeftOpen && (
              <motion.div
                key="mobile-left"
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="lg:hidden fixed left-0 top-11 bottom-0 w-[272px] max-w-[85vw] z-50"
              >
                <AtlasSidebar
                  catalog={catalog}
                  activeDomains={prefs.activeDomains}
                  selectedNodeId={selectedNodeId}
                  pathStartId={pathStartId}
                  pathTargetId={pathTargetId}
                  onToggleDomain={handleToggleDomain}
                  onSoloDomain={handleSoloDomain}
                  onShowAllDomains={handleShowAllDomains}
                  onClearDomains={handleClearDomains}
                  onSelectNode={(id, center) => {
                    handleSelectNode(id, center);
                    setMobileLeftOpen(false);
                  }}
                  onSetPathStart={setPathStartId}
                  onSetPathTarget={setPathTargetId}
                  onClearPath={handleClearPath}
                  onCloseMobile={() => setMobileLeftOpen(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mobileRightOpen && (
              <motion.div
                key="mobile-right"
                initial={{ x: 320 }}
                animate={{ x: 0 }}
                exit={{ x: 320 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="lg:hidden fixed right-0 top-11 bottom-0 w-[312px] max-w-[90vw] z-50"
              >
                <NodeInspector
                  catalog={catalog}
                  selectedNode={selectedNode}
                  isSelectedHiddenByFilter={isSelectedHiddenByFilter}
                  focusState={focusState}
                  focusSubgraph={focusSubgraph}
                  pathStartId={pathStartId}
                  pathTargetId={pathTargetId}
                  pathMode={prefs.pathMode}
                  pathResult={pathResult}
                  onSelectNode={(id, center) => handleSelectNode(id, center)}
                  onEnableDomain={handleEnableDomain}
                  onEnterFocusMode={handleEnterFocusMode}
                  onExitFocusMode={handleExitFocusMode}
                  onExpandFocusNode={handleExpandFocusNode}
                  onCollapseFocusNode={handleCollapseFocusNode}
                  onSetPathStart={setPathStartId}
                  onSetPathTarget={setPathTargetId}
                  onSetPathMode={handleSetPathMode}
                  onClearPath={handleClearPath}
                  onCloseMobile={() => setMobileRightOpen(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <HelpModal
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          onResetLocalData={handleResetLocalData}
        />
      </div>
    </MotionConfig>
  );
}
