import * as T from 'three';

export type Part = (
  geo: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  rx?: number,
) => void;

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
  // A curved towing cable follows the glacis between the two tow eyes.
  const cable = new T.CatmullRomCurve3([
    new T.Vector3(-0.56, 0.76, 1.65),
    new T.Vector3(-0.28, 0.63, 1.67),
    new T.Vector3(0.28, 0.63, 1.67),
    new T.Vector3(0.56, 0.76, 1.65),
  ]);
  p(new T.TubeGeometry(cable, 14, 0.027, 6, false), 0x837865, 0, 0, 0);
  if (n === 0 || n === 4) {
    for (let i = -3; i <= 3; i++) {
      p(box(0.13, 0.22, 0.075), 0x353330, i * 0.14, 0.94, 1.625, 0.45);
      p(box(0.11, 0.056, 0.06), edge, i * 0.14, 0.94, 1.672, 0.45);
    }
  } else if (n === 1 || n === 5) {
    for (const s of [-1, 1])
      p(wedge(0.68, 0.3, 0.47, 0.78, 0.18).rotateY(-s * 0.22), paint, s * 0.32, 1.13, 1.45);
  }
  for (const s of [-1, 1]) {
    // Headlamp guards, track hinges and rear ventilation louvers.
    for (const x of [-0.11, 0.11]) p(box(0.019, 0.23, 0.025), steel, s * 0.72 + x, 1.19, 1.668);
    p(box(0.26, 0.02, 0.1), steel, s * 0.72, 1.3, 1.63);
    for (let j = 0; j < 5; j++) {
      p(box(0.43, 0.028, 0.045), steel, s * 0.44, 0.79 + j * 0.065, -1.619, -0.24);
      p(
        new T.CylinderGeometry(0.023, 0.023, 0.29, 6).rotateZ(Math.PI / 2),
        edge,
        s * 1.04,
        0.16 + j * 0.145,
        1.708,
      );
    }
    if (n === 1 || n === 3 || n === 5) {
      for (let j = 0; j < 3; j++) p(box(0.37, 0.075, 0.24), paint, s * 1.06, 1.15, -1.2 + j * 0.32, 0.16);
    }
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

// Individual turret crowns share the same pivot and barrel line.
export function crown(p: Part, n: number, paint: number) {
  const dark = 0x292d29,
    hardware = 0x827d6e;
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
  const width = [2.02, 1.87, 1.82, 1.93, 2.15, 1.84][n];
  const height = [0.64, 0.57, 0.49, 0.58, 0.69, 0.52][n];
  const roof = 1.55 + height / 2;
  if (n === 2) {
    p(
      new T.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(0.96, 0.52, 0.97),
      paint,
      0,
      1.35,
      0,
    );
  } else {
    const length = [1.85, 1.7, 0, 1.54, 2.05, 1.87][n];
    const shell = new T.CylinderGeometry(
      [0.87, 0.75, 1, 0.89, 0.97, 0.76][n],
      1,
      height,
      8,
      1,
      false,
      Math.PI / 8,
    );
    const vertices = shell.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const nose = vertices.getZ(i) > 0;
      const x = vertices.getX(i),
        z = vertices.getZ(i);
      const cheek = nose ? [0.88, 0.63, 1, 0.97, 1, 0.75][n] : 1;
      vertices.setX(i, x * width * 0.54 * cheek);
      vertices.setZ(i, z * length * 0.54 - (vertices.getY(i) > 0 ? 0.1 : 0));
    }
    shell.computeVertexNormals();
    p(shell, paint, 0, 1.55, -0.04);
  }
  // Split hatch with raised rim, grab handle and episcopes.
  p(new T.TorusGeometry(0.314, 0.022, 5, 20), hardware, -0.2, 2.051, -0.14, Math.PI / 2);
  p(box(0.55, 0.018, 0.016), dark, -0.2, 2.065, -0.14);
  for (const x of [-0.3, -0.1]) p(box(0.024, 0.07, 0.023), dark, x, 2.09, -0.25);
  p(box(0.22, 0.025, 0.026), hardware, -0.2, 2.126, -0.25);
  for (const side of [-1, 1]) {
    if (n === 0 || n === 3) {
      p(wedge(0.64, height * 0.78, 0.76, 0.73, 0.17).rotateY(-side * 0.26), paint, side * 0.61, 1.56, 0.5);
    }
    if (n === 1 || n === 5) {
      const z = n === 1 ? 0.92 : 0.76;
      p(wedge(0.58, 0.26, 0.65, 0.8, 0.24).rotateY(-side * 0.36), paint, side * 0.57, 1.56, z, 0.15);
    }
    if (n === 4) {
      p(box(0.6, 0.49, 0.65), paint, side * 0.6, 1.57, 0.74, 0.18);
      for (let j = 0; j < 3; j++)
        p(box(0.52, 0.047, 0.04), dark, side * 0.6, 1.47 + j * 0.1, 1.07 + j * 0.018);
    }
    for (let j = 0; j < 3; j++) p(box(0.12, 0.065, 0.065), dark, side * (0.34 + j * 0.135), roof, 0.43);
  }
  if (n === 0 || n === 3 || n === 5) {
    const y = n === 5 ? 2.26 : 2.17;
    p(new T.CylinderGeometry(0.124, 0.16, y - 1.8, 10), dark, 0.44, (y + 1.8) / 2, -0.35);
    p(box(0.35, 0.21, 0.28), paint, 0.44, y, -0.35);
    p(box(0.27, 0.115, 0.033), 0x192b31, 0.44, y, -0.2);
    p(box(0.18, 0.05, 0.014), 0x659fa8, 0.44, y + 0.017, -0.18);
  }
}
