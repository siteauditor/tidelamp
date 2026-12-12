// Wreck Crab: wide and low. A lumpy carapace with cracked plates, six jointed legs splayed out, two claws
// raised high with pincers that snap, amber eyes on stalks.
import { Group, Vector3 } from 'three';
import { segment, plate, lump, eye, joint } from './partsKit.js';

export const EYE_COLOUR = '#ffb03a';

export function build({ skin, eyes, rng }) {
  const root = new Group();
  const body = joint(0, 0.5, 0);
  root.add(body);
  body.add(lump(skin, 0.95, 0.36, 0.72, rng, 0.14));
  // cracked plates on the back
  for (let i = 0; i < 4; i += 1) {
    const p = plate(skin, [[-0.32, -0.2], [0.28, -0.26], [0.36, 0.12], [-0.05, 0.3], [-0.38, 0.08]], 0.05);
    p.rotation.x = -Math.PI / 2 + (rng() - 0.5) * 0.25;
    p.rotation.z = (rng() - 0.5) * 0.6;
    p.position.set(-0.4 + i * 0.27 + (rng() - 0.5) * 0.08, 0.3 + (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.3);
    p.scale.setScalar(0.8 + rng() * 0.3);
    body.add(p);
  }
  // a ridge of spikes over the face
  for (let i = -2; i <= 2; i += 1) {
    body.add(segment(skin, new Vector3(i * 0.15, 0.22, 0.55), new Vector3(i * 0.2, 0.36, 0.72), 0.05, 0.005, 4));
  }
  // eye stalks
  const eyeL = eye(eyes, 0.06);
  const eyeR = eye(eyes, 0.06);
  for (const [side, e] of [[1, eyeL], [-1, eyeR]]) {
    body.add(segment(skin, new Vector3(side * 0.16, 0.18, 0.6), new Vector3(side * 0.22, 0.46, 0.72), 0.035, 0.025, 5));
    e.position.set(side * 0.22, 0.5, 0.73);
    body.add(e);
  }
  // legs: hip, knee, foot
  const legs = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i += 1) {
      const z = 0.32 - i * 0.32;
      const hip = joint(side * 0.75, 0.0, z);
      const knee = new Vector3(side * 0.5, 0.32, z * 0.4);
      const foot = new Vector3(side * 0.85, -0.5, z * 0.6);
      hip.add(segment(skin, new Vector3(0, 0, 0), knee, 0.075, 0.06, 5));
      hip.add(segment(skin, knee, foot, 0.06, 0.012, 5));
      hip.rotation.y = side * (i - 1) * 0.3;
      body.add(hip);
      legs.push({ hip, side, phase: i * 2.1 + (side > 0 ? 0 : 1) });
    }
  }
  // claws on arms, raised
  const claws = [];
  for (const side of [1, -1]) {
    const shoulder = joint(side * 0.55, 0.05, 0.45);
    body.add(shoulder);
    const elbow = new Vector3(side * 0.35, 0.35, 0.35);
    const wrist = new Vector3(side * 0.25, 0.72, 0.55);
    shoulder.add(segment(skin, new Vector3(), elbow, 0.1, 0.08, 6));
    shoulder.add(segment(skin, elbow, wrist, 0.08, 0.07, 6));
    const hand = joint(wrist.x, wrist.y, wrist.z);
    shoulder.add(hand);
    const upper = plate(skin, [[0, -0.06], [0.42, 0.02], [0.5, 0.14], [0.2, 0.16], [0, 0.1]], 0.12, 0.02);
    const lower = plate(skin, [[0, 0.02], [0.36, -0.02], [0.4, -0.1], [0.1, -0.12]], 0.1, 0.02);
    const pinch = joint();
    pinch.add(lower);
    hand.add(upper, pinch);
    hand.rotation.set(0, side > 0 ? -1.2 : -1.94, 0.7);
    claws.push({ shoulder, pinch, side });
  }
  root.userData.head = joint(0, 1.25, 0.4);
  root.add(root.userData.head);
  return {
    group: root,
    height: 1.3,
    width: 2.4,
    mode: 'stand',
    eyes: [eyeL, eyeR],
    tick(time, state) {
      body.position.y = 0.5 + Math.sin(time * 1.6) * 0.02;
      for (const leg of legs) {
        leg.hip.rotation.z = leg.side * (Math.sin(time * 2.2 + leg.phase) * 0.08 + state.lunge * 0.25);
      }
      for (const claw of claws) {
        const snap = Math.max(0, Math.sin(time * 1.3 + claw.side)) ** 6;
        claw.pinch.rotation.z = -0.1 - snap * 0.5 - state.lunge * 0.6;
        claw.shoulder.rotation.x = -state.lunge * 0.7 + Math.sin(time * 0.9 + claw.side) * 0.06;
      }
    },
  };
}
