import { DOMAINS, DOMAIN_IDS, type DomainId } from './graph/types';

/**
 * Single source of truth for MOIRAI visual, semantic, spacing, radius, and motion tokens.
 * Both React Flow (2D Atlas), Three.js (3D Spatial), and UI chrome derive colors and
 * durations from this module so there is no second drifting palette.
 */
export const TOKENS = {
  color: {
    // Neutrals: strictly cool graphite with low saturation
    bgCanvas: '#090b0e',
    bgPanel: '#101318',
    bgSurface: '#161b22',
    bgSurfaceHover: '#1c222b',
    bgInset: '#0c0f14',
    bgBand: '#0e1116',

    borderSubtle: '#1e242e',
    borderHairline: '#232a35',
    borderStrong: '#323b4a',

    textPrimary: '#e6eaf0',
    textStrong: '#f0f3f7',
    textSecondary: '#b0b9c6',
    textMuted: '#8893a3',
    textSubtle: '#6f7b8d',

    // Active selection & primary instrument actions (crimson)
    accent: '#be123c',
    accentBright: '#e11d48',
    accentText: '#fda4af',
    accentTint: '#211118',
    accentBorder: '#5a2936',

    // Distinct semantic status colors (never reuse primary crimson for errors)
    error: '#ef4444',
    errorBg: '#1c1113',
    errorBorder: '#5c2629',
    errorText: '#fca5a5',

    warning: '#d99b38',
    warningBg: '#19150e',
    warningBorder: '#524022',
    warningText: '#f0cf8e',

    success: '#38a169',
    successBg: '#0e1914',
    successBorder: '#234a35',
    successText: '#86efac',

    // Edge & canvas support neutrals
    edgeMuted: '#344052',
    edgeActive: '#cbd3df',
    gridMajor: '#222a36',
    gridMinor: '#141922',

    // Spatial lighting neutral temperatures
    lightHemiSky: '#94acc9',
    lightHemiGround: '#141820',
    lightKeyWarm: '#f4e8d8',
    lightRimCool: '#8ca7c9',
  },

  radius: {
    control: '2px',
    panel: '2px',
    inner: '1px',
  },

  spacing: {
    topBarHeightPx: 44,
    sidebarWidthPx: 260,
    inspectorWidthPx: 320,
    minTouchTargetPx: 36,
  },

  motion: {
    /** Control feedback (hover, press, toggles): 100–150 ms */
    controlMs: 120,
    /** Panel, drawer, dialog, and view transitions: 180–240 ms */
    panelMs: 200,
    /** Interruptible graph framing & camera glides: 250–400 ms */
    framingMs: 320,
    /** Shared precision settling curve */
    ease: [0.16, 1, 0.3, 1] as const,
    easeCss: 'cubic-bezier(0.16, 1, 0.3, 1)',
  },
} as const;

export const DOMAIN_COLOR_MAP: Record<DomainId, string> = DOMAIN_IDS.reduce(
  (acc, id) => {
    acc[id] = DOMAINS[id].color;
    return acc;
  },
  {} as Record<DomainId, string>,
);

/**
 * Returns 0 ms when reduced motion is preferred so JS/React Flow/Three.js transitions
 * settle immediately without spatial displacement.
 */
export function getMotionDurationMs(baseMs: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : baseMs;
}

/**
 * Convenience reader for browser reduced-motion media query (SSR-safe).
 */
export function queryPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export type NodeVisualState =
  | 'selected'
  | 'path-start'
  | 'path-target'
  | 'path-step'
  | 'focus-anchor'
  | 'focus-expanded'
  | 'neighbor'
  | 'default';

export interface NodeStateTokens {
  borderColor: string;
  bgColor: string;
  glyph: string | null;
  label: string | null;
  emphasis: 'strong' | 'medium' | 'subtle';
}

/**
 * Shared visual semantics for node states so Atlas (2D) and Spatial (3D) distinguish
 * selection, path endpoints, focus anchors, and neighbors consistently without color alone.
 */
export function getNodeStateVisuals(
  state: NodeVisualState,
  domainBorderColor: string,
  stepIndex?: number | null,
): NodeStateTokens {
  switch (state) {
    case 'selected':
      return {
        borderColor: TOKENS.color.accentBright,
        bgColor: TOKENS.color.accentTint,
        glyph: '■',
        label: 'Selected',
        emphasis: 'strong',
      };
    case 'path-start':
      return {
        borderColor: TOKENS.color.accentBright,
        bgColor: '#1b1116',
        glyph: '▲',
        label: 'Start',
        emphasis: 'strong',
      };
    case 'path-target':
      return {
        borderColor: TOKENS.color.accentBright,
        bgColor: '#1b1116',
        glyph: '◆',
        label: 'Target',
        emphasis: 'strong',
      };
    case 'path-step':
      return {
        borderColor: TOKENS.color.accentBright,
        bgColor: '#1b1116',
        glyph: '●',
        label: stepIndex !== undefined && stepIndex !== null ? `Step ${stepIndex}` : 'Path',
        emphasis: 'medium',
      };
    case 'focus-anchor':
      return {
        borderColor: TOKENS.color.accentText,
        bgColor: '#1d1217',
        glyph: '◎',
        label: 'Anchor',
        emphasis: 'strong',
      };
    case 'focus-expanded':
      return {
        borderColor: domainBorderColor,
        bgColor: '#161d26',
        glyph: '+',
        label: 'Expanded',
        emphasis: 'medium',
      };
    case 'neighbor':
      return {
        borderColor: domainBorderColor,
        bgColor: '#151b24',
        glyph: null,
        label: null,
        emphasis: 'medium',
      };
    default:
      return {
        borderColor: '#27303d',
        bgColor: '#10141a',
        glyph: null,
        label: null,
        emphasis: 'subtle',
      };
  }
}
