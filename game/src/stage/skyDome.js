// The sky: a gradient dome with a dusk band low on the horizon, twinkling stars, the moon's disc and halo,
// and a few drifting cloud planes. The same sky function is exported as GLSL so the sea can reflect it.
import {
  Mesh, SphereGeometry, ShaderMaterial, BackSide, PlaneGeometry, Color, Group, NormalBlending, AdditiveBlending,
} from 'three';
import { mulberry } from './stageRandom.js';

/** GLSL: the sky colour along a direction, without the moon disc or stars (those are the dome's own). */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uSkyMid;
uniform vec3 uHorizon;
uniform vec3 uDuskGlow;
uniform float uDuskStrength;
uniform vec3 uDuskDir;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonStrength;
vec3 skyColor(vec3 d) {
  float h = d.y;
  vec3 c = mix(uHorizon, uSkyMid, smoothstep(-0.02, 0.2, h));
  c = mix(c, uZenith, smoothstep(0.14, 0.8, h));
  vec2 flat2 = normalize(d.xz + 1e-5);
  float side = dot(flat2, normalize(uDuskDir.xz));
  float band = exp(-abs(h - 0.012) * 11.0) * (0.25 + 0.75 * smoothstep(-0.3, 1.0, side));
  c += uDuskGlow * band * uDuskStrength;
  float m = max(dot(d, uMoonDir), 0.0);
  c += uMoonColor * uMoonStrength * (pow(m, 1200.0) * 0.5 + pow(m, 160.0) * 0.16 + pow(m, 14.0) * 0.05);
  return c;
}
`;

const DOME_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w;
}
`;

const DOME_FRAGMENT = /* glsl */ `
${SKY_GLSL}
uniform vec3 uMoonDisc;
uniform float uStars;
uniform float uTime;
uniform float uSeed;
uniform vec3 uFog;
uniform float uStarCut;
uniform float uOverlay;
uniform float uDisc;
varying vec3 vDir;
float hash3(vec3 p) { p = fract(p * 0.3183099 + uSeed * 0.013); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash3(vec3(i, 1.0)); float b = hash3(vec3(i + vec2(1, 0), 1.0));
  float c = hash3(vec3(i + vec2(0, 1), 1.0)); float d = hash3(vec3(i + vec2(1, 1), 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d);
  // over a rendered sky plate the dome adds only its moon glow, moon and stars
  if (uOverlay > 0.5) {
    float m = max(dot(d, uMoonDir), 0.0);
    c = uMoonColor * uMoonStrength * (pow(m, 1200.0) * 0.5 + pow(m, 160.0) * 0.16 + pow(m, 14.0) * 0.035);
  }
  // stars: one candidate per cell of a cube lattice wrapped on the dome
  vec3 p = d * 260.0;
  vec3 cell = floor(p);
  float h = hash3(cell);
  if (h > uStarCut && d.y > 0.0) {
    vec3 centre = cell + 0.5 + (vec3(hash3(cell + 1.7), hash3(cell + 3.1), hash3(cell + 5.3)) - 0.5) * 0.6;
    float dist = length(p - centre);
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.3 + h * 4.0) + h * 40.0);
    float star = smoothstep(0.42, 0.0, dist) * twinkle * smoothstep(0.0, 0.12, d.y);
    c += vec3(0.85, 0.9, 1.0) * star * uStars * (1.0 + 3.0 * fract(h * 91.0));
  }
  // moon disc with darker seas on its face
  float r = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
  float disc = smoothstep(0.0245, 0.0225, r) * uDisc;
  if (disc > 0.0) {
    vec3 up = abs(uMoonDir.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0);
    vec3 ax = normalize(cross(up, uMoonDir));
    vec3 ay = cross(uMoonDir, ax);
    vec2 q = vec2(dot(d, ax), dot(d, ay)) / 0.0245;
    float maria = noise2(q * 3.0 + 4.0) * 0.6 + noise2(q * 7.0) * 0.4;
    float limb = 1.0 - 0.35 * dot(q, q);
    c = mix(c, uMoonDisc * uMoonStrength * 2.6 * limb * (0.78 + 0.22 * smoothstep(0.35, 0.7, maria)), disc);
  }
  // below the horizon the dome shows the fog colour, so the sea's far edge melts into it
  c = mix(c, uFog * (1.0 - uOverlay), smoothstep(0.01, -0.03, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const CLOUD_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const CLOUD_FRAGMENT = /* glsl */ `
uniform vec3 uCloud;
uniform vec3 uCloudLit;
uniform vec3 uMoonDir;
uniform vec3 uHorizon;
uniform float uTime;
uniform float uSeed;
uniform float uOpacity;
uniform float uDrift;
varying vec2 vUv;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
void main() {
  vec2 uv = vUv * vec2(3.2, 1.2) + vec2(uTime * uDrift, 0.0);
  float n = fbm(uv);
  float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
  float a = smoothstep(0.46, 0.78, n) * edge;
  if (a < 0.003) discard;
  vec3 dir = normalize(vWorld - cameraPosition);
  float toMoon = max(dot(dir, uMoonDir), 0.0);
  float lit = pow(toMoon, 18.0) * (1.0 - smoothstep(0.55, 0.9, n)) * 2.4;
  vec3 c = mix(uCloud, uCloudLit, clamp(lit + (1.0 - n) * 0.25, 0.0, 1.0));
  c = mix(uHorizon, c, smoothstep(0.0, 0.16, dir.y));
  gl_FragColor = vec4(c, a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Build the sky dome and its clouds. */
export function createSky(palette, moonDirection, duskDirection, seed) {
  const group = new Group();
  const uniforms = {
    uZenith: { value: new Color() }, uSkyMid: { value: new Color() }, uHorizon: { value: new Color() },
    uDuskGlow: { value: new Color() }, uDuskStrength: { value: 0.5 }, uDuskDir: { value: duskDirection.clone() },
    uMoonDir: { value: moonDirection.clone().normalize() }, uMoonColor: { value: new Color() }, uMoonStrength: { value: 1 },
    uMoonDisc: { value: new Color() }, uStars: { value: 1 }, uStarCut: { value: 0.9965 }, uTime: { value: 0 },
    uSeed: { value: seed % 997 }, uFog: { value: new Color() }, uOverlay: { value: 0 }, uDisc: { value: 1 },
  };
  const dome = new Mesh(
    new SphereGeometry(1500, 48, 24),
    new ShaderMaterial({ uniforms, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, side: BackSide, depthWrite: false, fog: false }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);
  // the same dome again, drawn additively after a rendered sky plate: only its moon glow, moon and stars
  const overlayUniforms = { ...uniforms, uOverlay: { value: 1 }, uDisc: { value: 1 }, uMoonDir: { value: moonDirection.clone().normalize() } };
  const overlayDome = new Mesh(dome.geometry, new ShaderMaterial({
    uniforms: overlayUniforms, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, side: BackSide,
    depthWrite: false, transparent: true, blending: AdditiveBlending, fog: false,
  }));
  overlayDome.renderOrder = -18;
  overlayDome.frustumCulled = false;
  overlayDome.visible = false;
  group.add(overlayDome);

  const clouds = [];
  const cloudGeometry = new PlaneGeometry(1, 1);
  const rng = mulberry(seed ^ 0x51a7);
  for (let i = 0; i < 6; i += 1) {
    const material = new ShaderMaterial({
      uniforms: {
        uCloud: { value: new Color() }, uCloudLit: { value: new Color() }, uMoonDir: uniforms.uMoonDir, uHorizon: uniforms.uHorizon,
        uTime: uniforms.uTime, uSeed: { value: rng() * 100 }, uOpacity: { value: 0.75 }, uDrift: { value: 0.004 + rng() * 0.006 },
      },
      vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT, transparent: true, depthWrite: false, fog: false,
      blending: NormalBlending,
    });
    const mesh = new Mesh(cloudGeometry, material);
    const azimuth = Math.atan2(moonDirection.x, -moonDirection.z) + (rng() - 0.5) * 2.4;
    const distance = 700 + rng() * 400;
    const elevation = 0.05 + rng() * 0.22;
    mesh.position.set(Math.sin(azimuth) * distance, Math.tan(elevation) * distance, -Math.cos(azimuth) * distance);
    mesh.scale.set(500 + rng() * 500, 90 + rng() * 80, 1);
    mesh.lookAt(0, mesh.position.y, 0);
    mesh.renderOrder = -9;
    mesh.frustumCulled = false;
    clouds.push({ mesh, azimuth, distance, speed: (rng() - 0.3) * 0.0016 });
    group.add(mesh);
  }

  let overlay = false;
  let cloudCount = clouds.length;
  const sky = {
    group,
    uniforms,
    setPalette(p) {
      uniforms.uZenith.value.copy(p.skyZenith);
      uniforms.uSkyMid.value.copy(p.skyMid);
      uniforms.uHorizon.value.copy(p.skyHorizon);
      uniforms.uDuskGlow.value.copy(p.duskGlow);
      uniforms.uDuskStrength.value = p.duskStrength;
      uniforms.uMoonColor.value.copy(p.moon);
      uniforms.uMoonDisc.value.copy(p.moonDisc);
      uniforms.uMoonStrength.value = p.moonStrength;
      uniforms.uStars.value = p.stars;
      uniforms.uFog.value.copy(p.fog);
      for (const cloud of clouds) {
        cloud.mesh.material.uniforms.uCloud.value.copy(p.cloud);
        cloud.mesh.material.uniforms.uCloudLit.value.copy(p.cloudLit);
      }
    },
    setCloudCount(count) {
      cloudCount = count;
      clouds.forEach((cloud, index) => { cloud.mesh.visible = index < count && !overlay; });
    },
    /**
     * Over a rendered sky plate: the dome adds only the moon's glow (at `moonDir`, where the plate's moon is),
     * the stars and, when `disc` is set, the moon itself; its clouds give way to the plate's.
     */
    setOverlay(on, moonDir = null, disc = true) {
      overlay = on;
      overlayDome.visible = on;
      overlayUniforms.uDisc.value = disc ? 1 : 0;
      overlayUniforms.uMoonDir.value.copy(moonDir ?? moonDirection).normalize();
      sky.setCloudCount(cloudCount);
    },
    update(time, camera) {
      uniforms.uTime.value = time;
      group.position.copy(camera.position);
      for (const cloud of clouds) {
        const a = cloud.azimuth + time * cloud.speed;
        cloud.mesh.position.x = Math.sin(a) * cloud.distance;
        cloud.mesh.position.z = -Math.cos(a) * cloud.distance;
        cloud.mesh.lookAt(group.position.x, cloud.mesh.position.y + group.position.y, group.position.z);
      }
    },
    dispose() {
      dome.geometry.dispose();
      dome.material.dispose();
      overlayDome.material.dispose();
      cloudGeometry.dispose();
      for (const cloud of clouds) cloud.mesh.material.dispose();
    },
  };
  sky.setPalette(palette);
  return sky;
}
