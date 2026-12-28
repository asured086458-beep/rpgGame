import { describe, expect, it } from 'vitest';
import { EQUIP_PAIRS, EQUIPMENTS } from '../src/config/equipments';
import { createDefaultSave, POOL_SIZE } from '../src/config/progression';
import { TOWER_ORDER } from '../src/config/towers';
import { DUEL_MODES, ORDEALS } from '../src/config/waves';
import {
  beatDrums,
  beginWaveCombat,
  concludeMatch,
  craftEquipment,
  createRuntimeState,
  DEFAULT_RULES,
  dodgeDuel,
  DRUM_SECONDS,
  DUEL_CHARGE_S,
  DUEL_DODGE_S,
  getActiveOrdeals,
  getCurrentSummonCost,
  getDrumCost,
  getOrderCost,
  getSecondsToRage,
  MAX_FREE_SUMMONS,
  orderTower,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  triggerHeroUltimate,
  updateSimulation,
} from '../src/core/engine';
import { getDailyPlan, getDailyScore, getDefeatAdvice, isSoundLineup } from '../src/core/match';
import { RuntimeState } from '../src/core/state';
import { TowerId } from '../src/types';
import { createLayout } from './support/referencePlayer';

const STEP = 1 / 60;

function startMatch(prepare?: (state: RuntimeState) => void) {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save = createDefaultSave();
  state.save.guideDone = true;
  if (prepare) prepare(state);
  startNewMatch(state, L, undefined, 1);
  state.battleModal = 'none';
  state.gold = 5000;
  return { state, L };
}

function run(state: RuntimeState, L: ReturnType<typeof createLayout>, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    updateSimulation(state, STEP, L);
    // A level-up window would stop the clock
    state.battleModal = 'none';
  }
}

describe('布阵与指定召唤', () => {
  it('只会召唤到选中的四种塔', () => {
    const picks: TowerId[] = ['arrow', 'ice', 'poison', 'barracks'];
    const { state, L } = startMatch((s) => {
      s.save.towerPicks = picks;
    });
    expect(state.towerPool).toHaveLength(POOL_SIZE);
    for (let i = 0; i < 12; i++) summonRandomTower(state, L);
    const built = state.towers.filter((t) => t).map((t) => t!.id);
    expect(built).toHaveLength(12);
    for (const id of built) expect(picks).toContain(id);
  });

  it('指定后下一座必定是它，只付一次费用，之后费用上涨', () => {
    const { state, L } = startMatch();
    const [first, second] = state.towerPool;
    const outside = TOWER_ORDER.find((id) => !state.towerPool.includes(id))!;
    expect(orderTower(state, outside)).toBe(false);

    const fee = getOrderCost(state);
    const gold = state.gold;
    expect(orderTower(state, first)).toBe(true);
    expect(orderTower(state, second)).toBe(true);
    expect(state.gold).toBe(gold - fee);
    summonRandomTower(state, L);
    expect(state.towers.filter((t) => t).map((t) => t!.id)).toEqual([second]);
    expect(state.nextTower).toBeNull();
    expect(getOrderCost(state)).toBeGreaterThan(fee);
  });

  it('免费召唤要隔几波，并计入本局次数', () => {
    const { state, L } = startMatch();
    expect(summonRandomTower(state, L, true)).toBe(true);
    expect(state.freeSummonsUsed).toBe(1);
    expect(state.freeSummonCooldownWaves).toBeGreaterThan(0);
    expect(MAX_FREE_SUMMONS).toBeGreaterThanOrEqual(1);
  });
});

describe('擂鼓强攻', () => {
  it('开战后可用，扣金币，结束后要等一会儿', () => {
    const { state, L } = startMatch();
    expect(beatDrums(state, L)).toBe(false);
    beginWaveCombat(state);
    const gold = state.gold;
    const cost = getDrumCost(state);
    expect(beatDrums(state, L)).toBe(true);
    expect(state.gold).toBe(gold - cost);
    expect(state.drumTimer).toBe(DRUM_SECONDS);
    expect(state.drumCd).toBeGreaterThan(DRUM_SECONDS);
    expect(beatDrums(state, L)).toBe(false);
  });
});

describe('兵符二选一', () => {
  it('同一组只能锻造一件，一局最多三件', () => {
    for (const [a, b] of EQUIP_PAIRS) {
      const { state, L } = startMatch();
      state.materials = { xuantie: 20, chitong: 20, longlin: 20, fengyu: 20 };
      expect(craftEquipment(state, a, L)).toBe(true);
      expect(craftEquipment(state, b, L)).toBe(false);
      expect(state.craftedEquips).toEqual([a]);
    }
    expect(EQUIP_PAIRS.reduce((n, pair) => n + pair.length, 0)).toBe(Object.keys(EQUIPMENTS).length);
  });
});

describe('挑战门单挑', () => {
  /** Runs until the boss winds up a charged hit. */
  function reachCharge(mode: 'normal' | 'fierce') {
    const { state, L } = startMatch();
    state.wave = 3;
    expect(startChallengeDuel(state, mode)).toBe(true);
    // Only the skills matter here, so nobody may win the duel before they come up
    state.challenge.bossHp = 1e9;
    state.challenge.bossMaxHp = 1e9;
    for (let i = 0; i < 600 && state.challenge.charge <= 0; i++) updateSimulation(state, STEP, L);
    expect(state.challenge.charge).toBeGreaterThan(0);
    return { state, L };
  }

  it('看准时机闪避，蓄力重击不掉血，首领露出破绽', () => {
    const { state, L } = reachCharge('normal');
    run(state, L, DUEL_CHARGE_S - DUEL_DODGE_S * 0.6);
    state.hero.shield = 0;
    const hp = state.hero.hp;
    expect(dodgeDuel(state)).toBe(true);
    expect(dodgeDuel(state)).toBe(false);
    run(state, L, DUEL_DODGE_S * 0.6 + STEP * 2);
    expect(state.challenge.exposed).toBeGreaterThan(0);
    expect(state.hero.hp).toBeGreaterThanOrEqual(hp);
  });

  it('不闪避会被重击，凶险档更疼', () => {
    const loss = (['normal', 'fierce'] as const).map((mode) => {
      const { state, L } = reachCharge(mode);
      state.hero.shield = 0;
      state.hero.maxHp = 1e6;
      state.hero.hp = 1e6;
      run(state, L, DUEL_CHARGE_S + STEP * 2);
      expect(state.challenge.exposed).toBe(0);
      return 1e6 - state.hero.hp;
    });
    expect(loss[0]).toBeGreaterThan(0);
    expect(loss[1]).toBeGreaterThan(loss[0]);
    expect(DUEL_MODES.fierce.rewardMult).toBeGreaterThan(DUEL_MODES.normal.rewardMult);
  });

  it('首领蓄力时不弹升级窗口，这一击结束后再弹', () => {
    const { state, L } = reachCharge('normal');
    state.pendingLevelUps = 1;
    updateSimulation(state, STEP, L);
    expect(state.battleModal).toBe('none');
    for (let i = 0; i < 200 && state.battleModal === 'none'; i++) updateSimulation(state, STEP, L);
    expect(state.battleModal).toBe('levelup');
    expect(state.challenge.charge).toBe(0);
  });

  it('大招能打断蓄力', () => {
    const { state, L } = reachCharge('normal');
    state.hero.ultEnergy = state.hero.ultMax;
    expect(triggerHeroUltimate(state, L)).toBe(true);
    expect(state.challenge.charge).toBe(0);
    expect(state.challenge.exposed).toBeGreaterThan(0);
  });
});

describe('最终首领', () => {
  function meetBoss() {
    const { state, L } = startMatch();
    state.wave = 15;
    beginWaveCombat(state, false, L);
    state.spawnQueue = state.spawnQueue.filter((item) => item.archetype === 'boss').map((item) => ({ ...item, delay: 0 }));
    run(state, L, 0.5);
    const boss = state.enemies.find((e) => e.isBoss)!;
    expect(boss.boss).toBeDefined();
    boss.affixes = [];
    boss.shield = 0;
    return { state, L, boss, fight: boss.boss! };
  }

  /** One blow of the hero that would kill the boss outright. */
  function crush(state: RuntimeState, L: ReturnType<typeof createLayout>): void {
    state.hero.atk = 1e7;
    state.hero.ultEnergy = state.hero.ultMax;
    triggerHeroUltimate(state, L);
    state.hero.atk = 1;
  }

  it('分三段，一次打不穿两段，第二段召唤小魔兵', () => {
    const { state, L, boss, fight } = meetBoss();
    crush(state, L);
    expect(fight.phase).toBe(2);
    expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3, 0);
    crush(state, L);
    expect(boss.hp).toBeCloseTo((boss.maxHp * 2) / 3, 0);
    // An ultimate halts the fight for a moment, then the boss is out of reach while it changes
    run(state, L, 5);
    expect(state.enemies.some((e) => e.archetype === 'mini')).toBe(true);
    crush(state, L);
    expect(fight.phase).toBe(3);
  });

  it('第三段的裂地能被大招打断，否则会震停附近的塔', () => {
    for (const interrupt of [true, false]) {
      const { state, L, boss, fight } = meetBoss();
      crush(state, L);
      run(state, L, 5);
      crush(state, L);
      expect(fight.phase).toBe(3);
      for (let i = 0; i < 12; i++) summonRandomTower(state, L);
      for (let i = 0; i < 600 && fight.cast <= 0; i++) run(state, L, STEP);
      expect(fight.cast).toBeGreaterThan(0);
      boss.y = L.towerSlots[5].cy;
      if (interrupt) {
        state.hero.atk = 1;
        state.hero.ultEnergy = state.hero.ultMax;
        triggerHeroUltimate(state, L);
        expect(fight.cast).toBe(0);
      }
      // Ice towers can hold the blow up, so wait for it instead of counting seconds
      for (let i = 0; i < 600 && fight.cast > 0; i++) run(state, L, STEP);
      expect(state.towers.some((t) => t && (t.jam || 0) > 0)).toBe(!interrupt);
    }
  });

  it('狂暴倒计时随时间减少', () => {
    const { state, L } = meetBoss();
    const before = getSecondsToRage(state);
    run(state, L, 1);
    expect(getSecondsToRage(state)).toBeCloseTo(before - 1, 1);
  });
});

describe('天劫词条', () => {
  it('只在通关难 5 之后、难 5 里生效，并让本局更难', () => {
    const { state } = startMatch();
    state.save.ordeals = ORDEALS.map((o) => o.id);
    state.save.selectedDiff = 5;
    expect(getActiveOrdeals(state)).toEqual([]);
    state.save.hardestCleared = true;
    expect(getActiveOrdeals(state)).toHaveLength(ORDEALS.length);
    state.save.selectedDiff = 4;
    expect(getActiveOrdeals(state)).toEqual([]);

    const plain = startMatch((s) => {
      s.save.selectedDiff = 5;
      s.save.hardestCleared = true;
    });
    const hard = startMatch((s) => {
      s.save.selectedDiff = 5;
      s.save.hardestCleared = true;
      s.save.ordeals = ORDEALS.map((o) => o.id);
    });
    expect(hard.state.gateMaxHp).toBeLessThan(plain.state.gateMaxHp);
    summonRandomTower(plain.state, plain.L);
    summonRandomTower(hard.state, hard.L);
    expect(getCurrentSummonCost(hard.state)).toBeGreaterThan(getCurrentSummonCost(plain.state));
  });
});

describe('每日阵局', () => {
  it('同一天对所有人相同，阵容总是可用', () => {
    const seen = new Set<string>();
    for (let day = 1; day <= 60; day++) {
      const plan = getDailyPlan(`2026-${day}`);
      expect(plan).toEqual(getDailyPlan(`2026-${day}`));
      expect(plan.pool).toHaveLength(POOL_SIZE);
      expect(isSoundLineup(plan.pool)).toBe(true);
      expect(new Set(plan.ordeals).size).toBe(2);
      seen.add(JSON.stringify([plan.heroId, plan.pool, plan.ordeals]));
    }
    expect(seen.size).toBeGreaterThan(40);
  });

  it('不受养成影响，记录当天最高分，也不解锁难度', () => {
    const play = (rich: boolean) =>
      startMatch((s) => {
        s.daily = getDailyPlan('2026-1');
        if (!rich) return;
        for (const id of ['t_refund', 't_trial', 't_interest']) s.save.talents[id] = 3;
        s.save.petLevels.qilin = 5;
        s.save.equipCodex = ['xuantie_armor', 'lieshi_shield'];
      }).state;
    const poor = play(false);
    const rich = play(true);
    expect(rich.hero.maxHp).toBe(poor.hero.maxHp);
    expect(rich.gateMaxHp).toBe(poor.gateMaxHp);
    expect(rich.towerPool).toEqual(poor.towerPool);

    poor.wave = 15;
    const unlocked = poor.save.maxUnlockedDiff;
    concludeMatch(poor, true);
    expect(poor.settlement!.dailyScore).toBe(getDailyScore(poor, true, 15));
    expect(poor.save.daily).toEqual({ key: '2026-1', best: poor.settlement!.dailyScore, plays: 1 });
    expect(poor.save.maxUnlockedDiff).toBe(unlocked);
  });
});

describe('失败建议', () => {
  it('指出漏得最多的敌人，并带玩家去能提升的地方', () => {
    const { state } = startMatch();
    state.gold = 10;
    state.gateLosses = { normal: 5, flying: 30 };
    const flying = getDefeatAdvice(state);
    expect(flying.reason).toContain('飞行');
    state.save.merit = 100000;
    expect(getDefeatAdvice(state).jump).toBe('talents');
    state.gold = 900;
    expect(getDefeatAdvice(state).reason).toContain('900');
  });

  it('只在失败后出现', () => {
    for (const won of [true, false]) {
      const { state } = startMatch();
      concludeMatch(state, won);
      expect(state.settlement!.advice !== null).toBe(!won);
    }
  });
});
