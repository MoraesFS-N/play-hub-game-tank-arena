import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { elevation } from './relief';
import * as T from 'three';
import { trackLength, trackOffset, treadWidth } from './hull';
import type { Tank } from './sim';

export function drive(tank: Tank, side: number, turn: number, dt: number) {
  return (tank.vx * Math.sin(tank.yaw) + tank.vz * Math.cos(tank.yaw)) * dt - side * trackOffset * turn;
}

// Outward normal is +Y, including on the curved returns. Batch one shoe per instance.
function shoe() {
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, tint: number) {
    const c = new T.Color(tint);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  add(new T.BoxGeometry(treadWidth - 0.04, 0.064, 0.156), 0x605e56);
  for (const side of [-1, 1]) {
    add(
      new T.BoxGeometry(0.196, 0.029, 0.108).rotateY(side * 0.15).translate(side * 0.112, 0.046, 0),
      0x363733,
    );
    add(new T.BoxGeometry(0.052, 0.03, 0.132).translate(side * 0.257, 0.039, 0), 0x928b79);
  }
  add(
    new T.CylinderGeometry(0.031, 0.031, treadWidth, 6).rotateZ(Math.PI / 2).translate(0, 0, 0.079),
    0x847e70,
  );
  return mergeGeometries(parts);
}

// One instanced belt per vehicle. Follow the top run and curved returns around the idlers.
export function belts() {
  const count = 44;
  const belt = new T.InstancedMesh(
    shoe(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.27 }),
    count * 2,
  );
  belt.frustumCulled = false;
  const stamp = new T.Matrix4(),
    dirt = new T.Color(),
    color = new T.Color();
  const radius = 0.41,
    length = trackLength - 2 * radius - 0.1,
    arc = Math.PI * radius,
    loop = 2 * (arc + length);
  const offsets = [0, 0];
  const rotation = [0, 0];
  // A tooth passes the contact point for every link advanced.
  const teeth = 14;
  const outline = new T.Shape();
  for (let n = 0; n < teeth * 4; n++) {
    const a = (n * Math.PI) / (teeth * 2),
      r = n % 4 < 2 ? 0.366 : 0.315;
    const point = [r * Math.cos(a), r * Math.sin(a)] as const;
    if (n === 0) outline.moveTo(...point);
    else outline.lineTo(...point);
  }
  outline.closePath();
  for (let n = 0; n < 7; n++) {
    const a = (n * 2 * Math.PI) / 7;
    const hole = new T.Path();
    hole.absarc(0.233 * Math.cos(a), 0.233 * Math.sin(a), 0.047, 0, Math.PI * 2, true);
    outline.holes.push(hole);
  }
  const sprockets = new T.InstancedMesh(
    new T.ExtrudeGeometry(outline, { depth: 0.033, bevelEnabled: false, curveSegments: 4 })
      .translate(0, 0, -0.0165)
      .rotateY(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x827966, metalness: 0.44, roughness: 0.62 }),
    2,
  );
  sprockets.frustumCulled = false;
  let yaw: number | undefined;
  function update(tank: Tank, dt: number, base = 0, pitch = 0, roll = 0, soil = 0, snow = false) {
    const delta = tank.yaw - (yaw ?? tank.yaw);
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const initial = yaw === undefined;
    yaw = tank.yaw;
    if (!initial && Math.abs(turn) < 0.00001 && !tank.vx && !tank.vz) return;
    const s = Math.sin(tank.yaw),
      c = Math.cos(tank.yaw);
    const coating = snow ? 0xffffff : 0xc09060;
    for (let k = 0; k < 2; k++) {
      const side = k * 2 - 1;
      const advance = drive(tank, side, turn, dt);
      offsets[k] = T.MathUtils.euclideanModulo(offsets[k] + advance, loop);
      rotation[k] = (rotation[k] + (advance * count * 2 * Math.PI) / (loop * teeth)) % (Math.PI * 2);
      stamp.makeRotationX(rotation[k]).setPosition(side * 1.343, 0.47, -length / 2);
      sprockets.setMatrixAt(k, stamp);
      for (let j = 0; j < count; j++) {
        const d = (offsets[k] + (loop * j) / count) % loop;
        const bottom = d >= length + arc;
        const t = bottom ? d - length - arc : d;
        const angle = Math.max(0, (t - length) / radius) + (bottom ? Math.PI : 0);
        const z = (bottom ? -1 : 1) * (Math.min(t, length) - length / 2) + Math.sin(angle) * radius;
        const x = side * trackOffset;
        const height = (u: number) =>
          elevation(tank.x + x * c + u * s, tank.z - x * s + u * c) - base + pitch * u - roll * x;
        const flat = t < length;
        const drop =
          bottom && flat
            ? T.MathUtils.clamp(height(z), -0.12, 0.12)
            : flat
              ? -0.045 * Math.sin((t * Math.PI) / length) ** 2
              : 0;
        const slope = bottom && flat ? Math.atan((height(z - 0.08) - height(z + 0.08)) / 0.16) : 0;
        stamp.makeRotationX(angle + slope).setPosition(x, 0.47 + radius * Math.cos(angle) + drop, z);
        const i = k * count + j;
        belt.setColorAt(
          i,
          color
            .setScalar(0.84 + 0.15 * Math.sin(i * 17) ** 2)
            .lerp(dirt.set(coating), soil * (0.26 + 0.54 * Math.sin(i * 13) ** 2)),
        );
        belt.setMatrixAt(k * count + j, stamp);
      }
    }
    sprockets.instanceMatrix.needsUpdate = true;
    belt.instanceColor!.needsUpdate = true;
    belt.instanceMatrix.needsUpdate = true;
  }
  return {
    belt,
    sprockets,
    update,
    reset() {
      yaw = undefined;
    },
  };
}

// Project grime and scratches in model space so the paint moves with the vehicle.
export function wornPaint() {
  const canvas = document.createElement('canvas');
  const size = 512;
  canvas.width = canvas.height = size;
  const brush = canvas.getContext('2d')!;
  let seed = 84;
  const sample = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pixels = brush.createImageData(size, size);
  const tint = new Float32Array(size * size);
  // Periodic layers from broad sun fading down to fine sand and pitting.
  for (let cells = 8; cells <= 256; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, sample);
    const step = size / cells;
    const weight = 18 * (8 / cells) ** 0.18;
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / step) * cells,
        next = (row + cells) % grid.length;
      const v = (y % step) / step;
      for (let x = 0; x < size; x++) {
        const col = Math.floor(x / step),
          right = (col + 1) % cells,
          u = (x % step) / step;
        const top = grid[row + col] * (1 - u) + grid[row + right] * u;
        const bottom = grid[next + col] * (1 - u) + grid[next + right] * u;
        tint[y * size + x] += weight * (top * (1 - v) + bottom * v - 0.5);
      }
    }
  }
  for (let i = 0; i < tint.length; i++) {
    const value = 238 + tint[i] + (sample() - 0.5) * 28;
    const offset = i * 4;
    pixels.data[offset] = value;
    pixels.data[offset + 1] = value - 2;
    pixels.data[offset + 2] = value - 5;
    pixels.data[offset + 3] = 255;
  }
  brush.putImageData(pixels, 0, 0);
  for (let i = 0; i < 1400; i++) {
    const x = sample() * size,
      y = sample() * size;
    brush.strokeStyle = i % 4 ? '#28190946' : '#fff7d690';
    brush.lineWidth = 0.4 + sample() * 1.3;
    brush.beginPath();
    brush.moveTo(x, y);
    brush.lineTo(x + sample() * 4 - 2, y + sample() ** 4 * 24 + 1);
    brush.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function weatherArmor(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, paint: T.Texture) {
  const positions = mesh.geometry.attributes.position;
  const uv = new Float32Array(positions.count * 2);
  // The merged armour is non-indexed. Project each triangle along its dominant axis.
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let i = 0; i < positions.count; i += 3) {
    a.fromBufferAttribute(positions, i);
    b.fromBufferAttribute(positions, i + 1).sub(a);
    c.fromBufferAttribute(positions, i + 2).sub(a);
    const n = b.cross(c);
    const side = Math.abs(n.x) > Math.max(Math.abs(n.y), Math.abs(n.z));
    const top = !side && Math.abs(n.y) > Math.abs(n.z);
    for (let j = i; j < i + 3; j++) {
      uv[2 * j] = 0.5 + (side ? positions.getZ(j) : positions.getX(j)) / 3;
      uv[2 * j + 1] = 0.36 + (top ? positions.getZ(j) : positions.getY(j)) / 3;
    }
  }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  mesh.material.map = paint;
}
