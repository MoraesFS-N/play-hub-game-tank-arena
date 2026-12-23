import { isGameManifest } from '@play-hub/game-sdk';
import { Sim } from './sim';
import { scene } from './scene';
import './style.css';

const el = (s: string) => document.querySelector<HTMLElement>(s)!;
const panel = el('main'),
  info = el('p'),
  start = document.querySelector<HTMLButtonElement>('#start')!;
async function boot() {
  const manifest = await (await fetch('./game.json')).json();
  if (!isGameManifest(manifest) || manifest.id !== 'tank-arena' || window.parent !== window) {
    info.textContent = 'Treino disponível apenas em janela independente.';
    return;
  }
  const sim = new Sim(),
    view = scene(sim),
    me = sim.tanks[0];
  const keys = new Set<string>(),
    input = { dx: 0, dz: 0, aim: me.aim, fire: false };
  let active = false,
    begun = false,
    count = 3,
    previous = 0,
    acc = 0;
  const pointers = new Map<number, { move: boolean; x: number; y: number; pad: HTMLElement }>();
  let trigger = false;
  function clear() {
    keys.clear();
    trigger = false;
    input.dx = input.dz = 0;
    input.fire = false;
    for (const p of pointers.values()) p.pad.remove();
    pointers.clear();
  }
  function pause() {
    if (!active) return;
    active = false;
    clear();
    panel.hidden = false;
    info.textContent = 'Treino pausado';
    start.textContent = 'Continuar';
  }
  start.onclick = () => {
    if (sim.done) {
      location.reload();
      return;
    }
    active = true;
    begun = true;
    panel.hidden = true;
    previous = performance.now();
  };
  el('#full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        el('#full').textContent = 'Use F11 ou gire a tela';
      }
  };
  document.onfullscreenchange = () =>
    (el('#full').textContent = document.fullscreenElement ? 'Sair da tela cheia' : '⛶ Tela cheia');
  window.onblur = pause;
  document.onvisibilitychange = () => {
    if (document.hidden) pause();
  };
  window.onkeydown = (e) => {
    if (e.code === 'KeyP' && !e.repeat && begun && !sim.done) {
      if (active) pause();
      else start.click();
    }
    if (active) keys.add(e.code);
  };
  window.onkeyup = (e) => keys.delete(e.code);
  const c = view.canvas;
  c.onpointerdown = (e) => {
    if (!active || e.button !== 0) return;
    c.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      input.aim = view.aim(e.clientX, e.clientY);
      input.fire = true;
      trigger = count <= 0;
      return;
    }
    const pad = document.createElement('div');
    pad.className = 'pad';
    pad.style.left = e.clientX + 'px';
    pad.style.top = e.clientY + 'px';
    document.body.append(pad);
    pointers.set(e.pointerId, { move: e.clientX < innerWidth / 2, x: e.clientX, y: e.clientY, pad });
  };
  c.onpointermove = (e) => {
    if (!active) return;
    if (e.pointerType === 'mouse') {
      input.aim = view.aim(e.clientX, e.clientY);
      return;
    }
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const x = e.clientX - p.x,
      z = e.clientY - p.y,
      r = Math.hypot(x, z),
      k = 1 / Math.max(36, r);
    p.pad.style.setProperty('--x', 36 * x * k + 'px');
    p.pad.style.setProperty('--y', 36 * z * k + 'px');
    if (p.move) {
      input.dx = x * k;
      input.dz = z * k;
    } else {
      input.fire = r > 9;
      if (input.fire) input.aim = Math.atan2(x, z);
    }
  };
  c.onlostpointercapture =
    c.onpointerup =
    c.onpointercancel =
      (e) => {
        const p = pointers.get(e.pointerId);
        if (p?.move) input.dx = input.dz = 0;
        else if (p || e.pointerType === 'mouse') input.fire = false;
        p?.pad.remove();
        pointers.delete(e.pointerId);
      };
  const axis = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (!active) return;
    count -= dt;
    if (count <= 0) {
      acc += dt;
      const dx = axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft'),
        dz = axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp');
      while (acc >= 1 / 60 && !sim.done) {
        sim.step(1 / 60, {
          dx: dx || input.dx,
          dz: dz || input.dz,
          fire: trigger || input.fire || keys.has('Space'),
          aim: input.aim,
        });
        trigger = false;
        view.effects();
        acc -= 1 / 60;
      }
    }
    view.render(dt);
    const time = Math.ceil(sim.remaining),
      rank = 1 + sim.tanks.filter((t) => t.kills > me.kills).length;
    el('#score').textContent =
      Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0') + '   •   ' + rank + 'º de 6';
    el('#hud').textContent =
      'Blindagem ' +
      Math.max(0, me.hp) +
      '%　 /　 ' +
      me.kills +
      ' abates　 /　 ' +
      (me.cooldown > 0 ? me.cooldown.toFixed(1) + ' s' : 'Pronto');
    el('output').textContent =
      count > 0 ? String(Math.ceil(count)) : me.respawn > 0 ? 'Retorno em ' + Math.ceil(me.respawn) : '';
    if (sim.done) {
      active = false;
      clear();
      panel.hidden = false;
      el('output').textContent = '';
      info.textContent =
        'Fim do treino · ' + rank + 'º lugar · ' + me.kills + ' abates · ' + me.deaths + ' mortes';
      start.textContent = 'Novo treino';
      start.onclick = () => location.reload();
    }
  }
  view.render(0);
  window.addEventListener('resize', () => view.render(0));
  info.textContent =
    'Todos contra todos  /  5 bots  /  5 minutos ou 10 abates\n' +
    (navigator.maxTouchPoints
      ? 'Arraste à esquerda para dirigir e à direita para mirar e atirar.'
      : 'WASD para dirigir  ·  Mouse para mirar e atirar  ·  P para pausar');
  start.disabled = false;
  requestAnimationFrame(frame);
}
void boot().catch((e) => {
  console.error(e);
  info.textContent = 'Falha ao iniciar. Confira se o WebGL está ativo.';
});
