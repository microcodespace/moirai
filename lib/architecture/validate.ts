import type {
  ArchitectureModel,
  ArchitectureValidationIssue,
  ArchitectureValidationResult,
} from './types';

/**
 * Validates an architecture model for unique IDs, valid parent atlas node mapping,
 * valid layer/component/connection references, containment acyclicity, and
 * valid walkthrough step references.
 */
export function validateArchitectureModel(
  model: ArchitectureModel,
  validAtlasNodeIds?: Set<string>,
): ArchitectureValidationResult {
  const issues: ArchitectureValidationIssue[] = [];

  if (!model.id || !model.parentAtlasNodeId) {
    issues.push({
      severity: 'error',
      code: 'missing_identity',
      message: 'Architecture model must declare both id and parentAtlasNodeId.',
    });
  }

  if (validAtlasNodeIds && !validAtlasNodeIds.has(model.parentAtlasNodeId)) {
    issues.push({
      severity: 'error',
      code: 'invalid_parent_atlas_node',
      message: `Parent atlas node "${model.parentAtlasNodeId}" does not exist in the catalog.`,
    });
  }

  // Unique layers
  const layerIds = new Set<string>();
  for (const layer of model.layers) {
    if (layerIds.has(layer.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_layer_id',
        message: `Duplicate layer id "${layer.id}" in model "${model.id}".`,
      });
    }
    layerIds.add(layer.id);
  }

  // Unique components & valid layer refs
  const componentMap = new Map<string, (typeof model.components)[number]>();
  for (const comp of model.components) {
    if (componentMap.has(comp.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_component_id',
        message: `Duplicate component id "${comp.id}" in model "${model.id}".`,
      });
    }
    componentMap.set(comp.id, comp);

    if (!layerIds.has(comp.layerId)) {
      issues.push({
        severity: 'error',
        code: 'invalid_layer_ref',
        message: `Component "${comp.id}" references unknown layer "${comp.layerId}".`,
      });
    }

    if (validAtlasNodeIds) {
      for (const atlasId of comp.relatedAtlasNodeIds) {
        if (!validAtlasNodeIds.has(atlasId)) {
          issues.push({
            severity: 'error',
            code: 'invalid_related_atlas_node',
            message: `Component "${comp.id}" references unknown atlas node "${atlasId}".`,
          });
        }
      }
    }
  }

  // Valid parentId refs + cycle detection
  for (const comp of model.components) {
    if (!comp.parentId) continue;
    if (comp.parentId === comp.id) {
      issues.push({
        severity: 'error',
        code: 'containment_self_cycle',
        message: `Component "${comp.id}" cannot contain itself.`,
      });
      continue;
    }
    if (!componentMap.has(comp.parentId)) {
      issues.push({
        severity: 'error',
        code: 'invalid_parent_component',
        message: `Component "${comp.id}" references unknown parent component "${comp.parentId}".`,
      });
    }
  }

  // DFS cycle detection across parentId chains
  const cycleReported = new Set<string>();
  for (const comp of model.components) {
    const visited = new Set<string>();
    let currId: string | undefined = comp.id;
    while (currId) {
      if (visited.has(currId)) {
        if (!cycleReported.has(currId)) {
          cycleReported.add(currId);
          issues.push({
            severity: 'error',
            code: 'containment_cycle',
            message: `Containment cycle detected involving component "${currId}".`,
          });
        }
        break;
      }
      visited.add(currId);
      currId = componentMap.get(currId)?.parentId;
    }
  }

  // Unique connections & valid endpoint refs
  const connectionIds = new Set<string>();
  for (const conn of model.connections) {
    if (connectionIds.has(conn.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_connection_id',
        message: `Duplicate connection id "${conn.id}" in model "${model.id}".`,
      });
    }
    connectionIds.add(conn.id);

    if (!componentMap.has(conn.from)) {
      issues.push({
        severity: 'error',
        code: 'invalid_connection_from',
        message: `Connection "${conn.id}" references unknown source component "${conn.from}".`,
      });
    }
    if (!componentMap.has(conn.to)) {
      issues.push({
        severity: 'error',
        code: 'invalid_connection_to',
        message: `Connection "${conn.id}" references unknown target component "${conn.to}".`,
      });
    }
  }

  // Unique walkthroughs and valid step references
  const wtIds = new Set<string>();
  for (const wt of model.walkthroughs) {
    if (wtIds.has(wt.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_walkthrough_id',
        message: `Duplicate walkthrough id "${wt.id}" in model "${model.id}".`,
      });
    }
    wtIds.add(wt.id);

    const stepIds = new Set<string>();
    for (const step of wt.steps) {
      if (stepIds.has(step.id)) {
        issues.push({
          severity: 'error',
          code: 'duplicate_step_id',
          message: `Duplicate step id "${step.id}" in walkthrough "${wt.id}".`,
        });
      }
      stepIds.add(step.id);

      for (const compId of step.activeComponentIds) {
        if (!componentMap.has(compId)) {
          issues.push({
            severity: 'error',
            code: 'invalid_walkthrough_component',
            message: `Step "${step.id}" references unknown component "${compId}".`,
          });
        }
      }
      for (const connId of step.activeConnectionIds) {
        if (!connectionIds.has(connId)) {
          issues.push({
            severity: 'error',
            code: 'invalid_walkthrough_connection',
            message: `Step "${step.id}" references unknown connection "${connId}".`,
          });
        }
      }
    }
  }

  return {
    valid: issues.every((i) => i.severity !== 'error'),
    issues,
  };
}
