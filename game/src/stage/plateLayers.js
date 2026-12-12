// Rendered backdrop plates (see game/assets/plates/manifest.js): the sky, the far islands with the beacon and
// the middle ground wrap round the combat camera on strips of cylinder, each at its own depth and each taking
// its own share of the pointer and sway, so the picture separates into layers as the view drifts. Two
// foreground plates hang just in front of the lens in the bottom corners. A missing plate leaves the
// real-time sky, islands and beacon in place.
import {
  Mesh, CylinderGeometry, PlaneGeometry, ShaderMaterial, Color, Group, Vector3, TextureLoader, SRGBColorSpace,
  DoubleSide, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, AddEquation,
} from 'three';
import { layout } from './stageLayout.js';

const DEG = Math.PI / 180;
// By default a plate is framed like the stage: it spans the combat view's width (about 55 degrees) plus a
// margin for the parallax, and its horizon sits 58% down it, so a 2560x1100 plate laid across the stage puts
// its horizon on the stage's horizon at 40%. The manifest can say otherwise per plate.
// radius in metres, arc in degrees, horizon row, haze toward the fog, share of the parallax, draw order
const LAYERS = {
  sky: { radius: 1300, arc: 60, horizon: 0.58, haze: 0, follow: 0.8, order: -20, base: 1.5 },
  far: { radius: 620, arc: 60, horizon: 0.58, haze: 0.18, follow: 0.55, order: -16, base: -0.4 },
  mid: { radius: 150, arc: 60, horizon: 0.58, haze: 0.05, follow: 0.25, order: -15, base: -0.3 },
};
const FORE_WIDTH = 0.46;

const VERTEX = /* glsl */ `
uniform float uFlip;
varying vec2 vUv;
void main() {
  // a strip of cylinder is seen from inside, so its u runs backwards; a flat plate is seen from the front
  vUv = vec2(mix(uv.x, 1.0 - uv.x, uFlip), uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uHaze;
uniform vec3 uHazeColor;
uniform float uBias;
uniform float uEdge;
uniform float uTopFade;
uniform vec3 uTint;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv, uBias);
  c.rgb *= uTint;
  c.rgb = mix(c.rgb, uHazeColor * c.a, uHaze);
  // the ends of a strip fade out, so a turned camera never meets a hard edge
  float edge = smoothstep(0.0, uEdge, vUv.x) * smoothstep(1.0, 1.0 - uEdge, vUv.x);
  // and a sky plate melts into the real-time sky above it, for views that look higher than combat
  if (uTopFade > 0.0) edge *= smoothstep(1.0, 1.0 - uTopFade, vUv.y);
  c *= uOpacity * edge;
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Every plate is drawn in the transparent pass with the depth test on and no depth written: anything nearer
// (the sea, the islands, the actors) stays in front of it, and the open sky behind it is covered.
function plateMaterial() {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: null }, uOpacity: { value: 0 }, uHaze: { value: 0 }, uHazeColor: { value: new Color() },
      uBias: { value: 0 }, uEdge: { value: 0.05 }, uTint: { value: new Color(1, 1, 1) }, uFlip: { value: 1 },
      uTopFade: { value: 0 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: DoubleSide,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
    fog: false,
  });
}

/** Build the plates; `onChange({ sky, far, mid, moonDir, disc })` reports which are showing. */
export function createPlates({ renderer, camera, parallax, onChange }) {
  const group = new Group();
  const loader = new TextureLoader();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const cache = new Map();
  let manifest = {};
  let act = 1;
  let disposed = false;
  const centre = layout.cameraPosition.clone();
  // bearings run clockwise from -z, so a camera turned by yaw looks along bearing -yaw
  const combatBearing = -layout.combatPose.yaw;
  const moonBearing = Math.atan2(layout.moonDirection.x, -layout.moonDirection.z);
  const moonElevation = Math.asin(layout.moonDirection.clone().normalize().y);

  const loadFrom = (url) => new Promise((resolve) => {
    loader.load(url, (texture) => {
      texture.colorSpace = SRGBColorSpace;
      texture.premultiplyAlpha = true;
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      resolve(texture);
    }, undefined, () => resolve(null));
  });
  const load = (name) => {
    if (!cache.has(name)) cache.set(name, loadFrom(new URL(`../../assets/plates/${name}.webp`, import.meta.url).href));
    return cache.get(name);
  };

  // the three wrapped layers
  const layers = {};
  for (const [key, spec] of Object.entries(LAYERS)) {
    const mesh = new Mesh(new PlaneGeometry(1, 1), plateMaterial());
    mesh.renderOrder = spec.order;
    mesh.frustumCulled = false;
    mesh.visible = false;
    if (key === 'sky') mesh.material.uniforms.uTopFade.value = 0.22;
    const holder = new Group();
    holder.position.set(centre.x, 0, centre.z);
    holder.add(mesh);
    group.add(holder);
    layers[key] = { key, spec, mesh, holder, name: null, fade: 0 };
  }

  // the two foreground plates, carried in front of the lens
  const fore = ['left', 'right'].map((side) => {
    const mesh = new Mesh(new PlaneGeometry(1, 1), plateMaterial());
    mesh.material.depthTest = false;
    mesh.material.uniforms.uEdge.value = 0;
    mesh.material.uniforms.uFlip.value = 0;
    mesh.renderOrder = 60;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return { side, mesh, aspect: 1, fade: 0 };
  });

  /** Shape a layer's strip of cylinder for its picture, and say where its moon lands. */
  const shape = (layer, texture, info) => {
    const { spec } = layer;
    const aspect = texture.image.width / texture.image.height;
    const arc = (info.arc ?? spec.arc) * DEG;
    let horizon = info.horizon ?? spec.horizon;
    // a sky plate that says where its moon is, and not where its horizon is, is placed so its moon stands
    // exactly where the real moon is: the moon's elevation fixes the horizon row
    if (layer.key === 'sky' && Array.isArray(info.moon) && info.horizon === undefined) {
      horizon = info.moon[1] + Math.tan(moonElevation) * aspect / arc;
    }
    const height = (spec.radius * arc) / aspect;
    let bearing = combatBearing;
    let moonDir = null;
    if (layer.key === 'sky' && Array.isArray(info.moon)) {
      // turn the strip so the plate's moon stands on the real moon's bearing, and report its elevation
      bearing = moonBearing - (info.moon[0] - 0.5) * arc;
      const elevation = Math.atan(((horizon - info.moon[1]) * arc) / aspect);
      moonDir = new Vector3(Math.sin(moonBearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(moonBearing) * Math.cos(elevation));
    }
    const theta = Math.PI - bearing;
    layer.mesh.geometry.dispose();
    layer.mesh.geometry = new CylinderGeometry(spec.radius, spec.radius, height, 96, 1, true, theta - arc / 2, arc);
    layer.mesh.position.y = spec.base + height / 2 - (1 - horizon) * height;
    return moonDir;
  };

  const report = () => {
    const sky = layers.sky.mesh.visible;
    onChange?.({
      sky, far: layers.far.mesh.visible, mid: layers.mid.mesh.visible,
      moonDir: layers.sky.moonDir ?? null, disc: sky && !layers.sky.moonDir,
    });
  };

  const showAct = async (next) => {
    act = next;
    await Promise.all(Object.values(layers).map(async (layer) => {
      const name = `act${next}_${layer.key}`;
      const info = manifest[name];
      if (!info) { layer.mesh.visible = false; layer.name = null; layer.moonDir = null; return; }
      if (layer.name === name) return;
      const texture = await load(name);
      if (!texture || disposed || act !== next) return;
      layer.name = name;
      layer.moonDir = shape(layer, texture, info);
      layer.mesh.material.uniforms.uMap.value = texture;
      layer.mesh.material.uniforms.uHaze.value = info.haze ?? layer.spec.haze;
      layer.fade = 0;
      layer.mesh.visible = true;
    }));
    if (!disposed) report();
  };

  const showFore = async () => {
    for (const plate of fore) {
      const name = `fore_${plate.side}`;
      if (!manifest[name]) continue;
      const texture = await load(name);
      if (!texture || disposed) continue;
      plate.aspect = texture.image.width / texture.image.height;
      plate.mesh.material.uniforms.uMap.value = texture;
      plate.mesh.visible = true;
    }
  };

  import('../../assets/plates/manifest.js')
    .then(async ({ PLATES }) => {
      manifest = { ...(PLATES ?? {}), ...manifest };
      await showAct(act);
      await showFore();
    })
    .catch(() => {});

  const forward = new Vector3();
  const right = new Vector3();
  const up = new Vector3();

  return {
    group,
    setAct(next) { if (next !== act) showAct(next); },
    /** Try a plate from a data URL before it is saved (`name` as in the manifest). */
    async inject(name, url, info = {}) {
      manifest[name] = info;
      cache.set(name, loadFrom(url));
      for (const layer of Object.values(layers)) if (layer.name === name) layer.name = null;
      await showAct(act);
      await showFore();
    },
    setPreset(next) {
      layers.far.mesh.material.uniforms.uBias.value = next.level === 'ultra' ? 1.1 : 0;
      layers.mid.mesh.material.uniforms.uBias.value = next.level === 'ultra' ? 0.4 : 0;
    },
    setPalette(p) {
      for (const layer of Object.values(layers)) layer.mesh.material.uniforms.uHazeColor.value.copy(p.fog);
    },
    update(dt) {
      for (const layer of Object.values(layers)) {
        if (!layer.mesh.visible) continue;
        layer.fade = Math.min(1, layer.fade + dt / 0.9);
        layer.mesh.material.uniforms.uOpacity.value = layer.fade;
        // farther layers follow more of the view's drift, so they seem to move less than the actors
        layer.holder.rotation.y = parallax.yaw * layer.spec.follow;
        layer.holder.position.y = Math.tan(parallax.pitch * layer.spec.follow) * layer.spec.radius;
      }
      // foreground plates: fixed to the lens in the bottom corners, sliding against the pointer
      camera.getWorldDirection(forward);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      const distance = 1;
      const halfH = distance * Math.tan((camera.fov * DEG) / 2);
      const halfW = halfH * camera.aspect;
      for (const plate of fore) {
        if (!plate.mesh.visible) continue;
        plate.fade = Math.min(1, plate.fade + dt / 0.9);
        plate.mesh.material.uniforms.uOpacity.value = plate.fade;
        const width = FORE_WIDTH * 2 * halfW;
        const height = width / plate.aspect;
        const sign = plate.side === 'left' ? -1 : 1;
        const x = sign * (halfW - width / 2 + width * 0.06) - parallax.x * 0.03 * halfW;
        const y = -halfH + height / 2 - height * 0.08 - parallax.y * 0.02 * halfH;
        plate.mesh.scale.set(width, height, 1);
        plate.mesh.position.copy(camera.position).addScaledVector(forward, distance).addScaledVector(right, x).addScaledVector(up, y);
        plate.mesh.quaternion.copy(camera.quaternion);
      }
    },
    dispose() {
      disposed = true;
      for (const layer of Object.values(layers)) { layer.mesh.geometry.dispose(); layer.mesh.material.dispose(); }
      for (const plate of fore) { plate.mesh.geometry.dispose(); plate.mesh.material.dispose(); }
      for (const promise of cache.values()) promise.then((texture) => texture?.dispose());
    },
  };
}
