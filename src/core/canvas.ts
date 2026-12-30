export const LOGICAL_WIDTH = 960;
export const LOGICAL_HEIGHT = 540;

export interface CanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  toLogical: (clientX: number, clientY: number) => { x: number; y: number };
  destroy: () => void;
}

export function createLogicalCanvas(parent: HTMLElement): CanvasHandle {
  const wrapper = document.createElement('div');
  wrapper.className = 'arcade-canvas-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'arcade-canvas';
  canvas.style.touchAction = 'none';
  wrapper.appendChild(canvas);
  parent.appendChild(wrapper);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context');
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_WIDTH * dpr);
    canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  resize();
  window.addEventListener('resize', resize);

  const toLogical = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? LOGICAL_WIDTH / rect.width : 1;
    const scaleY = rect.height > 0 ? LOGICAL_HEIGHT / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const destroy = () => {
    window.removeEventListener('resize', resize);
    wrapper.remove();
  };

  return { canvas, ctx, toLogical, destroy };
}
