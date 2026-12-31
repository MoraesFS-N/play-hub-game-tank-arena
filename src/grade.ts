import fields from './fields.json';
import { MathUtils } from 'three';
export function profile(x: number, z: number, cover: (typeof fields)[number], field: number) {
  let clearance = Infinity;
  for (const wall of cover) {
    const u = Math.max(0, Math.abs(x - wall.x) - wall.w / 2);
    const v = Math.max(0, Math.abs(z - wall.z) - wall.d / 2);
    clearance = Math.min(clearance, u * u + v * v);
  }
  const shoulder = MathUtils.smoothstep(Math.sqrt(clearance), 0.5, 5.5);
  const hills =
    0.88 * Math.sin(0.27 * x + 0.14 * z) * Math.cos(0.24 * z - 0.06 * x) +
    0.34 * Math.sin(0.39 * z - 0.17 * x) +
    0.16 * Math.cos(0.51 * x + 0.31 * z);
  const bank = MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(z)), 40, 55);
  return shoulder * hills * [1, 0.13, 1.25, 0.68][field] + bank * (3 + 1.8 * Math.sin(0.29 * x + 0.33 * z));
}
