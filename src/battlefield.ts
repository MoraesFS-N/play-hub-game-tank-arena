import * as T from 'three';
import { elevation } from './relief';
import type { Combat } from './combat';
import type { SimEvent } from './sim';
import fields from './fields.json';

export function battlefield(
  world: T.Scene,
  field: number,
  cloud: T.Texture,
  glow: T.Texture,
  head: T.Mesh,
  burn: (x: number, z: number) => void,
) {
  const kits = Array.from({ length: 4 }, () => {
    const g = new T.Group();
    for (const [w, d] of [
      [1.3, 1.3],
      [0.24, 1],
      [1, 0.24],
    ]) {
      const m = new T.Mesh(
        new T.BoxGeometry(w, w === 1.3 ? 0.74 : 0.08, d),
        new T.MeshBasicMaterial({ color: w === 1.3 ? 0x238249 : 0xffffff }),
      );
      m.position.y = w === 1.3 ? 0.37 : 0.77;
      g.add(m);
    }
    world.add(g);
    return g;
  });
  const haze = Array.from({ length: 36 }, () => {
    const s = new T.Sprite(
      new T.SpriteMaterial({ map: cloud, color: 0xcad0ca, depthWrite: false, opacity: 0.64 }),
    );
    s.scale.setScalar(6.7);
    world.add(s);
    return s;
  });
  const burntSteel = new T.MeshStandardMaterial({ color: 0x36342f, roughness: 0.92 });
  const fires = Array.from({ length: 6 }, () => {
    const flames = Array.from({ length: 10 }, () => {
      const s = new T.Sprite(
        new T.SpriteMaterial({ map: glow, color: 0xff8536, depthWrite: false, blending: T.AdditiveBlending }),
      );
      s.visible = false;
      world.add(s);
      return s;
    });
    const turret = new T.Mesh(head.geometry, burntSteel);
    turret.visible = false;
    world.add(turret);
    return { age: 10, x: 0, z: 0, flames, turret };
  });
  let slot = 0;
  const panels = fields[field].flatMap((w) =>
    [-1, 1].map((sign) => {
      const m = new T.Mesh(
        new T.BoxGeometry(w.w * 0.55, 0.38, 0.22),
        new T.MeshStandardMaterial({ color: field === 3 ? 0xcfe6ef : 0x5a4938 }),
      );
      m.position.set(w.x, 1.55, w.z + (sign * w.d) / 2);
      world.add(m);
      return { m, w, fall: 0 };
    }),
  );
  function event(e: SimEvent) {
    if (e.type === 'fire') return;
    for (const p of panels)
      if (!p.fall && Math.abs(e.x - p.m.position.x) < p.w.w * 0.28 && Math.abs(e.z - p.m.position.z) < 0.6)
        p.fall = 0.01;
    if (e.type === 'death') Object.assign(fires[slot++ % fires.length], { age: 0, x: e.x, z: e.z });
  }
  function update(dt: number, c: Combat | undefined, time: number, reduced: boolean) {
    kits.forEach((g, i) => {
      const p = c?.kits[i];
      g.visible = !!p;
      if (p) g.position.set(p.x, elevation(p.x, p.z) + 0.1 + 0.08 * Math.sin(time * 3), p.z);
    });
    haze.forEach((s, i) => {
      const p = c?.clouds[Math.floor(i / 6)];
      s.visible = !!p;
      if (p) {
        const a = i * 1.047 + time * 0.21;
        s.position.set(p.x + 2 * Math.sin(a), elevation(p.x, p.z) + 1.5, p.z + 2 * Math.cos(a));
      }
    });
    for (const p of panels)
      if (p.fall && p.m.visible) {
        p.fall += dt * 2;
        p.m.rotation.z = p.fall;
        p.m.position.y = 1.55 - 2 * p.fall ** 2;
        if (p.fall > 0.9) p.m.visible = false;
      }
    for (const f of fires) {
      if (f.age > 9) continue;
      f.age += dt;
      const t = f.age;
      f.turret.visible = t < 1.35 && !reduced;
      if (f.turret.visible) {
        f.turret.rotation.set(t * 4, t * 3, t);
        f.turret.position.set(f.x + t * 2, elevation(f.x, f.z) + 10 * t - 8 * t * t, f.z + t);
      }
      f.flames.forEach((s, i) => {
        const r = i * 0.34;
        s.visible = t > r && t < 8 && !reduced;
        if (!s.visible) return;
        const x = f.x + r * Math.cos(i * 2.31),
          z = f.z + r * Math.sin(i * 2.31);
        if (t - r < dt) burn(x, z);
        s.position.set(x, elevation(x, z) + 0.5, z);
        s.scale.set(1.5, 2.2 + Math.sin(11 * t + i), 1);
        s.material.opacity = Math.min(1, (8 - t) * 0.5);
      });
    }
  }
  return { event, update };
}
