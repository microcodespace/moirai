import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../lib/graph';
import {
  DEFAULT_OBSERVATORY_PREFS,
  MESSAGE_STRUCTURES,
  PROTOCOL_RECORDS,
  SCENARIO_SUMMARIES,
  buildCustomFlowFromCatalog,
  buildObservatoryUrl,
  clampStepIndex,
  computeFlowLayout,
  filterScenarioGraph,
  findScenariosForAtlasNode,
  getProtocolById,
  hasScenario,
  loadScenario,
  parseObservatoryParams,
  sanitizeReturnPath,
  searchObservatory,
  stepNext,
  stepPrev,
  traceDependencies,
  validateFlowScenario,
  type FlowScenario,
} from '../lib/observatory';

const catalog = loadCatalog();
const validAtlasIds = new Set(catalog.nodes.map((n) => n.id));

const REQUIRED_SCENARIO_IDS = [
  'keyboard-to-app',
  'browser-to-website',
  'app-to-database',
  'ai-inference',
  'gpu-compute',
  'cloud-app',
] as const;

const REQUIRED_PROTOCOL_IDS = [
  'ethernet',
  'wifi',
  'ipv4',
  'ipv6',
  'tcp',
  'udp',
  'quic',
  'dns',
  'tls',
  'http-1-1',
  'http-2',
  'http-3',
  'websocket',
  'ssh',
  'usb',
  'pcie',
  'nvme',
  'sata',
  'bluetooth',
  'mqtt',
  'amqp',
  'grpc',
] as const;

describe('Phase 08 observatory scenarios & validation', () => {
  it('registers and validates all six curated scenarios against the untouched 68-node catalog', async () => {
    assert.equal(catalog.nodes.length, 68);
    assert.equal(catalog.edges.length, 112);
    assert.equal(SCENARIO_SUMMARIES.length, 6);

    for (const id of REQUIRED_SCENARIO_IDS) {
      assert.equal(hasScenario(id), true, `Expected scenario ${id}`);
      const scenario = await loadScenario(id);
      assert.ok(scenario, `Expected loaded payload for ${id}`);
      const validation = validateFlowScenario(scenario, validAtlasIds);
      assert.equal(
        validation.valid,
        true,
        `Scenario ${id} failed validation: ${validation.issues.map((i) => `${i.code}: ${i.message}`).join(' | ')}`,
      );
      assert.equal(validation.issues.length, 0);
    }

    assert.equal(await loadScenario('does-not-exist'), null);
  });

  it('rejects duplicate IDs, bad catalog/protocol/message refs, self-loops, and non-sequential steps', async () => {
    const base = await loadScenario('keyboard-to-app');
    assert.ok(base);

    const invalid: FlowScenario = {
      ...base,
      sourceNodeId: 'missing-source',
      nodes: [
        { ...base.nodes[0], id: 'n1', atlasNodeId: 'fake-node', relatedAtlasNodeIds: ['bad-rel'] },
        { ...base.nodes[1], id: 'n1' }, // duplicate
      ],
      edges: [
        {
          ...base.edges[0],
          id: 'e1',
          from: 'n1',
          to: 'n1', // self loop
          protocolIds: ['no-such-proto'],
          messageIds: ['no-such-msg'],
        },
        {
          ...base.edges[0],
          id: 'e1', // duplicate
          from: 'n1',
          to: 'ghost-node',
        },
      ],
      steps: [
        {
          ...base.steps[0],
          stepNumber: 3, // non-sequential
          activeNodeIds: ['ghost-step-node'],
          activeEdgeIds: ['ghost-step-edge'],
          protocolIds: ['ghost-step-proto'],
          messageId: 'ghost-step-msg',
        },
      ],
    };

    const result = validateFlowScenario(invalid, validAtlasIds);
    assert.equal(result.valid, false);
    const codes = new Set(result.issues.map((i) => i.code));
    assert.ok(codes.has('invalid_atlas_node'));
    assert.ok(codes.has('invalid_related_atlas_node'));
    assert.ok(codes.has('duplicate_node_id'));
    assert.ok(codes.has('missing_source_node'));
    assert.ok(codes.has('self_loop_edge'));
    assert.ok(codes.has('invalid_protocol_ref'));
    assert.ok(codes.has('invalid_message_ref'));
    assert.ok(codes.has('duplicate_edge_id'));
    assert.ok(codes.has('invalid_edge_to'));
    assert.ok(codes.has('non_sequential_step'));
    assert.ok(codes.has('invalid_step_node'));
    assert.ok(codes.has('invalid_step_edge'));
    assert.ok(codes.has('invalid_step_protocol'));
    assert.ok(codes.has('invalid_step_message'));
  });
});

describe('Phase 08 protocols & conceptual message structures', () => {
  it('covers all 22 required protocols/standards with standards links and cross-layer honesty', () => {
    assert.equal(PROTOCOL_RECORDS.length, 22);
    for (const pid of REQUIRED_PROTOCOL_IDS) {
      const proto = getProtocolById(pid);
      assert.ok(proto, `Missing required protocol ${pid}`);
      assert.ok(proto.purpose.length > 20);
      assert.ok(proto.keyMechanisms.length >= 2);
      assert.ok(proto.limitations.length >= 1);
      assert.ok(proto.standards.length >= 1);
    }

    // Cross-layer protocols explicitly note OSI mismatch
    assert.ok(getProtocolById('quic')?.osiNote);
    assert.ok(getProtocolById('tls')?.osiNote);
    assert.ok(getProtocolById('pcie')?.osiNote);
    assert.ok(getProtocolById('bluetooth')?.osiNote);
  });

  it('provides conceptual packet/message structures separating visible metadata from protected payloads', () => {
    assert.ok(MESSAGE_STRUCTURES.length >= 8);
    for (const msg of MESSAGE_STRUCTURES) {
      assert.ok(getProtocolById(msg.protocolId), `Unknown protocol ${msg.protocolId} on message ${msg.id}`);
      assert.ok(msg.conceptualLabel.toLowerCase().includes('conceptual'));
      assert.ok(msg.fields.length >= 3);
    }

    const tls = MESSAGE_STRUCTURES.find((m) => m.id === 'tls-handshake');
    assert.ok(tls?.encryptedOnWire);
    assert.ok(tls?.fields.some((f) => f.visibility === 'visible_metadata'));
    assert.ok(tls?.fields.some((f) => f.visibility === 'encrypted_payload'));

    const httpReq = MESSAGE_STRUCTURES.find((m) => m.id === 'http-request');
    assert.ok(httpReq?.encryptedOnWire);
    assert.ok(httpReq?.fields.some((f) => f.visibility === 'encrypted_payload'));
  });
});

describe('Phase 08 variants, playback, dependencies, layout, search, and custom flows', () => {
  it('filters Scenario B distinctly across HTTP/1.1, HTTP/2, and HTTP/3 variants', async () => {
    const web = await loadScenario('browser-to-website');
    assert.ok(web);

    const h1 = filterScenarioGraph(web, 'http1.1');
    const h2 = filterScenarioGraph(web, 'http2');
    const h3 = filterScenarioGraph(web, 'http3');

    assert.ok(h1.edges.some((e) => e.id === 'web-e-nic-h1'));
    assert.ok(!h1.edges.some((e) => e.id === 'web-e-nic-h2'));
    assert.ok(!h1.edges.some((e) => e.id === 'web-e-nic-h3'));

    assert.ok(h2.edges.some((e) => e.id === 'web-e-nic-h2'));
    assert.ok(h3.edges.some((e) => e.id === 'web-e-nic-h3'));
    assert.ok(h3.edges.find((e) => e.id === 'web-e-nic-h3')?.protocolIds.includes('quic'));
  });

  it('steps playback deterministically forward, backward, and clamps boundaries', () => {
    assert.equal(clampStepIndex(6, -2), 0);
    assert.equal(clampStepIndex(6, 99), 5);
    assert.equal(stepNext(6, 0), 1);
    assert.equal(stepNext(6, 5), 5);
    assert.equal(stepPrev(6, 3), 2);
    assert.equal(stepPrev(6, 0), 0);
  });

  it('traces upstream/downstream dependencies and caches deterministic layout', async () => {
    const db = await loadScenario('app-to-database');
    assert.ok(db);

    const deps = traceDependencies('db-planner', db.edges);
    assert.ok(deps.upstreamNodes.has('db-app'));
    assert.ok(deps.upstreamNodes.has('db-parser'));
    assert.ok(deps.downstreamNodes.has('db-exec'));
    assert.ok(deps.downstreamNodes.has('db-storage'));

    const layoutA = computeFlowLayout('db-test', db.nodes, new Set(['db-storage']));
    const layoutB = computeFlowLayout('db-test', db.nodes, new Set(['db-storage']));
    assert.deepEqual(layoutA, layoutB);
    assert.equal(layoutA.nodes.length, db.nodes.length);

    const isolated = filterScenarioGraph(db, null, 'Query Engine');
    assert.ok(isolated.nodes.length >= 2);
    assert.ok(isolated.nodes.every((n) => n.subsystem === 'Query Engine'));
  });

  it('searches across scenarios, protocols, and components and finds atlas-linked scenarios', async () => {
    const web = await loadScenario('browser-to-website');
    assert.ok(web);

    const quicHits = searchObservatory('QUIC', web);
    assert.ok(quicHits.some((r) => r.kind === 'protocol' && r.protocolId === 'quic'));
    assert.ok(quicHits.some((r) => r.kind === 'component'));

    const gpuScenarios = findScenariosForAtlasNode('gpu');
    assert.ok(gpuScenarios.some((s) => s.id === 'gpu-compute'));
    assert.ok(gpuScenarios.some((s) => s.id === 'ai-inference'));
  });

  it('builds real custom flows from catalog paths and refuses disconnected/invalid pairs', () => {
    const real = buildCustomFlowFromCatalog(catalog, 'kubernetes', 'transistor', 'directed');
    assert.equal(real.found, true);
    assert.ok(real.scenario);
    assert.ok(real.scenario.steps.length >= 2);
    const val = validateFlowScenario(real.scenario, validAtlasIds);
    assert.equal(val.valid, true);

    // Self pair refused honestly
    const selfPair = buildCustomFlowFromCatalog(catalog, 'cpu', 'cpu', 'directed');
    assert.equal(selfPair.found, false);
    assert.equal(selfPair.scenario, null);

    // Invalid ID refused honestly
    const invalidPair = buildCustomFlowFromCatalog(catalog, 'cpu', 'ghost-tech', 'directed');
    assert.equal(invalidPair.found, false);
    assert.equal(invalidPair.scenario, null);
  });

  it('sanitizes returnTo paths and round-trips observatory URL parameters', () => {
    assert.equal(sanitizeReturnPath('/?node=cpu'), '/?node=cpu');
    assert.equal(sanitizeReturnPath('//evil.example/x'), '/');
    assert.equal(sanitizeReturnPath('https://evil.example'), '/');

    const url = buildObservatoryUrl({
      scenarioId: 'browser-to-website',
      step: 2,
      variant: 'http3',
      returnTo: '/?node=http',
    });
    const parsed = parseObservatoryParams(new URLSearchParams(url.split('?')[1]));
    assert.equal(parsed.scenarioId, 'browser-to-website');
    assert.equal(parsed.stepIndex, 2);
    assert.equal(parsed.variantId, 'http3');
    assert.equal(parsed.returnTo, '/?node=http');
    assert.equal(DEFAULT_OBSERVATORY_PREFS.viewMode, 'flow');
  });
});
