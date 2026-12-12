// The sea: summed Gerstner waves on a polar grid that is dense near the action and sparse to the horizon.
// The fragment shader rebuilds the normal per pixel from the same waves plus finer ones, tints by the depth
// over the seabed, reflects the sky by fresnel, draws the moon's glitter path and the lantern's highlight,
// and lays foam where things meet the water. `waveAt` gives the same swell on the CPU so floating things
// bob and tilt with it.
import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Color, Vector3, Vector4, Matrix4 } from 'three';
import { SKY_GLSL } from './skyDome.js';
import { mulberry } from './stageRandom.js';

const MAX_WAVES = 8;
const MAX_FOAM = 14;
const GRAVITY = 9.8;

/** The swell: direction, wavelength, amplitude, steepness. The first ones carry the most weight. */
function buildWaves(seed) {
  const rng = mulberry(seed ^ 0x3a7e);
  const base = -0.5 + rng() * 0.3;
  const spec = [
    [0.0, 26, 0.2, 0.5], [0.45, 17, 0.14, 0.55], [-0.5, 11.5, 0.075, 0.6], [0.9, 7.8, 0.05, 0.6],
    [-1.1, 5.3, 0.032, 0.65], [0.25, 3.7, 0.022, 0.7], [1.5, 2.6, 0.014, 0.7], [-0.25, 1.9, 0.01, 0.7],
  ];
  return spec.map(([angle, length, amplitude, steep], i) => {
    const a = base + angle + (rng() - 0.5) * 0.2;
    const k = (2 * Math.PI) / length;
    return { dx: Math.cos(a), dz: Math.sin(a), k, amplitude, steep: steep / (k * amplitude * MAX_WAVES), omega: Math.sqrt(GRAVITY * k), phase: rng() * Math.PI * 2, index: i };
  });
}

/** A polar grid: rings close together near the centre and far apart out to the horizon. */
function polarGrid(centreX, centreZ, rings, spokes, radius) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const r = radius * Math.pow(t, 3.2) + t * 1.5;
    for (let j = 0; j < spokes; j += 1) {
      const a = (j / spokes) * Math.PI * 2;
      positions.push(centreX + Math.cos(a) * r, 0, centreZ + Math.sin(a) * r);
    }
  }
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < spokes; j += 1) {
      const a = i * spokes + j;
      const b = i * spokes + ((j + 1) % spokes);
      const c = (i + 1) * spokes + j;
      const d = (i + 1) * spokes + ((j + 1) % spokes);
      // counter-clockwise seen from above, so the surface faces the sky
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uLevel;
uniform float uCalm;
uniform vec4 uWaveA[${MAX_WAVES}];
uniform vec4 uWaveB[${MAX_WAVES}];
varying vec3 vWorld;
varying float vCrest;
void main() {
  vec3 p = position;
  float dist = length(p.xz - cameraPosition.xz);
  float fade = (1.0 - smoothstep(120.0, 700.0, dist)) * uCalm;
  vec3 disp = vec3(0.0);
  float crest = 0.0;
  for (int i = 0; i < SEA_WAVES; i++) {
    vec4 a = uWaveA[i];
    vec4 b = uWaveB[i];
    float f = a.z * dot(a.xy, p.xz) - b.y * uTime + b.z;
    float amp = a.w * fade;
    disp.x += b.x * amp * a.x * cos(f);
    disp.z += b.x * amp * a.y * cos(f);
    disp.y += amp * sin(f);
    crest += b.x * a.z * amp * sin(f);
  }
  vec3 world = p + disp + vec3(0.0, uLevel, 0.0);
  vWorld = world;
  vCrest = crest;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
${SKY_GLSL}
uniform float uTime;
uniform float uLevel;
uniform float uCalm;
uniform vec4 uWaveA[${MAX_WAVES}];
uniform vec4 uWaveB[${MAX_WAVES}];
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uScatter;
uniform vec3 uFoamColor;
uniform vec3 uFog;
uniform float uFogDensity;
uniform vec3 uLanternPos;
uniform vec3 uLanternColor;
uniform float uLantern;
uniform sampler2D uSeabed;
uniform vec4 uSeabedBounds;
uniform vec2 uHeightRange;
uniform vec4 uFoam[${MAX_FOAM}];
uniform float uFoamPulse;
uniform float uBiolum;
uniform vec3 uBiolumColor;
uniform float uRain;
uniform float uSeed;
uniform sampler2D uReflection;
uniform float uReflect;
uniform mat4 uReflectMatrix;
uniform float uFogStart;
varying vec3 vWorld;
varying float vCrest;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// two rotated layers, so the lattice of the value noise never shows
float softNoise(vec2 p) {
  return 0.5 * noise(p) + 0.5 * noise(mat2(0.8, -0.6, 0.6, 0.8) * p * 1.7 + 11.3);
}
float seabed(vec2 xz) {
  vec2 uv = (xz - uSeabedBounds.xy) / uSeabedBounds.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return -5.0;
  return texture2D(uSeabed, uv).r * uHeightRange.y + uHeightRange.x;
}
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  // the normal: the swell, then finer waves and ripples that fade with distance so the far sea stays calm
  float detail = 1.0 / (1.0 + dist * 0.035);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float far = 1.0 - smoothstep(120.0, 700.0, length(vWorld.xz - cameraPosition.xz));
  // the swell reads more strongly in the shading near the camera, so its long rolls show under the boat
  float swellShade = 1.0 + 0.9 * (1.0 - smoothstep(6.0, 60.0, dist));
  for (int i = 0; i < SEA_WAVES; i++) {
    vec4 a = uWaveA[i];
    vec4 b = uWaveB[i];
    float f = a.z * dot(a.xy, vWorld.xz) - b.y * uTime + b.z;
    float wa = a.z * a.w * uCalm * far * swellShade;
    n.x -= a.x * wa * cos(f);
    n.z -= a.y * wa * cos(f);
    n.y -= b.x * wa * sin(f);
  }
  // finer waves in a spread of directions: chop near, fading to a smooth far sea
  for (int i = 0; i < FRAG_WAVES; i++) {
    float fi = float(i);
    float ang = 0.7 + fi * 2.39996 + uSeed * 0.01;
    vec2 d = vec2(cos(ang), sin(ang));
    float k = 6.2831 / (1.3 - fi * 0.17);
    float amp = 0.012 / (1.0 + fi * 0.5) * (0.6 + 0.4 * uCalm);
    float f = k * dot(d, vWorld.xz) - sqrt(9.8 * k) * uTime + fi * 1.7;
    n.xz -= d * k * amp * cos(f) * detail;
  }
  float nearDetail = 1.0 - smoothstep(4.0, 40.0, dist);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float ang = 2.1 + fi * 1.9 + uSeed * 0.02;
    vec2 d = vec2(cos(ang), sin(ang));
    float k = 6.2831 / (0.55 - fi * 0.08);
    float f = k * dot(d, vWorld.xz) - sqrt(9.8 * k) * uTime + fi * 2.3;
    n.xz -= d * k * 0.0026 * cos(f) * nearDetail * (0.5 + 0.5 * uCalm);
  }
  // rings that run out from everything sitting in the water, and the dark patch right under it
  float contact = 0.0;
  for (int i = 0; i < ${MAX_FOAM}; i++) {
    vec4 f = uFoam[i];
    if (f.w <= 0.0) continue;
    vec2 off = vWorld.xz - f.xy;
    float d = length(off);
    float x = d - f.z * 0.85;
    contact = max(contact, smoothstep(f.z * 1.35 + 0.35, f.z * 0.45, d) * f.w);
    if (x > 0.0 && x < 5.0) {
      float env = exp(-x * 0.75) * smoothstep(0.0, 0.25, x) * f.w;
      n.xz -= (off / max(d, 0.001)) * cos(x * 7.5 - uTime * 2.6) * 0.16 * env;
    }
  }
  // rain rings in the Deep
  if (uRain > 0.0) {
    vec2 cell = floor(vWorld.xz * 1.4);
    vec2 local = fract(vWorld.xz * 1.4) - 0.5;
    float h = hash(cell);
    float age = fract(uTime * 0.9 + h);
    float ring = smoothstep(0.06, 0.0, abs(length(local) - age * 0.45)) * (1.0 - age);
    n.xz += local * ring * 0.9 * uRain * detail;
  }
  vec3 N = normalize(n);

  // body colour: shallow over the seabed, deep away from it
  float bed = seabed(vWorld.xz);
  float depth = uLevel - bed;
  vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 2.6, depth));
  float facing = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 sky = skyColor(R);
  #ifdef SEA_REFLECTION
  // the mirrored scene (sky, moon, beacon, lantern and every actor), shaken by the wave normals
  vec4 rc = uReflectMatrix * vec4(vWorld.x, uLevel, vWorld.z, 1.0);
  vec2 ruv = rc.xy / rc.w + N.xz * (0.02 + 1.4 / (dist + 6.0));
  vec3 mirrored = texture2D(uReflection, clamp(ruv, vec2(0.001), vec2(0.999))).rgb;
  sky = mix(sky, mirrored * 0.88, uReflect);
  #endif
  // light through the crest facing the moon
  float scatter = pow(max(dot(V, -uMoonDir) * 0.5 + 0.5, 0.0), 3.0) * clamp(vCrest * 2.2 + 0.25, 0.0, 1.2);
  // the near water reads darker, looking down into it
  body *= mix(0.62, 1.0, smoothstep(3.0, 35.0, dist));
  vec3 col = mix(body + uScatter * scatter * 0.35 * uMoonStrength, sky, fres);
  // dark near the eye, so the lit things and the far sheen carry the picture
  col *= mix(0.5, 1.0, smoothstep(3.0, 34.0, dist));
  // the moon's glitter path: a broad sheen, a path, and sparks where facets catch it
  float m = max(dot(R, uMoonDir), 0.0);
  float glitter = min(pow(m, 2400.0) * 3.2 + pow(m, 320.0) * 0.55 + pow(m, 40.0) * 0.07, 4.0);
  col += uMoonColor * glitter * uMoonStrength * (0.3 + 0.7 * smoothstep(0.0, 0.06, uMoonDir.y + 0.03));
  // the lantern: a warm pool on the water round the boat, and a streak broken by the waves toward the eye
  vec3 toLamp = uLanternPos - vWorld;
  float lampDist = length(toLamp);
  vec3 L = toLamp / lampDist;
  vec3 H = normalize(L + V);
  float atten = uLantern / (1.0 + lampDist * lampDist * 0.07);
  float nh = max(dot(N, H), 0.0);
  col += uLanternColor * (pow(nh, 90.0) * 2.2 + pow(nh, 700.0) * 12.0) * atten * 4.0;
  col += uLanternColor * atten * 0.14 * (0.35 + 0.65 * max(dot(N, L), 0.0));
  col *= 1.0 - 0.5 * contact;
  // foam: shores (depth near zero), things in the water, crests, and the line a turning tide leaves
  float foamNoise = softNoise(vWorld.xz * 3.1 + vec2(uTime * 0.12, uTime * 0.07)) * 0.6 + softNoise(vWorld.xz * 7.3 - uTime * 0.2) * 0.4;
  float shore = (1.0 - smoothstep(0.0, 0.26 + uFoamPulse * 0.4, depth)) * step(-0.05, depth);
  float foam = shore * smoothstep(0.25, 0.65, foamNoise + 0.25 + uFoamPulse * 0.3);
  for (int i = 0; i < ${MAX_FOAM}; i++) {
    vec4 f = uFoam[i];
    if (f.w <= 0.0) continue;
    float d = length(vWorld.xz - f.xy);
    float ring = smoothstep(f.z + 0.55, f.z, d) * smoothstep(f.z - 0.5, f.z + 0.05, d + 0.25);
    foam = max(foam, ring * f.w * smoothstep(0.3, 0.7, foamNoise + 0.2));
  }
  foam = max(foam, smoothstep(0.55, 0.95, vCrest * 3.0 + foamNoise * 0.4) * 0.35 * uCalm);
  // long foam streaks laid down the wind, drifting slowly
  vec2 wind = uWaveA[0].xy;
  vec2 rowSpace = vec2(dot(vWorld.xz, vec2(-wind.y, wind.x)) * 0.9, dot(vWorld.xz, wind) * 0.07 + uTime * 0.02);
  float rows = softNoise(rowSpace + softNoise(vWorld.xz * 0.21) * 1.4);
  foam = max(foam, smoothstep(0.7, 0.86, rows) * smoothstep(0.35, 0.75, foamNoise) * 0.42 * uCalm * (1.0 - smoothstep(30.0, 140.0, dist)));
  vec3 foamLit = uFoamColor * (0.16 + 0.22 * uMoonStrength) + uLanternColor * atten * 0.35;
  col = mix(col, foamLit, clamp(foam, 0.0, 1.0) * detail * 1.4);
  // living light in the Deep: sparks that wake in the swell and in foam
  if (uBiolum > 0.0) {
    vec2 cell = floor(vWorld.xz * 2.2);
    float h = hash(cell + 3.7);
    vec2 centre = cell + 0.5 + (vec2(hash(cell + 1.3), hash(cell + 8.1)) - 0.5) * 0.7;
    float spark = smoothstep(0.16, 0.0, length(vWorld.xz * 2.2 - centre)) * step(0.93, h);
    float pulse = 0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 30.0);
    col += uBiolumColor * (spark * pulse * 3.5 + foam * 0.5) * uBiolum * detail;
  }
  // haze builds only with distance: clear round the actors, soft toward the horizon
  float fog = 1.0 - exp(-pow(uFogDensity * max(dist - uFogStart, 0.0), 2.0));
  fog = max(fog, smoothstep(90.0, 1100.0, dist) * 0.6);
  col = mix(col, uFog, fog);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Height of the swell at (x, z), using the same waves as the vertex shader. Returns the height above the water level. */
export function waveAt(waves, x, z, time, calm = 1, count = MAX_WAVES, out = { height: 0, nx: 0, ny: 1, nz: 0 }) {
  let height = 0;
  let nx = 0;
  let nz = 0;
  let ny = 1;
  for (let i = 0; i < Math.min(count, waves.length); i += 1) {
    const w = waves[i];
    const f = w.k * (w.dx * x + w.dz * z) - w.omega * time + w.phase;
    const amp = w.amplitude * calm;
    height += amp * Math.sin(f);
    const wa = w.k * amp;
    nx -= w.dx * wa * Math.cos(f);
    nz -= w.dz * wa * Math.cos(f);
    ny -= w.steep * wa * Math.sin(f);
  }
  const len = Math.hypot(nx, ny, nz);
  out.height = height;
  out.nx = nx / len;
  out.ny = ny / len;
  out.nz = nz / len;
  return out;
}

/** Build the sea. */
export function createSea({ palette, tide, preset, seed, moonDirection, duskDirection, centre }) {
  const waves = buildWaves(seed);
  const waveA = waves.map((w) => new Vector4(w.dx, w.dz, w.k, w.amplitude));
  const waveB = waves.map((w) => new Vector4(w.steep, w.omega, w.phase, 0));
  const foam = Array.from({ length: MAX_FOAM }, () => new Vector4(0, 0, 0, 0));
  const uniforms = {
    uTime: { value: 0 }, uLevel: { value: 0 }, uCalm: { value: 1 },
    uWaveA: { value: waveA }, uWaveB: { value: waveB },
    uDeep: { value: new Color() }, uShallow: { value: new Color() }, uScatter: { value: new Color() }, uFoamColor: { value: new Color() },
    uFog: { value: new Color() }, uFogDensity: { value: 0.01 },
    uLanternPos: { value: new Vector3() }, uLanternColor: { value: new Color() }, uLantern: { value: 1 },
    uSeabed: { value: tide.texture }, uSeabedBounds: { value: new Vector4(...tide.bounds) }, uHeightRange: { value: tide.heightRange },
    uFoam: { value: foam }, uFoamPulse: { value: 0 },
    uBiolum: { value: 0 }, uBiolumColor: { value: new Color() }, uRain: { value: 0 }, uSeed: { value: (seed % 1000) * 0.37 },
    uReflection: { value: null }, uReflect: { value: 0 }, uReflectMatrix: { value: new Matrix4() }, uFogStart: { value: 14 },
    // the sky, shared names with the dome
    uZenith: { value: new Color() }, uSkyMid: { value: new Color() }, uHorizon: { value: new Color() },
    uDuskGlow: { value: new Color() }, uDuskStrength: { value: 0.5 }, uDuskDir: { value: duskDirection.clone() },
    uMoonDir: { value: moonDirection.clone().normalize() }, uMoonColor: { value: new Color() }, uMoonStrength: { value: 1 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: false });
  const mesh = new Mesh(polarGrid(centre.x, centre.z, preset.seaRings, preset.seaSpokes, 1400), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;

  let waveCount = preset.seaWaves;
  let sea = null;
  const applyPreset = (p) => {
    waveCount = p.seaWaves;
    material.defines = { SEA_WAVES: p.seaWaves, FRAG_WAVES: p.fragmentWaves };
    if (p.reflection && sea?.mirror) {
      material.defines.SEA_REFLECTION = 1;
      uniforms.uReflection.value = sea.mirror.texture;
      uniforms.uReflectMatrix.value = sea.mirror.matrix;
      uniforms.uReflect.value = 1;
    } else uniforms.uReflect.value = 0;
    material.needsUpdate = true;
    const old = mesh.geometry;
    mesh.geometry = polarGrid(centre.x, centre.z, p.seaRings, p.seaSpokes, 1400);
    old.dispose();
  };
  applyPreset(preset);

  sea = {
    mesh,
    uniforms,
    waves,
    mirror: null,
    setPreset: applyPreset,
    /** Use a mirror pass (see seaReflection.js) for what the water reflects. */
    setMirror(mirror, p) { sea.mirror = mirror; applyPreset(p); },
    setPalette(p) {
      uniforms.uDeep.value.copy(p.seaDeep);
      uniforms.uShallow.value.copy(p.seaShallow);
      uniforms.uScatter.value.copy(p.seaScatter);
      uniforms.uFoamColor.value.copy(p.foam);
      uniforms.uFog.value.copy(p.fog);
      uniforms.uFogDensity.value = p.fogDensity;
      uniforms.uLanternColor.value.copy(p.lantern);
      uniforms.uBiolum.value = p.biolum;
      uniforms.uBiolumColor.value.copy(p.biolumColor);
      uniforms.uRain.value = p.rain;
      uniforms.uZenith.value.copy(p.skyZenith);
      uniforms.uSkyMid.value.copy(p.skyMid);
      uniforms.uHorizon.value.copy(p.skyHorizon);
      uniforms.uDuskGlow.value.copy(p.duskGlow);
      uniforms.uDuskStrength.value = p.duskStrength;
      uniforms.uMoonColor.value.copy(p.moon);
      uniforms.uMoonStrength.value = p.moonStrength;
    },
    /** Foam circles where things sit in the water: [{ x, z, radius, strength }]. */
    setFoam(list) {
      for (let i = 0; i < MAX_FOAM; i += 1) {
        const f = list[i];
        if (f) foam[i].set(f.x, f.z, f.radius, f.strength);
        else foam[i].set(0, 0, 0, 0);
      }
    },
    /** Height above the still water and the surface normal at (x, z). */
    sample(x, z, out) {
      return waveAt(waves, x, z, uniforms.uTime.value, uniforms.uCalm.value, waveCount, out);
    },
    update(time, lanternPosition, lantern, level, foamPulse) {
      uniforms.uTime.value = time;
      uniforms.uLevel.value = level;
      uniforms.uLanternPos.value.copy(lanternPosition);
      uniforms.uLantern.value = lantern;
      uniforms.uFoamPulse.value = foamPulse;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
  sea.setPalette(palette);
  return sea;
}
