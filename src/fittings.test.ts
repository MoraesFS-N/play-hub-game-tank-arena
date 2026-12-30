import { expect, it } from 'vitest';
import * as T from 'three';
import { recoilDistance } from './fittings';
import { breakables } from './breakables';
import { roadDistance } from './ground';
import { belts } from './armor';
import { Sim } from './sim';

it('retracts the barrel quickly and settles without overshooting', () => {
  expect(recoilDistance(0)).toBe(0);
  expect(recoilDistance(1 / 24)).toBeCloseTo(0.34);
  expect(recoilDistance(0.2)).toBeLessThan(0.04);
  expect(recoilDistance(0.6)).toBeCloseTo(0, 4);
});
it('keeps grass away from straight and circular road centers', () => {
  expect(roadDistance(1, 20, 7)).toBe(0);
  expect(roadDistance(0, 27, 0)).toBe(0);
  expect(roadDistance(0, 12, 12)).toBeGreaterThan(4);
});
it('drops a sapling along the projectile vector and leaves it down', () => {
  const world = new T.Scene();
  const crush = breakables(world, 0);
  const tree = world.children.find((o) =>
    o.children.some((c) => c instanceof T.Mesh && c.geometry instanceof T.ConeGeometry),
  )!;
  const { x, z } = tree.position;
  crush(0.1, [], [{ x, z, aim: Math.PI / 2 }], true, () => {});
  const tip = new T.Vector3(0, 1, 0).applyQuaternion(tree.quaternion);
  expect(tip.x).toBeGreaterThan(0.99);
  expect(tree.visible).toBe(true);
});
it('drives opposite sprockets in opposite directions on a pivot', () => {
  const rig = belts(),
    t = { ...new Sim().tanks[0], yaw: 0, vx: 0, vz: 0 };
  rig.update(t, 0);
  rig.update({ ...t, yaw: 0.1 }, 0.1);
  const left = new T.Matrix4(),
    right = new T.Matrix4();
  rig.sprockets.getMatrixAt(0, left);
  rig.sprockets.getMatrixAt(1, right);
  expect(left.elements[6]).toBeGreaterThan(0);
  expect(left.elements[6]).toBeCloseTo(-right.elements[6]);
});
