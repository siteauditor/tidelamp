// Particles in depth: lantern embers, spray thrown up where things meet the water, and banks of mist drifting
// low over the sea. Every particle is a billboard whose whole life runs in the vertex shader from its seed and
// the clock, so nothing is updated on the CPU. Each kind comes in a back layer, drawn before the actors, and
// a front layer drawn after them (the actor pictures write no depth, so the split is what puts them between).
import {
  InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, Mesh, ShaderMaterial, Color, Group, Vector3,
  Vector4, AdditiveBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, AddEquation,
} from 'three';
import { groundAt } from './stageLayout.js';
import { mulberry } from './stageRandom.js';

const MAX_EMIT = 8;
const EMBER = 0;
const SPRAY = 1;
const MIST = 2;

const VERTEX = /* glsl */ `
attribute vec3 aBase;
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uWind;
uniform float uWater;
uniform vec4 uEmit[${MAX_EMIT}];
uniform float uEmitCount;
uniform vec3 uLamp;
varying vec2 vQuad;
varying float vAlpha;
void main() {
  vec3 p = aBase;
  float t = fract(uTime * aSeed.y + aSeed.x);
  float size = aSeed.z;
  float alpha = 1.0;
#if KIND == 0
  // embers: those seeded at the lantern rise from it; the rest drift through the air, winking
  if (aSeed.w > 0.6) p = uLamp + vec3((aSeed.w - 0.8) * 0.5, 0.0, (fract(aSeed.w * 7.0) - 0.5) * 0.5);
  p += uWind * t * 5.0 + vec3(sin(uTime * 1.7 + aSeed.w * 30.0) * 0.35, t * 3.2, cos(uTime * 1.3 + aSeed.w * 20.0) * 0.35);
  alpha = smoothstep(0.0, 0.08, t) * (1.0 - t) * (0.55 + 0.45 * sin(uTime * 9.0 + aSeed.w * 50.0));
#elif KIND == 1
  // spray: thrown up from the ring round something in the water and falling back into it
  int i = int(mod(floor(aSeed.w * 97.0), max(uEmitCount, 1.0)));
  vec4 e = uEmit[i];
  float a = aSeed.w * 6.2831 + aSeed.x * 3.0;
  vec3 start = vec3(e.x + cos(a) * e.z, uWater, e.y + sin(a) * e.z);
  vec3 velocity = vec3(cos(a) * 0.7, 1.6 + aSeed.y * 3.0, sin(a) * 0.7);
  float s = t * 0.9;
  p = start + velocity * s + vec3(0.0, -4.9 * s * s, 0.0) + uWind * s;
  alpha = e.w * smoothstep(0.0, 0.04, t) * (1.0 - t) * step(uWater - 0.02, p.y) * step(0.5, fract(aSeed.w * 13.0 + floor(uTime * aSeed.y + aSeed.x) * 0.37));
#else
  // mist: wide soft banks drifting with the wind, wrapping round a stretch of sea, breathing in and out
  vec3 drift = uWind * mod(uTime * aSeed.y + aSeed.x * 60.0, 60.0);
  p += drift - uWind * 30.0;
  alpha = (0.55 + 0.45 * sin(uTime * 0.21 + aSeed.w * 10.0)) * smoothstep(0.0, 8.0, 30.0 - abs(dot(drift - uWind * 30.0, normalize(uWind + 1e-5))));
#endif
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  vQuad = position.xy * 2.0;
  vAlpha = alpha * exp(-max(-mv.z - 40.0, 0.0) * 0.006);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vQuad;
varying float vAlpha;
void main() {
  float d = length(vQuad);
  float soft = smoothstep(1.0, 0.0, d);
#if KIND == 2
  soft = soft * soft * (3.0 - 2.0 * soft);
#else
  soft = soft * soft;
#endif
  float a = soft * vAlpha * uOpacity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(uColor * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** One layer of one kind: an instanced quad whose instances carry a base point and a seed. */
function makeLayer(kind, count, place, rng, { order, additive }) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const base = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const point = new Vector3();
  for (let i = 0; i < count; i += 1) {
    const size = place(point, rng);
    base.set([point.x, point.y, point.z], i * 3);
    seed.set([rng(), size.speed, size.size, rng()], i * 4);
  }
  geometry.setAttribute('aBase', new InstancedBufferAttribute(base, 3));
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = count;
  const material = new ShaderMaterial({
    defines: { KIND: kind },
    uniforms: {
      uTime: { value: 0 }, uWind: { value: new Vector3(1, 0, 0) }, uWater: { value: 0 },
      uEmit: { value: Array.from({ length: MAX_EMIT }, () => new Vector4()) }, uEmitCount: { value: 0 },
      uLamp: { value: new Vector3() }, uColor: { value: new Color() }, uOpacity: { value: 1 },
    },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: false,
    blending: additive ? AdditiveBlending : CustomBlending,
    blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

/** A random point on the water seen at stage pixel (sx, sy), raised by `lift` metres. */
function screenPoint(out, rng, xMin, xMax, yMin, yMax, liftMin, liftMax) {
  const p = groundAt(xMin + rng() * (xMax - xMin), yMin + rng() * (yMax - yMin));
  return out.set(p.x, liftMin + rng() * (liftMax - liftMin), p.z);
}

/** Build the particles for a preset; `wind` is the swell's direction on the water. */
export function createParticles({ preset, seed, wind }) {
  const group = new Group();
  const windDir = new Vector3(wind.x, 0, wind.z).normalize();
  let layers = [];

  const build = (p) => {
    for (const layer of layers) { group.remove(layer); layer.geometry.dispose(); layer.material.dispose(); }
    const rng = mulberry(seed ^ 0x7e11);
    const k = p.particles;
    const n = (count) => Math.max(4, Math.round(count * k));
    layers = [
      // embers: tiny and far behind the foes, and big out-of-focus motes right in front of the lens
      makeLayer(EMBER, n(50), (out, r) => { screenPoint(out, r, 0, 1280, 322, 420, 0.4, 5); return { size: 0.07 + r() * 0.08, speed: 0.05 + r() * 0.08 }; }, rng, { order: -3, additive: true }),
      makeLayer(EMBER, n(26), (out, r) => { screenPoint(out, r, 0, 1280, 470, 760, 0.3, 2.2); return { size: 0.035 + r() * 0.05, speed: 0.06 + r() * 0.1 }; }, rng, { order: 6, additive: true }),
      // spray round everything in the water (keeper, pole, foes)
      makeLayer(SPRAY, n(110), (out, r) => { out.set(0, 0, 0); return { size: 0.035 + r() * 0.05, speed: 0.35 + r() * 0.5 }; }, rng, { order: 5, additive: false }),
      // mist: far banks behind the foes and thin veils between them and the camera
      makeLayer(MIST, n(16), (out, r) => { screenPoint(out, r, -200, 1480, 330, 404, 0.2, 2.5); return { size: 18 + r() * 22, speed: 0.012 + r() * 0.02 }; }, rng, { order: -4, additive: false }),
      makeLayer(MIST, n(10), (out, r) => { screenPoint(out, r, -200, 1480, 445, 640, 0.0, 1.0); return { size: 4 + r() * 5, speed: 0.02 + r() * 0.03 }; }, rng, { order: 7, additive: false }),
    ];
    const opacities = [0.9, 0.85, 0.6, 0.13, 0.075];
    layers.forEach((layer, index) => {
      layer.material.uniforms.uWind.value.copy(windDir).multiplyScalar(index >= 3 ? 1 : 0.35);
      layer.material.uniforms.uOpacity.value = opacities[index];
      group.add(layer);
    });
    layers.kind = [EMBER, EMBER, SPRAY, MIST, MIST];
  };
  build(preset);

  const emitters = [];
  let palette = null;
  const particles = {
    group,
    setPreset(p) { build(p); if (palette) particles.setPalette(palette); },
    setPalette(p) {
      palette = p;
      layers.forEach((layer, index) => {
        const kind = layers.kind[index];
        const colour = layer.material.uniforms.uColor.value;
        if (kind === EMBER) colour.copy(p.lantern).multiplyScalar(3.2);
        else if (kind === SPRAY) colour.copy(p.foam).multiplyScalar(0.55);
        else colour.copy(p.fog).lerp(p.moon, 0.25).multiplyScalar(1.4 * p.mist);
      });
    },
    /** Once a frame: the clock, the water level, the lantern, and the foam list as spray sources. */
    update(time, waterY, lamp, foam) {
      emitters.length = 0;
      for (const f of foam) if (emitters.length < MAX_EMIT && f.strength > 0) emitters.push(f);
      for (const layer of layers) {
        const u = layer.material.uniforms;
        u.uTime.value = time;
        u.uWater.value = waterY;
        u.uLamp.value.copy(lamp);
        u.uEmitCount.value = emitters.length;
        emitters.forEach((f, i) => u.uEmit.value[i].set(f.x, f.z, f.radius, Math.min(1, f.strength)));
      }
    },
    dispose() {
      for (const layer of layers) { layer.geometry.dispose(); layer.material.dispose(); }
    },
  };
  return particles;
}

