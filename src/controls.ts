export function controls(
  canvas: HTMLCanvasElement,
  aim: (x: number, y: number) => number,
  active: () => boolean,
  canFire: () => boolean,
  togglePause: () => void,
  onBlur: () => void,
) {
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  const keys = new Set<string>();
  const pointers = new Map<number, { move: boolean; x: number; y: number; pad: HTMLElement }>();
  let pointer: { x: number; y: number } | undefined;
  let trigger = false;
  let mouseHeld = false;
  const bindings = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'KeyP',
  ]);
  const input = { dx: 0, dz: 0, aim: 0, fire: false };

  function clear() {
    pointer = undefined;
    keys.clear();
    mouseHeld = false;
    trigger = false;
    input.dx = input.dz = 0;
    input.fire = false;
    for (const { pad } of pointers.values()) pad.remove();
    pointers.clear();
  }

  function interrupt() {
    clear();
    onBlur();
  }
  window.addEventListener('blur', interrupt, options);
  window.addEventListener('pagehide', clear, options);
  document.addEventListener('fullscreenchange', clear, options);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) interrupt();
    },
    options,
  );

  // Browser menus can consume keyup and pointerup while the game still has focus.
  for (const type of ['contextmenu', 'auxclick'] as const) {
    canvas.addEventListener(type, (event) => event.preventDefault(), options);
  }
  canvas.addEventListener(
    'mousedown',
    (event) => {
      if (event.button !== 0) event.preventDefault();
    },
    options,
  );

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.metaKey || event.altKey || event.ctrlKey || event.code === 'Escape' || event.code === 'Tab') {
        clear();
        return;
      }
      if (!bindings.has(event.code) || document.hidden) return;
      if (event.code === 'KeyP') {
        if (!event.repeat) togglePause();
        return;
      }
      if (
        !active() ||
        (event.target instanceof Element &&
          event.target.closest('button, summary, input, textarea, select, [contenteditable]'))
      )
        return;
      event.preventDefault();
      // Repeated keydowns after a pause or focus change must not restart movement.
      if (event.repeat) return;
      keys.add(event.code);
      if (event.code === 'Space' && canFire()) trigger = true;
    },
    options,
  );
  window.addEventListener('keyup', (event) => keys.delete(event.code), { ...options, capture: true });

  function mouseDown(event: PointerEvent) {
    canvas.setPointerCapture(event.pointerId);
    pointer = { x: event.clientX, y: event.clientY };
    mouseHeld = true;
    if (canFire()) trigger = true;
  }
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (!active() || event.button !== 0) return;
      if (event.pointerType === 'mouse') return mouseDown(event);
      const move = event.clientX < innerWidth / 2;
      if ([...pointers.values()].some((touch) => touch.move === move)) return;
      canvas.setPointerCapture(event.pointerId);
      const pad = document.createElement('div');
      pad.className = 'pad';
      pad.style.left = event.clientX + 'px';
      pad.style.top = event.clientY + 'px';
      document.body.append(pad);
      pointers.set(event.pointerId, {
        move,
        x: event.clientX,
        y: event.clientY,
        pad,
      });
    },
    options,
  );
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (!active()) return;
      if (event.pointerType === 'mouse') {
        // With another button held, primary press/release arrives as pointermove.
        if (!(event.buttons & 1)) mouseHeld = false;
        else if (event.button === 0 && !mouseHeld) mouseDown(event);
        pointer = { x: event.clientX, y: event.clientY };
        return;
      }
      const touch = pointers.get(event.pointerId);
      if (!touch) return;
      const x = event.clientX - touch.x,
        z = event.clientY - touch.y,
        radius = Math.hypot(x, z),
        scale = 1 / Math.max(36, radius);
      touch.pad.style.setProperty('--x', 36 * x * scale + 'px');
      touch.pad.style.setProperty('--y', 36 * z * scale + 'px');
      if (touch.move) {
        input.dx = x * scale;
        input.dz = z * scale;
      } else {
        pointer = undefined;
        const fire = radius > 9;
        if (fire && !input.fire && canFire()) trigger = true;
        input.fire = fire;
        if (fire) input.aim = Math.atan2(x, z);
      }
    },
    options,
  );
  function release(event: PointerEvent) {
    const touch = pointers.get(event.pointerId);
    if (touch?.move) input.dx = input.dz = 0;
    else if (touch) input.fire = false;
    else if (event.pointerType === 'mouse') mouseHeld = false;
    if (event.type === 'pointercancel') trigger = false;
    touch?.pad.remove();
    pointers.delete(event.pointerId);
  }
  canvas.addEventListener('lostpointercapture', release, options);
  window.addEventListener('pointerup', release, { ...options, capture: true });
  window.addEventListener('pointercancel', release, { ...options, capture: true });
  const axis = (first: string, second: string) => Number(keys.has(first) || keys.has(second));
  return {
    clear,
    dispose() {
      clear();
      lifetime.abort();
    },
    setAim(angle: number) {
      input.aim = angle;
    },
    read() {
      const dx = axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft');
      const dz = axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp');
      if (pointer) input.aim = aim(pointer.x, pointer.y);
      const fire = trigger || mouseHeld || input.fire || keys.has('Space');
      trigger = false;
      return { dx: dx || input.dx, dz: dz || input.dz, aim: input.aim, fire };
    },
  };
}
