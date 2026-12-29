import { expect, it } from 'vitest';
import * as T from 'three';
import { elevation, footing, terrainMesh, drape } from './relief';
import { walls } from './sim';

it('matches rendered triangles on both halves of a cell and keeps cover grounded', () => {
  const terrain = new T.Mesh(terrainMesh());
  for (const [x, z] of [
    [1.1, 2.13],
    [1.47, 2.41],
    [-12.33, -27.02],
    [40, 34],
  ]) {
    const hit = new T.Raycaster(new T.Vector3(x, 10, z), new T.Vector3(0, -1, 0)).intersectObject(terrain)[0];
    expect(hit.point.y).toBeCloseTo(elevation(x, z), 5);
  }
  for (const wall of walls) expect(elevation(wall.x, wall.z)).toBe(0);
});
it('reverses slope when turning around and conforms markers to the terrain', () => {
  const a = footing(3, -4, 0),
    b = footing(3, -4, Math.PI);
  expect(a.y).toBeCloseTo(b.y);
  expect(a.pitch).toBeCloseTo(-b.pitch);
  expect(a.roll).toBeCloseTo(-b.roll);
  const plane = new T.PlaneGeometry(2, 3).rotateX(-Math.PI / 2);
  drape(plane, 3, a.y, -4, Math.PI / 2);
  const p = plane.attributes.position;
  for (let i = 0; i < p.count; i++)
    expect(p.getY(i) + a.y).toBeCloseTo(elevation(3 + p.getZ(i), -4 - p.getX(i)), 5);
});
