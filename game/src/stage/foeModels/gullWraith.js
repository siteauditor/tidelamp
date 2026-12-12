// Gull Wraith: a hunched gull of shadow hovering over the water. Tattered wings beat slowly, a hooked beak,
// cold white-blue eyes, and wisps that trail and curl beneath it instead of legs.
import { Group, Vector3 } from 'three';
import { segment, plate, lump, eye, joint, lathe, taperedTendril } from './partsKit.js';

export const EYE_COLOUR = '#a8e4ff';

export function build({ skin, eyes, rng }) {
  const root = new Group();
  const body = joint(0, 0.85, 0);
  root.add(body);
  const torso = lathe(skin, [[0, -0.3], [0.16, -0.22], [0.24, 0.0], [0.23, 0.22], [0.15, 0.42], [0.0, 0.5]], 8);
  torso.rotation.x = 0.55;
  body.add(torso);
  // head and hooked beak, thrust forward
  const neck = joint(0, 0.42, 0.28);
  body.add(neck);
  neck.add(lump(skin, 0.16, 0.14, 0.19, rng, 0.08));
  const beak = plate(skin, [[0, 0.04], [0.3, 0.0], [0.36, -0.08], [0.3, -0.06], [0.0, -0.05]], 0.07, 0.01);
  beak.rotation.y = -Math.PI / 2;
  beak.position.set(0, -0.02, 0.12);
  neck.add(beak);
  const eyeL = eye(eyes, 0.035);
  const eyeR = eye(eyes, 0.035);
  eyeL.position.set(0.09, 0.04, 0.1);
  eyeR.position.set(-0.09, 0.04, 0.1);
  neck.add(eyeL, eyeR);
  // a ragged crest
  for (let i = 0; i < 3; i += 1) {
    neck.add(segment(skin, new Vector3(0, 0.1, -0.05 - i * 0.06), new Vector3((rng() - 0.5) * 0.08, 0.28 - i * 0.04, -0.22 - i * 0.09), 0.025, 0.004, 4));
  }
  // tattered wings: the trailing edge is torn into points
  const wingOutline = [[0, 0], [0.5, 0.18], [1.05, 0.3], [1.4, 0.2], [1.25, 0.02], [1.32, -0.14], [1.05, -0.06], [1.02, -0.26], [0.78, -0.12], [0.7, -0.34], [0.5, -0.14], [0.36, -0.3], [0.2, -0.12]];
  const wings = [];
  for (const side of [1, -1]) {
    const shoulder = joint(side * 0.16, 0.2, 0.05);
    const wing = plate(skin, wingOutline.map(([x, y]) => [x * side, y]), 0.035, 0.008);
    wing.rotation.x = -Math.PI / 2 + 0.15;
    shoulder.add(wing);
    // a bone along the leading edge
    shoulder.add(segment(skin, new Vector3(0, 0.02, 0), new Vector3(side * 1.05, 0.02, -0.28), 0.04, 0.012, 5));
    body.add(shoulder);
    wings.push({ shoulder, side });
  }
  // tail fan
  const tail = plate(skin, [[-0.18, 0], [0.18, 0], [0.26, -0.4], [0.08, -0.3], [0, -0.45], [-0.08, -0.3], [-0.26, -0.4]], 0.03);
  tail.rotation.x = -1.2;
  tail.position.set(0, -0.2, -0.22);
  body.add(tail);
  // wisps that hang and curl
  const wisps = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + rng();
    const w = taperedTendril(skin, [[0, 0, 0], [Math.cos(a) * 0.1, -0.3, Math.sin(a) * 0.1], [Math.cos(a) * 0.22, -0.6, Math.sin(a) * 0.2], [Math.cos(a + 1) * 0.15, -0.85, Math.sin(a + 1) * 0.15]], 0.06, 0.004, 16, 5);
    const hang = joint(Math.cos(a) * 0.08, -0.2, Math.sin(a) * 0.08);
    hang.add(w);
    body.add(hang);
    wisps.push({ hang, phase: i * 1.7 });
  }
  root.userData.head = joint(0, 1.6, 0.3);
  root.add(root.userData.head);
  return {
    group: root,
    height: 1.7,
    width: 2.6,
    mode: 'fly',
    hover: 0.75,
    eyes: [eyeL, eyeR],
    tick(time, state) {
      const beat = Math.sin(time * 3.1);
      for (const wing of wings) {
        wing.shoulder.rotation.z = wing.side * (beat * 0.5 + 0.15 - state.lunge * 0.4);
        wing.shoulder.rotation.y = wing.side * (state.lunge * 0.5);
      }
      body.position.y = 0.85 - beat * 0.06;
      body.rotation.x = state.lunge * 0.5;
      neck.rotation.x = Math.sin(time * 0.8) * 0.1 + state.lunge * 0.3;
      for (const wisp of wisps) {
        wisp.hang.rotation.x = Math.sin(time * 1.7 + wisp.phase) * 0.25;
        wisp.hang.rotation.z = Math.cos(time * 1.3 + wisp.phase) * 0.25;
      }
    },
  };
}
