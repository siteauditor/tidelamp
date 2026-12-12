// Post: the scene renders into a half-float target, a bright pass feeds a chain of downsampled blurs that are
// added back up (bloom), and one composite pass adds the bloom, grades colour per act, darkens the corners,
// adds a little film grain, then tone maps (ACES) and writes sRGB to the screen.
import {
  WebGLRenderTarget, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, OrthographicCamera, Scene, ShaderMaterial,
  Vector2, Vector3, AdditiveBlending, NoBlending, LinearSRGBColorSpace,
} from 'three';

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BRIGHT = /* glsl */ `
uniform sampler2D tInput;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tInput, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float w = max(soft, l - uThreshold) / max(l, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(40.0)), 1.0);
}
`;

// 13-tap downsample (Jimenez 2014), which keeps bright points from flickering as they move
const DOWN = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 t = uTexel;
  vec3 a = texture2D(tInput, vUv + t * vec2(-2, -2)).rgb;
  vec3 b = texture2D(tInput, vUv + t * vec2(0, -2)).rgb;
  vec3 c = texture2D(tInput, vUv + t * vec2(2, -2)).rgb;
  vec3 d = texture2D(tInput, vUv + t * vec2(-2, 0)).rgb;
  vec3 e = texture2D(tInput, vUv).rgb;
  vec3 f = texture2D(tInput, vUv + t * vec2(2, 0)).rgb;
  vec3 g = texture2D(tInput, vUv + t * vec2(-2, 2)).rgb;
  vec3 h = texture2D(tInput, vUv + t * vec2(0, 2)).rgb;
  vec3 i = texture2D(tInput, vUv + t * vec2(2, 2)).rgb;
  vec3 j = texture2D(tInput, vUv + t * vec2(-1, -1)).rgb;
  vec3 k = texture2D(tInput, vUv + t * vec2(1, -1)).rgb;
  vec3 l = texture2D(tInput, vUv + t * vec2(-1, 1)).rgb;
  vec3 m = texture2D(tInput, vUv + t * vec2(1, 1)).rgb;
  vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  gl_FragColor = vec4(o, 1.0);
}
`;

// 9-tap tent upsample, added onto the level above
const UP = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
void main() {
  vec2 t = uTexel;
  vec3 s = texture2D(tInput, vUv).rgb * 4.0;
  s += (texture2D(tInput, vUv + t * vec2(-1, 0)).rgb + texture2D(tInput, vUv + t * vec2(1, 0)).rgb
      + texture2D(tInput, vUv + t * vec2(0, -1)).rgb + texture2D(tInput, vUv + t * vec2(0, 1)).rgb) * 2.0;
  s += texture2D(tInput, vUv + t * vec2(-1, -1)).rgb + texture2D(tInput, vUv + t * vec2(1, -1)).rgb
      + texture2D(tInput, vUv + t * vec2(-1, 1)).rgb + texture2D(tInput, vUv + t * vec2(1, 1)).rgb;
  gl_FragColor = vec4(s / 16.0 * uWeight, 1.0);
}
`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uBloom;
uniform float uUseBloom;
uniform float uExposure;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;
uniform float uGrain;
uniform float uTime;
uniform float uDesaturate;
uniform float uWarmth;
uniform vec2 uResolution;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.31) * 43758.5453); }
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uUseBloom > 0.5) c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExposure;
  #ifdef TONE_MAPPING
  c = toneMapping(c);
  #endif
  // grade in display-ish space: split toning, contrast round mid grey, saturation
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += uShadowTint * (1.0 - smoothstep(0.0, 0.45, luma)) + uHighTint * smoothstep(0.25, 0.9, luma);
  c += vec3(0.05, 0.02, -0.03) * uWarmth * smoothstep(0.1, 0.8, luma);
  c = (c - 0.18) * uContrast + 0.18;
  luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, uSaturation * (1.0 - uDesaturate));
  // vignette, a touch oval for the 16:10 frame
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.78);
  c *= mix(1.0, smoothstep(0.82, 0.18, length(q)), uVignette);
  c = max(c, 0.0);
  c += (hash(vUv * uResolution) - 0.5) * uGrain;
  gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
}
`;

function quadMaterial(fragmentShader, uniforms, blending = NoBlending) {
  return new ShaderMaterial({ uniforms, vertexShader: QUAD_VERTEX, fragmentShader, depthTest: false, depthWrite: false, blending });
}

/** Build the post chain for a renderer. */
export function createPost(renderer) {
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(quad);
  const quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const bright = quadMaterial(BRIGHT, { tInput: { value: null }, uThreshold: { value: 1.0 }, uKnee: { value: 0.45 } });
  const down = quadMaterial(DOWN, { tInput: { value: null }, uTexel: { value: new Vector2() } });
  const up = quadMaterial(UP, { tInput: { value: null }, uTexel: { value: new Vector2() }, uWeight: { value: 1 } }, AdditiveBlending);
  const composite = quadMaterial(COMPOSITE, {
    tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0.32 }, uUseBloom: { value: 1 }, uExposure: { value: 1 },
    uShadowTint: { value: new Vector3() }, uHighTint: { value: new Vector3() }, uSaturation: { value: 1 }, uContrast: { value: 1 },
    uVignette: { value: 0.6 }, uGrain: { value: 0.025 }, uTime: { value: 0 }, uDesaturate: { value: 0 }, uWarmth: { value: 0 },
    uResolution: { value: new Vector2(1, 1) },
  });

  let sceneTarget = null;
  let levels = [];
  let preset = null;
  const size = new Vector2();

  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCamera);
  };

  const rebuild = () => {
    sceneTarget?.dispose();
    for (const level of levels) level.dispose();
    levels = [];
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);
    sceneTarget = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: preset.msaa, depthBuffer: true });
    sceneTarget.texture.colorSpace = LinearSRGBColorSpace;
    let lw = Math.max(1, Math.floor(w / 2));
    let lh = Math.max(1, Math.floor(h / 2));
    for (let i = 0; i < preset.bloomLevels; i += 1) {
      const target = new WebGLRenderTarget(lw, lh, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
      levels.push(target);
      lw = Math.max(1, Math.floor(lw / 2));
      lh = Math.max(1, Math.floor(lh / 2));
    }
    composite.uniforms.uResolution.value.set(w, h);
  };

  return {
    state: composite.uniforms,
    get enabled() { return Boolean(preset?.post); },
    setPreset(next) {
      preset = next;
      composite.uniforms.uUseBloom.value = next.bloom ? 1 : 0;
      composite.uniforms.uGrain.value = next.grain ? 0.022 : 0;
      if (next.post) rebuild();
    },
    resize() { if (preset?.post) rebuild(); },
    setGrade(grade) {
      composite.uniforms.uShadowTint.value.set(...grade.shadows);
      composite.uniforms.uHighTint.value.set(...grade.highlights);
      composite.uniforms.uSaturation.value = grade.saturation;
      composite.uniforms.uContrast.value = grade.contrast;
      composite.uniforms.uExposure.value = grade.exposure;
    },
    /** Render the scene through the chain to the screen. */
    render(scene, camera, time) {
      renderer.getDrawingBufferSize(size);
      if (!sceneTarget || sceneTarget.width !== size.x || sceneTarget.height !== size.y) rebuild();
      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);
      if (preset.bloom && levels.length) {
        bright.uniforms.tInput.value = sceneTarget.texture;
        pass(bright, levels[0]);
        for (let i = 1; i < levels.length; i += 1) {
          down.uniforms.tInput.value = levels[i - 1].texture;
          down.uniforms.uTexel.value.set(1 / levels[i - 1].width, 1 / levels[i - 1].height);
          pass(down, levels[i]);
        }
        renderer.autoClear = false;
        for (let i = levels.length - 1; i > 0; i -= 1) {
          up.uniforms.tInput.value = levels[i].texture;
          up.uniforms.uTexel.value.set(1 / levels[i].width, 1 / levels[i].height);
          up.uniforms.uWeight.value = 0.9;
          pass(up, levels[i - 1]);
        }
        renderer.autoClear = true;
        composite.uniforms.tBloom.value = levels[0].texture;
      }
      composite.uniforms.tScene.value = sceneTarget.texture;
      composite.uniforms.uTime.value = time % 100;
      pass(composite, null);
    },
    dispose() {
      sceneTarget?.dispose();
      for (const level of levels) level.dispose();
      quad.geometry.dispose();
      bright.dispose(); down.dispose(); up.dispose(); composite.dispose();
    },
  };
}
