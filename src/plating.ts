import * as T from 'three';

type Part = (geo: T.BufferGeometry, color: number, x: number, y: number, z: number, rx?: number) => void;

// Faceted plates taper towards the upper edge, leaving the tracks exposed.
function wedge(w: number, h: number, d: number, taper: number, sweep: number) {
  const g = new T.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * taper);
      p.setZ(i, p.getZ(i) - sweep);
    }
  g.computeVertexNormals();
  return g;
}
export function plating(p: Part, n: number, paint: number) {
  const steel = 0x373a36,
    edge = 0x8a8979;
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
  const sections = [5, 3, 2, 6, 4, 3][n];
  const height = [0.44, 0.34, 0.21, 0.29, 0.61, 0.48][n];
  const length = [2.96, 2.83, 1.84, 2.7, 3.15, 2.48][n];
  const width = [1.92, 1.76, 1.45, 1.72, 1.94, 1.56][n];
  p(wedge(width, 0.36, 0.63, [0.87, 0.63, 0.78, 0.9, 0.99, 0.69][n], 0.22), paint, 0, 1.07, 1.34);
  for (const s of [-1, 1]) {
    for (let j = 0; j < sections; j++) {
      const z = ((j - (sections - 1) / 2) * length) / sections;
      const d = length / sections - 0.034;
      p(
        wedge(0.17, height, d, 0.68, n === 1 || n === 5 ? 0.14 : 0.02),
        paint,
        1.246 * s,
        1.13 - height / 2,
        z,
      );
      p(box(0.04, 0.045, d * 0.63), edge, s * 1.322, 1.05, z - 0.03);
      for (const k of [-1, 1])
        p(box(0.035, 0.04, 0.04), steel, s * 1.332, 1.13 - height * 0.76, z + k * d * 0.33);
    }
    if (n === 2) {
      p(new T.CylinderGeometry(0.19, 0.19, 0.69, 14).rotateZ(Math.PI / 2), paint, s * 0.56, 1.37, -1.37);
      for (const k of [-1, 1])
        p(
          new T.CylinderGeometry(0.2, 0.2, 0.045, 14).rotateZ(Math.PI / 2),
          steel,
          s * 0.56 + k * 0.2,
          1.37,
          -1.37,
        );
    } else if (n === 4) {
      p(wedge(0.58, 0.46, 0.75, 0.8, 0.1), paint, s * 0.97, 1.23, -1.04);
      for (let i = 0; i < 4; i++) p(box(0.32, 0.04, 0.045), steel, s * 0.97, 1.46, -1.38 + i * 0.15);
    } else if (n === 3) {
      for (let j = 0; j < 3; j++) p(box(0.37, 0.16, 0.24), paint, s * 0.34, 1.36, 0.98 + j * 0.2, 0.36);
    } else if (n === 0) {
      p(box(0.46, 0.29, 0.62), paint, s * 0.97, 1.24, -1.16);
      for (const k of [-1, 1]) p(box(0.47, 0.31, 0.055), steel, s * 0.97, 1.24, -1.16 + k * 0.19);
    } else if (n === 1) {
      p(wedge(0.48, 0.27, 0.82, 0.56, 0.16).rotateY(-s * 0.24), paint, s * 0.9, 1.16, 1.02);
    } else {
      p(wedge(0.39, 0.35, 1.42, 0.46, 0.18), paint, s * 1.04, 1.15, -0.47);
    }
    p(box(0.21, 0.09, 0.05), 0x9f3021, s * 0.77, 0.96, -1.61);
  }
}
