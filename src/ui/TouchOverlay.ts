import type { InputManager } from '../core/input';
import type { Lang, LocalizedText } from '../core/i18n';
import { tr } from '../core/i18n';

export interface TouchButtonDef {
  label: LocalizedText;
  code: string;
  accent?: boolean;
  onHoldStart?: () => void;
  onHoldMove?: (dx: number, dy: number) => void;
  onHoldEnd?: () => void;
}

export interface TouchOverlayOptions {
  leftMode?: 'buttons' | 'dpad-lr' | 'dpad-ud' | 'joystick';
  hint?: LocalizedText;
}

export interface TouchOverlayHandle {
  element: HTMLElement;
  destroy: () => void;
}

function pulseHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // Ignore unsupported environments
  }
}

export function createTouchOverlay(
  parent: HTMLElement,
  input: InputManager,
  lang: Lang,
  leftButtons: TouchButtonDef[],
  rightButtons: TouchButtonDef[],
  options: TouchOverlayOptions = {}
): TouchOverlayHandle {
  const root = document.createElement('div');
  root.className = 'touch-controls auto-mobile';

  const cleanups: Array<() => void> = [];
  const leftMode = options.leftMode ?? 'buttons';

  const padRow = document.createElement('div');
  padRow.className = 'touch-pad-row';

  const leftCluster = document.createElement('div');
  leftCluster.className = 'touch-cluster touch-left';

  if (leftMode === 'joystick') {
    mountJoystick(leftCluster, input, cleanups);
  } else if (leftMode === 'dpad-lr') {
    mountSlideDpadLR(leftCluster, input, cleanups);
  } else if (leftMode === 'dpad-ud') {
    leftCluster.classList.add('touch-stack-ud');
    mountActionButtons(leftCluster, leftButtons, input, lang, cleanups);
  } else {
    mountActionButtons(leftCluster, leftButtons, input, lang, cleanups);
  }

  const rightCluster = document.createElement('div');
  rightCluster.className =
    rightButtons.length >= 3
      ? 'touch-cluster touch-right touch-grid-2x2'
      : 'touch-cluster touch-right';
  mountActionButtons(rightCluster, rightButtons, input, lang, cleanups);

  padRow.append(leftCluster, rightCluster);
  root.appendChild(padRow);

  if (options.hint) {
    const hintEl = document.createElement('div');
    hintEl.className = 'touch-hint';
    hintEl.textContent = tr(options.hint, lang);
    root.appendChild(hintEl);
  }

  parent.appendChild(root);

  return {
    element: root,
    destroy: () => {
      input.setAnalog(0, 0);
      for (const fn of cleanups) fn();
      root.remove();
    }
  };
}

function mountSlideDpadLR(
  cluster: HTMLElement,
  input: InputManager,
  cleanups: Array<() => void>
): void {
  const pad = document.createElement('div');
  pad.className = 'touch-dpad-lr';

  const leftZone = document.createElement('div');
  leftZone.className = 'touch-dpad-half';
  leftZone.textContent = '◀';

  const rightZone = document.createElement('div');
  rightZone.className = 'touch-dpad-half';
  rightZone.textContent = '▶';

  pad.append(leftZone, rightZone);
  cluster.appendChild(pad);

  let activePtr: number | null = null;
  let activeDir: -1 | 0 | 1 = 0;

  const setDir = (dir: -1 | 0 | 1) => {
    if (dir === activeDir) return;
    activeDir = dir;
    input.setVirtualKey('ArrowLeft', dir === -1);
    input.setVirtualKey('ArrowRight', dir === 1);
    leftZone.classList.toggle('pressed', dir === -1);
    rightZone.classList.toggle('pressed', dir === 1);
  };

  const updateFromEvent = (e: PointerEvent) => {
    const rect = pad.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    setDir(relX < rect.width * 0.5 ? -1 : 1);
  };

  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    if (activePtr !== null) return;
    activePtr = e.pointerId;
    try {
      pad.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pulseHaptic();
    updateFromEvent(e);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== activePtr) return;
    e.preventDefault();
    updateFromEvent(e);
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== activePtr) return;
    e.preventDefault();
    activePtr = null;
    setDir(0);
  };

  pad.addEventListener('pointerdown', onDown);
  pad.addEventListener('pointermove', onMove);
  pad.addEventListener('pointerup', onUp);
  pad.addEventListener('pointercancel', onUp);

  cleanups.push(() => {
    setDir(0);
    pad.removeEventListener('pointerdown', onDown);
    pad.removeEventListener('pointermove', onMove);
    pad.removeEventListener('pointerup', onUp);
    pad.removeEventListener('pointercancel', onUp);
  });
}

function mountJoystick(
  cluster: HTMLElement,
  input: InputManager,
  cleanups: Array<() => void>
): void {
  const base = document.createElement('div');
  base.className = 'touch-joystick-base';

  const knob = document.createElement('div');
  knob.className = 'touch-joystick-knob';
  base.appendChild(knob);
  cluster.appendChild(base);

  let activePtr: number | null = null;
  const maxRadius = 38;

  const resetStick = () => {
    knob.style.transform = 'translate(0px, 0px)';
    knob.classList.remove('active');
    input.setAnalog(0, 0);
  };

  const updateStick = (e: PointerEvent) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawDx = e.clientX - cx;
    const rawDy = e.clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(maxRadius, dist);
    const angle = Math.atan2(rawDy, rawDx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;

    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    if (dist > 6) {
      input.setAnalog(kx / maxRadius, ky / maxRadius);
    } else {
      input.setAnalog(0, 0);
    }
  };

  const onDown = (e: PointerEvent) => {
    e.preventDefault();
    if (activePtr !== null) return;
    activePtr = e.pointerId;
    try {
      base.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    knob.classList.add('active');
    pulseHaptic();
    updateStick(e);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== activePtr) return;
    e.preventDefault();
    updateStick(e);
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== activePtr) return;
    e.preventDefault();
    activePtr = null;
    resetStick();
  };

  base.addEventListener('pointerdown', onDown);
  base.addEventListener('pointermove', onMove);
  base.addEventListener('pointerup', onUp);
  base.addEventListener('pointercancel', onUp);

  cleanups.push(() => {
    resetStick();
    base.removeEventListener('pointerdown', onDown);
    base.removeEventListener('pointermove', onMove);
    base.removeEventListener('pointerup', onUp);
    base.removeEventListener('pointercancel', onUp);
  });
}

function mountActionButtons(
  cluster: HTMLElement,
  defs: TouchButtonDef[],
  input: InputManager,
  lang: Lang,
  cleanups: Array<() => void>
): void {
  for (const def of defs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-btn';
    if (def.accent) {
      btn.classList.add('accent');
    }
    btn.textContent = tr(def.label, lang);

    let activePtr: number | null = null;
    let startX = 0;
    let startY = 0;

    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      if (activePtr !== null) return;
      activePtr = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      btn.classList.add('pressed');
      pulseHaptic();
      if (def.onHoldStart) {
        def.onHoldStart();
      } else {
        input.setVirtualKey(def.code, true);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== activePtr || !def.onHoldMove) return;
      e.preventDefault();
      def.onHoldMove(e.clientX - startX, e.clientY - startY);
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== activePtr) return;
      e.preventDefault();
      activePtr = null;
      btn.classList.remove('pressed');
      if (def.onHoldEnd) {
        def.onHoldEnd();
      } else {
        input.setVirtualKey(def.code, false);
      }
    };

    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointermove', onMove);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);

    cleanups.push(() => {
      if (activePtr !== null) {
        if (def.onHoldEnd) def.onHoldEnd();
        else input.setVirtualKey(def.code, false);
      }
      btn.removeEventListener('pointerdown', onDown);
      btn.removeEventListener('pointermove', onMove);
      btn.removeEventListener('pointerup', onUp);
      btn.removeEventListener('pointercancel', onUp);
    });

    cluster.appendChild(btn);
  }
}
