import * as T from 'three';
import { trackLength, trackOffset, treadWidth } from './hull';
import type { Tank } from './sim';

export function drive(tank: Tank, side: number, turn: number, dt: number) {
  return (tank.vx * Math.sin(tank.yaw) + tank.vz * Math.cos(tank.yaw)) * dt - side * trackOffset * turn;
}

// One instanced belt per vehicle. Follow the top run and curved returns around the idlers.
export function belts() {
  const count = 30;
  const belt = new T.InstancedMesh(
    new T.BoxGeometry(treadWidth, 0.075, 0.145),
    new T.MeshStandardMaterial({ roughness: 0.68, metalness: 0.42 }),
    count * 2,
  );
  belt.frustumCulled = false;
  const stamp = new T.Matrix4(),
    color = new T.Color();
  const radius = 0.41,
    length = trackLength - 2 * radius - 0.1,
    arc = Math.PI * radius,
    loop = 2 * (arc + length);
  const offsets = [0, 0];
  let yaw: number | undefined;
  for (let i = 0; i < count * 2; i++)
    belt.setColorAt(i, color.set(i % 5 === 0 ? 0x746c57 : i % 2 ? 0x514d45 : 0x403e38));
  function update(tank: Tank, dt: number) {
    const delta = tank.yaw - (yaw ?? tank.yaw);
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const initial = yaw === undefined;
    yaw = tank.yaw;
    if (!initial && Math.abs(turn) < 0.00001 && !tank.vx && !tank.vz) return;
    for (let k = 0; k < 2; k++) {
      const side = k * 2 - 1;
      offsets[k] = (offsets[k] + drive(tank, side, turn, dt) + loop) % loop;
      for (let j = 0; j < count; j++) {
        const d = (offsets[k] + (loop * j) / count) % loop;
        const bottom = d >= length + arc;
        const t = bottom ? d - length - arc : d;
        const angle = Math.max(0, (t - length) / radius) + (bottom ? Math.PI : 0);
        const z = (bottom ? -1 : 1) * (Math.min(t, length) - length / 2) + Math.sin(angle) * radius;
        stamp.makeRotationX(angle).setPosition(side * trackOffset, 0.47 + radius * Math.cos(angle), z);
        belt.setMatrixAt(k * count + j, stamp);
      }
    }
    belt.instanceMatrix.needsUpdate = true;
  }
  return {
    belt,
    update,
    reset() {
      yaw = undefined;
    },
  };
}

// Project grime and scratches in model space so the paint moves with the vehicle.
export function wornPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const brush = canvas.getContext('2d')!;
  brush.fillStyle = '#ffffff';
  brush.fillRect(0, 0, 256, 256);
  let seed = 84;
  const sample = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 660; i++) {
    const x = sample() * 256,
      y = sample() * 256;
    brush.fillStyle = i % 5 ? '#46392425' : '#321a1066';
    brush.beginPath();
    brush.ellipse(x, y, 0.4 + sample() * 2, 1 + sample() * 9, sample() * 0.65, 0, Math.PI * 2);
    brush.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function weatherArmor(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, paint: T.Texture) {
  const positions = mesh.geometry.attributes.position;
  const uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    uv[2 * i] = 0.5 + positions.getX(i) / 4;
    uv[2 * i + 1] = 0.36 + positions.getZ(i) / 5.4;
  }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  mesh.material.map = paint;
}
