export type HeroId = 'shield' | 'ranger' | 'mage';
export type PromotionId = 'mingwang' | 'liedi' | 'zhuifeng' | 'duying' | 'leifa' | 'bingpo';
export type TowerId = 'arrow' | 'cannon' | 'ice' | 'thunder' | 'poison' | 'barracks';
export type MaterialId = 'xuantie' | 'chitong' | 'longlin' | 'fengyu';
export type EquipId =
  | 'xuantie_armor'
  | 'lieshi_shield'
  | 'chitong_crossbow'
  | 'jinglei_seal'
  | 'longlin_blade'
  | 'fengyu_boots';
export type SetId = 'zhenyue' | 'longfeng';
export type AffixId =
  | 'fast'
  | 'flying'
  | 'magic_immune'
  | 'phys_immune'
  | 'shield'
  | 'split'
  | 'healer';
export type PetId = 'qilin' | 'xuanwu' | 'baihu';
export type DamageType = 'physical' | 'magic' | 'true';

export interface GameRules {
  duration: number;
  difficulty: number;
  endless: number;
  maxWaves: number;
  gateMaxHp: number;
  startGold: number;
  summonCost: number;
  summonCostStep: number;
  interestRate: number;
  interestCap: number;
  prepSeconds: number;
  enemyHpScale: number;
  enemySpeedScale: number;
}

export interface PromotionDef {
  id: PromotionId;
  heroId: HeroId;
  name: string;
  tag: string;
  desc: string;
  /** Short summary of how the promotion enhances the ultimate. */
  ultNote?: string;
  /** Extra attack of the hero, as a share of the normal attack. */
  atkBonus: number;
  /** Added to the hero's own towerBonus while fighting on the main field. */
  towerBonus?: number;
  /** Added to the hero's same-lane tower damage bonus. */
  laneTowerDmgBonus?: number;
  /** Added to the hero's same-lane tower attack-speed bonus. */
  laneTowerSpdBonus?: number;
  accent: string;
}

export interface HeroDef {
  id: HeroId;
  slotKey: string;
  name: string;
  attrLabel: string;
  roleTag: string;
  unlockDifficulty: number;
  unlockCost: number;
  baseHp: number;
  baseAtk: number;
  atkInterval: number;
  range: number;
  damageType: DamageType;
  blockCap: number;
  armor: number;
  critRate: number;
  /** Extra damage of all towers and soldiers while this hero fights on the main field. */
  towerBonus: number;
  /** Extra damage of towers covering this hero's current lane while fighting on the main field. */
  laneTowerDmgBonus?: number;
  /** Extra attack speed of towers covering this hero's current lane while fighting on the main field. */
  laneTowerSpdBonus?: number;
  /**
   * Change of the attack on a 16:9 screen. Its lanes are a quarter shorter, which takes shooting
   * time from the ranger and brings enemies sooner to the heroes who fight at the gate.
   */
  shortLaneAtk: number;
  /** Scales what the hero deals on the main field, so that the towers do most of the work there. */
  fieldDmg: number;
  /** Scales the damage this hero takes in a duel; the sturdier the hero, the higher. */
  duelRisk: number;
  ultName: string;
  ultDesc: string;
  ultEnergyMax: number;
  /** Damage as a multiple of the attack: per shock wave, per arrow or per lightning strike. */
  ultPower: number;
  passiveDesc: string;
  promotions: [PromotionDef, PromotionDef];
}

export interface SkillCardDef {
  id: string;
  heroId: HeroId | 'common' | 'tome';
  name: string;
  tag: string;
  desc: string;
  maxStacks: number;
  accent: string;
}

export interface TowerDef {
  id: TowerId;
  slotKey: string;
  name: string;
  shortName: string;
  roleTag: string;
  damageType: DamageType;
  canHitAir: boolean;
  baseAtk: number;
  atkInterval: number;
  splashRadius: number;
  chainCount: number;
  basePerk: string;
  star3Perk: string;
  star5Perk: string;
  accent: string;
}

export interface MaterialDef {
  id: MaterialId;
  name: string;
  shortName: string;
  color: string;
  rare: boolean;
}

export interface EquipDef {
  id: EquipId;
  name: string;
  recipe: Partial<Record<MaterialId, number>>;
  setId?: SetId;
  desc: string;
  codexBonusDesc: string;
}

export interface EquipSetDef {
  id: SetId;
  name: string;
  pieces: [EquipId, EquipId];
  bonusDesc: string;
}

export interface AffixDef {
  id: AffixId;
  name: string;
  shortTag: string;
  color: string;
  desc: string;
}

/** Looks that replace the ordinary sprite of an enemy; the stats stay those of its archetype. */
export type EnemySkin = 'enemy_vanguard' | 'enemy_twin';

export interface WaveSpawnGroup {
  archetype: 'grunt' | 'runner' | 'brute' | 'flyer' | 'shaman' | 'elite' | 'boss';
  skin?: EnemySkin;
  count: number;
  affixes: AffixId[];
  hpMult: number;
  speedMult: number;
}

export interface WaveDef {
  wave: number;
  title: string;
  isElite: boolean;
  isBoss: boolean;
  rewardGold: number;
  groups: WaveSpawnGroup[];
}

export interface DifficultyDef {
  level: number;
  name: string;
  subtitle: string;
  hpMult: number;
  /** Extra enemy life per wave, as a share of the first wave's life. */
  hpGrowth: number;
  /** Life of the final boss as a multiple of an ordinary enemy of its wave. */
  bossHp: number;
  atkMult: number;
  speedMult: number;
  /** Multiplies the damage of enemies that reach the city gate. */
  gateMult: number;
  rewardMult: number;
  unlockedAffixes: AffixId[];
  introNote: string;
}

export interface ChallengeBossDef {
  tier: number;
  name: string;
  ticketCost: number;
  hp: number;
  rewardGold: number;
  rewardExp: number;
  rareDrops: number;
  soulReward: number;
}

export type DuelModeId = 'normal' | 'fierce';

/** How dangerous a duel in the challenge gate is and how much more it pays. */
export interface DuelModeDef {
  id: DuelModeId;
  name: string;
  ticketMult: number;
  hpMult: number;
  /** Life lost to one ordinary hit and to one charged hit, as a share of the hero's life. */
  hitPct: number;
  heavyPct: number;
  /** Seconds between two charged hits. */
  skillGap: number;
  rewardMult: number;
  extraRare: number;
}

export type OrdealId = 'stout' | 'swift' | 'fierce' | 'costly' | 'hasty' | 'ruined';

/** Optional handicap for difficulty 5 and the daily match; several can be active together. */
export interface OrdealDef {
  id: OrdealId;
  name: string;
  desc: string;
}

export interface PetDef {
  id: PetId;
  name: string;
  auraName: string;
  desc: string;
  unlockCost: number;
  accent: string;
}

export interface TalentDef {
  id: string;
  branch: 'defense' | 'arsenal' | 'heroic';
  name: string;
  desc: string;
  maxLevel: number;
  /** Merit for the first level; see getTalentCost for the later ones. */
  baseCost: number;
}

export type WeeklyGoalId = 'win' | 'duel' | 'craft';

export interface WeeklyGoalDef {
  id: WeeklyGoalId;
  name: string;
  target: number;
  reward: number;
}

export interface WeeklyProgress {
  /** Monday of the week the numbers belong to (YYYY-MM-DD, Beijing time). */
  key: string;
  progress: Partial<Record<WeeklyGoalId, number>>;
  claimed: WeeklyGoalId[];
}

export type AdSlot =
  | 'revive'
  | 'freeSummon'
  | 'heroRevive'
  | 'reroll'
  | 'trialHero'
  | 'dailySupply'
  | 'doubleCoins';

/** Best result of the daily match with the fixed line-up. */
export interface DailyRecord {
  /** Day the numbers belong to (YYYY-MM-DD, Beijing time). */
  key: string;
  best: number;
  plays: number;
}

export interface PlayerSettings {
  musicOn: boolean;
  sfxOn: boolean;
  vibrateOn: boolean;
  speedMult: 1 | 2;
}

/** Things to do from the city wall; see config/affairs.ts. */
export type AffairId = 'farm' | 'taunt' | 'bow' | 'wall';

export interface AffairDef {
  id: AffairId;
  name: string;
  maxLevel: number;
  /** Price of each level; empty if it is free. */
  costs: number[];
}

export type TipId = 'focus' | 'loot' | 'affairs';

export interface SaveData {
  settings: PlayerSettings;
  /** The first-match tutorial was finished or skipped. */
  guideDone: boolean;
  /** One-time hints whose advice the player has followed. */
  tipsSeen: TipId[];
  merit: number;
  maxUnlockedDiff: number;
  endlessUnlocked: boolean;
  bestEndlessWave: number;
  unlockedHeroes: HeroId[];
  selectedHero: HeroId;
  selectedDiff: number;
  selectedPet: PetId;
  unlockedPets: PetId[];
  petLevels: Record<PetId, number>;
  talents: Record<string, number>;
  equipCodex: EquipId[];
  dailyClaims: Record<string, string>;
  weekly: WeeklyProgress;
  /** The four tower types taken into the last match. */
  towerPicks: TowerId[];
  /** Difficulty 5 was won, which opens the ordeals. */
  hardestCleared: boolean;
  ordeals: OrdealId[];
  /** Most ordeals ever beaten in one match. */
  bestOrdeals: number;
  daily: DailyRecord;
  /** Rewarded videos taken today, by slot. */
  adCounts: { key: string; counts: Partial<Record<AdSlot, number>> };
}
