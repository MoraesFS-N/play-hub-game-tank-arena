import * as T from 'three';
import fields from './fields.json';

// Fixed noise layers keep the same patches of damp soil across matches.
const size = 1536;
function noise(scale: number, seed: number) {
  const stride = Math.ceil(size / scale) + 1;
  const grid = Float32Array.from(
    { length: stride ** 2 },
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5,
  );
  return (x: number, y: number) => {
    const u = x / scale,
      v = y / scale,
      ix = Math.floor(u),
      iy = Math.floor(v);
    const i = iy * stride + ix,
      t = u - ix;
    return T.MathUtils.lerp(
      T.MathUtils.lerp(grid[i], grid[i + 1], t),
      T.MathUtils.lerp(grid[i + stride], grid[i + stride + 1], t),
      v - iy,
    );
  };
}

export function roadDistance(field: number, x: number, z: number) {
  return field === 1
    ? Math.min(Math.abs(x), Math.abs(z), Math.abs(Math.abs(x) - 20), Math.abs(Math.abs(z) - 19))
    : Math.min(
        Math.abs(x + 4 * Math.sin(z / 9)),
        Math.abs(z - 3 * Math.sin(x / 8)),
        Math.abs(Math.hypot(x, z) - 27),
      );
}
export function ground(field: number) {
  const walls = fields[field];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!,
    data = g.createImageData(size, size);
  const relief = new Uint8ClampedArray(data.data.length);
  const broad = noise(53, 31),
    clumps = noise(12, 371),
    gravel = noise(3, 18931);
  let seed = 4512;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < size; y++) {
    const z = y / 8 - 96;
    for (let col = 0; col < size; col++) {
      const x = col / 8 - 96,
        i = (y * size + col) * 4;
      const r = roadDistance(field, x, z);
      const a = broad(col, y),
        b = clumps(col, y),
        f = gravel(col, y);
      const grit = random() - 0.5;
      const grass = T.MathUtils.smoothstep(r + 2.4 * a + 2.6 * b + f + grit * 1.25, 3, 5.8);
      const rut = 1 - T.MathUtils.smoothstep(Math.abs(r - 1.23 + 0.16 * b), 0.12, 0.48);
      const wet =
        (1 - grass) * T.MathUtils.smoothstep(a * 0.7 + b * 0.48 + f * 0.18 + rut * 0.25, 0.13, 0.39);
      const tread =
        rut *
        Math.max(0, Math.sin(12 * Math.max(Math.abs(x), Math.abs(z)) + 2 * r + f)) *
        Math.max(0, 0.65 + b);
      const v = 36 * a + 29 * b + 19 * f + grit * 36 - rut * 16 - tread * 24 - wet * 25;
      data.data[i] = 147 + v - 76 * grass;
      data.data[i + 1] = 121 + v - 33 * grass;
      data.data[i + 2] = 94 + v - 41 * grass;
      if (field === 1) {
        const stripe = r < 0.11 && Math.abs(x + z) % 4 < 2.4;
        const slab = grass > 0.65 && (Math.abs(x % 2) < 0.1 || Math.abs(z % 2) < 0.1);
        const gray = 72 + grass * 50 + v * 0.64 - (slab ? 21 : 0);
        data.data[i] = stripe ? 212 : gray;
        data.data[i + 1] = stripe ? 169 : gray - 2;
        data.data[i + 2] = stripe ? 80 : gray - 4;
      } else if (field === 2) {
        data.data[i] = 190 + v * 0.84 + grass * 23;
        data.data[i + 1] = 137 + v + grass * 28;
        data.data[i + 2] = 83 + v + grass * 23;
      } else if (field === 3) {
        data.data[i] = 147 + grass * 62 + v * 0.62;
        data.data[i + 1] = 174 + grass * 53 + v * 0.55;
        data.data[i + 2] = 193 + grass * 47 + v * 0.43;
      }
      data.data[i + 3] = 255;
      // Three reads height from red and roughness from green.
      relief[i] = 128 + 45 * grass - 43 * rut - 38 * tread + (41 * b + 29 * f + grit * 15) * (1 - wet);
      relief[i + 1] = 232 - wet * 157 + f * 18;
      relief[i + 3] = 255;
    }
  }
  g.putImageData(data, 0, 0);
  // Short strokes break up the transitions between gravel, wheel ruts and grass.
  for (let i = 0; i < (field ? 8000 : 34000); i++) {
    const x = 395 + random() * 746,
      y = 395 + random() * 746;
    const grassy = data.data[(Math.floor(y) * size + Math.floor(x)) * 4] < 95;
    g.fillStyle = grassy ? (i % 2 ? '#182b23aa' : '#b1ad6366') : i % 2 ? '#43331e55' : '#edd4ad55';
    g.beginPath();
    g.ellipse(
      x,
      y,
      0.35 + random() * 0.64,
      0.7 + random() * (grassy ? 2.2 : 0.7),
      random() * 2 - 1,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  for (const { x, z, w, d } of walls) {
    g.shadowColor = '#101510de';
    g.shadowBlur = 14;
    g.fillStyle = '#302c20';
    g.fillRect(768 + 8 * x - 4 * w, 768 + 8 * z - 4 * d, 8 * w, 8 * d);
  }
  g.shadowBlur = 0;
  g.strokeStyle = '#f4cb78';
  g.lineWidth = 1.5;
  g.setLineDash([9, 7]);
  g.strokeRect(448, 448, 640, 640);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const surface = new T.DataTexture(new Uint8Array(relief.buffer), size, size);
  surface.flipY = true;
  surface.generateMipmaps = true;
  surface.minFilter = T.LinearMipmapLinearFilter;
  surface.magFilter = T.LinearFilter;
  surface.needsUpdate = true;
  return new T.MeshStandardMaterial({ map, bumpMap: surface, bumpScale: 0.07, roughnessMap: surface });
}
