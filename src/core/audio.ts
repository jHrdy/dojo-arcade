export type SoundName =
  | 'slice'
  | 'sizzle'
  | 'parry'
  | 'hitLight'
  | 'hitHeavy'
  | 'bounce'
  | 'whistle'
  | 'pop'
  | 'win'
  | 'lose'
  | 'uiClick';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(muted: boolean = false) {
    this.muted = muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(name: SoundName): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (name) {
      case 'uiClick':
        this.tone(ctx, now, 620, 420, 0.05, 'triangle', 0.12);
        break;
      case 'pop':
        this.tone(ctx, now, 340, 680, 0.08, 'sine', 0.18);
        break;
      case 'bounce':
        this.tone(ctx, now, 220, 140, 0.09, 'sine', 0.22);
        break;
      case 'slice':
        this.noise(ctx, now, 0.11, 2200, 'bandpass', 0.24);
        this.tone(ctx, now, 900, 320, 0.09, 'sawtooth', 0.09);
        break;
      case 'sizzle':
        this.noise(ctx, now, 0.18, 4200, 'highpass', 0.14);
        break;
      case 'parry':
        this.tone(ctx, now, 1180, 1760, 0.18, 'triangle', 0.25);
        this.tone(ctx, now + 0.03, 1760, 2320, 0.14, 'sine', 0.16);
        break;
      case 'hitLight':
        this.noise(ctx, now, 0.08, 900, 'lowpass', 0.26);
        this.tone(ctx, now, 210, 80, 0.08, 'square', 0.14);
        break;
      case 'hitHeavy':
        this.noise(ctx, now, 0.16, 650, 'lowpass', 0.32);
        this.tone(ctx, now, 150, 45, 0.18, 'sawtooth', 0.24);
        break;
      case 'whistle':
        this.tone(ctx, now, 1850, 2150, 0.15, 'sine', 0.16);
        break;
      case 'win':
        this.tone(ctx, now, 523.25, 523.25, 0.12, 'triangle', 0.18);
        this.tone(ctx, now + 0.1, 659.25, 659.25, 0.12, 'triangle', 0.18);
        this.tone(ctx, now + 0.2, 783.99, 783.99, 0.24, 'triangle', 0.22);
        break;
      case 'lose':
        this.tone(ctx, now, 340, 260, 0.16, 'sawtooth', 0.14);
        this.tone(ctx, now + 0.14, 240, 150, 0.24, 'sawtooth', 0.14);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    start: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.01);
  }

  private noise(
    ctx: AudioContext,
    start: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number
  ): void {
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.01);
  }
}
