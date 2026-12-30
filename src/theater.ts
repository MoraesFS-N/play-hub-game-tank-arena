import * as T from 'three';
import { elevation } from './relief';
import fields from './fields.json';

export function puddle(x: number, z: number) {
  return Math.sin(0.58 * x + 0.33 * z) + Math.cos(z * 0.85 - x * 0.25) + 0.35 * Math.sin(2.2 * x + z) > 1.31;
}

export function theater(world: T.Scene, field: number) {
  const flags: T.Mesh[] = [];
  for (const sign of [-1, 1]) {
    const wall = fields[field][sign > 0 ? 0 : 1];
    const x = wall.x - wall.w * 0.35,
      z = wall.z + wall.d * 0.32;
    const pole = new T.Mesh(
      new T.CylinderGeometry(0.042, 0.072, 5.3, 8),
      new T.MeshStandardMaterial({ color: 0x55564d }),
    );
    pole.position.set(x, 2.65, z);
    world.add(pole);
    const flag = new T.Mesh(
      new T.PlaneGeometry(2.05, 1.12, 15, 6).translate(1.025, 0, 0),
      new T.MeshStandardMaterial({ color: sign > 0 ? 0xb04d28 : 0x31596b, side: T.DoubleSide }),
    );
    flag.position.set(x, 4.57, z);
    world.add(flag);
    flags.push(flag);
  }
  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.85, 1, 24).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xa9deff,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -3,
      opacity: 0.38,
      side: T.DoubleSide,
    }),
    32,
  );
  ripples.count = 0;
  ripples.frustumCulled = false;
  world.add(ripples);
  const rings = Array.from({ length: 32 }, () => ({ x: 0, z: 0, age: 2 }));
  let cursor = 0;
  function wave(x: number, z: number) {
    Object.assign(rings[cursor++ % rings.length], { x, z, age: 0 });
  }
  const stamp = new T.Matrix4();
  function update(dt: number, time: number) {
    for (const flag of flags) {
      const p = flag.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(
          i,
          x *
            (0.15 * Math.sin(x * 4.4 - time * 6 + flag.position.z) +
              0.06 * Math.sin(9 * x - time * 9 + p.getY(i))),
        );
      }
      p.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
    ripples.count = 0;
    for (const r of rings) {
      if ((r.age += dt) > 0.56) continue;
      const size = 0.15 + 1.45 * r.age;
      ripples.setMatrixAt(
        ripples.count++,
        stamp.makeScale(size, 1, size).setPosition(r.x, elevation(r.x, r.z) + 0.04, r.z),
      );
    }
    if (ripples.count) ripples.instanceMatrix.needsUpdate = true;
  }
  return { update, wave };
}
