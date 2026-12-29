import { expect, it } from 'vitest';
import { Sim } from './sim';
import { Suspension } from './suspension';

it('inclina na aceleração e na frenagem sem mudar a simulação', () => {
  const tank = { ...new Sim().tanks[0], yaw: 0, vz: 8, vx: 0 };
  const original = { ...tank };
  const ride = new Suspension();
  ride.update(tank, 1 / 60);
  expect(ride.pitch).toBeLessThan(0);
  expect(ride.roll).toBe(0);
  expect(tank).toEqual(original);
  for (let i = 0; i < 60; i++) ride.update(tank, 1 / 60);
  expect(ride.pitch).toBeCloseTo(0, 4);
  ride.update({ ...tank, vz: 0 }, 1 / 60);
  expect(ride.pitch).toBeGreaterThan(0);
});

it('limita a rolagem e limpa o balanço após perder visibilidade', () => {
  const ride = new Suspension();
  ride.update({ ...new Sim().tanks[0], yaw: 0, vx: 8, vz: 0 }, 1 / 30);
  expect(ride.roll).toBeCloseTo(0.042);
  ride.reset();
  expect(ride.roll).toBe(0);
  expect(ride.pitch).toBe(0);
});
