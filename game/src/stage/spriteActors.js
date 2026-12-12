// Rendered actors standing in the 3D sea: each is a camera-facing textured plane (premultiplied alpha, fogged,
// depth-sorted) whose base reaches below the waterline, so the sea hides the submerged part and the tide
// covers or reveals it. A foe sprite plugs into the foe animator in place of a low-poly body (same model shape:
// group, height, width, tick); the keeper sprite takes over the boat and carries the lantern's light. Once a
// kind's frame sheets arrive the same plane plays them: idle, and attack, hit and death on their triggers.
import {
  Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Color, Group, Vector2, Vector3, Vector4, CustomBlending,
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
uniform float uAnim;
uniform vec4 uBase;
uniform vec2 uInset;
uniform sampler2D uSheetA;
uniform sampler2D uSheetB;
uniform sampler2D uNormA;
uniform sampler2D uNormB;
uniform vec4 uFrameA;
uniform vec4 uFrameB;
uniform float uMix;
varying vec2 vUv;
varying float vWorldY;
varying vec3 vWorld;
varying float vLampSide;
varying vec3 vRight;
varying vec3 vUp;
varying vec3 vFacing;
void main() {
  vec4 c;
  vec3 normalTexel;
  if (uAnim > 0.5) {
    // a frame of a sheet: the still picture's place in the cell, then the cell's place in the sheet; two
    // frames blend by uMix, within an action or across a change of action
    vec2 cell = vec2(uBase.x + vUv.x * (uBase.z - uBase.x), 1.0 - (uBase.y + (1.0 - vUv.y) * (uBase.w - uBase.y)));
    float inCell = step(0.0, cell.x) * step(cell.x, 1.0) * step(0.0, cell.y) * step(cell.y, 1.0);
    cell = clamp(cell, uInset, 1.0 - uInset);
    vec2 a = uFrameA.xy + cell * uFrameA.zw;
    vec2 b = uFrameB.xy + cell * uFrameB.zw;
    c = mix(texture2D(uSheetA, a), texture2D(uSheetB, b), uMix) * inCell;
    normalTexel = mix(texture2D(uNormA, a).xyz, texture2D(uNormB, b).xyz, uMix);
  } else {
    // the still picture; a plane grown to fit a sheet's cell shows nothing outside it
    vec2 inside = step(vec2(0.0), vUv) * step(vUv, vec2(1.0));
    c = texture2D(uMap, vUv) * inside.x * inside.y;
    if (uPose > 0.0) c = mix(c, texture2D(uPoseMap, vUv), uPose);
    normalTexel = texture2D(uNormalMap, vUv).xyz;
  }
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
    vec3 n = normalize(normalTexel * 2.0 - 1.0);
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
    uHasNormal: { value: 0 }, uAnim: { value: 0 }, uMix: { value: 0 },
  }]);
  uniforms.uMap = { value: texture };
  uniforms.uPoseMap = { value: texture };
  uniforms.uNormalMap = { value: texture };
  uniforms.uSheetA = { value: texture };
  uniforms.uSheetB = { value: texture };
  uniforms.uNormA = { value: texture };
  uniforms.uNormB = { value: texture };
  uniforms.uBase = { value: new Vector4(0, 0, 1, 1) };
  uniforms.uInset = { value: new Vector2(0, 0) };
  uniforms.uFrameA = { value: new Vector4(0, 0, 1, 1) };
  uniforms.uFrameB = { value: new Vector4(0, 0, 1, 1) };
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
 * A plane on which the still picture is one unit tall and `aspect` wide. The waterline sits `waterline` of the
 * height down from the top and lands on y = 0: the figure stands above it, the base hangs below it. A kind with
 * frame sheets gets a plane grown to cover a whole cell, its uv still counted in the still picture's space.
 */
function spritePlane(entry, material) {
  const { waterline } = entry.info;
  const base = entry.anim?.info.base;
  let geometry;
  if (base) {
    const [l, t, r, b] = base;
    const u0 = -l / (r - l);
    const u1 = (1 - l) / (r - l);
    const v0 = -t / (b - t);
    const v1 = (1 - t) / (b - t);
    geometry = new PlaneGeometry(entry.aspect * (u1 - u0), v1 - v0);
    geometry.translate(((u0 + u1) / 2 - 0.5) * entry.aspect, waterline - (v0 + v1) / 2, 0);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), 1 - (v0 + (1 - uv.getY(i)) * (v1 - v0)));
  } else {
    geometry = new PlaneGeometry(entry.aspect, 1);
    geometry.translate(0, waterline - 0.5, 0);
  }
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Where frame `index` of a sheet laid out in rows of `cols` lies, as [x, y, width, height] in uv space. */
export function frameRect(spec, index, out) {
  const rows = Math.ceil(spec.frames / spec.cols);
  const col = index % spec.cols;
  const row = Math.floor(index / spec.cols);
  return out.set(col / spec.cols, 1 - (row + 1) / rows, 1 / spec.cols, 1 / rows);
}

const ATTACK_FRAME_MS = 75;

/**
 * Plays a kind's frame sheets on its material: idle loops from the actor's own clock, attack runs 75 ms a frame
 * from the lunge so its blow frame lands on the 300 ms impact, hit plays from a blow, death holds its last frame.
 * Neighbouring frames blend by the fraction, and a change of action blends from the frame that was showing.
 */
function createFramePlayer(anim, material) {
  const u = material.uniforms;
  const { info } = anim;
  const blendMs = info.blend ?? 70;
  u.uBase.value.set(...info.base);
  u.uInset.value.set(1.5 / info.cell[0], 1.5 / info.cell[1]);
  let action = 'idle';
  let start = 0;
  const shown = { sheet: null, normal: null, rect: new Vector4() };
  const from = { sheet: null, normal: null, rect: new Vector4(), at: -1 };

  const begin = (name, now) => {
    if (shown.sheet) {
      from.sheet = shown.sheet;
      from.normal = shown.normal;
      from.rect.copy(shown.rect);
      from.at = now;
    }
    action = name;
    start = now;
  };

  return {
    play(name, now) {
      if (action === 'death' || !info[name]) return;
      // the same blow reported twice in one moment starts the action once
      if (name === action && now - start < 200) return;
      begin(name, now);
    },
    /** Show the current frame; false while the idle sheet has not loaded, so the still picture stays. */
    update(now, time) {
      if (action !== 'idle' && action !== 'death' && !anim.sheets[action]) action = 'idle';
      let spec = info[action];
      // (a frame's timestamp can trail the moment an action was started by a few ms)
      const since = Math.max(0, now - start);
      let p = action === 'idle' ? time * spec.fps
        : action === 'attack' ? since / ATTACK_FRAME_MS : (since / 1000) * spec.fps;
      if (!spec.loop && action !== 'death' && p >= spec.frames) {
        begin('idle', now);
        spec = info.idle;
        p = time * spec.fps;
      }
      const sheet = anim.sheets[action];
      if (!sheet) { u.uAnim.value = 0; return false; }
      const normal = anim.normals[action] ?? null;
      const whole = Math.floor(p);
      let a;
      let b;
      if (spec.loop) {
        a = ((whole % spec.frames) + spec.frames) % spec.frames;
        b = (a + 1) % spec.frames;
      } else {
        a = Math.max(0, Math.min(whole, spec.frames - 1));
        b = Math.min(a + 1, spec.frames - 1);
      }
      const within = a === b ? 0 : p - whole;
      const k = from.at >= 0 ? Math.max(0, now - from.at) / blendMs : 1;
      let normalA = normal;
      if (k < 1 && from.sheet) {
        u.uSheetA.value = from.sheet;
        u.uFrameA.value.copy(from.rect);
        normalA = from.normal;
        u.uSheetB.value = sheet;
        frameRect(spec, a, u.uFrameB.value);
        u.uMix.value = k;
      } else {
        from.at = -1;
        u.uSheetA.value = sheet;
        u.uSheetB.value = sheet;
        frameRect(spec, a, u.uFrameA.value);
        frameRect(spec, b, u.uFrameB.value);
        u.uMix.value = within;
      }
      const showB = u.uMix.value >= 0.5;
      shown.sheet = showB ? u.uSheetB.value : u.uSheetA.value;
      shown.normal = showB ? normal : normalA;
      shown.rect.copy(showB ? u.uFrameB.value : u.uFrameA.value);
      u.uNormA.value = normalA ?? sheet;
      u.uNormB.value = normal ?? sheet;
      u.uHasNormal.value = normal && normalA ? 1 : 0;
      u.uAnim.value = 1;
      return true;
    },
  };
}

/** A point on the plane from image coordinates (u from the left, v from the top). */
function planePoint(entry, [u, v], z = 0) {
  return new Vector3((u - 0.5) * entry.aspect, entry.info.waterline - v, z);
}

const worldPos = new Vector3();

/** Turn `mesh` (a child somewhere under a yawed root) to face the camera around the vertical axis. */
export function faceCamera(mesh, camera, rootYaw) {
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
  const player = entry.anim ? createFramePlayer(entry.anim, material) : null;
  return {
    group,
    sprite: true,
    animated: Boolean(player),
    /** Start an action of the frame sheets: 'attack', 'hit' or 'death'. */
    play(name, now) { player?.play(name, now); },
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
      const animated = player ? player.update(state.now ?? performance.now(), time) : false;
      if (!animated) {
        useNormalPass(material, entry);
        // swap to the attack or hit picture while those moments last, when they exist
        const want = state.hurt > 0.25 && entry.poses.hit ? 'hit' : state.lunge > 0.2 && entry.poses.attack ? 'attack' : null;
        if (want !== pose) {
          pose = want;
          material.uniforms.uPoseMap.value = want ? entry.poses[want] : entry.texture;
          material.uniforms.uPose.value = want ? 1 : 0;
        }
      }
      // a lean into the lunge and back from a blow, on top of the animator's moves (gentler when the frames move)
      mesh.rotation.z = (state.lunge * 0.06 - state.hurt * 0.05) * (animated ? 0.4 : 1);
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
  const player = entry.anim ? createFramePlayer(entry.anim, material) : null;
  keeper.sprite = {
    mesh, material,
    /** Start an action of the frame sheets: 'attack' (the oar thrust), 'hit' or 'death' (the flame gutters). */
    play(name, now = performance.now()) { player?.play(name, now); },
    update(state) {
      faceCamera(mesh, view.camera, keeper.group.rotation.y);
      mesh.rotation.z = state.roll;
      const animated = player ? player.update(performance.now(), state.time ?? 0) : false;
      if (!animated) {
        useNormalPass(material, entry);
        const want = state.hurt > 0.25 && entry.poses.hit ? 'hit' : state.flare > 0.4 && entry.poses.attack ? 'attack' : null;
        material.uniforms.uPoseMap.value = want ? entry.poses[want] : entry.texture;
        material.uniforms.uPose.value = want ? 1 : 0;
      }
      material.uniforms.uFlash.value = state.hurt * 0.6;
    },
    dispose() { mesh.geometry.dispose(); material.dispose(); },
  };
  return keeper.sprite;
}
