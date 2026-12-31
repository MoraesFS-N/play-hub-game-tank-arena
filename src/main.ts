import { liveries, savedLivery } from './livery';
import { tactical, report, classInfo } from './tactical';
import { classes, fresh } from './combat';

import { instruments } from './instruments';
import fields from './fields.json';
import { sound } from './sound';
import type { Weather } from './weather';
import { isGameManifest } from '@play-hub/game-sdk';
import { connect, type Context } from './bridge';
import { controls } from './controls';
import { followMatch } from './live';
import type { LiveState, Score } from './live-state';
import { scene, type SceneState } from './scene';
import { fieldNames, names, reloadSeconds, Sim, type Tank } from './sim';
import './style.css';

const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const panel = el('main'),
  info = el('p'),
  start = document.querySelector<HTMLButtonElement>('#start')!,
  exit = el('#leave');

async function boot() {
  const manifest = await (await fetch('./game.json')).json();
  if (!isGameManifest(manifest) || manifest.id !== 'tank-arena') throw Error('Manifesto inválido');
  const embedded = window.parent !== window;
  let context: Context | undefined;
  let leave: (() => void) | undefined;
  if (embedded) {
    el('#full').hidden = true;
    info.textContent = 'Conectando ao Play Hub…';
    context = await new Promise<Context | undefined>((resolve) => {
      const bridge = connect((payload) => {
        clearTimeout(timeout);
        resolve(payload);
      });
      leave = bridge.leave;
      const timeout = window.setTimeout(() => {
        bridge.dispose();
        resolve(undefined);
      }, 8000);
      window.addEventListener('pagehide', bridge.dispose, { once: true });
    });
    if (!context || !/^(practice|[0-5])$/.test(context.playerId)) {
      info.textContent = 'Volte ao Play Hub e abra a partida novamente.';
      return;
    }
  }

  if (context?.playerId === 'practice' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    info.textContent = 'Treino disponível apenas no ambiente local.';
    return;
  }
  const online = context?.playerId !== undefined && context.playerId !== 'practice';
  const local = online ? undefined : new Sim();
  const state: SceneState = local ?? { tanks: [], shots: [], events: [] };
  const playerId = online ? Number(context?.playerId) : 0;
  let duration = reloadSeconds;
  const instrumentsUpdate = instruments(),
    dash = tactical();
  let combat = local?.combat ?? fresh();
  const commands = () => ({ ...steering.read(), ...dash.action(variant) });
  const garage = el('#garage');
  const models = [
    'Atlas • M1',
    'Lince • 2A7',
    'Volga • T90',
    'Dragão • 99A',
    'Kestrel • Mk IV',
    'Neve • Type 10',
  ];
  let pattern = savedLivery(localStorage.getItem('tank-camo'));
  let variant = Number(localStorage.getItem('tank-paint')) || 0;
  if (!Number.isInteger(variant) || variant < 0 || variant >= models.length) variant = 0;
  const describe = () => {
    const b = garage.querySelector('b')!;
    b.textContent = models[variant];
    const sub = document.createElement('small');
    sub.textContent = classInfo[classes[variant]];
    b.append(sub);
  };
  describe();
  let field = 0;
  let view = scene(state, playerId, online, 0, undefined, variant, pattern);
  for (const surface of [view.canvas, panel] as HTMLElement[]) {
    let drag: number | undefined;
    surface.addEventListener('pointerdown', (e) => {
      if (online || begun || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button'))
        return;
      drag = e.clientX;
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      if (drag === undefined || begun || !surface.hasPointerCapture(e.pointerId)) return;
      view.rotate((e.clientX - drag) * 0.012);
      drag = e.clientX;
      view.render(0);
    });
    surface.addEventListener('lostpointercapture', () => (drag = undefined));
  }
  const picker = el('#fields');
  const fieldTitle = el('small');
  const fieldLabel = el('#field-label');
  function selectField(next: number) {
    if (field === next) return;
    view.dispose(false);
    field = next;
    if (local) {
      local.walls = fields[field];
      local.wet = field === 3;
    }
    view = scene(state, playerId, online, field, view.renderer, variant, pattern);
    fieldTitle.textContent =
      fieldNames[field].toUpperCase() + (online ? ' / MULTIPLAYER' : ' / TREINO LOCAL');
    fieldLabel.textContent = fieldNames[field];
    weather.querySelector('[data-mode=rain]')!.textContent = field === 3 ? 'Nevasca' : 'Chuva';
    if (online && context) view.setWeather(field === 3 ? 'rain' : modes[context.matchId.charCodeAt(0) % 3]);
    else
      for (const item of Array.from(weather.querySelectorAll('button')))
        item.setAttribute('aria-pressed', String(item.dataset.mode === (field === 3 ? 'rain' : 'clear')));
    view.render(0);
  }
  const audio = sound(state, playerId);
  const soundButton = el('#sound');
  soundButton.onclick = () => {
    soundButton.setAttribute('aria-pressed', String(audio.toggle()));
    soundButton.blur();
  };
  const weather = el('#weather');
  const modes: Weather[] = ['clear', 'rain', 'fog'];
  garage.hidden = false;
  garage.querySelectorAll('button').forEach(
    (button, i) =>
      (button.onclick = () => {
        if (online ? count <= 0 : begun) return;
        variant = (variant + (i ? 1 : -1) + models.length) % models.length;
        localStorage.setItem('tank-paint', String(variant));
        describe();
        view.changeModel(variant, pattern);
        view.render(0);
      }),
  );
  const swatches = document.createElement('div');
  swatches.id = 'liveries';
  swatches.setAttribute('role', 'group');
  swatches.setAttribute('aria-label', 'Camuflagem');
  const caption = document.createElement('span');
  caption.setAttribute('aria-live', 'polite');
  swatches.append(caption);
  const choices = liveries.map(({ name, colors }, index) => {
    const button = document.createElement('button');
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.background =
      index === 0
        ? 'linear-gradient(135deg,#343f39 46%,#ece7ce 47% 53%,#343f39 54%)'
        : `linear-gradient(125deg,${colors[0]} 37%,${colors[1]} 38% 68%,${colors[2]} 69%)`;
    button.onclick = () => {
      if (online ? count <= 0 : begun) return;
      pattern = index;
      localStorage.setItem('tank-camo', String(pattern));
      refreshPattern();
      view.changeModel(variant, pattern);
      view.render(0);
    };
    swatches.append(button);
    return button;
  });
  function refreshPattern() {
    caption.textContent = liveries[pattern].name;
    choices.forEach((choice, i) => choice.setAttribute('aria-pressed', String(pattern === i)));
  }
  refreshPattern();
  garage.insertBefore(swatches, garage.lastElementChild);
  if (online && context) {
    document.body.append(garage);
    view.setWeather(modes[context.matchId.charCodeAt(0) % 3]);
  } else {
    const compare = document.createElement('button');
    compare.id = 'compare';
    const label = garage.querySelector('b')!;
    label.replaceWith(compare);
    compare.append(label, 'Comparar');
    const panel = document.createElement('dialog');
    panel.id = 'comparison';
    panel.setAttribute('aria-label', 'Comparação de blindados');
    panel.innerHTML = `<h2>Blindados</h2><p>Dano recebido por impacto normal</p>
      <table><thead><tr><th>Classe</th><th>Frente</th><th>Lado</th><th>Trás</th></tr></thead>
      <tbody>${classInfo
        .map(
          (info, i) =>
            `<tr><th>${info.split(' · ').slice(0, 2).join(' · ')}<small>${models
              .filter((_, j) => classes[j] === i)
              .map((m) => m.split(' • ')[0])
              .join(
                ' / ',
              )}</small></th><td>${30 - 5 * i}</td><td>${40 - 5 * i}</td><td>${53 - 5 * i}</td></tr>`,
        )
        .join('')}</tbody></table>
      <p>Arraste o cenário para girar a câmera na garagem.</p><form method="dialog"><button>Voltar</button></form>`;
    document.body.append(panel);
    compare.onclick = () => panel.showModal();
    picker.hidden = false;
    fieldNames.forEach((name, index) => {
      const button = document.createElement('button');
      button.textContent = name;
      button.setAttribute('aria-pressed', String(index === 0));
      button.onclick = () => {
        if (begun) return;
        selectField(index);
        for (const item of Array.from(picker.querySelectorAll('button')))
          item.setAttribute('aria-pressed', String(button === item));
      };
      picker.append(button);
    });
    weather.hidden = false;
    const buttons = weather.querySelectorAll('button');
    buttons.forEach(
      (button) =>
        (button.onclick = () => {
          if (begun) return;
          buttons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
          if (local) local.wet = field === 3 || button.dataset.mode === 'rain';
          view.setWeather(button.dataset.mode as Weather);
          view.render(0);
        }),
    );
  }
  const board = document.querySelector('details')!,
    bar = document.querySelector('progress')!,
    output = el('output');
  const timer = el('#timer'),
    armor = el('#armor'),
    points = el('#points'),
    score = el('#score');
  const hud = el('#hud');
  board.open = innerWidth >= 1150;

  let active = false;
  let begun = false;
  let count = 3;
  let lastFrame = performance.now();
  let accumulated = 0;
  let received = 0;
  let snapshot: LiveState | undefined;
  let link: ReturnType<typeof followMatch> | undefined;
  let inputTimer: number | undefined;
  let frameId: number;
  let previousScores = '';
  const practiceScores = () =>
    local!.tanks.map(({ id, kills, deaths }) => ({
      id,
      kills,
      deaths,
      name: names[id],
      connected: true,
      eliminated: false,
    }));

  function updateHud(scores: Score[], me: Tank | undefined, remaining: number, winners: number[]) {
    const winnersSet = new Set(winners);
    const compare = (a: Score, b: Score) =>
      Number(winnersSet.has(b.id)) - Number(winnersSet.has(a.id)) ||
      Number(a.eliminated) - Number(b.eliminated) ||
      b.kills - a.kills;
    const rankOf = (tank: Score) => 1 + scores.filter((other) => compare(other, tank) < 0).length;
    const signature = JSON.stringify([
      scores.map(({ id, name, kills, deaths, connected, eliminated }) => [
        id,
        name,
        kills,
        deaths,
        connected,
        eliminated,
      ]),
      winners,
    ]);
    if (previousScores !== signature) {
      previousScores = signature;
      const rows = [...scores].sort(compare).map((tank) => {
        const row = document.createElement('tr');
        if (tank.id === playerId) row.className = 'mine';
        const status = tank.eliminated ? ' · eliminado' : tank.connected ? '' : ' · offline';
        for (const value of [rankOf(tank), tank.name + status, tank.kills, tank.deaths])
          row.insertCell().textContent = String(value);
        return row;
      });
      el('tbody').replaceChildren(...rows);
    }

    const ownScore = scores.find(({ id }) => id === playerId);
    if (me?.cooldown && me.cooldown > reloadSeconds) duration = 2;
    else if (!me?.cooldown) duration = reloadSeconds;
    instrumentsUpdate(me, duration, combat, models[variant]);
    dash.update(
      combat,
      local ? local.tanks.map((t) => (local.visible(t) ? t : undefined)) : state.tanks,
      playerId,
      field,
      scores,
    );
    const rank = ownScore ? rankOf(ownScore) : 0;
    const time = Math.max(0, Math.ceil(remaining));
    const clock = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    score.textContent = rank ? clock + '   •   ' + rank + 'º de ' + scores.length : clock;
    points.textContent = (ownScore?.kills ?? 0) + ' / 10';

    const tenths = Math.ceil((me?.cooldown ?? 0) * 10 - 1e-8);
    timer.textContent = !me?.hp
      ? 'Inativo'
      : tenths > 0
        ? (tenths / 10).toFixed(1).replace('.', ',') + ' s'
        : 'Pronto';
    bar.value = me?.hp ? 1 - me.cooldown / duration : 0;
    bar.classList.toggle('loading', bar.value < 0.99999);
    armor.textContent = me ? me.hp + '%' : '—';
    hud.style.setProperty('--armor', (me?.hp ?? 0) + '%');
    hud.classList.toggle('critical', !!me?.hp && me.hp <= 35);
    return { ownScore, rank };
  }

  function pause() {
    steering.clear();
    if (online) {
      if (active && count <= 0) link?.send(commands());
      return;
    }
    if (!active) return;
    audio.play(false);
    active = false;
    panel.hidden = false;
    info.textContent = 'Treino pausado';
    start.textContent = 'Continuar';
  }
  const steering = controls(
    view.canvas,
    (x, y) => view.aim(x, y),
    () => active,
    () => count <= 0,
    () => {
      if (online || !begun || local?.done) return;
      if (active) pause();
      else start.click();
    },
    pause,
  );
  if (local) steering.setAim(local.tanks[0].aim);

  function showAction(message: string, label: string, action?: () => void) {
    panel.hidden = false;
    info.textContent = message;
    start.textContent = label;
    start.disabled = !action;
    start.onclick = action ?? null;
  }
  function enter() {
    if (!begun) view.deploy();
    if (!begun || !online) audio.play(true);
    garage.hidden = !online || count <= 0;
    picker.hidden = true;
    weather.hidden = true;
    begun = true;
    board.hidden = hud.hidden = false;
    panel.hidden = true;
  }
  function exitMatch() {
    audio.play(false);
    link?.stop();
    leave?.();
  }
  if (online && context) {
    el('small').textContent = 'SERRARIA / MULTIPLAYER';
    exit.hidden = false;
    exit.onclick = exitMatch;
    showAction('Conectando à partida…', 'Voltar à sala', exitMatch);
    link = followMatch(
      context,
      (next) => {
        selectField(next.field);
        const previouslyActive = active;
        const me = next.tanks.find(({ id }) => id === playerId);
        view.beforeStep();
        state.tanks = Array.from({ length: names.length });
        for (const tank of next.tanks) {
          if (tank.visible) state.tanks[tank.id] = tank;
        }
        if (next.combat) combat = next.combat;
        state.combat = combat;
        state.remaining = next.remaining;
        state.shots = next.shots;
        state.events = next.events;
        snapshot = next;
        received = performance.now();
        view.effects();
        audio.effects();
        count = next.countdown;
        active = !next.done && !me?.eliminated && me?.connected === true;
        if (!previouslyActive && me?.visible) steering.setAim(me.aim);
        if (!active) steering.clear();
        enter();
        const { ownScore, rank } = updateHud(next.tanks, state.tanks[playerId], next.remaining, next.winners);
        const waiting = count === 3 && next.tanks.some(({ connected }) => !connected);
        output.textContent = next.done
          ? ''
          : me?.eliminated
            ? 'Eliminado'
            : waiting
              ? 'Aguardando pilotos…'
              : count > 0
                ? String(Math.ceil(count))
                : me?.visible && me.respawn > 0
                  ? 'Retorno em ' + Math.ceil(me.respawn)
                  : '';
        if (next.done && ownScore) {
          audio.play(false);
          link?.stop();
          const result = !next.winners.length
            ? 'Partida cancelada'
            : next.winners.length > 1 && next.winners.includes(playerId)
              ? 'Primeiro lugar compartilhado'
              : rank + 'º lugar';
          showAction(
            result + ' · ' + ownScore.kills + ' abates · ' + ownScore.deaths + ' mortes' + report(combat),
            'Voltar à sala',
            exitMatch,
          );
        }
      },
      (status) => {
        active = false;
        steering.clear();
        if (status === 'closed') {
          exitMatch();
          return;
        }
        state.tanks = [];
        audio.update();
        state.shots = [];
        state.events = [];
        view.effects();
        audio.effects();
        if (snapshot) updateHud(snapshot.tanks, undefined, snapshot.remaining, snapshot.winners);
        output.textContent = '';
        if (status === 'unavailable') {
          showAction('A partida foi encerrada ou o ingresso expirou.', 'Voltar à sala', exitMatch);
        } else if (!snapshot?.done) {
          showAction('Reconectando à partida…', 'Voltar à sala', exitMatch);
        }
      },
    );
    inputTimer = window.setInterval(() => {
      if (active && count <= 0 && !document.hidden) link?.send(commands());
    }, 50);
  } else {
    showAction(
      '5 adversários  •  5 minutos  •  10 abates\n' +
        (navigator.maxTouchPoints
          ? 'Arraste à esquerda para dirigir e à direita para mirar e atirar.'
          : 'WASD para dirigir · Mouse para atirar · P para pausar'),
      'Iniciar treino',
      () => {
        active = true;
        enter();
        lastFrame = performance.now();
      },
    );
  }

  el('#full').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        el('#full').textContent = 'Use F11 ou gire a tela';
      }
    }
  };
  document.onfullscreenchange = () =>
    (el('#full').textContent = document.fullscreenElement ? 'Sair da tela cheia' : '⛶ Tela cheia');

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.1, (now - lastFrame) / 1000));
    lastFrame = now;
    audio.update();
    if (online) {
      view.render(dt, Math.max(0, Math.min(1, (now - received) * 0.03)));
      return;
    }
    if (
      !begun &&
      !view.software &&
      !document.hidden &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      view.render(dt);
      return;
    }
    if (!active || !local) return;
    count -= dt;
    if (count <= 0) {
      accumulated += dt;
      while (accumulated >= 1 / 60 && !local.done) {
        view.beforeStep();
        local.step(1 / 60, commands());
        view.effects();
        audio.effects();
        accumulated -= 1 / 60;
      }
    }
    view.render(dt, Math.min(1, accumulated * 60));
    const me = local.tanks[0];
    const { rank } = updateHud(practiceScores(), me, local.remaining, []);
    output.textContent =
      count > 0 ? String(Math.ceil(count)) : me.respawn > 0 ? 'Retorno em ' + Math.ceil(me.respawn) : '';
    if (local.done) {
      audio.play(false);
      active = false;
      steering.clear();
      output.textContent = '';
      showAction(
        'Fim do treino · ' +
          rank +
          'º lugar · ' +
          me.kills +
          ' abates · ' +
          me.deaths +
          ' mortes' +
          report(combat),
        'Novo treino',
        () => location.reload(),
      );
    }
  }
  const redraw = () => view.render(0);
  redraw();
  window.addEventListener('resize', redraw);
  frameId = requestAnimationFrame(frame);
  window.addEventListener(
    'pagehide',
    () => {
      link?.stop();
      clearInterval(inputTimer);
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', redraw);
      steering.dispose();
      audio.dispose();
      view.dispose();
    },
    { once: true },
  );
}

void boot().catch(() => {
  info.textContent = 'Falha ao iniciar. Confira se o WebGL está ativo.';
});
