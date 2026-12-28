import type { ArchitectureModel, ArchitectureModelSummary } from './types';

export const ARCHITECTURE_MODEL_SUMMARIES: ArchitectureModelSummary[] = [
  {
    id: 'arch-cpu',
    parentAtlasNodeId: 'cpu',
    title: 'Central Processing Unit',
    kind: 'hardware',
    componentCount: 11,
    layerCount: 4,
    walkthroughCount: 1,
  },
  {
    id: 'arch-gpu',
    parentAtlasNodeId: 'gpu',
    title: 'Graphics Processing Unit',
    kind: 'hardware',
    componentCount: 9,
    layerCount: 3,
    walkthroughCount: 1,
  },
  {
    id: 'arch-os',
    parentAtlasNodeId: 'os-kernel',
    title: 'Operating System',
    kind: 'software',
    componentCount: 9,
    layerCount: 4,
    walkthroughCount: 1,
  },
  {
    id: 'arch-database',
    parentAtlasNodeId: 'database',
    title: 'Relational Database',
    kind: 'software',
    componentCount: 10,
    layerCount: 4,
    walkthroughCount: 1,
  },
];

const SUPPORTED_NODE_IDS = new Set(
  ARCHITECTURE_MODEL_SUMMARIES.map((summary) => summary.parentAtlasNodeId),
);

const modelCache = new Map<string, ArchitectureModel>();

export function listSupportedArchitectureNodeIds(): string[] {
  return ARCHITECTURE_MODEL_SUMMARIES.map((s) => s.parentAtlasNodeId);
}

export function hasArchitectureModel(atlasNodeId: string | null | undefined): boolean {
  if (!atlasNodeId) return false;
  return SUPPORTED_NODE_IDS.has(atlasNodeId);
}

export function getArchitectureSummary(
  atlasNodeId: string | null | undefined,
): ArchitectureModelSummary | null {
  if (!atlasNodeId) return null;
  return (
    ARCHITECTURE_MODEL_SUMMARIES.find((s) => s.parentAtlasNodeId === atlasNodeId) ?? null
  );
}

/**
 * Lazy-loads a curated architecture model on demand so non-architecture routes
 * (like the primary 2D Atlas) never pay the bundle cost of architecture datasets.
 */
export async function loadArchitectureModel(
  atlasNodeId: string,
): Promise<ArchitectureModel | null> {
  if (!SUPPORTED_NODE_IDS.has(atlasNodeId)) return null;
  const cached = modelCache.get(atlasNodeId);
  if (cached) return cached;

  let loaded: ArchitectureModel | null = null;
  switch (atlasNodeId) {
    case 'cpu': {
      const mod = await import('./models/cpu');
      loaded = mod.CPU_ARCHITECTURE_MODEL;
      break;
    }
    case 'gpu': {
      const mod = await import('./models/gpu');
      loaded = mod.GPU_ARCHITECTURE_MODEL;
      break;
    }
    case 'os-kernel': {
      const mod = await import('./models/os');
      loaded = mod.OS_ARCHITECTURE_MODEL;
      break;
    }
    case 'database': {
      const mod = await import('./models/database');
      loaded = mod.DATABASE_ARCHITECTURE_MODEL;
      break;
    }
    default:
      loaded = null;
  }

  if (loaded) {
    modelCache.set(atlasNodeId, loaded);
  }
  return loaded;
}
