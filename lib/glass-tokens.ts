/**
 * Shared liquid-glass surface tokens and motion constants for MOIRAI Phase 10.
 * Used selectively for navigation, floating inspectors, compact selectors, and menus.
 * Long-form prose always sits on solid graphite surfaces.
 */

export const GLASS_TOKENS = {
  bg: 'rgba(13, 17, 24, 0.72)',
  bgScrolled: 'rgba(11, 14, 20, 0.86)',
  bgSolidFallback: '#0d1118',
  border: 'rgba(226, 232, 240, 0.11)',
  borderActive: 'rgba(56, 189, 248, 0.45)',
  highlight: 'rgba(255, 255, 255, 0.08)',
  shadow: '0 10px 30px rgba(0, 0, 0, 0.42)',
  blurPx: 14,
  cyanAccent: '#56c2d6',
  cyanTint: 'rgba(56, 189, 248, 0.12)',
} as const;

export const MOTION_TIMINGS = {
  /** Buttons, toggles, selectors: 150–200ms */
  controlMs: 170,
  /** Panels, menus, section swaps: 250–400ms */
  sectionMs: 320,
  /** Hero 3-stage reveal completes strictly within 900ms */
  heroRevealTotalMs: 850,
  ease: [0.16, 1, 0.3, 1] as const,
} as const;
