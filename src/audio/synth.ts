/**
 * Renders every sound of the game from code, so audio adds nothing to the package size and
 * carries no third-party license. Pure functions without any audio API: tests can run them.
 */
export const SYNTH_RATE = 22050;

const TAU = Math.PI * 2;
/** Loudest sample of a finished sound. */
const PEAK = 0.9;

function createNoise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967295) * 2 - 1;
  };
}

type Wave = 'sine' | 'triangle' | 'saw';

/** Mixes layers into one sound. Times are in seconds. */
class Mix {
  public readonly out: Float32Array;

  constructor(seconds: number) {
    this.out = new Float32Array(Math.ceil(seconds * SYNTH_RATE));
  }

  /** A note gliding from one frequency to another with an exponential decay. */
  tone(at: number, dur: number, from: number, to: number, vol: number, wave: Wave = 'sine'): this {
    const start = Math.floor(at * SYNTH_RATE);
    const n = Math.floor(dur * SYNTH_RATE);
    let phase = 0;
    for (let i = 0; i < n && start + i < this.out.length; i++) {
      const k = i / n;
      phase += (from * Math.pow(to / from, k)) / SYNTH_RATE;
      const p = phase - Math.floor(phase);
      const v =
        wave === 'sine'
          ? Math.sin(p * TAU)
          : wave === 'triangle'
            ? 1 - 4 * Math.abs(p - 0.5)
            : 2 * p - 1;
      const attack = Math.min(1, i / (0.004 * SYNTH_RATE));
      this.out[start + i] += v * vol * attack * Math.exp(-4.5 * k) * Math.min(1, (1 - k) * 8);
    }
    return this;
  }

  /** Decaying noise; cutoff 0..1 goes from a dull thump to a bright hiss. */
  noise(at: number, dur: number, vol: number, cutoff: number, seed = 7, highpass = false): this {
    const start = Math.floor(at * SYNTH_RATE);
    const n = Math.floor(dur * SYNTH_RATE);
    const rnd = createNoise(seed);
    let low = 0;
    for (let i = 0; i < n && start + i < this.out.length; i++) {
      const k = i / n;
      const white = rnd();
      low += (white - low) * cutoff;
      const v = highpass ? white - low : low;
      const attack = Math.min(1, i / (0.002 * SYNTH_RATE));
      this.out[start + i] += v * vol * attack * Math.exp(-5 * k) * Math.min(1, (1 - k) * 8);
    }
    return this;
  }

  /** Plucked string (Karplus-Strong), close to a guzheng or pipa. */
  pluck(at: number, dur: number, freq: number, vol: number, bright = 0.5, seed = 11): this {
    const start = Math.floor(at * SYNTH_RATE);
    const n = Math.floor(dur * SYNTH_RATE);
    // The loop length is a whole number of samples, which alone would be audibly out of tune:
    // use the next higher pitch and read it slightly slower
    // Blending two neighbouring samples dampens the string; less of it keeps high strings ringing
    const blend = Math.min(0.5, 110 / freq);
    const period = Math.max(2, Math.floor(SYNTH_RATE / freq + blend));
    const speed = (freq * (period - blend)) / SYNTH_RATE;
    const line = new Float32Array(period);
    const rnd = createNoise(seed + period);
    let smooth = 0;
    for (let i = 0; i < period; i++) {
      smooth += (rnd() - smooth) * (0.25 + bright * 0.7);
      line[i] = smooth;
    }
    // High strings lose energy faster per second; keep them ringing a little longer
    const damping = 0.994 + Math.min(0.0045, freq / 200000);
    let idx = 0;
    let prev = 0;
    let curr = 0;
    let pos = 1;
    for (let i = 0; i < n && start + i < this.out.length; i++) {
      if (pos >= 1) {
        pos -= 1;
        const next = (idx + 1) % period;
        prev = curr;
        curr = line[idx];
        line[idx] = (curr + (line[next] - curr) * blend) * damping;
        idx = next;
      }
      this.out[start + i] += (prev + (curr - prev) * pos) * vol * Math.min(1, ((n - i) / n) * 6);
      pos += speed;
    }
    return this;
  }

  finish(): Float32Array {
    let peak = 0;
    for (const v of this.out) peak = Math.max(peak, Math.abs(v));
    if (peak > 0) {
      const gain = PEAK / peak;
      for (let i = 0; i < this.out.length; i++) this.out[i] *= gain;
    }
    return this.out;
  }
}

export type SfxName =
  | 'tap'
  | 'summon'
  | 'merge'
  | 'shoot'
  | 'cannon'
  | 'thunder'
  | 'hit'
  | 'crit'
  | 'ult'
  | 'levelup'
  | 'promote'
  | 'craft'
  | 'drum'
  | 'order'
  | 'coin'
  | 'gateHurt'
  | 'win'
  | 'lose';

interface SfxDef {
  volume: number;
  /** Shortest time between two plays; keeps dozens of towers from becoming noise. */
  gapMs: number;
  /** Random pitch change, so frequent sounds do not feel mechanical. */
  detune: number;
  render: () => Mix;
}

/** Notes of the D pentatonic scale, the key of all jingles and of the title music. */
const D4 = 293.66;
const E4 = 329.63;
const FS4 = 369.99;
const A4 = 440;
const B4 = 493.88;
const D5 = 587.33;
const FS5 = 739.99;
const A5 = 880;
const D6 = 1174.66;

export const SFX: Record<SfxName, SfxDef> = {
  tap: {
    volume: 0.22,
    gapMs: 35,
    detune: 0.03,
    render: () => new Mix(0.09).tone(0, 0.08, 1150, 820, 1).noise(0, 0.02, 0.5, 0.6),
  },
  summon: {
    volume: 0.34,
    gapMs: 60,
    detune: 0.02,
    render: () =>
      new Mix(0.5)
        .noise(0, 0.12, 0.9, 0.12, 3)
        .tone(0, 0.14, 190, 90, 0.8)
        .pluck(0.05, 0.4, A4, 0.55)
        .pluck(0.12, 0.38, D5, 0.6),
  },
  merge: {
    volume: 0.4,
    gapMs: 60,
    detune: 0,
    render: () =>
      new Mix(0.8)
        .pluck(0, 0.5, D5, 0.6, 0.8)
        .pluck(0.07, 0.5, FS5, 0.6, 0.8)
        .pluck(0.14, 0.62, A5, 0.7, 0.8)
        .tone(0.2, 0.55, D6, D6, 0.28)
        .tone(0.2, 0.4, D6 * 2.01, D6 * 2.01, 0.1),
  },
  shoot: {
    volume: 0.13,
    gapMs: 75,
    detune: 0.08,
    render: () =>
      new Mix(0.13).noise(0, 0.1, 0.8, 0.45, 5, true).tone(0, 0.09, 620, 240, 0.5, 'triangle'),
  },
  cannon: {
    volume: 0.34,
    gapMs: 120,
    detune: 0.06,
    render: () =>
      new Mix(0.42)
        .tone(0, 0.34, 150, 42, 1)
        .noise(0, 0.3, 1.6, 0.1, 9)
        .noise(0, 0.05, 0.5, 0.7, 4),
  },
  thunder: {
    volume: 0.24,
    gapMs: 110,
    detune: 0.08,
    render: () =>
      new Mix(0.3)
        .noise(0, 0.06, 1, 0.5, 21, true)
        .noise(0.05, 0.09, 0.8, 0.4, 22, true)
        .noise(0.03, 0.26, 1.1, 0.14, 23)
        .tone(0, 0.12, 1700, 260, 0.35, 'saw'),
  },
  hit: {
    volume: 0.2,
    gapMs: 70,
    detune: 0.1,
    render: () => new Mix(0.12).noise(0, 0.08, 1.2, 0.22, 13).tone(0, 0.09, 260, 110, 0.7),
  },
  crit: {
    volume: 0.3,
    gapMs: 110,
    detune: 0.05,
    render: () =>
      new Mix(0.32)
        .noise(0, 0.05, 0.9, 0.5, 17, true)
        .tone(0, 0.12, 320, 90, 0.9)
        .tone(0.01, 0.28, 2350, 2300, 0.32)
        .tone(0.01, 0.2, 3420, 3380, 0.16),
  },
  ult: {
    volume: 0.5,
    gapMs: 200,
    detune: 0,
    render: () =>
      new Mix(1.3)
        .noise(0, 0.28, 0.7, 0.3, 31, true)
        .tone(0, 0.7, 120, 46, 1.1)
        .noise(0.02, 0.6, 1.4, 0.08, 32)
        .tone(0.05, 1.2, 196, 194, 0.4)
        .tone(0.05, 1.0, 523, 521, 0.22)
        .tone(0.05, 0.8, 1067, 1064, 0.12),
  },
  levelup: {
    volume: 0.36,
    gapMs: 80,
    detune: 0,
    render: () =>
      new Mix(0.85).pluck(0, 0.5, D4, 0.5).pluck(0.09, 0.5, FS4, 0.55).pluck(0.18, 0.65, A4, 0.65),
  },
  promote: {
    volume: 0.46,
    gapMs: 150,
    detune: 0,
    render: () =>
      new Mix(1.5)
        .tone(0, 0.4, 130, 65, 0.7)
        .pluck(0, 0.6, D4, 0.5, 0.7)
        .pluck(0.1, 0.6, A4, 0.5, 0.7)
        .pluck(0.2, 0.7, D5, 0.6, 0.8)
        .pluck(0.3, 1.1, FS5, 0.6, 0.8)
        .pluck(0.32, 1.1, A5, 0.5, 0.8)
        .noise(0.3, 1.0, 0.16, 0.5, 41, true),
  },
  craft: {
    volume: 0.36,
    gapMs: 80,
    detune: 0,
    render: () =>
      new Mix(0.75)
        .tone(0, 0.3, 1890, 1880, 0.6)
        .tone(0, 0.22, 2970, 2960, 0.35)
        .noise(0, 0.04, 0.8, 0.6, 51)
        .tone(0.2, 0.5, 2240, 2230, 0.65)
        .tone(0.2, 0.36, 3530, 3520, 0.3)
        .noise(0.2, 0.04, 0.8, 0.6, 52),
  },
  drum: {
    volume: 0.5,
    gapMs: 150,
    detune: 0,
    render: () =>
      new Mix(0.95)
        .tone(0, 0.45, 118, 62, 1)
        .noise(0, 0.05, 0.7, 0.25, 61)
        .tone(0.2, 0.45, 118, 62, 0.8)
        .noise(0.2, 0.05, 0.6, 0.25, 62)
        .tone(0.4, 0.55, 104, 50, 1.2)
        .noise(0.4, 0.06, 0.9, 0.25, 63),
  },
  order: {
    volume: 0.3,
    gapMs: 120,
    detune: 0.02,
    render: () =>
      new Mix(0.3).tone(0, 0.16, 150, 80, 0.9).noise(0, 0.03, 0.5, 0.4, 31).pluck(0.03, 0.25, A4, 0.45),
  },
  coin: {
    volume: 0.24,
    gapMs: 60,
    detune: 0.03,
    render: () => new Mix(0.3).tone(0, 0.1, A5, A5, 0.5).tone(0.06, 0.24, D6, D6, 0.55),
  },
  gateHurt: {
    volume: 0.44,
    gapMs: 180,
    detune: 0.05,
    render: () =>
      new Mix(0.45)
        .tone(0, 0.32, 170, 58, 1)
        .noise(0, 0.12, 1.2, 0.16, 71)
        .noise(0.06, 0.3, 0.7, 0.3, 72)
        .noise(0.13, 0.05, 0.6, 0.5, 73),
  },
  win: {
    volume: 0.5,
    gapMs: 500,
    detune: 0,
    render: () =>
      new Mix(2.4)
        .tone(0, 0.5, 118, 60, 0.6)
        .pluck(0, 0.7, D4, 0.5, 0.7)
        .pluck(0.16, 0.7, FS4, 0.5, 0.7)
        .pluck(0.32, 0.7, A4, 0.55, 0.7)
        .pluck(0.48, 0.8, B4, 0.55, 0.7)
        .tone(0.72, 0.6, 118, 55, 0.7)
        .pluck(0.72, 1.6, D5, 0.65, 0.8)
        .pluck(0.75, 1.6, FS5, 0.55, 0.8)
        .pluck(0.78, 1.6, A5, 0.5, 0.8)
        .noise(0.72, 1.5, 0.2, 0.5, 81, true),
  },
  lose: {
    volume: 0.42,
    gapMs: 500,
    detune: 0,
    render: () =>
      new Mix(2.1)
        .pluck(0, 0.9, B4, 0.55, 0.4)
        .pluck(0.3, 0.9, A4, 0.5, 0.4)
        .pluck(0.6, 0.9, FS4, 0.5, 0.35)
        .pluck(0.95, 1.1, E4 / 2, 0.6, 0.3)
        .tone(0.95, 0.9, 98, 41, 0.8),
  },
};

export function renderSfx(name: SfxName): Float32Array {
  return SFX[name].render().finish();
}

export type InstrumentId = 'string' | 'flute' | 'drum' | 'rim' | 'gong';

export interface InstrumentSample {
  /** Pitch of the sample; 0 for percussion, which is never transposed. */
  freq: number;
  render: () => Float32Array;
}

function renderString(freq: number, dur: number): Float32Array {
  return new Mix(dur).pluck(0, dur, freq, 1, 0.45).finish();
}

/** Bamboo flute: soft harmonics, breath noise and a vibrato that grows after the attack. */
function renderFlute(freq: number, dur: number): Float32Array {
  const n = Math.floor(dur * SYNTH_RATE);
  const out = new Float32Array(n);
  const rnd = createNoise(97);
  let phase = 0;
  let breath = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SYNTH_RATE;
    const vibrato = Math.sin(t * TAU * 5.2) * 0.005 * Math.min(1, t * 2.5);
    phase += (freq * (1 + vibrato)) / SYNTH_RATE;
    breath += (rnd() - breath) * 0.3;
    const tone =
      Math.sin(phase * TAU) + 0.32 * Math.sin(phase * TAU * 2) + 0.1 * Math.sin(phase * TAU * 3);
    const attack = 1 - Math.exp(-t * 26);
    const chiff = 0.05 + 0.3 * Math.exp(-t * 30);
    out[i] = (tone * 0.62 + breath * chiff) * attack * Math.min(1, (n - i) / (0.25 * SYNTH_RATE));
  }
  return out;
}

/** A few samples per instrument; notes in between are played by changing the speed. */
export const INSTRUMENTS: Record<InstrumentId, InstrumentSample[]> = {
  string: [110, 220, 440, 880].map((f) => ({
    freq: f,
    render: () => renderString(f, f < 200 ? 1.7 : 1.4),
  })),
  flute: [440, 880].map((f) => ({ freq: f, render: () => renderFlute(f, 2.4) })),
  drum: [
    {
      freq: 0,
      render: () => new Mix(0.5).tone(0, 0.46, 125, 58, 1).noise(0, 0.05, 0.6, 0.22, 5).finish(),
    },
  ],
  rim: [
    {
      freq: 0,
      render: () => new Mix(0.09).tone(0, 0.07, 960, 880, 1).noise(0, 0.02, 0.5, 0.6, 6).finish(),
    },
  ],
  gong: [
    {
      freq: 0,
      render: () =>
        new Mix(2.2)
          .tone(0, 2.2, 176, 172, 0.6)
          .tone(0, 1.8, 431, 428, 0.4)
          .tone(0, 1.4, 702, 699, 0.25)
          .noise(0, 1.6, 0.5, 0.5, 8, true)
          .finish(),
    },
  ],
};
