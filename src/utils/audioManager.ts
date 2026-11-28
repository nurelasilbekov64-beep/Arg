class SynthAudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') {
      return null;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;

      if (!AudioCtx) {
        return null;
      }

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  private scheduleTone(
    ctx: AudioContext,
    startOffset: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ): void {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        now + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleTone(ctx, 0, 620, 840, 0.045, 'sine', 0.035);
  }

  public playSolved(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleTone(ctx, 0, 523.25, 523.25, 0.14, 'triangle', 0.055);
    this.scheduleTone(ctx, 0.075, 659.25, 659.25, 0.16, 'triangle', 0.055);
    this.scheduleTone(ctx, 0.15, 783.99, 783.99, 0.24, 'sine', 0.06);
  }

  public playError(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleTone(ctx, 0, 210, 145, 0.12, 'triangle', 0.045);
  }

  public playVictory(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleTone(ctx, 0, 440, 440, 0.16, 'triangle', 0.05);
    this.scheduleTone(ctx, 0.08, 554.37, 554.37, 0.18, 'triangle', 0.055);
    this.scheduleTone(ctx, 0.16, 659.25, 659.25, 0.2, 'sine', 0.06);
    this.scheduleTone(ctx, 0.24, 880, 880, 0.34, 'sine', 0.065);
  }
}

export const audioManager = new SynthAudioManager();
