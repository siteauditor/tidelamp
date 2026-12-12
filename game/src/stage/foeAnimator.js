// The foes on the stage: builds a body per actor, stands it in its slot at the size its class asks for, and
// moves it: bob with the swell, breathe, rise from the water on spawn, lunge at the boat on attack (impact
// at 300 ms), recoil with an emissive flash on a hit, sink with ripples on death. Duplicates differ in scale
// and phase. Submerged foes ride low at high tide; stranded foes stand on the bared rock at low tide.
import { Group, Vector3 } from 'three';
import { builderFor } from './foeModels/foeBuilders.js';
import { createCreatureMaterial, createEyeMaterial } from './creatureMaterial.js';
import { buildSpriteModel } from './spriteActors.js';
import { foeSlots, scaleFor, layout, CLASS_MAX_WIDTH, HIGH_WATER } from './stageLayout.js';
import { mulberry, hashSeed } from './stageRandom.js';

const RISE_MS = 900;
const SINK_MS = 1300;
const LUNGE_MS = 680;
const IMPACT_MS = 300;

const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Build the animator; it owns a group to add to the scene. `sprites` is the rendered-art library. */
export function createFoeAnimator({ sea, tide, seed, sprites, view }) {
  const group = new Group();
  const actors = new Map();
  const keeperPoint = layout.keeperSpot.clone();
  const cameraPoint = layout.cameraPosition.clone();
  const surface = { height: 0, nx: 0, ny: 1, nz: 0 };
  const towardKeeper = new Vector3();
  const headWorld = new Vector3();

  /** A rendered sprite body when the picture has loaded, else the low-poly one. */
  const makeModel = (kind, skin, eyes, rng) => {
    const entry = sprites?.get(kind);
    if (entry) return buildSpriteModel(entry, view);
    const { module } = builderFor(kind);
    const model = module.build({ skin, eyes, rng, kind });
    model.group.traverse((o) => { if (o.isMesh && o.material === skin) { o.castShadow = true; o.receiveShadow = true; } });
    return model;
  };

  const build = (spec, index) => {
    const rng = mulberry(hashSeed(`${seed}:${spec.id}:${spec.kind}`));
    const { eyeColour } = builderFor(spec.kind);
    const skin = createCreatureMaterial({ tint: spec.kind === 'kelpStrangler' ? '#0a100b' : '#0b0e10' });
    const eyes = createEyeMaterial(eyeColour, 5);
    const model = makeModel(spec.kind, skin, eyes, rng);
    const root = new Group();
    const motion = new Group();
    root.add(motion);
    motion.add(model.group);
    group.add(root);
    return {
      id: spec.id, kind: spec.kind, spec, model, root, motion, skin, eyes, eyeBase: eyes.color.clone(), rng,
      phase: rng() * Math.PI * 2, wobble: 0.93 + rng() * 0.14,
      slot: null, target: new Vector3(), scale: 1, placed: false,
      riseStart: -1, risen: 0, sinkStart: -1, lungeStart: -1, hurt: 0, flash: 0,
      resolveRise: null, resolveSink: null, gone: false, order: index,
    };
  };

  const layoutAll = () => {
    const living = [...actors.values()].filter((a) => a.sinkStart < 0).sort((a, b) => (a.spec.row ?? a.order) - (b.spec.row ?? b.order));
    const slots = foeSlots(living.map((a) => a.spec));
    living.forEach((actor, i) => {
      const slot = slots[i];
      actor.slot = slot;
      actor.target.copy(slot.feet);
      const classScale = actor.model.sprite
        ? scaleFor(actor.model.height, slot.spritePixels, slot.distance)
        : scaleFor(actor.model.height, slot.pixels, slot.distance, actor.model.width, CLASS_MAX_WIDTH[slot.sizeClass]);
      actor.scale = classScale * (actor.model.sprite ? (0.97 + (actor.wobble - 0.93) * 0.43) * actor.model.scaleBoost : actor.wobble);
      if (!actor.placed) {
        actor.root.position.copy(slot.feet);
        actor.placed = true;
      }
    });
  };

  const animator = {
    group,
    actors,
    /** Match the bodies to the living list from the interface. */
    set(foes, now) {
      const seen = new Set();
      foes.forEach((spec, index) => {
        seen.add(spec.id);
        let actor = actors.get(spec.id);
        if (!actor || actor.kind !== spec.kind) {
          if (actor) animator.remove(actor.id, now, true);
          actor = build(spec, index);
          actors.set(spec.id, actor);
          actor.riseStart = now;
        }
        actor.spec = spec;
      });
      for (const actor of actors.values()) {
        if (!seen.has(actor.id) && actor.sinkStart < 0) animator.remove(actor.id, now, false);
      }
      layoutAll();
    },
    /** Raise a foe from the water; resolves when it stands. */
    spawn(id, now) {
      const actor = actors.get(id);
      if (!actor) return Promise.resolve();
      if (actor.risen >= 1) actor.riseStart = now - RISE_MS * 0.6;
      return new Promise((resolve) => {
        actor.resolveRise = resolve;
        setTimeout(resolve, RISE_MS + 50);
      });
    },
    /** A lunge at the boat; resolves on the impact frame. */
    lunge(id, now) {
      const actor = actors.get(id);
      if (!actor || actor.sinkStart >= 0) return Promise.resolve();
      actor.lungeStart = now;
      actor.model.play?.('attack', now);
      return new Promise((resolve) => setTimeout(resolve, IMPACT_MS));
    },
    /** A hit: recoil and flash, harder for bigger blows. */
    hurt(id, amount) {
      const actor = actors.get(id);
      if (!actor) return;
      const strength = Math.min(1, 0.35 + (amount ?? 4) / 16);
      actor.hurt = Math.max(actor.hurt, strength);
      actor.flash = 1;
      if (actor.sinkStart < 0) actor.model.play?.('hit', performance.now());
    },
    /** Sink a foe and drop it; resolves on the first impact of the sinking. */
    remove(id, now, instantly) {
      const actor = actors.get(id);
      if (!actor) return Promise.resolve();
      if (instantly) {
        group.remove(actor.root);
        actors.delete(id);
        return Promise.resolve();
      }
      if (actor.sinkStart < 0) actor.sinkStart = now;
      actor.flash = Math.max(actor.flash, 0.8);
      actor.model.play?.('death', now);
      layoutAll();
      return new Promise((resolve) => setTimeout(resolve, 420));
    },
    /** Foam circles for the sea where foes meet the water. */
    foam(list) {
      for (const actor of actors.values()) {
        if (actor.gone) continue;
        const sinking = actor.sinkStart >= 0;
        const inWater = actor.model.mode !== 'fly' || sinking;
        const radius = actor.model.width * actor.scale * 0.32;
        const strength = sinking ? 1.2 : actor.risen < 1 ? 1.2 : inWater ? actor.standingOnRock ? 0.2 : 0.85 : 0.25;
        list.push({ x: actor.root.position.x, z: actor.root.position.z, radius, strength });
      }
      return list;
    },
    update(now, dt, time) {
      const level = tide.level;
      // a rendered picture that arrived since a body was built replaces the low-poly one
      if (sprites && sprites.version !== animator.spriteVersion) {
        animator.spriteVersion = sprites.version;
        let swapped = false;
        for (const actor of actors.values()) {
          if (actor.model.sprite || !sprites.has(actor.kind)) continue;
          actor.motion.remove(actor.model.group);
          actor.model.group.traverse((o) => { o.geometry?.dispose?.(); });
          actor.model = buildSpriteModel(sprites.get(actor.kind), view);
          actor.motion.add(actor.model.group);
          swapped = true;
        }
        if (swapped) layoutAll();
      }
      for (const actor of [...actors.values()]) {
        const { model, root, motion } = actor;
        // glide to the slot when the line-up changes
        root.position.x += (actor.target.x - root.position.x) * (1 - Math.exp(-dt * 3));
        root.position.z += (actor.target.z - root.position.z) * (1 - Math.exp(-dt * 3));
        sea.sample(root.position.x, root.position.z, surface);
        const size = model.height * actor.scale;
        // where the feet rest
        const traits = actor.spec.traits ?? [];
        const ground = tide.heightAt(root.position.x, root.position.z);
        let base = level + surface.height;
        actor.standingOnRock = false;
        if (model.sprite) {
          // a rendered body carries its own base: stranded ones keep their footing as the water drops away,
          // so low tide bares more of the rock; submerged ones ride a little lower at high water
          if (model.hover) base += model.hover * size + Math.sin(time * 1.1 + actor.phase) * 0.05 * size;
          if (traits.includes('stranded') && tide.tide === 'low') { base = HIGH_WATER + surface.height * 0.2; actor.standingOnRock = true; }
          else if (traits.includes('submerged') && tide.tide === 'high') base -= size * 0.1;
        } else if (model.mode === 'fly') base = level + surface.height * 0.4 + (model.hover ?? 0.6) * actor.scale + Math.sin(time * 1.1 + actor.phase) * 0.08 * actor.scale;
        else if (traits.includes('stranded') && tide.tide === 'low' && ground > level - 0.05) { base = ground; actor.standingOnRock = true; }
        else if (traits.includes('submerged') && tide.tide === 'high') base -= size * 0.3;
        else base -= size * 0.08;
        // rising and sinking
        if (actor.riseStart >= 0) {
          const t = Math.min(1, (now - actor.riseStart) / RISE_MS);
          actor.risen = easeOut(t);
          if (t >= 1) { actor.riseStart = -1; actor.resolveRise?.(); actor.resolveRise = null; }
        }
        let sink = 0;
        if (actor.sinkStart >= 0) {
          const t = Math.min(1, (now - actor.sinkStart) / SINK_MS);
          // an animated body plays most of its death before the water takes it
          sink = easeInOut(model.animated ? Math.max(0, (t - 0.35) / 0.65) : t);
          if (t >= 1) {
            group.remove(root);
            actors.delete(actor.id);
            actor.gone = true;
            continue;
          }
        }
        const under = (1 - actor.risen) * size * 1.15 + sink * size * 1.25;
        root.position.y = base - under;
        // face between the boat and the camera, so the creature turns its eyes on the keeper
        towardKeeper.copy(keeperPoint).lerp(cameraPoint, 0.55).sub(root.position);
        const yaw = Math.atan2(towardKeeper.x, towardKeeper.z);
        root.rotation.y = yaw;
        // tilt with the swell, more for swimmers
        const tilt = model.sprite ? 0.3 : model.mode === 'fly' ? 0.2 : 0.6;
        root.rotation.x = Math.atan2(surface.nz, surface.ny) * tilt + sink * 0.5;
        root.rotation.z = -Math.atan2(surface.nx, surface.ny) * tilt + sink * 0.3;
        // lunge: draw back, strike toward the boat, return
        let lunge = 0;
        if (actor.lungeStart >= 0) {
          const t = (now - actor.lungeStart) / LUNGE_MS;
          if (t >= 1) actor.lungeStart = -1;
          else if (t < 0.2) lunge = -0.25 * easeInOut(t / 0.2);
          else if (t < 0.44) lunge = -0.25 + 1.25 * easeOut((t - 0.2) / 0.24);
          else lunge = 1 - easeInOut((t - 0.44) / 0.56);
        }
        actor.hurt = Math.max(0, actor.hurt - dt * 2.6);
        actor.flash = Math.max(0, actor.flash - dt * 4);
        motion.position.set(0, 0, Math.max(0, lunge) * size * 0.55 - actor.hurt * size * 0.2);
        motion.position.y = Math.max(0, lunge) * size * 0.08;
        motion.rotation.x = -actor.hurt * 0.25 + Math.max(0, lunge) * 0.12;
        // breathing and size
        const breathe = 1 + Math.sin(time * 1.25 + actor.phase) * (model.sprite ? 0.015 : 0.022);
        model.group.scale.set(actor.scale * (model.sprite ? 2 - breathe : 1), actor.scale * breathe, actor.scale);
        model.tick(time + actor.phase, { lunge: Math.max(0, lunge), hurt: actor.hurt, now });
        if (model.setFlash) model.setFlash(actor.flash);
        else actor.skin.userData.flash.value = actor.flash;
        actor.eyes.color.copy(actor.eyeBase).multiplyScalar(1 + actor.flash * 1.5 - sink * 0.9);
        // remember where the head is for anchors
        const head = model.group.userData.head;
        if (head) head.getWorldPosition(headWorld);
        actor.headY = head ? headWorld.y : root.position.y + size;
        actor.size = size;
      }
    },
    dispose() {
      for (const actor of actors.values()) {
        actor.model.dispose?.();
        actor.root.traverse((o) => { o.geometry?.dispose?.(); });
        actor.skin.dispose();
        actor.eyes.dispose();
      }
      actors.clear();
    },
  };
  return animator;
}
