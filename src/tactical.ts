import { classes, type Combat } from './combat';
import fields from './fields.json';
import type { Tank } from './sim';
import type { Score } from './live-state';
export const classInfo = [
  'Leve · 10 m/s · +5 dano recebido',
  'Médio · 8 m/s · padrão',
  'Pesado · 6 m/s · −5 dano recebido',
];
export function tactical() {
  const ui = document.createElement('div');
  ui.id = 'tactical';
  ui.innerHTML =
    '<div id="radar" aria-label="Radar"></div><div id="feed"></div><div id="incoming"></div><div id="tools"><span></span><button id="ammo"></button><button id="smoke"></button></div>';
  document.body.append(ui);
  const radar = ui.querySelector<HTMLElement>('#radar')!,
    feed = ui.querySelector<HTMLElement>('#feed')!,
    arrow = ui.querySelector<HTMLElement>('#incoming')!,
    ammo = ui.querySelector('button')!,
    smoke = ui.querySelectorAll('button')[1],
    fault = ui.querySelector('span')!;
  let ap = false,
    request = false,
    previous = 0,
    last = 0,
    lastHp = 0,
    field = -1;
  const dots: HTMLElement[] = [];
  const toggle = () => {
    ap = !ap;
    ammo.textContent = ap ? 'Q · Perfurante' : 'Q · Normal';
  };
  ammo.onclick = toggle;
  ammo.textContent = 'Q · Normal';
  smoke.textContent = 'E · Fumaça';
  smoke.onclick = () => (request = true);
  window.addEventListener('keydown', (e) => {
    if (e.repeat || !ui.offsetWidth || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'KeyQ') toggle();
    if (e.code === 'KeyE' && !smoke.disabled) request = true;
  });
  function action(variant: number) {
    const smoke = request;
    request = false;
    return { ap, smoke, chassis: classes[variant] };
  }
  function dot(x: number, z: number, kind: string) {
    const el = document.createElement('i');
    el.className = kind;
    radar.append(el);
    position(el, x, z);
    return el;
  }
  function position(el: HTMLElement, x: number, z: number) {
    el.style.left = 50 + x * 1.25 + '%';
    el.style.top = 50 + z * 1.25 + '%';
  }
  function update(data: Combat, tanks: (Tank | undefined)[], id: number, map: number, scores: Score[]) {
    const me = tanks[id];
    if (!me) return;
    if (field !== map) {
      field = map;
      radar.replaceChildren();
      dots.length = 0;
      for (const w of fields[map]) {
        const block = dot(w.x, w.z, 'wall');
        block.style.width = w.w * 1.25 + '%';
        block.style.height = w.d * 1.25 + '%';
      }
    }
    const now = performance.now();
    if (now - last > 90) {
      last = now;
      const list = [
        ...data.kits.map((p) => ({ ...p, kind: 'kit' })),
        ...tanks.flatMap((t) => (t?.hp ? [{ x: t.x, z: t.z, kind: t.id === id ? 'self' : 'enemy' }] : [])),
      ];
      list.forEach((p, i) => {
        const el = (dots[i] ??= dot(p.x, p.z, p.kind));
        position(el, p.x, p.z);
        el.className = p.kind;
        el.hidden = false;
      });
      dots.slice(list.length).forEach((el) => (el.hidden = true));
    }
    if (lastHp > me.hp) {
      arrow.style.transform = 'translate(-50%,-50%) rotate(' + (Math.PI - data.bearing) + 'rad)';
      arrow.animate([{ opacity: 1 }, { opacity: 0 }], 1250);
    }
    lastHp = me.hp;
    const label = (i: number) => scores.find((s) => s.id === i)?.name ?? '—';
    if (previous !== data.feed.length) {
      previous = data.feed.length;
      feed.textContent = data.feed
        .slice(-3)
        .map((k) => label(k.attacker) + '  ›  ' + label(k.victim))
        .join('\n');
      if (data.streak >= 2) feed.textContent += '\n★ Série de ' + data.streak;
      feed.animate([{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], 5000);
    }
    fault.textContent =
      me.hp && data.fault
        ? ['', 'Esteira', 'Motor', 'Torre'][data.fault] + ' · ' + Math.ceil(data.faultTime) + 's'
        : '';
    smoke.disabled = data.smokeDelay > 0 || !me.hp;
    smoke.textContent = 'E · Fumaça' + (data.smokeDelay ? ' ' + Math.ceil(data.smokeDelay) + 's' : '');
  }
  return { action, update };
}
export function report(c: Combat) {
  const accuracy = c.fired ? Math.round((100 * c.hits) / c.fired) : 0;
  return (
    '\n' +
    c.fired +
    ' disparos  ·  ' +
    c.hits +
    ' impactos  ·  ' +
    accuracy +
    '% de precisão\n' +
    c.damage +
    ' de dano  ·  Melhor série ' +
    c.best +
    (c.best >= 2 ? '  ★ ' + (c.best >= 5 ? 'Ouro' : c.best >= 3 ? 'Prata' : 'Bronze') : '')
  );
}
