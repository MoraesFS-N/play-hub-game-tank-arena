import type { Tank } from './sim';
import type { Combat } from './combat';

type Reading = Pick<Combat, 'hits' | 'damage'> & Pick<Tank, 'kills' | 'hp'>;
export function signals(before: Reading | undefined, now: Reading) {
  const lost = before ? before.hp - now.hp : 0;
  const hit = before && now.hits > before.hits;
  const frag = before && now.kills > before.kills;
  const dealt = before ? now.damage - before.damage : 0;
  return {
    strike: frag ? 'Abate confirmado' : hit ? 'Alvo atingido' : '',
    damage: (hit || frag) && dealt > 0 ? dealt : 0,
    frag: !!frag,
    warning:
      lost <= 0
        ? ''
        : !now.hp
          ? 'Veículo destruído'
          : (now.hp <= 35 ? 'Blindagem crítica' : 'Impacto') + '  −' + lost + '%',
  };
}

export function instruments() {
  const find = (id: string) => document.getElementById(id)!;
  const sight = find('sight'),
    hud = find('hud'),
    speed = find('speed'),
    model = find('model');
  const marker = document.createElement('span');
  sight.append(marker);
  let previous: Reading | undefined;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function channel(node: HTMLElement) {
    let timer = 0;
    return (message: string, amount = 0) => {
      clearTimeout(timer);
      node.getAnimations().forEach((a) => a.cancel());
      node.textContent = message;
      if (!message) return;
      if (amount) {
        const value = document.createElement('b');
        value.textContent = amount + ' DANO';
        node.append(value);
      }
      if (!reduced.matches)
        node.animate(
          [
            { opacity: 0, translate: '0 6px' },
            { opacity: 1, translate: '0 0', offset: 0.09 },
            { opacity: 1, offset: 0.73 },
            { opacity: 0, translate: '0 -8px' },
          ],
          1150,
        );
      timer = window.setTimeout(() => (node.textContent = ''), 1150);
    };
  }
  const outgoing = channel(find('strike')),
    incoming = channel(find('notice'));
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    sight.style.left = e.clientX + 'px';
    sight.style.top = e.clientY + 'px';
    sight.hidden = !(e.target instanceof HTMLCanvasElement);
  });
  return (tank: Tank | undefined, duration: number, combat: Combat, name: string) => {
    if (!tank) {
      previous = undefined;
      outgoing('');
      incoming('');
      speed.textContent = '—';
      delete hud.dataset.fault;
      return;
    }
    const now = { hits: combat.hits, damage: combat.damage, kills: tank.kills, hp: tank.hp };
    const event = signals(previous, now);
    previous = now;
    if (event.strike) {
      find('strike').classList.toggle('frag', event.frag);
      outgoing(event.strike, event.damage);
      if (!sight.hidden) {
        marker.getAnimations().forEach((a) => a.cancel());
        marker.animate(
          [
            { opacity: 1, scale: reduced.matches ? 1 : 1.45 },
            { opacity: 1, scale: 1, offset: 0.28 },
            { opacity: 1, offset: 0.6 },
            { opacity: 0 },
          ],
          500,
        );
      }
    }
    if (event.warning) {
      incoming(event.warning);
      if (!reduced.matches) find('damage').animate([{ opacity: 1 }, { opacity: 0 }], 450);
    }
    const velocity = Math.round(Math.hypot(tank.vx, tank.vz) * 3.6);
    const display = tank.hp ? velocity + ' km/h' : '—';
    if (speed.textContent !== display) speed.textContent = display;
    if (model.textContent !== name) model.textContent = name;
    const fault = String(tank.hp ? combat.fault : 0);
    if (hud.dataset.fault !== fault) hud.dataset.fault = fault;
    hud.style.setProperty('--kills', Math.min(100, tank.kills * 10) + '%');
    hud.classList.toggle('shielded', tank.shield > 0 && tank.hp > 0);
    sight.style.setProperty('--loaded', Math.max(0, 1 - tank.cooldown / duration) * 360 + 'deg');
    sight.classList.toggle('busy', tank.cooldown > 0);
  };
}
