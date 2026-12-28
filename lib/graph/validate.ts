import catalogJson from '../../data/catalog.json';
import {
  DOMAIN_IDS,
  RELATIONSHIP_TYPES,
  type DomainId,
  type RelationshipType,
  type TechCatalog,
  type TechEdge,
  type TechNode,
} from './types';

export interface ValidationIssue {
  level: 'error';
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  stats: {
    nodeCount: number;
    edgeCount: number;
    domainCounts: Record<DomainId, number>;
  };
}

const VALID_DOMAINS = new Set<string>(DOMAIN_IDS);
const VALID_REL_TYPES = new Set<string>(RELATIONSHIP_TYPES);
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function emptyDomainCounts(): Record<DomainId, number> {
  return {
    hardware: 0,
    os: 0,
    software: 0,
    ai: 0,
    networking: 0,
    databases: 0,
    robotics: 0,
    cloud: 0,
  };
}

/**
 * Validates a raw catalog payload against the MOIRAI schema.
 * Rejects duplicate node/edge IDs, dangling edge references, unknown enums,
 * self-loops, malformed source URLs, and missing required documentation fields.
 */
export function validateCatalog(input: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];
  const domainCounts = emptyDomainCounts();

  if (!isRecord(input)) {
    return {
      valid: false,
      issues: [{ level: 'error', path: '$', message: 'Catalog root must be an object.' }],
      stats: { nodeCount: 0, edgeCount: 0, domainCounts },
    };
  }

  for (const field of ['schemaVersion', 'catalogVersion', 'title', 'description'] as const) {
    if (typeof input[field] !== 'string' || input[field].trim().length === 0) {
      issues.push({
        level: 'error',
        path: field,
        message: `Catalog field "${field}" must be a non-empty string.`,
      });
    }
  }

  const rawNodes = input.nodes;
  const rawEdges = input.edges;

  if (!Array.isArray(rawNodes)) {
    issues.push({ level: 'error', path: 'nodes', message: '"nodes" must be an array.' });
  }
  if (!Array.isArray(rawEdges)) {
    issues.push({ level: 'error', path: 'edges', message: '"edges" must be an array.' });
  }

  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const edgeSignatures = new Set<string>();

  if (Array.isArray(rawNodes)) {
    rawNodes.forEach((rawNode, index) => {
      const prefix = `nodes[${index}]`;
      if (!isRecord(rawNode)) {
        issues.push({ level: 'error', path: prefix, message: 'Node entry must be an object.' });
        return;
      }

      const id = rawNode.id;
      if (typeof id !== 'string' || id.trim().length === 0) {
        issues.push({ level: 'error', path: `${prefix}.id`, message: 'Node ID must be a non-empty string.' });
      } else {
        if (!ID_PATTERN.test(id)) {
          issues.push({
            level: 'error',
            path: `${prefix}.id`,
            message: `Node ID "${id}" must be lowercase kebab-case.`,
          });
        }
        if (nodeIds.has(id)) {
          issues.push({
            level: 'error',
            path: `${prefix}.id`,
            message: `Duplicate node ID "${id}".`,
          });
        } else {
          nodeIds.add(id);
        }
      }

      if (typeof rawNode.name !== 'string' || rawNode.name.trim().length === 0) {
        issues.push({ level: 'error', path: `${prefix}.name`, message: 'Node name must be a non-empty string.' });
      }

      if (!Array.isArray(rawNode.aliases) || rawNode.aliases.some((a) => typeof a !== 'string' || a.trim() === '')) {
        issues.push({
          level: 'error',
          path: `${prefix}.aliases`,
          message: 'Node aliases must be an array of non-empty strings.',
        });
      }

      if (typeof rawNode.domain !== 'string' || !VALID_DOMAINS.has(rawNode.domain)) {
        issues.push({
          level: 'error',
          path: `${prefix}.domain`,
          message: `Unknown domain "${String(rawNode.domain)}".`,
        });
      } else {
        domainCounts[rawNode.domain as DomainId] += 1;
      }

      if (
        typeof rawNode.layer !== 'number' ||
        !Number.isInteger(rawNode.layer) ||
        rawNode.layer < 0 ||
        rawNode.layer > 5
      ) {
        issues.push({
          level: 'error',
          path: `${prefix}.layer`,
          message: 'Node layer must be an integer between 0 and 5.',
        });
      }

      if (typeof rawNode.summary !== 'string' || rawNode.summary.trim().length < 20) {
        issues.push({
          level: 'error',
          path: `${prefix}.summary`,
          message: 'Node summary must be a concise description of at least 20 characters.',
        });
      }

      if (!Array.isArray(rawNode.sources) || rawNode.sources.length === 0) {
        issues.push({
          level: 'error',
          path: `${prefix}.sources`,
          message: 'Node must include at least one authoritative source.',
        });
      } else {
        rawNode.sources.forEach((src, sIdx) => {
          const sPrefix = `${prefix}.sources[${sIdx}]`;
          if (!isRecord(src)) {
            issues.push({ level: 'error', path: sPrefix, message: 'Source entry must be an object.' });
            return;
          }
          if (typeof src.label !== 'string' || src.label.trim().length === 0) {
            issues.push({ level: 'error', path: `${sPrefix}.label`, message: 'Source label is required.' });
          }
          if (typeof src.publisher !== 'string' || src.publisher.trim().length === 0) {
            issues.push({ level: 'error', path: `${sPrefix}.publisher`, message: 'Source publisher is required.' });
          }
          if (typeof src.url !== 'string' || !isValidHttpUrl(src.url)) {
            issues.push({
              level: 'error',
              path: `${sPrefix}.url`,
              message: `Invalid source URL "${String(src.url)}".`,
            });
          }
        });
      }
    });
  }

  if (Array.isArray(rawEdges)) {
    rawEdges.forEach((rawEdge, index) => {
      const prefix = `edges[${index}]`;
      if (!isRecord(rawEdge)) {
        issues.push({ level: 'error', path: prefix, message: 'Edge entry must be an object.' });
        return;
      }

      const id = rawEdge.id;
      if (typeof id !== 'string' || id.trim().length === 0) {
        issues.push({ level: 'error', path: `${prefix}.id`, message: 'Edge ID must be a non-empty string.' });
      } else if (edgeIds.has(id)) {
        issues.push({ level: 'error', path: `${prefix}.id`, message: `Duplicate edge ID "${id}".` });
      } else {
        edgeIds.add(id);
      }

      const source = rawEdge.source;
      const target = rawEdge.target;

      if (typeof source !== 'string' || !nodeIds.has(source)) {
        issues.push({
          level: 'error',
          path: `${prefix}.source`,
          message: `Edge references missing source node "${String(source)}".`,
        });
      }
      if (typeof target !== 'string' || !nodeIds.has(target)) {
        issues.push({
          level: 'error',
          path: `${prefix}.target`,
          message: `Edge references missing target node "${String(target)}".`,
        });
      }
      if (typeof source === 'string' && typeof target === 'string' && source === target) {
        issues.push({
          level: 'error',
          path: prefix,
          message: `Self-loop edge on node "${source}" is not allowed.`,
        });
      }

      const type = rawEdge.type;
      if (typeof type !== 'string' || !VALID_REL_TYPES.has(type)) {
        issues.push({
          level: 'error',
          path: `${prefix}.type`,
          message: `Unknown relationship type "${String(type)}".`,
        });
      }

      if (typeof source === 'string' && typeof target === 'string' && typeof type === 'string') {
        const sig = `${source}->${type}->${target}`;
        if (edgeSignatures.has(sig)) {
          issues.push({
            level: 'error',
            path: prefix,
            message: `Duplicate relationship "${sig}".`,
          });
        } else {
          edgeSignatures.add(sig);
        }
      }

      if (typeof rawEdge.explanation !== 'string' || rawEdge.explanation.trim().length < 15) {
        issues.push({
          level: 'error',
          path: `${prefix}.explanation`,
          message: 'Edge explanation must be a clear sentence of at least 15 characters.',
        });
      }
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    stats: {
      nodeCount: Array.isArray(rawNodes) ? rawNodes.length : 0,
      edgeCount: Array.isArray(rawEdges) ? rawEdges.length : 0,
      domainCounts,
    },
  };
}

let cachedCatalog: TechCatalog | null = null;

/**
 * Loads and validates the bundled static catalog once per runtime.
 * Throws loudly if the JSON fails schema validation so broken data never renders silently.
 */
export function loadCatalog(): TechCatalog {
  if (cachedCatalog) return cachedCatalog;
  const result = validateCatalog(catalogJson);
  if (!result.valid) {
    const summary = result.issues.map((i) => `${i.path}: ${i.message}`).join('\n');
    throw new Error(`Invalid MOIRAI catalog:\n${summary}`);
  }
  cachedCatalog = catalogJson as unknown as TechCatalog;
  return cachedCatalog;
}

export function buildNodeMap(nodes: TechNode[]): Map<string, TechNode> {
  const map = new Map<string, TechNode>();
  for (const node of nodes) {
    map.set(node.id, node);
  }
  return map;
}

export function getNodeRelations(
  nodeId: string,
  catalog: TechCatalog,
): {
  outgoing: Array<{ edge: TechEdge; peer: TechNode }>;
  incoming: Array<{ edge: TechEdge; peer: TechNode }>;
} {
  const nodeMap = buildNodeMap(catalog.nodes);
  const outgoing: Array<{ edge: TechEdge; peer: TechNode }> = [];
  const incoming: Array<{ edge: TechEdge; peer: TechNode }> = [];

  for (const edge of catalog.edges) {
    if (edge.source === nodeId) {
      const peer = nodeMap.get(edge.target);
      if (peer) outgoing.push({ edge, peer });
    } else if (edge.target === nodeId) {
      const peer = nodeMap.get(edge.source);
      if (peer) incoming.push({ edge, peer });
    }
  }

  outgoing.sort((a, b) => a.peer.name.localeCompare(b.peer.name));
  incoming.sort((a, b) => a.peer.name.localeCompare(b.peer.name));

  return { outgoing, incoming };
}

export function isRelationshipType(value: string): value is RelationshipType {
  return VALID_REL_TYPES.has(value);
}
