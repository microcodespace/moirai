import { getMessageById } from './messages';
import { getProtocolById } from './protocols';
import type {
  FlowScenario,
  FlowValidationIssue,
  FlowValidationResult,
} from './types';

/**
 * Validates referential integrity, unique IDs, edge direction/endpoints,
 * protocol/message references, catalog atlasNodeIds, sequential step ordering,
 * and step-to-component/edge mappings.
 */
export function validateFlowScenario(
  scenario: FlowScenario,
  validAtlasNodeIds?: Set<string>,
): FlowValidationResult {
  const issues: FlowValidationIssue[] = [];

  if (!scenario.id || !scenario.title) {
    issues.push({
      severity: 'error',
      code: 'missing_identity',
      message: 'Scenario must define id and title.',
    });
  }

  const nodeIds = new Set<string>();
  for (const node of scenario.nodes) {
    if (nodeIds.has(node.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_node_id',
        message: `Duplicate node id "${node.id}" in scenario "${scenario.id}".`,
      });
    }
    nodeIds.add(node.id);

    if (validAtlasNodeIds && node.atlasNodeId && !validAtlasNodeIds.has(node.atlasNodeId)) {
      issues.push({
        severity: 'error',
        code: 'invalid_atlas_node',
        message: `Node "${node.id}" references unknown atlasNodeId "${node.atlasNodeId}".`,
      });
    }

    if (validAtlasNodeIds) {
      for (const relId of node.relatedAtlasNodeIds) {
        if (!validAtlasNodeIds.has(relId)) {
          issues.push({
            severity: 'error',
            code: 'invalid_related_atlas_node',
            message: `Node "${node.id}" references unknown relatedAtlasNodeId "${relId}".`,
          });
        }
      }
    }
  }

  if (!nodeIds.has(scenario.sourceNodeId)) {
    issues.push({
      severity: 'error',
      code: 'missing_source_node',
      message: `Scenario "${scenario.id}" sourceNodeId "${scenario.sourceNodeId}" is missing.`,
    });
  }
  if (!nodeIds.has(scenario.destinationNodeId)) {
    issues.push({
      severity: 'error',
      code: 'missing_destination_node',
      message: `Scenario "${scenario.id}" destinationNodeId "${scenario.destinationNodeId}" is missing.`,
    });
  }

  const edgeIds = new Set<string>();
  for (const edge of scenario.edges) {
    if (edgeIds.has(edge.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_edge_id',
        message: `Duplicate edge id "${edge.id}" in scenario "${scenario.id}".`,
      });
    }
    edgeIds.add(edge.id);

    if (!nodeIds.has(edge.from)) {
      issues.push({
        severity: 'error',
        code: 'invalid_edge_from',
        message: `Edge "${edge.id}" references unknown source node "${edge.from}".`,
      });
    }
    if (!nodeIds.has(edge.to)) {
      issues.push({
        severity: 'error',
        code: 'invalid_edge_to',
        message: `Edge "${edge.id}" references unknown target node "${edge.to}".`,
      });
    }
    if (edge.from === edge.to) {
      issues.push({
        severity: 'error',
        code: 'self_loop_edge',
        message: `Edge "${edge.id}" cannot connect node "${edge.from}" to itself.`,
      });
    }

    for (const protoId of edge.protocolIds) {
      if (!getProtocolById(protoId)) {
        issues.push({
          severity: 'error',
          code: 'invalid_protocol_ref',
          message: `Edge "${edge.id}" references unknown protocol "${protoId}".`,
        });
      }
    }

    for (const msgId of edge.messageIds) {
      if (!getMessageById(msgId)) {
        issues.push({
          severity: 'error',
          code: 'invalid_message_ref',
          message: `Edge "${edge.id}" references unknown message "${msgId}".`,
        });
      }
    }
  }

  const stepIds = new Set<string>();
  for (let i = 0; i < scenario.steps.length; i++) {
    const step = scenario.steps[i];
    if (stepIds.has(step.id)) {
      issues.push({
        severity: 'error',
        code: 'duplicate_step_id',
        message: `Duplicate step id "${step.id}" in scenario "${scenario.id}".`,
      });
    }
    stepIds.add(step.id);

    if (step.stepNumber !== i + 1) {
      issues.push({
        severity: 'error',
        code: 'non_sequential_step',
        message: `Step "${step.id}" has stepNumber ${step.stepNumber}; expected ${i + 1}.`,
      });
    }

    for (const nId of step.activeNodeIds) {
      if (!nodeIds.has(nId)) {
        issues.push({
          severity: 'error',
          code: 'invalid_step_node',
          message: `Step "${step.id}" references unknown node "${nId}".`,
        });
      }
    }

    for (const eId of step.activeEdgeIds) {
      if (!edgeIds.has(eId)) {
        issues.push({
          severity: 'error',
          code: 'invalid_step_edge',
          message: `Step "${step.id}" references unknown edge "${eId}".`,
        });
      }
    }

    for (const protoId of step.protocolIds) {
      if (!getProtocolById(protoId)) {
        issues.push({
          severity: 'error',
          code: 'invalid_step_protocol',
          message: `Step "${step.id}" references unknown protocol "${protoId}".`,
        });
      }
    }

    if (step.messageId && !getMessageById(step.messageId)) {
      issues.push({
        severity: 'error',
        code: 'invalid_step_message',
        message: `Step "${step.id}" references unknown message "${step.messageId}".`,
      });
    }
  }

  return {
    valid: issues.every((i) => i.severity !== 'error'),
    issues,
  };
}
