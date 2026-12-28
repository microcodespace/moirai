export type ViewMode = 'atlas' | 'spatial';

export type SpatialLabelTier = 'domains' | 'major' | 'all';

export interface WebGLSupportInfo {
  supported: boolean;
  isSoftwareGl: boolean;
  reason?: string;
}

/**
 * Distance-based label tier preventing unreadable label soup at overview range
 * while revealing individual technology names on approach.
 */
export function computeSpatialLabelTier(cameraDistance: number): SpatialLabelTier {
  if (cameraDistance > 78) return 'domains';
  if (cameraDistance > 44) return 'major';
  return 'all';
}

/**
 * Computes frame-rate independent exponential damping factor.
 * Returns 1 immediately when reduced motion is requested so transitions snap cleanly.
 */
export function computeDampingAlpha(
  deltaSeconds: number,
  lambda: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion) return 1;
  return 1 - Math.exp(-lambda * Math.min(Math.max(deltaSeconds, 0), 0.1));
}

/**
 * Probes WebGL2 / WebGL1 availability and detects software rasterizers
 * (SwiftShader, llvmpipe, WARP) using the renderer string — never the user agent.
 * Safely releases the probe context immediately after inspection.
 */
export function detectWebGLSupport(
  canvasFactory: () => HTMLCanvasElement | null = () =>
    typeof document !== 'undefined' ? document.createElement('canvas') : null,
): WebGLSupportInfo {
  const canvas = canvasFactory();
  if (!canvas) {
    return {
      supported: false,
      isSoftwareGl: false,
      reason: 'Canvas API is unavailable in this environment.',
    };
  }

  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try {
    gl =
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
  } catch {
    gl = null;
  }

  if (!gl) {
    return {
      supported: false,
      isSoftwareGl: false,
      reason: 'WebGL is disabled or unsupported by this browser and GPU.',
    };
  }

  let rendererString = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    rendererString = String(gl.getParameter(param) ?? '');
  } catch {
    rendererString = '';
  } finally {
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore cleanup errors on already-lost contexts
    }
  }

  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
    rendererString,
  );

  return {
    supported: true,
    isSoftwareGl,
  };
}
