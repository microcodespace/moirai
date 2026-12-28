'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LocateFixed, RotateCcw } from 'lucide-react';
import { DOMAINS, RELATIONSHIPS, computeDampingAlpha, detectWebGLSupport } from '@/lib/graph';
import { queryPrefersReducedMotion } from '@/lib/design-tokens';
import type {
  CameraProjection,
  RelationshipAnalysis,
  RelationshipLayoutEdge,
  RelationshipLayoutResult,
  RelationshipMode,
  RelationshipRecord,
} from '@/lib/relationship';
import { RelationshipLegend } from './RelationshipLegend';

export interface RelationshipSpatialSceneProps {
  layout: RelationshipLayoutResult;
  analysis: RelationshipAnalysis;
  mode: RelationshipMode;
  projection: CameraProjection;
  showContextLayer: boolean;
  selectedEdgeId: string | null;
  focusedNodeId: string | null;
  focusRequestNonce: number;
  resetCameraNonce: number;
  onSelectEdge: (record: RelationshipRecord | null) => void;
  onSelectNode: (nodeId: string) => void;
  onFallbackTo2D: (reason: string) => void;
}

const CYAN_PRIMARY = '#56b6c2';
const CYAN_BRIGHT = '#89d6df';
const CYAN_SECONDARY = '#3e9aa6';
const AMBER_PRIMARY = '#d99b38';
const AMBER_BRIGHT = '#e8b35a';
const SLATE_CONTEXT = '#2c3645';
const BG_OBSIDIAN = '#07090d';

const DEFAULT_CAM_POS = new THREE.Vector3(0, 17, 42);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 2, 0);

// Module-scope reusable scratch objects (zero per-frame GC allocation)
const _projVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tangentVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _dummyMatrix = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3(1, 1, 1);

const DASH_MAP: Record<string, { dashSize: number; gapSize: number } | null> = {
  depends: null,
  implements: null,
  layered: { dashSize: 0.9, gapSize: 0.42 },
  bidirectional: { dashSize: 1.15, gapSize: 0.38 },
  hierarchical: { dashSize: 1.45, gapSize: 0.45 },
  alternative: { dashSize: 0.55, gapSize: 0.55 },
  standard: { dashSize: 1.25, gapSize: 0.35 },
};

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.InstancedMesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.LineSegments
    ) {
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

function buildCurve(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  parallelOffset: number,
  category: RelationshipLayoutEdge['category'],
): THREE.QuadraticBezierCurve3 {
  const start = new THREE.Vector3(from.x, from.y + 0.15, from.z);
  const end = new THREE.Vector3(to.x, to.y + 0.15, to.z);
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const dist = start.distanceTo(end);

  const archBase =
    category === 'context'
      ? Math.min(2.2, dist * 0.05)
      : Math.min(6.4, Math.max(1.5, dist * 0.15));
  mid.y += archBase;

  if (parallelOffset !== 0) {
    const perp = new THREE.Vector3().subVectors(end, start);
    perp.set(-perp.z, 0, perp.x);
    if (perp.lengthSq() > 0.001) {
      perp.normalize().multiplyScalar(parallelOffset * 2.4);
      mid.add(perp);
    }
  }

  return new THREE.QuadraticBezierCurve3(start, mid, end);
}

function syncOrthoFrustum(
  orthoCam: THREE.OrthographicCamera,
  distance: number,
  width: number,
  height: number,
): void {
  const aspect = Math.max(0.1, width / Math.max(1, height));
  const halfHeight = Math.max(6, distance * Math.tan(THREE.MathUtils.degToRad(40) / 2));
  orthoCam.left = -halfHeight * aspect;
  orthoCam.right = halfHeight * aspect;
  orthoCam.top = halfHeight;
  orthoCam.bottom = -halfHeight;
  orthoCam.updateProjectionMatrix();
}

export function RelationshipSpatialScene({
  layout,
  analysis,
  mode,
  projection,
  showContextLayer,
  selectedEdgeId,
  focusedNodeId,
  focusRequestNonce,
  resetCameraNonce,
  onSelectEdge,
  onSelectNode,
  onFallbackTo2D,
}: RelationshipSpatialSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  // Imperative Three.js refs kept isolated from React re-renders
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const perspCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCamRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const pulseMeshRef = useRef<THREE.Mesh | null>(null);
  const pulseCurveRef = useRef<THREE.QuadraticBezierCurve3 | null>(null);
  const isSoftwareGlRef = useRef(false);
  const requestRenderRef = useRef<() => void>(() => {});
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const edgeHitsRef = useRef<THREE.Object3D[]>([]);
  const recordByIdRef = useRef<Map<string, RelationshipRecord>>(new Map());
  const labelItemsRef = useRef<
    Array<{
      el: HTMLElement;
      position: THREE.Vector3;
      priority: number;
      id: string;
      isEndpoint: boolean;
    }>
  >([]);
  const transitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  // Latest callback refs
  const onSelectEdgeRef = useRef(onSelectEdge);
  const onSelectNodeRef = useRef(onSelectNode);
  const onFallbackTo2DRef = useRef(onFallbackTo2D);
  const projectionRef = useRef<CameraProjection>(projection);
  const hoveredNodeIdRef = useRef<string | null>(hoveredNodeId);
  const focusedNodeIdRef = useRef<string | null>(focusedNodeId);

  useEffect(() => {
    onSelectEdgeRef.current = onSelectEdge;
    onSelectNodeRef.current = onSelectNode;
    onFallbackTo2DRef.current = onFallbackTo2D;
    hoveredNodeIdRef.current = hoveredNodeId;
    focusedNodeIdRef.current = focusedNodeId;
  });

  const startTransition = useCallback((pos: THREE.Vector3, target: THREE.Vector3) => {
    const cam = activeCamRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;

    if (queryPrefersReducedMotion() || isSoftwareGlRef.current) {
      transitionRef.current.active = false;
      cam.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      requestRenderRef.current();
      return;
    }

    transitionRef.current.position.copy(pos);
    transitionRef.current.target.copy(target);
    transitionRef.current.active = true;
    requestRenderRef.current();
  }, []);

  // Initialize Three.js WebGL renderer once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const support = detectWebGLSupport();
    if (!support.supported) {
      queueMicrotask(() => {
        onFallbackTo2DRef.current(
          support.reason || 'WebGL is unavailable; switched to 2D diagram.',
        );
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
        onFallbackTo2DRef.current('WebGL initialization failed; switched to 2D diagram.');
      });
      return;
    }

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(support.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_OBSIDIAN);
    scene.fog = new THREE.FogExp2(BG_OBSIDIAN, 0.0082);
    sceneRef.current = scene;

    // Restrained neutral studio environment for physically plausible metallic reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const perspCam = new THREE.PerspectiveCamera(40, width / height, 0.4, 300);
    perspCam.position.copy(DEFAULT_CAM_POS);
    perspCamRef.current = perspCam;

    const orthoCam = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.4, 300);
    orthoCam.position.copy(DEFAULT_CAM_POS);
    syncOrthoFrustum(orthoCam, DEFAULT_CAM_POS.distanceTo(DEFAULT_CAM_TARGET), width, height);
    orthoCamRef.current = orthoCam;

    const initialCam = projectionRef.current === 'orthographic' ? orthoCam : perspCam;
    activeCamRef.current = initialCam;

    const controls = new OrbitControls(initialCam, renderer.domElement);
    controls.target.copy(DEFAULT_CAM_TARGET);
    const reduced = queryPrefersReducedMotion();
    controls.enableDamping = !support.isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.minDistance = 8;
    controls.maxDistance = 120;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    // Subtle scientific instrument lighting rig (no neon bloom)
    const hemi = new THREE.HemisphereLight('#8ca4c2', '#10141c', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#f2eae0', 1.4);
    keyLight.position.set(28, 44, 34);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7ea2be', 0.7);
    rimLight.position.set(-34, 24, -36);
    scene.add(rimLight);

    // Thin technical floor grid
    const grid = new THREE.GridHelper(92, 23, '#1e2734', '#111722');
    grid.position.y = -0.35;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.65;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.65;
    }
    scene.add(grid);

    // Hairline central baseline connecting Layer 01 instrument axis
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-22, -0.32, 0),
      new THREE.Vector3(22, -0.32, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: '#233242',
      transparent: true,
      opacity: 0.7,
    });
    scene.add(new THREE.Line(axisGeo, axisMat));

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Single subtle directional pulse bead exclusively on the active selected connection
    const pulseGeo = new THREE.SphereGeometry(0.24, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: CYAN_BRIGHT,
      transparent: true,
      opacity: 0.95,
    });
    const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    pulseMesh.visible = false;
    scene.add(pulseMesh);
    pulseMeshRef.current = pulseMesh;

    // Direct DOM projected HTML labels (zero per-frame React re-renders)
    const updateLabels = () => {
      const container = containerRef.current;
      const cam = activeCamRef.current;
      if (!container || !cam) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      const sorted = [...labelItemsRef.current].sort((a, b) => b.priority - a.priority);
      const occupied: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const hovId = hoveredNodeIdRef.current;
      const focId = focusedNodeIdRef.current;

      for (const item of sorted) {
        const el = item.el;
        _projVec.copy(item.position).project(cam);
        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;

        if (sx < 14 || sx > w - 14 || sy < 24 || sy > h - 24) {
          el.style.opacity = '0';
          continue;
        }

        const estW = item.isEndpoint ? 148 : 122;
        const estH = 26;
        const rect = {
          x1: sx - estW / 2,
          y1: sy - estH / 2,
          x2: sx + estW / 2,
          y2: sy + estH / 2,
        };

        const mustShow = item.isEndpoint || item.id === hovId || item.id === focId;
        if (!mustShow) {
          const hits = occupied.some(
            (r) =>
              rect.x1 < r.x2 && rect.x2 > r.x1 && rect.y1 < r.y2 && rect.y2 > r.y1,
          );
          if (hits) {
            el.style.opacity = '0';
            continue;
          }
        }
        occupied.push(rect);
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
      }
    };

    // On-demand render scheduler with software-WebGL fence pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTickMs = performance.now();
    let pulsePhase = 0;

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
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const requestRender = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const cam = activeCamRef.current;
        if (!cam) {
          renderBusy = false;
          return;
        }

        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTickMs) / 1000);
        lastTickMs = now;
        let needsFollowup = false;

        if (transitionRef.current.active) {
          const alpha = computeDampingAlpha(dt, 7.5, queryPrefersReducedMotion());
          cam.position.lerp(transitionRef.current.position, alpha);
          controls.target.lerp(transitionRef.current.target, alpha);
          if (
            cam.position.distanceTo(transitionRef.current.position) < 0.08 &&
            controls.target.distanceTo(transitionRef.current.target) < 0.08
          ) {
            cam.position.copy(transitionRef.current.position);
            controls.target.copy(transitionRef.current.target);
            transitionRef.current.active = false;
          } else {
            needsFollowup = true;
          }
        }

        if (cam instanceof THREE.OrthographicCamera) {
          syncOrthoFrustum(
            cam,
            cam.position.distanceTo(controls.target),
            mount.clientWidth,
            mount.clientHeight,
          );
        }

        const dampingChanged = controls.update();
        if (dampingChanged && !transitionRef.current.active) {
          needsFollowup = true;
        }

        // Single restrained directional pulse strictly on the active selected connection
        const pulseCurve = pulseCurveRef.current;
        const allowPulse = Boolean(pulseCurve) && !queryPrefersReducedMotion() && !support.isSoftwareGl;
        if (allowPulse && pulseCurve) {
          pulsePhase = (pulsePhase + dt * 0.42) % 1;
          pulseMesh.position.copy(pulseCurve.getPoint(pulsePhase));
          pulseMesh.visible = true;
          needsFollowup = true;
        } else {
          pulseMesh.visible = false;
        }

        renderer.render(scene, cam);
        updateLabels();

        const done = () => {
          renderBusy = false;
          if ((renderDirty || needsFollowup) && !disposed) {
            requestRender();
          }
        };

        if (support.isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    const onControlStart = () => {
      transitionRef.current.active = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      onFallbackTo2DRef.current('WebGL graphics context was lost; showing 2D diagram.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Raycasting pointer selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let lastMoveCheck = 0;

    const setPointer = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (event: PointerEvent) => {
      downPos = { x: event.clientX, y: event.clientY };
    };

    const onPointerUp = (event: PointerEvent) => {
      const moved = Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y);
      if (moved > 6) return;
      const cam = activeCamRef.current;
      if (!cam) return;

      setPointer(event);
      raycaster.setFromCamera(pointer, cam);

      const nodeHits = raycaster.intersectObjects(pickablesRef.current, false);
      if (nodeHits.length > 0) {
        const nodeId = nodeHits[0].object.userData.nodeId as string | undefined;
        if (nodeId) {
          onSelectNodeRef.current(nodeId);
          return;
        }
      }

      const edgeHits = raycaster.intersectObjects(edgeHitsRef.current, false);
      if (edgeHits.length > 0) {
        const edgeId = edgeHits[0].object.userData.edgeId as string | undefined;
        const record = edgeId ? recordByIdRef.current.get(edgeId) : undefined;
        if (record) {
          onSelectEdgeRef.current(record);
          return;
        }
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 45) return;
      lastMoveCheck = now;
      const cam = activeCamRef.current;
      if (!cam) return;

      setPointer(event);
      raycaster.setFromCamera(pointer, cam);

      const nodeHits = raycaster.intersectObjects(pickablesRef.current, false);
      if (nodeHits.length > 0) {
        const nodeId = nodeHits[0].object.userData.nodeId as string | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredNodeId((prev) => (prev === (nodeId ?? null) ? prev : (nodeId ?? null)));
        setHoveredEdgeId((prev) => (prev === null ? prev : null));
        return;
      }

      const edgeHits = raycaster.intersectObjects(edgeHitsRef.current, false);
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

    const onVisibility = () => {
      if (document.visibilityState === 'visible') requestRender();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        perspCam.aspect = w / h;
        perspCam.updateProjectionMatrix();
        syncOrthoFrustum(orthoCam, orthoCam.position.distanceTo(controls.target), w, h);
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
      document.removeEventListener('visibilitychange', onVisibility);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      disposeObjectTree(dynamicGroup);
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
      else grid.material.dispose();
      axisGeo.dispose();
      axisMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      perspCamRef.current = null;
      orthoCamRef.current = null;
      activeCamRef.current = null;
      controlsRef.current = null;
      dynamicGroupRef.current = null;
      pulseMeshRef.current = null;
    };
  }, []);

  // Synchronize Perspective / Orthographic camera toggle seamlessly
  useEffect(() => {
    projectionRef.current = projection;
    const persp = perspCamRef.current;
    const ortho = orthoCamRef.current;
    const controls = controlsRef.current;
    const mount = mountRef.current;
    const current = activeCamRef.current;
    if (!persp || !ortho || !controls || !mount || !current) return;

    const nextCam = projection === 'orthographic' ? ortho : persp;
    if (nextCam === current) return;

    nextCam.position.copy(current.position);
    nextCam.quaternion.copy(current.quaternion);
    if (nextCam instanceof THREE.OrthographicCamera) {
      syncOrthoFrustum(
        nextCam,
        nextCam.position.distanceTo(controls.target),
        mount.clientWidth,
        mount.clientHeight,
      );
    }
    activeCamRef.current = nextCam;
    controls.object = nextCam;
    controls.update();
    requestRenderRef.current();
  }, [projection]);

  // Rebuild 3-layer spatial visualization whenever layout, layer toggle, or selection changes
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const labelLayer = labelLayerRef.current;
    if (!group || !labelLayer) return;

    disposeObjectTree(group);
    group.clear();
    labelLayer.innerHTML = '';

    const pickables: THREE.Object3D[] = [];
    const edgeHits: THREE.Object3D[] = [];
    const recordMap = new Map<string, RelationshipRecord>();
    const labels: typeof labelItemsRef.current = [];
    let selectedPulseCurve: THREE.QuadraticBezierCurve3 | null = null;

    // Shared reusable geometries (disposed cleanly when group is disposed)
    const endPlinthGeo = new THREE.CylinderGeometry(1.75, 2.05, 0.56, 8);
    const endCoreGeo = new THREE.CylinderGeometry(1.08, 1.18, 1.25, 8);
    const endCollarGeo = new THREE.TorusGeometry(1.48, 0.1, 8, 24);
    const endReticleBoxGeo = new THREE.BoxGeometry(3.2, 2.6, 3.2);
    const endReticleGeo = new THREE.EdgesGeometry(endReticleBoxGeo);
    endReticleBoxGeo.dispose();
    const endHitGeo = new THREE.SphereGeometry(2.35, 10, 10);

    const midPlinthGeo = new THREE.CylinderGeometry(0.95, 1.12, 0.36, 6);
    const midCoreGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.78, 6);
    const midCollarGeo = new THREE.TorusGeometry(0.86, 0.065, 6, 18);
    const midHitGeo = new THREE.SphereGeometry(1.35, 8, 8);

    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const coneGeo = new THREE.ConeGeometry(0.24, 0.72, 6);

    const contextNodes: typeof layout.nodes = [];

    for (const item of layout.nodes) {
      if (item.layerGroup === 'context') {
        if (showContextLayer) contextNodes.push(item);
        continue;
      }

      const isEndpointA = item.layerGroup === 'endpointA';
      const isEndpointB = item.layerGroup === 'endpointB';
      const isEndpoint = isEndpointA || isEndpointB;
      const isHovered = hoveredNodeId === item.node.id;
      const isFocused = focusedNodeId === item.node.id;

      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(item.pos3d.x, item.pos3d.y, item.pos3d.z);

      if (isEndpoint) {
        const accentHex = isEndpointA ? CYAN_PRIMARY : CYAN_SECONDARY;

        const plinthMat = new THREE.MeshStandardMaterial({
          color: '#0e171b',
          roughness: 0.72,
          metalness: 0.3,
        });
        const plinth = new THREE.Mesh(endPlinthGeo, plinthMat);
        plinth.position.y = -0.35;
        nodeGroup.add(plinth);

        const coreMat = new THREE.MeshStandardMaterial({
          color: isHovered || isFocused ? '#1d4048' : '#12292f',
          roughness: 0.3,
          metalness: 0.76,
          emissive: accentHex,
          emissiveIntensity: isHovered || isFocused ? 0.35 : 0.16,
        });
        const core = new THREE.Mesh(endCoreGeo, coreMat);
        core.position.y = 0.52;
        nodeGroup.add(core);

        const collarMat = new THREE.MeshStandardMaterial({
          color: isHovered || isFocused ? CYAN_BRIGHT : accentHex,
          emissive: accentHex,
          emissiveIntensity: isHovered || isFocused ? 0.52 : 0.28,
          roughness: 0.26,
          metalness: 0.65,
        });
        const collar = new THREE.Mesh(endCollarGeo, collarMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.04;
        nodeGroup.add(collar);

        // Subtle precision wireframe containment cage for dominant Layer 01 endpoints
        const reticleMat = new THREE.LineBasicMaterial({
          color: isFocused ? CYAN_BRIGHT : '#2f656e',
          transparent: true,
          opacity: isFocused || isHovered ? 0.85 : 0.45,
        });
        const reticle = new THREE.LineSegments(endReticleGeo, reticleMat);
        reticle.position.y = 0.55;
        nodeGroup.add(reticle);

        const hitMesh = new THREE.Mesh(endHitGeo, hitMat);
        hitMesh.userData.nodeId = item.node.id;
        nodeGroup.add(hitMesh);
        pickables.push(hitMesh);
      } else {
        // Layer 02: Intermediate technology node (warm amber)
        const plinthMat = new THREE.MeshStandardMaterial({
          color: '#17130c',
          roughness: 0.75,
          metalness: 0.28,
        });
        const plinth = new THREE.Mesh(midPlinthGeo, plinthMat);
        plinth.position.y = -0.22;
        nodeGroup.add(plinth);

        const coreMat = new THREE.MeshStandardMaterial({
          color: isHovered || isFocused ? '#4b3716' : '#2a2011',
          roughness: 0.34,
          metalness: 0.72,
          emissive: AMBER_PRIMARY,
          emissiveIntensity: isHovered || isFocused ? 0.38 : 0.16,
        });
        const core = new THREE.Mesh(midCoreGeo, coreMat);
        core.position.y = 0.34;
        nodeGroup.add(core);

        const collarMat = new THREE.MeshStandardMaterial({
          color: isHovered || isFocused ? AMBER_BRIGHT : AMBER_PRIMARY,
          emissive: AMBER_PRIMARY,
          emissiveIntensity: isHovered || isFocused ? 0.46 : 0.22,
          roughness: 0.3,
          metalness: 0.6,
        });
        const collar = new THREE.Mesh(midCollarGeo, collarMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.04;
        nodeGroup.add(collar);

        const hitMesh = new THREE.Mesh(midHitGeo, hitMat);
        hitMesh.userData.nodeId = item.node.id;
        nodeGroup.add(hitMesh);
        pickables.push(hitMesh);
      }

      group.add(nodeGroup);

      // Projected HTML label
      const el = document.createElement('div');
      el.className = `absolute top-0 left-0 px-2 py-0.5 rounded-[2px] border whitespace-nowrap font-sans leading-tight transition-opacity duration-150 ${
        isEndpoint
          ? 'bg-[#091519]/95 border-[#3e7d87] text-[#eef6f8] text-[11px] font-semibold'
          : 'bg-[#141009]/95 border-[#63481e] text-[#f0dab0] text-[10px] font-medium'
      }`;
      el.style.pointerEvents = 'none';
      el.style.willChange = 'transform, opacity';

      const prefix = isEndpointA ? 'A · ' : isEndpointB ? 'B · ' : '';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = `${prefix}${item.node.name}`;
      const metaSpan = document.createElement('span');
      metaSpan.className = 'ml-1.5 font-mono text-[9px] text-[#7c8c9f]';
      metaSpan.textContent = `${DOMAINS[item.node.domain].shortLabel} L${item.node.layer}`;
      el.appendChild(nameSpan);
      el.appendChild(metaSpan);
      labelLayer.appendChild(el);

      labels.push({
        el,
        position: new THREE.Vector3(
          item.pos3d.x,
          item.pos3d.y + (isEndpoint ? 2.45 : 1.55),
          item.pos3d.z,
        ),
        priority: isEndpoint ? 100 : isFocused || isHovered ? 90 : 60,
        id: item.node.id,
        isEndpoint,
      });
    }

    // Layer 03: Contextual universe rendered efficiently with a single InstancedMesh
    if (showContextLayer && contextNodes.length > 0) {
      const ctxGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.32, 6);
      const ctxMat = new THREE.MeshStandardMaterial({
        color: SLATE_CONTEXT,
        roughness: 0.78,
        metalness: 0.25,
        transparent: true,
        opacity: 0.48,
      });
      const instanced = new THREE.InstancedMesh(ctxGeo, ctxMat, contextNodes.length);
      contextNodes.forEach((item, idx) => {
        _dummyPos.set(item.pos3d.x, item.pos3d.y, item.pos3d.z);
        _dummyMatrix.compose(_dummyPos, _dummyQuat, _dummyScale);
        instanced.setMatrixAt(idx, _dummyMatrix);
      });
      instanced.instanceMatrix.needsUpdate = true;
      instanced.computeBoundingSphere();
      group.add(instanced);
    }

    // Build relationship edges across all layers
    for (const edge of layout.edges) {
      if (edge.category === 'context' && !showContextLayer) continue;

      const fromNode = layout.nodeMap.get(edge.record.source);
      const toNode = layout.nodeMap.get(edge.record.target);
      if (!fromNode || !toNode) continue;

      recordMap.set(edge.record.id, edge.record);

      const isSelected = selectedEdgeId === edge.record.id;
      const isHovered = hoveredEdgeId === edge.record.id;
      const meta = RELATIONSHIPS[edge.record.type];
      const curve = buildCurve(
        fromNode.pos3d,
        toNode.pos3d,
        edge.parallelOffset,
        edge.category,
      );

      if (isSelected) {
        selectedPulseCurve = curve;
      }

      const colorHex = isSelected
        ? CYAN_BRIGHT
        : isHovered
          ? '#e8edf3'
          : edge.category === 'direct'
            ? CYAN_PRIMARY
            : edge.category === 'active_path'
              ? AMBER_BRIGHT
              : edge.category === 'dependency' || edge.category === 'shared'
                ? AMBER_PRIMARY
                : edge.category === 'alternative'
                  ? '#7d8ca0'
                  : '#2f3a4a';

      if (
        isSelected ||
        isHovered ||
        edge.category === 'direct' ||
        edge.category === 'active_path'
      ) {
        const radius = isSelected ? 0.14 : edge.category === 'direct' ? 0.11 : 0.085;
        const tubeGeo = new THREE.TubeGeometry(curve, 28, radius, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: isSelected ? 0.42 : isHovered ? 0.28 : 0.18,
          roughness: 0.35,
          metalness: 0.5,
          transparent: true,
          opacity: isSelected ? 0.98 : 0.88,
        });
        const tube = new THREE.Mesh(tubeGeo, tubeMat);
        tube.userData.edgeId = edge.record.id;
        group.add(tube);
        edgeHits.push(tube);
      } else {
        const pts = curve.getPoints(20);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const dashSpec = DASH_MAP[meta.renderStyle];
        const lineMat = dashSpec
          ? new THREE.LineDashedMaterial({
              color: colorHex,
              dashSize: dashSpec.dashSize,
              gapSize: dashSpec.gapSize,
              transparent: true,
              opacity: edge.category === 'context' ? 0.16 : 0.72,
            })
          : new THREE.LineBasicMaterial({
              color: colorHex,
              transparent: true,
              opacity: edge.category === 'context' ? 0.16 : 0.72,
            });
        const line = new THREE.Line(lineGeo, lineMat);
        if (dashSpec) line.computeLineDistances();
        group.add(line);

        if (edge.category !== 'context') {
          const hitGeo = new THREE.TubeGeometry(curve, 12, 0.28, 4, false);
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.userData.edgeId = edge.record.id;
          group.add(hitMesh);
          edgeHits.push(hitMesh);
        }
      }

      // Directional arrowhead cone(s) for non-context edges
      if (edge.category !== 'context') {
        const arrowMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isSelected ? 1 : 0.88,
        });

        const endPt = curve.getPoint(0.76);
        curve.getTangent(0.76, _tangentVec).normalize();
        _quat.setFromUnitVectors(_upVec, _tangentVec);
        const arrowEnd = new THREE.Mesh(coneGeo, arrowMat);
        arrowEnd.position.copy(endPt);
        arrowEnd.quaternion.copy(_quat);
        group.add(arrowEnd);

        if (edge.direction === 'bidirectional') {
          const startPt = curve.getPoint(0.24);
          curve.getTangent(0.24, _tangentVec).negate().normalize();
          _quat.setFromUnitVectors(_upVec, _tangentVec);
          const arrowStart = new THREE.Mesh(coneGeo, arrowMat);
          arrowStart.position.copy(startPt);
          arrowStart.quaternion.copy(_quat);
          group.add(arrowStart);
        }
      }
    }

    pickablesRef.current = pickables;
    edgeHitsRef.current = edgeHits;
    recordByIdRef.current = recordMap;
    labelItemsRef.current = labels;
    pulseCurveRef.current = selectedPulseCurve;

    requestRenderRef.current();
  }, [layout, showContextLayer, selectedEdgeId, hoveredNodeId, hoveredEdgeId, focusedNodeId]);

  // Camera framing when focused node requested
  useEffect(() => {
    if (focusRequestNonce === 0 || !focusedNodeId) return;
    const item = layout.nodeMap.get(focusedNodeId);
    if (!item) return;
    const target = new THREE.Vector3(item.pos3d.x, item.pos3d.y + 0.5, item.pos3d.z);
    const pos = new THREE.Vector3(item.pos3d.x, item.pos3d.y + 8.5, item.pos3d.z + 18);
    startTransition(pos, target);
  }, [focusRequestNonce, focusedNodeId, layout.nodeMap, startTransition]);

  // Explicit reset camera
  useEffect(() => {
    if (resetCameraNonce === 0) return;
    startTransition(DEFAULT_CAM_POS.clone(), DEFAULT_CAM_TARGET.clone());
  }, [resetCameraNonce, startTransition]);

  const handleFitEndpoints = useCallback(() => {
    startTransition(DEFAULT_CAM_POS.clone(), DEFAULT_CAM_TARGET.clone());
  }, [startTransition]);

  const handleFocusSelected = useCallback(() => {
    if (!focusedNodeId) {
      handleFitEndpoints();
      return;
    }
    const item = layout.nodeMap.get(focusedNodeId);
    if (!item) {
      handleFitEndpoints();
      return;
    }
    startTransition(
      new THREE.Vector3(item.pos3d.x, item.pos3d.y + 8.5, item.pos3d.z + 18),
      new THREE.Vector3(item.pos3d.x, item.pos3d.y + 0.5, item.pos3d.z),
    );
  }, [focusedNodeId, layout.nodeMap, handleFitEndpoints, startTransition]);

  const isEmptyState =
    analysis.status === 'none' &&
    mode !== 'shared' &&
    mode !== 'dependencies' &&
    mode !== 'alternatives' &&
    mode !== 'universe';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#07090d] overflow-hidden"
      role="region"
      aria-label="3D spatial relationship explorer"
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Direct-DOM projected HTML label layer */}
      <div
        ref={labelLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        aria-hidden="true"
      />

      {/* Compact camera controls (zero backdrop-blur over WebGL) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-0.5 p-0.5 bg-[#0c1016] border border-[#242c38] rounded-[2px]">
        <button
          type="button"
          onClick={handleFocusSelected}
          aria-label="Focus selected node"
          title="Focus active node"
          className="h-7 px-2 flex items-center gap-1 text-[10.5px] text-[#b8c4d1] hover:text-[#e8edf3] hover:bg-[#161d26] rounded-[1px] cursor-pointer"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Focus</span>
        </button>
        <button
          type="button"
          onClick={handleFitEndpoints}
          aria-label="Reset camera"
          title="Reset camera view"
          className="h-7 px-2 flex items-center gap-1 text-[10.5px] text-[#b8c4d1] hover:text-[#e8edf3] hover:bg-[#161d26] rounded-[1px] border-l border-[#1f2633] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">Fit</span>
        </button>
      </div>

      {/* Honest empty state when no documented relationship exists */}
      {isEmptyState && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="max-w-sm px-4 py-3 bg-[#0c1016] border border-[#2a3442] rounded-[2px] text-center">
            <p className="text-[12.5px] font-medium text-[#e8edf3] mb-1">
              {analysis.message}
            </p>
            <p className="text-[11px] text-[#8392a5] leading-relaxed">
              No synthetic or inferred edge was added. Inspect nearby documented peers or switch to
              Shared context.
            </p>
          </div>
        </div>
      )}

      {/* Collapsible semantic legend */}
      <div className="absolute bottom-3 left-3 z-20">
        <RelationshipLegend />
      </div>
    </div>
  );
}
