import type { Context } from './bridge';
import { readLiveMessage, type LiveState } from './live-state';
import type { Input } from './sim';

type Status = 'reconnecting' | 'unavailable' | 'closed';

class Unavailable extends Error {}

async function socketGrant({ matchId, ticket }: Context, signal: AbortSignal) {
  const path = '/api/tank-arena/game/' + encodeURIComponent(matchId) + '/socket-ticket';
  for (let attempt = 0; attempt < 2; attempt++) {
    const csrf = await fetch('/api/auth/csrf', { cache: 'no-store', signal });
    if (csrf.status === 401 || csrf.status === 403) throw new Unavailable();
    if (!csrf.ok) throw new Error('CSRF indisponível');
    const { headerName, token } = await csrf.json();
    const result = await fetch(path, {
      method: 'POST',
      headers: { 'X-Game-Ticket': ticket, [headerName]: token },
      cache: 'no-store',
      signal,
    });
    if (result.status === 403 && attempt === 0) continue;
    if ([401, 403, 404, 409, 410].includes(result.status)) throw new Unavailable();
    if (!result.ok) throw new Error('Ingresso indisponível');
    return result.json();
  }
  throw new Unavailable();
}

export function followMatch(
  context: Context,
  update: (state: LiveState) => void,
  status: (status: Status) => void,
) {
  const lifetime = new AbortController();
  let socket: WebSocket | undefined;
  let retry: number | undefined;
  let deadline: number | undefined;
  let attempts = 0;
  let tick = -1;
  // Keep the sequence increasing through reconnects, including when the server retained our last input.
  let seq = 0;
  function stop() {
    lifetime.abort();
    window.clearTimeout(retry);
    window.clearTimeout(deadline);
    socket?.close();
    socket = undefined;
  }
  function reconnect() {
    window.clearTimeout(deadline);
    socket = undefined;
    tick = -1;
    if (lifetime.signal.aborted) return;
    status('reconnecting');
    retry = window.setTimeout(connect, 500 * 2 ** Math.min(attempts++, 3));
  }
  async function connect() {
    try {
      const request = AbortSignal.any([lifetime.signal, AbortSignal.timeout(7_000)]);
      const { url, token } = await socketGrant(context, request);
      if (lifetime.signal.aborted) return;
      const endpoint = new URL(url);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      if (
        typeof token !== 'string' ||
        !token ||
        endpoint.username ||
        endpoint.password ||
        endpoint.hash ||
        (endpoint.protocol !== 'wss:' && !(local && endpoint.protocol === 'ws:'))
      )
        throw new Unavailable();
      const ws = (socket = new WebSocket(endpoint));
      deadline = window.setTimeout(() => ws.close(), 7_000);
      ws.onopen = () => ws.send(token);
      ws.onerror = () => ws.close();
      ws.onclose = reconnect;
      ws.onmessage = ({ data }) => {
        if (lifetime.signal.aborted) return;
        const message = readLiveMessage(data);
        if (message?.type === 'closed') {
          stop();
          status('closed');
        } else if (message?.type === 'state' && message.tick > tick) {
          tick = message.tick;
          attempts = 0;
          window.clearTimeout(deadline);
          deadline = window.setTimeout(() => ws.close(), 5_000);
          update(message);
        }
      };
    } catch (error) {
      if (lifetime.signal.aborted) return;
      if (error instanceof Unavailable) {
        stop();
        status('unavailable');
      } else reconnect();
    }
  }
  function send(input: Input) {
    if (tick >= 0 && socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 4096) {
      socket.send(JSON.stringify({ seq: ++seq, ...input }));
    }
  }
  void connect();
  return { send, stop };
}
