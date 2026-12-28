import { describe, expect, it } from 'vitest';
import { parseSong, SongId, SONGS } from '../src/audio/songs';
import { INSTRUMENTS, renderSfx, SFX, SfxName, SYNTH_RATE } from '../src/audio/synth';
import { createDefaultSave } from '../src/config/progression';
import {
  addFloater,
  beginWaveCombat,
  choosePromotion,
  chooseSkillCard,
  concludeMatch,
  createRuntimeState,
  DEFAULT_RULES,
  getCurrentSummonCost,
  getHeroBuildSummary,
  mergeOrSwapTowers,
  retreatFromChallenge,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
} from '../src/core/engine';
import { addDamageNumber, formatAmount, HURT_FLASH_REST } from '../src/core/feedback';
import { endGuide, findMergePair, GUIDE_STEPS } from '../src/core/guide';
import { computeLayoutMetrics, createEmptyLayout } from '../src/core/layout';
import { EnemyUnit, RuntimeState } from '../src/core/state';
import { resolveHeroAnimPose } from '../src/render/characters';
import { describeGuide, guideBubbleRect } from '../src/render/guide';

const STEP = 1 / 30;

function createLayout(width = 390, height = 844) {
  const L = createEmptyLayout();
  const canvas = { clientWidth: width, clientHeight: height, style: {}, width: 0, height: 0 };
  computeLayoutMetrics(canvas as unknown as HTMLCanvasElement, L);
  return L;
}

function createMatch(guideDone: boolean) {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save = { ...createDefaultSave(), guideDone };
  startNewMatch(state, L);
  return { L, state };
}

/** Starts the wave and keeps a single enemy in front of the hero. */
function createDuel() {
  const { L, state } = createMatch(true);
  beginWaveCombat(state, false, L);
  for (let i = 0; i < 300 && state.enemies.length === 0; i++) updateSimulation(state, STEP, L);
  const enemy = state.enemies[0];
  Object.assign(enemy, { lane: 1, x: L.laneCenters[1], y: L.heroY - 40, hp: 1e6, maxHp: 1e6 });
  state.enemies = [enemy];
  state.spawnQueue = [];
  return { L, state, enemy };
}

describe('Hit feedback', () => {
  it('adds up rapid hits, keeps critical hits apart and never floods the screen', () => {
    const { state } = createMatch(true);
    addDamageNumber(state, 1, 100, 100, 10);
    addDamageNumber(state, 1, 100, 100, 15);
    expect(state.damageNumbers.length).toBe(1);
    expect(state.damageNumbers[0].amount).toBe(25);
    addDamageNumber(state, 1, 100, 100, 40, { crit: true });
    expect(state.damageNumbers.length).toBe(2);
    for (let i = 0; i < 200; i++) addDamageNumber(state, 100 + i, 100, 100, 5);
    expect(state.damageNumbers.length).toBeLessThanOrEqual(24);
    expect(state.damageNumbers.some((d) => d.crit)).toBe(true);
    expect(formatAmount(9999)).toBe('9999');
    expect(formatAmount(12345)).toBe('1.2万');
  });

  it('freezes combat for ultimates and boss kills, never for ordinary hits', () => {
    const { L, state, enemy } = createDuel();
    let hits = 0;
    for (let i = 0; i < 90; i++) {
      const before = enemy.hp;
      updateSimulation(state, STEP, L);
      if (enemy.hp < before) hits++;
      expect(state.hitStop).toBe(0);
    }
    expect(hits).toBeGreaterThan(1);

    state.hero.ultEnergy = state.hero.ultMax;
    expect(triggerHeroUltimate(state, L)).toBe(true);
    const frozenAt = state.elapsed;
    updateSimulation(state, STEP, L);
    expect(state.elapsed).toBe(frozenAt);
    for (let i = 0; i < 10; i++) updateSimulation(state, STEP, L);
    expect(state.elapsed).toBeGreaterThan(frozenAt);

    Object.assign(enemy, { archetype: 'boss', isBoss: true, isElite: true, hp: 1 } as Partial<EnemyUnit>);
    for (let i = 0; i < 120 && enemy.hp > 0; i++) updateSimulation(state, STEP, L);
    expect(enemy.hp).toBeLessThanOrEqual(0);
    expect(state.hitStop).toBeGreaterThan(0);
    expect(state.hitStop).toBeLessThan(0.25);
  });

  it('shows the first ultimate in full and a quick series without freezing or piling up', () => {
    const { L, state } = createDuel();
    const cast = () => {
      state.hero.ultEnergy = state.hero.ultMax;
      expect(triggerHeroUltimate(state, L)).toBe(true);
      return state.ultFx[state.ultFx.length - 1];
    };
    expect(cast().grand).toBe(true);
    for (let i = 0; i < 12; i++) {
      for (let k = 0; k < 8; k++) updateSimulation(state, STEP, L);
      expect(cast().grand).toBe(false);
      expect(state.hitStop).toBe(0);
      expect(state.ultFx.length).toBeLessThanOrEqual(4);
    }
    for (let i = 0; i < 6.5 / STEP; i++) updateSimulation(state, STEP, L);
    expect(state.ultFx.length).toBe(0);
    expect(cast().grand).toBe(true);
  });

  it('keeps one storm turning while the mage casts again, and ends it with the last strike', () => {
    const { L, state } = createDuel();
    state.hero.id = 'mage';
    state.hero.ultEnergy = state.hero.ultMax;
    triggerHeroUltimate(state, L);
    const storm = state.ultFx[0];
    for (let round = 0; round < 5; round++) {
      for (let i = 0; i < 2 / STEP; i++) updateSimulation(state, STEP, L);
      expect(state.ultFx[0]).toBe(storm);
      state.hero.ultEnergy = state.hero.ultMax;
      triggerHeroUltimate(state, L);
    }
    expect(state.arcs.some((a) => !!a.branch) || state.hero.ultActiveTimer > 0).toBe(true);
    for (let i = 0; i < 6 / STEP; i++) updateSimulation(state, STEP, L);
    expect(state.hero.ultActiveTimer).toBeLessThanOrEqual(0);
    expect(state.ultFx.length).toBe(0);
  });

  it('flashes with pauses in between, so a unit under constant fire stays visible', () => {
    const { L, state, enemy } = createDuel();
    enemy.y = L.spawnY + 60;
    state.hero.atkCooldown = 1e9;
    let flashing = 0;
    for (let i = 0; i < 120; i++) {
      enemy.poisonStacks = 0;
      state.projectiles = [];
      // One tower hit per frame, much more than a real match has
      for (const slot of [1, 2]) {
        state.towers[slot] = {
          uid: slot, slotIndex: slot, id: 'arrow', star: 1, investedGold: 10,
          cooldown: 0, shotCount: 0, recoil: 0, muzzleFlash: 0, fireAngle: 0,
        };
      }
      updateSimulation(state, STEP, L);
      for (const p of state.projectiles) Object.assign(p, { groundX: enemy.x, groundY: enemy.y });
      updateSimulation(state, STEP, L);
      if (enemy.hurtFlash > 0) flashing++;
      expect(enemy.hurtFlash).toBeGreaterThanOrEqual(HURT_FLASH_REST);
    }
    expect(flashing).toBeGreaterThan(20);
    expect(flashing).toBeLessThan(75);
  });

  it('dissolves killed enemies but not those that reached the gate', () => {
    const { L, state, enemy } = createDuel();
    enemy.hp = 1;
    for (let i = 0; i < 90 && state.enemies.includes(enemy); i++) updateSimulation(state, STEP, L);
    expect(state.corpses.length).toBe(1);
    for (let i = 0; i < 40; i++) updateSimulation(state, STEP, L);
    expect(state.corpses.length).toBe(0);

    const leak = createDuel();
    Object.assign(leak.enemy, { lane: 2, x: leak.L.laneCenters[2], y: leak.L.gateY - 7 });
    leak.state.hero.lane = 0;
    updateSimulation(leak.state, STEP, leak.L);
    updateSimulation(leak.state, STEP, leak.L);
    expect(leak.state.enemies.length).toBe(0);
    expect(leak.state.corpses.length).toBe(0);
  });
});

describe('Hero animation', () => {
  it('runs to the new lane and turns towards it', () => {
    const { L, state } = createMatch(true);
    switchHeroLane(state, 0, L);
    expect(state.hero.facing).toBe(-1);
    const frames = new Set<number>();
    for (let i = 0; i < 60; i++) {
      updateSimulation(state, 1 / 60, L);
      frames.add(resolveHeroAnimPose(state.hero, i / 60).frameIndex);
    }
    expect(state.hero.x).toBe(L.laneCenters[0]);
    expect(frames.has(1) && frames.has(2)).toBe(true);
    expect(resolveHeroAnimPose(state.hero, 0).frameIndex).toBe(0);
    expect(resolveHeroAnimPose({ recoil: 1, runTimer: 1, walkPhase: 0 }, 0).frameIndex).toBe(3);
  });
});

/** A beginner who waits a moment and then does exactly what the tutorial points at. */
function followGuide(state: RuntimeState, L: ReturnType<typeof createLayout>, reactionS: number) {
  const guide = state.guide;
  if (!guide || !guide.step || guide.stepTime < reactionS) return;
  const pair = findMergePair(state);
  if (guide.step === 'merge' && pair) mergeOrSwapTowers(state, pair[0], pair[1], L);
  else if (guide.step === 'summon' || guide.step === 'merge') {
    if (state.gold >= getCurrentSummonCost(state)) summonRandomTower(state, L);
  } else if (guide.step === 'lane') switchHeroLane(state, guide.lane, L);
  else triggerHeroUltimate(state, L);
}

function answerWindows(state: RuntimeState) {
  if (state.battleModal === 'levelup') chooseSkillCard(state, state.currentCardChoices[0]);
  if (state.battleModal === 'promotion') choosePromotion(state, 'mingwang');
}

describe('First match tutorial', () => {
  it('teaches all four actions within three waves on every run', () => {
    for (let run = 0; run < 40; run++) {
      const { L, state } = createMatch(false);
      const learned = new Set<string>();
      for (let i = 0; i < 30 * 240 && state.guide && state.wave <= 3; i++) {
        updateSimulation(state, STEP, L);
        answerWindows(state);
        if (state.guide) {
          for (const s of GUIDE_STEPS) if (state.guide.done[s]) learned.add(s);
          followGuide(state, L, 2.5);
        }
      }
      updateSimulation(state, STEP, L);
      expect(state.wave).toBeLessThanOrEqual(3);
      expect(state.save.guideDone).toBe(true);
      expect(state.guide).toBeNull();
      expect(state.gateHp).toBeGreaterThan(0);
    }
  });

  it('waits for the player before the first waves, but not forever', () => {
    const { L, state } = createMatch(false);
    for (let i = 0; i < 30 * 15; i++) updateSimulation(state, STEP, L);
    expect(state.subPhase).toBe('prep');
    for (let i = 0; i < 30 * 25; i++) updateSimulation(state, STEP, L);
    expect(state.subPhase).toBe('combat');
  });

  it('keeps the lane hint on screen when the enemy dies before the player reacts', () => {
    const { L, state } = createMatch(false);
    Object.assign(state.guide!.done, { summon: true, merge: true });
    state.wave = 2;
    beginWaveCombat(state, false, L);
    for (let i = 0; i < 300 && state.guide?.step !== 'lane'; i++) updateSimulation(state, STEP, L);
    const lane = state.guide!.lane;
    state.enemies = [];
    updateSimulation(state, STEP, L);
    expect(state.guide?.step).toBe('lane');
    expect(state.guide?.lane).toBe(lane);
    switchHeroLane(state, lane, L);
    expect(state.guide?.done.lane).toBe(true);
  });

  it('can be skipped, stays away afterwards and never appears in endless mode', () => {
    const { L, state } = createMatch(false);
    updateSimulation(state, STEP, L);
    expect(state.guide?.step).toBe('summon');
    endGuide(state);
    expect(state.guide).toBeNull();
    startNewMatch(state, L);
    expect(state.guide).toBeNull();

    state.save.guideDone = false;
    state.endlessMode = true;
    startNewMatch(state, L);
    expect(state.guide).toBeNull();
  });

  it('keeps the bubble off the battlefield and the dock', () => {
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932]]) {
      const L = createLayout(w, h);
      const { state } = createMatch(false);
      updateSimulation(state, STEP, L);
      expect(describeGuide(state, L)?.targets[0]).toEqual(L.btnSummon);
      const box = guideBubbleRect(L);
      expect(box.y).toBeGreaterThan(L.gateY);
      expect(box.y + box.h).toBeLessThan(L.btnSummon.y);
      expect(box.x + box.w).toBeLessThanOrEqual(L.W);
    }
  });
});

describe('Generated audio', () => {
  it('renders 16 effects that are audible, unclipped and end silently', () => {
    const names = Object.keys(SFX) as SfxName[];
    expect(names.length).toBe(16);
    for (const name of names) {
      const samples = renderSfx(name);
      let peak = 0;
      for (const v of samples) {
        if (!Number.isFinite(v)) throw new Error(`${name} has an invalid sample`);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.02);
      expect(samples.length / SYNTH_RATE).toBeLessThan(2.5);
    }
  });

  it('keeps every part of a song in step', () => {
    for (const id of Object.keys(SONGS) as SongId[]) {
      const song = SONGS[id];
      const { events, beats } = parseSong(song);
      for (const part of song.parts) {
        const bars = part.notes.split('|').map((b) => b.trim().split(/\s+/).filter(Boolean).length);
        expect(bars.every((n) => n === 8)).toBe(true);
        expect(bars.length * 4).toBe(beats);
      }
      expect(song.drums.replace(/[\s|]/g, '').length / 4).toBe(beats);
      for (const ev of events) {
        if (ev.freq > 0) expect(ev.freq > 45 && ev.freq < 2100).toBe(true);
      }
      expect((beats * 60) / song.bpm).toBeGreaterThan(25);
    }
  });

  it('tunes the plucked strings to the written pitch', () => {
    for (const sample of INSTRUMENTS.string) {
      const data = sample.render();
      const from = Math.floor(0.1 * SYNTH_RATE);
      const correlate = (lag: number) => {
        let sum = 0;
        for (let i = from; i < from + 6000; i++) sum += data[i] * data[i + lag];
        return sum;
      };
      // Peak of the autocorrelation near ten periods, refined between samples
      const expected = (SYNTH_RATE / sample.freq) * 10;
      let best = Math.round(expected);
      for (let lag = Math.floor(expected * 0.97); lag <= expected * 1.03; lag++) {
        if (correlate(lag) > correlate(best)) best = lag;
      }
      const [a, b, c] = [correlate(best - 1), correlate(best), correlate(best + 1)];
      const lag = best + (0.5 * (a - c)) / (a - 2 * b + c);
      const cents = 1200 * Math.log2(expected / lag);
      expect(Math.abs(cents)).toBeLessThan(5);
    }
  });
});

describe('Combat polish & feedback upgrades', () => {
  it('stacks simultaneous floaters vertically without overlap and clamps them below HUD', () => {
    const { L, state } = createMatch(true);
    addFloater(state, 100, 260, '1★石炮');
    addFloater(state, 100, 260, '升至 2★！');
    addFloater(state, 100, 260, '暴击');
    const ys = state.floaters.map((f) => f.y).sort((a, b) => a - b);
    expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(16);
    expect(ys[2] - ys[1]).toBeGreaterThanOrEqual(16);

    addFloater(state, 5, L.battleTop + 20, '边界测试');
    addDamageNumber(state, 777, 195, L.battleTop + 10, 162);
    for (let i = 0; i < 20; i++) updateSimulation(state, STEP, L);
    for (const f of state.floaters) {
      expect(f.y).toBeGreaterThanOrEqual(L.battleTop + 14);
      expect(f.x).toBeGreaterThanOrEqual(30);
      expect(f.x).toBeLessThanOrEqual(L.W - 30);
    }
    for (const d of state.damageNumbers) {
      expect(d.y).toBeGreaterThanOrEqual(L.battleTop + 14);
    }
  });

  it('triggers non-blocking wave banners for elites, season changes, boss and frenzy', () => {
    const { L, state } = createMatch(true);
    const triggerWave = (w: number, endless = false): RuntimeState['waveBanner'] => {
      state.endlessMode = endless;
      state.wave = w;
      state.subPhase = 'prep';
      state.waveBanner = null;
      beginWaveCombat(state, false, L);
      return state.waveBanner;
    };
    expect(triggerWave(5)?.kind).toBe('elite');
    expect(triggerWave(5)?.iconSlot).toBe('enemy_vanguard');
    expect(triggerWave(6)?.kind).toBe('season');
    expect(triggerWave(10)?.kind).toBe('elite');
    expect(triggerWave(10)?.iconSlot).toBe('enemy_twin');
    expect(triggerWave(11)?.kind).toBe('season');
    expect(triggerWave(15)?.kind).toBe('boss');
    expect(triggerWave(15)?.iconSlot).toBe('boss_final');
    expect(triggerWave(21, true)?.kind).toBe('frenzy');

    for (let i = 0; i < 80; i++) updateSimulation(state, STEP, L);
    expect(state.waveBanner).toBeNull();
  });

  it('raises frontline danger inside challenge duels when enemies near the gate', () => {
    const { L, state, enemy } = createDuel();
    state.wave = 3;
    state.gold = 200;
    expect(startChallengeDuel(state)).toBe(true);
    expect(state.challenge.frontlineDanger).toBe(false);

    enemy.y = L.gateY - 90;
    updateSimulation(state, STEP, L);
    expect(state.challenge.frontlineDanger).toBe(true);
    expect(state.challenge.dangerAlerted).toBe(true);

    retreatFromChallenge(state);
    expect(state.challenge.frontlineDanger).toBe(false);
    expect(state.challenge.dangerAlerted).toBe(false);
  });

  it('summarizes active build stats and records hero/tower damage in settlement', () => {
    const { L, state, enemy } = createDuel();
    state.cardStacks.cm_1 = 2;
    state.refineLevel = 2;
    const summary = getHeroBuildSummary(state);
    expect(summary.refineLevel).toBe(2);
    expect(summary.cards.some((c) => c.id === 'cm_1' && c.stacks === 2)).toBe(true);

    state.towers[1] = {
      uid: 99,
      slotIndex: 1,
      id: 'arrow',
      star: 2,
      investedGold: 20,
      cooldown: 0,
      shotCount: 0,
      recoil: 0,
      muzzleFlash: 0,
      fireAngle: 0,
    };
    enemy.y = L.towerSlots[1].cy;
    for (let i = 0; i < 60; i++) updateSimulation(state, STEP, L);
    concludeMatch(state, true);
    expect(state.settlement).not.toBeNull();
    expect((state.settlement?.heroDamage || 0) + (state.settlement?.towerDamage.arrow || 0)).toBeGreaterThan(0);
    expect(state.settlement?.towerDamage.arrow || 0).toBeGreaterThan(0);
    expect(state.settlement?.refineLevel).toBe(2);
  });
});
