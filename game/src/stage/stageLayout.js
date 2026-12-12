// Where everything stands. The combat camera is fixed first; every other place is found by casting a ray
// from that camera through a point in stage pixels (1280x800) onto the water, so the boat, the tide pole and
// the foe slots land where the interface expects them: the tide pole under the tide tag at the left, the
// boat lower left, foes right of centre with feet above the hand and heads below the intent flags.
import { PerspectiveCamera, Vector3, Raycaster, Vector2, Plane } from 'three';

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 800;
export const FOV = 36;
export const HIGH_WATER = 0;
export const LOW_WATER = -0.6;

// Pitch puts the horizon 42% from the top: tan(pitch) = 0.16 * tan(fov / 2).
const PITCH = -Math.atan(0.16 * Math.tan((FOV / 2) * Math.PI / 180));
const COMBAT = { pos: new Vector3(0, 1.5, 0), yaw: -0.38, pitch: PITCH, fov: FOV };

// Target heights on screen in stage pixels for each size class.
const CLASS_PIXELS = { small: 136, medium: 182, large: 228, boss: 268 };
const CLASS_FEET = { small: 420, medium: 416, large: 410, boss: 404 };

function makeCamera(pose) {
  const camera = new PerspectiveCamera(pose.fov, STAGE_WIDTH / STAGE_HEIGHT, 0.1, 3000);
  camera.rotation.order = 'YXZ';
  camera.position.copy(pose.pos);
  camera.rotation.set(pose.pitch, pose.yaw, 0);
  camera.updateMatrixWorld(true);
  return camera;
}

const combatCamera = makeCamera(COMBAT);
const raycaster = new Raycaster();
const ndc = new Vector2();

/** A world point on the horizontal plane y = planeY seen at stage pixel (sx, sy) from the combat camera. */
export function groundAt(sx, sy, planeY = 0) {
  ndc.set((sx / STAGE_WIDTH) * 2 - 1, -(sy / STAGE_HEIGHT) * 2 + 1);
  raycaster.setFromCamera(ndc, combatCamera);
  const hit = new Vector3();
  const plane = new Plane(new Vector3(0, 1, 0), -planeY);
  if (!raycaster.ray.intersectPlane(plane, hit)) return new Vector3(sx / 40, planeY, -20);
  return hit;
}

/** The direction from the combat camera through stage pixel (sx, sy). */
export function directionAt(sx, sy) {
  ndc.set((sx / STAGE_WIDTH) * 2 - 1, -(sy / STAGE_HEIGHT) * 2 + 1);
  raycaster.setFromCamera(ndc, combatCamera);
  return raycaster.ray.direction.clone();
}

/** World units per stage pixel at a distance from the combat camera. */
export function unitsPerPixel(distance) {
  return (2 * distance * Math.tan((FOV / 2) * Math.PI / 180)) / STAGE_HEIGHT;
}

const keeperSpot = groundAt(196, 440);
const poleSpot = groundAt(78, 474);
const moonDirection = directionAt(472, 148);
const beaconDirection = directionAt(388, 0).setY(0).normalize();
const actionCentre = groundAt(700, 430);

/**
 * Foe slots for a line-up: one per foe, left to right, with the world position of the feet and the scale
 * that makes a model of `modelHeight` units stand `CLASS_PIXELS[sizeClass]` pixels tall.
 */
export function foeSlots(foes) {
  const count = Math.max(1, foes.length);
  const left = 520;
  const right = 1130;
  const span = Math.min(right - left, 228 * (count - 1) + (foes.some((f) => f.sizeClass === 'boss') ? 120 : 0));
  const centre = foes.length === 1 ? 830 : (left + right) / 2 + 20;
  return foes.map((foe, index) => {
    const sizeClass = CLASS_PIXELS[foe.sizeClass] ? foe.sizeClass : 'medium';
    const t = count === 1 ? 0.5 : index / (count - 1);
    const sx = count === 1 ? centre : centre - span / 2 + t * span;
    const sy = CLASS_FEET[sizeClass];
    const feet = groundAt(sx, sy);
    const distance = feet.distanceTo(COMBAT.pos);
    return { sx, sy, feet, distance, pixels: CLASS_PIXELS[sizeClass], sizeClass };
  });
}

/**
 * The scale for a model `modelHeight` units tall to stand `pixels` tall at `distance`, kept narrower than
 * `maxWidthPixels` so wide bodies do not swallow their neighbours.
 */
export function scaleFor(modelHeight, pixels, distance, modelWidth = 0, maxWidthPixels = Infinity) {
  const byHeight = (pixels * unitsPerPixel(distance)) / modelHeight;
  if (!modelWidth) return byHeight;
  return Math.min(byHeight, (maxWidthPixels * unitsPerPixel(distance)) / modelWidth);
}

/** The widest a foe of a size class may stand, in stage pixels. */
export const CLASS_MAX_WIDTH = { small: 190, medium: 250, large: 300, boss: 460 };

/** Camera poses for every screen. bossIntro is filled in from the boss's position when a boss stands. */
export function cameraPoses() {
  const toward = (from, target) => {
    const d = target.clone().sub(from);
    return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
  };
  const beaconFar = COMBAT.pos.clone().addScaledVector(beaconDirection, 120);
  const titlePos = new Vector3(-5.5, 2.3, 9);
  const titleLook = toward(titlePos, beaconFar.clone().setY(6));
  const chartPos = new Vector3(2, 15, 7);
  const chartLook = toward(chartPos, actionCentre.clone().add(new Vector3(0, 0, -8)));
  const rewardPos = new Vector3(-1, 2.2, 2);
  const rewardLook = toward(rewardPos, COMBAT.pos.clone().addScaledVector(moonDirection, 60).setY(9));
  const lossPos = keeperSpot.clone().add(new Vector3(-5, 3.6, 7));
  const lossLook = toward(lossPos, keeperSpot.clone().add(new Vector3(0, 0.4, 0)));
  const winPos = new Vector3(-3, 2.4, 5);
  const winLook = toward(winPos, beaconFar.clone().setY(10));
  return {
    combat: { ...COMBAT, pos: COMBAT.pos.clone() },
    title: { pos: titlePos, yaw: titleLook.yaw, pitch: titleLook.pitch + 0.02, fov: 40 },
    chart: { pos: chartPos, yaw: chartLook.yaw, pitch: chartLook.pitch, fov: 44 },
    bossIntro: { ...COMBAT, pos: COMBAT.pos.clone() },
    reward: { pos: rewardPos, yaw: rewardLook.yaw, pitch: rewardLook.pitch - 0.06, fov: 38 },
    summaryWin: { pos: winPos, yaw: winLook.yaw, pitch: winLook.pitch - 0.02, fov: 40 },
    summaryLoss: { pos: lossPos, yaw: lossLook.yaw, pitch: lossLook.pitch, fov: 34 },
  };
}

/** A push-in pose that frames a boss standing at `feet` and `height` units tall. */
export function bossIntroPose(feet, height) {
  const target = feet.clone().add(new Vector3(0, height * 0.55, 0));
  const from = COMBAT.pos.clone().lerp(target, 0.42).setY(1.1 + height * 0.2);
  const d = target.clone().sub(from);
  return { pos: from, yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov: 34 };
}

export const layout = {
  combatPose: COMBAT,
  keeperSpot,
  poleSpot,
  moonDirection,
  beaconDirection,
  actionCentre,
  cameraPosition: COMBAT.pos.clone(),
};
