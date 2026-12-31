import * as T from 'three';
import type { Part } from './plating';

export function recoilDistance(age: number) {
  const t = Math.max(0, age) * 24;
  return 0.34 * t * Math.exp(1 - t);
}

export function hardware(p: Part) {
  const box = (a: number, b: number, c: number) => new T.BoxGeometry(a, b, c);
  for (const side of [-1, 1]) {
    // Shackles anchor the sagging steel cable to the rear deck.
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(side * 0.68, 0.72, -1.65),
      new T.Vector3(side * 0.4, 0.57, -1.668),
      new T.Vector3(0, 0.54, -1.66),
    ]);
    p(new T.TubeGeometry(curve, 12, 0.025, 6), 0x89877b, 0, 0, 0);
    for (let i = 0; i < 11; i++) {
      const z = -1.38 + i * 0.26;
      p(box(0.014, 0.015, 0.06 + 0.12 * Math.sin(i * 5) ** 2), 0xb5a88c, side * 1.249, 1.097, z);
    }
  }
  // Entrenching tool with two retaining straps.
  p(box(0.052, 0.056, 0.91), 0x916640, -0.84, 1.243, -0.78);
  p(box(0.22, 0.048, 0.28), 0x454940, -0.84, 1.25, -1.34);
  for (const z of [-1.08, -0.45]) p(box(0.14, 0.083, 0.04), 0x272825, -0.84, 1.255, z);
}

export function insignia(id: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#383b31';
  c.fillRect(0, 0, 256, 84);
  c.fillStyle = '#ece2c9';
  c.font = 'bold 65px monospace';
  c.textAlign = 'center';
  c.fillText(['A', 'B', 'C'][Math.floor(id / 2)] + '-' + (101 + id), 128, 65);
  for (let i = 0; i < 85; i++) c.clearRect((31 * i) % 256, (57 * i) % 83, 3, 1);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const plate = new T.Mesh(
    new T.PlaneGeometry(0.68, 0.22).rotateY(Math.PI),
    new T.MeshStandardMaterial({ map, alphaTest: 0.5 }),
  );
  plate.position.set(0, 0.777, -1.66);
  return plate;
}
