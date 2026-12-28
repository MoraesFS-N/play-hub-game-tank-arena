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
  const input = { dx: 0, dz: 0, aim: 0, fire: false };

  function clear() {
    pointer = undefined;
    keys.clear();
    trigger = false;
    input.dx = input.dz = 0;
    input.fire = false;
    for (const { pad } of pointers.values()) pad.remove();
    pointers.clear();
  }

  window.addEventListener('blur', onBlur, options);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) onBlur();
    },
    options,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'KeyP' && !event.repeat) togglePause();
      if (!active() || (event.target instanceof Element && event.target.closest('button, summary'))) return;
      keys.add(event.code);
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat && canFire()) trigger = true;
      }
    },
    options,
  );
  window.addEventListener('keyup', (event) => keys.delete(event.code), options);
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (!active() || event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      if (event.pointerType === 'mouse') {
        pointer = { x: event.clientX, y: event.clientY };
        input.fire = true;
        trigger = canFire();
        return;
      }
      const pad = document.createElement('div');
      pad.className = 'pad';
      pad.style.left = event.clientX + 'px';
      pad.style.top = event.clientY + 'px';
      document.body.append(pad);
      pointers.set(event.pointerId, {
        move: event.clientX < innerWidth / 2,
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
    else if (touch || event.pointerType === 'mouse') input.fire = false;
    if (event.type === 'pointercancel') trigger = false;
    touch?.pad.remove();
    pointers.delete(event.pointerId);
  }
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, release, options);
  }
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
      const fire = trigger || input.fire || keys.has('Space');
      trigger = false;
      return { dx: dx || input.dx, dz: dz || input.dz, aim: input.aim, fire };
    },
  };
}
