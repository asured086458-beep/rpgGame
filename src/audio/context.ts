/**
 * The single audio context shared by effects and music. Browsers and WeChat only allow it to
 * start inside a touch, so unlock() is called from every press.
 */
let ctx: AudioContext | null = null;
let unavailable = false;
let inBackground = false;

function callQuietly(action: () => unknown): void {
  try {
    // WeChat returns undefined where browsers return a promise
    const pending = action() as Promise<unknown> | undefined;
    if (pending && typeof pending.catch === 'function') pending.catch(() => undefined);
  } catch {
    // audio is optional
  }
}

export function getAudioContext(): AudioContext | null {
  return ctx;
}

export function unlockAudio(): void {
  if (unavailable) return;
  if (!ctx) {
    try {
      const G = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
      const AC = (G.AudioContext || G.webkitAudioContext) as (new () => AudioContext) | undefined;
      ctx = AC ? new AC() : null;
    } catch {
      ctx = null;
    }
    if (!ctx) {
      unavailable = true;
      return;
    }
  }
  // iOS reports 'interrupted' after a phone call
  const state = ctx.state as string;
  if (!inBackground && (state === 'suspended' || state === 'interrupted')) {
    const c = ctx;
    callQuietly(() => c.resume());
  }
}

/** Silences everything while the app is in the background. */
export function setAudioBackground(hidden: boolean): void {
  inBackground = hidden;
  if (!ctx) return;
  const c = ctx;
  callQuietly(() => (hidden ? c.suspend() : c.resume()));
}

export function createMonoBuffer(
  c: BaseAudioContext,
  samples: Float32Array,
  sampleRate: number,
): AudioBuffer {
  const buffer = c.createBuffer(1, samples.length, sampleRate);
  if (typeof buffer.copyToChannel === 'function') {
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  } else {
    buffer.getChannelData(0).set(samples);
  }
  return buffer;
}
