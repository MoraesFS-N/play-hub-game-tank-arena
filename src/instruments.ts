import type { Tank } from './sim';
export function instruments() {
  const notice = document.querySelector<HTMLElement>('#notice')!,
    sight = document.querySelector<HTMLElement>('#sight')!;
  const marker = document.createElement('span');
  sight.append(marker);
  let lastHits: number | undefined;
  let hp: number | undefined,
    kills: number | undefined,
    timeout = 0;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    sight.style.left = e.clientX + 'px';
    sight.style.top = e.clientY + 'px';
    sight.hidden = !(e.target instanceof HTMLCanvasElement);
  });
  return (tank: Tank | undefined, duration = 1.5, hits = 0) => {
    if (!tank) {
      hp = kills = lastHits = undefined;
      return;
    }
    if (lastHits !== undefined && hits > lastHits && !sight.hidden) {
      marker.getAnimations().forEach((animation) => animation.cancel());
      marker.animate([{ opacity: 1 }, { opacity: 1, offset: 0.42 }, { opacity: 0 }], 260);
    }
    lastHits = hits;
    const damage = hp !== undefined && tank.hp < hp;
    const frag = kills !== undefined && tank.kills > kills;
    if (damage || frag) {
      notice.textContent = frag
        ? '＋1   ABATE CONFIRMADO'
        : !tank.hp
          ? 'VEÍCULO DESTRUÍDO'
          : tank.hp <= 35
            ? 'BLINDAGEM CRÍTICA'
            : 'IMPACTO   −' + (hp! - tank.hp) + '%';
      notice.className = frag ? 'frag' : 'hurt';
      if (damage && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        document.querySelector('#damage')!.animate([{ opacity: 1 }, { opacity: 0 }], 450);
      clearTimeout(timeout);
      timeout = window.setTimeout(() => (notice.textContent = ''), 1150);
    }
    sight.style.setProperty('--loaded', Math.max(0, 1 - tank.cooldown / duration) * 360 + 'deg');
    sight.classList.toggle('busy', tank.cooldown > 0);
    hp = tank.hp;
    kills = tank.kills;
  };
}
