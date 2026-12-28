import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOMAIN_COLOR_MAP,
  TOKENS,
  getMotionDurationMs,
  getNodeStateVisuals,
} from '../lib/design-tokens';
import {
  DOMAIN_IDS,
  DOMAINS,
  RELATIONSHIP_TYPES,
  getNodeRelations,
  groupRelationsByType,
  loadCatalog,
} from '../lib/graph';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

describe('MOIRAI design tokens & shared state semantics', () => {
  it('defines valid #rrggbb hex values for Three.js, React Flow, and UI tokens', () => {
    for (const [key, value] of Object.entries(TOKENS.color)) {
      assert.match(value, HEX_COLOR_RE, `Token "${key}" (${value}) must be a 6-digit hex color`);
    }
  });

  it('keeps semantic error, warning, success, and primary crimson distinct', () => {
    const unique = new Set([
      TOKENS.color.accent,
      TOKENS.color.error,
      TOKENS.color.warning,
      TOKENS.color.success,
    ]);
    assert.equal(unique.size, 4, 'accent, error, warning, and success colors must be distinct');
  });

  it('maps all 8 catalog domains from the single DOMAINS source', () => {
    for (const id of DOMAIN_IDS) {
      assert.equal(DOMAIN_COLOR_MAP[id], DOMAINS[id].color);
      assert.match(DOMAIN_COLOR_MAP[id], HEX_COLOR_RE);
    }
  });

  it('returns non-hue-only glyph and label cues for active node states', () => {
    const selected = getNodeStateVisuals('selected', '#4e79a1');
    const start = getNodeStateVisuals('path-start', '#4e79a1');
    const target = getNodeStateVisuals('path-target', '#4e79a1');
    const step = getNodeStateVisuals('path-step', '#4e79a1', 2);
    const anchor = getNodeStateVisuals('focus-anchor', '#4e79a1');
    const expanded = getNodeStateVisuals('focus-expanded', '#4e79a1');

    assert.ok(selected.glyph && selected.label);
    assert.ok(start.glyph && start.label === 'Start');
    assert.ok(target.glyph && target.label === 'Target');
    assert.ok(step.glyph && step.label === 'Step 2');
    assert.ok(anchor.glyph && anchor.label === 'Anchor');
    assert.ok(expanded.glyph && expanded.label === 'Expanded');
    // Distinct glyphs so color alone is never required
    assert.notEqual(start.glyph, target.glyph);
    assert.notEqual(anchor.glyph, selected.glyph);
  });

  it('enforces bounded motion durations and snaps to 0ms under reduced motion', () => {
    assert.ok(TOKENS.motion.controlMs >= 100 && TOKENS.motion.controlMs <= 150);
    assert.ok(TOKENS.motion.panelMs >= 180 && TOKENS.motion.panelMs <= 240);
    assert.ok(TOKENS.motion.framingMs >= 250 && TOKENS.motion.framingMs <= 400);

    assert.equal(getMotionDurationMs(TOKENS.motion.controlMs, true), 0);
    assert.equal(getMotionDurationMs(TOKENS.motion.panelMs, true), 0);
    assert.equal(getMotionDurationMs(TOKENS.motion.framingMs, true), 0);

    assert.equal(getMotionDurationMs(TOKENS.motion.framingMs, false), TOKENS.motion.framingMs);
  });

  it('groups real catalog relationships by type without dropping or duplicating edges', () => {
    const catalog = loadCatalog();
    assert.equal(catalog.nodes.length, 68);
    assert.equal(catalog.edges.length, 112);

    const relations = getNodeRelations('cpu', catalog);
    const totalRaw = relations.outgoing.length + relations.incoming.length;
    const grouped = groupRelationsByType(
      relations.outgoing,
      relations.incoming,
      RELATIONSHIP_TYPES,
    );

    const flat = grouped.flatMap((g) => g.entries);
    assert.equal(flat.length, totalRaw);
    const uniqueEdgeIds = new Set(flat.map((e) => e.edge.id));
    assert.equal(uniqueEdgeIds.size, totalRaw);

    // Each bucket strictly matches its declared relationship type
    for (const group of grouped) {
      assert.ok(group.entries.every((e) => e.edge.type === group.type));
    }
  });
});
