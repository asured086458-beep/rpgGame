import { EquipDef, EquipId, EquipSetDef, MaterialDef, MaterialId, SetId } from '../types';
import { PALETTE } from './palette';

export const MATERIAL_ORDER: MaterialId[] = ['xuantie', 'chitong', 'longlin', 'fengyu'];

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  xuantie: {
    id: 'xuantie',
    name: '玄铁',
    shortName: '铁',
    color: PALETTE.slateDark,
    rare: false,
  },
  chitong: {
    id: 'chitong',
    name: '赤铜',
    shortName: '铜',
    color: PALETTE.coral,
    rare: false,
  },
  longlin: {
    id: 'longlin',
    name: '龙鳞',
    shortName: '鳞',
    color: PALETTE.mintForest,
    rare: true,
  },
  fengyu: {
    id: 'fengyu',
    name: '凤羽',
    shortName: '羽',
    color: PALETTE.goldDark,
    rare: true,
  },
};

export const EQUIP_ORDER: EquipId[] = [
  'xuantie_armor',
  'lieshi_shield',
  'chitong_crossbow',
  'jinglei_seal',
  'longlin_blade',
  'fengyu_boots',
];

/**
 * Only one talisman of each pair can be forged per match. A set needs the middle pair, so going
 * for one set rules out the other.
 */
export const EQUIP_PAIRS: Array<[EquipId, EquipId]> = [
  ['xuantie_armor', 'chitong_crossbow'],
  ['lieshi_shield', 'longlin_blade'],
  ['jinglei_seal', 'fengyu_boots'],
];

export function getRivalEquip(id: EquipId): EquipId {
  const pair = EQUIP_PAIRS.find((p) => p.includes(id))!;
  return pair[0] === id ? pair[1] : pair[0];
}

/** Gold paid for a material once all three talismans are forged. */
export const MATERIAL_GOLD = { common: 8, rare: 16 };

export const EQUIPMENTS: Record<EquipId, EquipDef> = {
  xuantie_armor: {
    id: 'xuantie_armor',
    name: '玄铁重铠',
    recipe: { xuantie: 2, chitong: 1 },
    setId: 'zhenyue',
    desc: '英雄最大生命+45%，受击减伤+12%',
    codexBonusDesc: '图鉴永久：英雄最大生命+4%',
  },
  lieshi_shield: {
    id: 'lieshi_shield',
    name: '裂石镇关盾',
    recipe: { xuantie: 2, longlin: 1 },
    setId: 'zhenyue',
    desc: '英雄阻挡+1，受击反弹45%伤害，每波修城门6血',
    codexBonusDesc: '图鉴永久：城门耐久上限+4',
  },
  chitong_crossbow: {
    id: 'chitong_crossbow',
    name: '赤铜机巧弩',
    recipe: { chitong: 2, xuantie: 1 },
    desc: '英雄与全场防御塔攻速+18%',
    codexBonusDesc: '图鉴永久：全场防御塔攻速+2%',
  },
  jinglei_seal: {
    id: 'jinglei_seal',
    name: '惊雷战技符',
    recipe: { chitong: 2, fengyu: 1 },
    desc: '大招充能+35%，方士普攻与英雄大招伤害+28%',
    codexBonusDesc: '图鉴永久：英雄大招伤害+4%',
  },
  longlin_blade: {
    id: 'longlin_blade',
    name: '龙鳞破阵刃',
    recipe: { longlin: 2, xuantie: 1 },
    setId: 'longfeng',
    desc: '英雄攻击+38%，暴击率+18%',
    codexBonusDesc: '图鉴永久：英雄攻击力+3%',
  },
  fengyu_boots: {
    id: 'fengyu_boots',
    name: '凤羽踏云靴',
    recipe: { fengyu: 2, chitong: 1 },
    setId: 'longfeng',
    desc: '换道翻倍快，3秒攻速+35%；精英首领受伤+22%',
    codexBonusDesc: '图鉴永久：对首领伤害+3%',
  },
};

export const EQUIP_SETS: Record<SetId, EquipSetDef> = {
  zhenyue: {
    id: 'zhenyue',
    name: '镇岳两件套',
    pieces: ['xuantie_armor', 'lieshi_shield'],
    bonusDesc: '英雄生命再+25%，场上所有兵营卫兵获得30%减伤光环',
  },
  longfeng: {
    id: 'longfeng',
    name: '龙凤两件套',
    pieces: ['longlin_blade', 'fengyu_boots'],
    bonusDesc: '英雄攻击附带18%无视免疫的真火伤害，击败精英额外+15金',
  },
};
