import { it, expect } from 'vitest';
import * as T from 'three';
import { panelEdges } from './livery';
import { stowage, packs, foliage } from './stowage';
import { classes } from './combat';
import type { Part } from './plating';

it('reserves wear for exposed edges, leaving the diagonal and hardware intact', () => {
  const plane = new T.PlaneGeometry(2, 2).toNonIndexed();
  const mask = new Float32Array(6).fill(1);
  const gaps = panelEdges(plane, mask);
  for (let face = 0; face < 6; face += 3) {
    const sums = [0, 1, 2].map((axis) =>
      [0, 1, 2].reduce((total, j) => total + gaps.getComponent(face + j, axis), 0),
    );
    expect(sums.sort()).toEqual([2, 2, 3]);
  }
  expect(panelEdges(plane, mask.fill(0)).array.every((v) => v === 1)).toBe(true);
  plane.dispose();
});
it('keeps all stowed gear finite and below the antenna across the six models', () => {
  const check: Part = (g, _, x, y, z) => {
    g.translate(x, y, z);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThan(2.65);
    expect(g.boundingBox!.min.y).toBeGreaterThan(1);
    expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
    g.dispose();
  };
  classes.forEach((_, n) => {
    packs(check, n);
    stowage(check, n);
  });
  foliage(check);
});
