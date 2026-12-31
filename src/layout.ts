import fields from './fields.json';
import { stations } from './combat';

export const houses = [
  [-17, -46],
  [6, -46],
  [47, -13],
  [-47, 1],
  [23, 46],
];
export const wrecks = [
  [-7, -43],
  [44, 9],
  [-44, 18],
  [10, 43],
];
export const spawns = [
  { x: -1, z: -32 },
  { x: 26, z: -20 },
  { x: 31, z: 11 },
  { x: 3, z: 29 },
  { x: -23, z: 21 },
  { x: -28, z: -17 },
];

// Reserve footprints before generating decorative meshes. No change to collision data.
export function smallProps(field: number) {
  const occupied = [...stations, ...spawns].map(({ x, z }) => ({ x, z, r: 2.3 }));
  const spots = [];
  for (let i = 0; i < 54; i++) {
    const x = 35 * Math.sin(21.8 * i + 2),
      z = 35 * Math.cos(14.3 * i),
      r = [0.85, 1.25, 2.1][i % 3];
    if (
      fields[field].some(
        (w) => Math.abs(x - w.x) < w.w / 2 + r + 0.5 && Math.abs(z - w.z) < w.d / 2 + r + 0.5,
      )
    )
      continue;
    if (occupied.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + r + 0.45)) continue;
    const spot = { i, x, z, r };
    occupied.push(spot);
    spots.push(spot);
  }
  return spots;
}

export function perimeter(field: number) {
  const spots = [];
  for (let i = 0; i < 32; i++) {
    const along = (i % 8) * 10 - 35,
      across = (i < 16 ? 1 : -1) * 49;
    const x = i % 16 < 8 ? along : across,
      z = i % 16 < 8 ? across : along;
    const w = field === 2 ? 9.6 : 8.1,
      d = field === 2 ? 8 : 6.1;
    if (wrecks.some(([u, v]) => Math.abs(x - u) < w / 2 + 2.6 && Math.abs(z - v) < d / 2 + 1.5)) continue;
    spots.push({ x, z, w, d, i });
  }
  return spots;
}
