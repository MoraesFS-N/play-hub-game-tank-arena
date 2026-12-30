import * as T from 'three';
import type { Tank } from './sim';
import { packs, stowage } from './stowage';
import type { Part } from './plating';

export function engineLoad(speed: number, previous: number, dt: number) {
  return dt > 0 ? T.MathUtils.clamp((speed - previous) / (dt * 24), 0, 1) : 0;
}

// Damage is cosmetic, applied in hull space, and never changes the physics footprint.
export function dent(g: T.BufferGeometry, x: number, z: number) {
  const a = g.attributes.position;
  g.userData.rest ??= a.array.slice();
  for (let i = 0; i < a.count; i++) {
    const px = a.getX(i),
      pz = a.getZ(i);
    const weight = Math.max(0, 1 - ((px - x) ** 2 + (pz - z) ** 2) / 0.82) ** 2;
    if (weight) a.setXYZ(i, px - x * weight * 0.083, a.getY(i) - weight * 0.092, pz - z * weight * 0.083);
  }
  a.needsUpdate = true;
  g.computeVertexNormals();
}
export function repair(g: T.BufferGeometry) {
  if (!g.userData.rest) return;
  const a = g.attributes.position;
  a.array.set(g.userData.rest);
  a.needsUpdate = true;
  g.computeVertexNormals();
  delete g.userData.rest;
}

export function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  let seed = 234;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = -1; i < 17; i++)
    for (let j = -1; j < 17; j++) {
      const x = 16 * i,
        y = 16 * j;
      ctx.strokeStyle = '#373322';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 16, 16);
      ctx.fillStyle = ['#606340', '#484b36', '#383d25', '#94875e'][Math.floor(rnd() * 4)];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd() * 3);
      ctx.fillRect(-9, -5, 18, 8 + rnd() * 7);
      ctx.restore();
    }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function rig(
  chassis: T.Group,
  turret: T.Mesh,
  texture: T.Texture,
  assemble: (draw: (p: Part) => void) => T.Mesh,
) {
  const aerial = new T.CylinderGeometry(0.012, 0.029, 1.34, 6, 10);
  const mast = new T.Mesh(aerial, new T.MeshStandardMaterial({ color: 0x24251f }));
  mast.position.set(-0.52, 2.21, -0.66);
  mast.frustumCulled = false;
  turret.add(mast);
  const net = new T.PlaneGeometry(1.95, 1.12, 18, 10).rotateX(-Math.PI / 2);
  const a = net.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = a.getZ(i);
    a.setY(i, 1.965 - 0.46 * Math.abs(x) ** 5 - 0.22 * (z - 0.4) ** 2 + 0.036 * Math.sin(17 * x + 6 * z));
  }
  net.computeVertexNormals();
  const cloth = new T.Mesh(
    net,
    new T.MeshStandardMaterial({
      map: texture,
      side: T.DoubleSide,
      alphaTest: 0.38,
      alphaToCoverage: true,
      roughness: 1,
    }),
  );
  cloth.position.z = -0.58;
  turret.add(cloth);
  let bags: T.Mesh,
    roll: T.Mesh,
    model = -1;
  function select(n: number) {
    if (model === n) return;
    model = n;
    if (bags)
      for (const m of [bags, roll]) {
        m.removeFromParent();
        m.geometry.dispose();
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    bags = assemble((p) => packs(p, n));
    roll = assemble((p) => stowage(p, n));
    chassis.add(bags);
    turret.add(roll);
    cloth.scale.x = [1.08, 1, 0.94, 1.05, 1.16, 0.98][n];
    cloth.position.y = [0, -0.04, -0.07, -0.03, 0.04, -0.05][n];
  }
  let previous = 0,
    load = 0,
    flex = 0,
    velocity = 0;
  function update(t: Tank, dt: number, time: number, tilt: number, reduced: boolean) {
    const speed = Math.hypot(t.vx, t.vz);
    const force = engineLoad(speed, previous, dt);
    load = Math.max(force, load * Math.exp(-dt * 4));
    previous = speed;
    const target = reduced ? 0 : -0.022 * speed + tilt * 4 + Math.sin(time * 13) * speed * 0.006;
    velocity += (target - flex) * dt * 90;
    velocity *= Math.exp(-dt * 7);
    flex += velocity * dt;
    const p = aerial.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = (p.getY(i) + 0.67) / 1.34;
      p.setZ(i, aerial.userData.rest[i] + h * h * flex);
    }
    p.needsUpdate = true;
    const bounce = reduced ? 0 : Math.sin(time * 17) * speed * 0.001 + tilt * 0.4;
    for (const item of [bags, roll]) {
      item.scale.y = 1 + bounce;
      item.position.y = -bounce * (item === bags ? 1.1 : 1.65);
    }
    cloth.position.x = bounce * 0.55;
    return load;
  }
  aerial.userData.rest = Array.from({ length: aerial.attributes.position.count }, (_, i) =>
    aerial.attributes.position.getZ(i),
  );
  return {
    select,
    update,
    reset() {
      previous = load = flex = velocity = 0;
    },
  };
}
