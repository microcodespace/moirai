'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Crosshair,
  ExternalLink,
  LocateFixed,
  RotateCcw,
  Tag,
  X,
} from 'lucide-react';
import {
  DEFAULT_SPATIAL_CAMERA,
  DOMAINS,
  RELATIONSHIPS,
  computeDampingAlpha,
  computeFrameCameraForNode,
  computeSpatialFocusLayout,
  computeSpatialLabelTier,
  detectWebGLSupport,
  type DomainId,
  type FocusSubgraph,
  type NeighborHighlight,
  type PathResult,
  type SpatialCameraState,
  type SpatialLayoutResult,
  type TechEdge,
  type TechNode,
} from '@/lib/graph';
import { TOKENS, queryPrefersReducedMotion } from '@/lib/design-tokens';
import { SpatialFallback } from './SpatialFallback';

export interface SpatialFocusRequest {
  nodeId: string;
  nonce: number;
}

export interface SpatialAtlasProps {
  isActive: boolean;
  isFocusMode: boolean;
  spatialLayout: SpatialLayoutResult;
  focusSubgraph: FocusSubgraph;
  visibleNodes: TechNode[];
  visibleEdges: TechEdge[];
  allNodes: TechNode[];
  activeDomains: DomainId[];
  selectedNodeId: string | null;
  neighbors: NeighborHighlight;
  pathResult: PathResult | null;
  pathStartId: string | null;
  pathTargetId: string | null;
  focusRequest: SpatialFocusRequest | null;
  resetCameraNonce: number;
  frameSelectedNonce: number;
  onSelectNode: (nodeId: string | null, shiftKey: boolean) => void;
  onExpandFocusNode: (nodeId: string) => void;
  onCollapseFocusNode: (nodeId: string) => void;
  onExitFocusMode: () => void;
  onToggleFocusMode: () => void;
  onReturnToAtlas: () => void;
}

// Module-scope reusable math helpers (zero per-frame GC allocation)
const _projVec = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tangentVec = new THREE.Vector3();
const _curveMid = new THREE.Vector3();
const _curveStart = new THREE.Vector3();
const _curveEnd = new THREE.Vector3();
const _perpVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

const DASH_PATTERN_MAP: Record<string, { dashSize: number; gapSize: number } | null> = {
  implements: null,
  uses: null,
  executes_on: { dashSize: 0.9, gapSize: 0.45 },
  transforms_into: { dashSize: 0.35, gapSize: 0.5 },
  abstracts: { dashSize: 1.35, gapSize: 0.45 },
  enables: { dashSize: 0.6, gapSize: 0.35 },
  communicates_via: { dashSize: 1.15, gapSize: 0.45 },
  orchestrates: { dashSize: 1.6, gapSize: 0.5 },
  stores_with: { dashSize: 0.7, gapSize: 0.35 },
  controls: { dashSize: 0.45, gapSize: 0.65 },
};

function prefersReducedMotion(): boolean {
  return queryPrefersReducedMotion();
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

function buildEdgeCurve(
  source: THREE.Vector3,
  target: THREE.Vector3,
  parallelOffset: number,
): THREE.QuadraticBezierCurve3 {
  _curveStart.copy(source);
  _curveEnd.copy(target);
  _curveMid.addVectors(_curveStart, _curveEnd).multiplyScalar(0.5);

  const dist = _curveStart.distanceTo(_curveEnd);
  const archHeight = Math.min(7.5, Math.max(1.8, dist * 0.14));
  _curveMid.y += archHeight;

  if (parallelOffset !== 0) {
    _perpVec.subVectors(_curveEnd, _curveStart);
    _perpVec.set(-_perpVec.z, 0, _perpVec.x);
    if (_perpVec.lengthSq() > 0.001) {
      _perpVec.normalize().multiplyScalar(parallelOffset * 2.1);
      _curveMid.add(_perpVec);
    }
  }

  return new THREE.QuadraticBezierCurve3(
    _curveStart.clone(),
    _curveMid.clone(),
    _curveEnd.clone(),
  );
}

export function SpatialAtlas({
  isActive,
  isFocusMode,
  spatialLayout,
  focusSubgraph,
  visibleNodes,
  visibleEdges,
  allNodes,
  activeDomains,
  selectedNodeId,
  neighbors,
  pathResult,
  pathStartId,
  pathTargetId,
  focusRequest,
  resetCameraNonce,
  frameSelectedNonce,
  onSelectNode,
  onExpandFocusNode,
  onCollapseFocusNode,
  onExitFocusMode,
  onToggleFocusMode,
  onReturnToAtlas,
}: SpatialAtlasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [inspectedEdgeId, setInspectedEdgeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Separate persistent camera states for atlas vs focus mode inside Spatial view
  const atlasCameraRef = useRef<SpatialCameraState>({
    position: { ...DEFAULT_SPATIAL_CAMERA.position },
    target: { ...DEFAULT_SPATIAL_CAMERA.target },
  });
  const focusCameraRef = useRef<SpatialCameraState | null>(null);
  const prevIsFocusModeRef = useRef(isFocusMode);
  const isActiveRef = useRef(isActive);

  // Imperative Three.js refs kept isolated from React re-renders
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const regionsGroupRef = useRef<THREE.Group | null>(null);
  const isSoftwareGlRef = useRef(false);
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const edgeHitTargetsRef = useRef<THREE.Object3D[]>([]);
  const labelElementsRef = useRef<
    Array<{
      el: HTMLElement;
      position: THREE.Vector3;
      kind: 'domain' | 'node';
      id: string;
      priority: number;
    }>
  >([]);
  const requestRenderRef = useRef<() => void>(() => {});
  const transitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  // Store latest callbacks in refs so scene lifecycle never re-mounts on prop changes
  const onSelectNodeRef = useRef(onSelectNode);
  const showLabelsRef = useRef(showLabels);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const hoveredNodeIdRef = useRef(hoveredNodeId);
  const pathNodeSetRef = useRef<Set<string>>(new Set());
  const neighborsRef = useRef<NeighborHighlight>(neighbors);
  const isFocusModeRef = useRef(isFocusMode);
  const anchorIdRef = useRef<string | null>(focusSubgraph.anchor?.id ?? null);

  useEffect(() => {
    isActiveRef.current = isActive;
    if (isActive) {
      requestRenderRef.current();
    }
  }, [isActive]);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
    showLabelsRef.current = showLabels;
    selectedNodeIdRef.current = selectedNodeId;
    hoveredNodeIdRef.current = hoveredNodeId;
    neighborsRef.current = neighbors;
    isFocusModeRef.current = isFocusMode;
    anchorIdRef.current = focusSubgraph.anchor?.id ?? null;
  });

  const activeLayout = useMemo<SpatialLayoutResult>(() => {
    if (isFocusMode) {
      return computeSpatialFocusLayout(focusSubgraph);
    }
    return spatialLayout;
  }, [isFocusMode, focusSubgraph, spatialLayout]);

  const activeNodes = isFocusMode ? focusSubgraph.nodes : visibleNodes;
  const activeEdges = isFocusMode ? focusSubgraph.edges : visibleEdges;

  const activeNodeIdSet = useMemo(
    () => new Set(activeNodes.map((n) => n.id)),
    [activeNodes],
  );
  const activeDomainSet = useMemo(() => new Set(activeDomains), [activeDomains]);

  const nodeById = useMemo(() => {
    const map = new Map<string, TechNode>();
    for (const node of allNodes) map.set(node.id, node);
    return map;
  }, [allNodes]);

  const degreeMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const edge of activeEdges) {
      counts.set(edge.source, (counts.get(edge.source) ?? 0) + 1);
      counts.set(edge.target, (counts.get(edge.target) ?? 0) + 1);
    }
    return counts;
  }, [activeEdges]);

  const hasActivePath =
    !isFocusMode && Boolean(pathResult && pathResult.found && pathResult.nodeIds.length > 0);

  const pathNodeIdSet = useMemo(() => {
    const set = new Set<string>(hasActivePath && pathResult ? pathResult.nodeIds : []);
    if (!isFocusMode && pathStartId) set.add(pathStartId);
    if (!isFocusMode && pathTargetId) set.add(pathTargetId);
    return set;
  }, [hasActivePath, pathResult, isFocusMode, pathStartId, pathTargetId]);

  useEffect(() => {
    pathNodeSetRef.current = pathNodeIdSet;
  }, [pathNodeIdSet]);

  const pathEdgeMap = useMemo(() => {
    const map = new Map<string, { direction: 'forward' | 'reverse'; stepNumber: number }>();
    if (hasActivePath && pathResult) {
      pathResult.steps.forEach((step, idx) => {
        map.set(step.edge.id, { direction: step.direction, stepNumber: idx + 1 });
      });
    }
    return map;
  }, [hasActivePath, pathResult]);

  // Smooth camera glide helper respecting reduced motion
  const startCameraTransition = useCallback((state: SpatialCameraState) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    if (prefersReducedMotion() || isSoftwareGlRef.current) {
      transitionRef.current.active = false;
      camera.position.set(state.position.x, state.position.y, state.position.z);
      controls.target.set(state.target.x, state.target.y, state.target.z);
      controls.update();
      requestRenderRef.current();
      return;
    }

    transitionRef.current.position.set(state.position.x, state.position.y, state.position.z);
    transitionRef.current.target.set(state.target.x, state.target.y, state.target.z);
    transitionRef.current.active = true;
    requestRenderRef.current();
  }, []);

  // Initialize Three.js WebGL renderer once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const support = detectWebGLSupport();
    if (!support.supported) {
      queueMicrotask(() => {
        setWebglError(support.reason || 'WebGL is unavailable in this browser.');
      });
      return;
    }

    isSoftwareGlRef.current = support.isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !support.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => {
        setWebglError('Failed to initialize the WebGL rendering context.');
      });
      return;
    }

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(support.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(TOKENS.color.bgCanvas);
    scene.fog = new THREE.FogExp2(TOKENS.color.bgCanvas, 0.0072);
    sceneRef.current = scene;

    // Procedural studio environment map so metallic surfaces pick up calm specular highlights
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 420);
    camera.position.set(
      atlasCameraRef.current.position.x,
      atlasCameraRef.current.position.y,
      atlasCameraRef.current.position.z,
    );
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(
      atlasCameraRef.current.target.x,
      atlasCameraRef.current.target.y,
      atlasCameraRef.current.target.z,
    );
    const reduced = prefersReducedMotion();
    controls.enableDamping = !support.isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.minDistance = 8;
    controls.maxDistance = 165;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    controlsRef.current = controls;

    // Subtle balanced 3-point lighting rig (no bloom, no particles)
    const hemi = new THREE.HemisphereLight(
      TOKENS.color.lightHemiSky,
      TOKENS.color.lightHemiGround,
      0.9,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(TOKENS.color.lightKeyWarm, 1.45);
    keyLight.position.set(42, 68, 48);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(TOKENS.color.lightRimCool, 0.72);
    rimLight.position.set(-48, 34, -52);
    scene.add(rimLight);

    // Subtle instrument reference grid on Y = 0
    const gridHelper = new THREE.GridHelper(
      110,
      22,
      TOKENS.color.gridMajor,
      TOKENS.color.gridMinor,
    );
    gridHelper.position.y = -0.04;
    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.55;
      });
    } else {
      gridHelper.material.transparent = true;
      gridHelper.material.opacity = 0.55;
    }
    scene.add(gridHelper);

    const regionsGroup = new THREE.Group();
    const dynamicGroup = new THREE.Group();
    scene.add(regionsGroup);
    scene.add(dynamicGroup);
    regionsGroupRef.current = regionsGroup;
    dynamicGroupRef.current = dynamicGroup;

    // Projected HTML label updater (zero React setState calls per frame)
    const updateProjectedLabels = () => {
      const container = containerRef.current;
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      const camDist = camera.position.distanceTo(controls.target);
      const tier = computeSpatialLabelTier(camDist);
      const visibleRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const labelsVisible = showLabelsRef.current;
      const selectedId = selectedNodeIdRef.current;
      const hoveredId = hoveredNodeIdRef.current;
      const pathSet = pathNodeSetRef.current;
      const neighborSet = neighborsRef.current.nodeIds;
      const focusActive = isFocusModeRef.current;
      const anchorId = anchorIdRef.current;

      // Sort so critical labels always win screen-space collision checks
      const ordered = [...labelElementsRef.current].sort((a, b) => b.priority - a.priority);

      for (const item of ordered) {
        const el = item.el;
        if (!labelsVisible && item.kind === 'node' && item.id !== selectedId && item.id !== hoveredId) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        if (item.kind === 'node') {
          const isImportant =
            item.id === selectedId ||
            item.id === hoveredId ||
            item.id === anchorId ||
            pathSet.has(item.id) ||
            (focusActive && true);
          const isNeighbor = neighborSet.has(item.id) && selectedId !== null;

          if (!isImportant) {
            if (tier === 'domains') {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
              continue;
            }
            if (tier === 'major' && !isNeighbor && item.priority < 5) {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
              continue;
            }
          }
        }

        _projVec.copy(item.position).project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;

        if (sx < 16 || sx > w - 16 || sy < 44 || sy > h - 56) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const estW = item.kind === 'domain' ? 116 : 132;
        const estH = 22;
        const rect = {
          x1: sx - estW / 2,
          y1: sy - estH / 2,
          x2: sx + estW / 2,
          y2: sy + estH / 2,
        };

        const mustShow =
          item.kind === 'domain' ||
          item.id === selectedId ||
          item.id === hoveredId ||
          item.id === anchorId ||
          pathSet.has(item.id);

        if (!mustShow) {
          let collides = false;
          for (const other of visibleRects) {
            if (
              rect.x1 < other.x2 &&
              rect.x2 > other.x1 &&
              rect.y1 < other.y2 &&
              rect.y2 > other.y1
            ) {
              collides = true;
              break;
            }
          }
          if (collides) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }
        }

        visibleRects.push(rect);
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'none';
      }
    };

    // On-demand render scheduler with software-WebGL fence pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTickMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const requestRender = () => {
      if (disposed || !isActiveRef.current || document.visibilityState === 'hidden') return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTickMs) / 1000);
        lastTickMs = now;

        let needsFollowup = false;

        // Advance camera preset/focus transition with damping
        if (transitionRef.current.active) {
          const alpha = computeDampingAlpha(dt, 7.5, prefersReducedMotion());
          camera.position.lerp(transitionRef.current.position, alpha);
          controls.target.lerp(transitionRef.current.target, alpha);
          if (
            camera.position.distanceTo(transitionRef.current.position) < 0.08 &&
            controls.target.distanceTo(transitionRef.current.target) < 0.08
          ) {
            camera.position.copy(transitionRef.current.position);
            controls.target.copy(transitionRef.current.target);
            transitionRef.current.active = false;
          } else {
            needsFollowup = true;
          }
        }

        const dampingChanged = controls.update();
        if (dampingChanged && !transitionRef.current.active) {
          needsFollowup = true;
        }

        renderer.render(scene, camera);
        updateProjectedLabels();

        const done = () => {
          renderBusy = false;
          if ((renderDirty || needsFollowup) && !disposed && isActiveRef.current) {
            requestRender();
          }
        };

        if (support.isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    // Cancel automatic camera glide when user starts dragging/zooming manually
    const onControlStart = () => {
      transitionRef.current.active = false;
    };
    const onControlChange = () => {
      if (isFocusModeRef.current) {
        focusCameraRef.current = {
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
        };
      } else {
        atlasCameraRef.current = {
          position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
        };
      }
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // WebGL context loss guard
    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglError('The WebGL graphics context was lost. Returning to Atlas view keeps your work safe.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Raycasting pointer selection (distinguish click vs orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updatePointer = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerDownPos = { x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: PointerEvent) => {
      const moveDist = Math.hypot(
        event.clientX - pointerDownPos.x,
        event.clientY - pointerDownPos.y,
      );
      if (moveDist > 6) return;

      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      const nodeHits = raycaster.intersectObjects(pickablesRef.current, false);
      if (nodeHits.length > 0) {
        const nodeId = nodeHits[0].object.userData.nodeId as string | undefined;
        if (nodeId) {
          setInspectedEdgeId(null);
          onSelectNodeRef.current(nodeId, event.shiftKey);
          return;
        }
      }

      const edgeHits = raycaster.intersectObjects(edgeHitTargetsRef.current, false);
      if (edgeHits.length > 0) {
        const edgeId = edgeHits[0].object.userData.edgeId as string | undefined;
        if (edgeId) {
          setInspectedEdgeId(edgeId);
          return;
        }
      }

      setInspectedEdgeId(null);
      onSelectNodeRef.current(null, false);
    };

    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);

      const nodeHits = raycaster.intersectObjects(pickablesRef.current, false);
      if (nodeHits.length > 0) {
        const nodeId = nodeHits[0].object.userData.nodeId as string | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredNodeId((prev) => (prev === (nodeId ?? null) ? prev : (nodeId ?? null)));
        setHoveredEdgeId((prev) => (prev === null ? prev : null));
        return;
      }

      const edgeHits = raycaster.intersectObjects(edgeHitTargetsRef.current, false);
      if (edgeHits.length > 0) {
        const edgeId = edgeHits[0].object.userData.edgeId as string | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredEdgeId((prev) => (prev === (edgeId ?? null) ? prev : (edgeId ?? null)));
        setHoveredNodeId((prev) => (prev === null ? prev : null));
        return;
      }

      renderer.domElement.style.cursor = 'grab';
      setHoveredNodeId((prev) => (prev === null ? prev : null));
      setHoveredEdgeId((prev) => (prev === null ? prev : null));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Pause rendering when browser tab is hidden
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isActiveRef.current) {
        requestRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Responsive canvas sizing
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    resizeObserver.observe(mount);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      disposeObjectTree(regionsGroup);
      disposeObjectTree(dynamicGroup);
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      regionsGroupRef.current = null;
      dynamicGroupRef.current = null;
    };
  }, []);

  // Build domain regions & dynamic graph meshes whenever catalog/filter/selection/path/focus updates
  useEffect(() => {
    const regionsGroup = regionsGroupRef.current;
    const dynamicGroup = dynamicGroupRef.current;
    const labelLayer = labelLayerRef.current;
    if (!regionsGroup || !dynamicGroup || !labelLayer) return;

    disposeObjectTree(regionsGroup);
    disposeObjectTree(dynamicGroup);
    regionsGroup.clear();
    dynamicGroup.clear();
    labelLayer.innerHTML = '';

    const pickables: THREE.Object3D[] = [];
    const edgeHits: THREE.Object3D[] = [];
    const labels: typeof labelElementsRef.current = [];

    // 1. Domain architectural region guides (Atlas mode only)
    if (!isFocusMode) {
      for (const region of activeLayout.regions) {
        if (!activeDomainSet.has(region.domain.id)) continue;

        const rGroup = new THREE.Group();
        rGroup.position.set(region.center.x, 0, region.center.z);
        rGroup.rotation.y = region.rotationY;

        // Subtle recessed base plate
        const plateGeo = new THREE.PlaneGeometry(region.width, region.depth);
        const plateMat = new THREE.MeshStandardMaterial({
          color: TOKENS.color.bgPanel,
          roughness: 0.85,
          metalness: 0.15,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.rotation.x = -Math.PI / 2;
        plate.position.y = 0.02;
        rGroup.add(plate);

        // Hairline domain-colored rim perimeter (dispose intermediate BoxGeometry immediately)
        const rimBoxGeo = new THREE.BoxGeometry(region.width, 0.12, region.depth);
        const rimGeo = new THREE.EdgesGeometry(rimBoxGeo);
        rimBoxGeo.dispose();
        const rimMat = new THREE.LineBasicMaterial({
          color: region.domain.color,
          transparent: true,
          opacity: 0.42,
        });
        const rim = new THREE.LineSegments(rimGeo, rimMat);
        rim.position.y = 0.08;
        rGroup.add(rim);

        // Four slender corner elevation guide rods showing layer span 0 -> 5
        const postGeo = new THREE.CylinderGeometry(0.035, 0.035, region.height, 4);
        const postMat = new THREE.MeshBasicMaterial({
          color: '#252e3c',
          transparent: true,
          opacity: 0.48,
        });
        const hw = region.width / 2 - 0.15;
        const hd = region.depth / 2 - 0.15;
        for (const [px, pz] of [
          [-hw, -hd],
          [hw, -hd],
          [-hw, hd],
          [hw, hd],
        ]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(px, region.height / 2, pz);
          rGroup.add(post);
        }

        regionsGroup.add(rGroup);

        // Crisp HTML label anchored above each domain region
        const dEl = document.createElement('div');
        dEl.className =
          'absolute top-0 left-0 px-2 py-0.5 bg-[#0d1117]/90 border border-[#242c39] rounded-[2px] whitespace-nowrap font-display text-[11px] font-semibold tracking-[0.06em] text-[#d5dce6] flex items-center gap-1.5';
        dEl.style.willChange = 'transform, opacity';
        const swatch = document.createElement('span');
        swatch.style.width = '6px';
        swatch.style.height = '6px';
        swatch.style.backgroundColor = region.domain.color;
        swatch.style.display = 'inline-block';
        swatch.style.flexShrink = '0';
        const text = document.createElement('span');
        text.textContent = `${region.domain.shortLabel}`;
        const countSpan = document.createElement('span');
        countSpan.textContent = `${region.nodeCount}`;
        countSpan.className = 'font-mono text-[9.5px] text-[#7f8a9a] ml-0.5';
        dEl.appendChild(swatch);
        dEl.appendChild(text);
        dEl.appendChild(countSpan);
        labelLayer.appendChild(dEl);

        labels.push({
          el: dEl,
          position: new THREE.Vector3(
            region.labelPosition.x,
            region.labelPosition.y,
            region.labelPosition.z,
          ),
          kind: 'domain',
          id: region.domain.id,
          priority: 100,
        });
      }
    }

    // 2. Determine dimming state
    const hasSelectionFocus =
      !isFocusMode &&
      (hasActivePath || (selectedNodeId !== null && activeNodeIdSet.has(selectedNodeId)));

    // 3. Build composite multi-part technology nodes
    const basePlinthGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.42, 8);
    const coreGeo = new THREE.CylinderGeometry(0.68, 0.74, 0.62, 8);
    const collarGeo = new THREE.TorusGeometry(0.86, 0.08, 6, 8);
    const hitGeo = new THREE.SphereGeometry(1.55, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const selectWireGeo = new THREE.OctahedronGeometry(1.65, 0);
    const selectRingGeo = new THREE.TorusGeometry(1.48, 0.055, 6, 24);
    const beaconUpGeo = new THREE.ConeGeometry(0.42, 0.9, 4);
    const beaconDownGeo = new THREE.OctahedronGeometry(0.42, 0);

    for (const item of activeLayout.nodes) {
      const node = item.node;
      if (!activeNodeIdSet.has(node.id)) continue;

      const domain = DOMAINS[node.domain];
      const isSelected = node.id === selectedNodeId;
      const isHovered = node.id === hoveredNodeId;
      const isPathMember = pathNodeIdSet.has(node.id);
      const isStart = !isFocusMode && node.id === pathStartId;
      const isTarget = !isFocusMode && node.id === pathTargetId;
      const isAnchor = Boolean(item.isFocusAnchor);
      const isExpanded = Boolean(item.isFocusExpanded);
      const isNeighbor = !hasActivePath && neighbors.nodeIds.has(node.id) && !isSelected;

      const isDimmed =
        !isFocusMode &&
        (hasActivePath
          ? !isPathMember
          : hasSelectionFocus
            ? !neighbors.nodeIds.has(node.id) && !isHovered
            : false);

      const nGroup = new THREE.Group();
      nGroup.position.set(item.position.x, item.position.y, item.position.z);

      const scale = isSelected || isAnchor ? 1.18 : isPathMember ? 1.1 : isHovered ? 1.08 : 1.0;
      nGroup.scale.setScalar(scale);

      const opacity = isDimmed ? 0.24 : 1.0;
      const isCrimson = isSelected || isPathMember || isAnchor;

      // Plinth base (matte graphite)
      const plinthMat = new THREE.MeshStandardMaterial({
        color: isCrimson ? TOKENS.color.accentTint : TOKENS.color.bgSurface,
        roughness: 0.72,
        metalness: 0.32,
        transparent: isDimmed,
        opacity,
      });
      const plinth = new THREE.Mesh(basePlinthGeo, plinthMat);
      plinth.position.y = -0.18;
      nGroup.add(plinth);

      // Core body (brushed metal with distinct roughness delta >= 0.25 from plinth)
      const coreMat = new THREE.MeshStandardMaterial({
        color: isSelected
          ? TOKENS.color.accent
          : isPathMember
            ? TOKENS.color.accent
            : isAnchor
              ? TOKENS.color.accentBright
              : isNeighbor || isExpanded
                ? TOKENS.color.borderStrong
                : TOKENS.color.borderHairline,
        roughness: 0.32,
        metalness: 0.74,
        transparent: isDimmed,
        opacity,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.22;
      nGroup.add(core);

      // Domain accent collar ring
      const collarMat = new THREE.MeshStandardMaterial({
        color: isCrimson ? TOKENS.color.accentText : domain.color,
        emissive: isCrimson ? TOKENS.color.accent : domain.color,
        emissiveIntensity: isSelected ? 0.48 : isPathMember || isAnchor ? 0.34 : isHovered ? 0.25 : 0.08,
        roughness: 0.28,
        metalness: 0.6,
        transparent: isDimmed,
        opacity,
      });
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.06;
      nGroup.add(collar);

      // Distinct geometric state markers (never hue-only signaling!)
      if (isSelected) {
        const wireMat = new THREE.MeshBasicMaterial({
          color: TOKENS.color.accentText,
          wireframe: true,
          transparent: true,
          opacity: 0.65,
        });
        const wire = new THREE.Mesh(selectWireGeo, wireMat);
        nGroup.add(wire);
      }

      if (isAnchor || isExpanded) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: isAnchor ? TOKENS.color.accentText : domain.color,
          transparent: true,
          opacity: 0.85,
        });
        const ring = new THREE.Mesh(selectRingGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.35;
        nGroup.add(ring);
      }

      if (isStart) {
        const bMat = new THREE.MeshBasicMaterial({ color: TOKENS.color.accentText });
        const beacon = new THREE.Mesh(beaconUpGeo, bMat);
        beacon.position.y = 1.4;
        nGroup.add(beacon);
      } else if (isTarget) {
        const bMat = new THREE.MeshBasicMaterial({ color: TOKENS.color.accentText });
        const beacon = new THREE.Mesh(beaconDownGeo, bMat);
        beacon.position.y = 1.35;
        nGroup.add(beacon);
      }

      // Dedicated invisible picking proxy mesh for smooth fast raycasting
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.nodeId = node.id;
      nGroup.add(hitMesh);
      pickables.push(hitMesh);

      dynamicGroup.add(nGroup);

      // Projected crisp HTML label
      const nEl = document.createElement('div');
      const badge = isStart
        ? 'Start · '
        : isTarget
          ? 'Target · '
          : isAnchor
            ? 'Anchor · '
            : isFocusMode && item.hiddenEdgeCount && !item.isFocusExpanded
              ? `+${item.hiddenEdgeCount} · `
              : '';
      nEl.className = `absolute top-0 left-0 px-1.5 py-0.5 rounded-[2px] border whitespace-nowrap font-sans text-[10.5px] leading-none ${
        isCrimson
          ? 'bg-[#220f17]/95 border-[#e11d48]/85 text-[#f9f0f2] font-medium'
          : isHovered || isNeighbor
            ? 'bg-[#121720]/95 border-[#384457] text-[#eef1f5]'
            : 'bg-[#0e1218]/88 border-[#202733] text-[#c3ccd8]'
      }`;
      nEl.style.willChange = 'transform, opacity';
      nEl.textContent = `${badge}${node.name}`;
      labelLayer.appendChild(nEl);

      const deg = degreeMap.get(node.id) ?? 0;
      const priority = isSelected
        ? 95
        : isStart || isTarget || isAnchor
          ? 90
          : isPathMember
            ? 85
            : isHovered
              ? 80
              : isNeighbor
                ? 60
                : node.layer >= 4 || deg >= 5
                  ? 10
                  : 1;

      labels.push({
        el: nEl,
        position: new THREE.Vector3(item.position.x, item.position.y + 1.55, item.position.z),
        kind: 'node',
        id: node.id,
        priority,
      });
    }

    // 4. Build explicit catalog relationship edges with parallel offset + directional cones
    const pairBuckets = new Map<string, TechEdge[]>();
    for (const edge of activeEdges) {
      const a = edge.source < edge.target ? edge.source : edge.target;
      const b = edge.source < edge.target ? edge.target : edge.source;
      const key = `${a}::${b}`;
      const list = pairBuckets.get(key);
      if (list) list.push(edge);
      else pairBuckets.set(key, [edge]);
    }
    const parallelOffsets = new Map<string, number>();
    for (const group of pairBuckets.values()) {
      if (group.length === 1) {
        parallelOffsets.set(group[0].id, 0);
      } else {
        const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
        const mid = (sorted.length - 1) / 2;
        sorted.forEach((edge, idx) => parallelOffsets.set(edge.id, idx - mid));
      }
    }

    const coneGeo = new THREE.ConeGeometry(0.24, 0.72, 6);

    for (const edge of activeEdges) {
      const sPos = activeLayout.nodeMap.get(edge.source);
      const tPos = activeLayout.nodeMap.get(edge.target);
      if (!sPos || !tPos) continue;

      const isPathEdge = pathEdgeMap.has(edge.id);
      const isInspected = inspectedEdgeId === edge.id || hoveredEdgeId === edge.id;
      const isHighlighted = !isFocusMode && !hasActivePath && neighbors.edgeIds.has(edge.id);
      const isDimmed =
        !isFocusMode &&
        (hasActivePath ? !isPathEdge : hasSelectionFocus ? !isHighlighted && !isInspected : false);

      const sourceNode = nodeById.get(edge.source);
      const domainColor = sourceNode ? DOMAINS[sourceNode.domain].color : TOKENS.color.textSubtle;
      const colorHex = isPathEdge
        ? TOKENS.color.accentBright
        : isInspected
          ? TOKENS.color.accentText
          : isHighlighted || isFocusMode
            ? domainColor
            : TOKENS.color.edgeMuted;

      const srcVec = new THREE.Vector3(sPos.position.x, sPos.position.y + 0.12, sPos.position.z);
      const tgtVec = new THREE.Vector3(tPos.position.x, tPos.position.y + 0.12, tPos.position.z);
      const curve = buildEdgeCurve(srcVec, tgtVec, parallelOffsets.get(edge.id) ?? 0);

      if (isPathEdge || isInspected) {
        const tubeGeo = new THREE.TubeGeometry(curve, 24, isPathEdge ? 0.16 : 0.11, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isPathEdge ? 0.96 : 0.9,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.userData.edgeId = edge.id;
        dynamicGroup.add(tube);
        edgeHits.push(tube);
      } else {
        const points = curve.getPoints(20);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
        const dashSpec = DASH_PATTERN_MAP[edge.type];
        const lineMat = dashSpec
          ? new THREE.LineDashedMaterial({
              color: colorHex,
              dashSize: dashSpec.dashSize,
              gapSize: dashSpec.gapSize,
              transparent: true,
              opacity: isDimmed ? 0.08 : isHighlighted || isFocusMode ? 0.78 : 0.34,
            })
          : new THREE.LineBasicMaterial({
              color: colorHex,
              transparent: true,
              opacity: isDimmed ? 0.08 : isHighlighted || isFocusMode ? 0.78 : 0.34,
            });
        const line = new THREE.Line(lineGeo, lineMat);
        if (dashSpec) line.computeLineDistances();
        dynamicGroup.add(line);

        // Lightweight click/hover target proxy only when not heavily dimmed
        if (!isDimmed) {
          const hitTubeGeo = new THREE.TubeGeometry(curve, 12, 0.22, 4, false);
          const hitTube = new THREE.Mesh(hitTubeGeo, hitMat);
          hitTube.userData.edgeId = edge.id;
          dynamicGroup.add(hitTube);
          edgeHits.push(hitTube);
        }
      }

      // Directional arrowhead cone positioned at t = 0.78 along the relationship curve
      if (!isDimmed) {
        const tipPoint = curve.getPoint(0.78);
        curve.getTangent(0.78, _tangentVec).normalize();
        _quat.setFromUnitVectors(_upVec, _tangentVec);
        const arrowMat = new THREE.MeshBasicMaterial({
          color:
            isPathEdge || isInspected
              ? TOKENS.color.accentText
              : isHighlighted || isFocusMode
                ? colorHex
                : TOKENS.color.edgeActive,
          transparent: true,
          opacity: isPathEdge || isInspected ? 1 : 0.85,
        });
        const arrow = new THREE.Mesh(coneGeo, arrowMat);
        arrow.position.copy(tipPoint);
        arrow.quaternion.copy(_quat);
        dynamicGroup.add(arrow);
      }
    }

    pickablesRef.current = pickables;
    edgeHitTargetsRef.current = edgeHits;
    labelElementsRef.current = labels;

    requestRenderRef.current();
  }, [
    activeLayout,
    activeDomainSet,
    activeNodeIdSet,
    activeEdges,
    isFocusMode,
    selectedNodeId,
    hoveredNodeId,
    hoveredEdgeId,
    inspectedEdgeId,
    pathNodeIdSet,
    pathStartId,
    pathTargetId,
    pathEdgeMap,
    hasActivePath,
    neighbors,
    degreeMap,
    nodeById,
  ]);

  // Separate camera state when toggling between Atlas and Focus exploration inside Spatial view
  useEffect(() => {
    if (prevIsFocusModeRef.current === isFocusMode) return;
    const prev = prevIsFocusModeRef.current;
    prevIsFocusModeRef.current = isFocusMode;

    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (camera && controls) {
      const current: SpatialCameraState = {
        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
      };
      if (!prev && isFocusMode) {
        atlasCameraRef.current = current;
      } else if (prev && !isFocusMode) {
        focusCameraRef.current = current;
      }
    }

    if (isFocusMode) {
      const dist = Math.max(24, Math.min(58, activeLayout.bounds.radius * 2.2));
      startCameraTransition(computeFrameCameraForNode({ x: 0, y: 7.5, z: 0 }, dist, 0.35, 0.45));
    } else {
      startCameraTransition(atlasCameraRef.current);
    }
  }, [isFocusMode, activeLayout.bounds.radius, startCameraTransition]);

  // Frame node when search result or sidebar click requests focus
  useEffect(() => {
    if (!focusRequest) return;
    const item = activeLayout.nodeMap.get(focusRequest.nodeId);
    if (!item) return;
    startCameraTransition(computeFrameCameraForNode(item.position, 19, 0.52, 0.4));
  }, [focusRequest, activeLayout.nodeMap, startCameraTransition]);

  // Explicit Frame Selected (F)
  useEffect(() => {
    if (frameSelectedNonce === 0) return;
    if (selectedNodeId) {
      const item = activeLayout.nodeMap.get(selectedNodeId);
      if (item) {
        startCameraTransition(computeFrameCameraForNode(item.position, 19, 0.52, 0.4));
        return;
      }
    }
    startCameraTransition(
      isFocusMode
        ? computeFrameCameraForNode({ x: 0, y: 7.5, z: 0 }, 30, 0.35, 0.45)
        : DEFAULT_SPATIAL_CAMERA,
    );
  }, [frameSelectedNonce, selectedNodeId, activeLayout.nodeMap, isFocusMode, startCameraTransition]);

  // Explicit Reset Camera (R)
  useEffect(() => {
    if (resetCameraNonce === 0) return;
    startCameraTransition(
      isFocusMode
        ? computeFrameCameraForNode({ x: 0, y: 7.5, z: 0 }, 30, 0.35, 0.45)
        : DEFAULT_SPATIAL_CAMERA,
    );
  }, [resetCameraNonce, isFocusMode, startCameraTransition]);

  // Refresh projected labels immediately when label visibility toggles
  useEffect(() => {
    requestRenderRef.current();
  }, [showLabels]);

  const handleFrameSelected = useCallback(() => {
    if (selectedNodeId) {
      const item = activeLayout.nodeMap.get(selectedNodeId);
      if (item) {
        startCameraTransition(computeFrameCameraForNode(item.position, 19, 0.52, 0.4));
        return;
      }
    }
    startCameraTransition(
      isFocusMode
        ? computeFrameCameraForNode({ x: 0, y: 7.5, z: 0 }, 30, 0.35, 0.45)
        : DEFAULT_SPATIAL_CAMERA,
    );
  }, [selectedNodeId, activeLayout.nodeMap, isFocusMode, startCameraTransition]);

  const handleResetCamera = useCallback(() => {
    startCameraTransition(
      isFocusMode
        ? computeFrameCameraForNode({ x: 0, y: 7.5, z: 0 }, 30, 0.35, 0.45)
        : DEFAULT_SPATIAL_CAMERA,
    );
  }, [isFocusMode, startCameraTransition]);

  const inspectedEdge = useMemo(
    () => (inspectedEdgeId ? activeEdges.find((e) => e.id === inspectedEdgeId) ?? null : null),
    [activeEdges, inspectedEdgeId],
  );
  const inspectedSource = inspectedEdge ? nodeById.get(inspectedEdge.source) : undefined;
  const inspectedTarget = inspectedEdge ? nodeById.get(inspectedEdge.target) : undefined;

  if (webglError) {
    return (
      <SpatialFallback
        reason={webglError}
        selectedNodeName={selectedNodeId ? nodeById.get(selectedNodeId)?.name : null}
        onReturnToAtlas={onReturnToAtlas}
      />
    );
  }

  const selectedFocusItem = selectedNodeId
    ? activeLayout.nodeMap.get(selectedNodeId)
    : undefined;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#090b0e] select-none"
      aria-label="3D spatial technology map"
    >
      {/* Isolated WebGL canvas mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Projected crisp HTML label layer (updated directly via DOM refs — zero setState per frame) */}
      <div
        ref={labelLayerRef}
        className="absolute inset-0 pointer-events-none overflow-hidden z-10"
        aria-hidden="true"
      />

      {/* Focused exploration banner in Spatial view */}
      {isFocusMode && focusSubgraph.anchor && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3 py-1.5 bg-[#12161e]/95 border border-[#be123c]/60 rounded-[2px] max-w-[92%]"
          role="region"
          aria-label="Spatial focused exploration mode"
        >
          <span className="text-[11.5px] font-medium text-[#f0f3f7] truncate">
            Focus: {focusSubgraph.anchor.name}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-[#8d98a8] tabular-nums whitespace-nowrap">
            {focusSubgraph.nodes.length} nodes · {focusSubgraph.edges.length} links
          </span>
          {selectedFocusItem && !selectedFocusItem.isFocusAnchor && (
            selectedFocusItem.isFocusExpanded ? (
              <button
                type="button"
                onClick={() => onCollapseFocusNode(selectedFocusItem.node.id)}
                className="px-2 py-0.5 text-[10.5px] font-mono text-[#fda4af] bg-[#1e1218] hover:bg-[#be123c] hover:text-white border border-[#5a2936] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                Collapse
              </button>
            ) : (selectedFocusItem.hiddenEdgeCount ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() => onExpandFocusNode(selectedFocusItem.node.id)}
                className="px-2 py-0.5 text-[10.5px] font-mono text-[#d5dce6] bg-[#161d27] hover:bg-[#be123c] hover:text-white border border-[#323d4e] rounded-[2px] cursor-pointer whitespace-nowrap"
              >
                Expand +{selectedFocusItem.hiddenEdgeCount}
              </button>
            ) : null
          )}
          <button
            type="button"
            onClick={onExitFocusMode}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#fda4af] hover:text-white bg-[#241219] hover:bg-[#be123c] border border-[#5a2936] rounded-[2px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Full scene</span>
          </button>
        </div>
      )}

      {/* Inspected edge readout card (no backdrop-blur over WebGL) */}
      {inspectedEdge && inspectedSource && inspectedTarget && (
        <div
          className="absolute bottom-14 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-24px)] max-w-md px-3.5 py-2.5 bg-[#11151d]/95 border border-[#323d4e] rounded-[2px]"
          role="region"
          aria-label="Selected relationship details"
        >
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="text-[11.5px] text-[#f0f3f7] font-medium leading-snug">
              <span>{inspectedSource.name}</span>
              <span className="mx-1.5 font-mono text-[10.5px] text-[#fda4af]">
                → {RELATIONSHIPS[inspectedEdge.type].label} →
              </span>
              <span>{inspectedTarget.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setInspectedEdgeId(null)}
              aria-label="Dismiss relationship readout"
              className="text-[#7f8a9a] hover:text-[#e6eaf0] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-[#a8b2c0] mb-1.5">
            {inspectedEdge.explanation}
          </p>
          {inspectedSource.sources[0] && (
            <a
              href={inspectedSource.sources[0].url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10.5px] text-[#fda4af] hover:underline"
            >
              <span>Source: {inspectedSource.sources[0].label}</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      )}

      {/* Unified compact bottom camera control dock (zero side-panel clutter, solid surface) */}
      <div
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center bg-[#10141a]/95 border border-[#232a35] rounded-[2px] divide-x divide-[#232a35]"
        role="toolbar"
        aria-label="Spatial camera controls"
      >
        <button
          type="button"
          onClick={handleFrameSelected}
          className="h-9 sm:h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer whitespace-nowrap"
          title="Frame selected technology (F)"
          aria-label="Frame selected technology"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Frame</span>
        </button>
        <button
          type="button"
          onClick={handleResetCamera}
          className="h-9 sm:h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029] transition-colors cursor-pointer whitespace-nowrap"
          title="Reset camera (R)"
          aria-label="Reset camera"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          aria-pressed={showLabels}
          className={`h-9 sm:h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            showLabels
              ? 'bg-[#211118] text-[#fb7185]'
              : 'text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029]'
          }`}
          title="Toggle spatial labels"
          aria-label="Toggle spatial labels"
        >
          <Tag className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Labels</span>
        </button>
        <button
          type="button"
          onClick={onToggleFocusMode}
          aria-pressed={isFocusMode}
          className={`h-9 sm:h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            isFocusMode
              ? 'bg-[#be123c] text-white'
              : 'text-[#b0b9c6] hover:text-[#e6eaf0] hover:bg-[#1a2029]'
          }`}
          title="Toggle focused exploration mode (E)"
          aria-label="Toggle focused exploration mode"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Focus</span>
        </button>
        <button
          type="button"
          onClick={onReturnToAtlas}
          className="h-9 sm:h-8 px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[#d5dce6] hover:text-white hover:bg-[#1a2029] transition-colors cursor-pointer whitespace-nowrap"
          title="Return to 2D Atlas view (V)"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Atlas</span>
        </button>
      </div>
    </div>
  );
}
