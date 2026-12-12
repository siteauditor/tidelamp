// The stage contract the interface calls (final-pass section 5): a lit 3D sea behind every screen.
// createStage(canvas, { act, seed, quality, reducedMotion }) builds it and returns the stage object below.
// Every method is safe to call at any time; play() always returns a promise that settles on the animation's
// impact frame, so the interface can time its numbers to it.
import { Scene, FogExp2, Vector3, Color } from 'three';
import { createStageRenderer } from './stageRenderer.js';
import { createStageCamera } from './stageCamera.js';
import { createSky } from './skyDome.js';
import { createSea } from './seaSurface.js';
import { createTide } from './tideLevel.js';
import { createLights } from './stageLights.js';
import { createPost } from './postEffects.js';
import { createSetPieces } from './setPieces.js';
import { createKeeper } from './keeperBoat.js';
import { createFoeAnimator } from './foeAnimator.js';
import { updateCreatureRim } from './creatureMaterial.js';
import { createSpriteLibrary } from './spriteLibrary.js';
import { createSeaReflection } from './seaReflection.js';
import { createPlates } from './plateLayers.js';
import { createParticles } from './stageParticles.js';
import { attachKeeperSprite, updateSpriteShared } from './spriteActors.js';
import { createEffects } from './stageEffects.js';
import { unitsPerPixel } from './stageLayout.js';
import { paletteFor, mixPalettes } from './actPalettes.js';
import { presetFor, guessLevel, createFrameWatch, levelBelow, QUALITY_LEVELS } from './qualityPresets.js';
import { screenMood, blendMood } from './screenMoods.js';
import { layout, bossIntroPose, STAGE_WIDTH, STAGE_HEIGHT } from './stageLayout.js';
import { hashSeed } from './stageRandom.js';

const PALETTE_GLIDE_S = 1.6;
const KEEPER_SPRITE_PIXELS = 330;
const EVENT_IMPACT_MS = { hit: 60, guard: 140, status: 120, cardPlayed: 180, victory: 700, defeat: 900 };

/** Build the stage on a canvas. Throws when WebGL is unavailable; the interface then keeps its flat backdrop. */
export function createStage(canvas, { act = 1, seed = 'tidelamp', quality = 'auto', reducedMotion = false } = {}) {
  const seedNumber = hashSeed(seed);
  const view = createStageRenderer(canvas);
  const renderer = view.renderer;
  let auto = !QUALITY_LEVELS.includes(quality);
  let level = auto ? guessLevel(view.gl) : quality;
  let preset = presetFor(level);

  const scene = new Scene();
  let palette = paletteFor(act);
  let glide = null;
  scene.fog = new FogExp2(palette.fog.clone(), palette.fogDensity);

  const moonBearing = Math.atan2(layout.moonDirection.x, -layout.moonDirection.z);
  const duskDirection = new Vector3(Math.sin(moonBearing + 0.95), 0, -Math.cos(moonBearing + 0.95));
  const rig = createStageCamera({ reducedMotion });
  const sky = createSky(palette, layout.moonDirection, duskDirection, seedNumber);
  const tide = createTide(palette, seedNumber);
  const sea = createSea({ palette, tide, preset, seed: seedNumber, moonDirection: layout.moonDirection, duskDirection, centre: layout.actionCentre });
  const particles = createParticles({ preset, seed: seedNumber, wind: { x: sea.waves[0].dx, z: sea.waves[0].dz } });
  const lights = createLights({ palette, moonDirection: layout.moonDirection, centre: layout.actionCentre, keeperSpot: layout.keeperSpot });
  const pieces = createSetPieces({ palette, seed: seedNumber, preset });
  const keeper = createKeeper();
  const sprites = createSpriteLibrary(renderer);
  const mirror = createSeaReflection(renderer);
  const eye = { camera: rig.camera };
  const foes = createFoeAnimator({ sea, tide, seed: seedNumber, sprites, view: eye });
  const effects = createEffects({ renderer, view: eye });
  const post = createPost(renderer);

  keeper.group.position.copy(layout.keeperSpot);
  // the boat lies nearly side-on to the camera, bow toward the foes, so the keeper reads in profile
  const yaw = layout.combatPose.yaw;
  const bow = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).addScaledVector(new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), 0.42);
  keeper.group.rotation.y = Math.atan2(-bow.z, bow.x);
  keeper.lightMount.add(lights.lantern);
  // rendered backdrop plates, when present, take over from the real-time sky clouds, islands and beacon
  const plates = createPlates({
    renderer, camera: rig.camera, parallax: rig.parallax,
    onChange(has) {
      sky.setOverlay(has.sky, has.moonDir, has.disc);
      pieces.islands.visible = !has.far;
      pieces.beacon.visible = !has.far;
    },
  });
  plates.setAct(act);
  scene.add(sky.group, plates.group, sea.mesh, tide.group, pieces.group, keeper.group, foes.group, particles.group, effects.group, ...lights.nodes);

  const state = {
    lantern: 1, mode: 'combat', mood: screenMood('combat'), moodTarget: screenMood('combat'),
    calm: 1, calmTarget: 1, frame: 0, disposed: false, raf: 0, lost: false,
  };
  const watch = createFrameWatch(() => {
    if (!auto || level === 'low') return;
    level = levelBelow(level);
    preset = presetFor(level);
    applyPreset();
  });

  function applyPalette(p) {
    sky.setPalette(p);
    sea.setPalette(p);
    tide.setPalette(p);
    lights.setPalette(p);
    pieces.setPalette(p);
    plates.setPalette(p);
    particles.setPalette(p);
    scene.fog.color.copy(p.fog);
    scene.fog.density = p.fogDensity;
    post.setGrade(p.grade);
  }

  function applyPreset() {
    view.setPreset(preset);
    post.setPreset(preset);
    mirror.setPreset(preset);
    sea.setMirror(mirror, preset);
    lights.setPreset(preset);
    sky.setCloudCount(preset.clouds);
    pieces.setPreset(preset);
    plates.setPreset(preset);
    particles.setPreset(preset);
    scene.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true;
    });
    watch.reset();
  }
  applyPreset();
  applyPalette(palette);

  let resolveReady;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const surface = { height: 0, nx: 0, ny: 1, nz: 0 };
  const lanternWorld = new Vector3();
  const lampDirection = new Vector3();
  const foamList = [];
  const mirrorHidden = [sea.mesh, particles.group];
  const anchorCache = new Map();
  const projected = new Vector3();
  const start = performance.now();
  let last = start;

  const onLost = () => { state.lost = true; cancelAnimationFrame(state.raf); };
  canvas.addEventListener('webglcontextlost', onLost);

  function frame(now) {
    if (state.disposed || state.lost) return;
    state.raf = requestAnimationFrame(frame);
    const elapsed = now - last;
    last = now;
    if (document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
    const time = (now - start) / 1000;
    if (state.frame > 2) watch.sample(elapsed);
    if (view.fit()) post.resize();

    if (glide) {
      glide.t = Math.min(1, glide.t + dt / PALETTE_GLIDE_S);
      palette = mixPalettes(glide.from, glide.to, glide.t);
      applyPalette(palette);
      if (glide.t >= 1) { palette = glide.to; glide = null; }
    }
    state.mood = blendMood(state.mood, state.moodTarget, 1 - Math.exp(-dt * 1.6));
    state.calm += (state.calmTarget * state.mood.calm - state.calm) * (1 - Math.exp(-dt * 0.9));
    sea.uniforms.uCalm.value = state.calm;

    tide.update(now, dt);
    rig.update(dt, time);
    plates.update(dt);
    sky.update(time, rig.camera);
    if (!keeper.sprite && sprites.has('keeper')) {
      // the rendered keeper and boat: at least 220 px wide on the stage, waterline where the boat floats
      const distance = layout.keeperSpot.distanceTo(layout.cameraPosition);
      attachKeeperSprite(keeper, sprites.get('keeper'), eye, KEEPER_SPRITE_PIXELS * unitsPerPixel(distance));
    }
    sea.sample(keeper.group.position.x, keeper.group.position.z, surface);
    const lanternFraction = state.lantern * state.mood.lantern;
    const flare = keeper.update(time, dt, surface, lanternFraction, tide.level + surface.height);
    const flicker = 0.94 + Math.sin(time * 13.1) * 0.025 + Math.sin(time * 7.3 + 1) * 0.035;
    lights.lanternBoost = 1 + flare * 0.7;
    lights.update(lanternFraction, flicker);
    keeper.lanternNode.getWorldPosition(lanternWorld);
    updateSpriteShared(palette.spriteTint, tide.level, lanternWorld, palette.lantern, lights.lanternLevel * flicker * lights.lanternBoost);
    foes.update(now, dt, time);
    effects.update(now);
    pieces.setBeacon(state.mood.beacon);
    pieces.update(time);
    sea.update(time, lanternWorld, lights.lanternLevel * flicker, tide.level, tide.foamPulse);
    foamList.length = 0;
    foamList.push({ x: keeper.group.position.x, z: keeper.group.position.z, radius: 1.05, strength: 0.7 });
    foamList.push({ x: tide.pole.position.x, z: tide.pole.position.z, radius: 0.12, strength: 0.9 });
    const foamAll = foes.foam(foamList);
    sea.setFoam(foamAll);
    particles.update(time, tide.level, lanternWorld, foamAll);
    lampDirection.copy(lanternWorld).sub(layout.actionCentre).normalize();
    updateCreatureRim(palette.moon, layout.moonDirection, rig.camera, 1.7 * palette.moonStrength, palette.lantern, lampDirection, 0.85 * lights.lanternLevel * flicker * lights.lanternBoost);

    post.state.uExposure.value = palette.grade.exposure * state.mood.exposure;
    post.state.uDesaturate.value = state.mood.desaturate;
    post.state.uWarmth.value = state.mood.warmth;
    mirror.render(scene, rig.camera, tide.level, mirrorHidden);
    if (post.enabled) post.render(scene, rig.camera, time);
    else {
      renderer.setRenderTarget(null);
      renderer.toneMappingExposure = state.mood.exposure;
      renderer.render(scene, rig.camera);
    }
    anchorCache.clear();
    state.frame += 1;
    if (state.frame === 2) resolveReady();
  }

  /** Project a world point to stage pixels. */
  function toStage(point, alive) {
    projected.copy(point).project(rig.camera);
    const x = (projected.x + 1) * 0.5 * STAGE_WIDTH;
    const y = (1 - projected.y) * 0.5 * STAGE_HEIGHT;
    const visible = alive && projected.z < 1 && x > -60 && x < STAGE_WIDTH + 60 && y > -60 && y < STAGE_HEIGHT + 60;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, visible };
  }

  const point = new Vector3();
  function computeAnchor(id, part) {
    if (id === 'keeper' || id === 'player') {
      const node = part === 'head' ? keeper.anchors.head : part === 'feet' ? keeper.anchors.feet : keeper.anchors.centre;
      node.getWorldPosition(point);
      return toStage(point, true);
    }
    const actor = foes.actors.get(id);
    if (!actor || actor.gone) return { x: 0, y: 0, visible: false };
    const feetY = actor.root.position.y + (actor.model.mode === 'fly' ? 0 : actor.size * 0.06);
    const headY = actor.headY ?? feetY + actor.size;
    const alive = actor.sinkStart < 0 && actor.risen > 0.35;
    if (part === 'head') point.set(actor.root.position.x, headY, actor.root.position.z);
    else if (part === 'feet') point.set(actor.root.position.x, feetY, actor.root.position.z);
    else point.set(actor.root.position.x, (feetY + headY) / 2, actor.root.position.z);
    return toStage(point, alive);
  }

  const stage = {
    ready,
    setQuality(next) {
      auto = !QUALITY_LEVELS.includes(next);
      level = auto ? guessLevel(view.gl) : next;
      preset = presetFor(level);
      applyPreset();
    },
    get quality() { return level; },
    setCamera(mode) {
      state.mode = mode;
      if (mode === 'bossIntro') {
        const boss = [...foes.actors.values()].find((a) => a.spec.sizeClass === 'boss' && a.sinkStart < 0);
        rig.setMode(mode, boss ? bossIntroPose(boss.target, boss.size ?? 4) : undefined);
      } else rig.setMode(mode);
      state.moodTarget = screenMood(mode);
      if (state.frame === 0) { rig.snap(); state.mood = state.moodTarget; }
    },
    setAct(next) {
      const target = paletteFor(next);
      if (target.act === palette.act && !glide) return;
      glide = { from: palette, to: target, t: state.frame === 0 ? 1 : 0 };
      if (state.frame === 0) { palette = target; glide = null; applyPalette(palette); }
      plates.setAct(next);
    },
    setTide(levelName, animate) {
      return tide.set(levelName, Boolean(animate) && state.frame > 0, performance.now());
    },
    setLantern(fraction) {
      state.lantern = Math.max(0, Math.min(1, Number(fraction) || 0));
    },
    setActors({ foes: foeSpecs } = {}) {
      const list = Array.isArray(foeSpecs) ? foeSpecs : [];
      if (list.some((f) => !foes.actors.has(f.id))) state.calmTarget = 1;
      foes.set(list, performance.now());
      if (state.mode === 'bossIntro') stage.setCamera('bossIntro');
    },
    play(event, payload = {}) {
      try {
        return playEvent(event, payload ?? {});
      } catch {
        return Promise.resolve();
      }
    },
    anchorOf(actorId, part = 'center') {
      const key = `${actorId}:${part}`;
      let anchor = anchorCache.get(key);
      if (!anchor) {
        anchor = computeAnchor(actorId, part);
        anchorCache.set(key, anchor);
      }
      return { x: anchor.x, y: anchor.y, visible: anchor.visible };
    },
    renderProp(cardId, width, height) {
      return null;
    },
    dispose() {
      if (state.disposed) return;
      state.disposed = true;
      cancelAnimationFrame(state.raf);
      canvas.removeEventListener('webglcontextlost', onLost);
      rig.dispose();
      foes.dispose();
      keeper.sprite?.dispose();
      sprites.dispose();
      mirror.dispose();
      sky.dispose();
      sea.dispose();
      tide.dispose();
      pieces.dispose();
      plates.dispose();
      particles.dispose();
      effects.dispose();
      post.dispose();
      scene.traverse((o) => { o.geometry?.dispose?.(); });
      view.dispose();
    },
  };

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isKeeper = (id) => id === 'keeper' || id === 'player';
  const fxFeet = new Vector3();
  const fxHead = new Vector3();

  /** Play an effect on an actor: pinned at its water point, or at the middle of a figure hanging in the air. */
  function effectOn(name, id, options = {}) {
    if (isKeeper(id)) {
      keeper.anchors.feet.getWorldPosition(fxFeet);
      keeper.anchors.head.getWorldPosition(fxHead);
      effects.play(name, fxFeet, Math.max(0.6, fxHead.y - fxFeet.y), options);
      return;
    }
    const actor = foes.actors.get(id);
    if (!actor) return;
    // a foe that has just been set up has no measured size yet: its body's height at its scale stands in
    const size = actor.size ?? actor.model.height * actor.scale;
    const flying = Boolean(actor.model.hover) || actor.model.mode === 'fly';
    fxFeet.copy(actor.root.position);
    if (flying) fxFeet.y += size * 0.5;
    else if (actor.size === undefined) fxFeet.y = tide.level;
    effects.play(name, fxFeet, size, { ...options, onBody: flying });
  }

  function playEvent(event, payload) {
    const now = performance.now();
    const id = payload.id;
    switch (event) {
      case 'spawn':
        effectOn('splash', id, { delay: 120 });
        return foes.spawn(id, now);
      case 'attack':
        if (isKeeper(id)) { keeper.cardPlayed(true); return wait(220); }
        return foes.lunge(id, now);
      case 'hit': {
        const amount = Number(payload.amount) || 0;
        // a blow the guard swallows whole shows the guard; a heavy or killing one lands as an impact
        const fx = amount <= 0 ? 'guard' : amount >= 12 || payload.lethal ? 'impact' : isKeeper(id) ? 'impact' : 'slash';
        effectOn(fx, id);
        if (isKeeper(id)) {
          keeper.hit(Math.min(1, 0.3 + amount / 14));
          if (amount >= 8) { rig.kick(Math.min(1, amount / 18)); effectOn('splash', id, { delay: 60 }); }
        } else {
          foes.hurt(id, amount);
          if (amount >= 14 || payload.lethal) rig.kick(0.35);
        }
        return wait(EVENT_IMPACT_MS.hit);
      }
      case 'guard':
        effectOn('guard', id);
        return wait(EVENT_IMPACT_MS.guard);
      case 'status':
        if (/burn|kindle|ember|scorch|flame/i.test(String(payload.status ?? ''))) effectOn('ember', id);
        return wait(EVENT_IMPACT_MS.status);
      case 'death':
        effectOn('death', id);
        effectOn('splash', id, { delay: 420 });
        return foes.remove(id, now, false);
      case 'tideFlip': {
        // the turning water surges past the boat and every foe that stands in it
        effectOn('surge', 'keeper');
        let delay = 0;
        for (const actor of foes.actors.values()) {
          if (actor.sinkStart >= 0 || actor.model.hover || actor.model.mode === 'fly') continue;
          delay += 110;
          effectOn('surge', actor.id, { delay });
        }
        return tide.set(payload.tide === 'low' ? 'low' : 'high', true, now);
      }
      case 'cardPlayed':
        keeper.cardPlayed(Boolean(payload.target));
        return wait(EVENT_IMPACT_MS.cardPlayed);
      case 'victory':
        state.calmTarget = 0.45;
        return wait(EVENT_IMPACT_MS.victory);
      case 'defeat':
        state.lantern = 0;
        keeper.defeat();
        return wait(EVENT_IMPACT_MS.defeat);
      default:
        return Promise.resolve();
    }
  }

  // ?stagedebug hands the parts to the console for looking at things up close
  if (/[?&]stagedebug\b/.test(window.location?.search ?? '')) {
    window.tidelampStage = { stage, rig, scene, foes, keeper, tide, sea, lights, pieces, post, sprites, mirror, plates };
  }
  state.raf = requestAnimationFrame(frame);
  return stage;
}
