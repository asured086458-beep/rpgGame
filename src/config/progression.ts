import { PetDef, PetId, SaveData, TalentDef } from '../types';
import { PALETTE } from './palette';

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
  { id: 't_gold', branch: 'defense', name: '军资充盈', desc: '开局初始金币 +8 / 级', maxLevel: 3, baseCost: 30, costStep: 25 },
  { id: 't_gate', branch: 'defense', name: '坚城铁壁', desc: '城门耐久上限 +12 / 级', maxLevel: 3, baseCost: 30, costStep: 25 },
  { id: 't_interest', branch: 'defense', name: '蜀锦钱庄', desc: '每波利息封顶 +6 / 级', maxLevel: 3, baseCost: 40, costStep: 30 },
  { id: 't_refund', branch: 'defense', name: '善贾精算', desc: '卖塔返还比例 +4% / 级', maxLevel: 3, baseCost: 45, costStep: 35 },

  // 兵工支
  { id: 't_phys', branch: 'arsenal', name: '箭石精工', desc: '箭楼与石炮伤害 +8% / 级', maxLevel: 3, baseCost: 35, costStep: 30 },
  { id: 't_magic', branch: 'arsenal', name: '奇门灵枢', desc: '冰塔/雷坛/毒鼎伤害 +8% / 级', maxLevel: 3, baseCost: 35, costStep: 30 },
  { id: 't_barracks', branch: 'arsenal', name: '虎贲卫营', desc: '兵营卫兵生命与攻击 +12% / 级', maxLevel: 3, baseCost: 40, costStep: 30 },
  { id: 't_lucky', branch: 'arsenal', name: '天工吉兆', desc: '召唤直接出 2★ 防御塔概率 +5% / 级', maxLevel: 3, baseCost: 55, costStep: 45 },

  // 将魂支
  { id: 't_hero', branch: 'heroic', name: '将星砥砺', desc: '英雄生命与攻击 +8% / 级', maxLevel: 3, baseCost: 35, costStep: 30 },
  { id: 't_exp', branch: 'heroic', name: '悟道神速', desc: '局内经验获取 +10% / 级', maxLevel: 3, baseCost: 40, costStep: 35 },
  { id: 't_trial', branch: 'heroic', name: '试炼猎手', desc: '对挑战门BOSS伤害 +12% / 级', maxLevel: 3, baseCost: 45, costStep: 35 },
  { id: 't_forge', branch: 'heroic', name: '洪炉赐宝', desc: '开局随机获赠锻造材料（满级必含稀有）', maxLevel: 2, baseCost: 65, costStep: 65 },
];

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

export function createDefaultSave(): SaveData {
  return {
    settings: { musicOn: true, sfxOn: true, vibrateOn: true, speedMult: 1 },
    guideDone: false,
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
  };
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
