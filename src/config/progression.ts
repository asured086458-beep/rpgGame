import {
  AdSlot,
  DailyRecord,
  PetDef,
  PetId,
  SaveData,
  TalentDef,
  TowerId,
  WeeklyGoalDef,
  WeeklyGoalId,
  WeeklyProgress,
} from '../types';
import { PALETTE } from './palette';
import { TOWER_ORDER } from './towers';
import { ORDEALS } from './waves';

/** Tower types taken into a match, out of the six there are. */
export const POOL_SIZE = 4;
export const DEFAULT_PICKS: TowerId[] = ['arrow', 'cannon', 'ice', 'thunder'];

export const PET_ORDER: PetId[] = ['qilin', 'xuanwu', 'baihu'];

export const PETS: Record<PetId, PetDef> = {
  qilin: {
    id: 'qilin',
    name: '炎鬃幼麟',
    auraName: '疾火光环',
    desc: '跟随英雄提供攻速光环：英雄与同道防御塔攻速 +12%（每升1级+3.5%）',
    unlockCost: 0,
    accent: PALETTE.coral,
  },
  xuanwu: {
    id: 'xuanwu',
    name: '灵甲玄龟',
    auraName: '玄水护佑',
    desc: '英雄每秒回血 +2.5%（每级+0.7%），每波结束修复城门 4 血（每级+1）',
    unlockCost: 80,
    accent: PALETTE.mintForest,
  },
  baihu: {
    id: 'baihu',
    name: '霜啸白虎',
    auraName: '凛霜威压',
    desc: '英雄所在车道敌军移速 -18%（每级-3%），受全队伤害 +10%（每级+3%）',
    unlockCost: 120,
    accent: PALETTE.frostJade,
  },
};

/**
 * 局外轻天赋树：严格限定 12 个节点（3 支 × 4 节点）
 */
export const TALENTS: TalentDef[] = [
  // 守备支
  { id: 't_gold', branch: 'defense', name: '军资充盈', desc: '开局初始金币 +8 / 级', maxLevel: 3, baseCost: 30 },
  { id: 't_gate', branch: 'defense', name: '坚城铁壁', desc: '城门耐久上限 +12 / 级', maxLevel: 3, baseCost: 30 },
  { id: 't_interest', branch: 'defense', name: '蜀锦钱庄', desc: '每波利息封顶 +6 / 级', maxLevel: 3, baseCost: 40 },
  { id: 't_refund', branch: 'defense', name: '善贾精算', desc: '卖塔返还比例 +4% / 级', maxLevel: 3, baseCost: 45 },

  // 兵工支
  { id: 't_phys', branch: 'arsenal', name: '箭石精工', desc: '箭楼与石炮伤害 +8% / 级', maxLevel: 3, baseCost: 35 },
  { id: 't_magic', branch: 'arsenal', name: '奇门灵枢', desc: '冰塔/雷坛/毒鼎伤害 +8% / 级', maxLevel: 3, baseCost: 35 },
  { id: 't_barracks', branch: 'arsenal', name: '虎贲卫营', desc: '兵营卫兵生命与攻击 +12% / 级', maxLevel: 3, baseCost: 40 },
  { id: 't_lucky', branch: 'arsenal', name: '天工吉兆', desc: '召唤直接出 2★ 防御塔概率 +5% / 级', maxLevel: 3, baseCost: 55 },

  // 将魂支
  { id: 't_hero', branch: 'heroic', name: '将星砥砺', desc: '英雄生命与攻击 +8% / 级', maxLevel: 3, baseCost: 35 },
  { id: 't_exp', branch: 'heroic', name: '悟道神速', desc: '局内经验获取 +10% / 级', maxLevel: 3, baseCost: 40 },
  { id: 't_trial', branch: 'heroic', name: '试炼猎手', desc: '对挑战门BOSS伤害 +12% / 级', maxLevel: 3, baseCost: 45 },
  { id: 't_forge', branch: 'heroic', name: '洪炉赐宝', desc: '开局随机获赠锻造材料（满级必含稀有）', maxLevel: 2, baseCost: 65 },
];

/** Price of the next level relative to the first: a cheap start, then goals for many matches. */
const TALENT_COST_FACTORS = [1, 11, 41];

export function getTalentCost(talent: TalentDef, currentLevel: number): number {
  const factor = TALENT_COST_FACTORS[Math.min(currentLevel, TALENT_COST_FACTORS.length - 1)];
  return talent.baseCost * factor;
}

export const PET_MAX_LEVEL = 5;

export function getPetUpgradeCost(currentLevel: number): number {
  return 125 * currentLevel * currentLevel;
}

export function canBuyTalent(save: SaveData): boolean {
  return TALENTS.some((t) => {
    const lv = save.talents[t.id] || 0;
    return lv < t.maxLevel && save.merit >= getTalentCost(t, lv);
  });
}

export function canBuyPet(save: SaveData): boolean {
  return PET_ORDER.some((id) =>
    save.unlockedPets.includes(id)
      ? save.petLevels[id] < PET_MAX_LEVEL && save.merit >= getPetUpgradeCost(save.petLevels[id])
      : save.merit >= PETS[id].unlockCost,
  );
}

export const SAVE_STORAGE_KEY = 'shudao_shouwei_save_v1';

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Calendar day in Beijing time (YYYY-MM-DD); daily rewards reset at 00:00 UTC+8. */
export function getDailyKey(nowMs: number = Date.now()): string {
  return new Date(nowMs + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

/** True while at least one of today's daily rewards is still unclaimed. */
export function hasDailyRewardLeft(save: SaveData, nowMs: number = Date.now()): boolean {
  const today = getDailyKey(nowMs);
  return save.dailyClaims.free !== today || save.dailyClaims.ad !== today;
}

export const WEEKLY_GOALS: WeeklyGoalDef[] = [
  { id: 'win', name: '守关得胜 5 次', target: 5, reward: 200 },
  { id: 'duel', name: '击败挑战门首领 15 个', target: 15, reward: 150 },
  { id: 'craft', name: '锻造兵符 12 件', target: 12, reward: 150 },
];

/** Rewarded videos per day and slot; the counts start again at 00:00 Beijing time. */
export const AD_DAILY_LIMITS: Record<AdSlot, number> = {
  revive: 3,
  freeSummon: 12,
  heroRevive: 5,
  reroll: 6,
  trialHero: 3,
  dailySupply: 1,
  doubleCoins: 5,
};

export function getAdsLeft(save: SaveData, slot: AdSlot, nowMs: number = Date.now()): number {
  const used = save.adCounts.key === getDailyKey(nowMs) ? save.adCounts.counts[slot] || 0 : 0;
  return Math.max(0, AD_DAILY_LIMITS[slot] - used);
}

export function countAd(save: SaveData, slot: AdSlot, nowMs: number = Date.now()): void {
  const key = getDailyKey(nowMs);
  if (save.adCounts.key !== key) save.adCounts = { key, counts: {} };
  save.adCounts.counts[slot] = (save.adCounts.counts[slot] || 0) + 1;
}

/** Merit for finishing the daily match for the first time each day. */
export const DAILY_MATCH_REWARD = 60;

/** Today's daily match; an older day in the save counts as not played. */
export function getDailyRecord(save: SaveData, nowMs: number = Date.now()): DailyRecord {
  const key = getDailyKey(nowMs);
  return save.daily.key === key ? save.daily : { key, best: 0, plays: 0 };
}

/** Exactly POOL_SIZE different towers; anything else falls back to the default line-up. */
export function sanitizePicks(raw: unknown): TowerId[] {
  const picks = Array.isArray(raw) ? TOWER_ORDER.filter((id) => raw.includes(id)) : [];
  return picks.length === POOL_SIZE ? picks : [...DEFAULT_PICKS];
}

/** Monday of the current week in Beijing time; weekly goals reset when it changes. */
export function getWeekKey(nowMs: number = Date.now()): string {
  const day = new Date(nowMs + BEIJING_OFFSET_MS);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return getDailyKey(nowMs - sinceMonday * 24 * 60 * 60 * 1000);
}

/** This week's goals; an older week in the save counts as an empty one. */
export function getWeekly(save: SaveData, nowMs: number = Date.now()): WeeklyProgress {
  const key = getWeekKey(nowMs);
  return save.weekly.key === key ? save.weekly : { key, progress: {}, claimed: [] };
}

export function addWeeklyProgress(save: SaveData, id: WeeklyGoalId, nowMs: number = Date.now()): void {
  save.weekly = getWeekly(save, nowMs);
  save.weekly.progress[id] = (save.weekly.progress[id] || 0) + 1;
}

export function isWeeklyClaimable(save: SaveData, goal: WeeklyGoalDef, nowMs: number = Date.now()): boolean {
  const week = getWeekly(save, nowMs);
  return !week.claimed.includes(goal.id) && (week.progress[goal.id] || 0) >= goal.target;
}

/** Pays a finished goal once; returns the merit paid, 0 if there was nothing to claim. */
export function claimWeeklyGoal(save: SaveData, id: WeeklyGoalId, nowMs: number = Date.now()): number {
  const goal = WEEKLY_GOALS.find((g) => g.id === id);
  if (!goal || !isWeeklyClaimable(save, goal, nowMs)) return 0;
  save.weekly.claimed.push(id);
  save.merit += goal.reward;
  return goal.reward;
}

function parseWeekly(raw: unknown): WeeklyProgress {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<WeeklyProgress>;
  const progress: WeeklyProgress['progress'] = {};
  for (const { id } of WEEKLY_GOALS) {
    const n = Number(src.progress?.[id]);
    if (n > 0) progress[id] = Math.floor(n);
  }
  return {
    key: typeof src.key === 'string' ? src.key : '',
    progress,
    claimed: Array.isArray(src.claimed) ? src.claimed : [],
  };
}

export function createDefaultSave(): SaveData {
  return {
    settings: { musicOn: true, sfxOn: true, vibrateOn: true, speedMult: 1 },
    guideDone: false,
    tipsSeen: [],
    merit: 60,
    maxUnlockedDiff: 1,
    endlessUnlocked: false,
    bestEndlessWave: 0,
    unlockedHeroes: ['shield'],
    selectedHero: 'shield',
    selectedDiff: 1,
    selectedPet: 'qilin',
    unlockedPets: ['qilin'],
    petLevels: { qilin: 1, xuanwu: 1, baihu: 1 },
    talents: {},
    equipCodex: [],
    dailyClaims: {},
    weekly: { key: '', progress: {}, claimed: [] },
    towerPicks: [...DEFAULT_PICKS],
    hardestCleared: false,
    ordeals: [],
    bestOrdeals: 0,
    daily: { key: '', best: 0, plays: 0 },
    adCounts: { key: '', counts: {} },
  };
}

function parseDaily(raw: unknown): DailyRecord {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<DailyRecord>;
  return {
    key: typeof src.key === 'string' ? src.key : '',
    best: Math.max(0, Math.floor(Number(src.best) || 0)),
    plays: Math.max(0, Math.floor(Number(src.plays) || 0)),
  };
}

function parseAdCounts(raw: unknown): SaveData['adCounts'] {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<SaveData['adCounts']>;
  const counts: SaveData['adCounts']['counts'] = {};
  for (const slot of Object.keys(AD_DAILY_LIMITS) as AdSlot[]) {
    const n = Number(src.counts?.[slot]);
    if (n > 0) counts[slot] = Math.floor(n);
  }
  return { key: typeof src.key === 'string' ? src.key : '', counts };
}

export function loadSaveData(): SaveData {
  const def = createDefaultSave();
  try {
    if (typeof localStorage === 'undefined') return def;
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return def;
    const settings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    // Older saves have one 'muted' switch for all sound
    const soundDefault = settings.muted !== true;
    const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
    // Older saves have no tutorial flag: anyone who already earned something knows the game
    const playedBefore =
      (typeof parsed.merit === 'number' && parsed.merit !== def.merit) ||
      (Array.isArray(parsed.unlockedHeroes) && parsed.unlockedHeroes.length > 1);
    return {
      ...def,
      ...parsed,
      settings: {
        musicOn: flag(settings.musicOn, soundDefault),
        sfxOn: flag(settings.sfxOn, soundDefault),
        vibrateOn: flag(settings.vibrateOn, true),
        speedMult: settings.speedMult === 2 ? 2 : 1,
      },
      guideDone: flag(parsed.guideDone, playedBefore),
      tipsSeen: Array.isArray(parsed.tipsSeen) ? parsed.tipsSeen : [],
      petLevels: { ...def.petLevels, ...(parsed.petLevels || {}) },
      talents: { ...(parsed.talents || {}) },
      unlockedHeroes: Array.isArray(parsed.unlockedHeroes) && parsed.unlockedHeroes.length > 0
        ? parsed.unlockedHeroes
        : def.unlockedHeroes,
      unlockedPets: Array.isArray(parsed.unlockedPets) && parsed.unlockedPets.length > 0
        ? parsed.unlockedPets
        : def.unlockedPets,
      equipCodex: Array.isArray(parsed.equipCodex) ? parsed.equipCodex : [],
      dailyClaims: parsed.dailyClaims && typeof parsed.dailyClaims === 'object' ? parsed.dailyClaims : {},
      weekly: parseWeekly(parsed.weekly),
      towerPicks: sanitizePicks(parsed.towerPicks),
      hardestCleared: flag(parsed.hardestCleared, false),
      ordeals: Array.isArray(parsed.ordeals)
        ? ORDEALS.map((o) => o.id).filter((id) => parsed.ordeals.includes(id))
        : [],
      bestOrdeals: Math.max(0, Math.floor(Number(parsed.bestOrdeals) || 0)),
      daily: parseDaily(parsed.daily),
      adCounts: parseAdCounts(parsed.adCounts),
    };
  } catch {
    return def;
  }
}

export function persistSaveData(save: SaveData): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
    }
  } catch {
    // ignore storage quota errors
  }
}
