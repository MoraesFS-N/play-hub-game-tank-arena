import * as T from 'three';
import { elevation } from './relief';
import fields from './fields.json';
type Part = (shape: T.BufferGeometry, color: number, x: number, y: number, z: number, rx?: number) => void;
const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
function ruin(p: Part, x: number, z: number, w: number, d: number, h: number) {
  // Low slab, exposed partition walls and missing window bays.
  p(box(w, 0.34, d), 0x514d49, x, 0.17, z);
  p(box(0.26, 1.55, d * 0.68), 0x87766a, x - w * 0.17, 1.08, z);
  p(box(w * 0.5, 1.1, 0.23), 0x615551, x + w * 0.08, 0.88, z - d * 0.18);
  for (const side of [-1, 1]) p(box(0.43, 0.68, d), 0x514d49, x + side * (w / 2 - 0.22), 0.67, z);
  for (let j = 0; j < 4; j++)
    p(box(w * 0.21, 0.16, 0.34), 0x897f71, x + w * 0.22, 0.43 + j * 0.15, z + d * 0.29 - j * 0.34);
  for (const side of [-1, 1]) {
    for (let i = 0; i < Math.floor(w); i++) {
      const wallX = x - w / 2 + i + 0.5;
      p(box(1, 0.69, 0.48), 0x514d49, wallX, 0.67, z + side * (d / 2 - 0.24));
      if (i % 4 === 2) {
        p(box(1, 0.19, 0.48), 0x796f64, wallX, 2.13, z + side * (d / 2 - 0.24));
        continue;
      }
      const rise = h * (0.5 + 0.5 * Math.sin(i * 3 + z + side) ** 2);
      p(
        box(1, rise, 0.48),
        i % 3 ? 0x938878 : 0x807970,
        x - w / 2 + i + 0.5,
        1 + rise / 2,
        z + side * (d / 2 - 0.24),
      );
      if (i % 2) {
        const face = z + side * (d / 2 - 0.24);
        for (const sign of [-1, 1]) {
          p(box(0.044, 0.81, 0.044).rotateZ(0.17 * sign), 0x57382a, wallX + sign * 0.19, 1.26 + rise, face);
          p(box(0.34, 0.17, 0.39).rotateZ(sign * 0.24), 0x948779, wallX + sign * 0.32, 1.02 + rise, face);
        }
        p(box(0.61, 0.033, 0.035).rotateZ(0.14), 0x392922, wallX, 1.32 + rise, face);
      }
    }
    p(box(0.4, h, d - 0.8), 0x78736b, x + side * (w / 2 - 0.2), 0.45 + h / 2, z);
  }
  for (let j = 0; j < 18; j++)
    p(
      new T.DodecahedronGeometry(0.48 + (j % 4) * 0.18),
      j % 3 ? 0x72645b : 0xb0997e,
      x + Math.sin(j * 47) * (w / 2 - 1.3),
      0.44 + (j % 3) * 0.24,
      z + Math.cos(j * 5) * (d / 2 - 1.3),
    );
}
export function cover(p: Part, field: number, i: number) {
  const { x, z, w, d } = fields[field][i];
  if (field === 1) {
    ruin(p, x, z, w, d, 1.75);
    return true;
  }
  if (field === 2) {
    p(box(w, 1.75, d), 0x94704b, x, 0.875, z);
    for (const s of [-1, 1]) {
      for (let j = 0; j < w; j++)
        p(
          box(0.95, 0.48, 0.64),
          j % 2 ? 0xae8b5d : 0xc49f6e,
          x - w / 2 + j + 0.5,
          1.94,
          z + s * (d / 2 - 0.33),
        );
      for (let j = 0; j < d - 1; j++)
        p(box(0.55, 0.45, 0.93), 0xb08e63, x + s * (w / 2 - 0.3), 1.94, z - d / 2 + j + 1);
    }
    p(box(w * 0.65, 0.16, d * 0.64), 0x69684a, x, 1.85, z);
    for (let k = -1; k <= 1; k++) p(box(0.12, 0.06, d * 0.65), 0x383928, x + w * 0.22 * k, 1.95, z);
    return true;
  }
  if (field === 3) {
    p(box(w, 1.75, d), 0x476173, x, 0.875, z);
    for (let j = 0; j < w; j++) p(box(0.18, 1.8, d + 0.08), 0x657b83, x - w / 2 + j + 0.45, 0.9, z);
    p(box(w + 0.08, 0.32, d + 0.08), 0xe1edf4, x, 1.9, z);
    for (let j = 0; j < w; j++)
      p(
        new T.ConeGeometry(0.09, 0.36 + (j % 4) * 0.14, 5).rotateZ(Math.PI),
        0xb9dcea,
        x - w / 2 + j + 0.45,
        1.65,
        z + d / 2 + 0.04,
      );
    return true;
  }
  return false;
}
export const wrecks = [
  [-12, -42],
  [42, 9],
  [-43, 18],
  [10, 43],
];
export function border(p: Part, field: number) {
  for (let i = 0; i < 40; i++) {
    const along = (i % 10) * 10 - 45,
      across = (i % 2 ? 46 : 49) * (i < 20 ? 1 : -1);
    const x = i % 20 < 10 ? along : across,
      z = i % 20 < 10 ? across : along;
    const h = elevation(x, z);
    if (field === 1) {
      const levels = 2 + (i % 4);
      p(box(8, levels * 2.5, 6), i % 2 ? 0x78695c : 0x676465, x, levels * 1.25, z);
      for (let j = 0; j < levels; j++)
        for (let k = -2; k <= 2; k++) {
          p(box(1, 1.35, 6.05), 0x242729, x + k * 1.45, j * 2.5 + 1.5, z);
          p(box(8.05, 1.25, 0.64), 0x25272a, x, j * 2.5 + 1.5, z + k);
        }
      ruin(p, x, z, 8, 6, levels * 2.5);
    } else if (field === 2) {
      p(
        new T.DodecahedronGeometry(4, 0).scale(1.35, 0.6 + (i % 3) * 0.35, 1),
        i % 2 ? 0xb06138 : 0xbc8150,
        x,
        h,
        z,
      );
      if (i % 4 === 0) {
        for (const sign of [-1, 1]) p(box(0.23, 6, 0.23), 0x594435, x + sign * 1.2, h + 3, z);
        p(box(3.3, 1.5, 3.3), 0x6a6248, x, h + 5.5, z);
        p(box(3.8, 0.22, 3.8), 0x453c32, x, h + 7.2, z);
        p(box(0.12, 2.2, 0.12), 0x403227, x, h + 6.7, z);
      }
    }
  }
  for (const [x, z] of wrecks) {
    const y = elevation(x, z);
    p(box(4.4, 0.68, 1.9), 0x563526, x, y + 0.78, z);
    p(box(4.52, 0.14, 1.98), 0x282729, x, y + 0.52, z);
    for (const side of [-1, 1]) {
      p(box(0.1, 0.6, 1.8), 0x3b322c, x + side * 1.09, y + 1.53, z);
      p(box(0.09, 0.59, 1.8), 0x493b2f, x + side * 0.14, y + 1.53, z);
      p(box(0.14, 0.66, 0.3), 0x332b26, x + side * 1.04, y + 1.52, z + side * 0.81);
      p(box(0.18, 0.12, 2), 0x81705c, x + side * 2.24, y + 0.62, z);
      p(box(0.1, 0.21, 1.1), 0x181818, x + side * 2.2, y + 0.94, z);
      for (let j = -3; j <= 3; j++)
        p(box(0.11, 0.22, 0.032), 0x78736a, x + side * 2.2, y + 0.94, z + j * 0.14);
    }
    for (const k of [-1, 1]) p(box(0.09, 0.15, 0.22), 0xd2b28f, x + 2.22, y + 0.94, z + k * 0.72);
    p(box(2.44, 0.11, 1.85), field === 3 ? 0xc8d9dd : 0x342c25, x, y + 2, z);
    p(box(2.3, 0.97, 1.7), 0x624032, x, y + 1.49, z);
    p(box(2.36, 0.56, 1.75), 0x1b2221, x, y + 1.52, z);
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        p(
          new T.CylinderGeometry(0.49, 0.49, 0.35, 10),
          0x262322,
          x + u * 1.36,
          y + 0.45,
          z + v * 0.94,
          Math.PI / 2,
        );
        p(
          new T.CylinderGeometry(0.26, 0.26, 0.05, 10),
          0x706051,
          x + u * 1.36,
          y + 0.45,
          z + v * 1.13,
          Math.PI / 2,
        );
      }
    for (let j = 0; j < 12; j++) {
      const a = x + Math.sin(j * 32) * 3.6,
        b = z + Math.cos(j * 11) * 2;
      if (Math.max(Math.abs(a), Math.abs(b)) > 40)
        p(box(0.48, 0.2, 0.33).rotateY(j), 0x4a352d, a, elevation(a, b) + 0.1, b);
    }
  }
}

export function hamlet(p: Part, field: number) {
  if (field !== 0 && field !== 3) return;
  for (const [x, z] of [
    [-17, -45],
    [6, -46],
    [45, -13],
    [-45, 1],
    [23, 45],
  ]) {
    const y = elevation(x, z);
    p(box(8, 6, 5), 0xab9476, x, y + 1, z);
    for (const side of [-1, 1]) {
      p(box(9, 0.28, 3.85), field === 3 ? 0xd6e2ea : 0x563932, x, y + 5.1, z + side * 1.53, side * 0.66);
      for (let i = -3; i <= 3; i += 2) {
        p(box(0.18, 5, 0.18), 0x44382e, x + i, y + 1.55, z + side * 2.52);
        p(box(0.96, 1.34, 0.13), 0x22282b, x + i + 0.58, y + 2.45, z + side * 2.52);
      }
      for (let j = 0; j < 3; j++) p(box(8.1, 0.17, 0.2), 0x44352b, x, y + 0.7 + j * 1.6, z + side * 2.52);
    }
    p(box(0.75, 3, 0.84), 0x694337, x + 2, y + 5.6, z - 0.76);
  }
}
