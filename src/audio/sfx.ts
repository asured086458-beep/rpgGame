import { createMonoBuffer, getAudioContext } from './context';
import { renderSfx, SFX, SfxName, SYNTH_RATE } from './synth';

/** Plays the 16 short effects; each one is rendered once and then kept. */
class SfxManager {
  public enabled = true;
  private buffers: Partial<Record<SfxName, AudioBuffer>> = {};
  private lastPlayAt: Partial<Record<SfxName, number>> = {};

  /** Renders one missing effect per call, so none has to be computed in the middle of a fight. */
  public warmUp(): void {
    const ctx = getAudioContext();
    if (!this.enabled || !ctx) return;
    const name = (Object.keys(SFX) as SfxName[]).find((n) => !this.buffers[n]);
    if (!name) return;
    try {
      this.buffers[name] = createMonoBuffer(ctx, renderSfx(name), SYNTH_RATE);
    } catch {
      // ignore audio interruptions
    }
  }

  public play(name: SfxName): void {
    const ctx = getAudioContext();
    if (!this.enabled || !ctx) return;
    const def = SFX[name];
    const now = Date.now();
    if (now - (this.lastPlayAt[name] || 0) < def.gapMs) return;
    this.lastPlayAt[name] = now;

    try {
      const buffer = (this.buffers[name] ||= createMonoBuffer(ctx, renderSfx(name), SYNTH_RATE));
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      if (def.detune > 0) {
        source.playbackRate.value = 1 + (Math.random() - 0.5) * 2 * def.detune;
      }
      gain.gain.value = def.volume;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(0);
    } catch {
      // ignore audio interruptions
    }
  }
}

export const sfx = new SfxManager();
