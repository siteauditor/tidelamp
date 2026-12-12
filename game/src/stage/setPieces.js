// The distance and the middle ground: far islands on the horizon, the Far Beacon on its rock with a light
// cone that sweeps the sea, and the set for each act (Shallows reefs, a Wreckfields wreck with ribs and a
// torn sail, kelp columns and rock stacks in the Deep). Distant things are left to the fog to fade.
import {
  Group, Mesh, Shape, ExtrudeGeometry, MeshStandardMaterial, Color, CylinderGeometry, ConeGeometry, ShaderMaterial,
  AdditiveBlending, DoubleSide, Sprite, SpriteMaterial, CanvasTexture, Vector3, SphereGeometry, PointLight,
} from 'three';
import { layout } from './stageLayout.js';
import { mulberry } from './stageRandom.js';

const CONE_VERTEX = /* glsl */ `
varying float vAlong;
varying vec3 vNormalV;
varying vec3 vView;
void main() {
  vAlong = 1.0 - (position.y / LENGTH + 0.5);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  vNormalV = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const CONE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
varying float vAlong;
varying vec3 vNormalV;
varying vec3 vView;
void main() {
  float edge = pow(abs(dot(vNormalV, vView)), 1.6);
  float fall = pow(1.0 - clamp(vAlong, 0.0, 1.0), 2.2);
  gl_FragColor = vec4(uColor * edge * fall * uStrength, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A soft round glow texture drawn once on a canvas. */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  return texture;
}

/** A ridge-shaped island silhouette, extruded. */
function islandGeometry(rng, width, height) {
  const shape = new Shape();
  shape.moveTo(-width / 2, -2);
  const steps = 9;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = -width / 2 + t * width;
    const hump = Math.sin(Math.PI * t) ** 0.8;
    const y = hump * height * (0.65 + rng() * 0.45) - 0.4;
    shape.lineTo(x, Math.max(-0.4, y));
  }
  shape.lineTo(width / 2, -2);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: width * 0.35, bevelEnabled: false });
  geometry.translate(0, 0, -width * 0.17);
  return geometry;
}

/** Build the far islands, the beacon and the act sets. */
export function createSetPieces({ palette, seed, preset }) {
  const group = new Group();
  const rng = mulberry(seed ^ 0x15a1);
  const land = new MeshStandardMaterial({ color: new Color('#0d1519'), roughness: 1, flatShading: true });
  const origin = layout.cameraPosition;
  const moonBearing = Math.atan2(layout.moonDirection.x, -layout.moonDirection.z);

  // far islands spread round the horizon, the largest behind the foes
  const islands = [
    { bearing: moonBearing + 0.42, distance: 135, width: 60, height: 9 },
    { bearing: moonBearing + 0.9, distance: 160, width: 44, height: 13 },
    { bearing: moonBearing - 0.72, distance: 120, width: 30, height: 6 },
    { bearing: moonBearing - 1.35, distance: 150, width: 70, height: 11 },
    { bearing: moonBearing + 1.6, distance: 125, width: 36, height: 7 },
  ];
  const islandGroup = new Group();
  group.add(islandGroup);
  for (const island of islands) {
    const mesh = new Mesh(islandGeometry(rng, island.width, island.height), land);
    mesh.position.set(origin.x + Math.sin(island.bearing) * island.distance, 0, origin.z - Math.cos(island.bearing) * island.distance);
    mesh.rotation.y = -island.bearing + (rng() - 0.5) * 0.3;
    islandGroup.add(mesh);
  }

  // the Far Beacon: a rock, a tapered tower, a lamp room and a sweeping cone
  const beacon = new Group();
  const beaconBearing = Math.atan2(layout.beaconDirection.x, -layout.beaconDirection.z);
  const beaconDistance = 150;
  beacon.position.set(origin.x + Math.sin(beaconBearing) * beaconDistance, 0, origin.z - Math.cos(beaconBearing) * beaconDistance);
  const rock = new Mesh(islandGeometry(rng, 22, 4.5), land);
  beacon.add(rock);
  const towerMaterial = new MeshStandardMaterial({ color: new Color('#3a4448'), roughness: 0.8 });
  const bandMaterial = new MeshStandardMaterial({ color: new Color('#5a2a24'), roughness: 0.8 });
  const tower = new Mesh(new CylinderGeometry(0.9, 1.5, 9, 10), towerMaterial);
  tower.position.y = 7.5;
  beacon.add(tower);
  for (const y of [5.2, 8.2]) {
    const band = new Mesh(new CylinderGeometry(1.25 - (y - 3) * 0.06, 1.3 - (y - 3) * 0.06, 1.1, 10), bandMaterial);
    band.position.y = y;
    beacon.add(band);
  }
  const lampMaterial = new MeshStandardMaterial({ color: new Color('#ffd27a'), emissive: new Color('#ffcf73'), emissiveIntensity: 6 });
  const lamp = new Mesh(new CylinderGeometry(0.75, 0.75, 1.1, 10), lampMaterial);
  lamp.position.y = 12.6;
  beacon.add(lamp);
  const roof = new Mesh(new ConeGeometry(1.0, 1.1, 10), towerMaterial);
  roof.position.y = 13.7;
  beacon.add(roof);
  const glow = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#ffd08a'), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glow.scale.set(14, 14, 1);
  glow.position.y = 12.6;
  beacon.add(glow);
  const coneLength = 70;
  const coneMaterial = new ShaderMaterial({
    uniforms: { uColor: { value: new Color('#ffd89a') }, uStrength: { value: 0.22 } },
    vertexShader: CONE_VERTEX, fragmentShader: CONE_FRAGMENT, defines: { LENGTH: coneLength.toFixed(1) },
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false,
  });
  const coneGeometry = new ConeGeometry(9, coneLength, 24, 1, true);
  coneGeometry.translate(0, -coneLength / 2, 0);
  const cone = new Mesh(coneGeometry, coneMaterial);
  const sweep = new Group();
  sweep.position.y = 12.6;
  cone.rotation.z = Math.PI / 2 - 0.04;
  sweep.add(cone);
  beacon.add(sweep);
  beacon.scale.setScalar(0.62);
  group.add(beacon);

  const state = { lit: 0.6, preset };

  const pieces = {
    group,
    islands: islandGroup,
    beacon,
    beaconLamp: lamp,
    setPalette(p) {
      land.color.copy(p.rock).multiplyScalar(0.6);
    },
    setPreset(next) {
      state.preset = next;
      cone.visible = next.lightCones;
    },
    /** How bright the beacon burns: 0.6 normally, 1 when the run is won. */
    setBeacon(lit) { state.lit = lit; },
    update(time) {
      sweep.rotation.y = time * 0.55;
      const facing = Math.max(0, Math.cos(time * 0.55 - (beaconBearing + Math.PI / 2)));
      glow.material.opacity = 0.55 + 0.45 * facing ** 6;
      glow.scale.setScalar((10 + 16 * facing ** 8) * (0.6 + state.lit * 0.6));
      lampMaterial.emissiveIntensity = 3 + state.lit * 6;
      coneMaterial.uniforms.uStrength.value = 0.16 * state.lit + 0.05;
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); });
      glow.material.map.dispose();
    },
  };
  pieces.setPalette(palette);
  pieces.setPreset(preset);
  return pieces;
}
