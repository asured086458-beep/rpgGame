import { describe, expect, it } from 'vitest';
import { HERO_ORDER } from '../src/config/heroes';
import {
  addWeeklyProgress,
  claimWeeklyGoal,
  createDefaultSave,
  getPetUpgradeCost,
  getTalentCost,
  getWeekKey,
  getWeekly,
  isWeeklyClaimable,
  loadSaveData,
  SAVE_STORAGE_KEY,
  TALENTS,
  WEEKLY_GOALS,
} from '../src/config/progression';
import { TOWER_ORDER } from '../src/config/towers';
import { getFrenzy, LAST_CALM_WAVE } from '../src/config/waves';
import {
  beginWaveCombat,
  canRefine,
  createRuntimeState,
  DEFAULT_RULES,
  getRefineCost,
  refineTowers,
  startNewMatch,
  summonRandomTower,
  updateSimulation,
} from '../src/core/engine';
import { createLayout, MatchResult, playMatch } from './support/referencePlayer';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Monday 2026-12-21 00:00 in Beijing. */
const MONDAY = Date.UTC(2026, 11, 20, 16);

function startMatch(seed = 1) {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save = createDefaultSave();
  startNewMatch(state, L, undefined, seed);
  return { state, L };
}

function withoutState(result: MatchResult) {
  return { ...result, state: null };
}

describe('对局可重复', () => {
  it('同一个种子得到完全相同的对局，不同种子则不同', () => {
    const a = playMatch({ hero: 'ranger', difficulty: 3, seed: 7 });
    const b = playMatch({ hero: 'ranger', difficulty: 3, seed: 7 });
    const c = playMatch({ hero: 'ranger', difficulty: 3, seed: 8 });
    expect(withoutState(b)).toEqual(withoutState(a));
    expect(c.seconds === a.seconds && c.goldLeft === a.goldLeft).toBe(false);
  });

  it('20/30/60 帧与 1/2 倍速打出同样的战斗', () => {
    const outcomes = [
      [60, 1],
      [30, 1],
      [20, 1],
      [60, 2],
      [20, 2],
    ].map(([fps, speed]) => {
      const { state, L } = startMatch(5);
      state.gold = 1000;
      for (let i = 0; i < 4; i++) summonRandomTower(state, L);
      state.speedMult = speed as 1 | 2;
      beginWaveCombat(state);
      // Combat runs until the first upgrade window, which waits for the player
      for (let i = 0; i < fps * 90 && state.battleModal === 'none'; i++) updateSimulation(state, 1 / fps, L);
      expect(state.battleModal).toBe('levelup');
      const { hero } = state;
      return JSON.stringify([
        state.gold,
        state.gateHp,
        hero.exp,
        hero.ultEnergy,
        state.elapsed.toFixed(3),
        state.enemies.map((e) => [e.hp, e.y.toFixed(3)]),
      ]);
    });
    for (const outcome of outcomes) expect(outcome).toBe(outcomes[0]);
  });
});

describe('无尽模式', () => {
  it('第 20 波后才开始狂暴，之后逐波增强', () => {
    expect(getFrenzy(LAST_CALM_WAVE).level).toBe(0);
    expect(getFrenzy(LAST_CALM_WAVE).hp).toBe(1);
    expect(getFrenzy(LAST_CALM_WAVE + 1).level).toBe(1);
    expect(getFrenzy(LAST_CALM_WAVE + 5).hp).toBeGreaterThan(getFrenzy(LAST_CALM_WAVE + 4).hp);
    expect(getFrenzy(LAST_CALM_WAVE + 5).atk).toBeGreaterThan(getFrenzy(LAST_CALM_WAVE + 4).atk);
  });

  it('每位英雄的无尽对局都会结束，不会僵持', () => {
    for (const hero of HERO_ORDER) {
      for (let seed = 1; seed <= 4; seed++) {
        const result = playMatch({ hero, difficulty: 1, seed, endless: true });
        expect(result.unfinished).toBe(false);
        expect(result.won).toBe(false);
      }
    }
  });
});

describe('精锻塔', () => {
  it('第 6 波起可用，扣除金币并逐级涨价，只强化选中的那种塔', () => {
    const { state, L } = startMatch();
    state.gold = 1000;
    summonRandomTower(state, L);
    const id = state.towers.find((t) => t)!.id;
    expect(canRefine(state)).toBe(false);
    expect(refineTowers(state, id, L)).toBe(false);

    state.wave = 6;
    const cost = getRefineCost(state);
    const gold = state.gold;
    expect(refineTowers(state, id, L)).toBe(true);
    expect(state.gold).toBe(gold - cost);
    expect(state.refineLevel).toBe(1);
    for (const other of TOWER_ORDER) expect(state.refineLevels[other]).toBe(other === id ? 1 : 0);
    expect(getRefineCost(state)).toBeGreaterThan(cost);

    state.gold = 0;
    expect(refineTowers(state, id, L)).toBe(false);
    expect(state.refineLevel).toBe(1);
  });

  it('刚合成兵符后的连点不会误花金币', () => {
    const { state, L } = startMatch();
    state.gold = 1000;
    summonRandomTower(state, L);
    state.wave = 6;
    state.refineGuard = 0.7;
    const id = state.towers.find((t) => t)!.id;
    expect(refineTowers(state, id, L)).toBe(false);
    for (let i = 0; i < 60; i++) updateSimulation(state, 1 / 60, L);
    expect(refineTowers(state, id, L)).toBe(true);
  });
});

describe('局外养成', () => {
  it('天赋与灵兽的升级费用逐级上涨', () => {
    for (const talent of TALENTS) {
      for (let lv = 1; lv < talent.maxLevel; lv++) {
        expect(getTalentCost(talent, lv)).toBeGreaterThan(getTalentCost(talent, lv - 1));
      }
    }
    for (let lv = 2; lv < 5; lv++) expect(getPetUpgradeCost(lv)).toBeGreaterThan(getPetUpgradeCost(lv - 1));
  });

  it('每周目标达成后只能领取一次，下周一零点重新开始', () => {
    const save = createDefaultSave();
    const goal = WEEKLY_GOALS[0];
    const merit = save.merit;
    for (let i = 0; i < goal.target; i++) {
      expect(claimWeeklyGoal(save, goal.id, MONDAY)).toBe(0);
      addWeeklyProgress(save, goal.id, MONDAY);
    }
    const sunday = MONDAY + 7 * DAY_MS - 1;
    expect(getWeekKey(sunday)).toBe(getWeekKey(MONDAY));
    expect(isWeeklyClaimable(save, goal, sunday)).toBe(true);
    expect(claimWeeklyGoal(save, goal.id, sunday)).toBe(goal.reward);
    expect(claimWeeklyGoal(save, goal.id, sunday)).toBe(0);
    expect(save.merit).toBe(merit + goal.reward);

    const nextWeek = MONDAY + 7 * DAY_MS;
    expect(getWeekly(save, nextWeek).progress[goal.id] || 0).toBe(0);
    addWeeklyProgress(save, goal.id, nextWeek);
    expect(getWeekly(save, nextWeek).progress[goal.id]).toBe(1);
    expect(isWeeklyClaimable(save, goal, nextWeek)).toBe(false);
  });

  it('没有每周数据或数据损坏的旧存档可以正常读取，且保留已有养成', () => {
    const holder = globalThis as { localStorage?: unknown };
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const load = (weekly: unknown) => {
      const old: Record<string, unknown> = { ...createDefaultSave(), merit: 321, talents: { t_gold: 3 } };
      if (weekly === undefined) delete old.weekly;
      else old.weekly = weekly;
      const text = JSON.stringify(old);
      Object.defineProperty(holder, 'localStorage', {
        value: { getItem: (key: string) => (key === SAVE_STORAGE_KEY ? text : null), setItem() {} },
        configurable: true,
      });
      return loadSaveData();
    };
    try {
      for (const weekly of [undefined, null, 'x', { key: 5, progress: { win: -3 }, claimed: 'no' }]) {
        const save = load(weekly);
        expect(save.merit).toBe(321);
        expect(save.talents.t_gold).toBe(3);
        expect(getWeekly(save, MONDAY).claimed).toHaveLength(0);
        addWeeklyProgress(save, 'win', MONDAY);
        expect(getWeekly(save, MONDAY).progress.win).toBe(1);
      }
    } finally {
      if (before) Object.defineProperty(globalThis, 'localStorage', before);
      else delete holder.localStorage;
    }
  });
});
