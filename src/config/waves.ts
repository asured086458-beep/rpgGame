import {
  AffixDef,
  AffixId,
  ChallengeBossDef,
  DifficultyDef,
  DuelModeDef,
  DuelModeId,
  OrdealDef,
  WaveDef,
} from '../types';
import { PALETTE } from './palette';

export const AFFIXES: Record<AffixId, AffixDef> = {
  fast: {
    id: 'fast',
    name: '疾行',
    shortTag: '快',
    color: PALETTE.goldDark,
    desc: '移速提升45%，冲阵极快',
  },
  flying: {
    id: 'flying',
    name: '飞行',
    shortTag: '空',
    color: PALETTE.frostJade,
    desc: '低空掠阵，石炮与兵营卫兵无法命中，可直接飞越城前阻挡',
  },
  magic_immune: {
    id: 'magic_immune',
    name: '魔免',
    shortTag: '魔免',
    color: PALETTE.slateDark,
    desc: '减免80%法术伤害，需靠箭楼、石炮、兵营或物理英雄击破',
  },
  phys_immune: {
    id: 'phys_immune',
    name: '物免',
    shortTag: '物免',
    color: PALETTE.wood,
    desc: '减免80%物理伤害，需靠雷坛、冰塔、毒鼎或法术真伤击破',
  },
  shield: {
    id: 'shield',
    name: '护盾',
    shortTag: '盾',
    color: PALETTE.shieldStone,
    desc: '登场自带55%最大生命护盾，集火时破盾加倍',
  },
  split: {
    id: 'split',
    name: '分裂',
    shortTag: '裂',
    color: PALETTE.mintForest,
    desc: '阵亡时在原地分裂出2只迅捷小魔卒',
  },
  healer: {
    id: 'healer',
    name: '治疗',
    shortTag: '疗',
    color: PALETTE.hpGreen,
    desc: '每2秒为周围友军回复生命（中毒或被集火时失效）',
  },
};

export const DIFFICULTIES: DifficultyDef[] = [
  {
    level: 1,
    name: '难1·初守剑门',
    subtitle: '新手友好 · 前3波纯教学，第5波首见精英',
    hpMult: 1.75,
    hpGrowth: 0.56,
    bossHp: 27,
    atkMult: 1.2,
    speedMult: 1.12,
    gateMult: 1.5,
    rewardMult: 1.0,
    unlockedAffixes: ['fast', 'shield'],
    introNote: '词缀：疾行 / 护盾',
  },
  {
    level: 2,
    name: '难2·飞鸢掠峡',
    subtitle: '引入飞行与分裂怪，考验防空与AOE配置',
    hpMult: 1.85,
    hpGrowth: 0.59,
    bossHp: 21,
    atkMult: 1.35,
    speedMult: 1.23,
    gateMult: 2.05,
    rewardMult: 1.2,
    unlockedAffixes: ['fast', 'shield', 'flying', 'split'],
    introNote: '新增词缀：飞行 / 分裂',
  },
  {
    level: 3,
    name: '难3·重甲迷阵',
    subtitle: '引入物免铁卫，需物理与法术混合布阵',
    hpMult: 1.9,
    hpGrowth: 0.61,
    bossHp: 20,
    atkMult: 1.5,
    speedMult: 1.31,
    gateMult: 2.5,
    rewardMult: 1.4,
    unlockedAffixes: ['fast', 'shield', 'flying', 'split', 'phys_immune'],
    introNote: '新增词缀：物免',
  },
  {
    level: 4,
    name: '难4·破法魔潮',
    subtitle: '引入魔免魔像，考验多系塔位协同',
    hpMult: 1.9,
    hpGrowth: 0.62,
    bossHp: 18,
    atkMult: 1.65,
    speedMult: 1.39,
    gateMult: 2.95,
    rewardMult: 1.6,
    unlockedAffixes: ['fast', 'shield', 'flying', 'split', 'phys_immune', 'magic_immune'],
    introNote: '新增词缀：魔免',
  },
  {
    level: 5,
    name: '难5·九幽决战',
    subtitle: '全词缀解锁 + 随军巫医回血，需毒鼎禁疗与挑战神装',
    hpMult: 1.9,
    hpGrowth: 0.66,
    bossHp: 17,
    atkMult: 1.8,
    speedMult: 1.47,
    gateMult: 3.4,
    rewardMult: 1.8,
    unlockedAffixes: ['fast', 'shield', 'flying', 'split', 'phys_immune', 'magic_immune', 'healer'],
    introNote: '全7大词缀齐出（含治疗巫医）',
  },
];

/** Endless waves up to this one follow the normal curve; from the next one on enemies go berserk. */
export const LAST_CALM_WAVE = 20;

/** Extra strength of endless enemies; it compounds, so every run comes to an end. */
export function getFrenzy(wave: number): { level: number; hp: number; atk: number; speed: number } {
  const level = Math.max(0, wave - LAST_CALM_WAVE);
  return {
    level,
    hp: Math.pow(1.12, level),
    atk: 1 + level * 0.3,
    speed: Math.min(1.8, 1 + level * 0.06),
  };
}

/** A duel that is not decided by then counts as lost. */
export const DUEL_TIME_LIMIT = 20;

export const DUEL_MODES: Record<DuelModeId, DuelModeDef> = {
  normal: {
    id: 'normal',
    name: '普通',
    ticketMult: 1,
    hpMult: 1,
    hitPct: 0.06,
    heavyPct: 0.74,
    skillGap: 2.6,
    rewardMult: 1,
    extraRare: 0,
  },
  fierce: {
    id: 'fierce',
    name: '凶险',
    ticketMult: 1.2,
    hpMult: 1.5,
    hitPct: 0.09,
    heavyPct: 1.1,
    skillGap: 1.2,
    rewardMult: 2,
    extraRare: 1,
  },
};

export const ORDEALS: OrdealDef[] = [
  { id: 'stout', name: '铁骨', desc: '敌军气血 +20%' },
  { id: 'swift', name: '疾风', desc: '敌军移速 +12%' },
  { id: 'fierce', name: '凶煞', desc: '敌军攻击与撞门伤害 +30%' },
  { id: 'costly', name: '粮草吃紧', desc: '每次召唤后多涨 1 金' },
  { id: 'hasty', name: '兵临城下', desc: '每波备战只有 4 秒' },
  { id: 'ruined', name: '残垣', desc: '城门耐久上限 -35' },
];

/** Extra merit per active ordeal. */
export const ORDEAL_MERIT = 0.25;

export const CHALLENGE_BOSSES: ChallengeBossDef[] = [
  {
    tier: 1,
    name: '玄甲镇狱兽',
    ticketCost: 22,
    hp: 620,
    rewardGold: 45,
    rewardExp: 95,
    rareDrops: 2,
    soulReward: 15,
  },
  {
    tier: 2,
    name: '赤焰穷奇兽',
    ticketCost: 34,
    hp: 1280,
    rewardGold: 70,
    rewardExp: 150,
    rareDrops: 2,
    soulReward: 25,
  },
  {
    tier: 3,
    name: '惊雷饕餮王',
    ticketCost: 48,
    hp: 2250,
    rewardGold: 105,
    rewardExp: 220,
    rareDrops: 3,
    soulReward: 35,
  },
  {
    tier: 4,
    name: '太古混沌尊',
    ticketCost: 64,
    hp: 3600,
    rewardGold: 150,
    rewardExp: 310,
    rareDrops: 3,
    soulReward: 50,
  },
];

/**
 * 构建 15 波标准波次 + 无尽模式动态生成波次
 * 严格遵循：前 3 波纯教学无词缀，第 5 / 10 波精英，第 15 波终极 BOSS，难1全流程 3~5 分钟，高难度 5~9 分钟
 */
export function buildWaveDef(waveNum: number, difficultyLevel: number): WaveDef {
  const diff = DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, difficultyLevel - 1))];
  const allowed = new Set<AffixId>(diff.unlockedAffixes);
  const pickAffixes = (candidates: AffixId[]): AffixId[] =>
    candidates.filter((a) => allowed.has(a));

  if (waveNum <= 3) {
    // 前 3 波：压低难度，只教召唤与拖拽合成
    const counts = [6, 8, 10];
    const hpMults = [0.78, 0.92, 1.08];
    return {
      wave: waveNum,
      title: `第${waveNum}波 · 前哨试探`,
      isElite: false,
      isBoss: false,
      rewardGold: 18 + waveNum * 4,
      groups: [
        {
          archetype: 'grunt',
          count: counts[waveNum - 1],
          affixes: [],
          hpMult: hpMults[waveNum - 1],
          speedMult: 0.92,
        },
      ],
    };
  }

  if (waveNum === 4) {
    return {
      wave: 4,
      title: '第4波 · 轻骑急袭',
      isElite: false,
      isBoss: false,
      rewardGold: 32,
      groups: [
        { archetype: 'grunt', count: 7, affixes: [], hpMult: 1.25, speedMult: 1.0 },
        { archetype: 'runner', count: 5, affixes: pickAffixes(['fast']), hpMult: 1.0, speedMult: 1.2 },
      ],
    };
  }

  if (waveNum === 5) {
    return {
      wave: 5,
      title: '第5波 · 精英先锋',
      isElite: true,
      isBoss: false,
      rewardGold: 48,
      groups: [
        { archetype: 'grunt', count: 8, affixes: [], hpMult: 1.4, speedMult: 1.0 },
        {
          archetype: 'elite',
          skin: 'enemy_vanguard',
          count: 1,
          affixes: pickAffixes(['shield']),
          hpMult: 5.8,
          speedMult: 0.8,
        },
      ],
    };
  }

  if (waveNum === 6) {
    return {
      wave: 6,
      title: '第6波 · 飞羽奇袭',
      isElite: false,
      isBoss: false,
      rewardGold: 38,
      groups: [
        { archetype: 'grunt', count: 8, affixes: pickAffixes(['split']), hpMult: 1.55, speedMult: 1.0 },
        {
          archetype: allowed.has('flying') ? 'flyer' : 'runner',
          count: 5,
          affixes: pickAffixes(['flying']),
          hpMult: 1.3,
          speedMult: 1.12,
        },
      ],
    };
  }

  if (waveNum === 7) {
    return {
      wave: 7,
      title: '第7波 · 铁甲压境',
      isElite: false,
      isBoss: false,
      rewardGold: 42,
      groups: [
        {
          archetype: 'brute',
          count: 6,
          affixes: pickAffixes(['phys_immune', 'shield']).slice(0, 1),
          hpMult: 2.05,
          speedMult: 0.88,
        },
        { archetype: 'runner', count: 6, affixes: pickAffixes(['fast']), hpMult: 1.45, speedMult: 1.22 },
      ],
    };
  }

  if (waveNum === 8) {
    return {
      wave: 8,
      title: '第8波 · 破法魔影',
      isElite: false,
      isBoss: false,
      rewardGold: 45,
      groups: [
        {
          archetype: 'brute',
          count: 6,
          affixes: pickAffixes(['magic_immune', 'split']).slice(0, 1),
          hpMult: 2.25,
          speedMult: 0.92,
        },
        {
          archetype: 'shaman',
          count: 4,
          affixes: pickAffixes(['healer']),
          hpMult: 1.75,
          speedMult: 0.95,
        },
      ],
    };
  }

  if (waveNum === 9) {
    return {
      wave: 9,
      title: '第9波 · 三路合围',
      isElite: false,
      isBoss: false,
      rewardGold: 48,
      groups: [
        { archetype: 'grunt', count: 9, affixes: pickAffixes(['split']), hpMult: 2.2, speedMult: 1.05 },
        {
          archetype: allowed.has('flying') ? 'flyer' : 'runner',
          count: 6,
          affixes: pickAffixes(['flying', 'fast']).slice(0, 1),
          hpMult: 1.85,
          speedMult: 1.18,
        },
      ],
    };
  }

  if (waveNum === 10) {
    return {
      wave: 10,
      title: '第10波 · 双煞统领',
      isElite: true,
      isBoss: false,
      rewardGold: 68,
      groups: [
        { archetype: 'brute', count: 6, affixes: pickAffixes(['shield']), hpMult: 2.5, speedMult: 0.92 },
        {
          archetype: 'elite',
          skin: 'enemy_twin',
          count: 2,
          affixes: pickAffixes(['shield', 'fast']).slice(0, 2),
          hpMult: 8.5,
          speedMult: 0.85,
        },
      ],
    };
  }

  if (waveNum >= 11 && waveNum <= 14) {
    const step = waveNum - 10;
    const waveTitles = ['疾风破阵', '巫咒冥潮', '重铠洪流', '终战前夜'];
    const g1Affix: AffixId[] =
      step === 1
        ? pickAffixes(['fast', 'flying']).slice(0, 1)
        : step === 2
          ? pickAffixes(['phys_immune', 'healer']).slice(0, 1)
          : step === 3
            ? pickAffixes(['magic_immune', 'shield']).slice(0, 1)
            : pickAffixes(['split', 'shield']).slice(0, 2);
    return {
      wave: waveNum,
      title: `第${waveNum}波 · ${waveTitles[step - 1]}`,
      isElite: step === 4,
      isBoss: false,
      rewardGold: 52 + step * 5,
      groups: [
        {
          archetype: step % 2 === 1 && allowed.has('flying') ? 'flyer' : 'brute',
          count: 7 + step,
          affixes: g1Affix,
          hpMult: 2.7 + step * 0.45,
          speedMult: 1.02 + step * 0.03,
        },
        {
          archetype: step >= 2 ? 'shaman' : 'runner',
          count: 5 + step,
          affixes: pickAffixes(step >= 2 ? ['healer', 'fast'] : ['fast', 'split']).slice(0, 1),
          hpMult: 2.3 + step * 0.4,
          speedMult: 1.1,
        },
      ],
    };
  }

  if (waveNum === 15) {
    return {
      wave: 15,
      title: '第15波 · 九幽魔尊降临',
      isElite: true,
      isBoss: true,
      rewardGold: 120,
      groups: [
        {
          archetype: 'brute',
          count: 6,
          affixes: pickAffixes(['shield', 'healer']).slice(0, 1),
          hpMult: 4.2,
          speedMult: 0.96,
        },
        {
          archetype: 'elite',
          count: 2,
          affixes: pickAffixes(['fast', 'phys_immune']).slice(0, 1),
          hpMult: 10.5,
          speedMult: 0.9,
        },
        {
          archetype: 'boss',
          count: 1,
          affixes: ['shield'],
          hpMult: diff.bossHp,
          speedMult: 0.66,
        },
      ],
    };
  }

  // 无尽模式 (Wave 16+)
  const extra = waveNum - 15;
  const scale = Math.pow(1.17, extra) * 4.2;
  const isMilestoneBoss = waveNum % 5 === 0;
  const allAffixes: AffixId[] = ['fast', 'flying', 'phys_immune', 'magic_immune', 'shield', 'split', 'healer'];
  const rotA = allAffixes[waveNum % allAffixes.length];
  const rotB = allAffixes[(waveNum + 3) % allAffixes.length];

  const groups: WaveDef['groups'] = [
    {
      archetype: rotA === 'flying' ? 'flyer' : 'brute',
      count: Math.min(16, 9 + Math.floor(extra / 2)),
      affixes: [rotA],
      hpMult: scale,
      speedMult: Math.min(1.45, 1.05 + extra * 0.015),
    },
    {
      archetype: rotB === 'healer' ? 'shaman' : 'runner',
      count: Math.min(14, 7 + Math.floor(extra / 3)),
      affixes: [rotB],
      hpMult: scale * 0.85,
      speedMult: Math.min(1.5, 1.12 + extra * 0.015),
    },
  ];
  if (isMilestoneBoss) {
    groups.push({
      archetype: 'boss',
      count: 1,
      affixes: ['shield', rotA === 'shield' ? 'fast' : rotA],
      hpMult: scale * 8.5,
      speedMult: 0.72,
    });
  }
  return {
    wave: waveNum,
    title: isMilestoneBoss ? `无尽第${waveNum}波 · 魔尊再临` : `无尽第${waveNum}波 · 怒潮不息`,
    isElite: true,
    isBoss: isMilestoneBoss,
    rewardGold: 75 + Math.min(90, extra * 4),
    groups,
  };
}
