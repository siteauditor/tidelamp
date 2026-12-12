// Shapes the foe builders share: limb segments between two points, lathed bodies from a profile, jagged
// wings and fins from an outline, tube tendrils along a curve, lumpy low-poly spheres, and glowing eyes.
import {
  Mesh, CylinderGeometry, LatheGeometry, Vector2, Vector3, Shape, ExtrudeGeometry, TubeGeometry, CatmullRomCurve3,
  IcosahedronGeometry, SphereGeometry, Quaternion, Group,
} from 'three';

const UP = new Vector3(0, 1, 0);

/** A tapered cylinder from point a to point b. */
export function segment(material, a, b, r0, r1 = r0, sides = 6) {
  const dir = new Vector3().subVectors(b, a);
  const length = dir.length();
  const mesh = new Mesh(new CylinderGeometry(r1, r0, length, sides), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, dir.normalize()));
  mesh.castShadow = true;
  return mesh;
}

/** A body turned on a lathe from [radius, height] pairs. */
export function lathe(material, profile, sides = 9) {
  const mesh = new Mesh(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides), material);
  mesh.castShadow = true;
  return mesh;
}

/** A flat outline extruded thin: wings, fins, plates, claws. points are [x, y] pairs. */
export function plate(material, points, depth = 0.04, bevel = 0.01) {
  const shape = new Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
  geometry.translate(0, 0, -depth / 2);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

/** A tube along a curve through the points, tapering is faked by the caller's scale. */
export function tendril(material, points, radius, segments = 20, sides = 5) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const mesh = new Mesh(new TubeGeometry(curve, segments, radius, sides, false), material);
  mesh.castShadow = true;
  return mesh;
}

/** A tube whose radius shrinks along its length, from r0 to r1. */
export function taperedTendril(material, points, r0, r1, segments = 24, sides = 6) {
  const curve = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const geometry = new TubeGeometry(curve, segments, 1, sides, false);
  const pos = geometry.attributes.position;
  const centre = new Vector3();
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    curve.getPointAt(t, centre);
    const r = r0 + (r1 - r0) * t;
    for (let j = 0; j <= sides; j += 1) {
      const k = i * (sides + 1) + j;
      const v = new Vector3(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(centre).multiplyScalar(r).add(centre);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

/** A lumpy low-poly ball, scaled to (sx, sy, sz). */
export function lump(material, sx, sy, sz, rng, roughness = 0.18, detail = 1) {
  const geometry = new IcosahedronGeometry(1, detail);
  const pos = geometry.attributes.position;
  const seen = new Map();
  for (let i = 0; i < pos.count; i += 1) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (rng() - 0.5) * 2 * roughness);
    const f = seen.get(key);
    pos.setXYZ(i, pos.getX(i) * sx * f, pos.getY(i) * sy * f, pos.getZ(i) * sz * f);
  }
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

/** A glowing eye. */
export function eye(material, radius) {
  const mesh = new Mesh(new SphereGeometry(radius, 8, 6), material);
  return mesh;
}

/** An empty group placed at (x, y, z), for joints. */
export function joint(x = 0, y = 0, z = 0) {
  const g = new Group();
  g.position.set(x, y, z);
  return g;
}
