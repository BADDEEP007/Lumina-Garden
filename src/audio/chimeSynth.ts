// C-Major Pentatonic Scale: C5, D5, E5, G5, A5, C6
const PENTATONIC_FREQS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5] as const;

export class ChimeSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, now, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.knee.setValueAtTime(20, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime);

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }

    return this.ctx.state === 'running';
  }

  private playTone(
    freq: number,
    options: {
      duration: number;
      volume: number;
      delay?: number;
      type?: OscillatorType;
      overtoneVolume?: number;
    }
  ): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return;
    }

    const startTime = this.ctx.currentTime + (options.delay ?? 0);
    const { duration, volume, type = 'sine', overtoneVolume = 0.08 } = options;

    const osc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const subGain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    // Subtle triangle overtone for wind-chime warmth
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(freq * 2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    subGain.gain.setValueAtTime(0.0001, startTime);
    subGain.gain.linearRampToValueAtTime(volume * overtoneVolume, startTime + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.55);

    osc.connect(gain);
    subOsc.connect(subGain);
    gain.connect(this.masterGain);
    subGain.connect(this.masterGain);

    osc.start(startTime);
    subOsc.start(startTime);
    osc.stop(startTime + duration + 0.03);
    subOsc.stop(startTime + duration + 0.03);
  }

  public playDropChime(isGolden = false): void {
    const freq =
      PENTATONIC_FREQS[Math.floor(Math.random() * PENTATONIC_FREQS.length)];

    this.playTone(freq, {
      duration: isGolden ? 1.25 : 0.9,
      volume: isGolden ? 0.22 : 0.17,
      type: 'sine',
      overtoneVolume: isGolden ? 0.2 : 0.1,
    });

    if (isGolden) {
      // Soft fifth/octave sparkle for golden drops
      this.playTone(freq * 1.5, {
        duration: 1.1,
        volume: 0.11,
        delay: 0.045,
        type: 'triangle',
        overtoneVolume: 0.06,
      });
    }
  }

  public playHarvestChord(): void {
    // Pick 3 distinct notes from the C-Major Pentatonic scale and sound them together
    const indices = new Set<number>();
    while (indices.size < 3) {
      indices.add(Math.floor(Math.random() * PENTATONIC_FREQS.length));
    }
    const chosen = Array.from(indices).sort((a, b) => a - b);

    chosen.forEach((idx, i) => {
      this.playTone(PENTATONIC_FREQS[idx], {
        duration: 1.85,
        volume: 0.16,
        delay: i * 0.025,
        type: i === 1 ? 'triangle' : 'sine',
        overtoneVolume: 0.08,
      });
    });
  }

  public playIceChime(): void {
    // Delicate crystalline double-chime for the ice cube badge
    this.playTone(1046.5, {
      duration: 0.75,
      volume: 0.14,
      type: 'sine',
      overtoneVolume: 0.18,
    });
    this.playTone(1318.51, {
      duration: 0.95,
      volume: 0.1,
      delay: 0.06,
      type: 'sine',
      overtoneVolume: 0.14,
    });
  }

  public playStartChime(): void {
    // Soft ascending welcome motif when pressing Start Game
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(freq, {
        duration: 1.35,
        volume: 0.13,
        delay: i * 0.08,
        type: 'sine',
        overtoneVolume: 0.09,
      });
    });
  }

  public playSeasonShiftChime(): void {
    // Gentle luminous arpeggio when entering a new season every 600 essence
    const notes = [587.33, 783.99, 880.0, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(freq, {
        duration: 1.6,
        volume: 0.12,
        delay: i * 0.09,
        type: i % 2 === 0 ? 'sine' : 'triangle',
        overtoneVolume: 0.08,
      });
    });
  }
}
