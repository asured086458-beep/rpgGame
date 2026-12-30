import { describe, expect, it } from 'vitest';
import { EQUIP_ORDER, EQUIP_PAIRS } from '../src/config/equipments';
import { HERO_ORDER, HEROES, SKILL_CARDS } from '../src/config/heroes';
import { TOWER_ORDER } from '../src/config/towers';
import { ORDEALS } from '../src/config/waves';
import {
  beginWaveCombat,
  concludeMatch,
  createRuntimeState,
  DEFAULT_RULES,
  startNewMatch,
  updateSimulation,
} from '../src/core/engine';
import { LayoutMetrics } from '../src/core/layout';
import { getDailyPlan } from '../src/core/match';
import { BattleModal, GuideStep, RuntimeState, TitleModal } from '../src/core/state';
import { affairsPanelRect } from '../src/render/affairs';
import { describeGuide } from '../src/render/guide';
import { wrapText } from '../src/render/text';
import { renderFullGame } from '../src/render/ui';
import { HeroId, TowerId } from '../src/types';
import { createLayoutAudit } from './support/layoutAudit';
import { createLayout } from './support/referencePlayer';

const SCREENS = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
];

/** Draws one frame and reports every text that is cut off, hidden or on top of another one. */
function audit(state: RuntimeState, L: LayoutMetrics): { problems: string[]; texts: string[] } {
  const a = createLayoutAudit(L.W, L.H);
  // Toasts pass over other things on purpose and have a test of their own
  state.toastTimer = 0;
  renderFullGame(a.g, { width: L.cssW, height: L.cssH } as HTMLCanvasElement, state, L, {}, 1.2);
  return { problems: a.problems(), texts: a.texts() };
}

function onEveryScreen(check: (L: LayoutMetrics, report: (where: string, state: RuntimeState) => void) => void): void {
  const found: string[] = [];
  for (const [w, h] of SCREENS) {
    const L = createLayout(w, h);
    check(L, (where, state) => {
      for (const p of audit(state, L).problems) found.push(`${w}×${h} ${where}：${p}`);
    });
  }
  expect(found.slice(0, 12).join('\n')).toBe('');
}

function createMatch(L: LayoutMetrics, hero: HeroId = 'shield'): RuntimeState {
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save.guideDone = true;
  state.save.unlockedHeroes = [...HERO_ORDER];
  state.save.selectedHero = hero;
  startNewMatch(state, L, undefined, 1);
  return state;
}

function placeTower(state: RuntimeState, slotIndex: number, id: TowerId, star: number): void {
  state.towers[slotIndex] = {
    uid: 100 + slotIndex,
    slotIndex,
    id,
    star,
    investedGold: 30,
    cooldown: 0,
    shotCount: 0,
    recoil: 0,
    muzzleFlash: 0,
    fireAngle: 0,
  };
}

describe('界面文字', () => {
  it('检查器能认出出框、被盖住和重叠的文字', () => {
    const a = createLayoutAudit(390, 844);
    const box = (x: number, y: number, w: number, h: number) => {
      a.g.beginPath();
      a.g.moveTo(x, y);
      a.g.arcTo(x + w, y, x + w, y + h, 4);
      a.g.arcTo(x, y + h, x, y, 4);
      a.g.fill();
    };
    a.g.font = 'bold 12px x';
    box(20, 20, 200, 100);
    a.g.textAlign = 'left';
    a.g.fillText('放得下', 30, 40);
    expect(a.problems()).toHaveLength(0);
    a.g.textAlign = 'center';
    a.g.fillText('对齐方式不对的文字', 30, 60);
    expect(a.problems().join()).toContain('左侧超出');
    a.g.textAlign = 'left';
    a.g.fillText('压在按钮下', 30, 95);
    box(25, 88, 100, 26);
    expect(a.problems().join()).toContain('被按钮盖住');
    a.g.fillText('放得下吗', 32, 42);
    expect(a.problems().join()).toContain('重叠');
  });

  it('换行后标点不会跑到行首', () => {
    const text = '命中挂3秒「五行符印」，引爆额外法伤（单挑延迟自爆）；坐镇时全塔伤+13%';
    for (let width = 4; width < 30; width++) {
      const lines = wrapText(text, width, (s) => s.length);
      expect(lines.join('')).toBe(text);
      expect(lines.filter((ln) => /^[，；）」]/.test(ln)).join()).toBe('');
    }
  });

  it('主城的全部窗口', () => {
    onEveryScreen((L, report) => {
      for (const owned of [false, true]) {
        const state = createRuntimeState({ ...DEFAULT_RULES }, L);
        if (owned) {
          state.save.unlockedHeroes = [...HERO_ORDER];
          state.save.unlockedPets = ['qilin', 'xuanwu', 'baihu'];
          state.save.petLevels = { qilin: 4, xuanwu: 4, baihu: 5 };
          state.save.equipCodex = [...EQUIP_ORDER];
          state.save.merit = 123456;
          state.save.maxUnlockedDiff = 5;
          state.save.selectedDiff = 5;
        }
        const windows: TitleModal[] = ['none', 'settings', 'heroes', 'pets', 'talents', 'codex'];
        for (const titleModal of windows) {
          state.titleModal = titleModal;
          for (const tab of titleModal === 'codex' ? (['equip', 'tower'] as const) : (['equip'] as const)) {
            state.codexTab = tab;
            for (const id of tab === 'tower' ? TOWER_ORDER : TOWER_ORDER.slice(0, 1)) {
              state.codexTower = id;
              report(`${titleModal} ${tab} ${id} ${owned ? '已解锁' : '新账号'}`, state);
            }
          }
        }
      }
    });
  });

  it('三位英雄的觉醒窗口和战局常驻界面', () => {
    onEveryScreen((L, report) => {
      for (const hero of HERO_ORDER) {
        const state = createMatch(L, hero);
        report(`${hero} 开局`, state);
        state.battleModal = 'promotion';
        report(`${hero} 觉醒`, state);
        state.battleModal = 'none';
        for (const p of HEROES[hero].promotions) {
          Object.assign(state.hero, { promotion: p.id, level: 12 });
          state.wave = 15;
          state.gold = 1234;
          report(`${p.name} 后期`, state);
        }
      }
    });
  });

  it('每一张强化牌', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      state.battleModal = 'levelup';
      state.hero.level = 12;
      for (let i = 0; i < SKILL_CARDS.length; i += 3) {
        state.currentCardChoices = SKILL_CARDS.slice(i, i + 3).map((c) => c.id);
        report(`强化牌 ${state.currentCardChoices.join()}`, state);
      }
    });
  });

  it('战局中的其余窗口，包括强化牌和兵符很多的时候', () => {
    onEveryScreen((L, report) => {
      for (const hero of HERO_ORDER) {
        const state = createMatch(L, hero);
        const windows: BattleModal[] = ['draft', 'forge', 'affix', 'revive', 'pause', 'confirm_restart', 'confirm_quit'];
        for (const rich of [false, true]) {
          if (rich) {
            for (const c of SKILL_CARDS) {
              if (c.heroId === hero || c.heroId === 'common') state.cardStacks[c.id] = Math.min(c.maxStacks, 3);
            }
            state.craftedEquips = EQUIP_PAIRS.map((pair, i) => pair[i % 2]);
            state.refineLevel = 9;
            for (const id of state.towerPool) state.refineLevels[id] = 3;
            for (const id of Object.keys(state.materials) as Array<keyof typeof state.materials>) state.materials[id] = 12;
            Object.assign(state.hero, { promotion: HEROES[hero].promotions[0].id, level: 14 });
          }
          for (const battleModal of windows) {
            state.battleModal = battleModal;
            for (const tab of battleModal === 'affix' ? (['affix', 'tower', 'build'] as const) : (['affix'] as const)) {
              state.affixTab = tab;
              for (const id of tab === 'tower' ? TOWER_ORDER : TOWER_ORDER.slice(0, 1)) {
                state.codexTower = id;
                report(`${battleModal} ${tab} ${id} ${hero} ${rich ? '后期' : '开局'}`, state);
              }
            }
          }
        }
      }
    });
  });

  it('六种塔在每一排的属性卡，三条特性都完整显示', () => {
    onEveryScreen((L, report) => {
      for (const id of TOWER_ORDER) {
        for (const slot of [0, 5, 11]) {
          for (const star of [1, 5]) {
            const state = createMatch(L);
            placeTower(state, slot, id, star);
            state.hero.lane = 0;
            state.selectedTowerSlot = slot;
            report(`${id} ${star}★ 塔位${slot}`, state);
          }
        }
      }
    });
  });

  it('教学气泡完整显示，路上没有敌人时不说敌人来了', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      for (const step of ['summon', 'merge', 'lane', 'ult'] as GuideStep[]) {
        state.guide = {
          done: { summon: false, merge: false, lane: false, ult: false },
          summons: 1,
          step,
          stepTime: 0,
          lane: 0,
        };
        report(`教学 ${step}`, state);
        if (step === 'lane') expect(describeGuide(state, L)!.text.includes('来了敌人')).toBe(false);
      }
    });
  });

  it('波次结算用提示条显示，并保留刚出现的消息', () => {
    const L = createLayout();
    const state = createMatch(L);
    const finish = (text: string, timer: number) => {
      Object.assign(state, { subPhase: 'combat', wave: 4, enemies: [], spawnQueue: [], toastText: text, toastTimer: timer });
      for (let i = 0; i < 120 && state.subPhase === 'combat'; i++) updateSimulation(state, 1 / 60, L);
      return state.toastText;
    };
    expect(finish('', 0)).toContain('第4波肃清');
    expect(state.floaters.some((f) => f.text.includes('肃清'))).toBe(false);
    expect(finish('获得锻造材料：玄铁×1', 2.2)).toContain('获得锻造材料：玄铁×1 第4波肃清');
  });

  it('挑战门和两种结算', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      for (let tier = 0; tier < 4; tier++) {
        Object.assign(state.challenge, { tierIndex: tier, active: false, cooldownWaves: 0 });
        state.wave = 9;
        state.gold = 500;
        report(`挑战门 ${tier}`, state);
        Object.assign(state.challenge, { active: true, timer: 19.9 });
        state.hero.inChallenge = true;
        for (const mode of ['normal', 'fierce'] as const) {
          for (const [charge, exposed, frontlineDanger] of [
            [0, 0, false],
            [0.9, 0, false],
            [0.3, 0, true],
            [0, 1, true],
          ] as const) {
            Object.assign(state.challenge, { mode, charge, exposed, frontlineDanger });
            report(`单挑 ${tier} ${mode} ${charge} ${exposed} ${frontlineDanger}`, state);
          }
        }
        state.hero.inChallenge = false;
      }
      for (const won of [true, false]) {
        for (const [doubled, daily] of [
          [false, false],
          [true, false],
          [false, true],
          [true, true],
        ]) {
          const end = createMatch(L, 'ranger');
          if (daily) end.daily = getDailyPlan('2026-1');
          Object.assign(end.hero, { promotion: 'duying', level: 13 });
          end.refineLevel = 6;
          end.damageStats.hero = 1234567;
          TOWER_ORDER.forEach((id, i) => {
            end.damageStats.towers[id] = 345678 * (i + 1);
          });
          concludeMatch(end, won);
          Object.assign(end.settlement!, { doubled, ordeals: 6 });
          report(`结算 ${won} ${doubled} ${daily}`, end);
        }
      }
    });
  });

  it('演武场的三个分页，词条没解锁、已解锁和全选', () => {
    onEveryScreen((L, report) => {
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      state.titleModal = 'daily';
      for (const arenaTab of ['daily', 'ordeal', 'rank'] as const) {
        state.arenaTab = arenaTab;
        for (const cleared of [false, true]) {
          Object.assign(state.save, { hardestCleared: cleared, bestOrdeals: cleared ? 6 : 0, maxUnlockedDiff: 5, selectedDiff: 5 });
          for (const ordeals of [[], ORDEALS.map((o) => o.id)]) {
            state.save.ordeals = ordeals;
            report(`演武场 ${arenaTab} ${cleared} ${ordeals.length}`, state);
          }
        }
      }
      state.titleModal = 'none';
      report('主城 全部词条', state);
    });
  });

  it('底部操作：指定、精锻、擂鼓和免费召唤的各种状态', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      state.wave = 9;
      state.towerPool.forEach((id, i) => placeTower(state, i, id, 3));
      for (const gold of [0, 999]) {
        state.gold = gold;
        for (const pickPanel of ['none', 'order', 'refine'] as const) {
          state.pickPanel = pickPanel;
          state.nextTower = null;
          report(`${pickPanel} ${gold}`, state);
          state.nextTower = 'thunder';
          report(`${pickPanel} ${gold} 已指定`, state);
        }
        state.pickPanel = 'none';
        Object.assign(state, { drumTimer: 5, drumCd: 11, freeSummonsUsed: 3 });
        report('擂鼓中', state);
        Object.assign(state, { drumTimer: 0, freeSummonsUsed: 1, freeSummonCooldownWaves: 2 });
        report('擂鼓冷却', state);
        state.drumCd = 0;
      }
      for (const m of Object.keys(state.materials) as Array<keyof typeof state.materials>) state.materials[m] = 12;
      report('可以锻造', state);
    });
  });

  it('城头军务：按钮、提示、面板的各种状态和战报里的床弩', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      const gates = L.laneCenters.map((x) => ({ left: x - 18, right: x + 18 }));
      expect(L.btnAffairs.x).toBeGreaterThan(gates[1].right);
      expect(L.btnAffairs.x + L.btnAffairs.w).toBeLessThan(gates[2].left);
      for (const wave of [2, 9, 14, 15]) {
        state.wave = wave;
        for (const [gold, level] of [
          [0, 0],
          [1234, 0],
          [99999, 3],
          [99999, 9],
        ]) {
          state.gold = gold;
          state.affairs.levels = {
            farm: Math.min(level, 4),
            taunt: Math.min(level, 5),
            bow: Math.min(level, 3),
            wall: Math.min(level, 4),
          };
          state.affairs.bowCds = Array.from({ length: Math.min(level, 3) }, () => 0);
          for (const tauntNext of [false, true]) {
            state.affairs.tauntNext = tauntNext;
            for (const pickPanel of ['none', 'affairs'] as const) {
              state.pickPanel = pickPanel;
              for (const active of [false, true]) {
                Object.assign(state.challenge, { active, timer: 19.9 });
                state.hero.inChallenge = active;
                report(`军务 第${wave}波 ${gold}金 ${level}级 ${tauntNext} ${pickPanel} 单挑${active}`, state);
              }
            }
          }
        }
      }
      const end = createMatch(L);
      end.damageStats.hero = 1234567;
      end.damageStats.bows = 234567;
      TOWER_ORDER.forEach((id) => {
        end.damageStats.towers[id] = 345678;
      });
      concludeMatch(end, true);
      report('结算 床弩', end);
    });
  });

  it('办完一件马上再打开面板，提示条不会盖住面板', () => {
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      const state = createMatch(L);
      Object.assign(state, { wave: 5, gold: 300, battleModal: 'none', pickPanel: 'affairs' });
      for (const active of [false, true]) {
        state.challenge.active = active;
        Object.assign(state, { toastText: '战书已下：第5波多来 8 敌，一个不漏才有军粮', toastTimer: 2 });
        // The audit cannot judge a toast, which lies over parts of the road, so only its place counts
        let toastY = -1;
        const g = new Proxy(createLayoutAudit(L.W, L.H).g as unknown as Record<string, unknown>, {
          get: (target, key: string) =>
            key === 'fillText'
              ? (text: string, _x: number, y: number) => {
                  if (text.startsWith('战书已下：')) toastY = y;
                }
              : target[key],
          set: (target, key: string, value) => {
            target[key] = value;
            return true;
          },
        }) as unknown as CanvasRenderingContext2D;
        renderFullGame(g, { width: L.cssW, height: L.cssH } as HTMLCanvasElement, state, L, {}, 1.2);
        expect(toastY).toBeGreaterThan(L.battleTop);
        expect(toastY + 8).toBeLessThan(affairsPanelRect(state, L).y);
      }
    }
  });

  it('首次提示只在能花钱的备战时出现', () => {
    const L = createLayout();
    const state = createMatch(L);
    const shown = () => audit(state, L).texts.some((t) => t.includes('屯田换长期收入'));
    Object.assign(state, { wave: 3, gold: 100, battleModal: 'none' });
    expect(shown()).toBe(true);
    state.gold = 5;
    expect(shown()).toBe(false);
    state.gold = 100;
    state.challenge.active = true;
    expect(shown()).toBe(false);
    state.challenge.active = false;
    state.save.tipsSeen = ['affairs'];
    expect(shown()).toBe(false);
  });

  it('最终首领的血条和每一段', () => {
    onEveryScreen((L, report) => {
      const state = createMatch(L);
      state.wave = 15;
      beginWaveCombat(state, false, L);
      state.spawnQueue = state.spawnQueue.filter((item) => item.archetype === 'boss').map((item) => ({ ...item, delay: 0 }));
      for (let i = 0; i < 20; i++) updateSimulation(state, 1 / 60, L);
      state.waveBanner = null;
      const { boss } = state.enemies.find((e) => e.isBoss)!;
      for (const phase of [1, 2, 3] as const) {
        for (const [lock, cast, spawnClock] of [
          [0, 0, 1],
          [1, 0, 1],
          [0, 1, 500],
        ]) {
          Object.assign(boss!, { phase, lock, cast });
          state.spawnClock = spawnClock;
          report(`首领 ${phase} ${lock} ${cast} ${spawnClock}`, state);
        }
      }
    });
  });
});
