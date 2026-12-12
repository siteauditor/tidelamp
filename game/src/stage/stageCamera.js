// The camera: a perspective lens low over the water, behind and left of the boat. Screen changes glide
// between poses and never cut. On top of the pose: a slow sway as if on a swell, a slight parallax from the
// pointer, and a push-in on heavy hits that springs back.
import { PerspectiveCamera, Vector3 } from 'three';
import { cameraPoses, STAGE_WIDTH, STAGE_HEIGHT } from './stageLayout.js';

const GLIDE = 1.9;

/** Build the camera rig. */
export function createStageCamera({ reducedMotion }) {
  const poses = cameraPoses();
  const camera = new PerspectiveCamera(poses.combat.fov, STAGE_WIDTH / STAGE_HEIGHT, 0.1, 3000);
  camera.rotation.order = 'YXZ';
  const current = { pos: poses.combat.pos.clone(), yaw: poses.combat.yaw, pitch: poses.combat.pitch, fov: poses.combat.fov };
  let target = poses.combat;
  let mode = 'combat';
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  // the part of the view that moves with the pointer and the sway, for layers that need their own parallax
  const parallax = { yaw: 0, pitch: 0, x: 0, y: 0 };
  const push = { value: 0, velocity: 0 };
  const forward = new Vector3();
  let motion = reducedMotion ? 0.2 : 1;

  const onPointer = (event) => {
    pointer.x = Math.max(-1, Math.min(1, (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1));
    pointer.y = Math.max(-1, Math.min(1, (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1));
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  const place = (time) => {
    camera.position.copy(current.pos);
    const swayY = Math.sin(time * 0.52) * 0.045 + Math.sin(time * 0.31 + 1.3) * 0.025;
    const swayX = Math.sin(time * 0.23) * 0.03;
    camera.position.y += swayY * motion;
    camera.position.x += swayX * motion;
    const yawShift = (Math.sin(time * 0.17) * 0.004 - pointer.sx * 0.014) * motion;
    const pitchShift = (Math.sin(time * 0.29 + 0.7) * 0.003 - pointer.sy * 0.008) * motion;
    parallax.yaw = yawShift;
    parallax.pitch = pitchShift;
    parallax.x = pointer.sx * motion;
    parallax.y = pointer.sy * motion;
    const yaw = current.yaw + yawShift;
    const pitch = current.pitch + pitchShift;
    camera.rotation.set(pitch, yaw, Math.sin(time * 0.41) * 0.006 * motion);
    camera.getWorldDirection(forward);
    camera.position.addScaledVector(forward, push.value * 1.6 * motion);
    camera.fov = current.fov - push.value * 1.5 * motion;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };

  const rig = {
    camera,
    parallax,
    get mode() { return mode; },
    /** Glide to a screen's pose; `pose` overrides the stored one (the boss intro is built from the boss). */
    setMode(next, pose) {
      mode = next;
      target = pose ?? poses[next] ?? poses.combat;
    },
    /** Jump straight to the current target (first frame only, so the stage never opens mid-glide). */
    snap() {
      current.pos.copy(target.pos);
      current.yaw = target.yaw;
      current.pitch = target.pitch;
      current.fov = target.fov;
    },
    /** A push toward the action on a heavy hit; strength 0..1. */
    kick(strength) {
      push.velocity += 2.4 * Math.min(1, strength);
    },
    setReducedMotion(on) { motion = on ? 0.2 : 1; },
    update(dt, time) {
      const k = 1 - Math.exp(-dt * GLIDE);
      current.pos.lerp(target.pos, k);
      let dyaw = target.yaw - current.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      current.yaw += dyaw * k;
      current.pitch += (target.pitch - current.pitch) * k;
      current.fov += (target.fov - current.fov) * k;
      const pk = 1 - Math.exp(-dt * 3);
      pointer.sx += (pointer.x - pointer.sx) * pk;
      pointer.sy += (pointer.y - pointer.sy) * pk;
      // a damped spring for the push-in
      push.velocity += (-push.value * 40 - push.velocity * 9) * dt;
      push.value += push.velocity * dt;
      place(time);
    },
    dispose() { window.removeEventListener('pointermove', onPointer); },
  };
  place(0);
  return rig;
}
