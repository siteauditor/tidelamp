// The WebGL renderer on the interface's canvas: antialiased, sRGB output, ACES filmic tone mapping and soft
// shadows. It owns the canvas's drawing size: 1280x800 stage pixels times the pixel ratio the quality allows,
// following how large the interface has scaled the stage on screen.
import { WebGLRenderer, SRGBColorSpace, ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { STAGE_WIDTH, STAGE_HEIGHT } from './stageLayout.js';

/** Build the renderer; throws if WebGL is not available, which sends the interface to its flat backdrop. */
export function createStageRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0x05080c, 1);

  let preset = null;
  let ratio = 0;

  /** The pixel ratio for the current preset and the size the stage is drawn at on screen. */
  const wantedRatio = () => {
    const rect = canvas.getBoundingClientRect();
    const onScreen = rect.width > 0 ? rect.width / STAGE_WIDTH : 1;
    const device = (window.devicePixelRatio || 1) * onScreen;
    if (preset.level === 'ultra') return Math.max(preset.minPixelRatio, Math.min(device, 4));
    return Math.max(preset.minPixelRatio, Math.min(device, preset.pixelRatio));
  };

  return {
    renderer,
    gl: renderer.getContext(),
    setPreset(next) {
      preset = next;
      renderer.shadowMap.enabled = next.shadows;
      renderer.shadowMap.needsUpdate = true;
      ratio = 0;
      return this.fit();
    },
    /** Resize the drawing buffer when the stage scale or preset changes; returns true when it changed. */
    fit() {
      const next = Math.round(wantedRatio() * 100) / 100;
      if (next === ratio) return false;
      ratio = next;
      renderer.setPixelRatio(ratio);
      renderer.setSize(STAGE_WIDTH, STAGE_HEIGHT, false);
      return true;
    },
    get ratio() { return ratio; },
    dispose() {
      renderer.dispose();
    },
  };
}
