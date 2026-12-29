import { expect, it } from 'vitest';
import * as T from 'three';
import { horizontalLimit, protectChassis } from './visibility';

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
