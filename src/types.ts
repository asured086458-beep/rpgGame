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
  timeLimit: number;
  hp: number;
  atk: number;
  rewardGold: number;
  rewardExp: number;
  rareDrops: number;
  soulReward: number;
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

export interface PlayerSettings {
  musicOn: boolean;
  sfxOn: boolean;
  vibrateOn: boolean;
  speedMult: 1 | 2;
}

export interface SaveData {
  settings: PlayerSettings;
  /** The first-match tutorial was finished or skipped. */
  guideDone: boolean;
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
}
