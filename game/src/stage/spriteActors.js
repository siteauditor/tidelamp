// Rendered actors standing in the 3D sea: each is a camera-facing textured plane (premultiplied alpha, fogged,
// depth-sorted) whose base reaches below the waterline, so the sea hides the submerged part and the tide
// covers or reveals it. A foe sprite plugs into the foe animator in place of a low-poly body (same model shape:
// group, height, width, tick); the keeper sprite takes over the boat and carries the lantern's light.
import {
  Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Color, Group, Vector3, CustomBlending,
  OneFactor, OneMinusSrcAlphaFactor, AddEquation, DoubleSide,
} from 'three';

const VERTEX = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform vec3 uLampPos;
varying vec2 vUv;
varying float vWorldY;
varying vec3 vWorld;
varying float vLampSide;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vFacing;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldY = world.y;
  vWorld = world.xyz;
  // the plane's own axes in the world, for a normal pass rendered in camera space (x right, y up, z out)
  vRight = normalize(modelMatrix[0].xyz);
  vUp = normalize(modelMatrix[1].xyz);
  vFacing = normalize(modelMatrix[2].xyz);
  // which way the lantern lies across the picture: +1 to its right, -1 to its left
  vec3 right = normalize(vec3(modelMatrix[0].x, 0.0, modelMatrix[0].z) + 1e-5);
  vec3 toLamp = uLampPos - world.xyz;
  vLampSide = dot(normalize(vec3(toLamp.x, 0.0, toLamp.z) + 1e-5), right);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uMap;
uniform sampler2D uPoseMap;
uniform float uPose;
uniform float uFlash;
uniform vec3 uTint;
uniform float uOpacity;
uniform float uWaterY;
uniform float uWet;
uniform vec3 uLampPos;
uniform vec3 uLampColor;
uniform float uLampLevel;
uniform float uSelfLamp;
uniform sampler2D uNormalMap;
uniform float uHasNormal;
varying vec2 vUv;
varying float vWorldY;
varying vec3 vWorld;
varying float vLampSide;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vFacing;
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (uPose > 0.0) c = mix(c, texture2D(uPoseMap, vUv), uPose);
  // the brightest painted pixels (eyes, lantern glass, lit spray) are lifted past white so they bloom
  float peak = max(c.r, max(c.g, c.b)) / max(c.a, 1e-3);
  c.rgb *= 1.0 + 1.6 * smoothstep(0.8, 0.98, peak);
  c.rgb *= uTint;
  // the lantern: the keeper's own picture dims and brightens with it, and everyone takes a warm edge on
  // the side that faces it, falling off with distance
  c.rgb *= mix(1.0, mix(0.5, 1.06, uLampLevel), uSelfLamp);
  vec3 toLamp = uLampPos - vWorld;
  float fall = uLampLevel / (1.0 + dot(toLamp, toLamp) * 0.006);
  if (uHasNormal > 0.5) {
    // a normal pass: light each surface from where the lantern really is, with its energy
    vec3 n = normalize(texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0);
    vec3 L = normalize(toLamp);
    vec3 l = vec3(dot(L, vRight), dot(L, vUp), dot(L, vFacing));
    float lit = max(dot(n, l), 0.0);
    float rim = pow(1.0 - max(n.z, 0.0), 2.0) * lit;
    c.rgb += (c.rgb * 1.4 + c.a * 0.06) * uLampColor * fall * (lit * 0.9 + rim * 1.6) * (1.0 - 0.5 * uSelfLamp);
  } else {
    float side = clamp(0.5 + 0.5 * vLampSide * (vUv.x * 2.0 - 1.0), 0.0, 1.0);
    c.rgb += uLampColor * fall * side * side * c.a * 0.3 * (1.0 - 0.6 * uSelfLamp);
  }
  // just above the water the body is wet and darker, and it fades into the sea instead of cutting
  float above = vWorldY - uWaterY;
  c.rgb *= mix(1.0, 0.72, uWet * smoothstep(0.25, 0.0, above));
  c *= smoothstep(-0.06, 0.03, above);
  c.rgb += vec3(1.0, 0.94, 0.84) * uFlash * c.a;
  c *= uOpacity;
  if (c.a < 0.003) discard;
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogFactor);
  #endif
}
`;

const shared = {
  tint: new Color(1, 1, 1), waterY: { value: 0 },
  lampPos: { value: new Vector3() }, lampColor: { value: new Color() }, lampLevel: { value: 1 },
};

/** Once per frame: the act's tint, the water height sprites fade into, and the lantern that lights them. */
export function updateSpriteShared(tint, waterY, lampPos, lampColor, lampLevel) {
  shared.tint.copy(tint);
  shared.waterY.value = waterY;
  shared.lampPos.value.copy(lampPos);
  shared.lampColor.value.copy(lampColor);
  shared.lampLevel.value = lampLevel;
}

/** A premultiplied, fogged sprite material for a texture; `selfLamp` 1 for the keeper, who carries the lantern. */
export function createSpriteMaterial(texture, selfLamp = 0) {
  const uniforms = UniformsUtils.merge([UniformsLib.fog, {
    uPose: { value: 0 }, uFlash: { value: 0 }, uOpacity: { value: 1 }, uWet: { value: 1 }, uSelfLamp: { value: selfLamp },
    uHasNormal: { value: 0 },
  }]);
  uniforms.uMap = { value: texture };
  uniforms.uPoseMap = { value: texture };
  uniforms.uNormalMap = { value: texture };
  uniforms.uTint = { value: shared.tint };
  uniforms.uWaterY = shared.waterY;
  uniforms.uLampPos = shared.lampPos;
  uniforms.uLampColor = shared.lampColor;
  uniforms.uLampLevel = shared.lampLevel;
  return new ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, fog: true, transparent: true, depthWrite: false,
    side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
}

/** Light the sprite from its normal pass once that has loaded (it can land after the picture). */
function useNormalPass(material, entry) {
  const normal = entry.poses.normal;
  if (normal && material.uniforms.uNormalMap.value !== normal) {
    material.uniforms.uNormalMap.value = normal;
    material.uniforms.uHasNormal.value = 1;
  }
}

/**
 * A plane one unit tall and `aspect` wide. The waterline sits `waterline` of the height down from the top and
 * lands on y = 0: the figure stands above it, the base hangs below it.
 */
function spritePlane(entry, material) {
  const { waterline } = entry.info;
  const geometry = new PlaneGeometry(entry.aspect, 1);
  geometry.translate(0, waterline - 0.5, 0);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** A point on the plane from image coordinates (u from the left, v from the top). */
function planePoint(entry, [u, v], z = 0) {
  return new Vector3((u - 0.5) * entry.aspect, entry.info.waterline - v, z);
}

const worldPos = new Vector3();

/** Turn `mesh` (a child somewhere under a yawed root) to face the camera around the vertical axis. */
function faceCamera(mesh, camera, rootYaw) {
  mesh.getWorldPosition(worldPos);
  const yaw = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
  mesh.rotation.y = yaw - rootYaw;
}

/**
 * A foe body made from a rendered sprite, shaped like the low-poly builders' models so the foe animator
 * moves it the same way. The model is one unit tall in total; `height` is the part above the water.
 */
export function buildSpriteModel(entry, view) {
  const group = new Group();
  const material = createSpriteMaterial(entry.texture);
  const mesh = spritePlane(entry, material);
  group.add(mesh);
  const head = new Group();
  head.position.copy(planePoint(entry, entry.info.head));
  mesh.add(head);
  group.userData.head = head;
  let pose = null;
  return {
    group,
    sprite: true,
    height: entry.info.waterline,
    width: entry.aspect,
    mode: 'stand',
    hover: entry.info.hover,
    // a picture whose figure fills only part of the frame (a moth over its falling dust) can be drawn larger
    scaleBoost: entry.info.scale ?? 1,
    eyes: [],
    setFlash(value) { material.uniforms.uFlash.value = value * 0.85; },
    tick(time, state) {
      const root = group.parent?.parent;
      faceCamera(mesh, view.camera, root ? root.rotation.y : 0);
      useNormalPass(material, entry);
      // swap to the attack or hit picture while those moments last, when they exist
      const want = state.hurt > 0.25 && entry.poses.hit ? 'hit' : state.lunge > 0.2 && entry.poses.attack ? 'attack' : null;
      if (want !== pose) {
        pose = want;
        material.uniforms.uPoseMap.value = want ? entry.poses[want] : entry.texture;
        material.uniforms.uPose.value = want ? 1 : 0;
      }
      // a lean into the lunge and back from a blow, on top of the animator's moves
      mesh.rotation.z = state.lunge * 0.06 - state.hurt * 0.05;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Put the rendered keeper and boat in place of the low-poly ones: the procedural meshes hide, the lantern's
 * light and halo move to the lantern in the picture, and the anchors follow the picture's bounds.
 */
export function attachKeeperSprite(keeper, entry, view, widthUnits) {
  const material = createSpriteMaterial(entry.texture, 1);
  const mesh = spritePlane(entry, material);
  const holder = new Group();
  holder.scale.setScalar(widthUnits / entry.aspect);
  holder.add(mesh);
  keeper.group.add(holder);
  keeper.body.visible = false;
  // the lantern: light and halo hang at the glass in the picture, a little in front of the plane
  const lantern = new Group();
  lantern.position.copy(planePoint(entry, entry.info.lantern, 0.12));
  mesh.add(lantern);
  lantern.add(keeper.lightMount);
  lantern.add(keeper.halo);
  keeper.haloScale = entry.aspect / widthUnits;
  keeper.lanternNode = lantern;
  const anchor = (point) => { const g = new Group(); g.position.copy(point); mesh.add(g); return g; };
  const top = entry.info.waterline;
  keeper.anchors.head = anchor(planePoint(entry, entry.info.head));
  keeper.anchors.centre = anchor(new Vector3(0, top * 0.5, 0));
  keeper.anchors.feet = anchor(new Vector3(0, 0, 0));
  keeper.sprite = {
    mesh, material,
    update(state) {
      faceCamera(mesh, view.camera, keeper.group.rotation.y);
      useNormalPass(material, entry);
      mesh.rotation.z = state.roll;
      const want = state.hurt > 0.25 && entry.poses.hit ? 'hit' : state.flare > 0.4 && entry.poses.attack ? 'attack' : null;
      material.uniforms.uPoseMap.value = want ? entry.poses[want] : entry.texture;
      material.uniforms.uPose.value = want ? 1 : 0;
      material.uniforms.uFlash.value = state.hurt * 0.6;
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
  return keeper.sprite;
}
