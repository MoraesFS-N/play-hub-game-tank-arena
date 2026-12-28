import { afterEach, expect, it, vi } from 'vitest';
import { controls } from './controls';
import { Sim } from './sim';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => ({ style: { setProperty: vi.fn() }, remove: vi.fn() }),
    body: { append: vi.fn() },
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('innerWidth', 800);
  vi.stubGlobal('Element', class {});
  const canvas = Object.assign(new EventTarget(), { setPointerCapture: vi.fn() });
  const steering = controls(
    canvas as unknown as HTMLCanvasElement,
    () => 0,
    () => true,
    () => true,
    vi.fn(),
    vi.fn(),
  );
  function send(target: EventTarget, type: string, props = {}) {
    return target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
  }
  return { win, doc, canvas, steering, send };
}

it('solta o disparo principal mesmo com o botão direito pressionado', () => {
  const { canvas, send, steering } = setup();
  const mouse = { pointerType: 'mouse', pointerId: 1 };
  expect(send(canvas, 'contextmenu')).toBe(false);
  expect(send(canvas, 'auxclick')).toBe(false);
  send(canvas, 'pointerdown', { ...mouse, button: 2, buttons: 2 });
  expect(steering.read().fire).toBe(false);
  send(canvas, 'pointermove', { ...mouse, button: 0, buttons: 3 });
  expect(steering.read().fire).toBe(true);
  send(canvas, 'pointermove', { ...mouse, button: 0, buttons: 2 });
  expect(steering.read().fire).toBe(false);
});

it('freia até parar após soltar a tecla durante um clique', () => {
  const { win, canvas, steering, send } = setup();
  const sim = new Sim();
  send(win, 'keydown', { code: 'KeyD' });
  sim.step(0.4, steering.read());
  expect(sim.tanks[0].vx).toBeGreaterThan(0);
  send(canvas, 'contextmenu');
  send(win, 'keyup', { code: 'KeyD' });
  sim.step(0.25, steering.read());
  expect(sim.tanks[0].vx).toBe(0);
});

it('descarta teclas repetidas após perder foco e sair da tela cheia', () => {
  const { win, doc, steering, send } = setup();
  for (const reset of [
    () => send(win, 'blur'),
    () => send(doc, 'fullscreenchange'),
    () => send(win, 'keydown', { code: 'Tab' }),
  ]) {
    send(win, 'keydown', { code: 'KeyW' });
    expect(steering.read().dz).toBe(-1);
    reset();
    send(win, 'keydown', { code: 'KeyW', repeat: true });
    expect(steering.read().dz).toBe(0);
  }
});

it('cancela o movimento ao perder um toque e ignora um segundo dedo no mesmo controle', () => {
  const { win, canvas, steering, send } = setup();
  const touch = { pointerType: 'touch', pointerId: 1, button: 0, clientX: 50, clientY: 50 };
  send(canvas, 'pointerdown', touch);
  send(canvas, 'pointermove', { ...touch, clientX: 90 });
  expect(steering.read().dx).toBe(1);
  send(canvas, 'pointerdown', { ...touch, pointerId: 2 });
  send(win, 'pointercancel', touch);
  send(canvas, 'pointermove', { ...touch, pointerId: 2, clientX: 90 });
  expect(steering.read().dx).toBe(0);
});
