import * as T from 'three';
import type { Part } from './plating';

// A rolled groundsheet compressed under two leather ties, with sag between them.
const fabrics = [0x97865d, 0x697347, 0x807255, 0x666845, 0x918262, 0x7e8376];
export function stowage(p: Part, n: number) {
  const cloth = fabrics[n];
  const length = [1.35, 1.1, 1.03, 1.26, 1.52, 1.16][n];
  const radius = n === 4 ? 0.175 : 0.143;
  const y = [1.89, 1.78, 1.79, 1.83, 1.92, 1.77][n];
  const z = [-1.1, -0.96, -0.8, -0.92, -1.22, -0.84][n];
  const roll = new T.CylinderGeometry(radius, radius, length, 14, 24).rotateZ(Math.PI / 2);
  const points = roll.attributes.position;
  const sag = (u: number) => 0.044 * u * u - 0.025;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      u = (x * 2) / length;
    const a = Math.atan2(points.getZ(i), points.getY(i));
    const r =
      1 -
      0.17 * Math.exp(-180 * (Math.abs(u) - 0.58) ** 2) +
      0.042 * Math.sin(19 * u + 3 * a) +
      0.046 * Math.cos(6 * a + u);
    points.setXYZ(i, x, points.getY(i) * r + sag(u), points.getZ(i) * r);
  }
  roll.computeVertexNormals();
  p(roll, cloth, 0, y, z);
  const fold = Array.from({ length: 13 }, (_, i) => {
    const u = i / 6 - 1;
    return new T.Vector3((u * length) / 2, y + sag(u) + 0.045 + 0.019 * Math.sin(5 * u), z - radius * 0.95);
  });
  p(new T.TubeGeometry(new T.CatmullRomCurve3(fold), 18, 0.012, 5, false), 0x403d2e, 0, 0, 0);
  for (const s of [-1, 1]) {
    const x = s * length * 0.29;
    p(
      new T.CylinderGeometry(radius * 0.975, radius * 0.975, 0.067, 14).rotateZ(Math.PI / 2),
      0x392f21,
      x,
      y + sag(0.58),
      z,
    );
    p(new T.BoxGeometry(0.089, 0.028, 0.07), 0xab9667, x, y + radius, z);
    p(
      new T.TorusGeometry(radius * 0.68, 0.013, 4, 12).rotateY(Math.PI / 2),
      0x413f32,
      s * length * 0.5,
      y + sag(1),
      z,
    );
  }
}
export function packs(p: Part, n: number) {
  const cloth = fabrics[n];
  // Soft canvas bundles along the exposed fender, clear of the turret pivot.
  for (let j = 0; j < (n === 4 ? 1 : 2); j++) {
    const bag = new T.SphereGeometry(1, 12, 8);
    const a = bag.attributes.position;
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.54;
    for (let i = 0; i < a.count; i++) {
      const x = round(a.getX(i)),
        v = round(a.getY(i)),
        t = round(a.getZ(i));
      const pinch = 1 - 0.13 * Math.exp(-32 * t * t);
      a.setXYZ(i, 0.166 * x * pinch, 0.145 * v * pinch + 0.011 * Math.sin(8 * t + 3 * x), 0.221 * t);
    }
    bag.computeVertexNormals();
    const at = 0.44 - j * 0.485;
    p(bag, j ? 0x64563c : cloth, 1.137, 1.275, at);
    for (const side of [-1, 1]) {
      p(new T.BoxGeometry(0.035, 0.092, 0.135), cloth, 1.278, 1.3, at + side * 0.088);
      p(new T.BoxGeometry(0.036, 0.013, 0.127), 0x383724, 1.28, 1.255, at + side * 0.088);
    }
    p(new T.BoxGeometry(0.31, 0.025, 0.056), 0x393326, 1.14, 1.416, at);
    p(new T.BoxGeometry(0.026, 0.25, 0.056), 0x393326, 1.3, 1.28, at);
    p(new T.BoxGeometry(0.026, 0.046, 0.067), 0x998461, 1.31, 1.3, at);
  }
}

// Clusters of cut branches tied to the turret for the woodland finish.
export function foliage(p: Part) {
  const colors = [0x586638, 0x374923, 0x818147, 0x455b2c];
  for (const side of [-1, 1]) {
    for (let stem = 0; stem < 3; stem++) {
      const start = new T.Vector3(side * (0.58 + 0.15 * stem), 1.77, 0.42 - 0.37 * stem);
      const end = start.clone().add(new T.Vector3(side * 0.37, 0.12 + 0.05 * stem, -0.66));
      p(new T.TubeGeometry(new T.LineCurve3(start, end), 4, 0.014, 4, false), 0x594831, 0, 0, 0);
      for (let j = 0; j < 11; j++) {
        const origin = start.clone().lerp(end, j / 11);
        const leaf = new T.OctahedronGeometry(1)
          .scale(0.07, 0.016, 0.184)
          .translate(0, 0, -0.12)
          .rotateX(0.53 * Math.cos(j * 5 + stem))
          .rotateY(side * (j % 2 ? 0.8 : -1.35))
          .rotateZ(j * 0.63);
        p(leaf, colors[(j + stem) % colors.length], origin.x, origin.y, origin.z);
      }
    }
  }
}
