import { it, expect } from 'vitest';
import { isGameManifest } from '@play-hub/game-sdk';
import manifest from '../public/game.json';
it('usa o contrato do SDK e a identidade do pacote', () => {
  expect(isGameManifest(manifest)).toBe(true);
  expect(manifest.id).toBe('tank-arena');
});
