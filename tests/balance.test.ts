import { describe, expect, it } from 'vitest';
import { HERO_ORDER, HEROES, SKILL_CARDS } from '../src/config/heroes';
import { TALENTS } from '../src/config/progression';
import { TOWER_ORDER } from '../src/config/towers';
import { buildWaveDef, DIFFICULTIES } from '../src/config/waves';
import {
  beginWaveCombat,
  craftEquipment,
  createRuntimeState,
  DEFAULT_RULES,
  getCraftableEquips,
  getCurrentSummonCost,
  hasEquipSet,
  mergeOrSwapTowers,
  retreatFromChallenge,
  runAutoplayStep,
  sellTower,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  triggerHeroUltimate,
  updateSimulation,
} from '../src/core/engine';
import { createEmptyLayout, TowerSlotGeom } from '../src/core/layout';
import { resolveUnitAnimPose } from '../src/render/characters';

function createTestLayout() {
  const L = createEmptyLayout();
  const covered: number[][] = [[0], [0, 1], [1, 2], [2]];
  const slots: TowerSlotGeom[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const x = 9 + c * 106;
      const y = 200 + r * 72;
      slots.push({
        row: r,
        col: c,
        index: r * 4 + c,
        x,
        y,
        w: 54,
        h: 58,
        cx: x + 27,
        cy: y + 29,
        coveredLanes: covered[c],
      });
    }
  }
  L.towerSlots = slots;
  return L;
}

describe('《蜀道守卫》配置完整性与数值平衡验证', () => {
  it('校验英雄、技能牌库、防御塔与12节点天赋树规模符合方案约束', () => {
    expect(HERO_ORDER.length).toBe(3);
    expect(TOWER_ORDER.length).toBe(6);
    expect(TALENTS.length).toBe(12);
    expect(DIFFICULTIES.length).toBe(5);

    for (const hid of HERO_ORDER) {
      const exclusive = SKILL_CARDS.filter((c) => c.heroId === hid);
      expect(exclusive.length).toBe(9);
      expect(HEROES[hid].promotions.length).toBe(2);
    }
    expect(SKILL_CARDS.filter((c) => c.heroId === 'common').length).toBe(6);
    expect(SKILL_CARDS.filter((c) => c.heroId === 'tome').length).toBe(3);
  });

  it('校验前3波无词缀教学曲线、第5/10波精英、第15波BOSS与无尽波次扩展', () => {
    for (let w = 1; w <= 3; w++) {
      const wd = buildWaveDef(w, 5);
      expect(wd.isElite).toBe(false);
      expect(wd.isBoss).toBe(false);
      for (const g of wd.groups) {
        expect(g.affixes.length).toBe(0);
      }
    }
    expect(buildWaveDef(5, 1).isElite).toBe(true);
    expect(buildWaveDef(10, 1).isElite).toBe(true);
    expect(buildWaveDef(15, 1).isBoss).toBe(true);
    expect(buildWaveDef(20, 5).isBoss).toBe(true);
  });

  it('校验召唤递增费用、拖拽同星合成、卖塔70%返还、兵符套装与挑战门进退', () => {
    const L = createTestLayout();
    const state = createRuntimeState({ ...DEFAULT_RULES, startGold: 200 }, L);
    startNewMatch(state, L);

    expect(getCurrentSummonCost(state)).toBe(10);
    expect(summonRandomTower(state, L)).toBe(true);
    expect(getCurrentSummonCost(state)).toBe(15);

    // 强制放置两座同款 1★ 箭楼验证合成 2★ 与出售返还
    state.towers[0] = {
      uid: 101,
      slotIndex: 0,
      id: 'arrow',
      star: 1,
      investedGold: 10,
      cooldown: 0,
      shotCount: 0,
      recoil: 0,
      muzzleFlash: 0,
      fireAngle: 0,
    };
    state.towers[1] = {
      uid: 102,
      slotIndex: 1,
      id: 'arrow',
      star: 1,
      investedGold: 15,
      cooldown: 0,
      shotCount: 0,
      recoil: 0,
      muzzleFlash: 0,
      fireAngle: 0,
    };
    expect(mergeOrSwapTowers(state, 0, 1, L)).toBe(true);
    expect(state.towers[0]).toBeNull();
    expect(state.towers[1]?.star).toBe(2);
    expect(state.towers[1]?.investedGold).toBe(25);

    const goldBeforeSell = state.gold;
    expect(sellTower(state, 1, L)).toBe(true);
    expect(state.gold - goldBeforeSell).toBe(18); // round(25 * 0.7) = 18

    // 验证兵符红点检测与镇岳两件套激活
    state.materials = { xuantie: 4, chitong: 1, longlin: 1, fengyu: 0 };
    expect(getCraftableEquips(state)).toContain('xuantie_armor');
    expect(craftEquipment(state, 'xuantie_armor', L)).toBe(true);
    expect(craftEquipment(state, 'lieshi_shield', L)).toBe(true);
    expect(hasEquipSet(state, 'zhenyue')).toBe(true);

    // 验证挑战门第3波开启与随时弃票撤回
    state.wave = 3;
    expect(startChallengeDuel(state)).toBe(true);
    expect(state.hero.inChallenge).toBe(true);
    retreatFromChallenge(state);
    expect(state.hero.inChallenge).toBe(false);
    expect(state.challenge.cooldownWaves).toBe(1);
  });

  it('全流程模拟三大英雄 15 波难1对局：验证 10 级觉醒触发且单局时长落在 3–7 分钟区间', () => {
    for (const heroId of HERO_ORDER) {
      const L = createTestLayout();
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      state.save.selectedHero = heroId;
      state.save.unlockedHeroes = ['shield', 'ranger', 'mage'];
      startNewMatch(state, L, undefined, 1);

      let simSeconds = 0;
      const step = 0.05;
      let autoAcc = 0;

      while (state.phase === 'playing' && simSeconds < 600) {
        updateSimulation(state, step, L);
        simSeconds += step;
        autoAcc += step;
        if (autoAcc >= 0.15) {
          autoAcc = 0;
          runAutoplayStep(state, L);
        }
      }

      expect(state.phase).toBe('won');
      expect(state.hero.level).toBeGreaterThanOrEqual(10);
      expect(state.hero.promotion).not.toBeNull();
      // Real time at normal speed; the final boss alone takes about a minute
      expect(simSeconds).toBeGreaterThanOrEqual(180);
      expect(simSeconds).toBeLessThanOrEqual(420);
    }
  });

  it('敌人再多，大招也不能一个接一个地放，而单次威力要远高于普攻', () => {
    for (const heroId of HERO_ORDER) {
      const L = createTestLayout();
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      state.save.selectedHero = heroId;
      state.save.unlockedHeroes = ['shield', 'ranger', 'mage'];
      startNewMatch(state, L);
      beginWaveCombat(state, false, L);
      while (state.enemies.length === 0) updateSimulation(state, 0.05, L);
      // A crowd that cannot die, packed around the hero: every hit earns energy from many enemies
      const model = state.enemies[0];
      state.enemies = Array.from({ length: 18 }, (_, i) => ({
        ...model,
        uid: 9000 + i,
        lane: (i % 3) as 0 | 1 | 2,
        x: L.laneCenters[i % 3],
        y: L.heroY - 40 - i * 6,
        hp: 1e7,
        maxHp: 1e7,
        atk: 0,
        speed: 0,
      }));
      state.spawnQueue = [];
      const { hero } = state;
      const casts: number[] = [];
      for (let t = 0; t < 40; t += 0.05) {
        updateSimulation(state, 0.05, L);
        if (hero.ultEnergy >= hero.ultMax) {
          const health = () => state.enemies.reduce((sum, e) => sum + e.hp, 0);
          const before = health();
          triggerHeroUltimate(state, L);
          casts.push(t);
          // Everything the hero does on the field is scaled by the same factor
          if (heroId === 'shield') {
            expect(before - health()).toBeGreaterThan(hero.atk * HEROES[heroId].fieldDmg * 8 * 18);
          }
        }
      }
      expect(casts.length, heroId).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < casts.length; i++) expect(casts[i] - casts[i - 1], heroId).toBeGreaterThan(7);
    }
  });

  it('校验小兵4拍行走+挥武攻击序列帧状态机，以及六大防御塔专属投射物与兵营跑动出兵', () => {
    // 1. 验证 4 拍行走序列帧 [0, 1, 2, 1] 与攻击帧 [3]
    expect(resolveUnitAnimPose(0.2, true, 0, 1).frameIndex).toBe(0);
    expect(resolveUnitAnimPose(1.2, true, 0, 1).frameIndex).toBe(1);
    expect(resolveUnitAnimPose(2.2, true, 0, 1).frameIndex).toBe(2);
    expect(resolveUnitAnimPose(3.2, true, 0, 1).frameIndex).toBe(1);
    expect(resolveUnitAnimPose(1.2, false, 0.25, 1).frameIndex).toBe(3);

    // 2. 验证 6 座防御塔发射对应实体投射物（含抛物线 arcHeight 与雷珠闪电链）及兵营出帐跑动
    const L = createTestLayout();
    const state = createRuntimeState({ ...DEFAULT_RULES }, L);
    startNewMatch(state, L);
    beginWaveCombat(state, false, L);

    (['arrow', 'cannon', 'ice', 'thunder', 'poison', 'barracks'] as const).forEach((tid, idx) => {
      state.towers[idx] = {
        uid: 500 + idx,
        slotIndex: idx,
        id: tid,
        star: 3,
        investedGold: 30,
        cooldown: 0.05,
        shotCount: 2,
        recoil: 0,
        muzzleFlash: 0,
        fireAngle: 0,
      };
    });

    const seenKinds = new Set<string>();
    let sawSoldierRunning = false;
    let sawParabolicArc = false;

    for (let t = 0; t < 60; t++) {
      updateSimulation(state, 0.05, L);
      for (const p of state.projectiles) {
        seenKinds.add(p.kind);
        if (p.arcHeight > 0 && p.groundY > p.y) {
          sawParabolicArc = true;
        }
      }
      for (const s of state.soldiers) {
        if (s.isMoving) sawSoldierRunning = true;
      }
    }

    expect(seenKinds.has('arrow')).toBe(true);
    expect(seenKinds.has('cannon')).toBe(true);
    expect(seenKinds.has('ice')).toBe(true);
    expect(seenKinds.has('thunder_orb')).toBe(true);
    expect(seenKinds.has('poison')).toBe(true);
    expect(sawParabolicArc).toBe(true);
    expect(sawSoldierRunning).toBe(true);
  });
});
