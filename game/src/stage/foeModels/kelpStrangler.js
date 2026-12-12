// Kelp Strangler: a tall column of kelp stalks twisting round each other, a knotted head at the top with
// three green eyes, fronds that wave, and loose strands hanging from the knot like hair.
import { Group, Vector3 } from 'three';
import { plate, lump, eye, joint, taperedTendril } from './partsKit.js';

export const EYE_COLOUR = '#8dff6a';

export function build({ skin, eyes, rng }) {
  const root = new Group();
  const column = joint(0, 0, 0);
  root.add(column);
  const height = 2.3;
  const stalks = [];
  for (let i = 0; i < 6; i += 1) {
    const a0 = (i / 6) * Math.PI * 2;
    const points = [];
    for (let k = 0; k <= 8; k += 1) {
      const h = (k / 8) * height;
      const r = 0.24 + Math.sin(k * 0.9 + i) * 0.06 - (k / 8) * 0.1;
      const a = a0 + h * 1.7;
      points.push([Math.cos(a) * r, h, Math.sin(a) * r]);
    }
    const stalk = taperedTendril(skin, points, 0.1, 0.05, 32, 6);
    column.add(stalk);
    stalks.push(stalk);
  }
  // a matted base at the waterline
  for (let i = 0; i < 5; i += 1) {
    const b = lump(skin, 0.28, 0.16, 0.28, rng, 0.25);
    const a = (i / 5) * Math.PI * 2;
    b.position.set(Math.cos(a) * 0.25, 0.05, Math.sin(a) * 0.25);
    column.add(b);
  }
  // the knot of a head
  const head = joint(0, height + 0.05, 0.05);
  column.add(head);
  head.add(lump(skin, 0.4, 0.32, 0.36, rng, 0.2));
  const knotA = lump(skin, 0.2, 0.18, 0.2, rng, 0.25);
  knotA.position.set(0.25, 0.18, -0.1);
  const knotB = lump(skin, 0.18, 0.16, 0.18, rng, 0.25);
  knotB.position.set(-0.24, 0.2, -0.05);
  head.add(knotA, knotB);
  const eyeList = [];
  for (const [x, y, r] of [[0.15, 0.05, 0.055], [-0.15, 0.07, 0.05], [0.0, 0.2, 0.04]]) {
    const e = eye(eyes, r);
    e.position.set(x, y, 0.33);
    head.add(e);
    eyeList.push(e);
  }
  // hanging strands from the knot
  const strands = [];
  for (let i = 0; i < 5; i += 1) {
    const a = -1.2 + i * 0.6;
    const s = taperedTendril(skin, [[0, 0, 0], [Math.sin(a) * 0.15, -0.3, 0.12], [Math.sin(a) * 0.25, -0.7, 0.2], [Math.sin(a) * 0.2, -1.0, 0.15]], 0.035, 0.004, 14, 4);
    const hang = joint(Math.sin(a) * 0.3, -0.1, Math.cos(a) * 0.2);
    hang.add(s);
    head.add(hang);
    strands.push({ hang, phase: i });
  }
  // fronds along the stalks
  const fronds = [];
  const leaf = [[0, 0], [0.18, 0.08], [0.42, 0.06], [0.55, -0.02], [0.4, -0.06], [0.16, -0.05]];
  for (let i = 0; i < 9; i += 1) {
    const f = plate(skin, leaf, 0.02, 0.004);
    const pivot = joint(0, 0.4 + i * 0.2, 0);
    pivot.rotation.y = i * 2.1;
    f.position.x = 0.22;
    f.rotation.z = 0.3;
    pivot.add(f);
    column.add(pivot);
    fronds.push({ pivot, f, phase: i * 0.9 });
  }
  root.userData.head = joint(0, height + 0.45, 0.1);
  root.add(root.userData.head);
  return {
    group: root,
    height: height + 0.4,
    width: 1.3,
    mode: 'stand',
    eyes: eyeList,
    tick(time, state) {
      column.rotation.z = Math.sin(time * 0.7) * 0.05 - state.lunge * 0.25;
      column.rotation.x = Math.sin(time * 0.53 + 1) * 0.04 + state.lunge * 0.35;
      head.rotation.y = Math.sin(time * 0.4) * 0.2;
      head.rotation.x = state.lunge * 0.4;
      for (const strand of strands) strand.hang.rotation.x = Math.sin(time * 1.4 + strand.phase) * 0.2;
      for (const frond of fronds) frond.f.rotation.z = 0.3 + Math.sin(time * 1.8 + frond.phase) * 0.35;
    },
  };
}
