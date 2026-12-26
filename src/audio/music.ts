import { createMonoBuffer, getAudioContext } from './context';
import { NoteEvent, parseSong, SongId, SONGS } from './songs';
import { INSTRUMENTS, InstrumentId, SYNTH_RATE } from './synth';

/** Notes are handed to the audio thread this far ahead, so slow frames cause no gaps. */
const LOOKAHEAD_S = 0.4;
const FADE_S = 0.6;
/** Volume while a window is open, so the player hears that the fight is on hold. */
const DUCKED = 0.4;

interface LoadedSample {
  freq: number;
  buffer: AudioBuffer;
}
export type LoadedInstruments = Record<InstrumentId, LoadedSample[]>;

/** Starts one note; shared by the live player and by offline rendering in tests. */
export function playNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  loaded: LoadedInstruments,
  ev: NoteEvent,
  at: number,
  beatSeconds: number,
): void {
  const samples = loaded[ev.instrument];
  let best = samples[0];
  for (const s of samples) {
    if (Math.abs(Math.log(ev.freq / s.freq)) < Math.abs(Math.log(ev.freq / best.freq))) best = s;
  }
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = best.buffer;
  if (ev.freq > 0) source.playbackRate.value = ev.freq / best.freq;
  gain.gain.setValueAtTime(ev.volume, at);
  source.connect(gain);
  gain.connect(out);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start(at);
  if (ev.instrument === 'flute') {
    // Wind notes end with the breath; strings and drums ring out by themselves
    const end = at + ev.beats * beatSeconds;
    gain.gain.setValueAtTime(ev.volume, Math.max(at, end - 0.05));
    gain.gain.linearRampToValueAtTime(0, end + 0.06);
    source.stop(end + 0.08);
  }
}

interface Playback {
  id: SongId;
  out: GainNode;
  events: NoteEvent[];
  beatSeconds: number;
  loopSeconds: number;
  startAt: number;
  next: number;
  level: number;
}

class MusicPlayer {
  public enabled = true;
  private loaded: LoadedInstruments = { string: [], flute: [], drum: [], rim: [], gong: [] };
  private pending = (Object.keys(INSTRUMENTS) as InstrumentId[]).flatMap((id) =>
    INSTRUMENTS[id].map((sample) => ({ id, sample })),
  );
  private current: Playback | null = null;

  /** Call once per frame. song null means silence; ducked lowers the volume. */
  public update(song: SongId | null, ducked: boolean): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const wanted = this.enabled ? song : null;
      if (wanted && this.pending.length > 0) {
        // One instrument sample per frame keeps the first touch free of a noticeable hitch
        const { id, sample } = this.pending.shift()!;
        const buffer = createMonoBuffer(ctx, sample.render(), SYNTH_RATE);
        this.loaded[id].push({ freq: sample.freq, buffer });
        return;
      }
      if (this.current && this.current.id !== wanted) this.stop(ctx);
      if (!wanted) return;
      if (!this.current) this.start(ctx, wanted);
      this.setLevel(ctx, this.current!, ducked ? DUCKED : 1);
      this.schedule(ctx, this.current!);
    } catch {
      // ignore audio interruptions
    }
  }

  private start(ctx: AudioContext, id: SongId): void {
    const { events, beats } = parseSong(SONGS[id]);
    const beatSeconds = 60 / SONGS[id].bpm;
    const out = ctx.createGain();
    out.gain.setValueAtTime(1, ctx.currentTime);
    out.connect(ctx.destination);
    this.current = {
      id,
      out,
      events,
      beatSeconds,
      loopSeconds: beats * beatSeconds,
      startAt: ctx.currentTime + 0.1,
      next: 0,
      level: 1,
    };
  }

  private stop(ctx: AudioContext): void {
    const { out, level } = this.current!;
    this.current = null;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setValueAtTime(level, ctx.currentTime);
    out.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE_S);
    // Notes already handed over fade out on this node before it is dropped
    setTimeout(() => out.disconnect(), (FADE_S + 0.2) * 1000);
  }

  private setLevel(ctx: AudioContext, p: Playback, level: number): void {
    if (p.level === level) return;
    p.out.gain.cancelScheduledValues(ctx.currentTime);
    p.out.gain.setValueAtTime(p.level, ctx.currentTime);
    p.out.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.25);
    p.level = level;
  }

  private schedule(ctx: AudioContext, p: Playback): void {
    const now = ctx.currentTime;
    for (let guard = 0; guard < 400; guard++) {
      if (p.next >= p.events.length) {
        p.next = 0;
        p.startAt += p.loopSeconds;
      }
      const ev = p.events[p.next];
      const at = p.startAt + ev.beat * p.beatSeconds;
      if (at > now + LOOKAHEAD_S) return;
      p.next++;
      // Notes missed during a long stall are dropped instead of played all at once
      if (at >= now) playNote(ctx, p.out, this.loaded, ev, at, p.beatSeconds);
    }
  }
}

export const music = new MusicPlayer();
