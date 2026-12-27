import { describe, expect, it } from 'vitest';
import { HERO_ORDER, HEROES } from '../src/config/heroes';
import { TOWER_ORDER, TOWERS } from '../src/config/towers';
import {
  beginWaveCombat,
  choosePromotion,
  createRuntimeState,
  DEFAULT_RULES,
  getHeroTowerBuffForSlot,
  getTowerLiveStats,
  startChallengeDuel,
  startNewMatch,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
} from '../src/core/engine';
import { EnemyUnit, RuntimeState, TowerInstance } from '../src/core/state';
import { renderFullGame } from '../src/render/ui';
import { HeroId, TowerId } from '../src/types';
import { createLayout } from './support/referencePlayer';

const STEP = 1 / 30;

function setupMatch(hero: HeroId = 'shield', seed = 42) {
  const L = createLayout();
  const state = createRuntimeState({ ...DEFAULT_RULES, startGold: 500 }, L);
  state.save.guideDone = true;
  state.save.unlockedHeroes = ['shield', 'ranger', 'mage'];
  state.save.selectedHero = hero;
  startNewMatch(state, L, undefined, seed);
  return { L, state };
}

function makeTower(id: TowerId, slotIndex: number, star = 1): TowerInstance {
  return {
    uid: 8000 + slotIndex,
    slotIndex,
    id,
    star,
    investedGold: 10 * star,
    cooldown: 0,
    shotCount: 0,
    recoil: 0,
    muzzleFlash: 0,
    fireAngle: 0,
  };
}

function spawnDummy(
  state: RuntimeState,
  L: ReturnType<typeof createLayout>,
  overrides: Partial<EnemyUnit> = {},
): EnemyUnit {
  if (state.subPhase !== 'combat') beginWaveCombat(state, false, L);
  state.spawnQueue = [];
  const lane = overrides.lane ?? 1;
  const enemy: EnemyUnit = {
    uid: 5000 + state.enemies.length + Math.floor(Math.random() * 10000),
    archetype: 'brute',
    lane,
    x: L.laneCenters[lane],
    y: L.spawnY + 90,
    hp: 10000,
    maxHp: 10000,
    shield: 0,
    maxShield: 0,
    atk: 15,
    speed: 30,
    isFlying: false,
    isElite: false,
    isBoss: false,
    affixes: [],
    atkCooldown: 0.5,
    healCooldown: 2,
    slowTimer: 0,
    slowFactor: 0,
    freezeTimer: 0,
    freezeImmuneTimer: 0,
    chillStacks: 0,
    chillTimer: 0,
    iceShatterDmg: 0,
    stunTimer: 0,
    poisonStacks: 0,
    poisonTimer: 0,
    poisonDpsPerStack: 0,
    poisonMaxStacks: 6,
    poisonCorrode: false,
    poisonDetonateCd: 0,
    vulnTimer: 0,
    vulnBonus: 0,
    physVulnTimer: 0,
    physVulnBonus: 0,
    runeMarkTimer: 0,
    runeMarkDmg: 0,
    runeMarkCd: 0,
    hurtFlash: -0.16,
    wobble: 0,
    walkPhase: 0,
    isMoving: true,
    attackAnimTimer: 0,
    blockedByHero: false,
    blockedBySoldierId: null,
    rewardGold: 5,
    rewardExp: 10,
    ...overrides,
  };
  state.enemies.push(enemy);
  return enemy;
}

function stepFor(state: RuntimeState, L: ReturnType<typeof createLayout>, seconds: number) {
  const frames = Math.round(seconds / STEP);
  for (let i = 0; i < frames; i++) updateSimulation(state, STEP, L);
}

describe('六大防御塔 1★ / 3★ / 5★ 特性验证', () => {
  it('配置完整：每座塔具备 1★/3★/5★ 文案，每位英雄与觉醒具备完整特性文案', () => {
    for (const tid of TOWER_ORDER) {
      expect(TOWERS[tid].basePerk.length).toBeGreaterThan(6);
      expect(TOWERS[tid].star3Perk.length).toBeGreaterThan(6);
      expect(TOWERS[tid].star5Perk.length).toBeGreaterThan(6);
    }
    for (const hid of HERO_ORDER) {
      expect(HEROES[hid].passiveDesc.length).toBeGreaterThan(10);
      for (const p of HEROES[hid].promotions) {
        expect(p.desc.length).toBeGreaterThan(10);
        expect(p.ultNote && p.ultNote.length).toBeGreaterThan(3);
      }
    }
  });

  it('连弩箭楼：优先锁定飞行与护盾怪、对空增伤，5★ 连珠齐射双箭并发', () => {
    const { L, state } = setupMatch('mage');
    state.hero.atkCooldown = 999;
    state.towers[5] = makeTower('arrow', 5, 5);
    const ground = spawnDummy(state, L, { lane: 1, y: L.towerSlots[5].cy + 20, speed: 0 });
    const flyer = spawnDummy(state, L, {
      lane: 1,
      y: L.towerSlots[5].cy - 40,
      isFlying: true,
      affixes: ['flying'],
      speed: 0,
    });
    updateSimulation(state, STEP, L);
    expect(state.projectiles.length).toBe(2);
    expect(state.projectiles[0].targetUid).toBe(flyer.uid);
    expect(state.projectiles[0].airBonus).toBeCloseTo(0.2);
    expect(state.projectiles[1].targetUid).toBe(ground.uid);
  });

  it('轰天石炮：预判移动目标、挂物理碎甲且不覆盖通用易伤，5★ 触发二次余震', () => {
    const { L, state } = setupMatch('mage');
    state.hero.atkCooldown = 999;
    state.towers[5] = makeTower('cannon', 5, 5);
    const runner = spawnDummy(state, L, {
      lane: 1,
      y: L.towerSlots[5].cy - 10,
      speed: 65,
      vulnTimer: 4,
      vulnBonus: 0.25,
    });
    const y0 = runner.y;
    updateSimulation(state, STEP, L);
    expect(state.projectiles[0].ty).toBeGreaterThan(y0);

    // 运行至落地与二次余震结算
    runner.speed = 0;
    runner.y = state.projectiles[0].ty;
    stepFor(state, L, 0.9);
    expect(runner.physVulnBonus).toBeCloseTo(0.12);
    expect(runner.vulnBonus).toBeCloseTo(0.25);
    // 5★ 落地后应造成主炮 + 二次余震两段伤害
    const hpAfterMainAndAftershock = runner.hp;
    expect(hpAfterMainAndAftershock).toBeLessThan(10000 - TOWERS.cannon.baseAtk * 20);
  });

  it('玄冰奇塔：克疾行强减速、叠寒必冻（3★两击必冻），5★ 解冻/阵亡触发碎冰溅射', () => {
    const { L, state } = setupMatch('shield');
    state.hero.atkCooldown = 999;
    state.towers[5] = makeTower('ice', 5, 5);
    const fast = spawnDummy(state, L, {
      lane: 1,
      y: L.towerSlots[5].cy,
      speed: 0,
      affixes: ['fast'],
    });
    const neighbor = spawnDummy(state, L, {
      lane: 1,
      x: fast.x + 52,
      y: fast.y,
      speed: 0,
    });
    // 两次攻击（3★+ 每次叠 2 层寒气 -> 4 层必冻）
    stepFor(state, L, 1.3);
    expect(fast.slowFactor).toBeGreaterThanOrEqual(0.47);
    expect(fast.freezeTimer).toBeGreaterThan(0);
    expect(fast.iceShatterDmg).toBeGreaterThan(0);

    // 停掉冰塔，等待冰封结束触发 5★ 冰魄爆裂溅射到 52px 外邻敌
    state.towers[5] = null;
    const neighborHpBefore = neighbor.hp;
    stepFor(state, L, 1.5);
    expect(neighbor.hp).toBeLessThan(neighborHpBefore);
  });

  it('天雷法坛：单目标触发聚雷折算，5★ 每第 3 击召唤高伤天雷麻痹', () => {
    const { L, state } = setupMatch('shield');
    state.hero.atkCooldown = 999;
    state.towers[5] = makeTower('thunder', 5, 5);
    state.towers[5].shotCount = 2; // 下一发为第 3 击
    const solo = spawnDummy(state, L, { lane: 1, y: L.towerSlots[5].cy, speed: 0 });
    let sawSkyBolt = false;
    let sawStun = false;
    for (let f = 0; f < 18; f++) {
      updateSimulation(state, STEP, L);
      if (state.arcs.some((a) => !!a.branch)) sawSkyBolt = true;
      if (solo.stunTimer > 0) sawStun = true;
    }
    // 5★ 单目标：主链 + 4 次未用弹跳聚雷 + 第 3 击天雷麻痹
    expect(sawStun).toBe(true);
    expect(sawSkyBolt).toBe(true);
    expect(10000 - solo.hp).toBeGreaterThan(TOWERS.thunder.baseAtk * 20.5 * 2.5);
  });

  it('瘴雾毒鼎：奇毒随星级与精锻成长、落地毒滩真正补毒减速，5★ 毒层上限升至 10', () => {
    const runPoisonCheck = (star: number, refine: number) => {
      const { L, state } = setupMatch('ranger');
      state.hero.atkCooldown = 999;
      state.refineLevel = refine;
      state.towers[5] = makeTower('poison', 5, star);
      const target = spawnDummy(state, L, { lane: 1, y: L.towerSlots[5].cy, speed: 0 });
      stepFor(state, L, 0.6);
      const puddleCount = state.hazards.filter((h) => h.kind === 'poison_puddle').length;
      return { target, puddleCount, state, L };
    };
    const low = runPoisonCheck(1, 0);
    const high = runPoisonCheck(5, 3);
    expect(low.puddleCount).toBeGreaterThanOrEqual(1);
    expect(high.target.poisonDpsPerStack).toBeGreaterThan(low.target.poisonDpsPerStack * 5);
    expect(high.target.poisonMaxStacks).toBe(10);
    expect(high.target.poisonCorrode).toBe(true);
  });

  it('蜀道兵营：血量吃精锻、减伤与脱战回血、波末满血整编、3★反刺与5★横扫且保持2兵上限', () => {
    const { L, state } = setupMatch('ranger');
    state.hero.atkCooldown = 999;
    state.refineLevel = 5;
    state.towers[5] = makeTower('barracks', 5, 5);
    beginWaveCombat(state, false, L);
    state.spawnQueue = [];
    stepFor(state, L, 4.5);
    expect(state.soldiers.length).toBe(2);
    const s = state.soldiers[0];
    expect(s.commander).toBe(true);
    expect(s.armor).toBeCloseTo(0.3);
    expect(s.thornsPct).toBeCloseTo(0.35);

    // 脱战 2.5s 自动回血
    s.hp = Math.round(s.maxHp * 0.5);
    s.outOfCombatTimer = 2.6;
    stepFor(state, L, 1.0);
    expect(s.hp).toBeGreaterThan(s.maxHp * 0.55);

    // 5★ 虎贲统领横扫多目标 + 反刺
    const e1 = spawnDummy(state, L, { lane: s.lane, x: s.x, y: s.y, speed: 0, atk: 50 });
    const e2 = spawnDummy(state, L, { lane: s.lane, x: s.x + 8, y: s.y + 4, speed: 0, atk: 50 });
    stepFor(state, L, 1.1);
    expect(e1.hp).toBeLessThan(10000);
    expect(e2.hp).toBeLessThan(10000);
  });
});

describe('三大英雄、6 大觉醒与挑战门新机制验证', () => {
  it('重甲盾卫：阵前同道号令（离场暂停）、换道盾冲震地、明王破盾反震与裂地碎甲', () => {
    const { L, state } = setupMatch('shield');
    const buffSame = getHeroTowerBuffForSlot(state, [1]);
    const buffOther = getHeroTowerBuffForSlot(state, [0]);
    expect(buffSame.commanded).toBe(true);
    expect(buffSame.dmgBonus).toBeGreaterThan(buffOther.dmgBonus);
    expect(buffSame.spdBonus).toBeGreaterThan(0);

    // 进入挑战门后正面号令暂停
    state.wave = 3;
    expect(startChallengeDuel(state)).toBe(true);
    expect(getHeroTowerBuffForSlot(state, [1]).dmgBonus).toBe(0);
    state.challenge.active = false;
    state.hero.inChallenge = false;

    // 换道盾冲震地：获得临时护盾并伤害/减速目标车道敌人
    const target = spawnDummy(state, L, { lane: 0, y: L.heroY - 30, speed: 0 });
    switchHeroLane(state, 0, L);
    expect(state.hero.shield).toBeGreaterThan(0);
    expect(target.hp).toBeLessThan(10000);
    expect(target.slowTimer).toBeGreaterThan(0);
    expect(state.hero.laneSkillCd).toBeGreaterThan(0);

    // 不动明王大招 4s 金身反震脉冲
    choosePromotion(state, 'mingwang');
    triggerHeroUltimate(state, L);
    expect(state.hero.mingwangPulseTimer).toBeGreaterThan(3);

    // 裂地猛将大招全场附加 20% 物理碎甲
    const { L: L2, state: s2 } = setupMatch('shield');
    choosePromotion(s2, 'liedi');
    const boss = spawnDummy(s2, L2, { lane: 1, y: L2.heroY - 50, isElite: true, isBoss: true, speed: 0 });
    triggerHeroUltimate(s2, L2);
    expect(boss.physVulnBonus).toBeCloseTo(0.2);
  });

  it('追风游侠：猎手专注叠层、换道必暴、追风神射真实穿透与毒影刺客单挑毒爆', () => {
    const { L, state } = setupMatch('ranger');
    beginWaveCombat(state, false, L);
    state.spawnQueue = [];
    switchHeroLane(state, 0, L);
    expect(state.hero.guaranteedCrit).toBe(true);

    // 追风神射真实穿透锁定后方敌军
    choosePromotion(state, 'zhuifeng');
    const front = spawnDummy(state, L, { lane: 0, y: L.heroY - 80, speed: 0 });
    const rear = spawnDummy(state, L, { lane: 0, y: L.heroY - 140, speed: 0 });
    stepFor(state, L, 0.8);
    expect(front.hp).toBeLessThan(10000);
    expect(rear.hp).toBeLessThan(10000);
    expect(state.hero.focusStacks).toBeGreaterThanOrEqual(2);

    // 毒影刺客在挑战门单挑触发毒爆
    const { L: L2, state: s2 } = setupMatch('ranger');
    choosePromotion(s2, 'duying');
    s2.wave = 3;
    expect(startChallengeDuel(s2)).toBe(true);
    s2.challenge.bossHp = 50000;
    s2.challenge.bossMaxHp = 50000;
    stepFor(s2, L2, 3.0);
    expect(s2.floaters.some((f) => f.text.includes('毒爆'))).toBe(true);
  });

  it('玄雷方士：五行符印被防御塔引爆、雷法单目标聚雷、冰魄叠寒必冻与单挑碎冰', () => {
    const { L, state } = setupMatch('mage');
    state.towers[5] = makeTower('arrow', 5, 1);
    const e = spawnDummy(state, L, { lane: 1, y: L.heroY - 120, speed: 0 });
    stepFor(state, L, 1.5);
    expect(e.runeMarkCd > 0 || state.effects.some((ef) => ef.kind === 'rune_burst')).toBe(true);

    // 冰魄术士 2 击稳定冰封（无视看脸 RNG）
    const { L: L2, state: s2 } = setupMatch('mage');
    choosePromotion(s2, 'bingpo');
    const e2 = spawnDummy(s2, L2, { lane: 1, y: L2.heroY - 120, speed: 0 });
    let sawFreeze = false;
    for (let f = 0; f < Math.round(2.2 / STEP); f++) {
      updateSimulation(s2, STEP, L2);
      if (e2.freezeTimer > 0) sawFreeze = true;
    }
    expect(sawFreeze).toBe(true);

    // 冰魄术士挑战门每 3 击触发冻伤碎冰
    s2.wave = 3;
    s2.enemies = [];
    expect(startChallengeDuel(s2)).toBe(true);
    s2.challenge.bossHp = 50000;
    s2.challenge.bossMaxHp = 50000;
    let sawFrostbite = false;
    for (let f = 0; f < Math.round(3.2 / STEP); f++) {
      updateSimulation(s2, STEP, L2);
      if (s2.floaters.some((fl) => fl.text.includes('冻伤碎冰'))) sawFrostbite = true;
    }
    expect(sawFrostbite).toBe(true);
  });
});

describe('UI 实时属性与浮卡/图鉴渲染安全检查', () => {
  it('短点防御塔浮卡、主城/局内机关塔图鉴可无异常渲染并生成关闭热区', () => {
    const { L, state } = setupMatch('shield');
    state.towers[5] = makeTower('arrow', 5, 3);
    const live = getTowerLiveStats(state, 5, L);
    expect(live).not.toBeNull();
    expect(live!.commanded).toBe(true);

    const g = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
      get: (target, key: string) => {
        if (key in target) return target[key];
        if (key === 'measureText') return (s: string) => ({ width: s.length * 8 });
        if (key.startsWith('create')) return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
    }) as unknown as CanvasRenderingContext2D;
    const canvas = { width: 390, height: 844 } as HTMLCanvasElement;

    // 战斗中防御塔浮卡
    state.selectedTowerSlot = 5;
    const hitsPopover = renderFullGame(g, canvas, state, L, {}, 1.0);
    expect(hitsPopover.some((h) => h.action === 'close_tower_info')).toBe(true);

    // 局内情报弹窗 -> 机关塔特性页签
    state.selectedTowerSlot = null;
    state.battleModal = 'affix';
    state.affixTab = 'tower';
    const hitsAffix = renderFullGame(g, canvas, state, L, {}, 1.0);
    expect(hitsAffix.some((h) => h.action === 'set_affix_tab')).toBe(true);

    // 主城图鉴 -> 机关塔图鉴页签
    state.phase = 'title';
    state.titleModal = 'codex';
    state.codexTab = 'tower';
    const hitsCodex = renderFullGame(g, canvas, state, L, {}, 1.0);
    expect(hitsCodex.some((h) => h.action === 'set_codex_tab')).toBe(true);
  });
});
