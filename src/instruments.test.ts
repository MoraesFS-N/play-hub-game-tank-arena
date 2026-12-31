import { expect, it } from 'vitest';
import { signals } from './instruments';

const initial = { hp: 100, hits: 1, damage: 30, kills: 0 };
it('ignores first, repeated and repair snapshots', () => {
  for (const before of [undefined, initial, { ...initial, hp: 12 }]) {
    expect(signals(before, initial)).toEqual({ strike: '', damage: 0, warning: '', frag: false });
  }
});
it('reports confirmed outgoing and incoming damage independently', () => {
  expect(signals(initial, { hp: 25, hits: 2, damage: 72, kills: 0 })).toEqual({
    strike: 'Alvo atingido',
    damage: 42,
    warning: 'Blindagem crítica  −75%',
    frag: false,
  });
});
it('combines the final hit with the kill and preserves simultaneous destruction', () => {
  expect(signals(initial, { hp: 0, hits: 2, damage: 37, kills: 1 })).toEqual({
    strike: 'Abate confirmado',
    damage: 7,
    warning: 'Veículo destruído',
    frag: true,
  });
});
