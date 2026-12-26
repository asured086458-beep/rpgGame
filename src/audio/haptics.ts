export type HapticStrength = 'light' | 'medium' | 'heavy';

declare const wx: undefined | {
  vibrateShort?: (opts: { type: HapticStrength; fail?: () => void }) => unknown;
};

const BROWSER_MS: Record<HapticStrength, number> = { light: 12, medium: 25, heavy: 45 };
/** Gate hits can arrive several times a second; closer pulses would merge into one long buzz. */
const MIN_GAP_MS = 250;

class Haptics {
  public enabled = true;
  private lastAt = 0;

  public pulse(strength: HapticStrength): void {
    if (!this.enabled) return;
    const now = Date.now();
    if (now - this.lastAt < MIN_GAP_MS) return;
    this.lastAt = now;
    try {
      if (typeof wx !== 'undefined' && wx && typeof wx.vibrateShort === 'function') {
        // Devices without a vibration motor report a failure, which is fine to ignore
        wx.vibrateShort({ type: strength, fail: () => undefined });
      } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(BROWSER_MS[strength]);
      }
    } catch {
      // vibration is optional
    }
  }
}

export const haptics = new Haptics();
