import {
  readBridgeMessage,
  sendBridgeMessage,
  PROTOCOL_VERSION,
  type BridgeMessage,
} from '@play-hub/game-sdk';
export type Context = Extract<BridgeMessage, { type: 'PLATFORM_INIT' }>['payload'];

export function connect(start: (context: Context) => void) {
  const requestId = crypto.randomUUID();
  const host = window.parent;
  const send = (type: 'GAME_READY' | 'GAME_INITIALIZED' | 'GAME_EXIT_REQUESTED') =>
    sendBridgeMessage(host, location.origin, {
      protocolVersion: PROTOCOL_VERSION,
      type,
      requestId,
      payload: {},
    });
  function receive(event: MessageEvent) {
    const message = readBridgeMessage(event, location.origin, host);
    if (message?.type !== 'PLATFORM_INIT' || message.requestId !== requestId) return;
    dispose();
    start(message.payload);
    send('GAME_INITIALIZED');
  }
  function dispose() {
    window.removeEventListener('message', receive);
  }
  window.addEventListener('message', receive);
  send('GAME_READY');
  return { dispose, leave: () => send('GAME_EXIT_REQUESTED') };
}
