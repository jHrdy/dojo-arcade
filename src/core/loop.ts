export const FIXED_DT = 1 / 60;
const MAX_FRAME_DELTA = 0.05;

export interface LoopCallbacks {
  update: (dt: number) => void;
  render: () => void;
}

export class GameLoop {
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private paused = false;
  private hitStopMs = 0;
  private running = false;
  private readonly callbacks: LoopCallbacks;

  constructor(callbacks: LoopCallbacks) {
    this.callbacks = callbacks;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const rawDelta = Math.min((now - this.lastTime) / 1000, MAX_FRAME_DELTA);
      this.lastTime = now;

      if (!this.paused) {
        if (this.hitStopMs > 0) {
          this.hitStopMs = Math.max(0, this.hitStopMs - rawDelta * 1000);
        } else {
          this.accumulator += rawDelta;
          let steps = 0;
          while (this.accumulator >= FIXED_DT && steps < 4) {
            this.callbacks.update(FIXED_DT);
            this.accumulator -= FIXED_DT;
            steps++;
          }
        }
      }

      this.callbacks.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.lastTime = performance.now();
  }

  isPaused(): boolean {
    return this.paused;
  }

  triggerHitStop(ms: number): void {
    this.hitStopMs = Math.max(this.hitStopMs, ms);
  }
}
