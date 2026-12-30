import { HERO_ORDER } from '../config/heroes';
import {
  canBuyPet,
  canBuyTalent,
  getDailyKey,
  PET_ORDER,
  POOL_SIZE,
} from '../config/progression';
import { TOWER_ORDER, TOWERS } from '../config/towers';
import { ORDEALS } from '../config/waves';
import { TowerId } from '../types';
import { RandomSource, randomItem, shuffled } from './rng';
import { DailyPlan, DefeatAdvice, RuntimeState } from './state';

/** Difficulty of the daily match, whatever the player has unlocked. */
export const DAILY_DIFFICULTY = 3;

/** A usable line-up has a shooter for each immunity and one tower against flyers. */
export function isSoundLineup(pool: readonly TowerId[]): boolean {
  const shooters = pool.filter((id) => id !== 'barracks').map((id) => TOWERS[id]);
  return (
    shooters.some((t) => t.damageType === 'physical') &&
    shooters.some((t) => t.damageType === 'magic') &&
    shooters.some((t) => t.canHitAir)
  );
}

export function rollLineup(source: RandomSource): TowerId[] {
  for (;;) {
    const picks = shuffled(source, TOWER_ORDER).slice(0, POOL_SIZE);
    if (isSoundLineup(picks)) return TOWER_ORDER.filter((id) => picks.includes(id));
  }
}

/** Everything about the daily match follows from the date, so all players get the same one. */
export function getDailyPlan(key: string = getDailyKey()): DailyPlan {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  const source: RandomSource = { rng: hash };
  const picked = shuffled(source, ORDEALS).slice(0, 2);
  return {
    key,
    seed: hash,
    heroId: randomItem(source, HERO_ORDER),
    petId: randomItem(source, PET_ORDER),
    pool: rollLineup(source),
    ordeals: ORDEALS.filter((o) => picked.includes(o)).map((o) => o.id),
  };
}

/** Waves count most, then what is left of the gate, duels and kills. */
export function getDailyScore(state: RuntimeState, won: boolean, wavesCleared: number): number {
  const gate = won ? Math.round((state.gateHp / Math.max(1, state.gateMaxHp)) * 2000) : 0;
  return wavesCleared * 1000 + gate + state.challengesWon * 200 + state.kills * 5;
}

const LOSS_ADVICE: Record<string, { reason: string; tip: string }> = {
  boss: {
    reason: '魔尊攻破了城门',
    tip: '魔尊蓄力裂地时放大招能打断它；进第15波前把大招留满，兵营和英雄一起守中路。',
  },
  flying: {
    reason: '飞行敌军漏得最多',
    tip: '石炮和兵营打不到飞行敌军。布阵时至少带箭楼、冰塔、雷坛、毒鼎中的两种。',
  },
  phys_immune: {
    reason: '物免敌军漏得最多',
    tip: '物免敌军只怕法术：布阵带上冰塔、雷坛或毒鼎，并优先把它们合到3★。',
  },
  magic_immune: {
    reason: '魔免敌军漏得最多',
    tip: '魔免敌军只怕物理：布阵带上箭楼或石炮，并优先把它们合到3★。',
  },
  elite: {
    reason: '精英敌军漏得最多',
    tip: '精英进场后擂鼓强攻，再把英雄换到它那一路挡住，等大招满了就放。',
  },
  taunted: {
    reason: '战书引来的敌军漏得最多',
    tip: '塔还压不住当前这波时先别下战书；带战旗的敌军用集火令优先打，漏一个就没有军粮。',
  },
  fast: {
    reason: '疾行敌军漏得最多',
    tip: '冰塔能把疾行敌军减速近一半；英雄要提前换到它们冲来的那一路。',
  },
  normal: {
    reason: '小兵一路冲到了城门',
    tip: '塔的星级不够：用「指定」召唤手里缺的那一座，尽快合出3★塔。',
  },
};

/** Looks at what broke the gate and what the player left unused. */
export function getDefeatAdvice(state: RuntimeState): DefeatAdvice {
  const { save } = state;
  let worst = 'normal';
  let most = 0;
  for (const kind of Object.keys(state.gateLosses)) {
    if (state.gateLosses[kind] > most) {
      most = state.gateLosses[kind];
      worst = kind;
    }
  }
  let advice = LOSS_ADVICE[worst] || LOSS_ADVICE.normal;
  if (state.gold >= 200) {
    advice = {
      reason: `还有 ${state.gold} 金没有花掉`,
      tip: '金币留在手里只有少量利息：可以召唤新塔、精锻主力塔，或进挑战门换稀有材料。',
    };
  }
  // The daily match ignores permanent upgrades, so there is nothing to send the player to
  if (state.daily) return { ...advice, jump: 'daily', jumpLabel: '查看今日阵局' };
  if (canBuyTalent(save)) return { ...advice, jump: 'talents', jumpLabel: '功勋够了，去升天赋' };
  if (canBuyPet(save)) return { ...advice, jump: 'pets', jumpLabel: '功勋够了，去升灵兽' };
  return { ...advice, jump: 'codex', jumpLabel: '领补给，攒功勋' };
}
