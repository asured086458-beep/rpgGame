import {
  AffixId,
  DamageType,
  EquipId,
  GameRules,
  HeroId,
  MaterialId,
  PetId,
  PromotionId,
  SaveData,
  TowerId,
} from '../types';

export type ScreenPhase = 'title' | 'playing' | 'won' | 'lost';
export type TitleModal = 'none' | 'heroes' | 'talents' | 'pets' | 'codex' | 'daily';
export type BattleModal = 'none' | 'levelup' | 'promotion' | 'forge' | 'affix' | 'pause' | 'revive';

export interface TowerInstance {
  uid: number;
  slotIndex: number;
  id: TowerId;
  star: number;
  investedGold: number;
  cooldown: number;
  shotCount: number;
  recoil: number;
}

export interface SoldierUnit {
  uid: number;
  towerSlotIndex: number;
  lane: number;
  x: number;
  y: number;
  homeY: number;
  hp: number;
  maxHp: number;
  atk: number;
  atkCooldown: number;
  blockCap: number;
  elite: boolean;
  hurtFlash: number;
}

export interface EnemyUnit {
  uid: number;
  archetype: 'grunt' | 'runner' | 'brute' | 'flyer' | 'shaman' | 'elite' | 'boss' | 'mini';
  lane: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  atk: number;
  speed: number;
  isFlying: boolean;
  isElite: boolean;
  isBoss: boolean;
  affixes: AffixId[];
  atkCooldown: number;
  healCooldown: number;
  slowTimer: number;
  slowFactor: number;
  freezeTimer: number;
  stunTimer: number;
  poisonStacks: number;
  poisonTimer: number;
  vulnTimer: number;
  vulnBonus: number;
  hurtFlash: number;
  wobble: number;
  blockedByHero: boolean;
  blockedBySoldierId: number | null;
  rewardGold: number;
  rewardExp: number;
}

export interface Projectile {
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetUid: number | null;
  speed: number;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  color: string;
  kind: 'arrow' | 'cannon' | 'ice' | 'poison' | 'mage' | 'bolt';
  star: number;
  pierceLeft: number;
  applyFreezeChance: number;
  applyPoisonStacks: number;
  applyStun: number;
  applyVuln: number;
  fromHero: boolean;
}

export interface LightningArc {
  points: Array<{ x: number; y: number }>;
  color: string;
  age: number;
  life: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  age: number;
  life: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  age: number;
  life: number;
}

export interface HeroRuntime {
  id: HeroId;
  promotion: PromotionId | null;
  lane: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  atk: number;
  atkCooldown: number;
  shotCount: number;
  ultEnergy: number;
  ultMax: number;
  ultActiveTimer: number;
  ultTickTimer: number;
  respawnTimer: number;
  inChallenge: boolean;
  laneBuffTimer: number;
  recoil: number;
  hurtFlash: number;
  level: number;
  exp: number;
  expToNext: number;
}

export interface ChallengeState {
  unlocked: boolean;
  active: boolean;
  tierIndex: number;
  bossHp: number;
  bossMaxHp: number;
  bossAtkCooldown: number;
  timer: number;
  cooldownWaves: number;
  bossHurtFlash: number;
  lastResultNote: string;
}

export interface SpawnQueueItem {
  delay: number;
  lane: number;
  archetype: EnemyUnit['archetype'];
  affixes: AffixId[];
  hpMult: number;
  speedMult: number;
}

export interface DragState {
  active: boolean;
  pointerId: number;
  kind: 'tower' | 'hero';
  fromSlotIndex: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
}

export interface SettlementSummary {
  won: boolean;
  wavesCleared: number;
  difficulty: number;
  endless: boolean;
  meritEarned: number;
  doubled: boolean;
  kills: number;
  equipsCrafted: number;
  challengesWon: number;
}

export interface RuntimeState {
  rules: GameRules;
  save: SaveData;
  phase: ScreenPhase;
  titleModal: TitleModal;
  battleModal: BattleModal;
  modalGuard: number;
  restartGuard: number;
  muted: boolean;
  speedMult: 1 | 2;
  endlessMode: boolean;
  trialHeroId: HeroId | null;
  fps: number;
  elapsed: number;
  matchTimer: number;
  shake: number;

  // 局内经济与城防
  wave: number;
  subPhase: 'prep' | 'combat';
  prepTimer: number;
  gold: number;
  summonCount: number;
  freeSummonCooldownWaves: number;
  gateHp: number;
  gateMaxHp: number;
  reviveUsed: boolean;
  rerollCount: number;

  // 实体与卡池
  hero: HeroRuntime;
  petId: PetId;
  towers: Array<TowerInstance | null>;
  soldiers: SoldierUnit[];
  enemies: EnemyUnit[];
  spawnQueue: SpawnQueueItem[];
  spawnClock: number;
  projectiles: Projectile[];
  arcs: LightningArc[];
  particles: Particle[];
  floaters: Floater[];

  // 养成构筑（局内）
  cardStacks: Record<string, number>;
  pendingLevelUps: number;
  pendingPromotion: boolean;
  currentCardChoices: string[];
  rerollAdUsedThisModal: boolean;
  materials: Record<MaterialId, number>;
  craftedEquips: EquipId[];
  challenge: ChallengeState;
  drag: DragState | null;

  // 统计
  kills: number;
  challengesWon: number;
  settlement: SettlementSummary | null;
  toastText: string;
  toastTimer: number;
}
