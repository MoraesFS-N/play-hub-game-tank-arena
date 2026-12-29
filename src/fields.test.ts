import { it, expect } from 'vitest';
import fields from './fields.json';
import { Sim } from './sim';
import { fitHull } from './hull';
import { elevation, imprint, terrainMesh } from './relief';

it.each(fields.map((walls, i) => ({ walls, i })))(
  'field $i has two exits per spawn and playable bots',
  ({ walls, i }) => {
    const sim = new Sim();
    sim.walls = walls;
    const mesh = terrainMesh(walls, i);
    for (const w of walls) expect(elevation(w.x, w.z)).toBe(0);
    for (const { x, z, yaw } of sim.tanks) {
      expect(fitHull(x, z, yaw, walls)).toEqual({ x, z });
      const routes = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ].filter(([dx, dz]) =>
        [1, 2, 3, 4].every((step) => {
          const a = x + dx * step,
            b = z + dz * step;
          const pos = fitHull(a, b, Math.atan2(dx, dz), walls);
          return pos.x === a && pos.z === b;
        }),
      );
      expect(routes.length, `spawn ${x}, ${z}`).toBeGreaterThanOrEqual(2);
    }
    sim.step(10, { dx: 1, dz: 0, aim: 0, fire: true });
    expect(
      sim.tanks.every((t) => Number.isFinite(t.x + t.z) && Math.max(Math.abs(t.x), Math.abs(t.z)) < 40),
    ).toBe(true);
    mesh.dispose();
  },
);
it('limits rut depth, keeps blast marks and resets on new terrain', () => {
  const mesh = terrainMesh();
  const y = elevation(0, 12);
  for (let i = 0; i < 50; i++) imprint(mesh, 0, 12, 0.48, 0.027, false);
  expect(y - elevation(0, 12)).toBeCloseTo(0.085);
  imprint(mesh, 0, 12, 3, 0.4, true);
  expect(y - elevation(0, 12)).toBeCloseTo(0.485);
  const index = mesh.attributes.position.count;
  expect(mesh.attributes.color.getX((index - 1) / 2 + 24 * 225)).toBeLessThan(0.1);
  terrainMesh().dispose();
  expect(elevation(0, 12)).toBeCloseTo(y);
  mesh.dispose();
});
