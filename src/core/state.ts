import {
  AffixId,
  DamageType,
  EnemySkin,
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
export type TitleModal = 'none' | 'heroes' | 'talents' | 'pets' | 'codex' | 'daily' | 'settings';
export type BattleModal =
  | 'none'
  | 'levelup'
  | 'promotion'
  | 'forge'
  | 'affix'
  | 'pause'
  | 'confirm_restart'
  | 'confirm_quit'
  | 'revive';

export interface TowerInstance {
  uid: number;
  slotIndex: number;
  id: TowerId;
  star: number;
  investedGold: number;
  cooldown: number;
  shotCount: number;
  recoil: number;
  muzzleFlash: number;
  fireAngle: number;
}

export interface SoldierUnit {
  uid: number;
  towerSlotIndex: number;
  lane: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  atk: number;
  atkCooldown: number;
  blockCap: number;
  elite: boolean;
  commander: boolean;
  armor: number;
  thornsPct: number;
  outOfCombatTimer: number;
  hurtFlash: number;
  walkPhase: number;
  isMoving: boolean;
  attackAnimTimer: number;
}

export interface EnemyUnit {
  uid: number;
  archetype: 'grunt' | 'runner' | 'brute' | 'flyer' | 'shaman' | 'elite' | 'boss' | 'mini';
  skin?: EnemySkin;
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
  freezeImmuneTimer: number;
  chillStacks: number;
  chillTimer: number;
  iceShatterDmg: number;
  stunTimer: number;
  poisonStacks: number;
  poisonTimer: number;
  poisonDpsPerStack: number;
  poisonMaxStacks: number;
  poisonCorrode: boolean;
  poisonSource?: DamageSource;
  poisonDetonateCd: number;
  vulnTimer: number;
  vulnBonus: number;
  physVulnTimer: number;
  physVulnBonus: number;
  runeMarkTimer: number;
  runeMarkDmg: number;
  runeMarkCd: number;
  hurtFlash: number;
  wobble: number;
  walkPhase: number;
  isMoving: boolean;
  attackAnimTimer: number;
  blockedByHero: boolean;
  blockedBySoldierId: number | null;
  rewardGold: number;
  rewardExp: number;
}

export interface GroundHazard {
  kind: 'poison_puddle' | 'aftershock';
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  tickTimer: number;
  damage: number;
  poisonDpsPerStack: number;
  poisonMaxStacks: number;
  poisonCorrode: boolean;
  applyPhysVuln: number;
  applyStun: number;
}

export type ProjectileKind =
  | 'arrow'
  | 'cannon'
  | 'ice'
  | 'thunder_orb'
  | 'poison'
  | 'talisman'
  | 'venom_dagger';

export interface Projectile {
  x: number;
  y: number;
  groundX: number;
  groundY: number;
  tx: number;
  ty: number;
  targetUid: number | null;
  targetRef: EnemyUnit | null;
  speed: number;
  traveled: number;
  totalDist: number;
  arcHeight: number;
  angle: number;
  spin: number;
  spinSpeed: number;
  trailTimer: number;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  color: string;
  kind: ProjectileKind;
  star: number;
  pierceLeft: number;
  hitUids: number[] | null;
  chainBounces: number;
  focusThunderMult: number;
  skyBoltDmg: number;
  airBonus: number;
  applyChill: number;
  chillFreezeDuration: number;
  iceShatterDmg: number;
  applyPoisonStacks: number;
  poisonDpsPerStack: number;
  poisonMaxStacks: number;
  poisonCorrode: boolean;
  poisonPuddleRadius: number;
  canDetonatePoison: boolean;
  applyStun: number;
  knockback: number;
  applyVuln: number;
  applyPhysVuln: number;
  aftershockDmg: number;
  applyRuneDmg: number;
  /** How much faster this hit wears down enemy shields; 1 for ordinary hits. */
  shieldBreak: number;
  fromHero: boolean;
  crit: boolean;
  /** Optional per-hit crit roll on impact (used by 追风神射 ultimate arrows). */
  critRate: number;
  critMult: number;
}

export interface ImpactEffect {
  kind:
    | 'crescent_slash'
    | 'cannon_blast'
    | 'ice_shatter'
    | 'poison_puddle'
    | 'poison_burst'
    | 'thunder_burst'
    | 'talisman_seal'
    | 'rune_burst'
    | 'shield_slam'
    | 'melee_clash';
  x: number;
  y: number;
  radius: number;
  angle: number;
  color: string;
  age: number;
  life: number;
}

export interface LightningArc {
  points: Array<{ x: number; y: number }>;
  /** Set on bolts of an ultimate: a side branch, and a much heavier look. */
  branch?: Array<{ x: number; y: number }>;
  color: string;
  age: number;
  life: number;
}

/** Picture of one cast of an ultimate; decoration only, the damage never depends on it. */
export interface UltFx {
  heroId: HeroId;
  /**
   * First cast after a rest, shown with banner and darker field. Late in a match ultimates follow
   * each other every second; those casts get a lighter picture.
   */
  grand: boolean;
  /** Varies the places of arrows, cracks and crystals between casts. */
  seed: number;
  promotion: PromotionId | null;
  /** Where the hero stood; the effects start here even if the hero changes lanes. */
  x: number;
  y: number;
  /** Cast from inside the challenge gate, so the hero is not on the field. */
  away: boolean;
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

export type DamageSource = 'hero' | TowerId;

export interface MatchDamageStats {
  hero: number;
  towers: Record<TowerId, number>;
}

export interface WaveBanner {
  kind: 'boss' | 'elite' | 'season' | 'frenzy';
  title: string;
  subtitle: string;
  accent: string;
  iconSlot?: string;
  age: number;
  life: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  /** Dark rim for light text that has to be readable on any ground. */
  outlined: boolean;
  size: number;
  age: number;
  life: number;
}

export interface DamageNumber {
  uid: number;
  x: number;
  y: number;
  amount: number;
  crit: boolean;
  fromHero: boolean;
  /** The target is immune to this damage type, so most of the hit was lost. */
  resisted: boolean;
  age: number;
  life: number;
}

export interface Corpse {
  archetype: EnemyUnit['archetype'];
  skin?: EnemySkin;
  x: number;
  y: number;
  age: number;
  life: number;
}

export type GuideStep = 'summon' | 'merge' | 'lane' | 'ult';

export interface GuideState {
  done: Record<GuideStep, boolean>;
  summons: number;
  /** Step shown right now; null while waiting for the right moment. */
  step: GuideStep | null;
  /** Seconds the current step has been shown. */
  stepTime: number;
  /** Lane the player is asked to defend during the 'lane' step. */
  lane: number;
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
  /** Energy earned by hits and kills that still has to flow into ultEnergy. */
  ultPending: number;
  ultMax: number;
  ultActiveTimer: number;
  ultTickTimer: number;
  respawnTimer: number;
  inChallenge: boolean;
  laneBuffTimer: number;
  laneSkillCd: number;
  guaranteedCrit: boolean;
  focusTargetUid: number | null;
  focusStacks: number;
  mingwangPulseTimer: number;
  mingwangPulseTick: number;
  frostAuraTick: number;
  duelPoisonStacks: number;
  duelPoisonTimer: number;
  duelPoisonDps: number;
  duelRuneTimer: number;
  duelRuneDmg: number;
  recoil: number;
  hurtFlash: number;
  /** Side the hero faces: 1 right, -1 left. */
  facing: 1 | -1;
  walkPhase: number;
  /** Counts down after the last sideways movement; the hero runs while it is above 0. */
  runTimer: number;
  /** Position in the previous step, to notice movement by dragging as well. */
  lastX: number;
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
  frontlineDanger: boolean;
  dangerAlerted: boolean;
  lastResultNote: string;
}

export interface SpawnQueueItem {
  delay: number;
  lane: number;
  archetype: EnemyUnit['archetype'];
  skin?: EnemySkin;
  affixes: AffixId[];
  hpMult: number;
  atkMult: number;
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
  heroId: HeroId;
  promotion: PromotionId | null;
  heroLevel: number;
  refineLevel: number;
  heroDamage: number;
  towerDamage: Record<TowerId, number>;
}

export interface RuntimeState {
  rules: GameRules;
  save: SaveData;
  phase: ScreenPhase;
  titleModal: TitleModal;
  battleModal: BattleModal;
  codexTab: 'equip' | 'tower';
  affixTab: 'affix' | 'tower' | 'build';
  selectedTowerSlot: number | null;
  modalGuard: number;
  restartGuard: number;
  /** Refining is locked this long after crafting, whose button it takes over. */
  refineGuard: number;
  /** Start time (ms) of the rewarded ad being shown; null when no ad is active. */
  adStartedAt: number | null;
  speedMult: 1 | 2;
  endlessMode: boolean;
  trialHeroId: HeroId | null;
  fps: number;
  /** Current value of the match's random generator (see rng.ts). */
  rng: number;
  /** Combat time that passed on screen but was not simulated yet; less than one step. */
  stepDebt: number;
  elapsed: number;
  matchTimer: number;
  shake: number;
  /** Seconds left of a short combat freeze (ultimates and boss kills only). */
  hitStop: number;
  /** First-match tutorial; null when finished, skipped or not needed. */
  guide: GuideState | null;

  // 局内经济与城防
  wave: number;
  subPhase: 'prep' | 'combat';
  prepTimer: number;
  gold: number;
  summonCount: number;
  freeSummonCooldownWaves: number;
  /** Times the whole tower park was refined with spare gold in this match. */
  refineLevel: number;
  /** 0 on normal screens, 1 on 16:9 screens; see HeroDef.shortLaneAtk. */
  laneShortage: number;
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
  hazards: GroundHazard[];
  effects: ImpactEffect[];
  arcs: LightningArc[];
  ultFx: UltFx[];
  /** Seconds until a cast counts as the first after a rest again; see UltFx.grand. */
  ultFxRest: number;
  particles: Particle[];
  floaters: Floater[];
  damageNumbers: DamageNumber[];
  corpses: Corpse[];
  waveBanner: WaveBanner | null;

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
  damageStats: MatchDamageStats;
  settlement: SettlementSummary | null;
  toastText: string;
  toastTimer: number;
}
