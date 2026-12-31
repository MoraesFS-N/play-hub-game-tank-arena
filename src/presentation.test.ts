import { expect, it } from 'vitest';
import { Quality } from './quality';
import { drive } from './armor';
import { Sim } from './sim';
import { spatial } from './sound';

it('reduces resolution only for sustained slow frames and recovers gradually', () => {
  const q = new Quality();
  for (let i = 0; i < 30; i++) q.sample(1 / 30);
  expect(q.level).toBe(2);
  for (let i = 0; i < 35; i++) q.sample(1 / 30);
  expect(q.level).toBe(1);
  for (let i = 0; i < 220; i++) q.sample(1 / 60);
  expect(q.level).toBe(1);
  for (let i = 0; i < 180; i++) q.sample(1 / 60);
  expect(q.level).toBe(2);
});

it('runs the belts in opposite directions for a pivot and together for travel', () => {
  const t = { ...new Sim().tanks[0], yaw: 0 };
  expect(drive(t, 1, 0.2, 0.1)).toBeLessThan(0);
  expect(drive(t, -1, 0.2, 0.1)).toBeGreaterThan(0);
  t.vz = 5;
  for (const side of [-1, 1]) expect(drive(t, side, 0, 0.1)).toBeCloseTo(0.5);
});

it('pans by side and attenuates distant sounds', () => {
  const t = new Sim().tanks[0];
  expect(spatial(t, t.x - 10, t.z).pan).toBeLessThan(0);
  expect(spatial(t, t.x + 10, t.z).pan).toBeGreaterThan(0);
  expect(spatial(t, t.x, t.z + 30).gain).toBeLessThan(spatial(t, t.x, t.z).gain);
});
