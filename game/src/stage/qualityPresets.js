// Quality presets for the sea stage, and the automatic choice that degrades when frames run long.
// low: no shadows or post, pixel ratio 1. medium: 1024 shadows and bloom. high: 2048 shadows, full post,
// pixel ratio up to 2. ultra: 3x supersampling, 4096 soft shadows, denser waves, four times the particles,
// light cones, a mirrored reflection on the sea.

export const QUALITY_LEVELS = ['low', 'medium', 'high', 'ultra'];

const PRESETS = {
  low: {
    level: 'low', pixelRatio: 1, minPixelRatio: 1, shadows: false, shadowSize: 0, lanternShadow: false, shadowRadius: 0,
    post: false, bloom: false, grain: false, bloomLevels: 0, msaa: 0,
    seaRings: 180, seaSpokes: 128, seaWaves: 4, fragmentWaves: 4,
    particles: 0.5, lightCones: false, reflection: false, clouds: 2,
  },
  medium: {
    level: 'medium', pixelRatio: 1.5, minPixelRatio: 1, shadows: true, shadowSize: 1024, lanternShadow: false, shadowRadius: 3,
    post: true, bloom: true, grain: false, bloomLevels: 4, msaa: 4,
    seaRings: 280, seaSpokes: 192, seaWaves: 6, fragmentWaves: 6,
    particles: 1, lightCones: false, reflection: false, clouds: 3,
  },
  high: {
    level: 'high', pixelRatio: 2, minPixelRatio: 1, shadows: true, shadowSize: 2048, lanternShadow: true, shadowRadius: 4,
    post: true, bloom: true, grain: true, bloomLevels: 5, msaa: 4,
    seaRings: 400, seaSpokes: 256, seaWaves: 7, fragmentWaves: 8,
    particles: 1, lightCones: true, reflection: true, clouds: 4,
  },
  ultra: {
    level: 'ultra', pixelRatio: 3, minPixelRatio: 3, shadows: true, shadowSize: 4096, lanternShadow: true, shadowRadius: 6,
    post: true, bloom: true, grain: true, bloomLevels: 6, msaa: 2,
    seaRings: 640, seaSpokes: 384, seaWaves: 8, fragmentWaves: 10,
    particles: 4, lightCones: true, reflection: true, clouds: 5,
  },
};

/** The preset for a level; anything unknown reads as 'high'. */
export function presetFor(level) {
  return PRESETS[level] ?? PRESETS.high;
}

/** Pick a starting level from what the GPU says it is. */
export function guessLevel(gl) {
  let name = '';
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  } catch { name = ''; }
  if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
  if (/intel|mali|adreno|powervr|apple m1|uhd|iris/.test(name)) return 'medium';
  return 'high';
}

/**
 * Watches frame times while the level is automatic. Every window of 90 frames it averages the frame time;
 * two slow windows in a row step the level down one. It never steps up on its own.
 */
export function createFrameWatch(onStepDown) {
  let sum = 0;
  let count = 0;
  let slowWindows = 0;
  let cooldown = 120;
  return {
    sample(ms) {
      if (cooldown > 0) { cooldown -= 1; return; }
      sum += Math.min(ms, 100);
      count += 1;
      if (count < 90) return;
      const average = sum / count;
      sum = 0;
      count = 0;
      slowWindows = average > 24 ? slowWindows + 1 : 0;
      if (slowWindows >= 2) {
        slowWindows = 0;
        cooldown = 180;
        onStepDown();
      }
    },
    reset() { sum = 0; count = 0; slowWindows = 0; cooldown = 120; },
  };
}

/** One level below, or the same at the bottom. */
export function levelBelow(level) {
  const index = QUALITY_LEVELS.indexOf(level);
  return QUALITY_LEVELS[Math.max(0, index - 1)];
}
