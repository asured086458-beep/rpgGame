/**
 * 零外部音频文件的 WebAudio 合成音效器（兼容浏览器与微信小游戏静音恢复）
 */
class SfxManager {
  private ctx: AudioContext | null = null;
  private lastPlayAt: Record<string, number> = {};
  public muted = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const G = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
      const AC = (G.AudioContext || G.webkitAudioContext) as (new () => AudioContext) | undefined;
      if (!AC) return;
      this.ctx = new AC();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
  }

  private throttle(tag: string, minGapMs: number): boolean {
    const now = Date.now();
    const prev = this.lastPlayAt[tag] || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayAt[tag] = now;
    return true;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.06,
    slideTo?: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // ignore audio context interruptions
    }
  }

  public play(name: string): void {
    if (this.muted || !this.ctx) return;
    switch (name) {
      case 'tap':
        if (!this.throttle('tap', 35)) return;
        this.tone(540, 0.055, 'triangle', 0.055, 720);
        break;
      case 'summon':
        this.tone(420, 0.08, 'triangle', 0.07, 660);
        this.tone(660, 0.1, 'sine', 0.06, 880, 0.06);
        break;
      case 'merge':
        this.tone(523, 0.08, 'triangle', 0.075);
        this.tone(659, 0.08, 'triangle', 0.075, undefined, 0.06);
        this.tone(784, 0.14, 'sine', 0.085, 1046, 0.12);
        break;
      case 'shoot':
        if (!this.throttle('shoot', 65)) return;
        this.tone(760, 0.045, 'triangle', 0.028, 380);
        break;
      case 'cannon':
        if (!this.throttle('cannon', 110)) return;
        this.tone(150, 0.16, 'sawtooth', 0.055, 58);
        break;
      case 'thunder':
        if (!this.throttle('thunder', 90)) return;
        this.tone(980, 0.09, 'sawtooth', 0.042, 260);
        break;
      case 'hit':
        if (!this.throttle('hit', 55)) return;
        this.tone(240, 0.05, 'square', 0.025, 130);
        break;
      case 'ult':
        this.tone(330, 0.12, 'sawtooth', 0.08, 660);
        this.tone(660, 0.22, 'triangle', 0.09, 990, 0.1);
        break;
      case 'levelup':
        this.tone(523, 0.09, 'sine', 0.07);
        this.tone(659, 0.09, 'sine', 0.07, undefined, 0.08);
        this.tone(784, 0.16, 'sine', 0.08, undefined, 0.16);
        break;
      case 'promote':
        this.tone(440, 0.1, 'triangle', 0.08);
        this.tone(554, 0.1, 'triangle', 0.08, undefined, 0.09);
        this.tone(659, 0.1, 'triangle', 0.08, undefined, 0.18);
        this.tone(880, 0.25, 'sine', 0.095, 1174, 0.27);
        break;
      case 'craft':
        this.tone(620, 0.07, 'square', 0.055, 920);
        this.tone(880, 0.18, 'triangle', 0.08, 1320, 0.07);
        break;
      case 'drum':
        this.tone(130, 0.18, 'triangle', 0.09, 75);
        this.tone(165, 0.22, 'triangle', 0.09, 85, 0.14);
        break;
      case 'gateHurt':
        if (!this.throttle('gateHurt', 140)) return;
        this.tone(160, 0.2, 'sawtooth', 0.08, 65);
        break;
      case 'win':
        this.tone(523, 0.12, 'triangle', 0.08);
        this.tone(659, 0.12, 'triangle', 0.08, undefined, 0.11);
        this.tone(784, 0.12, 'triangle', 0.08, undefined, 0.22);
        this.tone(1046, 0.28, 'sine', 0.09, undefined, 0.33);
        break;
      case 'lose':
        this.tone(320, 0.18, 'sawtooth', 0.07, 220);
        this.tone(220, 0.32, 'sawtooth', 0.075, 95, 0.18);
        break;
    }
  }
}

export const sfx = new SfxManager();
