import { describe, expect, it } from 'vitest';
import { createDefaultSave, getDailyKey, hasDailyRewardLeft, loadSaveData } from '../src/config/progression';
import {
  abandonMatch,
  askAbandonMatch,
  autoPauseMatch,
  beginWaveCombat,
  closeBattleModal,
  concludeMatch,
  createRuntimeState,
  DEFAULT_RULES,
  endRewardAd,
  mergeOrSwapTowers,
  openBattleModal,
  reviveCityGateByAd,
  startNewMatch,
  updateSimulation,
  watchRewardAd,
} from '../src/core/engine';
import { computeLayoutMetrics, createEmptyLayout, MIN_TOUCH_SIZE, pickHitTarget } from '../src/core/layout';
import { RuntimeState, TowerInstance } from '../src/core/state';
import { wrapText } from '../src/render/text';
import { TowerId } from '../src/types';

const STEP = 1 / 30;

function createLayout(width = 390, height = 844) {
  const L = createEmptyLayout();
  const canvas = { clientWidth: width, clientHeight: height, style: {}, width: 0, height: 0 };
  computeLayoutMetrics(canvas as unknown as HTMLCanvasElement, L);
  return L;
}

function createMatch() {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  // The tutorial has its own tests (feel.test.ts)
  state.save = { ...createDefaultSave(), guideDone: true };
  startNewMatch(state, L);
  return { L, state };
}

function tower(id: TowerId, slotIndex: number, star = 1): TowerInstance {
  return {
    uid: 9000 + slotIndex,
    slotIndex,
    id,
    star,
    investedGold: 10,
    cooldown: 0,
    shotCount: 0,
    recoil: 0,
    muzzleFlash: 0,
    fireAngle: 0,
  };
}

function setHost(game: Record<string, unknown> | undefined) {
  (globalThis as unknown as Record<string, unknown>).window = game ? { GAME: game } : undefined;
}

/** Leaves one enemy right in front of a nearly destroyed gate on the final wave. */
function putLastEnemyAtGate(state: RuntimeState, L: ReturnType<typeof createLayout>) {
  beginWaveCombat(state, false, L);
  for (let i = 0; i < 300 && state.enemies.length === 0; i++) updateSimulation(state, STEP, L);
  const enemy = state.enemies[0];
  enemy.lane = 2;
  enemy.x = L.laneCenters[2];
  enemy.y = L.gateY - 7;
  state.enemies = [enemy];
  state.spawnQueue = [];
  state.hero.lane = 0;
  state.wave = state.rules.maxWaves;
  state.gateHp = 1;
}

describe('Combat exploits', () => {
  it('swapping barracks never exceeds two soldiers per barracks', () => {
    const { L, state } = createMatch();
    state.prepTimer = 1e9;
    state.towers[1] = tower('barracks', 1, 3);
    state.towers[2] = tower('barracks', 2, 2);
    state.towers[5] = tower('arrow', 5);
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) updateSimulation(state, STEP, L);
    };
    run(12);
    expect(state.soldiers.length).toBe(4);
    for (let i = 0; i < 6; i++) {
      mergeOrSwapTowers(state, 1, 2, L);
      run(6);
      mergeOrSwapTowers(state, 2, 5, L);
      run(6);
      for (const slot of L.towerSlots) {
        const owned = state.soldiers.filter((s) => s.towerSlotIndex === slot.index).length;
        const cap = state.towers[slot.index]?.id === 'barracks' ? 2 : 0;
        expect(owned).toBeLessThanOrEqual(cap);
      }
    }
  });

  it('losing the gate to the last enemy offers a revive instead of a win', () => {
    const { L, state } = createMatch();
    putLastEnemyAtGate(state, L);
    for (let i = 0; i < 90 && state.battleModal === 'none' && state.phase === 'playing'; i++) {
      updateSimulation(state, STEP, L);
    }
    expect(state.gateHp).toBeLessThanOrEqual(0);
    expect(state.phase).toBe('playing');
    expect(state.battleModal).toBe('revive');

    // Reviving with no enemy left finishes the match normally
    setHost(undefined);
    reviveCityGateByAd(state, L);
    expect(state.gateHp).toBeGreaterThan(0);
    for (let i = 0; i < 90 && state.phase === 'playing'; i++) updateSimulation(state, STEP, L);
    expect(state.phase).toBe('won');
  });

  it('losing the gate again after the revive is a defeat', () => {
    const { L, state } = createMatch();
    state.reviveUsed = true;
    putLastEnemyAtGate(state, L);
    for (let i = 0; i < 90 && state.phase === 'playing'; i++) updateSimulation(state, STEP, L);
    expect(state.phase).toBe('lost');
  });
});

describe('Leaving a match', () => {
  it('pays the merit earned so far and nothing on the first wave', () => {
    const first = createMatch().state;
    const before = first.save.merit;
    expect(abandonMatch(first)).toBe(0);
    expect(first.save.merit).toBe(before);
    expect(first.phase).toBe('title');

    const later = createMatch().state;
    later.wave = 8;
    const paid = abandonMatch(later);
    expect(paid).toBeGreaterThan(0);
    expect(later.save.merit).toBe(before + paid);

    // Leaving early never pays more than losing on the same wave
    const lost = createMatch().state;
    lost.wave = 8;
    concludeMatch(lost, false);
    expect(paid).toBeLessThanOrEqual(lost.save.merit - before);
  });

  it('needs the pause menu and a second confirmation', () => {
    const { state } = createMatch();
    expect(askAbandonMatch(state, 'confirm_quit')).toBe(false);
    expect(openBattleModal(state, 'pause')).toBe(true);
    expect(askAbandonMatch(state, 'confirm_quit')).toBe(true);
    expect(closeBattleModal(state)).toBe(true);
    expect(state.battleModal).toBe('pause');
  });
});

describe('Windows and pausing', () => {
  it('pausing or closing never discards a card, promotion or revive choice', () => {
    for (const modal of ['levelup', 'promotion', 'revive'] as const) {
      const { state } = createMatch();
      state.battleModal = modal;
      expect(openBattleModal(state, 'pause')).toBe(false);
      autoPauseMatch(state);
      expect(closeBattleModal(state)).toBe(false);
      expect(state.battleModal).toBe(modal);
    }
  });

  it('going to background drops the drag and pauses combat', () => {
    const { state } = createMatch();
    state.towers[1] = tower('arrow', 1);
    state.drag = { active: true, pointerId: 1, kind: 'tower', fromSlotIndex: 1, startX: 0, startY: 0, x: 9, y: 9 };
    autoPauseMatch(state);
    expect(state.drag).toBeNull();
    expect(state.battleModal).toBe('pause');
    expect(state.towers[1]?.id).toBe('arrow');
  });

  it('freezes combat during an ad and recovers from skipped, failed and lost ads', async () => {
    const { L, state } = createMatch();
    const outcomes: Array<() => unknown> = [
      () => Promise.resolve(false),
      () => Promise.reject(new Error('no ad')),
      () => {
        throw new Error('host failure');
      },
    ];
    for (const outcome of outcomes) {
      setHost({ watchRewardedAd: outcome });
      let rewarded = false;
      watchRewardAd(state, 'reroll', () => {
        rewarded = true;
      });
      await Promise.resolve();
      await Promise.resolve();
      expect(state.adStartedAt).toBeNull();
      expect(rewarded).toBe(false);
    }

    let closeAd: () => void = () => undefined;
    setHost({
      watchRewardedAd: (_slot: string, onReward: () => void) =>
        new Promise<void>((resolve) => {
          closeAd = () => {
            onReward();
            resolve();
          };
        }),
    });
    let rewards = 0;
    watchRewardAd(state, 'reroll', () => {
      rewards += 1;
    });
    const prepBefore = state.prepTimer;
    for (let i = 0; i < 60; i++) updateSimulation(state, STEP, L);
    expect(state.prepTimer).toBe(prepBefore);

    // An ad that never reports back can be dismissed; its late reward still arrives
    endRewardAd(state);
    updateSimulation(state, STEP, L);
    expect(state.prepTimer).toBeLessThan(prepBefore);
    closeAd();
    expect(rewards).toBe(1);
    setHost(undefined);
  });
});

describe('Save data', () => {
  it('daily rewards reset at midnight Beijing time', () => {
    expect(getDailyKey(Date.parse('2026-01-01T15:59:59Z'))).toBe('2026-01-01');
    expect(getDailyKey(Date.parse('2026-01-01T16:00:00Z'))).toBe('2026-01-02');

    const save = createDefaultSave();
    const now = Date.parse('2026-01-01T10:00:00Z');
    save.dailyClaims = { free: '2026-01-01', ad: '2026-01-01' };
    expect(hasDailyRewardLeft(save, now)).toBe(false);
    expect(hasDailyRewardLeft(save, now + 86400000)).toBe(true);
  });

  it('restores sound and speed, and accepts saves written before they existed', () => {
    const box = globalThis as unknown as Record<string, unknown>;
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    let stored = '';
    Object.defineProperty(box, 'localStorage', {
      value: { getItem: () => stored, setItem: () => undefined },
      configurable: true,
    });
    stored = JSON.stringify({ merit: 321 });
    expect(loadSaveData().merit).toBe(321);
    expect(loadSaveData().settings).toEqual({ musicOn: true, sfxOn: true, vibrateOn: true, speedMult: 1 });
    // This player already earned merit, so the tutorial is not forced on them
    expect(loadSaveData().guideDone).toBe(true);
    stored = JSON.stringify({ merit: 60 });
    expect(loadSaveData().guideDone).toBe(false);

    stored = JSON.stringify({ settings: { muted: true, speedMult: 2 } });
    const state = createRuntimeState({ ...DEFAULT_RULES }, createLayout());
    // The old single mute switch turns off both kinds of sound, but not vibration
    expect(state.save.settings).toEqual({ musicOn: false, sfxOn: false, vibrateOn: true, speedMult: 2 });
    expect(state.speedMult).toBe(2);

    stored = JSON.stringify({ settings: { musicOn: false, sfxOn: true, vibrateOn: false, speedMult: 1 } });
    expect(loadSaveData().settings).toEqual({ musicOn: false, sfxOn: true, vibrateOn: false, speedMult: 1 });

    if (original) Object.defineProperty(box, 'localStorage', original);
    else delete box.localStorage;
  });
});

describe('Screen layout', () => {
  it('keeps every battle control visible and separate on common screens', () => {
    const screens = [
      [320, 568],
      [360, 640],
      [375, 667],
      [390, 844],
      [430, 932],
      [768, 1024],
    ];
    for (const [width, height] of screens) {
      const L = createLayout(width, height);
      expect(L.oy + L.H * L.scale).toBeLessThanOrEqual(height + 0.01);
      expect(L.btnSummon.y + L.btnSummon.h).toBeLessThanOrEqual(L.H);
      expect(L.btnChallengeAction.y + L.btnChallengeAction.h).toBeLessThan(L.dockTop);

      const lastSlot = L.towerSlots[L.towerSlots.length - 1];
      expect(lastSlot.y + lastSlot.h).toBeLessThan(L.heroY - 18);
      expect(L.btnEarlyWave.y + L.btnEarlyWave.h).toBeLessThanOrEqual(L.towerSlots[0].y);
    }
  });

  it('accepts near misses around small buttons and prefers the closest one', () => {
    const targets = [
      { rect: { x: 0, y: 100, w: 40, h: 30 }, id: 'a' },
      { rect: { x: 44, y: 100, w: 40, h: 30 }, id: 'b' },
      { rect: { x: 0, y: 200, w: 200, h: 60 }, id: 'large' },
    ];
    expect(pickHitTarget(targets, 20, 115, 'exact')?.id).toBe('a');
    expect(pickHitTarget(targets, 20, 94, 'exact')).toBeNull();
    expect(pickHitTarget(targets, 20, 94, 'near')?.id).toBe('a');
    expect(pickHitTarget(targets, 64, 100 - (MIN_TOUCH_SIZE - 30) / 2, 'near')?.id).toBe('b');
    expect(pickHitTarget(targets, 20, 195, 'near')).toBeNull();
  });

  it('wraps long descriptions without splitting numbers or orphaning punctuation', () => {
    const measure = (s: string) => Array.from(s).reduce((w, ch) => w + (ch.charCodeAt(0) < 256 ? 6 : 12), 0);
    const text = '嘲讽聚拢三路前排，获45%最大生命护盾并震击周围，修城门6血';
    const lines = wrapText(text, 110, measure);
    expect(lines.join('')).toBe(text);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(measure(line)).toBeLessThanOrEqual(110);
      expect('，。、）'.includes(line[0])).toBe(false);
    }
    expect(lines.some((line) => line.includes('45%'))).toBe(true);
  });
});
