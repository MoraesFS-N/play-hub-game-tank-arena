import * as T from 'three';
import { elevation } from './relief';
import fields from './fields.json';
import type { Tank } from './sim';

// Light scenery never blocks the authoritative shot or tank path.
export function breakables(world: T.Scene, field: number) {
  const pieces: { base: T.Vector3; group: T.Group; tree: boolean; fall: number }[] = [];
  for (let i = 0; i < 54; i++) {
    const x = 35 * Math.sin(21.8 * i + 2),
      z = 35 * Math.cos(14.3 * i);
    if (fields[field].some((w) => Math.abs(x - w.x) < w.w / 2 + 2 && Math.abs(z - w.z) < w.d / 2 + 2))
      continue;
    const group = new T.Group();
    function add(geometry: T.BufferGeometry, color: number, px: number, py: number, pz = 0) {
      const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
      m.position.set(px, py, pz);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    if (i % 3 === 0) {
      add(new T.BoxGeometry(1.1, 1, 1), 0x946942, 0, 0.48);
      for (const sign of [-1, 1]) add(new T.BoxGeometry(0.09, 1.04, 1.04), 0x403c30, sign * 0.38, 0.48);
      add(new T.BoxGeometry(1.1, 0.04, 0.12).rotateY(0.7), 0xc99660, 0, 1);
    } else if (i % 3 === 1) {
      for (const sign of [-1, 1]) add(new T.BoxGeometry(0.14, 1.1, 0.15), 0x564130, sign * 1.1, 0.46);
      for (const y of [0.32, 0.78]) add(new T.BoxGeometry(2.4, 0.14, 0.09), 0x856142, 0, y);
    } else {
      add(new T.CylinderGeometry(0.06, 0.12, 1.2, 6), 0x554030, 0, 0.5);
      for (let k = 0; k < 3; k++)
        add(
          new T.ConeGeometry(0.76 - k * 0.15, 1.12, 9),
          field === 3 ? 0xb3ccd2 : field === 2 ? 0x918047 : 0x435e32,
          0,
          1 + k * 0.35,
        );
    }
    group.position.set(x, elevation(x, z), z);
    group.rotation.y = i;
    world.add(group);
    pieces.push({ base: group.position, group, tree: i % 3 === 2, fall: 0 });
  }
  return (
    dt: number,
    tanks: (Tank | undefined)[],
    shots: { x: number; z: number; aim?: number }[],
    reduced: boolean,
    dust: (x: number, z: number) => void,
  ) => {
    for (const p of pieces) {
      if (!p.group.visible || p.fall >= 1) continue;
      const { x, z } = p.base;
      if (!p.fall) {
        const tank = tanks.find((t) => t?.hp && Math.hypot(x - t.x, z - t.z) < 2);
        const shot = shots.find((s) => Math.hypot(x - s.x, z - s.z) < 0.88);
        if (!tank && !shot) continue;
        if (p.tree) {
          p.group.rotation.order = 'YXZ';
          p.group.rotation.y = tank
            ? Math.hypot(tank.vx, tank.vz) > 0.2
              ? Math.atan2(tank.vx, tank.vz)
              : Math.atan2(x - tank.x, z - tank.z)
            : (shot!.aim ?? Math.atan2(x - shot!.x, z - shot!.z));
        }
        if (!reduced) dust(x, z);
        p.fall = 0.01;
      }
      p.fall += reduced ? 1 : dt * 2.6;
      if (p.tree) {
        p.group.rotation.x = Math.min(1, p.fall) ** 2 * 1.54;
        p.group.scale.setScalar(1 - Math.min(1, p.fall) * 0.26);
        continue;
      }
      p.group.rotation.x = p.fall * 1.56;
      p.group.scale.y = 1 - Math.min(1, p.fall) * 0.67;
      if (p.fall >= 1) p.group.visible = false;
    }
  };
}
