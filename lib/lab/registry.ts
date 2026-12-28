import { CPU_CACHE_EXPERIMENT } from './experiments/cpu-cache';
import { CPU_SCHEDULING_EXPERIMENT } from './experiments/cpu-scheduling';
import { DB_INDEXING_EXPERIMENT } from './experiments/db-indexing';
import { DISTRIBUTED_FAILURES_EXPERIMENT } from './experiments/distributed-failures';
import { MEMORY_ALLOCATION_EXPERIMENT } from './experiments/memory-allocation';
import { NETWORK_LATENCY_EXPERIMENT } from './experiments/network-latency';
import type { ExperimentDefinition, ExperimentId } from './types';

export const EXPERIMENTS: ExperimentDefinition[] = [
  CPU_CACHE_EXPERIMENT,
  CPU_SCHEDULING_EXPERIMENT,
  NETWORK_LATENCY_EXPERIMENT,
  DB_INDEXING_EXPERIMENT,
  MEMORY_ALLOCATION_EXPERIMENT,
  DISTRIBUTED_FAILURES_EXPERIMENT,
];

const EXPERIMENT_MAP = new Map<string, ExperimentDefinition>(
  EXPERIMENTS.map((exp) => [exp.id, exp]),
);

export function getExperimentById(id: string): ExperimentDefinition | null {
  return EXPERIMENT_MAP.get(id) ?? null;
}

export function findExperimentsForAtlasNode(atlasNodeId: string): ExperimentDefinition[] {
  return EXPERIMENTS.filter(
    (exp) =>
      exp.links.parentAtlasNodeId === atlasNodeId ||
      exp.links.relatedAtlasNodeIds.includes(atlasNodeId),
  );
}

export function isValidExperimentId(id: string): id is ExperimentId {
  return EXPERIMENT_MAP.has(id);
}
