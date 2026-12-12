// The tide: the height of the water and everything it covers. High water hides the rocks and the sandbar the
// foes stand on; low water drops 0.6 units and uncovers rock and seabed with a wet band. A notched tide pole
// stands at the left. A flip glides over 450 ms and sends a foam line along every shore it crosses.
// The seabed is a heightfield, shared with the sea shader as a texture for depth tint and shore foam.
import {
  Group, Mesh, PlaneGeometry, IcosahedronGeometry, CylinderGeometry, BoxGeometry, DataTexture, RGBAFormat,
  UnsignedByteType, LinearFilter, ClampToEdgeWrapping, Vector3, MeshStandardMaterial, Color, TorusGeometry,
} from 'three';
import { HIGH_WATER, LOW_WATER, groundAt, layout, unitsPerPixel, POLE_TOP_Y, POLE_FOOT_Y } from './stageLayout.js';
import { createWetMaterial } from './wetBandMaterial.js';
import { mulberry, valueNoise2 } from './stageRandom.js';

const FIELD_SIZE = 140;
const FIELD_RES = 224;
const FLIP_MS = 450;
const HEIGHT_MIN = -5;
const HEIGHT_RANGE = 6;

/** Distance from point p to segment ab, all in xz. */
function segmentDistance(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz)));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

/** Build the seabed, rocks and tide pole. */
export function createTide(palette, seed) {
  const group = new Group();
  const rng = mulberry(seed ^ 0x71de);
  const noise = valueNoise2(seed ^ 0x5eab);
  const centre = layout.actionCentre.clone();
  const minX = centre.x - FIELD_SIZE / 2;
  const minZ = centre.z - FIELD_SIZE / 2;

  // the line the foes stand along, and the mudflat round the pole
  const ridgeA = groundAt(470, 430);
  const ridgeB = groundAt(1190, 424);
  const pole = layout.poleSpot.clone();
  const keeper = layout.keeperSpot.clone();

  const rocks = [];
  const addRock = (point, radius, top, sharp = 0.35) => rocks.push({ x: point.x, z: point.z, radius, top, sharp });
  // stacks that always stand clear of the water, at both ends of the foe line and far behind it
  addRock(groundAt(1235, 414), 1.2, 1.3, 0.5);
  addRock(groundAt(452, 400), 0.55, 0.28, 0.45);
  addRock(groundAt(1190, 362), 2.4, 2.6, 0.6);
  addRock(groundAt(620, 356), 1.1, 0.5, 0.5);
  // tide rocks along the foe line: covered at high water, bare at low
  for (let i = 0; i < 7; i += 1) {
    const sx = 520 + i * 100 + (rng() - 0.5) * 40;
    addRock(groundAt(sx, 428 + (rng() - 0.5) * 10), 0.7 + rng() * 0.5, -0.3 + rng() * 0.18, 0.3);
  }
  // a few between the boat and the foes, and round the pole
  addRock(groundAt(380, 470), 0.6, -0.25, 0.3);
  addRock(groundAt(140, 486), 0.5, -0.2, 0.3);
  addRock(groundAt(830, 452), 0.55, -0.35, 0.3);

  const heightAt = (x, z) => {
    let h = -3.1 + (noise(x * 0.06, z * 0.06) - 0.5) * 1.0 + (noise(x * 0.21 + 9, z * 0.21) - 0.5) * 0.3;
    const ridge = segmentDistance(x, z, ridgeA.x, ridgeA.z, ridgeB.x, ridgeB.z);
    h = Math.max(h, -0.34 - 0.22 * ridge * ridge + (noise(x * 0.4, z * 0.4) - 0.5) * 0.16);
    const flat = Math.hypot(x - pole.x, z - pole.z);
    h = Math.max(h, -0.42 - 0.05 * flat * flat + (noise(x * 0.5 + 3, z * 0.5) - 0.5) * 0.12);
    const boat = Math.hypot(x - keeper.x, z - keeper.z);
    if (boat < 4) h = Math.min(h, -1.6 + boat * 0.2);
    for (const rock of rocks) {
      const d = Math.hypot(x - rock.x, z - rock.z) / rock.radius;
      if (d < 1.3) h = Math.max(h, rock.top - d * d * (rock.top + 1.2) * rock.sharp);
    }
    return h;
  };

  // heightfield texture for the sea: R holds the height in [-5, 1]
  const data = new Uint8Array(FIELD_RES * FIELD_RES * 4);
  for (let j = 0; j < FIELD_RES; j += 1) {
    for (let i = 0; i < FIELD_RES; i += 1) {
      const x = minX + (i / (FIELD_RES - 1)) * FIELD_SIZE;
      const z = minZ + (j / (FIELD_RES - 1)) * FIELD_SIZE;
      const v = Math.max(0, Math.min(1, (heightAt(x, z) - HEIGHT_MIN) / HEIGHT_RANGE));
      const k = (j * FIELD_RES + i) * 4;
      data[k] = Math.round(v * 255);
      data[k + 1] = 0;
      data[k + 2] = 0;
      data[k + 3] = 255;
    }
  }
  const texture = new DataTexture(data, FIELD_RES, FIELD_RES, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.needsUpdate = true;

  // seabed mesh, only seen where the water uncovers it
  const bedGeometry = new PlaneGeometry(FIELD_SIZE, FIELD_SIZE, 180, 180);
  bedGeometry.rotateX(-Math.PI / 2);
  const positions = bedGeometry.attributes.position;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i) + centre.x;
    const z = positions.getZ(i) + centre.z;
    positions.setXYZ(i, x, heightAt(x, z), z);
  }
  bedGeometry.computeVertexNormals();
  const sandMaterial = createWetMaterial({ color: '#' + palette.sand.getHexString(), roughness: 0.95, flatShading: false, weed: 0.25 });
  const bed = new Mesh(bedGeometry, sandMaterial);
  bed.receiveShadow = true;
  group.add(bed);

  // the rocks themselves: low-poly, displaced, flat shaded
  const rockMaterial = createWetMaterial({ color: '#' + palette.rock.getHexString(), roughness: 0.9 });
  for (const rock of rocks) {
    const geometry = new IcosahedronGeometry(1, 2);
    const p = geometry.attributes.position;
    const r = mulberry(Math.floor(rock.x * 1000 + rock.z * 7));
    for (let i = 0; i < p.count; i += 1) {
      const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i));
      const bump = 0.78 + noise(v.x * 2.1 + rock.x, v.z * 2.1 + v.y * 1.7) * 0.42;
      v.multiplyScalar(bump);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, rockMaterial);
    const height = rock.top + 2.2;
    mesh.scale.set(rock.radius * (0.9 + r() * 0.3), height / 2, rock.radius * (0.9 + r() * 0.3));
    mesh.position.set(rock.x, rock.top - height / 2, rock.z);
    mesh.rotation.y = r() * Math.PI * 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // the tide pole: a weathered post with notches every 0.1, painted marks at high and low water
  const poleGroup = new Group();
  const poleDistance = pole.distanceTo(layout.cameraPosition);
  const topHeight = (POLE_FOOT_Y - POLE_TOP_Y) * unitsPerPixel(poleDistance);
  const postHeight = topHeight + 2.2;
  const wood = createWetMaterial({ color: '#3a2c22', roughness: 0.85, flatShading: true, weed: 0.8 });
  const post = new Mesh(new CylinderGeometry(0.075, 0.09, postHeight, 7), wood);
  post.position.y = topHeight - postHeight / 2;
  post.castShadow = true;
  poleGroup.add(post);
  const notchMaterial = new MeshStandardMaterial({ color: '#d8cdb4', roughness: 0.7 });
  const lowMark = new MeshStandardMaterial({ color: '#b8452f', roughness: 0.6, emissive: new Color('#3a0e06') });
  const highMark = new MeshStandardMaterial({ color: '#e6dcc4', roughness: 0.6, emissive: new Color('#202018') });
  for (let i = -8; i <= Math.floor(topHeight * 10) - 2; i += 1) {
    const y = i / 10;
    const major = i % 5 === 0;
    const notch = new Mesh(new BoxGeometry(major ? 0.3 : 0.18, 0.022, 0.05), notchMaterial);
    notch.position.set(major ? 0.12 : 0.08, y, 0.04);
    poleGroup.add(notch);
  }
  const ring = (y, material) => {
    const band = new Mesh(new CylinderGeometry(0.095, 0.095, 0.07, 10), material);
    band.position.y = y;
    poleGroup.add(band);
  };
  ring(HIGH_WATER + 0.04, highMark);
  ring(LOW_WATER + 0.04, lowMark);
  const cap = new Mesh(new CylinderGeometry(0.13, 0.11, 0.08, 8), wood);
  cap.position.y = topHeight;
  poleGroup.add(cap);
  const coil = new Mesh(new TorusGeometry(0.11, 0.025, 5, 12), new MeshStandardMaterial({ color: '#6d5a3c', roughness: 0.9 }));
  coil.rotation.x = Math.PI / 2;
  coil.position.y = topHeight * 0.55;
  poleGroup.add(coil);
  poleGroup.position.set(pole.x, 0, pole.z);
  poleGroup.rotation.set(0.02, -0.6, -0.03);
  group.add(poleGroup);

  const state = { level: HIGH_WATER, from: HIGH_WATER, to: HIGH_WATER, start: 0, flipping: false, tide: 'high', foamPulse: 0 };

  return {
    group,
    texture,
    bounds: [minX, minZ, FIELD_SIZE, FIELD_SIZE],
    heightRange: [HEIGHT_MIN, HEIGHT_RANGE],
    rocks,
    pole: { position: pole.clone(), top: topHeight },
    heightAt,
    get level() { return state.level; },
    get tide() { return state.tide; },
    get foamPulse() { return state.foamPulse; },
    /** Set the tide; returns a promise that settles when the water stops moving. */
    set(tide, animate, now) {
      const target = tide === 'low' ? LOW_WATER : HIGH_WATER;
      state.tide = tide === 'low' ? 'low' : 'high';
      if (!animate) {
        state.level = target; state.from = target; state.to = target; state.flipping = false;
        return Promise.resolve();
      }
      state.from = state.level;
      state.to = target;
      state.start = now;
      state.flipping = true;
      state.foamPulse = 1;
      return new Promise((resolve) => { state.resolve = resolve; });
    },
    update(now, dt) {
      if (state.flipping) {
        const t = Math.min(1, (now - state.start) / FLIP_MS);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        state.level = state.from + (state.to - state.from) * eased;
        if (t >= 1) {
          state.flipping = false;
          state.resolve?.();
          state.resolve = null;
        }
      }
      state.foamPulse = Math.max(0, state.foamPulse - dt / 1.4);
    },
    setPalette(p) {
      sandMaterial.color.copy(p.sand);
      rockMaterial.color.copy(p.rock);
    },
    dispose() {
      group.traverse((o) => { o.geometry?.dispose?.(); });
      texture.dispose();
    },
  };
}
