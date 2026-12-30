import { expect, it } from 'vitest';
import * as T from 'three';
import { edgeLabel, projected, horizontalLimit, protectChassis } from './visibility';

it('keeps even inactive player accessories above cover without revealing enemies', () => {
  const chassis = new T.Group();
  const turret = new T.Mesh(undefined, new T.MeshBasicMaterial());
  const spare = new T.Mesh(undefined, new T.MeshBasicMaterial());
  const enemy = new T.Mesh(undefined, new T.MeshBasicMaterial());
  spare.visible = false;
  turret.add(spare);
  chassis.add(turret);
  const protect = protectChassis(chassis);
  protect(true);
  expect(turret.material.polygonOffsetUnits).toBeLessThan(0);
  expect(spare.material.polygonOffsetUnits).toBe(turret.material.polygonOffsetUnits);
  expect(spare.visible).toBe(false);
  expect(enemy.material.polygonOffset).toBe(false);
  chassis.visible = false;
  protect(false);
  expect(chassis.visible).toBe(false);
  expect(turret.material.polygonOffset).toBe(false);
});
it('follows the local tank closer to the edge in portrait mode', () => {
  expect(horizontalLimit(16 / 9)).toBe(31);
  expect(horizontalLimit(375 / 820)).toBeGreaterThan(33);
  expect(horizontalLimit(0.1)).toBe(40);
});

import { tracks } from './tracks';
import { Sim } from './sim';
import { dent, repair, engineLoad } from './rig';

it('keeps the player and interrupts tracks across concealment', () => {
  const sim = new Sim();
  const seen = projected(sim.tanks, 0, () => false);
  expect(seen[0]).toBe(sim.tanks[0]);
  expect(seen[1]).toBeUndefined();
  let marks = 0;
  const trail = tracks(new T.Scene(), 2, () => marks++, 1);
  trail.step(sim.tanks);
  sim.tanks[1].x += 1;
  trail.step(sim.tanks);
  expect(marks).toBeGreaterThan(0);
  const previous = marks;
  sim.tanks[1].x += 1;
  trail.step(seen);
  sim.tanks[1].x += 1;
  trail.step(sim.tanks);
  expect(marks).toBe(previous);
});
it('resets dented armor and caps exhaust load', () => {
  const g = new T.BoxGeometry();
  const original = g.attributes.position.array.slice();
  dent(g, 0.5, 0.5);
  expect(g.attributes.position.array).not.toEqual(original);
  repair(g);
  expect(g.attributes.position.array).toEqual(original);
  expect(engineLoad(10, 1, 0.01)).toBe(1);
  expect(engineLoad(1, 10, 0.01)).toBe(0);
});

it('shows an exposed flank at the sawmill corner but respects cover and smoke', () => {
  const sim = new Sim();
  const player = sim.tanks[0],
    target = sim.tanks[1];
  Object.assign(player, { x: 4.8, z: -9 });
  Object.assign(target, { x: 2.5, z: 9 });
  // The center ray hits the stockpile, but a round down x=3.6 clears the wall.
  expect(sim.visible(target)).toBe(true);
  sim.combat.clouds = [{ x: 4, z: 0 }];
  expect(sim.visible(target)).toBe(false);
  sim.combat.clouds = [];
  target.x = -2;
  expect(sim.visible(target)).toBe(false);
});

it.each([
  [375, 820],
  [1280, 720],
])('retains enemy markers at all viewport edges at %ix%i', (width, height) => {
  for (const [x, y] of [
    [-1, 0],
    [1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const center = new T.Vector3(x, y, 0.95);
    const label = edgeLabel(center, new T.Vector3(x * 1.08, y * 1.15, 0.95), width, height);
    expect(label.hidden).toBe(false);
    expect((label.left * width) / 100).toBeGreaterThanOrEqual(30);
    expect((label.left * width) / 100).toBeLessThanOrEqual(width - 30);
    expect((label.top * height) / 100).toBeGreaterThanOrEqual(28);
    expect(edgeLabel(center.multiplyScalar(1.2), center, width, height).hidden).toBe(true);
  }
});
