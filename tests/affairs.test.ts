import { describe, expect, it } from 'vitest';
import { AFFAIRS, FARM_INCOME, getTauntCount, TAUNT_INCOME, WALL_MAX_HP, WALL_REPAIR } from '../src/config/affairs';
import { createDefaultSave, loadSaveData, SAVE_STORAGE_KEY } from '../src/config/progression';
import { areAffairsOpen, doAffair, getAffairBlock, getAffairCost, getWaveIncome } from '../src/core/affairs';
import {
  beginWaveCombat,
  concludeMatch,
  createRuntimeState,
  DEFAULT_RULES,
  runAutoplayStep,
  startNewMatch,
  updateSimulation,
} from '../src/core/engine';
import { getDailyPlan, getDefeatAdvice } from '../src/core/match';
import { RuntimeState } from '../src/core/state';
import { AffairId } from '../src/types';
import { createLayout, playMatch } from './support/referencePlayer';

const STEP = 1 / 60;

function startMatch(wave: number) {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save = createDefaultSave();
  state.save.guideDone = true;
  startNewMatch(state, L, undefined, 1);
  state.battleModal = 'none';
  state.wave = wave;
  state.gold = 1000;
  return { state, L };
}

function step(state: RuntimeState, L: ReturnType<typeof createLayout>): void {
  updateSimulation(state, STEP, L);
  // A level-up window would stop the clock
  state.battleModal = 'none';
}

/** Ends the running wave by removing everyone who is left, without a leak. */
function clearWave(state: RuntimeState, L: ReturnType<typeof createLayout>): void {
  state.enemies = [];
  state.spawnQueue = [];
  for (let i = 0; i < 300 && state.subPhase === 'combat'; i++) step(state, L);
  expect(state.subPhase).toBe('prep');
}

/** Lets the wave run until an enemy of the war letter is on the road, and returns it. */
function awaitTaunted(state: RuntimeState, L: ReturnType<typeof createLayout>) {
  for (let i = 0; i < 1200; i++) {
    step(state, L);
    const enemy = state.enemies.find((e) => e.taunted);
    if (enemy) return enemy;
  }
  throw new Error('no taunted enemy');
}

describe('城头军务', () => {
  it('第 2 波起开放，教学中不出现', () => {
    const { state } = startMatch(1);
    expect(areAffairsOpen(state)).toBe(false);
    expect(doAffair(state, 'farm')).toBe(false);
    state.wave = 2;
    expect(areAffairsOpen(state)).toBe(true);
    state.guide = {
      done: { summon: false, merge: false, lane: false, ult: false },
      summons: 0,
      step: null,
      stepTime: 0,
      lane: 0,
    };
    expect(areAffairsOpen(state)).toBe(false);
  });

  it('屯田先花钱，之后每波都收军粮，来不及回本时不让买', () => {
    const { state, L } = startMatch(3);
    const cost = getAffairCost(state, 'farm');
    expect(doAffair(state, 'farm')).toBe(true);
    expect(state.gold).toBe(1000 - cost);
    expect(getWaveIncome(state)).toBe(FARM_INCOME);

    // The same wave without the farm shows what the farm adds
    const settle = (farms: number) => {
      const match = startMatch(3);
      match.state.affairs.levels.farm = farms;
      match.state.gold = 0;
      beginWaveCombat(match.state, false, match.L);
      clearWave(match.state, match.L);
      return match.state.gold;
    };
    expect(settle(2) - settle(0)).toBe(2 * FARM_INCOME);

    state.gold = 1000;
    while (state.affairs.levels.farm < AFFAIRS.farm.maxLevel) expect(doAffair(state, 'farm')).toBe(true);
    expect(getAffairBlock(state, 'farm')).toBe('已满');
    expect(doAffair(state, 'farm')).toBe(false);

    const late = startMatch(14).state;
    expect(getAffairBlock(late, 'farm')).toBe('来不及回本');
    expect(doAffair(late, 'farm')).toBe(false);
    expect(late.gold).toBe(1000);
    expect(L.btnAffairs.w).toBeGreaterThan(0);
  });

  it('钱不够时什么都不会发生', () => {
    const { state } = startMatch(3);
    state.gold = 10;
    for (const id of ['farm', 'bow', 'wall'] as AffairId[]) expect(doAffair(state, id)).toBe(false);
    expect(state.gold).toBe(10);
    expect(state.affairs.levels).toEqual({ farm: 0, taunt: 0, bow: 0, wall: 0 });
  });

  it('战书多引来一队敌军，不给金币；一个不漏才涨军粮', () => {
    const { state, L } = startMatch(5);
    expect(doAffair(state, 'taunt')).toBe(true);
    expect(state.gold).toBe(1000);
    beginWaveCombat(state, false, L);
    expect(state.spawnQueue.filter((item) => item.taunted)).toHaveLength(getTauntCount(5));
    expect(awaitTaunted(state, L).rewardGold).toBe(0);
    clearWave(state, L);
    expect(state.affairs.levels.taunt).toBe(1);
    expect(getWaveIncome(state)).toBe(TAUNT_INCOME);
    expect(state.toastText).toContain('战书得胜');
    // One letter counts for one wave only
    beginWaveCombat(state, false, L);
    expect(state.spawnQueue.some((item) => item.taunted)).toBe(false);
  });

  it('战书的敌军漏一个就没有军粮，失败建议会指出来', () => {
    const { state, L } = startMatch(5);
    doAffair(state, 'taunt');
    beginWaveCombat(state, false, L);
    const enemy = awaitTaunted(state, L);
    state.hero.lane = (enemy.lane + 1) % 3;
    Object.assign(enemy, { y: L.gateY - 1, hp: 1e6, maxHp: 1e6 });
    for (let i = 0; i < 120 && state.affairs.taunt === 'fighting'; i++) step(state, L);
    expect(state.affairs.taunt).toBe('failed');
    expect(state.gateLosses.taunted).toBeGreaterThan(0);
    expect(getDefeatAdvice({ ...state, gold: 0 }).reason).toContain('战书');
    clearWave(state, L);
    expect(state.affairs.levels.taunt).toBe(0);
    expect(getWaveIncome(state)).toBe(0);
  });

  it('战书的敌军分裂后，小兵同样不给金币，也不能漏', () => {
    const { state, L } = startMatch(5);
    doAffair(state, 'taunt');
    beginWaveCombat(state, false, L);
    const enemy = awaitTaunted(state, L);
    state.spawnQueue = [];
    Object.assign(enemy, { affixes: ['split'], shield: 0, hp: 0.01, poisonStacks: 1, poisonTimer: 5 });
    state.enemies = [enemy];
    for (let i = 0; i < 60 && !state.enemies.some((e) => e.archetype === 'mini'); i++) step(state, L);
    const minis = state.enemies.filter((e) => e.archetype === 'mini');
    expect(minis.length).toBeGreaterThan(0);
    for (const mini of minis) {
      expect(mini.taunted).toBe(true);
      expect(mini.rewardGold).toBe(0);
    }
  });

  it('战书可以收回，前三波和决战不能下，次数有上限', () => {
    const { state, L } = startMatch(5);
    expect(doAffair(state, 'taunt')).toBe(true);
    expect(doAffair(state, 'taunt')).toBe(true);
    expect(state.affairs.tauntNext).toBe(false);
    // During a fight the letter is for the next wave
    beginWaveCombat(state, false, L);
    doAffair(state, 'taunt');
    expect(state.affairs.taunt).toBe('none');
    expect(state.affairs.tauntNext).toBe(true);

    expect(getAffairBlock(startMatch(2).state, 'taunt')).toBe('第4波起');
    expect(getAffairBlock(startMatch(15).state, 'taunt')).toBe('决战不能下');
    const full = startMatch(9).state;
    full.affairs.levels.taunt = AFFAIRS.taunt.maxLevel - 1;
    expect(getAffairBlock(full, 'taunt')).toBeNull();
    full.affairs.taunt = 'fighting';
    expect(getAffairBlock(full, 'taunt')).toBe('已满');
  });

  it('床弩只射靠近城门的敌人，优先集火目标，伤害记入战报', () => {
    const { state, L } = startMatch(6);
    doAffair(state, 'bow');
    beginWaveCombat(state, false, L);
    for (let i = 0; i < 900 && state.enemies.length < 3; i++) step(state, L);
    state.spawnQueue = [];
    state.towers.fill(null);
    // The hero is down, so that nobody but the crossbow does any damage
    state.hero.respawnTimer = 99;
    const [far, near, nearest] = state.enemies;
    state.enemies = [far, near, nearest];
    for (const e of state.enemies) {
      Object.assign(e, { hp: 9000, maxHp: 9000, speed: 0, shield: 0, affixes: ['phys_immune'], isFlying: false });
    }
    far.y = L.spawnY + 10;
    near.y = L.gateY - 120;
    nearest.y = L.gateY - 80;
    for (let i = 0; i < 180; i++) step(state, L);
    expect(far.hp).toBe(9000);
    expect(near.hp).toBe(9000);
    expect(nearest.hp).toBeLessThan(9000);
    Object.assign(state, { focusUid: near.uid, focusTimer: 5 });
    for (let i = 0; i < 180; i++) step(state, L);
    expect(near.hp).toBeLessThan(9000);
    expect(state.damageStats.bows).toBeGreaterThan(0);
    concludeMatch(state, false);
    expect(state.settlement!.bowDamage).toBe(Math.round(state.damageStats.bows));
  });

  it('筑城抬高城门上限并修复，但不会修过头', () => {
    const { state } = startMatch(6);
    const max = state.gateMaxHp;
    state.gateHp = 30;
    expect(doAffair(state, 'wall')).toBe(true);
    expect(state.gateMaxHp).toBe(max + WALL_MAX_HP);
    expect(state.gateHp).toBe(30 + WALL_REPAIR);
    state.gateHp = state.gateMaxHp;
    doAffair(state, 'wall');
    expect(state.gateHp).toBe(state.gateMaxHp);
  });

  it('新的一局从头开始', () => {
    const { state, L } = startMatch(6);
    for (const id of ['farm', 'taunt', 'bow', 'wall'] as AffairId[]) doAffair(state, id);
    startNewMatch(state, L, undefined, 2);
    expect(state.affairs.levels).toEqual({ farm: 0, taunt: 0, bow: 0, wall: 0 });
    expect(state.affairs.tauntNext).toBe(false);
    expect(state.affairs.bowCds).toHaveLength(0);
  });

  it('不掷骰子：每日阵局里同样的操作得到同样的结果', () => {
    const { state } = startMatch(6);
    const before = state.rng;
    for (const id of ['farm', 'taunt', 'bow', 'wall'] as AffairId[]) expect(doAffair(state, id)).toBe(true);
    expect(state.rng).toBe(before);

    const daily = getDailyPlan('2026-7');
    const play = () => {
      const r = playMatch({ hero: 'shield', difficulty: 3, seed: 7, daily });
      return [r.won, r.wave, r.goldLeft, r.gateLeft, r.tauntsLost, r.state.affairs.levels, r.state.damageStats];
    };
    expect(play()).toEqual(play());
  });

  it('参考玩家和自动游玩都会用到四项军务', () => {
    const used = { farm: 0, taunt: 0, bow: 0, wall: 0 };
    for (let seed = 1; seed <= 6; seed++) {
      const { levels } = playMatch({ hero: 'ranger', difficulty: 4, seed }).state.affairs;
      for (const id of Object.keys(used) as AffairId[]) used[id] += levels[id];
    }
    for (const id of Object.keys(used) as AffairId[]) expect(used[id], id).toBeGreaterThan(0);

    const { state } = startMatch(5);
    state.gateHp = state.gateMaxHp * 0.4;
    const L = createLayout();
    for (let i = 0; i < 60; i++) {
      state.gold = 1000;
      runAutoplayStep(state, L);
      if (i > 5) state.gateHp = state.gateMaxHp;
      if (state.subPhase === 'combat') break;
    }
    expect(state.affairs.levels.wall).toBeGreaterThan(0);
    expect(state.affairs.levels.farm).toBeGreaterThan(0);
  });

  it('旧存档能直接读取，提示只出现到第一次使用', () => {
    const store: Record<string, string> = {};
    const host = globalThis as unknown as { localStorage?: unknown };
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key: string) => store[key] ?? null, setItem: () => undefined },
    });
    try {
      expect(host.localStorage).toBeDefined();
      // One save from before the tips existed, and one from before this tip existed
      for (const tips of [undefined, ['focus', 'loot']]) {
        store[SAVE_STORAGE_KEY] = JSON.stringify({ merit: 321, unlockedHeroes: ['shield', 'ranger'], tipsSeen: tips });
        const save = loadSaveData();
        expect(save.merit).toBe(321);
        expect(save.tipsSeen).toEqual(tips || []);
        const { state } = startMatch(3);
        state.save = save;
        doAffair(state, 'farm');
        expect(state.save.tipsSeen).toEqual([...(tips || []), 'affairs']);
      }
    } finally {
      if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
      else delete host.localStorage;
    }
  });
});
