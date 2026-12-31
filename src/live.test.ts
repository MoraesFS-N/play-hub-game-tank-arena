import { afterEach, expect, it, vi } from 'vitest';
import { followMatch } from './live';
import { readLiveMessage } from './live-state';

const hidden = {
  id: 0,
  name: 'Ana',
  connected: true,
  eliminated: false,
  kills: 1,
  deaths: 0,
  visible: false,
};
const visible = {
  id: 1,
  name: 'Bia',
  connected: true,
  eliminated: false,
  kills: 0,
  deaths: 1,
  visible: true,
  x: 15,
  z: 10,
  yaw: 0,
  aim: 1,
  hp: 65,
  respawn: 0,
  shield: 0,
  cooldown: 1,
  vx: 0,
  vz: 0,
};
const frame = (tick: number) => ({
  type: 'state',
  field: 0,
  tick,
  countdown: 0,
  remaining: 300,
  done: false,
  winners: [],
  tanks: [hidden, visible],
  shots: [{ x: 1, z: 2 }],
  events: [{ type: 'hit', x: 2, z: 3 }],
});

it('mantém adversários ocultos apenas no placar e rejeita projeções visíveis incompletas', () => {
  const state = readLiveMessage(
    JSON.stringify({
      ...frame(1),
      tanks: [{ ...hidden, x: 99, z: 99, hp: 30 }, visible],
    }),
  );
  expect(state?.type).toBe('state');
  if (state?.type !== 'state') return;
  expect(state.tanks).toEqual([hidden, visible]);
  expect(
    readLiveMessage(JSON.stringify({ ...frame(2), tanks: [{ ...hidden, visible: true }, visible] })),
  ).toBeUndefined();
  expect(readLiveMessage(JSON.stringify({ ...frame(3), tanks: [visible, visible] }))).toBeUndefined();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('autentica, envia a entrada, reconecta com ingresso novo e para ao fechar a partida', async () => {
  vi.useFakeTimers();
  const sockets: TestSocket[] = [];
  class TestSocket {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    onopen?: () => void;
    onclose?: () => void;
    onmessage?: (message: { data: string }) => void;
    send = vi.fn();
    constructor() {
      sockets.push(this);
    }
    push(message: object) {
      this.onmessage?.({ data: JSON.stringify(message) });
    }
    close() {
      this.readyState = 3;
      this.onclose?.();
    }
  }

  let grants = 0;
  const fetch = vi.fn((path: string) =>
    Promise.resolve({
      ok: true,
      json: async () =>
        path.endsWith('/csrf')
          ? { headerName: 'X-CSRF', token: 'csrf' }
          : { url: 'wss://api.example/ws/tank-arena', token: 'grant-' + ++grants },
    }),
  );
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { hostname: 'play.example' });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('WebSocket', TestSocket);

  const update = vi.fn();
  const status = vi.fn();
  const client = followMatch({ matchId: 'match', playerId: '1', ticket: 'game' }, update, status);
  await vi.advanceTimersByTimeAsync(0);
  const first = sockets[0];
  expect(fetch).toHaveBeenCalledWith(
    '/api/tank-arena/game/match/socket-ticket',
    expect.objectContaining({
      method: 'POST',
      headers: { 'X-Game-Ticket': 'game', 'X-CSRF': 'csrf' },
    }),
  );
  first.onopen?.();
  const move = { dx: 1, dz: 0, aim: 2, fire: false };
  client.send(move);
  expect(first.send.mock.calls).toEqual([['grant-1']]);
  first.push(frame(5));
  first.push(frame(4));
  client.send(move);
  expect(update).toHaveBeenCalledTimes(1);
  expect(first.send).toHaveBeenLastCalledWith(JSON.stringify({ seq: 1, ...move }));
  first.close();
  expect(status).toHaveBeenLastCalledWith('reconnecting');

  await vi.advanceTimersByTimeAsync(500);
  const second = sockets[1];
  second.onopen?.();
  expect(second.send).toHaveBeenCalledWith('grant-2');
  second.push(frame(8));
  expect(update).toHaveBeenLastCalledWith(frame(8));
  client.send(move);
  expect(second.send).toHaveBeenLastCalledWith(JSON.stringify({ seq: 2, ...move }));
  second.push({ type: 'closed' });
  expect(status).toHaveBeenLastCalledWith('closed');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(sockets).toHaveLength(2);
});

it('accepts the four server maps, defaults legacy frames to Serraria and rejects unknown maps', () => {
  for (const field of [0, 1, 2, 3, undefined]) {
    const state = readLiveMessage(JSON.stringify({ ...frame(0), field }));
    expect(state?.type === 'state' && state.field).toBe(field ?? 0);
  }
  for (const field of [-1, 4, 1.5, '0'])
    expect(readLiveMessage(JSON.stringify({ ...frame(0), field }))).toBeUndefined();
});
