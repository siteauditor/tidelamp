// The keeper and the boat: a lofted rowboat with a painted strake, thwarts and a transom; a figure seated
// facing the bow in an oilskin coat and sou'wester; an oar on the near side that dips and pulls; and a
// lantern with emissive glass hung from a curved pole on the bow, carrying the warm point light.
import {
  Group, Mesh, BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, Color, DoubleSide, BoxGeometry,
  CylinderGeometry, LatheGeometry, Vector2, Vector3, SphereGeometry, IcosahedronGeometry, TubeGeometry,
  CatmullRomCurve3, ConeGeometry, Sprite, SpriteMaterial, AdditiveBlending, Quaternion, Euler,
} from 'three';
import { glowTexture } from './setPieces.js';

const LENGTH = 2.9;
const BEAM = 0.62;
const KEEL = 0.42;
const FREEBOARD = 0.34;
const STATIONS = 26;
const ARC = 14;

function sectionAt(s) {
  const half = BEAM * Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * s)), 0.62);
  const top = FREEBOARD + 0.2 * Math.pow(Math.max(0, s - 0.55) / 0.45, 2) + 0.05 * Math.pow(1 - s, 2);
  const keel = KEEL * (0.82 + 0.18 * Math.sin(Math.PI * s)) - 0.12 * Math.pow(Math.max(0, s - 0.8) / 0.2, 2);
  return { half, top, keel };
}

/** The hull: stations of U sections lofted from transom (s=0) to stem (s=1), along +x. Vertex colours paint the strake. */
function hullGeometry() {
  const positions = [];
  const colors = [];
  const indices = [];
  const wood = new Color('#3b2a20');
  const strake = new Color('#7a2e22');
  const rail = new Color('#2a1d15');
  for (let i = 0; i <= STATIONS; i += 1) {
    const s = i / STATIONS;
    const { half, top, keel } = sectionAt(s);
    const x = (s - 0.5) * LENGTH;
    for (let j = 0; j <= ARC; j += 1) {
      const theta = -Math.PI / 2 + (j / ARC) * Math.PI;
      const flare = Math.sign(Math.sin(theta)) * Math.pow(Math.abs(Math.sin(theta)), 0.75);
      positions.push(x, top - (top + keel) * Math.cos(theta), half * flare);
      const edge = Math.abs(Math.sin(theta));
      const c = edge > 0.985 ? rail : edge > 0.86 ? strake : wood;
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < STATIONS; i += 1) {
    for (let j = 0; j < ARC; j += 1) {
      const a = i * (ARC + 1) + j;
      const b = a + 1;
      const c = a + ARC + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // the transom: a fan across the stern
  const base = positions.length / 3;
  const { top } = sectionAt(0);
  positions.push(-LENGTH / 2, top * 0.4, 0);
  colors.push(wood.r, wood.g, wood.b);
  for (let j = 0; j < ARC; j += 1) indices.push(base, j + 1, j);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Build the keeper in the boat. Returns the group, the lantern anchor, anchors and an animator. */
export function createKeeper() {
  const boat = new Group();
  const body = new Group();
  boat.add(body);

  const hullMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: DoubleSide, flatShading: true });
  const hull = new Mesh(hullGeometry(), hullMaterial);
  hull.castShadow = true;
  hull.receiveShadow = true;
  body.add(hull);
  const plank = new MeshStandardMaterial({ color: new Color('#4a3527'), roughness: 0.85, flatShading: true });
  for (const s of [0.22, 0.5, 0.76]) {
    const { half, top } = sectionAt(s);
    const thwart = new Mesh(new BoxGeometry(0.2, 0.04, half * 1.9), plank);
    thwart.position.set((s - 0.5) * LENGTH, top - 0.1, 0);
    thwart.castShadow = true;
    body.add(thwart);
  }
  // floorboards so the inside reads as a boat
  const floor = new Mesh(new BoxGeometry(LENGTH * 0.7, 0.03, BEAM * 0.9), plank);
  floor.position.set(-0.05, -KEEL * 0.55, 0);
  body.add(floor);

  // the keeper, seated on the middle thwart facing the bow
  const keeper = new Group();
  const seat = sectionAt(0.5);
  keeper.position.set(-0.08, seat.top - 0.08, 0);
  body.add(keeper);
  const coatMaterial = new MeshStandardMaterial({ color: new Color('#243f4a'), roughness: 0.55, metalness: 0.05, flatShading: true });
  const hatMaterial = new MeshStandardMaterial({ color: new Color('#a8781f'), roughness: 0.42, flatShading: true });
  const skinMaterial = new MeshStandardMaterial({ color: new Color('#8a5a44'), roughness: 0.7, flatShading: true });
  const beardMaterial = new MeshStandardMaterial({ color: new Color('#3a3430'), roughness: 0.9, flatShading: true });
  const coatProfile = [
    [0.0, 0.0], [0.3, 0.0], [0.33, 0.12], [0.29, 0.3], [0.24, 0.5], [0.2, 0.62], [0.13, 0.7], [0.08, 0.72], [0.0, 0.72],
  ].map(([r, y]) => new Vector2(r, y));
  const coat = new Mesh(new LatheGeometry(coatProfile, 9), coatMaterial);
  coat.scale.set(1, 1, 0.85);
  coat.castShadow = true;
  keeper.add(coat);
  const neck = new Group();
  neck.position.y = 0.74;
  keeper.add(neck);
  const head = new Mesh(new IcosahedronGeometry(0.13, 1), skinMaterial);
  head.position.set(0.02, 0.1, 0);
  neck.add(head);
  const beard = new Mesh(new IcosahedronGeometry(0.1, 1), beardMaterial);
  beard.position.set(0.08, 0.03, 0);
  beard.scale.set(0.8, 1, 1.1);
  neck.add(beard);
  // sou'wester: a crown and a brim that runs long over the neck
  const hatProfile = [[0.0, 0.2], [0.1, 0.19], [0.14, 0.13], [0.15, 0.05], [0.25, 0.0], [0.28, -0.03], [0.0, -0.03]].map(([r, y]) => new Vector2(r, y));
  const hat = new Mesh(new LatheGeometry(hatProfile, 12), hatMaterial);
  hat.position.set(-0.02, 0.16, 0);
  hat.rotation.z = 0.12;
  hat.scale.set(1.1, 1, 1);
  hat.castShadow = true;
  neck.add(hat);
  // arms reach forward to the oar loom on the near (camera) side
  const armMaterial = coatMaterial;
  const upperArm = new Mesh(new CylinderGeometry(0.055, 0.06, 0.34, 6), armMaterial);
  const leftShoulder = new Group();
  leftShoulder.position.set(0.0, 0.6, 0.2);
  keeper.add(leftShoulder);
  upperArm.position.y = -0.15;
  leftShoulder.add(upperArm);
  const foreArm = new Mesh(new CylinderGeometry(0.045, 0.055, 0.3, 6), armMaterial);
  foreArm.position.set(0.1, -0.33, 0.02);
  foreArm.rotation.z = -1.1;
  leftShoulder.add(foreArm);
  const rightShoulder = leftShoulder.clone();
  rightShoulder.position.z = -0.2;
  keeper.add(rightShoulder);

  // the oar, pivoting in a rowlock on the near gunwale
  const oarPivot = new Group();
  const lock = sectionAt(0.5);
  oarPivot.position.set(0.15, lock.top, lock.half);
  body.add(oarPivot);
  const oarWood = new MeshStandardMaterial({ color: new Color('#6b5034'), roughness: 0.7, flatShading: true });
  const loom = new Mesh(new CylinderGeometry(0.03, 0.035, 2.4, 6), oarWood);
  loom.rotation.z = Math.PI / 2;
  loom.position.x = 0.4;
  const oar = new Group();
  oar.add(loom);
  const blade = new Mesh(new BoxGeometry(0.5, 0.02, 0.15), oarWood);
  blade.position.x = 1.55;
  oar.add(blade);
  oar.rotation.y = -Math.PI / 2 + 0.25;
  oarPivot.add(oar);

  // the bow pole and the lantern
  const { top: bowTop } = sectionAt(0.94);
  const poleCurve = new CatmullRomCurve3([
    new Vector3(LENGTH * 0.42, bowTop - 0.05, 0),
    new Vector3(LENGTH * 0.46, bowTop + 0.6, 0),
    new Vector3(LENGTH * 0.52, bowTop + 1.15, 0),
    new Vector3(LENGTH * 0.66, bowTop + 1.42, 0),
    new Vector3(LENGTH * 0.76, bowTop + 1.36, 0),
  ]);
  const pole = new Mesh(new TubeGeometry(poleCurve, 24, 0.028, 6, false), new MeshStandardMaterial({ color: new Color('#2d241c'), roughness: 0.8 }));
  pole.castShadow = true;
  body.add(pole);
  const lantern = new Group();
  lantern.position.set(LENGTH * 0.76, bowTop + 1.0, 0);
  body.add(lantern);
  const iron = new MeshStandardMaterial({ color: new Color('#22201d'), roughness: 0.5, metalness: 0.6 });
  const glassMaterial = new MeshStandardMaterial({ color: new Color('#ffcf86'), emissive: new Color('#ffb35c'), emissiveIntensity: 5, roughness: 0.2 });
  const glass = new Mesh(new CylinderGeometry(0.1, 0.1, 0.22, 10), glassMaterial);
  lantern.add(glass);
  const lid = new Mesh(new ConeGeometry(0.14, 0.12, 10), iron);
  lid.position.y = 0.17;
  lantern.add(lid);
  const baseRing = new Mesh(new CylinderGeometry(0.13, 0.12, 0.04, 10), iron);
  baseRing.position.y = -0.13;
  lantern.add(baseRing);
  for (let i = 0; i < 4; i += 1) {
    const bar = new Mesh(new BoxGeometry(0.018, 0.25, 0.018), iron);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    bar.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
    lantern.add(bar);
  }
  const bail = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0.22, 0), new Vector3(0, 0.33, 0), new Vector3(0, 0.36, 0)]), 4, 0.01, 4), iron);
  lantern.add(bail);
  const halo = new Sprite(new SpriteMaterial({ map: glowTexture(), color: new Color('#ffb466'), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  halo.scale.set(1.6, 1.6, 1);
  lantern.add(halo);
  const lightMount = new Group();
  lightMount.position.set(0, -0.02, 0);
  lantern.add(lightMount);

  // anchors
  const headAnchor = new Group();
  headAnchor.position.set(0, 0.42, 0);
  neck.add(headAnchor);
  const centreAnchor = new Group();
  centreAnchor.position.set(0, 0.4, 0);
  keeper.add(centreAnchor);
  const feetAnchor = new Group();
  feetAnchor.position.set(0, -0.05, 0);
  boat.add(feetAnchor);

  boat.traverse((o) => { if (o.isMesh && o !== halo) { o.castShadow = true; o.receiveShadow = true; } });
  // the lantern's own cage would shut its light in: it casts no shadow
  lantern.traverse((o) => { o.castShadow = false; });

  const motion = { roll: 0, rollVelocity: 0, pull: 0, flare: 0, thrust: 0, hurt: 0 };
  const tmpQ = new Quaternion();
  const tmpE = new Euler();
  const spriteState = { roll: 0, hurt: 0, flare: 0 };

  const keeperParts = {
    group: boat,
    body,
    lantern,
    lanternNode: lantern,
    lightMount,
    halo,
    haloScale: 1,
    sprite: null,
    glassMaterial,
    anchors: { head: headAnchor, centre: centreAnchor, feet: feetAnchor },
    length: LENGTH,
    /** A blow lands on the boat: it rolls away and flashes. */
    hit(strength) {
      motion.rollVelocity += 1.6 * strength;
      motion.hurt = Math.max(motion.hurt, strength);
      keeperParts.sprite?.play?.('hit');
    },
    /** A card is played: the lantern flares, and attacks thrust the oar. */
    cardPlayed(isAttack) {
      motion.flare = 1;
      if (isAttack) { motion.thrust = 1; keeperParts.sprite?.play?.('attack'); }
    },
    /** The run is lost: the rendered keeper's flame gutters out. */
    defeat() { keeperParts.sprite?.play?.('death'); },
    /** `waterY` is the height of the water under the boat, tide and swell included. */
    update(time, dt, surface, lanternLevel, waterY) {
      // float on the swell: height and a tilt that follows the wave normal, plus the rolling from blows
      boat.position.y = waterY - 0.06;
      motion.rollVelocity += (-motion.roll * 26 - motion.rollVelocity * 4.5) * dt;
      motion.roll += motion.rollVelocity * dt;
      const tiltX = Math.atan2(surface.nz, surface.ny) * 0.8;
      const tiltZ = -Math.atan2(surface.nx, surface.ny) * 0.8;
      tmpE.set(tiltX + motion.roll * 0.6, 0, tiltZ + motion.roll * 0.2);
      tmpQ.setFromEuler(tmpE);
      body.quaternion.slerp(tmpQ, 1 - Math.exp(-dt * 6));
      // the oar: a slow stroke that dips the blade, faster and harder on an attack
      motion.thrust = Math.max(0, motion.thrust - dt * 1.6);
      const stroke = time * 0.9 + motion.thrust * 3;
      const sweep = Math.sin(stroke) * 0.32 + motion.thrust * Math.sin(motion.thrust * Math.PI) * 0.5;
      const dip = Math.max(0, Math.sin(stroke + Math.PI / 2)) * 0.22 - 0.08;
      oar.rotation.set(0, -Math.PI / 2 + 0.25 + sweep, -0.32 - dip);
      leftShoulder.rotation.set(0, 0, -0.55 + sweep * 0.8);
      rightShoulder.rotation.set(0, 0, -0.5 + sweep * 0.7);
      keeper.rotation.z = -0.08 + sweep * 0.12;
      neck.rotation.set(Math.sin(time * 0.4) * 0.05, Math.sin(time * 0.27) * 0.1 - 0.15, 0.05);
      // the lantern swings on its bail and burns with the energy left
      lantern.rotation.set(Math.sin(time * 1.3) * 0.08 + motion.roll * 0.3, 0, Math.sin(time * 1.1 + 0.5) * 0.1);
      motion.flare = Math.max(0, motion.flare - dt * 2.2);
      const burn = lanternLevel * (1 + motion.flare * 0.8);
      glassMaterial.emissiveIntensity = 1.2 + 5.5 * burn;
      halo.material.opacity = 0.25 + 0.6 * burn;
      halo.scale.setScalar((1.1 + 0.9 * burn) * keeperParts.haloScale);
      motion.hurt = Math.max(0, motion.hurt - dt * 3);
      if (keeperParts.sprite) {
        spriteState.roll = tiltZ * 0.5 + motion.roll * 0.25;
        spriteState.hurt = motion.hurt;
        spriteState.flare = motion.flare;
        spriteState.time = time;
        keeperParts.sprite.update(spriteState);
      }
      return motion.flare;
    },
  };
  return keeperParts;
}
