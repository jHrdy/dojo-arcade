export interface PointerPoint {
  x: number;
  y: number;
  age: number;
}

export class InputManager {
  private readonly down = new Set<string>();
  private readonly justPressed = new Set<string>();
  private readonly virtualDown = new Set<string>();
  private readonly virtualJustPressed = new Set<string>();
  private readonly cleanupFns: Array<() => void> = [];

  pointerX = 0;
  pointerY = 0;
  prevPointerX = 0;
  prevPointerY = 0;
  pointerDown = false;
  pointerJustDown = false;
  trail: PointerPoint[] = [];
  analogX = 0;
  analogY = 0;

  constructor(
    toLogical?: (clientX: number, clientY: number) => { x: number; y: number },
    pointerTarget?: HTMLElement
  ) {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!this.down.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.down.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.down.delete(e.code);
    };

    const onBlur = () => {
      this.down.clear();
      this.justPressed.clear();
      this.virtualDown.clear();
      this.virtualJustPressed.clear();
      this.pointerDown = false;
      this.analogX = 0;
      this.analogY = 0;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.cleanupFns.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    });

    if (pointerTarget && toLogical) {
      const updatePos = (e: PointerEvent) => {
        const pt = toLogical(e.clientX, e.clientY);
        this.pointerX = pt.x;
        this.pointerY = pt.y;
      };

      const onDown = (e: PointerEvent) => {
        updatePos(e);
        this.prevPointerX = this.pointerX;
        this.prevPointerY = this.pointerY;
        this.pointerDown = true;
        this.pointerJustDown = true;
        this.trail = [{ x: this.pointerX, y: this.pointerY, age: 0 }];
      };

      const onMove = (e: PointerEvent) => {
        updatePos(e);
        if (this.pointerDown) {
          this.trail.push({ x: this.pointerX, y: this.pointerY, age: 0 });
          if (this.trail.length > 18) this.trail.shift();
        }
      };

      const onUp = () => {
        this.pointerDown = false;
      };

      pointerTarget.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      this.cleanupFns.push(() => {
        pointerTarget.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      });
    }
  }

  setAnalog(x: number, y: number): void {
    this.analogX = Math.max(-1, Math.min(1, x));
    this.analogY = Math.max(-1, Math.min(1, y));
  }

  setVirtualKey(code: string, pressed: boolean): void {
    if (pressed) {
      if (!this.virtualDown.has(code)) {
        this.virtualJustPressed.add(code);
      }
      this.virtualDown.add(code);
    } else {
      this.virtualDown.delete(code);
    }
  }

  isDown(code: string): boolean {
    return this.down.has(code) || this.virtualDown.has(code);
  }

  isAnyDown(codes: readonly string[]): boolean {
    return codes.some((c) => this.isDown(c));
  }

  wasPressed(code: string): boolean {
    return this.justPressed.has(code) || this.virtualJustPressed.has(code);
  }

  wasAnyPressed(codes: readonly string[]): boolean {
    return codes.some((c) => this.wasPressed(c));
  }

  endFrame(dt: number): void {
    this.justPressed.clear();
    this.virtualJustPressed.clear();
    this.pointerJustDown = false;
    this.prevPointerX = this.pointerX;
    this.prevPointerY = this.pointerY;

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const p = this.trail[i]!;
      p.age += dt;
      if (p.age > 0.14) {
        this.trail.splice(i, 1);
      }
    }
  }

  destroy(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns.length = 0;
  }
}
