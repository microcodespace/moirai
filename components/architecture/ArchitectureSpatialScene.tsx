'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LocateFixed, RotateCcw } from 'lucide-react';
import { computeDampingAlpha, detectWebGLSupport } from '@/lib/graph';
import { queryPrefersReducedMotion } from '@/lib/design-tokens';
import type {
  ArchitectureLayoutResult,
  ArchitectureModel,
  ArchitectureViewMode,
} from '@/lib/architecture';

export interface ArchitectureSpatialSceneProps {
  model: ArchitectureModel;
  layout: ArchitectureLayoutResult;
  viewMode: ArchitectureViewMode;
  selectedComponentId: string | null;
  highlightedComponentIds: Set<string>;
  highlightedConnectionIds: Set<string>;
  focusRequestNonce: number;
  resetCameraNonce: number;
  onSelectComponent: (componentId: string) => void;
  onDrillIntoComponent: (componentId: string) => void;
  onFallbackTo2D: (reason: string) => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(14, 13.5, 19);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 4.2, 0);

const _projVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tangentVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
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

export function ArchitectureSpatialScene({
  model,
  layout,
  viewMode,
  selectedComponentId,
  highlightedComponentIds,
  highlightedConnectionIds,
  focusRequestNonce,
  resetCameraNonce,
  onSelectComponent,
  onDrillIntoComponent,
  onFallbackTo2D,
}: ArchitectureSpatialSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);

  const [hoveredCompId, setHoveredCompId] = useState<string | null>(null);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const requestRenderRef = useRef<() => void>(() => {});
  const isSoftwareGlRef = useRef(false);
  const labelsRef = useRef<
    Array<{
      el: HTMLElement;
      position: THREE.Vector3;
      priority: number;
      isLayer?: boolean;
      id: string;
    }>
  >([]);
  const transitionRef = useRef({
    active: false,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  const onSelectRef = useRef(onSelectComponent);
  const onDrillRef = useRef(onDrillIntoComponent);
  const onFallbackRef = useRef(onFallbackTo2D);
  const selectedIdRef = useRef(selectedComponentId);
  const hoveredIdRef = useRef(hoveredCompId);
  const childIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onSelectRef.current = onSelectComponent;
    onDrillRef.current = onDrillIntoComponent;
    onFallbackRef.current = onFallbackTo2D;
    selectedIdRef.current = selectedComponentId;
    hoveredIdRef.current = hoveredCompId;
    childIdsRef.current = new Set(
      layout.components.filter((c) => c.hasChildren).map((c) => c.component.id),
    );
  });

  const computeOverviewTarget = useCallback(() => {
    if (layout.layers.length === 0) return DEFAULT_CAM_TARGET.clone();
    const minY = layout.layers[0].y;
    const maxY = layout.layers[layout.layers.length - 1].y;
    return new THREE.Vector3(0, (minY + maxY) / 2, 0);
  }, [layout.layers]);

  const computeOverviewCamera = useCallback(() => {
    const target = computeOverviewTarget();
    const spanY =
      layout.layers.length > 1
        ? layout.layers[layout.layers.length - 1].y - layout.layers[0].y
        : 4;
    const dist = Math.max(15, 13 + spanY * 0.9);
    return {
      pos: new THREE.Vector3(dist * 0.72, target.y + dist * 0.44, dist * 0.96),
      target,
    };
  }, [computeOverviewTarget, layout.layers]);

  const startTransition = useCallback((pos: THREE.Vector3, target: THREE.Vector3) => {
    const cam = cameraRef.current;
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
        onFallbackRef.current(
          support.reason || 'WebGL is unavailable; switched to 2D architecture diagram.',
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
        onFallbackRef.current('WebGL initialization failed; switched to 2D architecture diagram.');
      });
      return;
    }

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(support.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-hidden', 'true');

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#080b10');
    scene.fog = new THREE.FogExp2('#080b10', 0.011);

    // Restrained neutral studio environment for physically plausible metallic response
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.3, 220);
    camera.position.copy(DEFAULT_CAM_POS);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_CAM_TARGET);
    const reduced = queryPrefersReducedMotion();
    controls.enableDamping = !support.isSoftwareGl && !reduced;
    controls.dampingFactor = 0.07;
    controls.minDistance = 6;
    controls.maxDistance = 65;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();
    controlsRef.current = controls;

    // Calm studio lighting rig
    const hemi = new THREE.HemisphereLight('#90a7c4', '#10141c', 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#f4ece2', 1.45);
    keyLight.position.set(18, 28, 20);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#86a6c7', 0.65);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    // Ground technical reference grid
    const grid = new THREE.GridHelper(44, 22, '#1d2633', '#121822');
    grid.position.y = -0.65;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.55;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.55;
    }
    scene.add(grid);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Direct DOM projected labels (zero per-frame React state churn)
    const updateLabels = () => {
      const container = containerRef.current;
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      const sorted = [...labelsRef.current].sort((a, b) => b.priority - a.priority);
      const occupied: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const selId = selectedIdRef.current;
      const hovId = hoveredIdRef.current;

      for (const item of sorted) {
        const el = item.el;
        _projVec.copy(item.position).project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;

        if (sx < 12 || sx > w - 12 || sy < 20 || sy > h - 20) {
          el.style.opacity = '0';
          continue;
        }

        const estW = item.isLayer ? 96 : 126;
        const estH = 22;
        const rect = {
          x1: sx - estW / 2,
          y1: sy - estH / 2,
          x2: sx + estW / 2,
          y2: sy + estH / 2,
        };

        const mustShow = item.isLayer || item.id === selId || item.id === hovId;
        if (!mustShow) {
          const hits = occupied.some(
            (r) => rect.x1 < r.x2 && rect.x2 > r.x1 && rect.y1 < r.y2 && rect.y2 > r.y1,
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

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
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

        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTickMs) / 1000);
        lastTickMs = now;
        let needsFollowup = false;

        if (transitionRef.current.active) {
          const alpha = computeDampingAlpha(dt, 7.5, queryPrefersReducedMotion());
          camera.position.lerp(transitionRef.current.position, alpha);
          controls.target.lerp(transitionRef.current.target, alpha);
          if (
            camera.position.distanceTo(transitionRef.current.position) < 0.05 &&
            controls.target.distanceTo(transitionRef.current.target) < 0.05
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
      onFallbackRef.current('WebGL graphics context lost; displaying 2D diagram.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let lastMoveCheck = 0;

    const updatePointer = (event: PointerEvent) => {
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
      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as string | undefined;
        if (compId) {
          onSelectRef.current(compId);
        }
      }
    };

    const onDoubleClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as string | undefined;
        if (compId && childIdsRef.current.has(compId)) {
          onDrillRef.current(compId);
        }
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 45) return;
      lastMoveCheck = now;
      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as string | undefined;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredCompId((prev) => (prev === (compId ?? null) ? prev : (compId ?? null)));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredCompId((prev) => (prev === null ? prev : null));
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') requestRender();
    };
    document.addEventListener('visibilitychange', onVisibility);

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
      document.removeEventListener('visibilitychange', onVisibility);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      disposeObjectTree(dynamicGroup);
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
      else grid.material.dispose();
      envTex.dispose();
      renderer.dispose();
      rendererRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      dynamicGroupRef.current = null;
    };
  }, []);

  // Build layered hardware slabs or logical software boundary planes whenever model/layout/selection updates
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const labelLayer = labelLayerRef.current;
    if (!group || !labelLayer) return;

    disposeObjectTree(group);
    group.clear();
    labelLayer.innerHTML = '';

    const pickables: THREE.Object3D[] = [];
    const labels: typeof labelsRef.current = [];
    const isSoftware = model.kind === 'software';
    const hasFlowHighlight = highlightedComponentIds.size > 0;

    // Immediate dependency neighbor set around selectedComponentId
    const neighborCompIds = new Set<string>();
    const neighborConnIds = new Set<string>();
    if (selectedComponentId) {
      for (const conn of model.connections) {
        if (!layout.componentMap.has(conn.from) || !layout.componentMap.has(conn.to)) continue;
        if (conn.from === selectedComponentId) {
          neighborCompIds.add(conn.to);
          neighborConnIds.add(conn.id);
        } else if (conn.to === selectedComponentId) {
          neighborCompIds.add(conn.from);
          neighborConnIds.add(conn.id);
        }
      }
    }

    // 1. Layer plates (physical matte substrates for hardware vs. translucent logical boundaries for software)
    for (const entry of layout.layers) {
      const isBoundary = isSoftware || Boolean(entry.layer.isBoundary);
      const plateGeo = new THREE.BoxGeometry(entry.width, entry.thickness, entry.depth);
      const plateMat = new THREE.MeshStandardMaterial({
        color: isBoundary ? '#0c121a' : '#141922',
        roughness: isBoundary ? 0.65 : 0.82,
        metalness: isBoundary ? 0.1 : 0.25,
        transparent: true,
        opacity: isBoundary ? 0.42 : 0.92,
        depthWrite: !isBoundary,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(0, entry.y, 0);
      group.add(plate);

      const frameBox = new THREE.BoxGeometry(entry.width, entry.thickness + 0.02, entry.depth);
      const edgeGeo = new THREE.EdgesGeometry(frameBox);
      frameBox.dispose();
      const edgeMat = new THREE.LineBasicMaterial({
        color: entry.layer.accentColor,
        transparent: true,
        opacity: isBoundary ? 0.48 : 0.34,
      });
      const frame = new THREE.LineSegments(edgeGeo, edgeMat);
      frame.position.set(0, entry.y, 0);
      group.add(frame);

      // Subtle layer label anchored to left edge
      const lEl = document.createElement('div');
      lEl.className =
        'absolute top-0 left-0 px-1.5 py-0.5 bg-[#090d13] border border-[#222c3a] rounded-[2px] whitespace-nowrap font-mono text-[9.5px] text-[#9aa8ba]';
      lEl.style.pointerEvents = 'none';
      lEl.style.willChange = 'transform, opacity';
      lEl.style.borderLeftColor = entry.layer.accentColor;
      lEl.textContent = entry.layer.shortLabel;
      labelLayer.appendChild(lEl);
      labels.push({
        el: lEl,
        position: new THREE.Vector3(-entry.width / 2 - 0.5, entry.y + 0.15, 0),
        priority: 40,
        isLayer: true,
        id: entry.layer.id,
      });
    }

    // Vertical structural corner guides when layers are separated
    if (layout.layers.length > 1) {
      const yMin = layout.layers[0].y;
      const yMax = layout.layers[layout.layers.length - 1].y;
      const guideMat = new THREE.LineBasicMaterial({
        color: '#202a38',
        transparent: true,
        opacity: 0.55,
      });
      for (const [gx, gz] of [
        [-5.7, -2.4],
        [5.7, -2.4],
        [-5.7, 2.4],
        [5.7, 2.4],
      ]) {
        const gGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(gx, yMin, gz),
          new THREE.Vector3(gx, yMax, gz),
        ]);
        group.add(new THREE.Line(gGeo, guideMat));
      }
    }

    // 2. Architecture components
    for (const item of layout.components) {
      const { component, pos3d, size3d, hasChildren, childCount } = item;
      const layer = model.layers.find((l) => l.id === component.layerId);
      const accent = layer?.accentColor ?? '#56b6c2';

      const isSelected = selectedComponentId === component.id;
      const isHovered = hoveredCompId === component.id;
      const isFlowActive = highlightedComponentIds.has(component.id);
      const isNeighbor = neighborCompIds.has(component.id);

      const dimmed = hasFlowHighlight
        ? !isFlowActive && !isSelected
        : selectedComponentId !== null && !isSelected && !isNeighbor && !isHovered;

      const compGroup = new THREE.Group();
      compGroup.position.set(pos3d.x, pos3d.y, pos3d.z);

      // Primary architectural block / logical module plate
      const bodyGeo = new THREE.BoxGeometry(size3d.w, size3d.h, size3d.d);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: isSelected
          ? '#16363e'
          : isFlowActive
            ? '#382a12'
            : isSoftware || layer?.isBoundary
              ? '#111822'
              : '#1e2530',
        roughness: isSoftware ? 0.62 : 0.34,
        metalness: isSoftware ? 0.16 : 0.72,
        emissive: isSelected ? '#56b6c2' : isFlowActive ? '#d99b38' : '#000000',
        emissiveIntensity: isSelected ? 0.28 : isFlowActive ? 0.22 : 0,
        transparent: dimmed || isSoftware || Boolean(layer?.isBoundary),
        opacity: dimmed ? 0.26 : isSoftware || layer?.isBoundary ? 0.86 : 1,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.userData.componentId = component.id;
      compGroup.add(body);
      pickables.push(body);

      // Subtle machined cap trim on hardware blocks for distinct material roughness contrast
      if (!isSoftware && !layer?.isBoundary) {
        const capGeo = new THREE.BoxGeometry(size3d.w * 0.9, 0.08, size3d.d * 0.9);
        const capMat = new THREE.MeshStandardMaterial({
          color: isSelected ? '#56b6c2' : isFlowActive ? '#d99b38' : '#2a3444',
          roughness: 0.72,
          metalness: 0.25,
          transparent: dimmed,
          opacity: dimmed ? 0.26 : 1,
        });
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = size3d.h / 2 + 0.04;
        compGroup.add(cap);
      }

      // Precision wireframe outline highlighting selection / focus / nested containers
      const edgeBoxGeo = new THREE.BoxGeometry(size3d.w + 0.03, size3d.h + 0.03, size3d.d + 0.03);
      const edgeGeo = new THREE.EdgesGeometry(edgeBoxGeo);
      edgeBoxGeo.dispose();
      const edgeMat = new THREE.LineBasicMaterial({
        color: isSelected
          ? '#89d6df'
          : isFlowActive
            ? '#e8b35a'
            : isHovered
              ? '#e8edf3'
              : hasChildren
                ? '#56b6c2'
                : accent,
        transparent: true,
        opacity: dimmed ? 0.14 : isSelected || isFlowActive || isHovered ? 0.98 : 0.45,
      });
      compGroup.add(new THREE.LineSegments(edgeGeo, edgeMat));

      group.add(compGroup);

      // Projected HTML label
      const cEl = document.createElement('div');
      cEl.className = `absolute top-0 left-0 px-1.5 py-0.5 rounded-[2px] border whitespace-nowrap font-sans leading-tight ${
        isSelected
          ? 'bg-[#0b1f24] border-[#56b6c2] text-[#eef6f8] text-[10.5px] font-semibold'
          : isFlowActive
            ? 'bg-[#1a1409] border-[#d99b38] text-[#f5e1b8] text-[10.5px] font-semibold'
            : 'bg-[#0c1118] border-[#263140] text-[#cbd5e1] text-[10px]'
      }`;
      cEl.style.pointerEvents = 'none';
      cEl.style.willChange = 'transform, opacity';
      cEl.style.opacity = dimmed ? '0.2' : '1';
      cEl.textContent = hasChildren ? `${component.name} (${childCount})` : component.name;
      labelLayer.appendChild(cEl);

      labels.push({
        el: cEl,
        position: new THREE.Vector3(pos3d.x, pos3d.y + size3d.h / 2 + 0.48, pos3d.z),
        priority: isSelected ? 100 : isFlowActive ? 90 : isHovered ? 85 : isNeighbor ? 70 : 50,
        id: component.id,
      });
    }

    // 3. Connections (directed curves with cones; highlighted cleanly in Flow & Selection)
    const coneGeo = new THREE.ConeGeometry(0.14, 0.42, 6);
    for (const conn of model.connections) {
      const from = layout.componentMap.get(conn.from);
      const to = layout.componentMap.get(conn.to);
      if (!from || !to) continue;

      const isFlowConn = highlightedConnectionIds.has(conn.id);
      const isNeighborConn = neighborConnIds.has(conn.id);
      const dimmed = hasFlowHighlight
        ? !isFlowConn
        : selectedComponentId !== null && !isNeighborConn;

      const start = new THREE.Vector3(from.pos3d.x, from.pos3d.y, from.pos3d.z);
      const end = new THREE.Vector3(to.pos3d.x, to.pos3d.y, to.pos3d.z);
      const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const sameLayer = Math.abs(start.y - end.y) < 0.4;
      if (sameLayer) {
        mid.y += 1.35;
      } else {
        mid.z += 1.15;
      }

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const colorHex = isFlowConn
        ? '#e8b35a'
        : isNeighborConn
          ? '#89d6df'
          : conn.kind === 'data_flow'
            ? '#56b6c2'
            : conn.kind === 'control_flow'
              ? '#d99b38'
              : '#607085';

      if (isFlowConn || isNeighborConn) {
        const tubeGeo = new THREE.TubeGeometry(curve, 20, isFlowConn ? 0.085 : 0.06, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isFlowConn ? 0.96 : 0.88,
        });
        group.add(new THREE.Mesh(tubeGeo, tubeMat));
      } else {
        const pts = curve.getPoints(16);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: dimmed ? 0.08 : 0.45,
        });
        group.add(new THREE.Line(lineGeo, lineMat));
      }

      if (!dimmed) {
        const arrowMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isFlowConn || isNeighborConn ? 1 : 0.72,
        });
        const pt = curve.getPoint(0.75);
        curve.getTangent(0.75, _tangentVec).normalize();
        _quat.setFromUnitVectors(_upVec, _tangentVec);
        const cone = new THREE.Mesh(coneGeo, arrowMat);
        cone.position.copy(pt);
        cone.quaternion.copy(_quat);
        group.add(cone);
      }
    }

    pickablesRef.current = pickables;
    labelsRef.current = labels;
    requestRenderRef.current();
  }, [
    model,
    layout,
    selectedComponentId,
    hoveredCompId,
    highlightedComponentIds,
    highlightedConnectionIds,
  ]);

  // Reframe cleanly on model change or explicit reset
  useEffect(() => {
    const overview = computeOverviewCamera();
    startTransition(overview.pos, overview.target);
  }, [model.id, resetCameraNonce, computeOverviewCamera, startTransition]);

  // Focus selected component
  useEffect(() => {
    if (focusRequestNonce === 0 || !selectedComponentId) return;
    const item = layout.componentMap.get(selectedComponentId);
    if (!item) return;
    const target = new THREE.Vector3(item.pos3d.x, item.pos3d.y, item.pos3d.z);
    const pos = new THREE.Vector3(item.pos3d.x + 5.5, item.pos3d.y + 4.5, item.pos3d.z + 8);
    startTransition(pos, target);
  }, [focusRequestNonce, selectedComponentId, layout.componentMap, startTransition]);

  const handleFocusSelected = useCallback(() => {
    if (!selectedComponentId) {
      const overview = computeOverviewCamera();
      startTransition(overview.pos, overview.target);
      return;
    }
    const item = layout.componentMap.get(selectedComponentId);
    if (!item) return;
    startTransition(
      new THREE.Vector3(item.pos3d.x + 5.5, item.pos3d.y + 4.5, item.pos3d.z + 8),
      new THREE.Vector3(item.pos3d.x, item.pos3d.y, item.pos3d.z),
    );
  }, [selectedComponentId, layout.componentMap, computeOverviewCamera, startTransition]);

  const handleResetCamera = useCallback(() => {
    const overview = computeOverviewCamera();
    startTransition(overview.pos, overview.target);
  }, [computeOverviewCamera, startTransition]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-[#080b10] overflow-hidden"
      role="region"
      aria-label={`${model.title} 3D architecture dissection`}
    >
      <div ref={mountRef} className="w-full h-full" />

      <div
        ref={labelLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
        aria-hidden="true"
      />

      {/* Compact camera controls (solid surfaces — no backdrop-blur over WebGL) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-0.5 p-0.5 bg-[#0e1218] border border-[#232b37] rounded-[2px]">
        <button
          type="button"
          onClick={handleFocusSelected}
          aria-label="Focus selected component"
          title="Focus selected component"
          className="h-7 px-2 flex items-center gap-1 text-[10.5px] text-[#b8c4d1] hover:text-[#eef4f8] hover:bg-[#171f2a] rounded-[1px] cursor-pointer"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Focus</span>
        </button>
        <button
          type="button"
          onClick={handleResetCamera}
          aria-label="Reset camera"
          title="Reset camera"
          className="h-7 px-2 flex items-center gap-1 text-[10.5px] text-[#b8c4d1] hover:text-[#eef4f8] hover:bg-[#171f2a] rounded-[1px] border-l border-[#1f2633] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>

      {/* Model scope badge */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 px-2 py-1 bg-[#0e1218] border border-[#232b37] rounded-[2px] text-[10px] font-mono text-[#8896a8]">
        {model.kind === 'software'
          ? 'Logical software boundaries'
          : 'Representative hardware blocks'}{' '}
        · {viewMode}
      </div>
    </div>
  );
}
