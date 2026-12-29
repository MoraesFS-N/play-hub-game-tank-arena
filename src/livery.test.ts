import { it, expect } from 'vitest';
import { savedLivery, liveries } from './livery';
import { plating, crown } from './plating';
import { classes } from './combat';
it('accepts stored liveries and recovers from invalid preferences', () => {
  liveries.forEach((_, i) => expect(savedLivery(String(i))).toBe(i));
  for (const bad of [null, '-1', '0.5', 'NaN', '6']) expect(savedLivery(bad)).toBe(0);
});
it('builds a distinct finite plate layout for each chassis', () => {
  const signatures = classes.map((_, i) => {
    const parts: number[][] = [];
    crown(
      (g, _, x, y, z) => {
        g.computeBoundingBox();
        parts.push([x, y, z, ...g.boundingBox!.max.toArray()]);
        g.dispose();
      },
      i,
      0,
    );
    plating(
      (g, _, x, y, z) => {
        g.computeBoundingBox();
        parts.push([x, y, z, ...g.boundingBox!.max.toArray()]);
        g.dispose();
      },
      i,
      0,
    );
    expect(parts.flat().every(Number.isFinite)).toBe(true);
    return JSON.stringify(parts);
  });
  expect(new Set(signatures).size).toBe(classes.length);
});
