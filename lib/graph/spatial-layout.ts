import {
  DOMAIN_IDS,
  DOMAINS,
  type DomainId,
  type DomainMeta,
  type TechNode,
} from './types';
import type { FocusSubgraph } from './focus';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SpatialNodePosition {
  node: TechNode;
  position: Vec3;
  radius: number;
  isFocusAnchor?: boolean;
  isFocusExpanded?: boolean;
  hiddenEdgeCount?: number;
}

export interface SpatialDomainRegion {
  domain: DomainMeta;
  center: Vec3;
  /** Half-extents along local radial/tangential axes represented as XZ bounding radius */
  width: number;
  depth: number;
  height: number;
  /** Rotation around Y axis so each rectangular region faces the center cleanly */
  rotationY: number;
  nodeCount: number;
  labelPosition: Vec3;
}

export interface SpatialLayoutResult {
  nodes: SpatialNodePosition[];
  regions: SpatialDomainRegion[];
  nodeMap: Map<string, SpatialNodePosition>;
  bounds: {
    min: Vec3;
    max: Vec3;
    center: Vec3;
    radius: number;
  };
}

export interface SpatialCameraState {
  position: Vec3;
  target: Vec3;
}

const REGION_RING_RADIUS = 30;
const LAYER_SPACING_Y = 3.2;
const BASE_NODE_Y = 1.6;
const REGION_WIDTH = 15.5;
const REGION_DEPTH = 11.5;
const MIN_NODE_SEPARATION = 3.4;

export const DEFAULT_SPATIAL_CAMERA: SpatialCameraState = {
  position: { x: 0, y: 42, z: 74 },
  target: { x: 0, y: 7.5, z: 0 },
};

function computeBounds(nodes: SpatialNodePosition[]): SpatialLayoutResult['bounds'] {
  if (nodes.length === 0) {
    return {
      min: { x: -10, y: 0, z: -10 },
      max: { x: 10, y: 16, z: 10 },
      center: { x: 0, y: 8, z: 0 },
      radius: 20,
    };
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const item of nodes) {
    minX = Math.min(minX, item.position.x);
    minY = Math.min(minY, item.position.y);
    minZ = Math.min(minZ, item.position.z);
    maxX = Math.max(maxX, item.position.x);
    maxY = Math.max(maxY, item.position.y);
    maxZ = Math.max(maxZ, item.position.z);
  }

  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
    z: (minZ + maxZ) / 2,
  };

  let maxDistSq = 0;
  for (const item of nodes) {
    const dx = item.position.x - center.x;
    const dy = item.position.y - center.y;
    const dz = item.position.z - center.z;
    maxDistSq = Math.max(maxDistSq, dx * dx + dy * dy + dz * dz);
  }

  return {
    min: { x: minX, y: minY, z: minZ },
    max: { x: maxX, y: maxY, z: maxZ },
    center,
    radius: Math.max(12, Math.sqrt(maxDistSq)),
  };
}

/**
 * Deterministic, renderer-agnostic 3D spatial layout for the full technology atlas.
 *
 * Places the eight domains as calibrated architectural regions around an elevated
 * XZ ring (facing inward), stacking nodes vertically by conceptual layer (0 = physical
 * foundation at base, 5 = high-level orchestration/applications at top).
 * Same input catalog always produces identical floating-point coordinates.
 */
export function computeSpatialAtlasLayout(nodes: TechNode[]): SpatialLayoutResult {
  const byDomain = new Map<DomainId, TechNode[]>();
  for (const id of DOMAIN_IDS) {
    byDomain.set(id, []);
  }
  for (const node of nodes) {
    byDomain.get(node.domain)?.push(node);
  }

  const positioned: SpatialNodePosition[] = [];
  const regions: SpatialDomainRegion[] = [];
  const nodeMap = new Map<string, SpatialNodePosition>();

  const totalDomains = DOMAIN_IDS.length;
  const maxHeight = BASE_NODE_Y + 5 * LAYER_SPACING_Y + 2.2;

  for (let dIdx = 0; dIdx < totalDomains; dIdx += 1) {
    const domainId = DOMAIN_IDS[dIdx];
    const domainMeta = DOMAINS[domainId];
    const group = [...(byDomain.get(domainId) ?? [])].sort((a, b) => {
      if (a.layer !== b.layer) return a.layer - b.layer;
      return a.id.localeCompare(b.id);
    });

    // Arrange domains clockwise around XZ plane starting at front-left for balanced perspective
    const angle = -Math.PI * 0.75 + (dIdx / totalDomains) * Math.PI * 2;
    const regionX = Math.cos(angle) * REGION_RING_RADIUS;
    const regionZ = Math.sin(angle) * REGION_RING_RADIUS;

    // Local tangent & radial basis so nodes sit neatly inside their rotated region plate
    const tangentX = -Math.sin(angle);
    const tangentZ = Math.cos(angle);
    const radialX = Math.cos(angle);
    const radialZ = Math.sin(angle);
    const rotationY = -angle + Math.PI / 2;

    // Bucket nodes by conceptual layer to spread siblings deterministically
    const layerBuckets = new Map<number, TechNode[]>();
    for (const node of group) {
      const bucket = layerBuckets.get(node.layer);
      if (bucket) bucket.push(node);
      else layerBuckets.set(node.layer, [node]);
    }

    for (const [layer, bucket] of layerBuckets.entries()) {
      const count = bucket.length;
      bucket.forEach((node, idx) => {
        // Spread nodes sharing a layer evenly along the region's tangent width
        const tSpan = count > 1 ? Math.min(REGION_WIDTH - 4.4, (count - 1) * 4.8) : 0;
        const localT = count > 1 ? -tSpan / 2 + (idx / (count - 1)) * tSpan : 0;
        // Alternate slight radial depth offset on crowded layers for unmistakable silhouettes
        const localR = count > 1 ? (idx % 2 === 0 ? -1.9 : 1.9) : (layer % 2 === 0 ? -0.9 : 0.9);

        const x = Number((regionX + tangentX * localT + radialX * localR).toFixed(4));
        const y = Number((BASE_NODE_Y + layer * LAYER_SPACING_Y).toFixed(4));
        const z = Number((regionZ + tangentZ * localT + radialZ * localR).toFixed(4));

        const item: SpatialNodePosition = {
          node,
          position: { x, y, z },
          radius: 1.0,
        };
        positioned.push(item);
        nodeMap.set(node.id, item);
      });
    }

    // Ensure a small label anchor floats cleanly in front of and slightly above each region
    const labelOffsetR = REGION_DEPTH * 0.62;
    regions.push({
      domain: domainMeta,
      center: { x: Number(regionX.toFixed(4)), y: 0, z: Number(regionZ.toFixed(4)) },
      width: REGION_WIDTH,
      depth: REGION_DEPTH,
      height: maxHeight,
      rotationY: Number(rotationY.toFixed(6)),
      nodeCount: group.length,
      labelPosition: {
        x: Number((regionX + radialX * labelOffsetR).toFixed(4)),
        y: maxHeight + 1.4,
        z: Number((regionZ + radialZ * labelOffsetR).toFixed(4)),
      },
    });
  }

  // Deterministic gentle pairwise separation so no two nodes share the same 3D space
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < positioned.length; i += 1) {
      for (let j = i + 1; j < positioned.length; j += 1) {
        const a = positioned[i].position;
        const b = positioned[j].position;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < MIN_NODE_SEPARATION) {
          const push = (MIN_NODE_SEPARATION - dist) / 2;
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          a.x = Number((a.x - nx * push).toFixed(4));
          a.z = Number((a.z - nz * push).toFixed(4));
          b.x = Number((b.x + nx * push).toFixed(4));
          b.z = Number((b.z + nz * push).toFixed(4));
        }
      }
    }
  }

  return {
    nodes: positioned,
    regions,
    nodeMap,
    bounds: computeBounds(positioned),
  };
}

/**
 * Deterministic 3D orbital layout for focused exploration mode.
 * Places the anchor node at the center elevated above the reference plane,
 * arranging each BFS depth ring evenly with subtle layer-based vertical stratification.
 */
export function computeSpatialFocusLayout(subgraph: FocusSubgraph): SpatialLayoutResult {
  const positioned: SpatialNodePosition[] = [];
  const nodeMap = new Map<string, SpatialNodePosition>();

  if (!subgraph.anchor || subgraph.nodes.length === 0) {
    return {
      nodes: [],
      regions: [],
      nodeMap,
      bounds: computeBounds([]),
    };
  }

  const anchor = subgraph.anchor;
  const anchorPos: SpatialNodePosition = {
    node: anchor,
    position: { x: 0, y: 7.5, z: 0 },
    radius: 1.2,
    isFocusAnchor: true,
    isFocusExpanded: subgraph.expandedIds.has(anchor.id),
    hiddenEdgeCount: subgraph.hiddenEdgeCounts.get(anchor.id) ?? 0,
  };
  positioned.push(anchorPos);
  nodeMap.set(anchor.id, anchorPos);

  const byDepth = new Map<number, TechNode[]>();
  let maxDepth = 0;
  for (const node of subgraph.nodes) {
    if (node.id === anchor.id) continue;
    const depth = subgraph.depths.get(node.id) ?? 1;
    maxDepth = Math.max(maxDepth, depth);
    const list = byDepth.get(depth);
    if (list) list.push(node);
    else byDepth.set(depth, [node]);
  }

  const angleById = new Map<string, number>();

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const ringNodes = (byDepth.get(depth) ?? []).sort((a, b) => {
      if (depth >= 2) {
        const firstParentAngle = (nodeId: string): number => {
          let best = Infinity;
          for (const edge of subgraph.edges) {
            const peerId =
              edge.source === nodeId
                ? edge.target
                : edge.target === nodeId
                  ? edge.source
                  : null;
            if (!peerId) continue;
            if (subgraph.depths.get(peerId) === depth - 1) {
              const ang = angleById.get(peerId);
              if (ang !== undefined && ang < best) best = ang;
            }
          }
          return best === Infinity ? 0 : best;
        };
        const diff = firstParentAngle(a.id) - firstParentAngle(b.id);
        if (Math.abs(diff) > 0.001) return diff;
      }
      return a.id.localeCompare(b.id);
    });

    const minCircumference = ringNodes.length * 6.5;
    const radius = Math.max(depth * 11.5, minCircumference / (2 * Math.PI));

    ringNodes.forEach((node, idx) => {
      const angle = -Math.PI / 2 + (idx / Math.max(1, ringNodes.length)) * Math.PI * 2;
      const yOffset = (node.layer - anchor.layer) * 1.4;
      const x = Number((Math.cos(angle) * radius).toFixed(4));
      const y = Number(Math.max(1.8, Math.min(18, 7.5 + yOffset)).toFixed(4));
      const z = Number((Math.sin(angle) * radius).toFixed(4));

      angleById.set(node.id, angle);
      const item: SpatialNodePosition = {
        node,
        position: { x, y, z },
        radius: 1.0,
        isFocusAnchor: false,
        isFocusExpanded: subgraph.expandedIds.has(node.id),
        hiddenEdgeCount: subgraph.hiddenEdgeCounts.get(node.id) ?? 0,
      };
      positioned.push(item);
      nodeMap.set(node.id, item);
    });
  }

  return {
    nodes: positioned,
    regions: [],
    nodeMap,
    bounds: computeBounds(positioned),
  };
}

/**
 * Computes a clean framing camera vantage point for any target node position
 * while preserving deterministic offset proportions.
 */
export function computeFrameCameraForNode(
  target: Vec3,
  distance = 20,
  azimuth = 0.55,
  elevation = 0.42,
): SpatialCameraState {
  const horiz = Math.cos(elevation) * distance;
  return {
    target: { x: target.x, y: target.y, z: target.z },
    position: {
      x: Number((target.x + Math.sin(azimuth) * horiz).toFixed(3)),
      y: Number((target.y + Math.sin(elevation) * distance).toFixed(3)),
      z: Number((target.z + Math.cos(azimuth) * horiz).toFixed(3)),
    },
  };
}
