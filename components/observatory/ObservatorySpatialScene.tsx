'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { detectWebGLSupport } from '@/lib/graph/spatial-state';
import {
  EDGE_KIND_META,
  FLOW_LAYER_META,
  type FlowEdge,
  type FlowLayoutResult,
  type FlowNode,
  type FlowStep,
} from '@/lib/observatory';

interface ObservatorySpatialSceneProps {
  layout: FlowLayoutResult;
  edges: FlowEdge[];
  activeStep: FlowStep | null;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  onSelectNode: (node: FlowNode) => void;
  onSelectEdge: (edge: FlowEdge) => void;
  onFallbackTo2D: (reason: string) => void;
}

export default function ObservatorySpatialScene({
  layout,
  edges,
  activeStep,
  selectedNodeId,
  selectedEdgeId,
  isPlaying,
  prefersReducedMotion,
  onSelectNode,
  onSelectEdge,
  onFallbackTo2D,
}: ObservatorySpatialSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelLayerRef = useRef<HTMLDivElement>(null);

  const callbacksRef = useRef({ onSelectNode, onSelectEdge, onFallbackTo2D });
  useEffect(() => {
    callbacksRef.current = { onSelectNode, onSelectEdge, onFallbackTo2D };
  }, [onSelectNode, onSelectEdge, onFallbackTo2D]);

  const activeFlagsRef = useRef({ isPlaying, prefersReducedMotion });
  useEffect(() => {
    activeFlagsRef.current = { isPlaying, prefersReducedMotion };
  }, [isPlaying, prefersReducedMotion]);

  useEffect(() => {
    const container = containerRef.current;
    const labelLayer = labelLayerRef.current;
    if (!container || !labelLayer) return;

    const webgl = detectWebGLSupport();
    if (!webgl.supported) {
      callbacksRef.current.onFallbackTo2D(
        webgl.reason ?? 'WebGL unavailable — switched to accessible 2D flow schematic.',
      );
      return;
    }

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !webgl.isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      callbacksRef.current.onFallbackTo2D(
        '3D renderer failed to initialize — switched to accessible 2D flow schematic.',
      );
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, webgl.isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07090d');
    scene.fog = new THREE.Fog('#07090d', 26, 58);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 140);
    const spanX = Math.max(16, layout.nodes.length * 2.5);
    camera.position.set(0, Math.max(7, layout.layerBands.length * 1.45), Math.min(28, spanX * 0.92));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !prefersReducedMotion;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 52;
    controls.minDistance = 6;
    controls.target.set(0, 0, 0);
    controls.update();

    const amb = new THREE.AmbientLight('#9fb4cc', 0.48);
    scene.add(amb);
    const key = new THREE.DirectionalLight('#dce8f5', 1.15);
    key.position.set(14, 22, 16);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#56b6c2', 0.55);
    rim.position.set(-16, 8, -14);
    scene.add(rim);

    // Subtle floor reference grid
    const grid = new THREE.GridHelper(44, 44, '#1b2432', '#101620');
    const minBandY =
      layout.layerBands.length > 0 ? Math.min(...layout.layerBands.map((b) => b.y3d)) : 0;
    grid.position.y = minBandY - 1.3;
    scene.add(grid);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Translucent architectural layer planes
    const planeW = Math.max(18, spanX + 2);
    const planeD = 8.5;
    for (const band of layout.layerBands) {
      const geo = track(new THREE.BoxGeometry(planeW, 0.03, planeD));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: band.accentColor,
          transparent: true,
          opacity: 0.055,
          roughness: 0.7,
          metalness: 0.2,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, band.y3d, 0);
      scene.add(mesh);

      const edgesGeo = track(new THREE.EdgesGeometry(geo));
      const lineMat = track(
        new THREE.LineBasicMaterial({ color: band.accentColor, transparent: true, opacity: 0.2 }),
      );
      const wire = new THREE.LineSegments(edgesGeo, lineMat);
      wire.position.copy(mesh.position);
      scene.add(wire);
    }

    const activeNodeSet = new Set(activeStep?.activeNodeIds ?? []);
    const activeEdgeSet = new Set(activeStep?.activeEdgeIds ?? []);

    // Node meshes + pickable registry + DOM labels
    const pickables: THREE.Object3D[] = [];
    const nodeByMesh = new Map<THREE.Object3D, FlowNode>();
    const edgeByMesh = new Map<THREE.Object3D, FlowEdge>();
    const labelNodes: Array<{ el: HTMLDivElement; world: THREE.Vector3 }> = [];
    labelLayer.innerHTML = '';

    for (const pos of layout.nodes) {
      const { node, x3d, y3d, z3d } = pos;
      const isSelected = selectedNodeId === node.id;
      const isStepActive = activeNodeSet.has(node.id);
      const layerMeta = FLOW_LAYER_META[node.layer];

      const geo =
        node.shape === 'storage'
          ? track(new THREE.CylinderGeometry(0.72, 0.72, 0.62, 18))
          : node.shape === 'network'
            ? track(new THREE.OctahedronGeometry(0.62, 0))
            : node.shape === 'hardware'
              ? track(new THREE.BoxGeometry(1.5, 0.42, 1.05))
              : track(new THREE.BoxGeometry(1.38, 0.32, 0.92));

      const mat = track(
        new THREE.MeshStandardMaterial({
          color: isSelected ? '#173840' : isStepActive ? '#122930' : '#121822',
          emissive: new THREE.Color(isSelected ? '#56b6c2' : isStepActive ? '#2d7a85' : layerMeta.color),
          emissiveIntensity: isSelected ? 0.55 : isStepActive ? 0.35 : 0.08,
          roughness: 0.42,
          metalness: node.shape === 'hardware' ? 0.65 : 0.35,
        }),
      );

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x3d, y3d, z3d);
      scene.add(mesh);
      pickables.push(mesh);
      nodeByMesh.set(mesh, node);

      // Subtle wireframe outline for crisp architectural readability
      const wireGeo = track(new THREE.EdgesGeometry(geo));
      const wireMat = track(
        new THREE.LineBasicMaterial({
          color: isSelected ? '#b4e8ef' : isStepActive ? '#56b6c2' : layerMeta.color,
          transparent: true,
          opacity: isSelected ? 0.95 : isStepActive ? 0.75 : 0.38,
        }),
      );
      const wire = new THREE.LineSegments(wireGeo, wireMat);
      wire.position.copy(mesh.position);
      scene.add(wire);

      const lbl = document.createElement('div');
      lbl.textContent = node.label;
      lbl.className = `pointer-events-none absolute -translate-x-1/2 -translate-y-full px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono whitespace-nowrap ${
        isSelected
          ? 'bg-[#122d34] border border-[#56b6c2] text-[#e8f8fa]'
          : isStepActive
            ? 'bg-[#0d1c20] border border-[#2d5d66] text-[#c7eef2]'
            : 'bg-[#0b0f16]/90 text-[#8fa0b3]'
      }`;
      labelLayer.appendChild(lbl);
      labelNodes.push({ el: lbl, world: new THREE.Vector3(x3d, y3d + 0.62, z3d) });
    }

    // Connection curves + selective pulse spheres ONLY for active step edges
    const activePulses: Array<{ curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; offset: number }> = [];
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const src = layout.nodeMap.get(edge.from);
      const dst = layout.nodeMap.get(edge.to);
      if (!src || !dst) continue;

      const isSelected = selectedEdgeId === edge.id;
      const isStepActive = activeEdgeSet.has(edge.id);
      const meta = EDGE_KIND_META[edge.kind];

      const p0 = new THREE.Vector3(src.x3d, src.y3d, src.z3d);
      const p2 = new THREE.Vector3(dst.x3d, dst.y3d, dst.z3d);
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      mid.y += 0.45;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);

      const tubeGeo = track(new THREE.TubeGeometry(curve, 24, isSelected ? 0.065 : isStepActive ? 0.05 : 0.028, 6, false));
      const tubeMat = track(
        new THREE.MeshBasicMaterial({
          color: isSelected ? '#b4e8ef' : isStepActive ? '#56b6c2' : meta.color,
          transparent: true,
          opacity: isSelected ? 0.95 : isStepActive ? 0.85 : activeStep ? 0.16 : 0.55,
        }),
      );
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tube);
      pickables.push(tube);
      edgeByMesh.set(tube, edge);

      if (isStepActive) {
        const pulseGeo = track(new THREE.SphereGeometry(0.11, 12, 12));
        const pulseMat = track(new THREE.MeshBasicMaterial({ color: '#c4f5fb' }));
        const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
        pulseMesh.visible = false;
        scene.add(pulseMesh);
        activePulses.push({ curve, mesh: pulseMesh, offset: (i * 0.27) % 1 });
      }
    }

    const projected = new THREE.Vector3();
    const updateLabels = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      for (const item of labelNodes) {
        projected.copy(item.world).project(camera);
        const visible = projected.z >= -1 && projected.z <= 1;
        item.el.style.display = visible ? 'block' : 'none';
        if (visible) {
          item.el.style.left = `${(projected.x * 0.5 + 0.5) * w}px`;
          item.el.style.top = `${(-projected.y * 0.5 + 0.5) * h}px`;
        }
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const n = nodeByMesh.get(hitObj);
        if (n) {
          callbacksRef.current.onSelectNode(n);
          return;
        }
        const ed = edgeByMesh.get(hitObj);
        if (ed) {
          callbacksRef.current.onSelectEdge(ed);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let disposed = false;
    const startTime = performance.now();

    const renderOnce = () => {
      if (disposed) return;
      controls.update();
      updateLabels();
      renderer.render(scene, camera);
    };

    const animate = () => {
      if (disposed) return;
      const { isPlaying: playingNow, prefersReducedMotion: reducedNow } = activeFlagsRef.current;
      const showPulses = playingNow && !reducedNow && activePulses.length > 0;
      const elapsed = (performance.now() - startTime) * 0.00055;
      for (const p of activePulses) {
        p.mesh.visible = showPulses;
        if (showPulses) {
          const t = (elapsed + p.offset) % 1;
          p.curve.getPointAt(t, p.mesh.position);
        }
      }
      renderOnce();
      if (showPulses) {
        rafId = requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const scheduleRender = () => {
      if (rafId || disposed) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        animate();
      });
    };

    controls.addEventListener('change', scheduleRender);

    const onResize = () => {
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      scheduleRender();
    };
    window.addEventListener('resize', onResize);

    // Initial render
    animate();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', scheduleRender);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      for (const d of disposables) d.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      labelLayer.innerHTML = '';
    };
  }, [layout, edges, activeStep, selectedNodeId, selectedEdgeId, prefersReducedMotion, isPlaying]);

  return (
    <div className="relative w-full h-full bg-[#07090d] overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      <div ref={labelLayerRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <div className="pointer-events-none absolute bottom-2 left-3 text-[10px] font-mono text-[#6c7b8e]">
        Drag to orbit · Scroll to zoom · Click nodes or edges to inspect
      </div>
    </div>
  );
}
