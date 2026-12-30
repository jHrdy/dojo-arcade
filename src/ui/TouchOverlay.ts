import type { InputManager } from '../core/input';
import type { Lang, LocalizedText } from '../core/i18n';
import { tr } from '../core/i18n';

export interface TouchButtonDef {
  label: LocalizedText;
  code: string;
  accent?: boolean;
}

export interface TouchOverlayHandle {
  element: HTMLElement;
  destroy: () => void;
}

export function createTouchOverlay(
  parent: HTMLElement,
  input: InputManager,
  lang: Lang,
  leftButtons: TouchButtonDef[],
  rightButtons: TouchButtonDef[]
): TouchOverlayHandle {
  const root = document.createElement('div');
  root.className = 'touch-controls auto-mobile';

  const leftCluster = document.createElement('div');
  leftCluster.className = 'touch-cluster';

  const rightCluster = document.createElement('div');
  rightCluster.className = 'touch-cluster';

  const cleanups: Array<() => void> = [];

  const mountButtons = (cluster: HTMLElement, defs: TouchButtonDef[]) => {
    for (const def of defs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'touch-btn';
      if (def.accent) {
        btn.style.borderColor = 'rgba(245, 158, 11, 0.7)';
      }
      btn.textContent = tr(def.label, lang);

      const press = (e: PointerEvent) => {
        e.preventDefault();
        btn.classList.add('pressed');
        input.setVirtualKey(def.code, true);
      };
      const release = (e: PointerEvent) => {
        e.preventDefault();
        btn.classList.remove('pressed');
        input.setVirtualKey(def.code, false);
      };

      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);

      cleanups.push(() => {
        btn.removeEventListener('pointerdown', press);
        btn.removeEventListener('pointerup', release);
        btn.removeEventListener('pointercancel', release);
        btn.removeEventListener('pointerleave', release);
      });

      cluster.appendChild(btn);
    }
  };

  mountButtons(leftCluster, leftButtons);
  mountButtons(rightCluster, rightButtons);

  root.appendChild(leftCluster);
  root.appendChild(rightCluster);
  parent.appendChild(root);

  return {
    element: root,
    destroy: () => {
      for (const fn of cleanups) fn();
      root.remove();
    }
  };
}
