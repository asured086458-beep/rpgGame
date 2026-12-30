import { haptics } from '../audio/haptics';
import { sfx } from '../audio/sfx';
import {
  EQUIP_ORDER,
  EQUIP_PAIRS,
  EQUIP_SETS,
  EQUIPMENTS,
  getRivalEquip,
  MATERIAL_GOLD,
  MATERIAL_ORDER,
  MATERIALS,
} from '../config/equipments';
import { HEROES, SKILL_CARDS } from '../config/heroes';
import { PALETTE } from '../config/palette';
import {
  addWeeklyProgress,
  countAd,
  DAILY_MATCH_REWARD,
  DEFAULT_PICKS,
  getAdsLeft,
  loadSaveData,
  persistSaveData,
  PETS,
  sanitizePicks,
} from '../config/progression';
import { getTowerStarMultiplier, TOWERS } from '../config/towers';
import {
  AFFIXES,
  buildWaveDef,
  CHALLENGE_BOSSES,
  DIFFICULTIES,
  DUEL_MODES,
  DUEL_TIME_LIMIT,
  getFrenzy,
  ORDEAL_MERIT,
} from '../config/waves';
import {
  AdSlot,
  AffixId,
  ChallengeBossDef,
  DamageType,
  DifficultyDef,
  DuelModeId,
  EquipId,
  GameRules,
  HeroId,
  MaterialId,
  OrdealId,
  PetId,
  PromotionDef,
  PromotionId,
  TowerId,
} from '../types';
import {
  callTauntedEnemies,
  createAffairs,
  doAffair,
  failTaunt,
  getAffairBlock,
  getAffairCost,
  settleAffairs,
  updateBows,
} from './affairs';
import {
  collectLoot,
  findFrontEnemy,
  FOCUS_BONUS,
  focusEnemy,
  isFocused,
  noteKill,
  resetCommands,
  updateCommands,
} from './command';
import {
  addCorpse,
  addDamageNumber,
  addSkyBolt,
  HURT_FLASH_REST,
  HURT_FLASH_TIME,
  showToast,
  showWaveBanner,
  startUltFx,
  triggerHitStop,
  updateFeedback,
} from './feedback';
import { getGuidedTower, noteGuideAction, startGuide, updateGuide } from './guide';
import { getDuelBossPos, LayoutMetrics } from './layout';
import { DAILY_DIFFICULTY, getDailyScore, getDefeatAdvice } from './match';
import { createSeed, random, randomItem, shuffled } from './rng';
import {
  ChallengeState,
  DamageSource,
  EnemyUnit,
  GroundHazard,
  HeroRuntime,
  ImpactEffect,
  MatchDamageStats,
  Projectile,
  ProjectileKind,
  RuntimeState,
  SoldierUnit,
  SpawnQueueItem,
} from './state';

const COMMON_MATERIALS = MATERIAL_ORDER.filter((m) => !MATERIALS[m].rare);
const RARE_MATERIALS = MATERIAL_ORDER.filter((m) => MATERIALS[m].rare);

let nextUid = 1;
export function allocUid(): number {
  return nextUid++;
}

export const DEFAULT_RULES: GameRules = {
  duration: 0,
  difficulty: 1,
  endless: 0,
  maxWaves: 15,
  gateMaxHp: 100,
  startGold: 65,
  summonCost: 10,
  summonCostStep: 5,
  interestRate: 0.1,
  interestCap: 30,
  prepSeconds: 8,
  enemyHpScale: 1.0,
  enemySpeedScale: 1.0,
};

export function resolveGameRules(raw: Record<string, unknown> | undefined): GameRules {
  const out: GameRules = { ...DEFAULT_RULES };
  if (!raw) return out;
  (Object.keys(DEFAULT_RULES) as Array<keyof GameRules>).forEach((k) => {
    const v = Number(raw[k]);
    if (Number.isFinite(v)) {
      out[k] = v;
    }
  });
  return out;
}

/**
 * Quick steps up to the promotion at level 10, long ones afterwards: a full match asks for about
 * 11 choices, and the promotion comes with enough waves left to enjoy it.
 */
export function expRequiredForLevel(level: number): number {
  return level < 10 ? 60 + (level - 1) * 50 : 900 + (level - 10) * 500;
}

/** An ad that covered the screen longer than this ends in the pause menu instead of live combat. */
const AD_RESUME_PAUSE_MS = 1000;

function getHost(): Record<string, unknown> {
  const winAny = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
  return (winAny.GAME as Record<string, unknown> | undefined) || {};
}

/** True once an ad unit is configured; until then the same buttons pay out for free. */
export function hasRealAds(): boolean {
  const ids = getHost().adUnitIds;
  return !!ids && typeof ids === 'object' && Object.values(ids).some((id) => String(id || '').trim() !== '');
}

/**
 * Shows a rewarded ad and freezes the simulation until the host reports that it closed.
 * Hosts that return no promise (e.g. the studio preview) grant the reward synchronously.
 * Every slot has a daily limit, which also holds while the rewards are free.
 */
export function watchRewardAd(state: RuntimeState, slot: AdSlot, onReward: () => void): void {
  if (state.adStartedAt !== null) return;
  if (getAdsLeft(state.save, slot) <= 0) {
    showToast(state, '这项奖励今天的次数已用完，明天零点恢复');
    return;
  }
  const reward = () => {
    countAd(state.save, slot);
    persistSaveData(state.save);
    onReward();
  };
  const fn = getHost().watchRewardedAd as ((s: string, cb: () => void) => unknown) | undefined;
  if (typeof fn !== 'function') {
    showToast(state, '首发限免：奖励已直接发放！');
    reward();
    return;
  }

  const startedAt = Date.now();
  state.adStartedAt = startedAt;
  const finish = (completed?: unknown) => {
    // Ignore a late close event of an ad that was already dismissed
    if (state.adStartedAt === startedAt) endRewardAd(state);
    if (completed === false) showToast(state, '看完视频才能领取奖励');
  };
  try {
    const pending = fn(slot, reward) as PromiseLike<unknown> | undefined;
    if (pending && typeof pending.then === 'function') pending.then(finish, () => finish());
    else finish();
  } catch {
    finish();
    showToast(state, '广告暂未就绪，请稍后再试');
  }
}

/** Unfreezes the simulation after an ad; a long ad resumes into the pause menu. */
export function endRewardAd(state: RuntimeState): void {
  if (state.adStartedAt === null) return;
  const elapsedMs = Date.now() - state.adStartedAt;
  state.adStartedAt = null;
  if (elapsedMs > AD_RESUME_PAUSE_MS) autoPauseMatch(state);
}

/** Opens a player-requested window; never replaces a window that is already open. */
export function openBattleModal(state: RuntimeState, modal: 'forge' | 'affix' | 'pause'): boolean {
  if (state.phase !== 'playing' || state.battleModal !== 'none') return false;
  state.drag = null;
  state.selectedTowerSlot = null;
  state.battleModal = modal;
  state.modalGuard = 0.15;
  return true;
}

/** Closes optional windows only; card, promotion and revive choices must be answered. */
export function closeBattleModal(state: RuntimeState): boolean {
  switch (state.battleModal) {
    case 'confirm_restart':
    case 'confirm_quit':
      state.battleModal = 'pause';
      state.modalGuard = 0.15;
      return true;
    case 'forge':
    case 'affix':
    case 'pause':
      state.battleModal = 'none';
      return true;
    default:
      return false;
  }
}

/** Second step before abandoning a match from the pause menu. */
export function askAbandonMatch(state: RuntimeState, kind: 'confirm_restart' | 'confirm_quit'): boolean {
  if (state.phase !== 'playing' || state.battleModal !== 'pause') return false;
  state.battleModal = kind;
  // The confirm button appears where the menu button was: swallow a double tap
  state.modalGuard = 0.5;
  return true;
}

/** Called when the app goes to background: drops any drag and pauses live combat. */
export function autoPauseMatch(state: RuntimeState): void {
  state.drag = null;
  openBattleModal(state, 'pause');
}

export { showToast };

function createEmptyDamageStats(): MatchDamageStats {
  return {
    hero: 0,
    bows: 0,
    towers: {
      arrow: 0,
      cannon: 0,
      ice: 0,
      thunder: 0,
      poison: 0,
      barracks: 0,
    },
  };
}

function recordMatchDamage(state: RuntimeState, source: DamageSource, amount: number): void {
  if (amount <= 0) return;
  if (source === 'hero') state.damageStats.hero += amount;
  else if (source === 'bows') state.damageStats.bows += amount;
  else state.damageStats.towers[source] += amount;
}

function projectileDamageSource(p: Projectile): DamageSource {
  if (p.fromHero) return 'hero';
  if (p.kind === 'thunder_orb') return 'thunder';
  if (p.kind === 'arrow' || p.kind === 'cannon' || p.kind === 'ice' || p.kind === 'poison') {
    return p.kind;
  }
  return 'hero';
}

export function addFloater(
  state: RuntimeState,
  x: number,
  y: number,
  text: string,
  color: string = PALETTE.ink,
  size = 13,
  outlined = false,
): void {
  const list = state.floaters;
  // 错位排布：同一区域短时间内连出多条飘字时，将旧飘字向上逐行推开避免重叠
  const gapY = Math.max(17, Math.ceil(size * 1.25));
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.age >= 0.65) continue;
      if (Math.abs(f.x - x) < 62 && Math.abs(f.y - y) < gapY) {
        f.y -= gapY - Math.max(0, y - f.y);
        moved = true;
      }
    }
    if (!moved) break;
  }
  // 二次确保旧飘字之间也不彼此叠压
  for (let i = list.length - 1; i > 0; i--) {
    const a = list[i];
    for (let j = i - 1; j >= 0; j--) {
      const b = list[j];
      if (Math.abs(a.x - b.x) < 62 && Math.abs(a.y - b.y) < gapY) {
        b.y = Math.min(b.y, a.y - gapY);
      }
    }
  }
  if (list.length >= 36) {
    list.shift();
  }
  list.push({ x, y, text, color, size, outlined, age: 0, life: 0.9 });
}

const PARTICLE_POOL: RuntimeState['particles'] = [];
const PROJECTILE_POOL: Projectile[] = [];
const SOLDIER_LOAD: number[] = [];
const PARTICLE_DRAG_60 = Math.exp(-4 / 60);
const LUT_SIZE = 64;
const COS_LUT = new Float64Array(LUT_SIZE);
const SIN_LUT = new Float64Array(LUT_SIZE);
for (let i = 0; i < LUT_SIZE; i++) {
  const a = (i / LUT_SIZE) * Math.PI * 2;
  COS_LUT[i] = Math.cos(a);
  SIN_LUT[i] = Math.sin(a);
}
let visualRng = 0x12345678;
function nextVisualRand(): number {
  visualRng = (Math.imul(visualRng, 1664525) + 1013904223) >>> 0;
  return visualRng * (1 / 4294967296);
}

function allocParticle(
  x: number,
  y: number,
  vx: number,
  vy: number,
  r: number,
  color: string,
  life: number,
): RuntimeState['particles'][number] {
  const p = PARTICLE_POOL.pop();
  if (p) {
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.r = r;
    p.color = color;
    p.age = 0;
    p.life = life;
    return p;
  }
  return { x, y, vx, vy, r, color, age: 0, life };
}

export function addParticles(
  state: RuntimeState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 95,
): void {
  const avail = 120 - state.particles.length;
  if (avail <= 0) return;
  const n = count < avail ? count : avail;
  for (let i = 0; i < n; i++) {
    const idx = (nextVisualRand() * LUT_SIZE) | 0;
    const sp = speed * (0.35 + nextVisualRand() * 0.85);
    state.particles.push(
      allocParticle(
        x,
        y,
        COS_LUT[idx] * sp,
        SIN_LUT[idx] * sp,
        2 + nextVisualRand() * 2.8,
        color,
        0.26 + nextVisualRand() * 0.3,
      ),
    );
  }
}

export function addImpactEffect(
  state: RuntimeState,
  kind: ImpactEffect['kind'],
  x: number,
  y: number,
  radius: number,
  color: string,
  life = 0.36,
  angle = 0,
): void {
  if (state.effects.length >= 42) {
    state.effects.shift();
  }
  state.effects.push({ kind, x, y, radius, angle, color, age: 0, life });
}

interface SpawnProjectileOpts {
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetUid: number | null;
  targetRef?: EnemyUnit | null;
  speed: number;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  color: string;
  kind: ProjectileKind;
  star: number;
  arcHeight?: number;
  spinSpeed?: number;
  pierceLeft?: number;
  chainBounces?: number;
  focusThunderMult?: number;
  skyBoltDmg?: number;
  airBonus?: number;
  applyChill?: number;
  chillFreezeDuration?: number;
  iceShatterDmg?: number;
  applyPoisonStacks?: number;
  poisonDpsPerStack?: number;
  poisonMaxStacks?: number;
  poisonCorrode?: boolean;
  poisonPuddleRadius?: number;
  canDetonatePoison?: boolean;
  applyStun?: number;
  knockback?: number;
  applyVuln?: number;
  applyPhysVuln?: number;
  aftershockDmg?: number;
  applyRuneDmg?: number;
  shieldBreak?: number;
  fromHero?: boolean;
  crit?: boolean;
  critRate?: number;
  critMult?: number;
}

function recycleProjectile(p: Projectile): void {
  if (PROJECTILE_POOL.length >= 128) return;
  p.targetRef = null;
  p.hitUids = null;
  PROJECTILE_POOL.push(p);
}

function spawnProjectile(state: RuntimeState, opts: SpawnProjectileOpts): void {
  if (state.projectiles.length >= 96) return;
  const dx = opts.tx - opts.x;
  const dy = opts.ty - opts.y;
  const rawDist = Math.sqrt(dx * dx + dy * dy);
  const totalDist = rawDist > 12 ? rawDist : 12;
  const angle = Math.atan2(dy, dx);
  const p = PROJECTILE_POOL.pop();
  if (p) {
    p.x = opts.x;
    p.y = opts.y;
    p.groundX = opts.x;
    p.groundY = opts.y;
    p.tx = opts.tx;
    p.ty = opts.ty;
    p.targetUid = opts.targetUid;
    p.targetRef = opts.targetRef || null;
    p.speed = opts.speed;
    p.traveled = 0;
    p.totalDist = totalDist;
    p.arcHeight = opts.arcHeight || 0;
    p.angle = angle;
    p.spin = 0;
    p.spinSpeed = opts.spinSpeed || 0;
    p.trailTimer = 0;
    p.damage = opts.damage;
    p.damageType = opts.damageType;
    p.splashRadius = opts.splashRadius;
    p.color = opts.color;
    p.kind = opts.kind;
    p.star = opts.star;
    p.pierceLeft = opts.pierceLeft || 0;
    p.hitUids = null;
    p.chainBounces = opts.chainBounces || 0;
    p.focusThunderMult = opts.focusThunderMult || 0;
    p.skyBoltDmg = opts.skyBoltDmg || 0;
    p.airBonus = opts.airBonus || 0;
    p.applyChill = opts.applyChill || 0;
    p.chillFreezeDuration = opts.chillFreezeDuration || 0.85;
    p.iceShatterDmg = opts.iceShatterDmg || 0;
    p.applyPoisonStacks = opts.applyPoisonStacks || 0;
    p.poisonDpsPerStack = opts.poisonDpsPerStack || 0;
    p.poisonMaxStacks = opts.poisonMaxStacks || 6;
    p.poisonCorrode = !!opts.poisonCorrode;
    p.poisonPuddleRadius = opts.poisonPuddleRadius || 0;
    p.canDetonatePoison = !!opts.canDetonatePoison;
    p.applyStun = opts.applyStun || 0;
    p.knockback = opts.knockback || 0;
    p.applyVuln = opts.applyVuln || 0;
    p.applyPhysVuln = opts.applyPhysVuln || 0;
    p.aftershockDmg = opts.aftershockDmg || 0;
    p.applyRuneDmg = opts.applyRuneDmg || 0;
    p.shieldBreak = opts.shieldBreak || 1;
    p.fromHero = !!opts.fromHero;
    p.crit = !!opts.crit;
    p.critRate = opts.critRate || 0;
    p.critMult = opts.critMult || 1.75;
    state.projectiles.push(p);
    return;
  }
  state.projectiles.push({
    x: opts.x,
    y: opts.y,
    groundX: opts.x,
    groundY: opts.y,
    tx: opts.tx,
    ty: opts.ty,
    targetUid: opts.targetUid,
    targetRef: opts.targetRef || null,
    speed: opts.speed,
    traveled: 0,
    totalDist,
    arcHeight: opts.arcHeight || 0,
    angle,
    spin: 0,
    spinSpeed: opts.spinSpeed || 0,
    trailTimer: 0,
    damage: opts.damage,
    damageType: opts.damageType,
    splashRadius: opts.splashRadius,
    color: opts.color,
    kind: opts.kind,
    star: opts.star,
    pierceLeft: opts.pierceLeft || 0,
    hitUids: null,
    chainBounces: opts.chainBounces || 0,
    focusThunderMult: opts.focusThunderMult || 0,
    skyBoltDmg: opts.skyBoltDmg || 0,
    airBonus: opts.airBonus || 0,
    applyChill: opts.applyChill || 0,
    chillFreezeDuration: opts.chillFreezeDuration || 0.85,
    iceShatterDmg: opts.iceShatterDmg || 0,
    applyPoisonStacks: opts.applyPoisonStacks || 0,
    poisonDpsPerStack: opts.poisonDpsPerStack || 0,
    poisonMaxStacks: opts.poisonMaxStacks || 6,
    poisonCorrode: !!opts.poisonCorrode,
    poisonPuddleRadius: opts.poisonPuddleRadius || 0,
    canDetonatePoison: !!opts.canDetonatePoison,
    applyStun: opts.applyStun || 0,
    knockback: opts.knockback || 0,
    applyVuln: opts.applyVuln || 0,
    applyPhysVuln: opts.applyPhysVuln || 0,
    aftershockDmg: opts.aftershockDmg || 0,
    applyRuneDmg: opts.applyRuneDmg || 0,
    shieldBreak: opts.shieldBreak || 1,
    fromHero: !!opts.fromHero,
    crit: !!opts.crit,
    critRate: opts.critRate || 0,
    critMult: opts.critMult || 1.75,
  });
}

function createInitialHero(heroId: HeroId, L: LayoutMetrics): HeroRuntime {
  const def = HEROES[heroId];
  return {
    id: heroId,
    promotion: null,
    lane: 1,
    x: L.laneCenters[1],
    y: L.heroY,
    hp: def.baseHp,
    maxHp: def.baseHp,
    shield: 0,
    atk: def.baseAtk,
    atkCooldown: 0.2,
    shotCount: 0,
    ultEnergy: 35,
    ultPending: 0,
    ultMax: def.ultEnergyMax,
    ultActiveTimer: 0,
    ultTickTimer: 0,
    respawnTimer: 0,
    inChallenge: false,
    laneBuffTimer: 0,
    laneSkillCd: 0,
    guaranteedCrit: false,
    focusTargetUid: null,
    focusStacks: 0,
    mingwangPulseTimer: 0,
    mingwangPulseTick: 0,
    frostAuraTick: 0.6,
    duelPoisonStacks: 0,
    duelPoisonTimer: 0,
    duelPoisonDps: 0,
    duelRuneTimer: 0,
    duelRuneDmg: 0,
    recoil: 0,
    hurtFlash: 0,
    facing: 1,
    walkPhase: 0,
    runTimer: 0,
    lastX: L.laneCenters[1],
    level: 1,
    exp: 0,
    expToNext: expRequiredForLevel(1),
  };
}

export function createRuntimeState(rules: GameRules, L: LayoutMetrics): RuntimeState {
  const save = loadSaveData();
  const heroId = save.selectedHero || 'shield';
  return {
    rules,
    save,
    phase: 'title',
    titleModal: 'none',
    battleModal: 'none',
    codexTab: 'equip',
    codexTower: 'arrow',
    affixTab: 'affix',
    arenaTab: 'daily',
    pickPanel: 'none',
    selectedTowerSlot: null,
    modalGuard: 0,
    restartGuard: 0,
    refineGuard: 0,
    adStartedAt: null,
    speedMult: save.settings.speedMult,
    endlessMode: rules.endless > 0,
    trialHeroId: null,
    fps: 60,
    rng: createSeed(),
    stepDebt: 0,
    elapsed: 0,
    matchTimer: 0,
    shake: 0,
    hitStop: 0,
    guide: null,

    wave: 1,
    subPhase: 'prep',
    prepTimer: rules.prepSeconds,
    gold: rules.startGold,
    summonCount: 0,
    freeSummonCooldownWaves: 0,
    freeSummonsUsed: 0,
    towerPool: [...save.towerPicks],
    nextTower: null,
    orderCount: 0,
    drumTimer: 0,
    drumCd: 0,
    focusUid: null,
    focusTimer: 0,
    focusCd: 0,
    loot: [],
    affairs: createAffairs(),
    ordeals: [],
    daily: null,
    refineLevels: createRefineLevels(),
    refineLevel: 0,
    gateLosses: {},
    laneShortage: 0,
    gateHp: rules.gateMaxHp,
    gateMaxHp: rules.gateMaxHp,
    reviveUsed: false,
    rerollCount: 0,

    hero: createInitialHero(heroId, L),
    petId: save.selectedPet || 'qilin',
    towers: new Array(12).fill(null),
    soldiers: [],
    enemies: [],
    spawnQueue: [],
    spawnClock: 0,
    projectiles: [],
    hazards: [],
    effects: [],
    arcs: [],
    ultFx: [],
    ultFxRest: 0,
    particles: [],
    floaters: [],
    damageNumbers: [],
    corpses: [],
    waveBanner: null,

    cardStacks: {},
    pendingLevelUps: 0,
    pendingPromotion: false,
    currentCardChoices: [],
    rerollAdUsedThisModal: false,
    materials: { xuantie: 0, chitong: 0, longlin: 0, fengyu: 0 },
    craftedEquips: [],
    challenge: createChallengeState(),
    drag: null,

    kills: 0,
    challengesWon: 0,
    damageStats: createEmptyDamageStats(),
    settlement: null,
    toastText: '',
    toastTimer: 0,
  };
}

function createRefineLevels(): Record<TowerId, number> {
  return { arrow: 0, cannon: 0, ice: 0, thunder: 0, poison: 0, barracks: 0 };
}

function createChallengeState(): ChallengeState {
  const { hp } = CHALLENGE_BOSSES[0];
  return {
    unlocked: false,
    active: false,
    mode: 'normal',
    tierIndex: 0,
    bossHp: hp,
    bossMaxHp: hp,
    bossAtkCooldown: 1.1,
    timer: 0,
    charge: 0,
    skillCd: 0,
    dodgeTimer: 0,
    dodgeCd: 0,
    exposed: 0,
    cooldownWaves: 0,
    bossHurtFlash: 0,
    frontlineDanger: false,
    dangerAlerted: false,
    lastResultNote: '第3波开启试炼秘境',
  };
}

/** Permanent upgrades do not count in the daily match, which is the same for every player. */
export function getTalentLevel(state: RuntimeState, talentId: string): number {
  return state.daily ? 0 : state.save.talents[talentId] || 0;
}

export function getPetLevel(state: RuntimeState, id: PetId = state.petId): number {
  return state.daily ? 1 : state.save.petLevels[id] || 1;
}

export function hasOrdeal(state: RuntimeState, id: OrdealId): boolean {
  return state.ordeals.includes(id);
}

export function getCardStack(state: RuntimeState, cardId: string): number {
  return state.cardStacks[cardId] || 0;
}

export function hasEquip(state: RuntimeState, equipId: EquipId): boolean {
  return state.craftedEquips.length > 0 && state.craftedEquips.includes(equipId);
}

export function hasEquipSet(state: RuntimeState, setId: 'zhenyue' | 'longfeng'): boolean {
  if (state.craftedEquips.length < 2) return false;
  const pieces = EQUIP_SETS[setId].pieces;
  return state.craftedEquips.includes(pieces[0]) && state.craftedEquips.includes(pieces[1]);
}

const EMPTY_CODEX_BONUS = {
  heroHpPct: 0,
  gateFlat: 0,
  towerSpdPct: 0,
  ultDmgPct: 0,
  heroAtkPct: 0,
  bossDmgPct: 0,
};

let codexCacheArr: EquipId[] | null = null;
let codexCacheLen = -1;
let codexCacheLast: EquipId | undefined;
let codexCacheBonus = EMPTY_CODEX_BONUS;

export function getCodexBonus(state: RuntimeState) {
  const c = state.save.equipCodex;
  const len = c.length;
  if (len === 0 || state.daily) return EMPTY_CODEX_BONUS;
  const last = c[len - 1];
  if (c === codexCacheArr && len === codexCacheLen && last === codexCacheLast) {
    return codexCacheBonus;
  }
  codexCacheArr = c;
  codexCacheLen = len;
  codexCacheLast = last;
  codexCacheBonus = {
    heroHpPct: c.includes('xuantie_armor') ? 0.04 : 0,
    gateFlat: c.includes('lieshi_shield') ? 4 : 0,
    towerSpdPct: c.includes('chitong_crossbow') ? 0.02 : 0,
    ultDmgPct: c.includes('jinglei_seal') ? 0.04 : 0,
    heroAtkPct: c.includes('longlin_blade') ? 0.03 : 0,
    bossDmgPct: c.includes('fengyu_boots') ? 0.03 : 0,
  };
  return codexCacheBonus;
}

export function getCurrentSummonCost(state: RuntimeState): number {
  const step = state.rules.summonCostStep + (hasOrdeal(state, 'costly') ? 1 : 0);
  return state.rules.summonCost + state.summonCount * step;
}

/** Free summons per match; they are part of the balance, so everybody gets the same few. */
export const MAX_FREE_SUMMONS = 3;

/** Fee for choosing the type of the next summon. */
export function getOrderCost(state: RuntimeState): number {
  return 8 + state.orderCount * 4;
}

/** Orders the type of the next summon. The fee is due now; changing an open order is free. */
export function orderTower(state: RuntimeState, id: TowerId): boolean {
  if (!state.towerPool.includes(id)) return false;
  if (state.nextTower === id) return true;
  if (state.nextTower === null) {
    const cost = getOrderCost(state);
    if (state.gold < cost) {
      showToast(state, `军饷不足（需 ${cost} 金）`);
      return false;
    }
    state.gold -= cost;
    state.orderCount += 1;
  }
  state.nextTower = id;
  showToast(state, `已指定：下一座召唤【${TOWERS[id].name}】`);
  sfx.play('tap');
  return true;
}

export const DRUM_BONUS = 0.35;
export const DRUM_SECONDS = 8;
const DRUM_COOLDOWN = 14;

export function getDrumCost(state: RuntimeState): number {
  return 6 + Math.floor(state.wave / 2);
}

/** Beats the war drums: all towers shoot faster for a few seconds. */
export function beatDrums(state: RuntimeState, L: LayoutMetrics): boolean {
  if (state.subPhase !== 'combat') {
    showToast(state, '开战后才能擂鼓');
    return false;
  }
  if (state.drumCd > 0) return false;
  const cost = getDrumCost(state);
  if (state.gold < cost) {
    showToast(state, `军饷不足（需 ${cost} 金）`);
    return false;
  }
  state.gold -= cost;
  state.drumTimer = DRUM_SECONDS;
  state.drumCd = DRUM_COOLDOWN;
  for (const slot of L.towerSlots) {
    if (state.towers[slot.index]) addParticles(state, slot.cx, slot.cy, PALETTE.coral, 5, 80);
  }
  showToast(state, `擂鼓强攻：全塔攻速 +${Math.round(DRUM_BONUS * 100)}%，持续 ${DRUM_SECONDS} 秒`);
  sfx.play('drum');
  haptics.pulse('light');
  return true;
}

export function getSellRefundRatio(state: RuntimeState): number {
  return Math.min(0.85, 0.7 + getTalentLevel(state, 't_refund') * 0.04);
}

export function getInterestCap(state: RuntimeState): number {
  return (
    state.rules.interestCap +
    getTalentLevel(state, 't_interest') * 6 +
    getCardStack(state, 'cm_3') * 12
  );
}

export function computeExpectedInterest(state: RuntimeState): number {
  return Math.min(getInterestCap(state), Math.floor(state.gold * state.rules.interestRate));
}

export function recalcHeroStats(state: RuntimeState, healRatio = 0): void {
  const hero = state.hero;
  const def = HEROES[hero.id];
  const codex = getCodexBonus(state);
  const lvScale = 1 + (hero.level - 1) * 0.09;

  let hpMult =
    lvScale *
    (1 + getTalentLevel(state, 't_hero') * 0.08 + codex.heroHpPct) *
    (1 + getCardStack(state, 'tm_hp') * 0.25) *
    (1 + getCardStack(state, 'sh_1') * 0.35);
  if (hero.promotion === 'mingwang') hpMult *= 1.45;
  if (hasEquip(state, 'xuantie_armor')) hpMult *= 1.45;
  if (hasEquipSet(state, 'zhenyue')) hpMult *= 1.25;

  const prevMax = Math.max(1, hero.maxHp);
  const ratio = hero.hp / prevMax;
  hero.maxHp = Math.round(def.baseHp * hpMult);
  hero.hp = Math.min(hero.maxHp, Math.round(hero.maxHp * Math.max(ratio, healRatio)));
  hero.atk = computeHeroAtk(state);
}

/** Bonus of the 守关血誓 card: 6% attack and attack speed per 10% of life lost. */
function getBloodOathBonus(state: RuntimeState): number {
  if (getCardStack(state, 'sh_9') === 0) return 0;
  const lost = 1 - state.hero.hp / Math.max(1, state.hero.maxHp);
  return Math.max(0, Math.floor(lost * 10)) * 0.06;
}

function getPromotion(state: RuntimeState): PromotionDef | undefined {
  const pid = state.hero.promotion;
  if (!pid) return undefined;
  const promos = HEROES[state.hero.id].promotions;
  return promos[0].id === pid ? promos[0] : promos[1].id === pid ? promos[1] : undefined;
}

function computeHeroAtk(state: RuntimeState): number {
  const hero = state.hero;
  let mult =
    (1 + (hero.level - 1) * 0.09) *
    (1 + getTalentLevel(state, 't_hero') * 0.08 + getCodexBonus(state).heroAtkPct) *
    (1 + getCardStack(state, 'tm_atk') * 0.12) *
    (1 + getBloodOathBonus(state));
  mult *= 1 + (getPromotion(state)?.atkBonus || 0);
  if (hasEquip(state, 'longlin_blade')) mult *= 1.38;
  mult *= 1 + HEROES[hero.id].shortLaneAtk * state.laneShortage;
  return Math.round(HEROES[hero.id].baseAtk * mult);
}

/** Lane lengths of a 19.5:9 screen, on which the numbers are tuned, and of a 16:9 screen. */
const FULL_LANE = 464;
const SHORT_LANE = 355;

function getLaneShortage(L: LayoutMetrics): number {
  const shortage = (FULL_LANE - (L.gateY - L.spawnY)) / (FULL_LANE - SHORT_LANE);
  return Math.max(0, Math.min(1.3, shortage));
}

export function getHeroBlockCap(state: RuntimeState): number {
  const def = HEROES[state.hero.id];
  let cap = def.blockCap;
  if (state.hero.promotion === 'mingwang') cap += 2;
  cap += getCardStack(state, 'sh_8') * 2;
  if (hasEquip(state, 'lieshi_shield')) cap += 1;
  return cap;
}

export function getHeroAttackInterval(state: RuntimeState): number {
  const hero = state.hero;
  const def = HEROES[hero.id];
  const petLv = getPetLevel(state);
  let spdBonus =
    getCardStack(state, 'tm_spd') * 0.11 +
    getCardStack(state, 'rg_1') * 0.26 +
    (hasEquip(state, 'chitong_crossbow') ? 0.18 : 0);
  if (state.petId === 'qilin') {
    spdBonus += 0.12 + (petLv - 1) * 0.035;
  }
  if (hero.promotion === 'zhuifeng') spdBonus += 0.42;
  if (hero.laneBuffTimer > 0) {
    if (hasEquip(state, 'fengyu_boots')) spdBonus += 0.35;
    if (getCardStack(state, 'rg_9') > 0) spdBonus += 0.3;
  }
  spdBonus += getBloodOathBonus(state);
  return Math.max(0.2, def.atkInterval / (1 + spdBonus));
}

/** The same seed and the same inputs replay the same match, whatever the frame rate. */
export function startNewMatch(
  state: RuntimeState,
  L: LayoutMetrics,
  emitPhase?: () => void,
  seed = createSeed(),
): void {
  const { daily } = state;
  state.rng = (daily ? daily.seed : seed) >>> 0;
  state.stepDebt = 0;
  const heroId = daily ? daily.heroId : state.trialHeroId || state.save.selectedHero || 'shield';
  const codex = getCodexBonus(state);
  state.ordeals = daily ? [...daily.ordeals] : getActiveOrdeals(state);
  state.towerPool = daily ? [...daily.pool] : sanitizePicks(state.save.towerPicks);

  state.phase = 'playing';
  state.titleModal = 'none';
  state.battleModal = 'none';
  state.pickPanel = 'none';
  state.affixTab = 'affix';
  state.selectedTowerSlot = null;
  state.modalGuard = 0;
  state.restartGuard = 0;
  state.elapsed = 0;
  state.matchTimer = state.rules.duration > 0 ? state.rules.duration : 0;
  state.shake = 0;
  state.hitStop = 0;

  state.wave = 1;
  state.subPhase = 'prep';
  state.prepTimer = state.rules.prepSeconds;
  state.gold = state.rules.startGold + getTalentLevel(state, 't_gold') * 8;
  state.summonCount = 0;
  state.freeSummonCooldownWaves = 0;
  state.freeSummonsUsed = 0;
  state.nextTower = null;
  state.orderCount = 0;
  state.drumTimer = 0;
  state.drumCd = 0;
  resetCommands(state);
  state.affairs = createAffairs();
  state.refineLevels = createRefineLevels();
  state.refineLevel = 0;
  state.gateLosses = {};
  state.laneShortage = getLaneShortage(L);
  state.gateMaxHp =
    state.rules.gateMaxHp +
    getTalentLevel(state, 't_gate') * 12 +
    codex.gateFlat -
    (hasOrdeal(state, 'ruined') ? 35 : 0);
  state.gateHp = state.gateMaxHp;
  state.reviveUsed = false;
  state.rerollCount = 0;

  state.hero = createInitialHero(heroId, L);
  state.petId = daily ? daily.petId : state.save.selectedPet || 'qilin';
  state.towers = new Array(12).fill(null);
  state.soldiers = [];
  state.enemies = [];
  state.spawnQueue = [];
  state.spawnClock = 0;
  state.projectiles = [];
  state.hazards = [];
  state.effects = [];
  state.arcs = [];
  state.ultFx = [];
  state.ultFxRest = 0;
  state.particles = [];
  state.floaters = [];
  state.damageNumbers = [];
  state.corpses = [];
  state.waveBanner = null;

  state.cardStacks = {};
  state.pendingLevelUps = 0;
  state.pendingPromotion = false;
  state.currentCardChoices = [];
  state.rerollAdUsedThisModal = false;
  state.materials = { xuantie: 0, chitong: 0, longlin: 0, fengyu: 0 };
  state.craftedEquips = [];

  const forgeLv = getTalentLevel(state, 't_forge');
  if (forgeLv >= 1) {
    state.materials[randomItem(state, COMMON_MATERIALS)] += 1;
  }
  if (forgeLv >= 2) {
    state.materials[randomItem(state, RARE_MATERIALS)] += 1;
  }

  state.challenge = createChallengeState();
  state.drag = null;
  state.kills = 0;
  state.challengesWon = 0;
  state.damageStats = createEmptyDamageStats();
  state.settlement = null;

  recalcHeroStats(state, 1);
  startGuide(state);
  // The tutorial hands out arrow towers and cannons
  if (state.guide) state.towerPool = [...DEFAULT_PICKS];
  state.toastTimer = 0;
  // The tutorial has its own instructions
  if (!state.guide) {
    showToast(
      state,
      daily
        ? '今日阵局：阵容、天赋与敌军人人相同，比谁守得好！'
        : state.endlessMode
          ? '无尽冲榜开启：坚守更多波次！'
          : `守卫蜀道 · 难${state.save.selectedDiff}：召唤合成防御塔，拖动英雄换道堵漏！`,
    );
  }
  if (emitPhase) emitPhase();
}

/** Ordeals only work on the hardest difficulty and only after it was beaten once. */
export function getActiveOrdeals(state: RuntimeState): OrdealId[] {
  const { save } = state;
  return save.hardestCleared && save.selectedDiff === DIFFICULTIES.length && !state.endlessMode
    ? [...save.ordeals]
    : [];
}

export function summonRandomTower(state: RuntimeState, L: LayoutMetrics, free = false): boolean {
  const emptyIndices: number[] = [];
  for (let i = 0; i < 12; i++) {
    if (!state.towers[i]) emptyIndices.push(i);
  }
  if (emptyIndices.length === 0) {
    showToast(state, '塔位已满：拖动两个同款同星塔合成，或向下拖出售！');
    return false;
  }
  const cost = free ? 0 : getCurrentSummonCost(state);
  if (!free && state.gold < cost) {
    showToast(state, `军饷不足（需 ${cost} 金）`);
    return false;
  }
  if (free) {
    state.freeSummonCooldownWaves = 2;
    state.freeSummonsUsed += 1;
  } else {
    state.gold -= cost;
    state.summonCount += 1;
  }

  // 优先选中间双道隔离列空位，体验更友好
  const middle = emptyIndices.filter((i) => i % 4 === 1 || i % 4 === 2);
  const slotIndex = randomItem(state, middle.length > 0 ? middle : emptyIndices);
  const guidedTower = getGuidedTower(state);
  // Drawn even when it is not used, so an order does not shift the random numbers that follow
  const drawn = randomItem(state, state.towerPool);
  const towerId = guidedTower || state.nextTower || drawn;
  if (!guidedTower) state.nextTower = null;
  const luckyChance = getTalentLevel(state, 't_lucky') * 0.05;
  const star = !guidedTower && random(state) < luckyChance ? 2 : 1;

  state.towers[slotIndex] = {
    uid: allocUid(),
    slotIndex,
    id: towerId,
    star,
    investedGold: free ? state.rules.summonCost : cost,
    cooldown: towerId === 'barracks' ? 0.5 : 0.2,
    shotCount: 0,
    recoil: 0,
    muzzleFlash: 0,
    fireAngle: Math.PI * 0.5,
  };

  const slot = L.towerSlots[slotIndex];
  if (slot) {
    addParticles(state, slot.cx, slot.cy, star >= 2 ? PALETTE.gold : PALETTE.mintDeep, 12);
    addFloater(
      state,
      slot.cx,
      slot.cy - 16,
      `${star}★${TOWERS[towerId].shortName}`,
      star >= 2 ? PALETTE.coralDark : PALETTE.ink,
      12,
    );
  }
  sfx.play('summon');
  noteGuideAction(state, 'summon');
  return true;
}

/** Damage bonus per refinement for the chosen tower type. */
export const REFINE_BONUS = 0.18;

/** Earlier gold is better spent on towers, so the offer would only mislead new players. */
const REFINE_FROM_WAVE = 6;

/** Refining is the use for spare gold late in a match, when another tower costs too much. */
export function canRefine(state: RuntimeState): boolean {
  return state.wave >= REFINE_FROM_WAVE && state.towers.some((t) => t !== null);
}

export function getRefineCost(state: RuntimeState): number {
  return 60 + state.refineLevel * 30;
}

/** Types that stand on the field; only those are worth refining. */
export function getRefinableTowers(state: RuntimeState): TowerId[] {
  return state.towerPool.filter((id) => state.towers.some((t) => t && t.id === id));
}

export function getRefineMult(state: RuntimeState, id: TowerId): number {
  return 1 + state.refineLevels[id] * REFINE_BONUS;
}

export function refineTowers(state: RuntimeState, id: TowerId, L: LayoutMetrics): boolean {
  if (!canRefine(state) || state.refineGuard > 0) return false;
  if (!state.towers.some((t) => t && t.id === id)) return false;
  const cost = getRefineCost(state);
  if (state.gold < cost) {
    showToast(state, `军饷不足（需 ${cost} 金）`);
    return false;
  }
  state.gold -= cost;
  state.refineLevel += 1;
  state.refineLevels[id] += 1;
  const level = state.refineLevels[id];
  for (const slot of L.towerSlots) {
    if (state.towers[slot.index]?.id === id) addParticles(state, slot.cx, slot.cy, PALETTE.gold, 8, 80);
  }
  showToast(state, `【${TOWERS[id].name}】精锻 ${level} 级：伤害 +${Math.round(level * REFINE_BONUS * 100)}%`);
  sfx.play('craft');
  haptics.pulse('light');
  return true;
}

export function mergeOrSwapTowers(
  state: RuntimeState,
  fromIdx: number,
  toIdx: number,
  L: LayoutMetrics,
): boolean {
  if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= 12 || toIdx < 0 || toIdx >= 12) return false;
  const src = state.towers[fromIdx];
  if (!src) return false;
  const dst = state.towers[toIdx];

  if (!dst) {
    src.slotIndex = toIdx;
    state.towers[toIdx] = src;
    state.towers[fromIdx] = null;
    if (state.selectedTowerSlot === fromIdx) state.selectedTowerSlot = toIdx;
    reassignBarracksSoldiers(state, fromIdx, toIdx, L);
    sfx.play('tap');
    return true;
  }

  if (dst.id === src.id && dst.star === src.star && dst.star < 5) {
    dst.star += 1;
    dst.investedGold += src.investedGold;
    dst.cooldown = Math.min(dst.cooldown, 0.2);
    state.towers[fromIdx] = null;
    if (state.selectedTowerSlot === fromIdx) state.selectedTowerSlot = toIdx;
    // 清理旧兵营卫兵，让高星兵营立即补刷精锐
    state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== fromIdx);

    const slot = L.towerSlots[toIdx];
    if (slot) {
      addParticles(state, slot.cx, slot.cy, PALETTE.gold, 18, 120);
      addFloater(
        state,
        slot.cx,
        slot.cy - 20,
        dst.star === 3 ? `3★特效解锁！` : dst.star === 5 ? `5★终极升华！` : `升至 ${dst.star}★！`,
        PALETTE.coralDark,
        14,
      );
    }
    sfx.play('merge');
    haptics.pulse('light');
    noteGuideAction(state, 'merge');
    return true;
  }

  // 互换位置
  src.slotIndex = toIdx;
  dst.slotIndex = fromIdx;
  state.towers[toIdx] = src;
  state.towers[fromIdx] = dst;
  if (state.selectedTowerSlot === fromIdx) state.selectedTowerSlot = toIdx;
  else if (state.selectedTowerSlot === toIdx) state.selectedTowerSlot = fromIdx;
  reassignBarracksSoldiers(state, fromIdx, toIdx, L);
  sfx.play('tap');
  return true;
}

// Soldiers follow their barracks in both directions of a swap; otherwise the soldiers of the
// displaced barracks stay orphaned and it keeps recruiting beyond its cap.
function reassignBarracksSoldiers(
  state: RuntimeState,
  fromIdx: number,
  toIdx: number,
  L: LayoutMetrics,
): void {
  for (const s of state.soldiers) {
    let newIdx: number;
    if (s.towerSlotIndex === fromIdx) newIdx = toIdx;
    else if (s.towerSlotIndex === toIdx) newIdx = fromIdx;
    else continue;

    const slot = L.towerSlots[newIdx];
    if (!slot) continue;
    s.towerSlotIndex = newIdx;
    const lane = slot.coveredLanes[0];
    s.lane = lane;
    s.homeX = L.laneCenters[lane];
    s.homeY = Math.min(L.heroY - 34, slot.cy + 14);
  }
}

export function sellTower(state: RuntimeState, slotIdx: number, L: LayoutMetrics): boolean {
  const t = state.towers[slotIdx];
  if (!t) return false;
  const refund = Math.max(5, Math.round(t.investedGold * getSellRefundRatio(state)));
  state.gold += refund;
  state.towers[slotIdx] = null;
  if (state.selectedTowerSlot === slotIdx) state.selectedTowerSlot = null;
  state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== slotIdx);
  const slot = L.towerSlots[slotIdx];
  if (slot) {
    addFloater(state, slot.cx, slot.cy, `回收 +${refund}金`, PALETTE.goldDark, 13);
  }
  sfx.play('tap');
  return true;
}

export function isHeroOnField(state: RuntimeState): boolean {
  return !state.hero.inChallenge && state.hero.respawnTimer <= 0;
}

/** Hero command bonuses for towers (global + same-lane), active only while hero fights on the main field. */
export function getHeroTowerBuffForSlot(
  state: RuntimeState,
  coveredLanes: number[],
): { dmgBonus: number; spdBonus: number; commanded: boolean } {
  if (!isHeroOnField(state)) return { dmgBonus: 0, spdBonus: 0, commanded: false };
  const def = HEROES[state.hero.id];
  const promo = getPromotion(state);
  let dmgBonus = def.towerBonus + (promo?.towerBonus || 0);
  let spdBonus = 0;
  let commanded = false;
  if (coveredLanes.includes(state.hero.lane)) {
    const laneDmg = (def.laneTowerDmgBonus || 0) + (promo?.laneTowerDmgBonus || 0);
    const laneSpd = (def.laneTowerSpdBonus || 0) + (promo?.laneTowerSpdBonus || 0);
    if (laneDmg > 0 || laneSpd > 0) {
      dmgBonus += laneDmg;
      spdBonus += laneSpd;
      commanded = true;
    }
  }
  return { dmgBonus, spdBonus, commanded };
}

/** Live effective stats of a built tower for UI inspection tooltips. */
export function getTowerLiveStats(
  state: RuntimeState,
  slotIndex: number,
  L: LayoutMetrics,
): { atk: number; interval: number; commanded: boolean; qilinBuff: boolean } | null {
  const t = state.towers[slotIndex];
  const slot = L.towerSlots[slotIndex];
  if (!t || !slot) return null;
  const def = TOWERS[t.id];
  const codex = getCodexBonus(state);
  const heroBuff = getHeroTowerBuffForSlot(state, slot.coveredLanes);
  const typeTalent =
    t.id === 'barracks'
      ? 1 + getTalentLevel(state, 't_barracks') * 0.12
      : def.damageType === 'physical'
        ? 1 + getTalentLevel(state, 't_phys') * 0.08
        : 1 + getTalentLevel(state, 't_magic') * 0.08;
  const globalDmgMult =
    (1 + getCardStack(state, 'cm_1') * 0.2) *
    (1 + getCardStack(state, 'tm_atk') * 0.12) *
    getRefineMult(state, t.id) *
    (1 + heroBuff.dmgBonus);
  const flankBonus = t.id !== 'barracks' && slot.coveredLanes.length === 1 ? 1.12 : 1.0;
  const eliteMult = t.id === 'barracks' && t.star >= 3 ? 1.45 : 1.0;
  const atk = Math.round(
    def.baseAtk * getTowerStarMultiplier(t.star) * typeTalent * globalDmgMult * flankBonus * eliteMult,
  );
  let spdMult =
    1 +
    codex.towerSpdPct +
    getCardStack(state, 'cm_2') * 0.16 +
    getCardStack(state, 'tm_spd') * 0.11 +
    (hasEquip(state, 'chitong_crossbow') ? 0.18 : 0) +
    (state.drumTimer > 0 ? DRUM_BONUS : 0) +
    heroBuff.spdBonus;
  if ((t.id === 'ice' || t.id === 'thunder' || t.id === 'poison') && getCardStack(state, 'mg_8') > 0) {
    spdMult += getCardStack(state, 'mg_8') * 0.2;
  }
  const qilinBuff =
    state.petId === 'qilin' && isHeroOnField(state) && slot.coveredLanes.includes(state.hero.lane);
  if (qilinBuff) {
    spdMult += 0.12 + (getPetLevel(state) - 1) * 0.035;
  }
  const baseInterval = t.id === 'barracks' && t.star >= 5 ? def.atkInterval * 0.65 : def.atkInterval;
  return {
    atk,
    interval: Math.max(0.18, baseInterval / spdMult),
    commanded: heroBuff.commanded,
    qilinBuff,
  };
}

export interface HeroBuildSummary {
  heroName: string;
  promotionName: string | null;
  level: number;
  atk: number;
  hp: number;
  maxHp: number;
  interval: number;
  critRate: number;
  critMult: number;
  blockCap: number;
  refineLevel: number;
  petName: string;
  petAuraName: string;
  petLevel: number;
  sets: string[];
  cards: Array<{ id: string; name: string; tag: string; accent: string; stacks: number; maxStacks: number }>;
}

/** Snapshot of the player's current hero stats, skill cards, sets and refine level for in-battle inspection. */
export function getHeroBuildSummary(state: RuntimeState): HeroBuildSummary {
  const hero = state.hero;
  const def = HEROES[hero.id];
  const promo = getPromotion(state);
  const crit = getHeroCritProfile(state);
  const pet = PETS[state.petId];
  const sets: string[] = [];
  if (hasEquipSet(state, 'zhenyue')) sets.push(EQUIP_SETS.zhenyue.name);
  if (hasEquipSet(state, 'longfeng')) sets.push(EQUIP_SETS.longfeng.name);
  const cards: HeroBuildSummary['cards'] = [];
  for (const c of SKILL_CARDS) {
    const stacks = state.cardStacks[c.id] || 0;
    if (stacks > 0) {
      cards.push({ id: c.id, name: c.name, tag: c.tag, accent: c.accent, stacks, maxStacks: c.maxStacks });
    }
  }
  cards.sort((a, b) => b.stacks - a.stacks);
  return {
    heroName: def.name,
    promotionName: promo ? promo.name : null,
    level: hero.level,
    atk: hero.atk,
    hp: Math.max(0, Math.round(hero.hp)),
    maxHp: Math.max(1, Math.round(hero.maxHp)),
    interval: getHeroAttackInterval(state),
    critRate: Math.min(1, crit.rate),
    critMult: crit.mult,
    blockCap: getHeroBlockCap(state),
    refineLevel: state.refineLevel,
    petName: pet.name,
    petAuraName: pet.auraName,
    petLevel: getPetLevel(state),
    sets,
    cards,
  };
}

export function switchHeroLane(state: RuntimeState, targetLane: number, L: LayoutMetrics): void {
  const clamped = Math.max(0, Math.min(2, targetLane));
  if (state.hero.lane !== clamped) {
    state.hero.lane = clamped;
    state.hero.laneBuffTimer = 3.0;
    // 解除旧车道敌人的英雄阻挡状态
    for (const e of state.enemies) {
      if (e.lane !== clamped) e.blockedByHero = false;
    }

    // 换道主动特性（2.5秒内置冷却，仅正面战斗期间触发）
    const hero = state.hero;
    if (isHeroOnField(state) && state.subPhase === 'combat' && hero.laneSkillCd <= 0) {
      const lx = L.laneCenters[clamped];
      if (hero.id === 'shield') {
        hero.laneSkillCd = 2.5;
        const gain = Math.round(hero.maxHp * 0.14);
        hero.shield = Math.min(Math.round(hero.maxHp * 0.6), hero.shield + gain);
        const slamDmg = Math.round(hero.atk * 0.85);
        for (const e of [...state.enemies]) {
          if (e.hp <= 0) continue;
          if (e.lane === clamped && Math.hypot(e.x - lx, e.y - L.heroY) <= 110) {
            e.slowTimer = Math.max(e.slowTimer, 2.0);
            e.slowFactor = Math.max(e.slowFactor, 0.35);
            applyDamageToEnemy(state, e, slamDmg, 'physical', L, true);
          }
        }
        addImpactEffect(state, 'shield_slam', lx, L.heroY, 54, PALETTE.gold, 0.32);
        addParticles(state, lx, L.heroY, PALETTE.gold, 10, 95);
        addFloater(state, lx, L.heroY - 22, '盾冲震地！', PALETTE.goldDark, 12);
      } else if (hero.id === 'ranger') {
        hero.laneSkillCd = 2.5;
        hero.guaranteedCrit = true;
        addParticles(state, lx, L.heroY - 8, PALETTE.gold, 8, 70);
        addFloater(state, lx, L.heroY - 22, '必暴就绪', PALETTE.goldDark, 11.5);
      }
    }

    sfx.play('tap');
    noteGuideAction(state, 'lane');
  }
  // The hero runs over (see updateHeroAndChallenge) and faces the new lane; blocking already
  // follows hero.lane, so the run costs nothing in combat
  const dx = L.laneCenters[clamped] - state.hero.x;
  if (Math.abs(dx) > 1) state.hero.facing = dx > 0 ? 1 : -1;
}

export function getCraftableEquips(state: RuntimeState): EquipId[] {
  return EQUIP_ORDER.filter((eqId) => {
    if (hasEquip(state, eqId) || hasEquip(state, getRivalEquip(eqId))) return false;
    const recipe = EQUIPMENTS[eqId].recipe;
    return (Object.keys(recipe) as MaterialId[]).every(
      (mat) => state.materials[mat] >= (recipe[mat] || 0),
    );
  });
}

export function craftEquipment(state: RuntimeState, equipId: EquipId, L: LayoutMetrics): boolean {
  if (hasEquip(state, equipId)) return false;
  const rival = getRivalEquip(equipId);
  if (hasEquip(state, rival)) {
    showToast(state, `已锻造【${EQUIPMENTS[rival].name}】，两件只能选一`);
    return false;
  }
  const def = EQUIPMENTS[equipId];
  for (const mat of Object.keys(def.recipe) as MaterialId[]) {
    if (state.materials[mat] < (def.recipe[mat] || 0)) {
      showToast(state, '锻造材料不足！可挑战秘境BOSS获取稀有材料');
      return false;
    }
  }
  for (const mat of Object.keys(def.recipe) as MaterialId[]) {
    state.materials[mat] -= def.recipe[mat] || 0;
  }
  state.craftedEquips.push(equipId);
  state.refineGuard = 0.7;

  let newCodex = false;
  if (!state.save.equipCodex.includes(equipId)) {
    state.save.equipCodex.push(equipId);
    newCodex = true;
  }
  addWeeklyProgress(state.save, 'craft');
  persistSaveData(state.save);

  recalcHeroStats(state, 0);
  addParticles(state, L.forgeBox.x + L.forgeBox.w * 0.5, L.forgeBox.y + 30, PALETTE.gold, 20, 130);
  sfx.play('craft');

  const setMsg =
    def.setId && hasEquipSet(state, def.setId) ? ` · 激活【${EQUIP_SETS[def.setId].name}】！` : '';
  showToast(
    state,
    `合成【${def.name}】${setMsg}${newCodex ? '（新图鉴永久加成已点亮）' : ''}`,
  );
  if (isForgeFinished(state)) {
    let gold = 0;
    for (const mat of MATERIAL_ORDER) {
      gold += state.materials[mat] * getMaterialGold(mat);
      state.materials[mat] = 0;
    }
    state.gold += gold;
  }
  return true;
}

/** All three talismans of the match are forged; from now on materials turn into gold. */
export function isForgeFinished(state: RuntimeState): boolean {
  return state.craftedEquips.length >= EQUIP_PAIRS.length;
}

function getMaterialGold(mat: MaterialId): number {
  return MATERIALS[mat].rare ? MATERIAL_GOLD.rare : MATERIAL_GOLD.common;
}

/** Adds a material, or its worth in gold when there is nothing left to forge. */
function gainMaterial(state: RuntimeState, mat: MaterialId): void {
  if (isForgeFinished(state)) state.gold += getMaterialGold(mat);
  else state.materials[mat] += 1;
}

export function getDuelBoss(state: RuntimeState): ChallengeBossDef {
  return CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
}

export function getDuelTicket(state: RuntimeState, mode: DuelModeId): number {
  return Math.round(getDuelBoss(state).ticketCost * DUEL_MODES[mode].ticketMult);
}

/** Damage per second of the hero's ordinary attacks in a duel, without ultimates. */
function estimateDuelDps(state: RuntimeState): number {
  const { hero } = state;
  const crit = getHeroCritProfile(state);
  const critMult = 1 + Math.min(1, crit.rate) * (crit.mult - 1);
  let perHit: number;
  if (hero.id === 'ranger') {
    const shots = (hero.promotion === 'zhuifeng' ? 3 : 2) + getCardStack(state, 'rg_3');
    perHit = shots * 0.62 * 1.2;
  } else if (hero.id === 'shield') {
    perHit = (1 + getCardStack(state, 'sh_3') * 0.25) * (hero.promotion === 'liedi' ? 1.19 : 1);
  } else {
    perHit =
      (1 + getCardStack(state, 'mg_1') * 0.22) *
      (hasEquip(state, 'jinglei_seal') ? 1.28 : 1) *
      (getCardStack(state, 'mg_9') > 0 ? 1.25 : 1) *
      (hero.promotion === 'leifa' ? 1.8 : hero.promotion === 'bingpo' ? 1.22 : 1) *
      // The storm of the ultimate strikes the duel boss many times over
      1.9;
  }
  return (hero.atk * perHit * critMult * getDuelDamageMult(state)) / getHeroAttackInterval(state);
}

function getDuelDamageMult(state: RuntimeState): number {
  return (
    1 +
    getTalentLevel(state, 't_trial') * 0.12 +
    getCardStack(state, 'cm_6') * 0.26 +
    (hasEquip(state, 'fengyu_boots') ? 0.22 : 0)
  );
}

/** Seconds of ordinary attacks a duel should take, before ultimates and counters shorten it. */
const DUEL_SECONDS = 24;
/** A single hit takes at most this share of the life of the duel boss. */
const DUEL_MAX_HIT = 0.16;

/**
 * Life of the duel boss. It follows the damage of the hero closely, because builds differ by more
 * than ten times and a fixed life would make duels last one second or time out. A stronger build
 * still wins faster.
 */
function getDuelBossHp(state: RuntimeState, mode: DuelModeId): number {
  const base = getDuelBoss(state).hp * (0.85 + getMatchDifficulty(state).hpMult * 0.2);
  const fitted = estimateDuelDps(state) * DUEL_SECONDS;
  return Math.max(200, Math.round(Math.pow(base, 0.2) * Math.pow(fitted, 0.8) * DUEL_MODES[mode].hpMult));
}

/**
 * Life the damage of the duel boss is measured by. Only a small part of what a tough build adds
 * counts, and the armor a hero is born with does not, so all heroes have to dodge.
 */
function getDuelReferenceHp(state: RuntimeState): number {
  const { hero } = state;
  const def = HEROES[hero.id];
  const plain = def.baseHp * (1 + (hero.level - 1) * 0.09);
  return (Math.pow(plain, 0.2) * Math.pow(hero.maxHp, 0.8) * def.duelRisk) / (1 - def.armor);
}

/** Seconds the boss visibly winds up before a charged hit. */
export const DUEL_CHARGE_S = 1.3;
/** A dodge covers a hit that lands within this time; pressed earlier it is wasted. */
export const DUEL_DODGE_S = 0.7;
const DUEL_DODGE_CD = 1.5;

/** Leaves the challenge gate, however the duel ended. */
function endDuel(state: RuntimeState, cooldownWaves: number, note: string): void {
  const { challenge, hero } = state;
  challenge.active = false;
  challenge.cooldownWaves = cooldownWaves;
  challenge.charge = 0;
  challenge.dodgeTimer = 0;
  challenge.exposed = 0;
  challenge.frontlineDanger = false;
  challenge.dangerAlerted = false;
  challenge.lastResultNote = note;
  hero.inChallenge = false;
  hero.duelPoisonStacks = 0;
  hero.duelPoisonTimer = 0;
  hero.duelRuneTimer = 0;
}

function addDuelFloater(state: RuntimeState, L: LayoutMetrics, text: string, color: string): void {
  const at = getDuelBossPos(L);
  addFloater(state, at.x, at.y - 24, text, color, 12);
}

/** The player's dodge: it only helps against a charged hit that lands within a moment. */
export function dodgeDuel(state: RuntimeState): boolean {
  const ch = state.challenge;
  if (!ch.active || ch.dodgeCd > 0) return false;
  ch.dodgeTimer = DUEL_DODGE_S;
  ch.dodgeCd = DUEL_DODGE_CD;
  sfx.play('tap');
  haptics.pulse('light');
  return true;
}

/** An ultimate breaks the charged hit of the duel boss and the ground strike of the final boss. */
function interruptBosses(state: RuntimeState, L: LayoutMetrics): void {
  const ch = state.challenge;
  if (state.hero.inChallenge && ch.active && ch.charge > 0) {
    ch.charge = 0;
    ch.skillCd = DUEL_MODES[ch.mode].skillGap;
    ch.exposed = 2.2;
    addDuelFloater(state, L, '打断！', PALETTE.goldDark);
  }
  for (const e of state.enemies) {
    if (e.boss && e.boss.cast > 0) {
      e.boss.cast = 0;
      e.boss.skillCd = BOSS_STRIKE_GAP;
      e.stunTimer = Math.max(e.stunTimer, 1.5);
      addFloater(state, e.x, e.y - 40, '打断裂地！', PALETTE.goldDark, 14);
    }
  }
}

export function startChallengeDuel(state: RuntimeState, mode: DuelModeId = 'normal'): boolean {
  if (state.wave < 3) {
    showToast(state, '第3波起解锁挑战门！');
    return false;
  }
  if (state.challenge.active) return false;
  if (state.challenge.cooldownWaves > 0) {
    showToast(state, `挑战门整备中（还需 ${state.challenge.cooldownWaves} 波）`);
    return false;
  }
  if (state.hero.respawnTimer > 0) {
    showToast(state, '英雄重整中，暂无法进入挑战门');
    return false;
  }
  const boss = getDuelBoss(state);
  const ticket = getDuelTicket(state, mode);
  if (state.gold < ticket) {
    showToast(state, `门票不足（需 ${ticket} 金）`);
    return false;
  }

  state.gold -= ticket;
  state.pickPanel = 'none';
  state.challenge.active = true;
  state.challenge.mode = mode;
  state.challenge.bossMaxHp = getDuelBossHp(state, mode);
  state.challenge.bossHp = state.challenge.bossMaxHp;
  state.challenge.bossAtkCooldown = 1.1;
  state.challenge.timer = DUEL_TIME_LIMIT;
  state.challenge.charge = 0;
  state.challenge.skillCd = 1.6;
  state.challenge.dodgeTimer = 0;
  state.challenge.dodgeCd = 0;
  state.challenge.exposed = 0;
  state.challenge.bossHurtFlash = 0;
  state.challenge.frontlineDanger = false;
  state.challenge.dangerAlerted = false;

  state.hero.inChallenge = true;
  state.hero.duelPoisonStacks = 0;
  state.hero.duelPoisonTimer = 0;
  state.hero.duelPoisonDps = 0;
  state.hero.duelRuneTimer = 0;
  state.hero.duelRuneDmg = 0;
  for (const e of state.enemies) {
    e.blockedByHero = false;
  }
  sfx.play('drum');
  showToast(state, `单挑【${boss.name}】：它蓄力时看准时机点「闪避」！`);
  return true;
}

export function retreatFromChallenge(state: RuntimeState): void {
  if (!state.challenge.active) return;
  endDuel(state, 1, '已撤回守城（门票不退）');
  sfx.play('tap');
  showToast(state, '英雄已撤回正面城门驻守！');
}

/** Difficulty the player chose, or the fixed one of the daily match. */
export function getMatchLevel(state: RuntimeState): number {
  return state.daily ? DAILY_DIFFICULTY : state.save.selectedDiff;
}

/** Difficulty of the running match; endless never uses the easiest one. */
export function getMatchDifficulty(state: RuntimeState): DifficultyDef {
  const level = state.endlessMode ? Math.max(2, getMatchLevel(state)) : getMatchLevel(state);
  return DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, level - 1))];
}

export function beginWaveCombat(state: RuntimeState, early = false, L?: LayoutMetrics): void {
  if (state.subPhase === 'combat') return;
  if (early && state.prepTimer > 0.4) {
    const bonus = Math.max(4, Math.round(state.prepTimer * 2.5));
    state.gold += bonus;
    if (L) {
      addFloater(state, L.W * 0.5, L.battleTop + 42, `提前开波 +${bonus}金`, PALETTE.goldDark, 14);
    }
  }
  state.subPhase = 'combat';
  state.prepTimer = 0;

  const diff = getMatchDifficulty(state);
  const waveDef = buildWaveDef(state.wave, diff.level);
  const frenzy = getFrenzy(state.wave);
  const hpMult =
    (1 + (state.wave - 1) * diff.hpGrowth) *
    diff.hpMult *
    frenzy.hp *
    state.rules.enemyHpScale *
    (hasOrdeal(state, 'stout') ? 1.2 : 1);
  const atkMult =
    (1 + (state.wave - 1) * 0.08) * diff.atkMult * frenzy.atk * (hasOrdeal(state, 'fierce') ? 1.3 : 1);
  const speedMult =
    diff.speedMult * frenzy.speed * state.rules.enemySpeedScale * (hasOrdeal(state, 'swift') ? 1.12 : 1);
  if (frenzy.level === 1) showToast(state, '敌军狂暴！此后每一波都会更强更快');

  const queue: SpawnQueueItem[] = [];
  let delayCursor = 0.25;

  for (const g of waveDef.groups) {
    for (let i = 0; i < g.count; i++) {
      const lane = g.archetype === 'boss' ? 1 : (i + state.wave) % 3;
      queue.push({
        delay: delayCursor,
        lane,
        archetype: g.archetype,
        skin: g.skin,
        affixes: [...g.affixes],
        hpMult: g.hpMult * hpMult,
        atkMult,
        speedMult: g.speedMult * speedMult,
      });
      delayCursor += g.archetype === 'boss' ? 1.4 : g.archetype === 'elite' ? 1.15 : 0.72;
    }
  }
  callTauntedEnemies(state, waveDef, queue, hpMult, atkMult, speedMult);

  state.spawnQueue = queue;
  state.spawnClock = 0;
  if (state.wave >= 3) {
    state.challenge.unlocked = true;
  }

  // 波次高潮非阻塞国风卷轴预警横幅（纯视觉反馈，不影响任何随机数或数值）
  const waveAffixes = new Set<AffixId>();
  for (const g of waveDef.groups) {
    for (const a of g.affixes) waveAffixes.add(a);
  }
  const affixSummary =
    waveAffixes.size > 0
      ? `词缀：${Array.from(waveAffixes).map((a) => AFFIXES[a].name).join('/')}`
      : '';
  if (waveDef.isBoss) {
    showWaveBanner(state, {
      kind: 'boss',
      title: `魔尊降临 · 第${state.wave}波`,
      subtitle: affixSummary ? `${affixSummary} · 中路决战备好大招！` : '高血首领压阵中路 · 集中火力与大招！',
      accent: PALETTE.coral,
      iconSlot: 'boss_final',
      life: 2.1,
    });
  } else if (frenzy.level === 1) {
    showWaveBanner(state, {
      kind: 'frenzy',
      title: `无尽狂暴 · 第${state.wave}波`,
      subtitle: '此后每波敌军血攻速逐层飙升 · 坚守到底！',
      accent: PALETTE.hpDanger,
      iconSlot: 'enemy_elite',
      life: 2.0,
    });
  } else if (waveDef.isElite) {
    const eliteGroup = waveDef.groups.find((g) => g.archetype === 'elite');
    const skin = eliteGroup?.skin;
    const eliteTitle =
      skin === 'enemy_vanguard'
        ? `铁甲先锋 · 第${state.wave}波`
        : skin === 'enemy_twin'
          ? `赤炎双子 · 第${state.wave}波`
          : `精英魔将 · 第${state.wave}波`;
    showWaveBanner(state, {
      kind: 'elite',
      title: eliteTitle,
      subtitle: affixSummary ? `${affixSummary} · 击杀必掉稀有材料` : '精锐压境 · 击杀必掉稀有兵符材料',
      accent: PALETTE.goldDark,
      iconSlot: skin || 'enemy_elite',
      life: 1.9,
    });
  } else if (state.wave > 1 && (state.wave - 1) % 5 === 0) {
    const seasonIdx = Math.floor((state.wave - 1) / 5) % 3;
    const seasonInfo: Array<[string, string, string]> = [
      ['春谷重临 · 青翠蜀道', '花雨纷飞，整军再战新轮回', PALETTE.mintForest],
      ['秋岭暮色 · 枫染剑阁', '落叶萧萧，魔潮攻势渐紧', PALETTE.coralDark],
      ['寒峰雪关 · 飞雪守城', '严冬降临，魔尊决战将至', PALETTE.frostJade],
    ];
    const [sTitle, sSub, sAccent] = seasonInfo[seasonIdx];
    showWaveBanner(state, {
      kind: 'season',
      title: sTitle,
      subtitle: affixSummary ? `${sSub} · ${affixSummary}` : sSub,
      accent: sAccent,
      life: 1.8,
    });
  }
  sfx.play('drum');
}

function getUltDamage(state: RuntimeState): number {
  const bonus = 1 + getCodexBonus(state).ultDmgPct + (hasEquip(state, 'jinglei_seal') ? 0.28 : 0);
  return Math.round(state.hero.atk * HEROES[state.hero.id].ultPower * bonus);
}

function getHeroCritProfile(state: RuntimeState): { rate: number; mult: number } {
  const hero = state.hero;
  const def = HEROES[hero.id];
  const rate =
    def.critRate +
    (hero.promotion === 'zhuifeng' ? 0.25 : 0) +
    getCardStack(state, 'rg_2') * 0.16 +
    (hasEquip(state, 'longlin_blade') ? 0.18 : 0);
  const mult =
    1.75 + (hero.promotion === 'zhuifeng' ? 0.55 : 0) + getCardStack(state, 'rg_2') * 0.35;
  return { rate, mult };
}

function getBaselinePoisonDps(wave: number): number {
  return 9 + wave * 1.2;
}

function getHeroPoisonDps(state: RuntimeState): number {
  return Math.max(getBaselinePoisonDps(state.wave), state.hero.atk * 0.18);
}

export function triggerHeroUltimate(state: RuntimeState, L: LayoutMetrics): boolean {
  const hero = state.hero;
  if (hero.respawnTimer > 0 || hero.ultEnergy < hero.ultMax) return false;
  hero.ultEnergy = 0;
  hero.ultPending = 0;
  // Longer attack pose than an ordinary hit
  hero.recoil = 2;
  startUltFx(state);
  sfx.play('ult');
  haptics.pulse('medium');
  noteGuideAction(state, 'ult');
  interruptBosses(state, L);

  const ultDmg = getUltDamage(state);

  if (hero.id === 'shield') {
    const mingwangShieldMult = hero.promotion === 'mingwang' ? 1.3 : 1;
    const shieldGain = Math.round(
      hero.maxHp * 0.45 * (1 + getCardStack(state, 'sh_4') * 0.3) * mingwangShieldMult,
    );
    hero.shield = Math.max(hero.shield, shieldGain);
    if (hero.promotion === 'mingwang') {
      hero.mingwangPulseTimer = 4.0;
      hero.mingwangPulseTick = 0.75;
    }
    const gateHeal = 6 + getCardStack(state, 'sh_4') * 10;
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);

    if (hero.inChallenge && state.challenge.active) {
      const bossUltDmg = hero.promotion === 'liedi' ? Math.round(ultDmg * 1.25) : ultDmg;
      damageChallengeBoss(state, bossUltDmg, L, hero.promotion === 'liedi');
    }
    for (const e of [...state.enemies]) {
      if (e.hp <= 0) continue;
      if (hero.promotion === 'liedi') {
        e.physVulnTimer = Math.max(e.physVulnTimer, 4.0);
        e.physVulnBonus = Math.max(e.physVulnBonus, 0.2);
      }
      const finalUltDmg = hero.promotion === 'liedi' && e.isElite ? Math.round(ultDmg * 1.25) : ultDmg;
      applyDamageToEnemy(state, e, finalUltDmg, 'physical', L, true);
      e.slowTimer = Math.max(e.slowTimer, 3.2);
      e.slowFactor = Math.max(e.slowFactor, 0.4);
      e.stunTimer = Math.max(e.stunTimer, 1.2);
    }
    addParticles(state, hero.x, hero.y, PALETTE.gold, 24, 150);
    // The banner names the ultimate, so the text only tells what the gate got back
    const beside = hero.lane === 2 ? -72 : 72;
    // During a duel a notice covers the usual place
    const floaterY = hero.inChallenge ? L.heroY - 26 : L.gateY - 14;
    addFloater(state, hero.x + beside, floaterY, `城门 +${gateHeal}`, PALETTE.mintLight, 15, true);
    return true;
  }

  if (hero.id === 'ranger') {
    const arrows = 16 + getCardStack(state, 'rg_4') * 8;
    const critProfile = getHeroCritProfile(state);
    const duyingPoisonDps = hero.promotion === 'duying' ? getHeroPoisonDps(state) : 0;

    if (hero.inChallenge && state.challenge.active) {
      let duelUltDmg = Math.round(ultDmg * arrows * 0.36);
      let isCrit = false;
      if (hero.promotion === 'zhuifeng') {
        const expectedCritFactor = 1 + Math.min(1, critProfile.rate) * (critProfile.mult - 1) * 0.65;
        duelUltDmg = Math.round(duelUltDmg * expectedCritFactor);
        isCrit = true;
      }
      damageChallengeBoss(state, duelUltDmg, L, isCrit);
      if (hero.promotion === 'duying' && state.challenge.active) {
        hero.duelPoisonDps = Math.max(hero.duelPoisonDps, duyingPoisonDps);
        hero.duelPoisonTimer = 4.2;
        hero.duelPoisonStacks = Math.min(6, hero.duelPoisonStacks + 4);
        if (hero.duelPoisonStacks >= 6) {
          const burst = Math.round(hero.atk * 1.85 + hero.duelPoisonStacks * hero.duelPoisonDps * 0.45);
          hero.duelPoisonStacks = 2;
          damageChallengeBoss(state, burst, L, true);
          addDuelFloater(state, L, '毒爆！', PALETTE.poisonMoss);
        }
      }
    }
    for (let i = 0; i < arrows; i++) {
      const target =
        state.enemies.length > 0
          ? state.enemies[i % state.enemies.length]
          : null;
      const lane = target ? target.lane : i % 3;
      const tx = target ? target.x : L.laneCenters[lane];
      const ty = target ? target.y : L.spawnY + 80 + (i % 5) * 45;
      spawnProjectile(state, {
        x: L.laneCenters[lane] + (random(state) - 0.5) * 26,
        y: L.battleTop + 8,
        tx,
        ty,
        targetUid: target ? target.uid : null,
        targetRef: target,
        speed: 440 + (i % 4) * 35,
        damage: ultDmg,
        damageType: 'physical',
        splashRadius: 28,
        color: hero.promotion === 'duying' ? PALETTE.poisonMoss : PALETTE.coral,
        kind: hero.promotion === 'duying' ? 'venom_dagger' : 'arrow',
        star: 3,
        applyPoisonStacks: hero.promotion === 'duying' ? 2 : 0,
        poisonDpsPerStack: duyingPoisonDps,
        canDetonatePoison: hero.promotion === 'duying',
        applyVuln: 0.3,
        critRate: hero.promotion === 'zhuifeng' ? critProfile.rate : 0,
        critMult: hero.promotion === 'zhuifeng' ? critProfile.mult : 1.75,
        fromHero: true,
      });
    }
    return true;
  }

  // 玄雷方士：九霄天雷阵
  hero.ultActiveTimer = 4.5 + getCardStack(state, 'mg_6') * 2.0;
  hero.ultTickTimer = 0.05;
  if (getCardStack(state, 'mg_3') > 0) {
    hero.hp = hero.maxHp;
  }
  if (hero.promotion === 'bingpo') {
    for (const e of state.enemies) {
      e.freezeTimer = Math.max(e.freezeTimer, 1.3);
      e.chillStacks = 0;
    }
    if (hero.inChallenge && state.challenge.active) {
      damageChallengeBoss(state, Math.round(ultDmg * 1.4), L, true);
      addDuelFloater(state, L, '冰魄碎冰！', PALETTE.frostJade);
    }
  }
  return true;
}

export function rollSkillCardChoices(state: RuntimeState): void {
  const heroId = state.hero.id;
  const pool = SKILL_CARDS.filter((c) => {
    if (c.heroId !== heroId && c.heroId !== 'common') return false;
    return getCardStack(state, c.id) < c.maxStacks;
  });

  const picked = shuffled(state, pool)
    .slice(0, 3)
    .map((c) => c.id);

  // 保底属性兵书补齐，永不空选
  const tomes = SKILL_CARDS.filter((c) => c.heroId === 'tome');
  let ti = 0;
  while (picked.length < 3 && tomes.length > 0) {
    const id = tomes[ti % tomes.length].id;
    if (!picked.includes(id)) picked.push(id);
    ti++;
    if (ti > 8) break;
  }

  state.currentCardChoices = picked;
}

export function chooseSkillCard(state: RuntimeState, cardId: string): boolean {
  const def = SKILL_CARDS.find((c) => c.id === cardId);
  if (!def) return false;
  state.cardStacks[cardId] = (state.cardStacks[cardId] || 0) + 1;

  if (cardId === 'cm_3') {
    state.gold += 30;
  } else if (cardId === 'cm_4') {
    const common = randomItem(state, COMMON_MATERIALS);
    const rare = randomItem(state, RARE_MATERIALS);
    gainMaterial(state, common);
    gainMaterial(state, rare);
    showToast(state, `获得锻造材料：${MATERIALS[common].name}×1、${MATERIALS[rare].name}×1`);
  } else if (cardId === 'cm_5') {
    state.gateMaxHp += 25;
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 20);
  } else if (cardId === 'tm_hp') {
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 10);
  } else if (cardId === 'mg_5') {
    state.hero.shield = Math.max(state.hero.shield, Math.round(state.hero.maxHp * 0.3));
  }

  recalcHeroStats(state, cardId === 'tm_hp' ? 1 : 0);
  state.battleModal = 'none';
  sfx.play('levelup');
  return true;
}

export function choosePromotion(state: RuntimeState, promoId: PromotionId): boolean {
  const heroDef = HEROES[state.hero.id];
  const found = heroDef.promotions.find((p) => p.id === promoId);
  if (!found) return false;
  state.hero.promotion = promoId;
  state.pendingPromotion = false;
  state.battleModal = 'none';
  recalcHeroStats(state, 1);
  state.hero.ultEnergy = state.hero.ultMax;
  sfx.play('promote');
  showToast(state, `10级流派觉醒：【${found.name}】大招已充满！`);
  return true;
}

function grantHeroExp(state: RuntimeState, rawExp: number): void {
  const mult = 1 + getTalentLevel(state, 't_exp') * 0.1;
  state.hero.exp += Math.round(rawExp * mult);
  while (state.hero.exp >= state.hero.expToNext) {
    state.hero.exp -= state.hero.expToNext;
    state.hero.level += 1;
    state.hero.expToNext = expRequiredForLevel(state.hero.level);
    recalcHeroStats(state, 0);
    if (state.hero.level === 10 && !state.hero.promotion) {
      state.pendingPromotion = true;
    } else {
      state.pendingLevelUps += 1;
    }
    sfx.play('levelup');
  }
}

function spawnEnemyFromItem(state: RuntimeState, item: SpawnQueueItem, L: LayoutMetrics): void {
  const baseByArch: Record<
    EnemyUnit['archetype'],
    { hp: number; atk: number; speed: number; gold: number; exp: number }
  > = {
    grunt: { hp: 72, atk: 12, speed: 34, gold: 4, exp: 11 },
    runner: { hp: 56, atk: 11, speed: 48, gold: 4, exp: 11 },
    brute: { hp: 130, atk: 18, speed: 27, gold: 6, exp: 15 },
    flyer: { hp: 68, atk: 13, speed: 44, gold: 5, exp: 14 },
    shaman: { hp: 96, atk: 14, speed: 30, gold: 6, exp: 15 },
    elite: { hp: 150, atk: 28, speed: 25, gold: 18, exp: 65 },
    boss: { hp: 220, atk: 44, speed: 15, gold: 60, exp: 160 },
    mini: { hp: 38, atk: 8, speed: 52, gold: 2, exp: 5 },
  };
  const b = baseByArch[item.archetype];
  const maxHp = Math.max(20, Math.round(b.hp * item.hpMult));
  const hasFast = item.affixes.includes('fast');
  const isFlying = item.archetype === 'flyer' || item.affixes.includes('flying');
  const hasShield = item.affixes.includes('shield');
  const maxShield = hasShield ? Math.round(maxHp * 0.55) : 0;

  state.enemies.push({
    uid: allocUid(),
    archetype: item.archetype,
    skin: item.skin,
    lane: item.lane,
    x: L.laneCenters[item.lane] + (random(state) - 0.5) * 10,
    y: L.spawnY,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    atk: Math.round(b.atk * item.atkMult),
    speed: b.speed * item.speedMult * (hasFast ? 1.45 : 1),
    isFlying,
    isElite: item.archetype === 'elite' || item.archetype === 'boss',
    isBoss: item.archetype === 'boss',
    affixes: item.affixes,
    atkCooldown: 0.7,
    healCooldown: 1.8,
    slowTimer: 0,
    slowFactor: 0,
    freezeTimer: 0,
    freezeImmuneTimer: 0,
    chillStacks: 0,
    chillTimer: 0,
    iceShatterDmg: 0,
    stunTimer: 0,
    poisonStacks: 0,
    poisonTimer: 0,
    poisonDpsPerStack: 0,
    poisonMaxStacks: 6,
    poisonCorrode: false,
    poisonDetonateCd: 0,
    vulnTimer: 0,
    vulnBonus: 0,
    physVulnTimer: 0,
    physVulnBonus: 0,
    runeMarkTimer: 0,
    runeMarkDmg: 0,
    runeMarkCd: 0,
    hurtFlash: HURT_FLASH_REST,
    wobble: Math.random() * 6.28,
    walkPhase: Math.random() * 4,
    isMoving: true,
    attackAnimTimer: 0,
    blockedByHero: false,
    blockedBySoldierId: null,
    taunted: item.taunted,
    rewardGold: item.taunted ? 0 : b.gold,
    rewardExp: b.exp + Math.floor(state.wave * 1.4),
    boss: item.archetype === 'boss' ? { phase: 1, lock: 0, cast: 0, skillCd: 0, age: 0 } : undefined,
  });
}

/** Small follower of a split enemy or of the final boss. */
function spawnMini(state: RuntimeState, source: EnemyUnit, lane: number, x: number, y: number, hp: number): void {
  state.enemies.push({
    uid: allocUid(),
    archetype: 'mini',
    skin: undefined,
    lane,
    x,
    y,
    hp,
    maxHp: hp,
    shield: 0,
    maxShield: 0,
    atk: Math.max(6, Math.round(source.atk * (source.boss ? 0.3 : 0.5))),
    speed: source.boss ? source.speed * 2.6 : source.speed * 1.22,
    isFlying: false,
    isElite: false,
    isBoss: false,
    affixes: [],
    atkCooldown: 0.6,
    healCooldown: 9,
    slowTimer: 0,
    slowFactor: 0,
    freezeTimer: 0,
    freezeImmuneTimer: 0,
    chillStacks: 0,
    chillTimer: 0,
    iceShatterDmg: 0,
    stunTimer: 0,
    poisonStacks: 0,
    poisonTimer: 0,
    poisonDpsPerStack: 0,
    poisonMaxStacks: 6,
    poisonCorrode: false,
    poisonDetonateCd: 0,
    vulnTimer: 0,
    vulnBonus: 0,
    physVulnTimer: 0,
    physVulnBonus: 0,
    runeMarkTimer: 0,
    runeMarkDmg: 0,
    runeMarkCd: 0,
    hurtFlash: HURT_FLASH_REST,
    wobble: Math.random() * 6,
    walkPhase: Math.random() * 4,
    isMoving: true,
    attackAnimTimer: 0,
    blockedByHero: false,
    blockedBySoldierId: null,
    // A split enemy that a war letter called stays part of that letter
    taunted: source.taunted,
    rewardGold: source.taunted ? 0 : 2,
    rewardExp: 4,
  });
}

/** The boss changes phase at these shares of its life. */
const BOSS_PHASE_AT = [2 / 3, 1 / 3];
const BOSS_LOCK_S = 1.6;
const BOSS_SUMMON_GAP = 7;
export const BOSS_CAST_S = 1.8;
const BOSS_STRIKE_GAP = 6.5;
export const BOSS_STRIKE_RANGE = 170;

/**
 * Stops the life of a boss at the next phase and starts it: the boss is thrown back, shakes off
 * everything that slows it, and cannot be hurt for a moment.
 */
function holdBossPhase(state: RuntimeState, enemy: EnemyUnit, L: LayoutMetrics): void {
  const fight = enemy.boss;
  if (!fight || fight.phase === 3) return;
  const floor = enemy.maxHp * BOSS_PHASE_AT[fight.phase - 1];
  if (enemy.hp > floor) return;
  enemy.hp = floor;
  fight.phase = fight.phase === 1 ? 2 : 3;
  fight.lock = BOSS_LOCK_S;
  fight.cast = 0;
  fight.skillCd = fight.phase === 2 ? 0.2 : 1.5;
  enemy.y = Math.max(L.spawnY, enemy.y - 80);
  enemy.blockedByHero = false;
  enemy.blockedBySoldierId = null;
  enemy.freezeTimer = 0;
  enemy.stunTimer = 0;
  enemy.slowTimer = 0;
  enemy.slowFactor = 0;
  enemy.poisonStacks = 0;
  addParticles(state, enemy.x, enemy.y, PALETTE.coral, 22, 150);
  state.shake = Math.max(state.shake, 0.3);
  sfx.play('drum');
  haptics.pulse('medium');
  showWaveBanner(state, {
    kind: 'boss',
    title: fight.phase === 2 ? '魔尊二段 · 召唤魔兵' : '魔尊三段 · 裂地重击',
    subtitle: fight.phase === 2 ? '三路都会出现小魔兵，注意补漏' : '看到地面红圈就放大招打断它',
    accent: PALETTE.coral,
    iconSlot: 'boss_final',
    life: 1.8,
  });
}

/** Skills of the boss. Returns true while it stands still because of them. */
function updateBossFight(
  state: RuntimeState,
  enemy: EnemyUnit,
  dt: number,
  L: LayoutMetrics,
  emitPhase?: () => void,
): boolean {
  const fight = enemy.boss!;
  if (fight.lock > 0) {
    fight.lock = Math.max(0, fight.lock - dt);
    return true;
  }
  if (fight.cast > 0) {
    fight.cast = Math.max(0, fight.cast - dt);
    if (fight.cast === 0) strikeGround(state, enemy, L, emitPhase);
    return true;
  }
  if (fight.phase === 1) return false;
  fight.skillCd -= dt;
  if (fight.skillCd > 0) return false;
  if (fight.phase === 2) {
    fight.skillCd = BOSS_SUMMON_GAP;
    enemy.attackAnimTimer = 0.42;
    for (let lane = 0; lane < 3; lane++) {
      if (state.enemies.length >= 60) break;
      const y = Math.max(L.spawnY, enemy.y - 24);
      spawnMini(state, enemy, lane, L.laneCenters[lane], y, Math.max(18, Math.round(enemy.maxHp * 0.02)));
    }
    return false;
  }
  fight.skillCd = BOSS_STRIKE_GAP;
  fight.cast = BOSS_CAST_S;
  sfx.play('gateHurt');
  return true;
}

function strikeGround(
  state: RuntimeState,
  enemy: EnemyUnit,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  const { hero } = state;
  const near = (x: number, y: number) => Math.hypot(x - enemy.x, y - enemy.y) <= BOSS_STRIKE_RANGE;
  enemy.attackAnimTimer = 0.5;
  for (const slot of L.towerSlots) {
    const tower = state.towers[slot.index];
    if (tower && near(slot.cx, slot.cy)) {
      tower.jam = 3;
      addParticles(state, slot.cx, slot.cy, PALETTE.woodLight, 5, 70);
    }
  }
  for (const s of state.soldiers) {
    if (near(s.x, s.y)) s.hp -= Math.round(enemy.atk * 1.2);
  }
  addImpactEffect(state, 'shield_slam', enemy.x, enemy.y, BOSS_STRIKE_RANGE, PALETTE.coral, 0.5);
  addFloater(state, enemy.x, enemy.y - 40, '裂地重击！', PALETTE.coralDark, 15);
  state.shake = Math.max(state.shake, 0.4);
  sfx.play('cannon');
  haptics.pulse('heavy');
  if (isHeroOnField(state) && near(hero.x, hero.y)) applyDamageToHero(state, enemy.atk * 1.6, L);
  if (L.gateY - enemy.y <= BOSS_STRIKE_RANGE) damageCityGate(state, 8, 'boss', L, emitPhase);
}

/**
 * Energy flows into the ultimate at most this fast. Without the limit an area attack earns energy
 * from every enemy it touches, and in a crowd each ultimate would pay for the next one at once.
 */
const ULT_CHARGE_PER_S = 9;
/** Energy that may wait; more is lost, so the bar does not keep filling long after a fight. */
const ULT_PENDING_MAX = 30;

function getUltChargeBonus(state: RuntimeState): number {
  return (
    1 +
    (hasEquip(state, 'jinglei_seal') ? 0.35 : 0) +
    getCardStack(state, 'mg_3') * 0.35 +
    getCardStack(state, 'rg_4') * 0.25
  );
}

function earnUltEnergy(state: RuntimeState, amount: number): void {
  const { hero } = state;
  hero.ultPending = Math.min(ULT_PENDING_MAX, hero.ultPending + amount);
}

function flowUltEnergy(state: RuntimeState, dt: number): void {
  const { hero } = state;
  if (hero.ultPending <= 0) return;
  const flow = Math.min(hero.ultPending, ULT_CHARGE_PER_S * dt);
  hero.ultPending -= flow;
  // The bonus speeds up the flow itself, so it is worth the same in small and large fights
  hero.ultEnergy = Math.min(hero.ultMax, hero.ultEnergy + flow * getUltChargeBonus(state));
}

function applyPoisonToEnemy(
  state: RuntimeState,
  enemy: EnemyUnit,
  stacks: number,
  dpsPerStack: number,
  maxStacks = 6,
  corrode = false,
  source: DamageSource = 'poison',
): void {
  if (stacks <= 0 || enemy.hp <= 0) return;
  enemy.poisonMaxStacks = Math.max(enemy.poisonMaxStacks, maxStacks);
  if (corrode) enemy.poisonCorrode = true;
  const effDps = Math.max(getBaselinePoisonDps(state.wave), dpsPerStack);
  if (effDps >= enemy.poisonDpsPerStack || !enemy.poisonSource) {
    enemy.poisonSource = source;
  }
  enemy.poisonDpsPerStack = Math.max(enemy.poisonDpsPerStack, effDps);
  enemy.poisonStacks = Math.min(enemy.poisonMaxStacks, enemy.poisonStacks + stacks);
  enemy.poisonTimer = 4.2;
}

function triggerPoisonDetonation(state: RuntimeState, enemy: EnemyUnit, L: LayoutMetrics): void {
  if (enemy.hp <= 0 || enemy.poisonDetonateCd > 0) return;
  enemy.poisonDetonateCd = 0.85;
  const perDps = Math.max(getBaselinePoisonDps(state.wave), enemy.poisonDpsPerStack);
  const burstDmg = Math.round(state.hero.atk * 1.35 + enemy.poisonStacks * perDps * 0.28);
  const splashDmg = Math.round(burstDmg * 0.45);
  addImpactEffect(state, 'poison_burst', enemy.x, enemy.y, 54, PALETTE.poisonMoss, 0.34);
  addParticles(state, enemy.x, enemy.y, PALETTE.mint, 10, 95);
  addFloater(state, enemy.x, enemy.y - 18, '毒爆！', PALETTE.poisonMoss, 12.5);
  applyDamageToEnemy(state, enemy, burstDmg, 'true', L, true, true, 1, 0, false);
  const enemies = state.enemies;
  const n = enemies.length;
  for (let ei = 0; ei < n; ei++) {
    const other = enemies[ei];
    if (other.uid !== enemy.uid && other.hp > 0) {
      const dx = other.x - enemy.x;
      const dy = other.y - enemy.y;
      if (dx * dx + dy * dy <= 2916) {
        applyDamageToEnemy(state, other, splashDmg, 'true', L, true, false, 1, 0, false);
      }
    }
  }
}

function triggerIceShatter(state: RuntimeState, enemy: EnemyUnit, L: LayoutMetrics): void {
  const dmg = enemy.iceShatterDmg;
  if (dmg <= 0) return;
  enemy.iceShatterDmg = 0;
  addImpactEffect(state, 'ice_shatter', enemy.x, enemy.y, 68, PALETTE.frostJade, 0.34);
  addParticles(state, enemy.x, enemy.y, PALETTE.creamSoft, 10, 90);
  const enemies = state.enemies;
  const n = enemies.length;
  for (let ei = 0; ei < n; ei++) {
    const other = enemies[ei];
    if (other.hp <= 0) continue;
    const dx = other.x - enemy.x;
    const dy = other.y - enemy.y;
    if (dx * dx + dy * dy <= 4624) {
      if (other.uid !== enemy.uid) {
        other.chillStacks = Math.min(3, other.chillStacks + 1);
        other.chillTimer = Math.max(other.chillTimer, 3.5);
      }
      applyDamageToEnemy(state, other, dmg, 'magic', L, false, false, 1, 0, false, 'ice');
    }
  }
}

function applyChillToEnemy(
  state: RuntimeState,
  enemy: EnemyUnit,
  stacks: number,
  freezeDuration: number,
  applyVuln: number,
  shatterDmg: number,
  L: LayoutMetrics,
): void {
  if (stacks <= 0 || enemy.hp <= 0) return;
  if (shatterDmg > 0) enemy.iceShatterDmg = Math.max(enemy.iceShatterDmg, shatterDmg);
  enemy.chillTimer = 3.5;
  if (enemy.freezeTimer > 0 || enemy.freezeImmuneTimer > 0) {
    // Already frozen or just thawed: cap chill below freeze threshold to prevent permanent stun-lock
    enemy.chillStacks = Math.min(3, enemy.chillStacks + stacks);
    return;
  }
  enemy.chillStacks += stacks;
  if (enemy.chillStacks >= 4) {
    enemy.chillStacks = 0;
    enemy.freezeTimer = Math.max(enemy.freezeTimer, freezeDuration);
    if (applyVuln > 0) {
      enemy.vulnTimer = Math.max(enemy.vulnTimer, 3.8);
      enemy.vulnBonus = Math.max(enemy.vulnBonus, applyVuln);
    }
    addImpactEffect(state, 'ice_shatter', enemy.x, enemy.y, 26, PALETTE.frostJade, 0.24);
  }
}

function applyRuneMarkToEnemy(enemy: EnemyUnit, dmg: number): void {
  if (dmg <= 0 || enemy.hp <= 0 || enemy.runeMarkCd > 0) return;
  enemy.runeMarkTimer = 3.0;
  enemy.runeMarkDmg = Math.max(enemy.runeMarkDmg, dmg);
}

function tryDetonateRuneMark(state: RuntimeState, enemy: EnemyUnit, L: LayoutMetrics): void {
  if (enemy.hp <= 0 || enemy.runeMarkTimer <= 0 || enemy.runeMarkCd > 0) return;
  const dmg = enemy.runeMarkDmg;
  enemy.runeMarkTimer = 0;
  enemy.runeMarkDmg = 0;
  enemy.runeMarkCd = 1.2;
  addImpactEffect(state, 'rune_burst', enemy.x, enemy.y, 30, PALETTE.coral, 0.26);
  addParticles(state, enemy.x, enemy.y, PALETTE.gold, 5, 65);
  applyDamageToEnemy(state, enemy, dmg, 'magic', L, true, false, 1, 0, false);
}

function updateHeroFocus(hero: HeroRuntime, targetUid: number): number {
  if (hero.id !== 'ranger') return 1;
  if (hero.focusTargetUid === targetUid) {
    hero.focusStacks = Math.min(6, hero.focusStacks + 1);
  } else {
    hero.focusTargetUid = targetUid;
    hero.focusStacks = 1;
  }
  return 1 + (hero.focusStacks - 1) * 0.06;
}

function findRealPierceTarget(
  state: RuntimeState,
  hit: EnemyUnit,
  hitUids: number[],
): EnemyUnit | null {
  let best: EnemyUnit | null = null;
  let bestScore = Infinity;
  const enemies = state.enemies;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.hp <= 0 || hitUids.includes(e.uid)) continue;
    const dx = e.x - hit.x;
    const dy = e.y - hit.y;
    const distSq = dx * dx + dy * dy;
    if (distSq > 18225) continue;
    const dist = Math.sqrt(distSq);
    // Prefer same lane and targets behind the first enemy
    const lanePenalty = e.lane === hit.lane ? 0 : 75;
    const dirPenalty = e.y <= hit.y + 24 ? 0 : 55;
    const score = dist + lanePenalty + dirPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function applyDamageToEnemy(
  state: RuntimeState,
  enemy: EnemyUnit,
  rawDmg: number,
  damageType: DamageType,
  L: LayoutMetrics,
  fromHero = false,
  crit = false,
  shieldBreak = 1,
  airBonus = 0,
  allowRuneTrigger = true,
  source?: DamageSource,
): void {
  if (enemy.hp <= 0 || (enemy.boss && enemy.boss.lock > 0)) return;
  const base = fromHero ? rawDmg * HEROES[state.hero.id].fieldDmg : rawDmg;
  let dmg = base;
  const hasAffix = enemy.affixes.length > 0;
  const physImm = hasAffix && damageType === 'physical' && enemy.affixes.includes('phys_immune');
  const magImm = hasAffix && damageType === 'magic' && enemy.affixes.includes('magic_immune');
  const resisted = physImm || magImm;

  // 词缀物免/魔免判定
  if (physImm) {
    const pierce = fromHero && state.hero.id === 'ranger' && (state.cardStacks.rg_6 || 0) > 0 ? 0.5 : 0.2;
    dmg *= pierce;
  } else if (magImm) {
    const pierce = (state.cardStacks.mg_7 || 0) > 0 ? 0.55 : 0.2;
    dmg *= pierce;
  }

  // 精英/首领与飞行加成
  if (enemy.isElite) {
    const codex = getCodexBonus(state);
    dmg *=
      1 +
      codex.bossDmgPct +
      (state.cardStacks.cm_6 || 0) * 0.26 +
      (hasEquip(state, 'fengyu_boots') ? 0.22 : 0) +
      ((state.cardStacks.rg_8 || 0) > 0 ? 0.28 : 0);
  }
  if (enemy.isFlying) {
    if ((state.cardStacks.rg_8 || 0) > 0) dmg *= 1.28;
    if (fromHero && state.hero.id === 'ranger') dmg *= 1.3;
    if (airBonus > 0) dmg *= 1 + airBonus;
  }
  if (state.hero.promotion === 'bingpo' && enemy.freezeTimer > 0) {
    dmg *= 1.38;
  }

  // 白虎神兽同道易伤 + 目标易伤状态 + 物理碎甲（与通用易伤独立叠加） + 毒伤增伤
  if (isHeroOnField(state) && state.petId === 'baihu' && enemy.lane === state.hero.lane) {
    dmg *= 1 + 0.1 + (getPetLevel(state) - 1) * 0.03;
  }
  if (enemy.vulnTimer > 0) {
    dmg *= 1 + enemy.vulnBonus;
  }
  if (damageType === 'physical' && enemy.physVulnTimer > 0) {
    dmg *= 1 + enemy.physVulnBonus;
  }
  if (enemy.poisonStacks > 0) {
    dmg *= 1 + enemy.poisonStacks * 0.03;
  }
  const focused = isFocused(state, enemy);
  if (focused) dmg *= 1 + FOCUS_BONUS;

  // 龙凤两件套额外无视免疫真火伤害
  if (fromHero && hasEquipSet(state, 'longfeng')) {
    dmg += base * 0.18;
  }

  dmg = Math.max(1, Math.round(dmg));
  recordMatchDamage(state, source || (fromHero ? 'hero' : 'arrow'), dmg);
  const headY = Math.max(L.battleTop + 18, enemy.y - (enemy.isBoss ? 34 : enemy.isElite ? 26 : 18));
  addDamageNumber(state, enemy.uid, enemy.x, headY, dmg, { crit, fromHero, resisted });
  if (crit) sfx.play('crit');

  if (enemy.shield > 0) {
    const breaking = focused ? shieldBreak * 2 : shieldBreak;
    const absorbed = Math.min(enemy.shield, dmg * breaking);
    enemy.shield -= absorbed;
    dmg -= absorbed / breaking;
  }
  if (dmg > 0) {
    enemy.hp -= dmg;
    holdBossPhase(state, enemy, L);
  }
  if (enemy.hurtFlash <= HURT_FLASH_REST) enemy.hurtFlash = HURT_FLASH_TIME;

  // 毒影刺客斩杀判定
  if (
    fromHero &&
    state.hero.promotion === 'duying' &&
    !enemy.isBoss &&
    enemy.hp > 0 &&
    enemy.hp / enemy.maxHp <= 0.22
  ) {
    enemy.hp = 0;
    addFloater(state, enemy.x, enemy.y - 18, '斩杀！', PALETTE.coralDark, 13);
  }

  if (fromHero) {
    earnUltEnergy(state, 4.2 + (crit && state.hero.promotion === 'zhuifeng' ? 0.5 : 0));
  }

  // 非英雄防御塔/卫兵命中带五行符印的敌军时引爆符印
  if (allowRuneTrigger && !fromHero && enemy.hp > 0 && enemy.runeMarkTimer > 0 && enemy.runeMarkCd <= 0) {
    tryDetonateRuneMark(state, enemy, L);
  }

  if (enemy.hp <= 0) {
    handleEnemyDeath(state, enemy, L, fromHero);
  }
}

function celebrateBossKill(state: RuntimeState): void {
  triggerHitStop(state, 0.18, 0.4);
  sfx.play('cannon');
  haptics.pulse('heavy');
}

function handleEnemyDeath(
  state: RuntimeState,
  enemy: EnemyUnit,
  L: LayoutMetrics,
  killedByHero: boolean,
): void {
  state.kills += 1;
  noteKill(state, enemy, L);
  state.gold += enemy.rewardGold;
  grantHeroExp(state, enemy.rewardExp);

  if (enemy.isBoss || enemy.isElite) {
    // A reward for the big kill, so it counts at once
    state.hero.ultEnergy = Math.min(state.hero.ultMax, state.hero.ultEnergy + (enemy.isBoss ? 35 : 16));
  } else {
    earnUltEnergy(state, 3.2);
  }

  addParticles(state, enemy.x, enemy.y, enemy.isElite ? PALETTE.gold : PALETTE.woodLight, enemy.isElite ? 16 : 7);
  addCorpse(state, enemy);
  if (enemy.isBoss) celebrateBossKill(state);

  if (enemy.isElite) {
    let extraGold = 0;
    if (hasEquipSet(state, 'longfeng')) extraGold += 15;
    if (getCardStack(state, 'rg_5') > 0 && (killedByHero || state.hero.id === 'ranger')) extraGold += 20;
    if (extraGold > 0) {
      state.gold += extraGold;
      addFloater(state, enemy.x, enemy.y - 22, `赏金 +${extraGold}金`, PALETTE.goldDark, 12);
    }
  }

  // 材料掉落：精英必掉普通+稀有；普通小怪 9% 概率掉普通材料
  if (enemy.isBoss || enemy.isElite) {
    const cMat = randomItem(state, COMMON_MATERIALS);
    const rMat = randomItem(state, RARE_MATERIALS);
    gainMaterial(state, cMat);
    gainMaterial(state, rMat);
    addFloater(
      state,
      enemy.x,
      enemy.y - 10,
      `掉落 ${MATERIALS[cMat].name}·${MATERIALS[rMat].name}`,
      PALETTE.coralDark,
      12,
    );
  } else if (enemy.archetype !== 'mini' && !enemy.taunted && random(state) < 0.095) {
    const mat = randomItem(state, random(state) < 0.22 ? RARE_MATERIALS : COMMON_MATERIALS);
    const label = isForgeFinished(state) ? `+${getMaterialGold(mat)}金` : `+${MATERIALS[mat].name}`;
    gainMaterial(state, mat);
    addFloater(state, enemy.x, enemy.y - 8, label, MATERIALS[mat].color, 11);
  }

  // 5★冰塔：冰冻期间阵亡触发冰魄爆裂
  if (enemy.freezeTimer > 0 && enemy.iceShatterDmg > 0) {
    triggerIceShatter(state, enemy, L);
  }

  // 3★毒鼎尸爆传毒
  if (enemy.poisonStacks > 0) {
    let has3StarPoison = false;
    for (let ti = 0; ti < 12; ti++) {
      const tw = state.towers[ti];
      if (tw && tw.id === 'poison' && tw.star >= 3) {
        has3StarPoison = true;
        break;
      }
    }
    if (has3StarPoison) {
      const enemies = state.enemies;
      for (let ei = 0; ei < enemies.length; ei++) {
        const other = enemies[ei];
        if (other.uid !== enemy.uid && other.hp > 0) {
          const dx = other.x - enemy.x;
          const dy = other.y - enemy.y;
          if (dx * dx + dy * dy <= 5184) {
            applyPoisonToEnemy(
              state,
              other,
              2,
              enemy.poisonDpsPerStack,
              enemy.poisonMaxStacks,
              enemy.poisonCorrode,
            );
          }
        }
      }
    }
  }

  // 分裂词缀
  if (enemy.affixes.includes('split') && enemy.archetype !== 'mini' && state.enemies.length < 66) {
    const hp = Math.max(18, Math.round(enemy.maxHp * 0.28));
    const y = Math.max(L.spawnY, enemy.y - 6);
    spawnMini(state, enemy, enemy.lane, enemy.x - 9, y, hp);
    spawnMini(state, enemy, enemy.lane, enemy.x + 9, y, hp);
  }
}

/** The duel boss is no EnemyUnit; its damage numbers use an id that allocUid never returns. */
const DUEL_BOSS_UID = -1;

function damageChallengeBoss(
  state: RuntimeState,
  rawDmg: number,
  L: LayoutMetrics,
  crit = false,
): void {
  if (!state.challenge.active) return;
  const exposed = state.challenge.exposed > 0 ? 1.5 : 1;
  const full = rawDmg * getDuelDamageMult(state) * exposed;
  // Some ultimates would end the duel before the boss charged once
  const dmg = Math.max(1, Math.round(Math.min(full, state.challenge.bossMaxHp * DUEL_MAX_HIT)));
  recordMatchDamage(state, 'hero', dmg);
  state.challenge.bossHp -= dmg;
  state.challenge.bossHurtFlash = HURT_FLASH_TIME;
  const at = getDuelBossPos(L);
  addDamageNumber(state, DUEL_BOSS_UID, at.x, at.y - 12, dmg, { crit, fromHero: true });
  if (crit) sfx.play('crit');
  earnUltEnergy(state, 5);

  if (state.challenge.bossHp <= 0) {
    const boss = getDuelBoss(state);
    const mode = DUEL_MODES[state.challenge.mode];
    state.challenge.tierIndex = Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex + 1);
    state.challengesWon += 1;

    const forgeDone = isForgeFinished(state);
    const goldBefore = state.gold;
    state.gold += Math.round(boss.rewardGold * mode.rewardMult);
    if (getCardStack(state, 'rg_5') > 0) state.gold += 20;
    grantHeroExp(state, Math.round(boss.rewardExp * mode.rewardMult));

    const droppedNames: string[] = [];
    for (let i = 0; i < boss.rareDrops + mode.extraRare; i++) {
      const m: MaterialId =
        i === 0
          ? 'longlin'
          : i === 1
            ? 'fengyu'
            : randomItem(state, i < boss.rareDrops ? MATERIAL_ORDER : RARE_MATERIALS);
      gainMaterial(state, m);
      droppedNames.push(MATERIALS[m].name);
    }
    const bonusGold = state.gold - goldBefore;

    const merit = Math.round(boss.soulReward * mode.rewardMult);
    state.save.merit += merit;
    addWeeklyProgress(state.save, 'duel');
    persistSaveData(state.save);

    const loot = forgeDone ? '' : `爆出 ${droppedNames.join('+')}、`;
    endDuel(state, 2, forgeDone ? `斩杀${boss.name}！` : `斩杀${boss.name}！获 ${droppedNames.join('·')}`);
    addParticles(state, at.x, at.y, PALETTE.gold, 24, 140);
    celebrateBossKill(state);
    sfx.play('promote');
    showToast(state, `试炼大捷！${loot}+${bonusGold}金、+${merit}功勋！`);
  }
}

function finishWaveAndSettleInterest(
  state: RuntimeState,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  const waveDef = buildWaveDef(state.wave, getMatchDifficulty(state).level);

  const interest = computeExpectedInterest(state);
  const waveGold = waveDef.rewardGold;
  state.gold += waveGold + interest;
  const grain = settleAffairs(state);

  // 波末城门修复（裂石盾 + 玄龟神兽）
  let gateHeal = hasEquip(state, 'lieshi_shield') ? 6 : 0;
  if (state.petId === 'xuanwu') {
    gateHeal += 3 + getPetLevel(state);
  }
  if (gateHeal > 0) {
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);
  }

  // 兵营1★本色：波次肃清后卫兵自动满血整编
  for (const s of state.soldiers) {
    s.hp = s.maxHp;
    s.outOfCombatTimer = 0;
  }
  state.hazards = [];

  if (state.challenge.cooldownWaves > 0) {
    state.challenge.cooldownWaves -= 1;
  }
  if (state.freeSummonCooldownWaves > 0) {
    state.freeSummonCooldownWaves -= 1;
  }

  if (state.endlessMode && state.wave > state.save.bestEndlessWave) {
    state.save.bestEndlessWave = state.wave;
    persistSaveData(state.save);
  }

  if (!state.endlessMode && state.wave >= state.rules.maxWaves) {
    concludeMatch(state, true, emitPhase);
    return;
  }

  // A floating number would fade over the hero before anyone has read it. News that has just
  // appeared, e.g. materials from the last elite, stays in front of the summary.
  const grainText = grain.income > 0 ? ` · 军粮 +${grain.income}` : '';
  const summary = `第${state.wave}波肃清！${grain.won ? '战书得胜！' : ''}赏金 +${waveGold} · 利息 +${interest}${grainText}`;
  showToast(state, state.toastTimer > 1.2 ? `${state.toastText} ${summary}` : summary);
  state.wave += 1;
  state.subPhase = 'prep';
  state.prepTimer = hasOrdeal(state, 'hasty') ? Math.min(4, state.rules.prepSeconds) : state.rules.prepSeconds;
}

function computeMatchMerit(state: RuntimeState, wavesCleared: number, won: boolean): number {
  const diff = DIFFICULTIES[Math.max(0, Math.min(4, getMatchLevel(state) - 1))];
  const ordealMult = state.daily ? 1 : 1 + state.ordeals.length * ORDEAL_MERIT;
  return Math.round(
    (wavesCleared * 6 + (won ? 45 : 0) + state.challengesWon * 14) * diff.rewardMult * ordealMult,
  );
}

/**
 * Merit paid when the player leaves a running match. Unlike a defeat there is no minimum
 * payout, so leaving on wave 1 is worth nothing and cannot be farmed.
 */
export function getAbandonMerit(state: RuntimeState): number {
  return computeMatchMerit(state, Math.max(0, state.wave - 1), false);
}

/** Ends a running match from the pause menu, pays the earned merit and returns to the title. */
export function abandonMatch(state: RuntimeState): number {
  if (state.phase !== 'playing') return 0;
  const merit = getAbandonMerit(state);
  state.save.merit += merit;
  state.phase = 'title';
  state.titleModal = 'none';
  state.battleModal = 'none';
  state.pickPanel = 'none';
  state.selectedTowerSlot = null;
  state.drag = null;
  state.daily = null;
  persistSaveData(state.save);
  return merit;
}

export function concludeMatch(
  state: RuntimeState,
  won: boolean,
  emitPhase?: () => void,
): void {
  if (state.phase === 'won' || state.phase === 'lost') return;
  state.phase = won ? 'won' : 'lost';
  state.battleModal = 'none';
  state.pickPanel = 'none';
  state.selectedTowerSlot = null;
  state.waveBanner = null;
  state.drag = null;
  state.restartGuard = 0.55;
  state.trialHeroId = null;

  const { daily } = state;
  const wavesCleared = won ? state.wave : Math.max(0, state.wave - 1);
  let rawMerit = Math.max(12, computeMatchMerit(state, wavesCleared, won));
  // Before the merit of this match is paid, so the advice speaks about what was left unspent
  const advice = won ? null : getDefeatAdvice(state);

  let dailyScore: number | null = null;
  let dailyRecord = false;
  if (daily) {
    dailyScore = getDailyScore(state, won, wavesCleared);
    // A match that runs past midnight still counts for the day it was started on
    const record = state.save.daily.key === daily.key ? state.save.daily : { key: daily.key, best: 0, plays: 0 };
    if (record.plays === 0) rawMerit += DAILY_MATCH_REWARD;
    dailyRecord = dailyScore > record.best;
    state.save.daily = {
      key: daily.key,
      best: Math.max(record.best, dailyScore),
      plays: record.plays + 1,
    };
  }

  state.save.merit += rawMerit;
  if (won && !state.endlessMode) addWeeklyProgress(state.save, 'win');
  if (won && !state.endlessMode && !daily) {
    if (state.save.selectedDiff >= DIFFICULTIES.length) {
      state.save.hardestCleared = true;
      state.save.bestOrdeals = Math.max(state.save.bestOrdeals, state.ordeals.length);
    }
    state.save.endlessUnlocked = true;
    if (state.save.selectedDiff >= state.save.maxUnlockedDiff && state.save.maxUnlockedDiff < 5) {
      state.save.maxUnlockedDiff += 1;
    }
    if (state.save.selectedDiff >= 1 && !state.save.unlockedHeroes.includes('ranger')) {
      state.save.unlockedHeroes.push('ranger');
    }
    if (state.save.selectedDiff >= 2 && !state.save.unlockedHeroes.includes('mage')) {
      state.save.unlockedHeroes.push('mage');
    }
  }
  if (state.endlessMode && wavesCleared > state.save.bestEndlessWave) {
    state.save.bestEndlessWave = wavesCleared;
  }
  persistSaveData(state.save);

  state.settlement = {
    won,
    advice,
    dailyScore,
    dailyRecord,
    ordeals: state.ordeals.length,
    wavesCleared,
    difficulty: getMatchLevel(state),
    endless: state.endlessMode,
    meritEarned: rawMerit,
    doubled: false,
    kills: state.kills,
    equipsCrafted: state.craftedEquips.length,
    challengesWon: state.challengesWon,
    heroId: state.hero.id,
    promotion: state.hero.promotion,
    heroLevel: state.hero.level,
    refineLevel: state.refineLevel,
    heroDamage: Math.round(state.damageStats.hero),
    bowDamage: Math.round(state.damageStats.bows),
    towerDamage: {
      arrow: Math.round(state.damageStats.towers.arrow),
      cannon: Math.round(state.damageStats.towers.cannon),
      ice: Math.round(state.damageStats.towers.ice),
      thunder: Math.round(state.damageStats.towers.thunder),
      poison: Math.round(state.damageStats.towers.poison),
      barracks: Math.round(state.damageStats.towers.barracks),
    },
  };

  sfx.play(won ? 'win' : 'lose');
  if (emitPhase) emitPhase();
}

/**
 * Combat always advances in steps of this length. A slow phone or double speed only runs more
 * steps per frame, so nobody shoots less or meets faster enemies because of the frame rate.
 */
export const SIM_STEP = 1 / 60;

/**
 * Opens the promotion or card window that is due. It waits while the player drags something and
 * while the duel boss winds up, because closing it would leave no time to dodge.
 */
function openPendingChoice(state: RuntimeState): void {
  if (state.battleModal !== 'none' || state.drag) return;
  if (state.challenge.active && state.challenge.charge > 0) return;
  if (state.pendingPromotion) {
    state.battleModal = 'promotion';
    state.modalGuard = 0.32;
  } else if (state.pendingLevelUps > 0) {
    state.pendingLevelUps -= 1;
    state.rerollAdUsedThisModal = false;
    rollSkillCardChoices(state);
    state.battleModal = 'levelup';
    state.modalGuard = 0.32;
  }
}

/** Advances everything by one displayed frame of rawDt seconds. */
export function updateSimulation(
  state: RuntimeState,
  rawDt: number,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  if (state.restartGuard > 0) state.restartGuard = Math.max(0, state.restartGuard - rawDt);
  if (state.refineGuard > 0) state.refineGuard = Math.max(0, state.refineGuard - rawDt);
  if (state.modalGuard > 0) state.modalGuard = Math.max(0, state.modalGuard - rawDt);
  if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - rawDt);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt);

  // 粒子与飘字始终保持平滑更新
  const particles = state.particles;
  if (particles.length > 0) {
    const particleDrag = rawDt === SIM_STEP ? PARTICLE_DRAG_60 : Math.exp(-rawDt * 4);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += rawDt;
      if (p.age >= p.life) {
        const last = particles.length - 1;
        if (i !== last) particles[i] = particles[last];
        particles.pop();
        if (PARTICLE_POOL.length < 128) PARTICLE_POOL.push(p);
        continue;
      }
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.vx *= particleDrag;
      p.vy *= particleDrag;
    }
  }
  const floaters = state.floaters;
  const floaterMinY = L.battleTop + 14;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.age += rawDt;
    f.y = Math.max(floaterMinY, f.y - 32 * rawDt);
    f.x = Math.max(30, Math.min(L.W - 30, f.x));
    if (f.age >= f.life) {
      const last = floaters.length - 1;
      if (i !== last) floaters[i] = floaters[last];
      floaters.pop();
    }
  }
  const arcs = state.arcs;
  for (let i = arcs.length - 1; i >= 0; i--) {
    const a = arcs[i];
    a.age += rawDt;
    if (a.age >= a.life) {
      const last = arcs.length - 1;
      if (i !== last) arcs[i] = arcs[last];
      arcs.pop();
    }
  }
  const effects = state.effects;
  for (let i = effects.length - 1; i >= 0; i--) {
    const ef = effects[i];
    ef.age += rawDt;
    if (ef.age >= ef.life) {
      const last = effects.length - 1;
      if (i !== last) effects[i] = effects[last];
      effects.pop();
    }
  }
  updateFeedback(state, rawDt, L.battleTop + 14);

  if (state.phase !== 'playing' || state.adStartedAt !== null) return;

  // Hit stop: every combat clock waits, so it changes the feel but not the balance
  if (state.hitStop > 0) {
    state.hitStop = Math.max(0, state.hitStop - rawDt);
    return;
  }

  // 若无拖拽操作且有待结算的10级流派觉醒或升级三选一，自动弹出卡片选择并安全暂停战斗
  openPendingChoice(state);
  if (state.battleModal !== 'none') return;

  // Playtest 限时快速完赛钩子（仅当外部传入 duration > 0 时生效）
  if (state.rules.duration > 0) {
    state.matchTimer -= rawDt;
    if (state.matchTimer <= 0) {
      concludeMatch(state, true, emitPhase);
      return;
    }
  }

  const holdPrep = updateGuide(state, rawDt);
  state.stepDebt += rawDt * state.speedMult;
  while (state.stepDebt > SIM_STEP - 1e-6) {
    state.stepDebt -= SIM_STEP;
    stepCombat(state, SIM_STEP, L, holdPrep, emitPhase);
    openPendingChoice(state);
    // A window, the end of the match or a boss kill freezes combat at once
    if (state.phase !== 'playing' || state.battleModal !== 'none' || state.hitStop > 0) {
      state.stepDebt = 0;
      break;
    }
  }
}

function stepCombat(
  state: RuntimeState,
  dt: number,
  L: LayoutMetrics,
  holdPrep: boolean,
  emitPhase?: () => void,
): void {
  state.elapsed += dt;
  updateCommands(state, dt);

  // 1. 波次备战与刷怪队列
  if (state.subPhase === 'prep') {
    if (!holdPrep) state.prepTimer -= dt;
    if (state.prepTimer <= 0) {
      beginWaveCombat(state, false, L);
    }
  } else {
    const prevClock = state.spawnClock;
    state.spawnClock = prevClock + dt;
    const rageAt = getRageStart(state);
    if (prevClock <= rageAt && state.spawnClock > rageAt && state.enemies.length > 0) {
      showToast(state, '敌军久攻不下，攻击越来越猛！');
    }
    while (
      state.spawnQueue.length > 0 &&
      state.spawnQueue[0].delay <= state.spawnClock &&
      state.enemies.length < 62
    ) {
      const nextItem = state.spawnQueue.shift()!;
      spawnEnemyFromItem(state, nextItem, L);
    }
  }

  // 2. 更新英雄状态与走位/回血/天雷阵/挑战门单挑
  updateHeroAndChallenge(state, dt, L);

  // 3. 更新 6 类防御塔与兵营卫兵
  updateTowersAndSoldiers(state, dt, L);
  for (const { target, damage } of updateBows(state, dt, L)) {
    applyDamageToEnemy(state, target, damage, 'true', L, false, false, 1, 0, true, 'bows');
  }

  // 4. 更新飞行弹道与地面持续效果（毒滩/余震）
  updateProjectiles(state, dt, L);
  updateGroundHazards(state, dt, L);

  // 5. 更新三路敌军推进、词缀技能、实体阻挡交战与叩击城门
  updateEnemies(state, dt, L, emitPhase);

  // 6. 检查本波肃清 (a wave is never cleared while the gate is down and waiting for a revive)
  // or while a boss kill is still frozen on screen
  if (
    state.phase === 'playing' &&
    state.gateHp > 0 &&
    state.hitStop <= 0 &&
    state.subPhase === 'combat' &&
    state.spawnQueue.length === 0 &&
    state.enemies.length === 0
  ) {
    finishWaveAndSettleInterest(state, L, emitPhase);
  }
}

function updateHeroAndChallenge(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  const hero = state.hero;
  hero.y = L.heroY;
  flowUltEnergy(state, dt);
  if (hero.recoil > 0) hero.recoil = Math.max(0, hero.recoil - dt * 4);
  if (hero.hurtFlash > 0) hero.hurtFlash = Math.max(0, hero.hurtFlash - dt);
  if (hero.laneBuffTimer > 0) hero.laneBuffTimer = Math.max(0, hero.laneBuffTimer - dt);
  if (hero.laneSkillCd > 0) hero.laneSkillCd = Math.max(0, hero.laneSkillCd - dt);

  if (!state.drag || state.drag.kind !== 'hero') {
    const targetX = L.laneCenters[hero.lane];
    const moveSpeed = hasEquip(state, 'fengyu_boots') ? 1080 : 540;
    const dx = targetX - hero.x;
    if (Math.abs(dx) <= moveSpeed * dt) hero.x = targetX;
    else hero.x += Math.sign(dx) * moveSpeed * dt;
  }

  // Running animation, both for lane changes and while the hero is dragged
  const moved = hero.x - hero.lastX;
  hero.lastX = hero.x;
  if (Math.abs(moved) > 0.6) {
    hero.runTimer = 0.12;
    hero.facing = moved > 0 ? 1 : -1;
  } else if (hero.runTimer > 0) {
    hero.runTimer = Math.max(0, hero.runTimer - dt);
  }
  if (hero.runTimer > 0) hero.walkPhase += dt * 16;

  // 阵亡重整倒计时
  if (hero.respawnTimer > 0) {
    hero.respawnTimer -= dt;
    if (hero.respawnTimer <= 0) {
      hero.respawnTimer = 0;
      hero.hp = hero.maxHp;
      addParticles(state, hero.x, hero.y, PALETTE.gold, 16);
      addFloater(state, hero.x, hero.y - 20, '英雄重返阵前！', PALETTE.hpGreen, 13);
    }
    return;
  }

  // 持续生命回复（战意回春 + 玄龟神兽）
  let regenPct = getCardStack(state, 'sh_5') * 0.04;
  if (state.petId === 'xuanwu') {
    regenPct += 0.025 + (getPetLevel(state) - 1) * 0.007;
  }
  if (regenPct > 0 && hero.hp < hero.maxHp) {
    hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * regenPct * dt);
  }
  // The blood oath follows the current life, not the life at the last level-up
  if (getCardStack(state, 'sh_9') > 0) hero.atk = computeHeroAtk(state);

  // 不动明王大招后 4 秒金身反震脉冲
  if (hero.mingwangPulseTimer > 0) {
    hero.mingwangPulseTimer -= dt;
    hero.mingwangPulseTick -= dt;
    if (hero.mingwangPulseTick <= 0) {
      hero.mingwangPulseTick = 1.0;
      const pulseDmg = Math.round(hero.atk * 1.25);
      if (hero.inChallenge && state.challenge.active) {
        damageChallengeBoss(state, pulseDmg, L);
      } else {
        addImpactEffect(state, 'shield_slam', hero.x, hero.y, 82, PALETTE.gold, 0.3);
        const enemies = state.enemies;
        const n = enemies.length;
        for (let ei = 0; ei < n; ei++) {
          const e = enemies[ei];
          if (e.hp > 0) {
            const dx = e.x - hero.x;
            const dy = e.y - hero.y;
            if (dx * dx + dy * dy <= 18225) {
              applyDamageToEnemy(state, e, pulseDmg, 'true', L, true);
            }
          }
        }
      }
    }
  }

  // 玄冰护体（mg_5）周围持续叠寒
  if (hero.id === 'mage' && getCardStack(state, 'mg_5') > 0 && isHeroOnField(state)) {
    hero.frostAuraTick -= dt;
    if (hero.frostAuraTick <= 0) {
      hero.frostAuraTick = 1.1;
      const enemies = state.enemies;
      const n = enemies.length;
      for (let ei = 0; ei < n; ei++) {
        const e = enemies[ei];
        if (e.hp > 0) {
          const dx = e.x - hero.x;
          const dy = e.y - hero.y;
          if (dx * dx + dy * dy < 14400) {
            applyChillToEnemy(state, e, 1, 0.95, 0, 0, L);
          }
        }
      }
    }
  }

  // 方士大招九霄天雷阵持续落雷
  if (hero.ultActiveTimer > 0) {
    hero.ultActiveTimer -= dt;
    hero.ultTickTimer -= dt;
    const interval = hero.promotion === 'leifa' ? 0.22 : 0.44;
    if (hero.ultTickTimer <= 0) {
      hero.ultTickTimer = interval;
      const strikeDmg = getUltDamage(state);
      const targets = [...state.enemies].sort((a, b) => b.y - a.y).slice(0, 3);
      const boltColor = hero.promotion === 'bingpo' ? PALETTE.frostJade : PALETTE.gold;
      for (const t of targets) {
        if (hero.promotion === 'bingpo') {
          applyChillToEnemy(state, t, 1, 1.1, 0, 0, L);
        }
        applyDamageToEnemy(state, t, strikeDmg, 'magic', L, true);
        t.stunTimer = Math.max(t.stunTimer, 0.38);
        addSkyBolt(state, t.x, L.battleTop + 22, t.y + 6, boltColor);
      }
      if (targets.length === 0) {
        // Nobody left to hit: the storm still thunders, into an empty road
        const roadX = L.laneCenters[Math.floor(Math.random() * 3)] + (Math.random() - 0.5) * 24;
        const roadY = L.spawnY + 50 + Math.random() * Math.max(0, L.heroY - L.spawnY - 110);
        addSkyBolt(state, roadX, L.battleTop + 22, roadY, boltColor);
      }
      if (hero.inChallenge && state.challenge.active) {
        damageChallengeBoss(state, strikeDmg, L);
      }
      sfx.play('thunder');
    }
  }

  // 若正在挑战门内单挑 BOSS
  if (hero.inChallenge && state.challenge.active) {
    updateHeroChallengeDuel(state, dt, L);
    return;
  }

  // 正面三路英雄自动攻击
  updateHeroFieldAttack(state, dt, L);
}

function updateHeroChallengeDuel(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  const hero = state.hero;
  const ch = state.challenge;
  if (ch.bossHurtFlash > 0) ch.bossHurtFlash = Math.max(0, ch.bossHurtFlash - dt);
  if (ch.dodgeCd > 0) ch.dodgeCd = Math.max(0, ch.dodgeCd - dt);
  ch.timer -= dt;

  // 正面战线危机监测：有敌军逼近城门 120px 内即触发挑战舱告急提醒
  let danger = false;
  const dangerY = L.gateY - 120;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp > 0 && e.y >= dangerY) {
      danger = true;
      break;
    }
  }
  ch.frontlineDanger = danger;
  if (danger && !ch.dangerAlerted) {
    ch.dangerAlerted = true;
    sfx.play('gateHurt');
    haptics.pulse('heavy');
    showToast(state, '⚠ 正面敌军逼近城门！点击撤回守城！');
  }

  // 挑战门内毒影/淬毒持续毒伤结算
  if (hero.duelPoisonStacks > 0 && hero.duelPoisonTimer > 0) {
    hero.duelPoisonTimer -= dt;
    const dot = hero.duelPoisonStacks * hero.duelPoisonDps * dt;
    recordMatchDamage(state, 'hero', dot);
    ch.bossHp -= dot;
    if (ch.bossHp <= 0) {
      damageChallengeBoss(state, 1, L);
      return;
    }
    if (hero.duelPoisonTimer <= 0) hero.duelPoisonStacks = 0;
  }

  // 挑战门内方士五行符印延迟自爆保底
  if (hero.duelRuneTimer > 0) {
    hero.duelRuneTimer -= dt;
    if (hero.duelRuneTimer <= 0 && hero.duelRuneDmg > 0) {
      const rd = hero.duelRuneDmg;
      hero.duelRuneDmg = 0;
      damageChallengeBoss(state, rd, L);
      if (!ch.active) return;
    }
  }

  hero.atkCooldown -= dt;
  if (hero.atkCooldown <= 0) {
    hero.atkCooldown = getHeroAttackInterval(state);
    hero.recoil = 1;
    hero.shotCount += 1;
    const critProfile = getHeroCritProfile(state);
    let dmg = hero.atk;
    let isCrit = false;

    if (hero.id === 'ranger') {
      const focusMult = updateHeroFocus(hero, DUEL_BOSS_UID);
      const shots = (hero.promotion === 'zhuifeng' ? 3 : 2) + getCardStack(state, 'rg_3');
      if (hero.promotion === 'zhuifeng') {
        let total = 0;
        let anyCrit = false;
        for (let s = 0; s < shots; s++) {
          const c = random(state) < critProfile.rate;
          if (c) {
            anyCrit = true;
            earnUltEnergy(state, 1.5);
          }
          total += hero.atk * 0.62 * focusMult * (c ? critProfile.mult * 1.18 : 1);
        }
        dmg = total;
        isCrit = anyCrit;
      } else {
        isCrit = random(state) < critProfile.rate;
        dmg = hero.atk * shots * 0.62 * focusMult * (isCrit ? critProfile.mult : 1);
      }
      const addPoison = (hero.promotion === 'duying' ? 2 : 0) + getCardStack(state, 'rg_6');
      if (addPoison > 0) {
        hero.duelPoisonDps = Math.max(hero.duelPoisonDps, getHeroPoisonDps(state));
        hero.duelPoisonTimer = 4.2;
        hero.duelPoisonStacks = Math.min(6, hero.duelPoisonStacks + addPoison);
      }
    } else if (hero.id === 'shield') {
      isCrit = random(state) < critProfile.rate;
      dmg = hero.atk * (1 + getCardStack(state, 'sh_3') * 0.25) * (isCrit ? critProfile.mult : 1);
      if (hero.promotion === 'liedi' && hero.shotCount % 4 === 0) {
        dmg *= 1.75;
        isCrit = true;
        addDuelFloater(state, L, '裂地重击！', PALETTE.coralDark);
      }
    } else {
      const isStarBlast = getCardStack(state, 'mg_9') > 0 && hero.shotCount % 4 === 0;
      isCrit = random(state) < critProfile.rate;
      dmg =
        hero.atk *
        (1 + getCardStack(state, 'mg_1') * 0.22) *
        (hasEquip(state, 'jinglei_seal') ? 1.28 : 1) *
        (isStarBlast ? 2.0 : 1) *
        (isCrit ? critProfile.mult : 1);
      if (hero.promotion === 'leifa') {
        dmg *= 1 + 5 * 0.16;
      } else if (hero.promotion === 'bingpo' && hero.shotCount % 3 === 0) {
        dmg *= 1.65;
        isCrit = true;
        addDuelFloater(state, L, '冻伤碎冰！', PALETTE.frostJade);
      }
      if (hero.duelRuneTimer <= 0) {
        hero.duelRuneTimer = 1.2;
        hero.duelRuneDmg = Math.round(hero.atk * 0.4);
      }
    }

    damageChallengeBoss(state, dmg, L, isCrit);

    if (ch.active && hero.promotion === 'duying' && hero.duelPoisonStacks >= 6) {
      const burst = Math.round(hero.atk * 1.35 + hero.duelPoisonStacks * hero.duelPoisonDps * 0.28);
      hero.duelPoisonStacks = 2;
      damageChallengeBoss(state, burst, L, true);
      addDuelFloater(state, L, '毒爆！', PALETTE.poisonMoss);
    }

    if (hero.promotion === 'mingwang') {
      hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.03);
    }
    sfx.play('hit');
  }

  if (ch.active) updateDuelBoss(state, dt, L);

  if (ch.active && ch.timer <= 0) {
    endDuel(state, 1, '试炼超时未破，已退回守城');
    showToast(state, `挑战门${DUEL_TIME_LIMIT}秒时间到，英雄退回正面城门！`);
  }
}

/** The duel boss: quick hits, and now and then a charged one that has to be dodged or broken. */
function updateDuelBoss(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  const ch = state.challenge;
  const { hero } = state;
  const mode = DUEL_MODES[ch.mode];
  const dodging = ch.dodgeTimer > 0;
  if (dodging) ch.dodgeTimer = Math.max(0, ch.dodgeTimer - dt);
  if (ch.exposed > 0) {
    ch.exposed = Math.max(0, ch.exposed - dt);
    return;
  }

  if (ch.charge > 0) {
    ch.charge = Math.max(0, ch.charge - dt);
    if (ch.charge > 0) return;
    ch.skillCd = mode.skillGap;
    if (dodging) {
      ch.dodgeTimer = 0;
      ch.exposed = 1.6;
      addDuelFloater(state, L, '闪开！反击', PALETTE.mintForest);
      damageChallengeBoss(state, hero.atk * 2, L, true);
    } else {
      state.shake = Math.max(state.shake, 0.25);
      haptics.pulse('medium');
      sfx.play('cannon');
      applyDamageToHero(state, getDuelReferenceHp(state) * mode.heavyPct, L, true);
    }
    return;
  }

  ch.skillCd -= dt;
  if (ch.skillCd <= 0) {
    ch.charge = DUEL_CHARGE_S;
    sfx.play('drum');
    return;
  }
  ch.bossAtkCooldown -= dt;
  if (ch.bossAtkCooldown <= 0) {
    ch.bossAtkCooldown = 1.15;
    applyDamageToHero(state, getDuelReferenceHp(state) * mode.hitPct, L, true);
  }
}

function updateHeroFieldAttack(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  const hero = state.hero;
  hero.atkCooldown -= dt;
  if (hero.atkCooldown > 0 || state.enemies.length === 0) return;

  const def = HEROES[hero.id];
  const maxR = hero.promotion === 'liedi' ? 148 : def.range;
  const maxRSq = maxR * maxR;
  const isShieldSingle = hero.id === 'shield' && hero.promotion !== 'liedi';
  const isRanger = hero.id === 'ranger';

  // 寻找射程内最优目标（同车道优先，精英/靠近城门优先）
  let bestTarget: EnemyUnit | null = null;
  let bestScore = -1e9;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp <= 0) continue;
    if (isShieldSingle && e.lane !== hero.lane) continue;
    const dx = e.x - hero.x;
    const dy = e.y - hero.y;
    if (dx * dx + dy * dy > maxRSq) continue;
    const laneBonus = e.lane === hero.lane ? 140 : 0;
    const eliteBonus = isRanger && (e.isElite || e.isFlying) ? 180 : 0;
    const sc = e.y + laneBonus + eliteBonus;
    if (sc > bestScore) {
      bestScore = sc;
      bestTarget = e;
    }
  }

  if (!bestTarget) return;

  hero.atkCooldown = getHeroAttackInterval(state);
  hero.recoil = 1;
  hero.shotCount += 1;
  if (Math.abs(bestTarget.x - hero.x) > 16) hero.facing = bestTarget.x > hero.x ? 1 : -1;

  const { rate: critRate, mult: critMult } = getHeroCritProfile(state);

  if (hero.id === 'shield') {
    const radius =
      (hero.promotion === 'liedi' ? 120 : 76) * (1 + getCardStack(state, 'sh_3') * 0.4);
    const baseDmg = hero.atk * (1 + getCardStack(state, 'sh_3') * 0.25);
    const isCrit = random(state) < critRate;
    const finalDmg = Math.round(baseDmg * (isCrit ? critMult : 1));
    const liediQuake = hero.promotion === 'liedi' && hero.shotCount % 4 === 0;
    const stun = liediQuake ? 0.6 : 0;

    const radiusSq = radius * radius;
    const hasSh6 = getCardStack(state, 'sh_6') > 0;
    const enemies = state.enemies;
    const n = enemies.length;
    let hitCnt = 0;
    for (let ei = 0; ei < n; ei++) {
      const e = enemies[ei];
      if (e.hp <= 0) continue;
      const dx = e.x - hero.x;
      const dy = e.y - hero.y;
      if (dx * dx + dy * dy <= radiusSq) {
        if (liediQuake) {
          e.physVulnTimer = Math.max(e.physVulnTimer, 4.0);
          e.physVulnBonus = Math.max(e.physVulnBonus, 0.2);
        }
        applyDamageToEnemy(state, e, finalDmg, 'physical', L, true, isCrit);
        if (stun > 0) e.stunTimer = Math.max(e.stunTimer, stun);
        if (hasSh6) {
          e.vulnTimer = Math.max(e.vulnTimer, 4.0);
          e.vulnBonus = Math.max(e.vulnBonus, 0.2);
        }
        hitCnt++;
        if (hero.promotion === null && hitCnt >= 4) break;
      }
    }
    if (liediQuake && hitCnt > 0) {
      addImpactEffect(state, 'shield_slam', hero.x, hero.y, 76, PALETTE.coral, 0.3);
    }
    if (hero.promotion === 'mingwang' && hitCnt > 0) {
      hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.025);
    }
    const slashAng = Math.atan2(bestTarget.y - hero.y, bestTarget.x - hero.x);
    addImpactEffect(
      state,
      'crescent_slash',
      hero.x + Math.cos(slashAng) * 14,
      hero.y + Math.sin(slashAng) * 14,
      hero.promotion === 'liedi' ? 62 : 40,
      hero.promotion === 'mingwang' ? PALETTE.gold : PALETTE.coral,
      0.26,
      slashAng,
    );
    addParticles(state, bestTarget.x, bestTarget.y, PALETTE.coral, 6);
    sfx.play('hit');
    return;
  }

  if (hero.id === 'ranger') {
    const focusMult = updateHeroFocus(hero, bestTarget.uid);
    const arrowCount = (hero.promotion === 'zhuifeng' ? 3 : 2) + getCardStack(state, 'rg_3');
    const forcedCrit = hero.guaranteedCrit;
    hero.guaranteedCrit = false;
    const isCrit = forcedCrit || random(state) < critRate;
    const perDmg = Math.round(hero.atk * 0.65 * focusMult * (isCrit ? critMult : 1));
    const pierce =
      (getCardStack(state, 'rg_7') > 0 ? 1 : 0) +
      (hero.promotion === 'zhuifeng' && isCrit ? 1 : 0);
    const poisonAdd =
      (hero.promotion === 'duying' ? 2 : 0) + getCardStack(state, 'rg_6');
    const poisonDps = poisonAdd > 0 ? getHeroPoisonDps(state) : 0;
    const projKind: ProjectileKind = hero.promotion === 'duying' ? 'venom_dagger' : 'arrow';

    for (let a = 0; a < arrowCount; a++) {
      spawnProjectile(state, {
        x: hero.x + (a - (arrowCount - 1) * 0.5) * 10,
        y: hero.y - 12,
        tx: bestTarget.x,
        ty: bestTarget.y,
        targetUid: bestTarget.uid,
        targetRef: bestTarget,
        speed: 460,
        damage: perDmg,
        damageType: 'physical',
        splashRadius: 0,
        color: hero.promotion === 'duying' ? PALETTE.poisonMoss : isCrit ? PALETTE.gold : PALETTE.coral,
        kind: projKind,
        star: isCrit || hero.promotion ? 3 : 2,
        pierceLeft: pierce,
        applyPoisonStacks: poisonAdd,
        poisonDpsPerStack: poisonDps,
        canDetonatePoison: hero.promotion === 'duying',
        fromHero: true,
        crit: isCrit,
      });
    }
    sfx.play('shoot');
    return;
  }

  // 玄雷方士普攻：附加五行符印；雷法真人聚雷超载闪电链；冰魄术士叠寒必冻
  const isStarBlast = getCardStack(state, 'mg_9') > 0 && hero.shotCount % 4 === 0;
  const isCrit = random(state) < critRate;
  const spellDmg = Math.round(
    hero.atk *
      (1 + getCardStack(state, 'mg_1') * 0.22) *
      (hasEquip(state, 'jinglei_seal') ? 1.28 : 1) *
      (isStarBlast ? 2.0 : 1) *
      (isCrit ? critMult : 1),
  );
  const runeDmg = Math.round(hero.atk * 0.4);

  if (hero.promotion === 'leifa') {
    spawnProjectile(state, {
      x: hero.x,
      y: hero.y - 14,
      tx: bestTarget.x,
      ty: bestTarget.y,
      targetUid: bestTarget.uid,
      speed: 430,
      damage: spellDmg,
      damageType: 'magic',
      splashRadius: 0,
      color: PALETTE.gold,
      kind: 'thunder_orb',
      star: 3,
      spinSpeed: 8,
      chainBounces: 6,
      focusThunderMult: 0.18,
      applyVuln: 0.25,
      applyRuneDmg: runeDmg,
      fromHero: true,
      crit: isCrit,
    });
  } else {
    spawnProjectile(state, {
      x: hero.x,
      y: hero.y - 14,
      tx: bestTarget.x,
      ty: bestTarget.y,
      targetUid: bestTarget.uid,
      speed: 355,
      damage: spellDmg,
      damageType: 'magic',
      splashRadius: Math.round(54 * (1 + getCardStack(state, 'mg_1') * 0.35)),
      color: hero.promotion === 'bingpo' ? PALETTE.frostJade : PALETTE.coral,
      kind: hero.promotion === 'bingpo' ? 'ice' : 'talisman',
      star: hero.promotion || isStarBlast ? 3 : 2,
      applyChill: hero.promotion === 'bingpo' ? 2 : 0,
      chillFreezeDuration: 0.9,
      applyVuln: getCardStack(state, 'mg_4') > 0 ? 0.22 : 0,
      applyRuneDmg: runeDmg,
      fromHero: true,
      crit: isCrit,
    });
  }

  // 引雷入体额外落雷
  if (getCardStack(state, 'mg_2') > 0 && random(state) < 0.35 * getCardStack(state, 'mg_2')) {
    applyDamageToEnemy(state, bestTarget, Math.round(hero.atk * 0.9), 'magic', L, true);
    state.arcs.push({
      points: [
        { x: bestTarget.x, y: L.battleTop + 10 },
        { x: bestTarget.x + 8, y: (L.battleTop + bestTarget.y) * 0.5 },
        { x: bestTarget.x, y: bestTarget.y },
      ],
      color: PALETTE.gold,
      age: 0,
      life: 0.16,
    });
  }
  sfx.play('shoot');
}

function applyDamageToHero(
  state: RuntimeState,
  rawEnemyAtk: number,
  L: LayoutMetrics,
  inChallenge = false,
): void {
  const hero = state.hero;
  if (hero.respawnTimer > 0) return;

  if (hero.id === 'ranger' && getCardStack(state, 'rg_9') > 0 && random(state) < 0.28) {
    addFloater(state, hero.x, hero.y - 18, '闪避', PALETTE.mintForest, 11);
    return;
  }

  let armor = HEROES[hero.id].armor + getCardStack(state, 'sh_1') * 0.08;
  if (hasEquip(state, 'xuantie_armor')) armor += 0.12;
  armor = Math.min(0.68, armor);

  let dmg = Math.max(1, Math.round(rawEnemyAtk * (1 - armor)));
  const hadShield = hero.shield > 0;
  if (hero.shield > 0) {
    const abs = Math.min(hero.shield, dmg);
    hero.shield -= abs;
    dmg -= abs;
  }
  const shieldJustBroke = hadShield && hero.shield <= 0;
  hero.hp -= dmg;
  hero.hurtFlash = 0.14;

  // 不动明王破盾反震冲击波
  if (shieldJustBroke && hero.promotion === 'mingwang') {
    const breakDmg = Math.round(hero.atk * 1.6);
    if (inChallenge && state.challenge.active) {
      damageChallengeBoss(state, breakDmg, L, true);
      addDuelFloater(state, L, '破盾反震！', PALETTE.goldDark);
    } else {
      addImpactEffect(state, 'shield_slam', hero.x, hero.y, 92, PALETTE.gold, 0.36);
      addFloater(state, hero.x, hero.y - 24, '破盾反震！', PALETTE.goldDark, 12.5);
      const enemies = state.enemies;
      const n = enemies.length;
      for (let ei = 0; ei < n; ei++) {
        const e = enemies[ei];
        if (e.hp > 0) {
          const dx = e.x - hero.x;
          const dy = e.y - hero.y;
          if (dx * dx + dy * dy <= 18225) {
            e.stunTimer = Math.max(e.stunTimer, 0.4);
            applyDamageToEnemy(state, e, breakDmg, 'true', L, true);
          }
        }
      }
    }
  }

  // 反伤（不动明王 / 荆棘铁甲 / 裂石镇关盾）
  const thornsScale =
    (hero.promotion === 'mingwang' ? 0.95 : 0) +
    getCardStack(state, 'sh_2') * 0.7 +
    (hasEquip(state, 'lieshi_shield') ? 0.45 : 0);
  if (thornsScale > 0) {
    const reflectDmg = Math.round(hero.atk * thornsScale);
    if (inChallenge && state.challenge.active) {
      damageChallengeBoss(state, reflectDmg, L);
    } else {
      // 不动明王持盾期间金身反伤范围扩大至三路与低空飞怪
      const mingwangShielded = hero.promotion === 'mingwang' && hadShield;
      const enemies = state.enemies;
      const n = enemies.length;
      for (let ei = 0; ei < n; ei++) {
        const e = enemies[ei];
        if (e.hp <= 0) continue;
        let inReach: boolean;
        if (mingwangShielded) {
          const dx = e.x - hero.x;
          const dy = e.y - hero.y;
          inReach = dx * dx + dy * dy <= 15625;
        } else {
          inReach = (hero.promotion === 'mingwang' || e.lane === hero.lane) && Math.abs(e.y - hero.y) < 70;
        }
        if (inReach) {
          applyDamageToEnemy(state, e, reflectDmg, 'true', L, true);
        }
      }
    }
  }

  if (hero.hp <= 0) {
    if (inChallenge && state.challenge.active) {
      // 挑战门内重伤不死，保底剩 15% 血弹回城门
      hero.hp = Math.max(1, Math.round(hero.maxHp * 0.15));
      endDuel(state, 1, '英雄受创退回城门');
      showToast(state, '挑战受挫，英雄已撤回正面城门！');
      return;
    }

    hero.hp = 0;
    hero.mingwangPulseTimer = 0;
    hero.respawnTimer = getCardStack(state, 'sh_8') > 0 ? 4.8 : 8.0;
    for (const e of state.enemies) {
      e.blockedByHero = false;
    }
    addFloater(state, hero.x, hero.y - 16, `重整 ${Math.ceil(hero.respawnTimer)}秒`, PALETTE.hpDanger, 13);
  }
}

function castChainLightning(
  state: RuntimeState,
  fromX: number,
  fromY: number,
  firstTarget: EnemyUnit,
  damage: number,
  bounces: number,
  fromHero: boolean,
  L: LayoutMetrics,
  applyVulnBonus = 0.15,
  crit = false,
  focusMult = 0,
  applyRuneDmg = 0,
  skyBoltDmg = 0,
): void {
  const visited = new Set<number>();
  let curr: EnemyUnit | null = firstTarget;
  let px = fromX;
  let py = fromY;

  for (let b = 0; b < bounces && curr; b++) {
    visited.add(curr.uid);
    state.arcs.push({
      points: [
        { x: px, y: py },
        { x: (px + curr.x) * 0.5 + (Math.random() - 0.5) * 14, y: (py + curr.y) * 0.5 },
        { x: curr.x, y: curr.y },
      ],
      color: PALETTE.gold,
      age: 0,
      life: 0.16,
    });
    if (applyVulnBonus > 0) {
      curr.vulnTimer = Math.max(curr.vulnTimer, 3.5);
      curr.vulnBonus = Math.max(curr.vulnBonus, applyVulnBonus);
    }
    if (applyRuneDmg > 0) {
      applyRuneMarkToEnemy(curr, applyRuneDmg);
    }
    applyDamageToEnemy(
      state,
      curr,
      Math.round(damage * Math.pow(0.88, b)),
      'magic',
      L,
      fromHero,
      crit,
      1,
      0,
      true,
      fromHero ? 'hero' : 'thunder',
    );

    px = curr.x;
    py = curr.y;
    let nextBest: EnemyUnit | null = null;
    let bestDSq = 15625;
    const enemies = state.enemies;
    for (let ei = 0; ei < enemies.length; ei++) {
      const cand = enemies[ei];
      if (cand.hp <= 0 || visited.has(cand.uid)) continue;
      const dx = cand.x - px;
      const dy = cand.y - py;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDSq) {
        bestDSq = dSq;
        nextBest = cand;
      }
    }
    curr = nextBest;
  }

  // 1★雷坛 / 雷法真人聚雷超载：未用完的弹跳次数折算为对主目标的额外聚雷伤
  const unused = bounces - visited.size;
  if (unused > 0 && focusMult > 0 && firstTarget.hp > 0) {
    const focusDmg = Math.round(damage * unused * focusMult);
    state.arcs.push({
      points: [
        { x: firstTarget.x, y: firstTarget.y - 34 },
        { x: firstTarget.x + (Math.random() - 0.5) * 14, y: firstTarget.y - 16 },
        { x: firstTarget.x, y: firstTarget.y },
      ],
      color: PALETTE.goldSoft,
      age: 0,
      life: 0.18,
    });
    applyDamageToEnemy(
      state,
      firstTarget,
      focusDmg,
      'magic',
      L,
      fromHero,
      false,
      1,
      0,
      true,
      fromHero ? 'hero' : 'thunder',
    );
  }

  // 5★雷坛天雷正法：第3击主目标降下高伤天雷与麻痹
  if (skyBoltDmg > 0 && firstTarget.hp > 0) {
    addSkyBolt(state, firstTarget.x, L.battleTop + 26, firstTarget.y + 4, PALETTE.gold);
    firstTarget.stunTimer = Math.max(firstTarget.stunTimer, 0.4);
    applyDamageToEnemy(state, firstTarget, skyBoltDmg, 'magic', L, false, true, 1, 0, true, 'thunder');
  }
  sfx.play('thunder');
}

function updateTowersAndSoldiers(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  if (state.drumTimer > 0) state.drumTimer = Math.max(0, state.drumTimer - dt);
  if (state.drumCd > 0) state.drumCd = Math.max(0, state.drumCd - dt);
  const codex = getCodexBonus(state);
  const cards = state.cardStacks;
  const globalSpdBonus =
    codex.towerSpdPct +
    (state.drumTimer > 0 ? DRUM_BONUS : 0) +
    (cards.cm_2 || 0) * 0.16 +
    (cards.tm_spd || 0) * 0.11 +
    (hasEquip(state, 'chitong_crossbow') ? 0.18 : 0);

  const heroOnField = isHeroOnField(state);
  const heroDef = HEROES[state.hero.id];
  const heroPromo = getPromotion(state);
  const heroLaneSpd = heroOnField ? (heroDef.laneTowerSpdBonus || 0) + (heroPromo?.laneTowerSpdBonus || 0) : 0;
  const heroLane = state.hero.lane;
  const mg8Bonus = (cards.mg_8 || 0) * 0.2;
  const qilinActive = state.petId === 'qilin' && heroOnField;
  const qilinBonus = qilinActive ? 0.12 + (getPetLevel(state) - 1) * 0.035 : 0;

  let dmgReady = false;
  let physTalent = 1;
  let magicTalent = 1;
  let barracksTalent = 1;
  let baseGlobalDmgMult = 1;
  let heroGlobalDmg = 0;
  let heroLaneDmg = 0;
  let cm5HpMult = 1;

  for (let i = 0; i < 12; i++) {
    const t = state.towers[i];
    if (!t) continue;
    if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 4);
    if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
    if (t.jam) {
      t.jam = Math.max(0, t.jam - dt);
      continue;
    }
    const slot = L.towerSlots[i];
    if (!slot) continue;
    const def = TOWERS[t.id];
    const cov = slot.coveredLanes;
    const cov0 = cov[0];
    const cov1 = cov.length > 1 ? cov[1] : -1;
    const inHeroLane = heroOnField && (heroLane === cov0 || heroLane === cov1);

    let spdMult = 1 + globalSpdBonus + (inHeroLane ? heroLaneSpd : 0);
    if (mg8Bonus > 0 && (t.id === 'ice' || t.id === 'thunder' || t.id === 'poison')) {
      spdMult += mg8Bonus;
    }
    if (qilinActive && inHeroLane) {
      spdMult += qilinBonus;
    }

    t.cooldown -= dt * spdMult;
    if (t.cooldown > 0) continue;

    if (!dmgReady) {
      dmgReady = true;
      physTalent = 1 + getTalentLevel(state, 't_phys') * 0.08;
      magicTalent = 1 + getTalentLevel(state, 't_magic') * 0.08;
      barracksTalent = 1 + getTalentLevel(state, 't_barracks') * 0.12;
      baseGlobalDmgMult = (1 + (cards.cm_1 || 0) * 0.2) * (1 + (cards.tm_atk || 0) * 0.12);
      heroGlobalDmg = heroOnField ? heroDef.towerBonus + (heroPromo?.towerBonus || 0) : 0;
      heroLaneDmg = heroOnField ? (heroDef.laneTowerDmgBonus || 0) + (heroPromo?.laneTowerDmgBonus || 0) : 0;
      cm5HpMult = 1 + (cards.cm_5 || 0) * 0.3;
    }

    const refineMult = getRefineMult(state, t.id);
    const globalDmgMult =
      baseGlobalDmgMult * refineMult * (1 + heroGlobalDmg + (inHeroLane ? heroLaneDmg : 0));
    fireTower(
      state,
      i,
      t,
      slot,
      def,
      L,
      globalDmgMult,
      physTalent,
      magicTalent,
      barracksTalent,
      refineMult,
      cm5HpMult,
    );
  }

  // 更新兵营卫兵奔赴驻点、脱战回血与近战挥砍
  if (state.soldiers.length > 0) updateSoldiers(state, dt, L);
}

function fireTower(
  state: RuntimeState,
  slotIdx: number,
  t: NonNullable<RuntimeState['towers'][number]>,
  slot: LayoutMetrics['towerSlots'][number],
  def: (typeof TOWERS)[TowerId],
  L: LayoutMetrics,
  globalDmgMult: number,
  physTalent: number,
  magicTalent: number,
  barracksTalent: number,
  refineMult: number,
  cm5HpMult: number,
): void {
  const cov = slot.coveredLanes;
  const cov0 = cov[0];
  const cov1 = cov.length > 1 ? cov[1] : -1;

  // 兵营独立派遣卫兵：从营帐大门生成，迈步跑入相邻车道驻防点
  if (t.id === 'barracks') {
    t.cooldown = t.star >= 5 ? def.atkInterval * 0.65 : def.atkInterval;
    let ownedCount = 0;
    for (let si = 0; si < state.soldiers.length; si++) {
      if (state.soldiers[si].towerSlotIndex === slotIdx) ownedCount++;
    }
    if (ownedCount < 2) {
      let chosenLane = cov[ownedCount % cov.length];
      if (cov1 !== -1) {
        let c0 = 0;
        let c1 = 0;
        for (let ei = 0; ei < state.enemies.length; ei++) {
          const el = state.enemies[ei].lane;
          if (el === cov0) c0++;
          else if (el === cov1) c1++;
        }
        chosenLane = c1 > c0 ? cov1 : cov0;
      }
      const starMult = getTowerStarMultiplier(t.star);
      const elite = t.star >= 3;
      const commander = t.star >= 5;
      const maxHp = Math.round(
        135 * starMult * barracksTalent * refineMult * (elite ? 1.45 : 1) * cm5HpMult,
      );
      const atk = Math.round(def.baseAtk * starMult * barracksTalent * (elite ? 1.45 : 1) * globalDmgMult);
      const homeX = L.laneCenters[chosenLane] + (ownedCount === 0 ? -6 : 6);
      const homeY = Math.min(L.heroY - 32, slot.cy + 16 + ownedCount * 16);
      state.soldiers.push({
        uid: allocUid(),
        towerSlotIndex: slotIdx,
        lane: chosenLane,
        x: slot.cx,
        y: slot.cy + 10,
        homeX,
        homeY,
        hp: maxHp,
        maxHp,
        atk,
        atkCooldown: 0.3,
        blockCap: elite ? 3 : 2,
        elite,
        commander,
        armor: commander ? 0.3 : 0.15,
        thornsPct: elite ? 0.35 : 0,
        outOfCombatTimer: 0,
        hurtFlash: 0,
        walkPhase: 0,
        isMoving: true,
        attackAnimTimer: 0,
      });
      t.recoil = 1;
      t.muzzleFlash = 0.28;
      t.fireAngle = Math.atan2(homeY - (slot.cy + 10), homeX - slot.cx);
      addParticles(state, slot.cx, slot.cy + 10, PALETTE.canvas, 4, 42);
    }
    return;
  }

  if (state.enemies.length === 0) {
    t.cooldown = 0.12;
    return;
  }

  // 搜寻该塔覆盖车道与射程内最靠前的敌人（连弩箭楼优先锁飞行与护盾目标）
  const maxRange = cov1 === -1 ? 195 : 182;
  const maxRangeSq = maxRange * maxRange;
  const offLaneSq = 118 * 118;
  const isArrow = t.id === 'arrow';
  const canHitAir = def.canHitAir;
  let target: EnemyUnit | null = null;
  let bestY = -1e9;
  let secondTarget: EnemyUnit | null = null;
  let secondScore = -1e9;
  for (let ei = 0; ei < state.enemies.length; ei++) {
    const e = state.enemies[ei];
    if (e.hp <= 0) continue;
    if (e.isFlying && !canHitAir) continue;
    const inCoveredLane = e.lane === cov0 || e.lane === cov1;
    const dx = e.x - slot.cx;
    const dy = e.y - slot.cy;
    const distSq = dx * dx + dy * dy;
    if (!inCoveredLane && distSq > offLaneSq) continue;
    if (distSq > maxRangeSq) continue;
    let score = e.y + (inCoveredLane ? 60 : 0) + (isFocused(state, e) ? 1000 : 0);
    if (isArrow) {
      if (e.isFlying) score += 160;
      if (e.shield > 0) score += 110;
    }
    if (score > bestY) {
      secondScore = bestY;
      secondTarget = target;
      bestY = score;
      target = e;
    } else if (score > secondScore) {
      secondScore = score;
      secondTarget = e;
    }
  }

  if (!target) {
    t.cooldown = 0.12;
    return;
  }

  t.cooldown = def.atkInterval;
  t.shotCount += 1;
  t.recoil = 1;
  t.muzzleFlash = 0.22;
  t.fireAngle = Math.atan2(target.y - (slot.cy - 8), target.x - slot.cx);

  const flankBonus = cov1 === -1 ? 1.12 : 1.0;
  const typeTalent = def.damageType === 'physical' ? physTalent : magicTalent;
  const dmg = Math.round(
    def.baseAtk * getTowerStarMultiplier(t.star) * typeTalent * globalDmgMult * flankBonus,
  );

  if (t.id === 'thunder') {
    const bounces = def.chainCount + (t.star >= 3 ? 2 : 0);
    const vuln = getCardStack(state, 'mg_4') > 0 ? 0.22 : t.star >= 3 ? 0.15 : 0;
    const skyBoltDmg = t.star >= 5 && t.shotCount % 3 === 0 ? Math.round(dmg * 1.6) : 0;
    spawnProjectile(state, {
      x: slot.cx,
      y: slot.cy - 10,
      tx: target.x,
      ty: target.y,
      targetUid: target.uid,
      targetRef: target,
      speed: 420,
      damage: dmg,
      damageType: 'magic',
      splashRadius: 0,
      color: PALETTE.gold,
      kind: 'thunder_orb',
      star: t.star,
      spinSpeed: 7.5,
      chainBounces: bounces,
      focusThunderMult: 0.24,
      skyBoltDmg,
      applyVuln: vuln,
      fromHero: false,
    });
    sfx.play('shoot');
    return;
  }

  if (t.id === 'arrow') {
    const heavyShot = t.star >= 3 && t.shotCount % 3 === 0;
    const mainDmg = heavyShot ? Math.round(dmg * 1.85) : dmg;
    spawnProjectile(state, {
      x: slot.cx,
      y: slot.cy - 8,
      tx: target.x,
      ty: target.y,
      targetUid: target.uid,
      targetRef: target,
      speed: 430,
      damage: mainDmg,
      damageType: 'physical',
      splashRadius: 0,
      color: heavyShot ? PALETTE.gold : PALETTE.woodDark,
      kind: 'arrow',
      star: heavyShot ? Math.max(3, t.star) : t.star,
      airBonus: 0.2,
      shieldBreak: heavyShot ? 2 : 1,
      fromHero: false,
    });
    if (t.star >= 5) {
      const sub = secondTarget || target;
      spawnProjectile(state, {
        x: slot.cx + 5,
        y: slot.cy - 10,
        tx: sub.x,
        ty: sub.y,
        targetUid: sub.uid,
        targetRef: sub,
        speed: 445,
        damage: Math.max(1, Math.round(dmg * 0.55)),
        damageType: 'physical',
        splashRadius: 0,
        color: PALETTE.gold,
        kind: 'arrow',
        star: 3,
        airBonus: 0.2,
        shieldBreak: 1,
        fromHero: false,
      });
    }
    sfx.play('shoot');
  } else if (t.id === 'cannon') {
    const cannonSpeed = 255;
    const cdx = target.x - slot.cx;
    const cdy = target.y - (slot.cy - 12);
    const dist = Math.sqrt(cdx * cdx + cdy * cdy);
    const canLead =
      target.isMoving &&
      target.freezeTimer <= 0 &&
      target.stunTimer <= 0 &&
      !target.blockedByHero &&
      target.blockedBySoldierId === null;
    const leadSpeed = canLead ? target.speed * (1 - Math.min(0.75, target.slowFactor)) : 0;
    const leadY = Math.min(L.gateY - 10, target.y + leadSpeed * (dist / cannonSpeed) * 0.65);
    spawnProjectile(state, {
      x: slot.cx,
      y: slot.cy - 12,
      tx: target.x,
      ty: leadY,
      targetUid: null,
      speed: cannonSpeed,
      damage: dmg,
      damageType: 'physical',
      splashRadius: def.splashRadius,
      color: PALETTE.coral,
      kind: 'cannon',
      star: t.star,
      arcHeight: 54,
      spinSpeed: 6.2,
      applyStun: t.star >= 3 ? 0.45 : 0,
      knockback: t.star >= 3 ? 10 : 0,
      applyPhysVuln: 0.12,
      aftershockDmg: t.star >= 5 ? Math.round(dmg * 0.6) : 0,
      fromHero: false,
    });
    addParticles(state, slot.cx, slot.cy - 12, PALETTE.canvas, 4, 38);
    sfx.play('cannon');
  } else if (t.id === 'ice') {
    spawnProjectile(state, {
      x: slot.cx,
      y: slot.cy - 10,
      tx: target.x,
      ty: target.y,
      targetUid: target.uid,
      targetRef: target,
      speed: 335,
      damage: dmg,
      damageType: 'magic',
      splashRadius: def.splashRadius,
      color: PALETTE.frostJade,
      kind: 'ice',
      star: t.star,
      applyChill: t.star >= 3 ? 2 : 1,
      chillFreezeDuration: t.star >= 3 ? 1.1 : 0.85,
      applyVuln: t.star >= 3 ? 0.15 : 0,
      iceShatterDmg: t.star >= 5 ? Math.round(dmg * 1.4) : 0,
      fromHero: false,
    });
    sfx.play('shoot');
  } else if (t.id === 'poison') {
    const poisonDps = Math.max(getBaselinePoisonDps(state.wave), dmg * 0.24);
    spawnProjectile(state, {
      x: slot.cx,
      y: slot.cy - 10,
      tx: target.x,
      ty: target.y,
      targetUid: null,
      speed: 295,
      damage: dmg,
      damageType: 'magic',
      splashRadius: def.splashRadius,
      color: PALETTE.poisonMoss,
      kind: 'poison',
      star: t.star,
      arcHeight: 34,
      spinSpeed: 7.2,
      applyPoisonStacks: t.star >= 3 ? 2 : 1,
      poisonDpsPerStack: poisonDps,
      poisonMaxStacks: t.star >= 5 ? 10 : 6,
      poisonCorrode: t.star >= 5,
      poisonPuddleRadius: def.splashRadius * 0.72,
      fromHero: false,
    });
    sfx.play('shoot');
  }
}

function updateSoldiers(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  for (let i = state.soldiers.length - 1; i >= 0; i--) {
    const s = state.soldiers[i];
    if (s.hp <= 0) {
      for (const e of state.enemies) {
        if (e.blockedBySoldierId === s.uid) e.blockedBySoldierId = null;
      }
      state.soldiers.splice(i, 1);
      continue;
    }
    if (s.hurtFlash > 0) s.hurtFlash = Math.max(0, s.hurtFlash - dt);
    if (s.attackAnimTimer > 0) s.attackAnimTimer = Math.max(0, s.attackAnimTimer - dt);
    s.atkCooldown -= dt;
    s.outOfCombatTimer += dt;

    let foe: EnemyUnit | null = null;
    const enemies = state.enemies;
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei];
      if (e.hp <= 0 || e.isFlying || e.lane !== s.lane) continue;
      const dy = e.y - s.y;
      if (dy > 32 || dy < -32) continue;
      const dx = e.x - s.x;
      if (dx * dx + dy * dy <= 1024) {
        foe = e;
        break;
      }
    }
    if (foe) {
      s.isMoving = false;
      s.outOfCombatTimer = 0;
      if (s.atkCooldown <= 0) {
        s.atkCooldown = 0.95;
        s.attackAnimTimer = 0.34;
        addImpactEffect(
          state,
          'melee_clash',
          (s.x + foe.x) * 0.5,
          (s.y + foe.y) * 0.5,
          s.commander ? 22 : 15,
          s.commander ? PALETTE.coral : s.elite ? PALETTE.gold : PALETTE.creamSoft,
          0.18,
        );
        if (s.commander) {
          // 5★虎贲统领：小范围横扫最多 3 名地面敌军
          let cleaved = 0;
          for (let ei = state.enemies.length - 1; ei >= 0 && cleaved < 3; ei--) {
            const target = state.enemies[ei];
            if (target.hp <= 0 || target.isFlying || target.lane !== s.lane) continue;
            const dx = target.x - s.x;
            const dy = target.y - s.y;
            if (dx * dx + dy * dy <= 1024) {
              applyDamageToEnemy(state, target, s.atk, 'physical', L, false, false, 1, 0, true, 'barracks');
              cleaved++;
            }
          }
        } else {
          applyDamageToEnemy(state, foe, s.atk, 'physical', L, false, false, 1, 0, true, 'barracks');
        }
      }
    } else {
      // 1★兵营铁甲整编：脱战 2.5 秒后持续回血
      if (s.outOfCombatTimer >= 2.5 && s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.12 * dt);
      }
      const dx = s.homeX - s.x;
      const dy = s.homeY - s.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 4.84) {
        const dist = Math.sqrt(distSq);
        const runStep = Math.min(dist, 118 * dt);
        const prevStep = Math.floor(s.walkPhase);
        s.x += (dx / dist) * runStep;
        s.y += (dy / dist) * runStep;
        s.isMoving = true;
        s.walkPhase += dt * 10.5;
        if (Math.floor(s.walkPhase) !== prevStep && state.particles.length < 105) {
          addParticles(state, s.x, s.y + 11, PALETTE.canvas, 1, 22);
        }
      } else {
        s.x = s.homeX;
        s.y = s.homeY;
        s.isMoving = false;
      }
    }
  }
}

function addGroundHazard(state: RuntimeState, hazard: GroundHazard): void {
  if (state.hazards.length >= 24) state.hazards.shift();
  state.hazards.push(hazard);
}

function updateGroundHazards(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  if (state.hazards.length === 0) return;
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    const h = state.hazards[i];
    h.age += dt;
    if (h.kind === 'aftershock') {
      if (h.age >= h.life) {
        addImpactEffect(state, 'cannon_blast', h.x, h.y, h.radius * 0.8, PALETTE.coral, 0.34);
        addParticles(state, h.x, h.y, PALETTE.gold, 12, 115);
        const rSq = h.radius * h.radius;
        const enemies = state.enemies;
        const n = enemies.length;
        for (let ei = 0; ei < n; ei++) {
          const e = enemies[ei];
          if (e.hp <= 0 || e.isFlying) continue;
          const dx = e.x - h.x;
          const dy = e.y - h.y;
          if (dx * dx + dy * dy <= rSq) {
            if (h.applyPhysVuln > 0) {
              e.physVulnTimer = Math.max(e.physVulnTimer, 2.5);
              e.physVulnBonus = Math.max(e.physVulnBonus, h.applyPhysVuln);
            }
            if (h.applyStun > 0) e.stunTimer = Math.max(e.stunTimer, h.applyStun);
            applyDamageToEnemy(state, e, h.damage, 'physical', L, false, false, 1, 0, true, 'cannon');
          }
        }
        sfx.play('cannon');
        state.hazards.splice(i, 1);
      }
      continue;
    }

    // 毒鼎落地腐化毒滩：持续 1.6 秒，每 0.65 秒减速 18% 并补毒
    h.tickTimer -= dt;
    if (h.tickTimer <= 0) {
      h.tickTimer = 0.65;
      const rSq = h.radius * h.radius;
      for (let ei = 0; ei < state.enemies.length; ei++) {
        const e = state.enemies[ei];
        if (e.hp <= 0 || e.isFlying) continue;
        const dx = e.x - h.x;
        const dy = e.y - h.y;
        if (dx * dx + dy * dy <= rSq) {
          e.slowTimer = Math.max(e.slowTimer, 0.7);
          e.slowFactor = Math.max(e.slowFactor, 0.18);
          applyPoisonToEnemy(state, e, 1, h.poisonDpsPerStack, h.poisonMaxStacks, h.poisonCorrode);
        }
      }
    }
    if (h.age >= h.life) {
      state.hazards.splice(i, 1);
    }
  }
}

function findLiveEnemyByUid(enemies: EnemyUnit[], uid: number | null): EnemyUnit | null {
  if (uid === null) return null;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.uid === uid && e.hp > 0) return e;
  }
  return null;
}

function updateProjectiles(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  if (state.projectiles.length === 0) return;
  const enemies = state.enemies;
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    let tracked: EnemyUnit | null = null;
    if (p.targetRef !== null) {
      if (p.targetRef.hp > 0) tracked = p.targetRef;
      else p.targetRef = null;
    } else if (p.targetUid !== null) {
      tracked = findLiveEnemyByUid(enemies, p.targetUid);
      if (tracked) p.targetRef = tracked;
    }
    if (tracked) {
      p.tx = tracked.x;
      p.ty = tracked.y;
    }

    const dx = p.tx - p.groundX;
    const dy = p.ty - p.groundY;
    const distSq = dx * dx + dy * dy;
    const step = p.speed * dt;
    const hitDist = step + 6;
    p.spin += p.spinSpeed * dt;
    p.trailTimer -= dt;

    if (p.trailTimer <= 0 && state.particles.length < 110) {
      p.trailTimer = p.star >= 3 ? 0.032 : 0.055;
      const trailCol =
        p.star >= 3 && (p.kind === 'arrow' || p.kind === 'thunder_orb')
          ? PALETTE.gold
          : p.kind === 'cannon'
            ? PALETTE.coral
            : p.kind === 'ice'
              ? PALETTE.frostJade
              : p.kind === 'poison' || p.kind === 'venom_dagger'
                ? PALETTE.mint
                : p.color;
      state.particles.push(
        allocParticle(
          p.x + (nextVisualRand() - 0.5) * 4,
          p.y + (nextVisualRand() - 0.5) * 4,
          (nextVisualRand() - 0.5) * 14,
          (nextVisualRand() - 0.5) * 14,
          p.star >= 3 ? 2.8 : 1.9,
          trailCol,
          p.star >= 3 ? 0.24 : 0.16,
        ),
      );
    }

    if (distSq <= hitDist * hitDist) {
      // 金雷八卦珠命中首目标时引爆多段连锁闪电
      if (p.kind === 'thunder_orb') {
        let hitTarget = tracked;
        if (!hitTarget) {
          for (let ei = 0; ei < enemies.length; ei++) {
            const e = enemies[ei];
            if (e.hp <= 0) continue;
            const ex = e.x - p.tx;
            const ey = e.y - p.ty;
            if (ex * ex + ey * ey <= 1156) {
              hitTarget = e;
              break;
            }
          }
        }
        addImpactEffect(
          state,
          'thunder_burst',
          p.tx,
          p.ty,
          p.star >= 3 ? 34 : 26,
          PALETTE.gold,
          0.24,
        );
        if (hitTarget) {
          castChainLightning(
            state,
            p.tx,
            p.ty,
            hitTarget,
            p.damage,
            Math.max(1, p.chainBounces),
            p.fromHero,
            L,
            p.applyVuln,
            p.crit,
            p.focusThunderMult,
            p.applyRuneDmg,
            p.skyBoltDmg,
          );
        }
        state.projectiles.splice(i, 1);
        recycleProjectile(p);
        continue;
      }

      // 落地专属爆散特效与地面持续效果
      if (p.kind === 'cannon') {
        addImpactEffect(state, 'cannon_blast', p.tx, p.ty, p.splashRadius * 0.72, PALETTE.coral, 0.32);
        addParticles(state, p.tx, p.ty, PALETTE.gold, p.star >= 3 ? 14 : 9, 110);
        if (p.aftershockDmg > 0) {
          addGroundHazard(state, {
            kind: 'aftershock',
            x: p.tx,
            y: p.ty,
            radius: p.splashRadius,
            age: 0,
            life: 0.45,
            tickTimer: 0,
            damage: p.aftershockDmg,
            poisonDpsPerStack: 0,
            poisonMaxStacks: 6,
            poisonCorrode: false,
            applyPhysVuln: p.applyPhysVuln,
            applyStun: p.applyStun > 0 ? 0.25 : 0,
          });
        }
      } else if (p.kind === 'poison') {
        addImpactEffect(state, 'poison_puddle', p.tx, p.ty, p.splashRadius * 0.68, PALETTE.poisonMoss, 1.6);
        addParticles(state, p.tx, p.ty, PALETTE.mint, 8, 70);
        if (p.poisonPuddleRadius > 0) {
          addGroundHazard(state, {
            kind: 'poison_puddle',
            x: p.tx,
            y: p.ty,
            radius: p.poisonPuddleRadius,
            age: 0,
            life: 1.6,
            tickTimer: 0.45,
            damage: 0,
            poisonDpsPerStack: p.poisonDpsPerStack,
            poisonMaxStacks: p.poisonMaxStacks,
            poisonCorrode: p.poisonCorrode,
            applyPhysVuln: 0,
            applyStun: 0,
          });
        }
      } else if (p.kind === 'ice') {
        addImpactEffect(state, 'ice_shatter', p.tx, p.ty, Math.max(24, p.splashRadius * 0.65), PALETTE.frostJade, 0.28);
        addParticles(state, p.tx, p.ty, PALETTE.creamSoft, 7, 75);
      } else if (p.kind === 'talisman') {
        addImpactEffect(state, 'talisman_seal', p.tx, p.ty, p.splashRadius * 0.65, PALETTE.gold, 0.3);
        addParticles(state, p.tx, p.ty, PALETTE.coral, 8, 80);
      }

      // 伤害命中结算
      if (p.splashRadius > 0) {
        const splashSq = p.splashRadius * p.splashRadius;
        let piercedExtra = false;
        const snapshotLen = enemies.length;
        for (let ei = snapshotLen - 1; ei >= 0; ei--) {
          const e = enemies[ei];
          if (!e || e.hp <= 0) continue;
          if (p.kind === 'cannon' && e.isFlying) continue;
          const ex = e.x - p.tx;
          const ey = e.y - p.ty;
          if (ex * ex + ey * ey <= splashSq) {
            const didCrit = applyProjectileEffects(state, p, e, L);
            // 追风神射大招箭雨暴击穿透追加锁定后方目标
            if (didCrit && !piercedExtra && p.critRate > 0 && p.fromHero && state.hero.promotion === 'zhuifeng') {
              piercedExtra = true;
              const next = findRealPierceTarget(state, e, [e.uid]);
              if (next) {
                applyDamageToEnemy(state, next, Math.round(p.damage * p.critMult * 0.75), p.damageType, L, true, true);
              }
            }
          }
        }
      } else {
        let hit = tracked;
        if (!hit) {
          for (let ei = 0; ei < enemies.length; ei++) {
            const e = enemies[ei];
            if (e.hp <= 0 || (p.hitUids !== null && p.hitUids.includes(e.uid))) continue;
            const ex = e.x - p.tx;
            const ey = e.y - p.ty;
            if (ex * ex + ey * ey <= 576) {
              hit = e;
              break;
            }
          }
        }
        if (hit) {
          applyProjectileEffects(state, p, hit, L);
          if (p.pierceLeft > 0) {
            if (p.hitUids === null) p.hitUids = [hit.uid];
            else p.hitUids.push(hit.uid);
            const next = findRealPierceTarget(state, hit, p.hitUids);
            if (next) {
              p.pierceLeft -= 1;
              p.targetUid = next.uid;
              p.targetRef = next;
              p.tx = next.x;
              p.ty = next.y;
              continue;
            }
          }
        }
      }
      state.projectiles.splice(i, 1);
      recycleProjectile(p);
    } else {
      const dist = Math.sqrt(distSq);
      const prevX = p.x;
      const prevY = p.y;
      p.groundX += (dx / dist) * step;
      p.groundY += (dy / dist) * step;
      p.traveled += step;

      let arcOffset = 0;
      if (p.arcHeight > 0) {
        const total = Math.max(p.totalDist, p.traveled + dist);
        const prog = Math.max(0, Math.min(1, p.traveled / Math.max(1, total)));
        arcOffset = Math.sin(prog * Math.PI) * p.arcHeight;
      }
      p.x = p.groundX;
      p.y = p.groundY - arcOffset;
      p.angle = Math.atan2(p.y - prevY, p.x - prevX);
    }
  }
}

function applyProjectileEffects(
  state: RuntimeState,
  p: RuntimeState['projectiles'][number],
  e: EnemyUnit,
  L: LayoutMetrics,
): boolean {
  if (p.kind === 'ice') {
    e.slowTimer = Math.max(e.slowTimer, 2.5);
    const iceSlow = p.fromHero ? 0.38 : e.affixes.length > 0 && e.affixes.includes('fast') ? 0.48 : 0.34;
    e.slowFactor = Math.max(e.slowFactor, iceSlow);
    if (p.applyChill > 0) {
      applyChillToEnemy(state, e, p.applyChill, p.chillFreezeDuration, p.applyVuln, p.iceShatterDmg, L);
    }
  }
  if (p.applyPoisonStacks > 0) {
    const alreadyMax = e.poisonStacks >= e.poisonMaxStacks;
    applyPoisonToEnemy(
      state,
      e,
      p.applyPoisonStacks,
      p.poisonDpsPerStack,
      p.poisonMaxStacks,
      p.poisonCorrode,
      p.fromHero ? 'hero' : 'poison',
    );
    if (p.canDetonatePoison && (alreadyMax || e.poisonStacks >= e.poisonMaxStacks)) {
      triggerPoisonDetonation(state, e, L);
      if (e.hp <= 0) return false;
    }
  }
  if (p.applyStun > 0) {
    e.stunTimer = Math.max(e.stunTimer, p.applyStun);
    const push = p.knockback > 0 ? (e.isBoss ? Math.round(p.knockback * 0.4) : p.knockback) : 5;
    e.y = Math.max(L.spawnY, e.y - push / getWaveRage(state));
  }
  if (p.applyVuln > 0 && p.kind !== 'ice') {
    e.vulnTimer = Math.max(e.vulnTimer, 4.5);
    e.vulnBonus = Math.max(e.vulnBonus, p.applyVuln);
  }
  if (p.applyPhysVuln > 0) {
    e.physVulnTimer = Math.max(e.physVulnTimer, 2.5);
    e.physVulnBonus = Math.max(e.physVulnBonus, p.applyPhysVuln);
  }
  if (p.applyRuneDmg > 0) {
    applyRuneMarkToEnemy(e, p.applyRuneDmg);
  }

  let isCrit = p.crit;
  let dmg = p.damage;
  if (!isCrit && p.critRate > 0 && random(state) < p.critRate) {
    isCrit = true;
    dmg = Math.round(dmg * p.critMult);
  }
  applyDamageToEnemy(
    state,
    e,
    dmg,
    p.damageType,
    L,
    p.fromHero,
    isCrit,
    p.shieldBreak,
    p.airBonus,
    true,
    projectileDamageSource(p),
  );
  return isCrit;
}

/**
 * This long after its start a wave turns desperate: healers stop, and the attack of everyone left
 * grows by RAGE_PER_S each second while stuns, frost and slows wear off sooner by the same factor.
 * Without it a tough hero or constant stuns can hold a wave forever.
 */
const RAGE_AFTER_S = 45;
/** The final boss has three phases, so its wave gets more time. */
const BOSS_RAGE_AFTER_S = 95;
const RAGE_PER_S = 0.05;
/** Waves beyond the regular 15 have far more life, so their rage must rise faster. */
const ENDLESS_RAGE_PER_S = 0.12;

function getRageStart(state: RuntimeState): number {
  return buildWaveDef(state.wave, getMatchDifficulty(state).level).isBoss ? BOSS_RAGE_AFTER_S : RAGE_AFTER_S;
}

/** Seconds until the enemies of this wave turn desperate; 0 or less once they have. */
export function getSecondsToRage(state: RuntimeState): number {
  return getRageStart(state) - state.spawnClock;
}

function getWaveRage(state: RuntimeState): number {
  if (state.spawnClock <= RAGE_AFTER_S) return 1;
  const perSecond = state.wave > 15 ? ENDLESS_RAGE_PER_S : RAGE_PER_S;
  return 1 + Math.max(0, state.spawnClock - getRageStart(state)) * perSecond;
}

function updateEnemies(
  state: RuntimeState,
  dt: number,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  if (state.enemies.length === 0) return;
  const hero = state.hero;
  const heroCanBlock = !hero.inChallenge && hero.respawnTimer <= 0;
  const heroBlockCap = getHeroBlockCap(state);
  const rage = getWaveRage(state);
  const zhenyueActive = hasEquipSet(state, 'zhenyue');
  const sh7Active = hero.id === 'shield' && getCardStack(state, 'sh_7') > 0;
  const mg5Active = heroCanBlock && hero.id === 'mage' && getCardStack(state, 'mg_5') > 0;
  const baihuSlow =
    heroCanBlock && state.petId === 'baihu' ? 0.18 + (getPetLevel(state) - 1) * 0.03 : 0;
  const soldiers = state.soldiers;
  const hasSoldiers = soldiers.length > 0;
  const basePoisonDps = getBaselinePoisonDps(state.wave);
  let currentHeroBlocked = 0;
  if (hasSoldiers) {
    for (let si = 0; si < soldiers.length; si++) SOLDIER_LOAD[si] = 0;
  }
  if (heroCanBlock || hasSoldiers) {
    const enemies = state.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.blockedByHero) currentHeroBlocked++;
      if (hasSoldiers && en.blockedBySoldierId !== null) {
        const sid = en.blockedBySoldierId;
        for (let si = 0; si < soldiers.length; si++) {
          if (soldiers[si].uid === sid) {
            SOLDIER_LOAD[si]++;
            break;
          }
        }
      }
    }
  }

  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.enemies.splice(i, 1);
      continue;
    }

    e.wobble += dt * 5;
    if (e.hurtFlash > HURT_FLASH_REST) e.hurtFlash = Math.max(HURT_FLASH_REST, e.hurtFlash - dt);
    if (e.attackAnimTimer > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt);
    if (e.vulnTimer > 0) e.vulnTimer = Math.max(0, e.vulnTimer - dt);
    if (e.physVulnTimer > 0) {
      e.physVulnTimer = Math.max(0, e.physVulnTimer - dt);
      if (e.physVulnTimer <= 0) e.physVulnBonus = 0;
    }
    if (e.chillTimer > 0) {
      e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.chillTimer <= 0) e.chillStacks = 0;
    }
    if (e.freezeImmuneTimer > 0) e.freezeImmuneTimer = Math.max(0, e.freezeImmuneTimer - dt);
    if (e.poisonDetonateCd > 0) e.poisonDetonateCd = Math.max(0, e.poisonDetonateCd - dt);
    if (e.runeMarkTimer > 0) {
      e.runeMarkTimer = Math.max(0, e.runeMarkTimer - dt);
      if (e.runeMarkTimer <= 0) e.runeMarkDmg = 0;
    }
    if (e.runeMarkCd > 0) e.runeMarkCd = Math.max(0, e.runeMarkCd - dt);
    if (e.slowTimer > 0) {
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 0;
    }

    // 奇毒按秒持续伤害（随施毒者攻击力成长 + 5★满层腐蚀；中毒期间封禁治疗词缀）
    if (e.poisonStacks > 0) {
      e.poisonTimer -= dt;
      const perStackDps = e.poisonDpsPerStack > basePoisonDps ? e.poisonDpsPerStack : basePoisonDps;
      let dps = e.poisonStacks * perStackDps;
      if (e.poisonCorrode && e.poisonStacks >= e.poisonMaxStacks) {
        dps += Math.min(e.maxHp * 0.025, perStackDps * 3.5);
      }
      if (!e.boss || e.boss.lock <= 0) {
        const poisonTick = dps * dt;
        recordMatchDamage(state, e.poisonSource || 'poison', poisonTick);
        e.hp -= poisonTick;
        holdBossPhase(state, e, L);
      }
      if (e.hp <= 0) {
        handleEnemyDeath(state, e, L, false);
        state.enemies.splice(i, 1);
        continue;
      }
      if (e.poisonTimer <= 0) {
        e.poisonStacks = 0;
        e.poisonDpsPerStack = 0;
        e.poisonMaxStacks = 6;
        e.poisonCorrode = false;
      }
    }

    // Pulse of a healer, with the casting frame; poison and a focus order silence it
    if (
      e.affixes.length > 0 &&
      e.poisonStacks === 0 &&
      rage === 1 &&
      e.affixes.includes('healer') &&
      !isFocused(state, e)
    ) {
      e.healCooldown -= dt;
      if (e.healCooldown <= 0) {
        e.healCooldown = 2.0;
        e.attackAnimTimer = 0.42;
        for (let ai = 0; ai < state.enemies.length; ai++) {
          const ally = state.enemies[ai];
          if (ally.hp > 0 && ally.hp < ally.maxHp) {
            const adx = ally.x - e.x;
            const ady = ally.y - e.y;
            if (adx * adx + ady * ady <= 7225) {
              const healAmt = Math.round(ally.maxHp * 0.08);
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            }
          }
        }
        addParticles(state, e.x, e.y, PALETTE.hpGreen, 5, 45);
      }
    }

    // 冰封与眩晕硬控（5★冰塔目标解冻瞬间触发冰魄爆裂，解冻后获得 1.1s 寒气抗性避免无限永冻）
    if (e.freezeTimer > 0) {
      e.isMoving = false;
      e.freezeTimer = Math.max(0, e.freezeTimer - dt * rage);
      if (e.freezeTimer <= 0) {
        e.freezeImmuneTimer = 1.1;
        if (e.iceShatterDmg > 0) {
          triggerIceShatter(state, e, L);
          if (e.hp <= 0) {
            state.enemies.splice(i, 1);
            continue;
          }
        }
      }
      continue;
    }
    if (e.stunTimer > 0) {
      e.isMoving = false;
      e.stunTimer = Math.max(0, e.stunTimer - dt * rage);
      continue;
    }

    if (e.boss) {
      e.boss.age += dt;
      if (updateBossFight(state, e, dt, L, emitPhase)) {
        e.isMoving = false;
        continue;
      }
    }

    // 校验兵营卫兵阻挡
    let blockingSoldier: SoldierUnit | undefined;
    if (!e.isFlying && hasSoldiers) {
      if (e.blockedBySoldierId !== null) {
        for (let si = 0; si < state.soldiers.length; si++) {
          const s = state.soldiers[si];
          if (s.uid === e.blockedBySoldierId && s.hp > 0) {
            blockingSoldier = s;
            break;
          }
        }
        if (!blockingSoldier) e.blockedBySoldierId = null;
      }
      if (!blockingSoldier) {
        for (let si = 0; si < soldiers.length; si++) {
          const s = soldiers[si];
          if (s.lane !== e.lane || s.hp <= 0) continue;
          if (Math.abs(e.y - s.y) <= 22 && SOLDIER_LOAD[si] < s.blockCap) {
            e.blockedBySoldierId = s.uid;
            SOLDIER_LOAD[si]++;
            blockingSoldier = s;
            break;
          }
        }
      }
    } else if (e.blockedBySoldierId !== null) {
      e.blockedBySoldierId = null;
    }

    if (blockingSoldier) {
      e.isMoving = false;
      blockingSoldier.outOfCombatTimer = 0;
      e.atkCooldown -= dt;
      if (e.atkCooldown <= 0) {
        e.atkCooldown = 1.05;
        e.attackAnimTimer = 0.36;
        const dmgMult = (zhenyueActive ? 0.7 : 1.0) * (1 - blockingSoldier.armor);
        blockingSoldier.hp -= Math.max(1, Math.round(e.atk * rage * dmgMult));
        blockingSoldier.hurtFlash = 0.14;
        if (blockingSoldier.thornsPct > 0 && e.hp > 0) {
          applyDamageToEnemy(
            state,
            e,
            Math.max(1, Math.round(blockingSoldier.atk * blockingSoldier.thornsPct)),
            'physical',
            L,
            false,
            false,
            1,
            0,
            true,
            'barracks',
          );
          if (e.hp <= 0) {
            state.enemies.splice(i, 1);
            continue;
          }
        }
      }
      continue;
    }

    // 校验英雄阻挡（城门前正面对决）
    if (!e.isFlying && heroCanBlock && e.lane === hero.lane) {
      if (!e.blockedByHero && e.y >= hero.y - 24 && e.y <= hero.y + 18 && currentHeroBlocked < heroBlockCap) {
        e.blockedByHero = true;
        currentHeroBlocked++;
      }
    } else {
      e.blockedByHero = false;
    }

    if (e.blockedByHero && heroCanBlock) {
      e.isMoving = false;
      e.atkCooldown -= dt;
      const slowAtk = sh7Active ? 1.28 : 1.0;
      if (e.atkCooldown <= 0) {
        e.atkCooldown = 1.05 * slowAtk;
        e.attackAnimTimer = 0.36;
        addImpactEffect(
          state,
          'melee_clash',
          (e.x + hero.x) * 0.5,
          (e.y + hero.y) * 0.5,
          16,
          PALETTE.coral,
          0.18,
        );
        applyDamageToHero(state, e.atk * rage, L, false);
      }
      continue;
    }

    // 向前推进冲向城门（驱动 4 拍行走序列帧循环 + 重步烟尘）
    let moveSlow = e.slowFactor;
    if (heroCanBlock && e.lane === hero.lane) {
      if (baihuSlow > moveSlow) moveSlow = baihuSlow;
      if (sh7Active && 0.22 > moveSlow) moveSlow = 0.22;
    }
    if (mg5Active) {
      const mdx = e.x - hero.x;
      const mdy = e.y - hero.y;
      if (mdx * mdx + mdy * mdy < 14400 && 0.3 > moveSlow) moveSlow = 0.3;
    }

    const effSpeed = e.speed * (1 - Math.min(0.75, moveSlow) / rage);
    const prevStep = Math.floor(e.walkPhase);
    e.isMoving = true;
    e.walkPhase += dt * (4.6 + effSpeed * 0.095);
    const nextStep = Math.floor(e.walkPhase);
    e.y += effSpeed * dt;
    e.x += (L.laneCenters[e.lane] - e.x) * Math.min(1, dt * 4);

    if (!e.isFlying && nextStep !== prevStep && state.particles.length < 105) {
      const heavy = e.archetype === 'brute' || e.isElite || e.isBoss;
      if (heavy || nextStep % 2 === 0) {
        addParticles(state, e.x, e.y + 13, PALETTE.canvas, heavy ? 2 : 1, heavy ? 34 : 18);
      }
    }

    // 抵达城门扣减城防生命
    if (e.y >= L.gateY - 6) {
      if (e.isBoss) {
        // Boss 驻留城门前持续挥击猛砸城门
        e.y = L.gateY - 6;
        e.isMoving = false;
        e.atkCooldown -= dt;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.25;
          e.attackAnimTimer = 0.42;
          damageCityGate(state, 18, 'boss', L, emitPhase);
        }
      } else {
        const gateDmg = e.isElite ? 12 : e.archetype === 'mini' ? 2 : 5;
        state.enemies.splice(i, 1);
        if (e.taunted) failTaunt(state);
        damageCityGate(state, gateDmg, getLeakKind(e), L, emitPhase);
      }
    }
  }
}

/** Kind of an enemy that got through, for the advice after a defeat (see match.ts). */
function getLeakKind(e: EnemyUnit): string {
  if (e.taunted) return 'taunted';
  if (e.isElite) return 'elite';
  if (e.isFlying) return 'flying';
  if (e.affixes.includes('phys_immune')) return 'phys_immune';
  if (e.affixes.includes('magic_immune')) return 'magic_immune';
  return e.archetype === 'runner' || e.affixes.includes('fast') ? 'fast' : 'normal';
}

function damageCityGate(
  state: RuntimeState,
  baseDmg: number,
  kind: string,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  const dmg = Math.max(
    1,
    Math.round(
      baseDmg *
        getMatchDifficulty(state).gateMult *
        getFrenzy(state.wave).atk *
        (hasOrdeal(state, 'fierce') ? 1.3 : 1),
    ),
  );
  state.gateLosses[kind] = (state.gateLosses[kind] || 0) + dmg;
  state.gateHp = Math.max(0, state.gateHp - dmg);
  if (state.challenge.active) {
    state.challenge.frontlineDanger = true;
    state.challenge.dangerAlerted = true;
  }
  state.shake = 0.22;
  sfx.play('gateHurt');
  haptics.pulse('medium');
  addFloater(state, L.W * 0.5, L.gateY - 8, `城门 -${dmg}`, PALETTE.hpDanger, 14);

  if (state.gateHp <= 0) {
    // No second chance in the daily match, whose scores are compared with friends
    if (!state.reviveUsed && !state.daily) {
      state.pickPanel = 'none';
      state.drag = null;
      state.selectedTowerSlot = null;
      state.battleModal = 'revive';
      state.modalGuard = 0.35;
    } else {
      concludeMatch(state, false, emitPhase);
    }
  }
}

export function reviveCityGateByAd(state: RuntimeState, L: LayoutMetrics): void {
  watchRewardAd(state, 'revive', () => {
    if (state.phase !== 'playing' || state.battleModal !== 'revive') return;
    state.reviveUsed = true;
    state.gateHp = Math.round(state.gateMaxHp * 0.55);
    state.hero.respawnTimer = 0;
    state.hero.hp = state.hero.maxHp;
    state.battleModal = 'none';
    for (const e of state.enemies) {
      e.y = Math.max(L.spawnY + 20, e.y - 120);
      e.stunTimer = 1.6;
    }
    addParticles(state, L.W * 0.5, L.gateY, PALETTE.gold, 28, 160);
    sfx.play('promote');
    showToast(state, '城门紧急加固完成，敌军已被震退！');
  });
}

/**
 * 供 game_studio_playtest 自动巡检调用的高智能战术自动驾驶（玩家手玩绝不触发）
 */
let autoStepTick = 0;
export function runAutoplayStep(state: RuntimeState, L: LayoutMetrics): void {
  if (state.phase !== 'playing') return;
  autoStepTick++;

  if (state.battleModal === 'promotion') {
    const promo = HEROES[state.hero.id].promotions[0];
    choosePromotion(state, promo.id);
    return;
  }
  if (state.battleModal === 'levelup') {
    if (state.currentCardChoices.length > 0) {
      chooseSkillCard(state, state.currentCardChoices[0]);
    }
    return;
  }
  if (state.battleModal === 'revive') {
    reviveCityGateByAd(state, L);
    return;
  }
  if (state.battleModal !== 'none') {
    state.battleModal = 'none';
    return;
  }

  // 1. 一键合成可锻造兵符神装
  const craftable = getCraftableEquips(state);
  if (craftable.length > 0) {
    craftEquipment(state, craftable[0], L);
    return;
  }

  // 2. 合并同款同星防御塔
  for (let i = 0; i < 12; i++) {
    const a = state.towers[i];
    if (!a || a.star >= 5) continue;
    for (let j = i + 1; j < 12; j++) {
      const b = state.towers[j];
      if (b && b.id === a.id && b.star === a.star) {
        // 优先合并到中间双道隔离列 (col 1 或 col 2)
        const colI = i % 4;
        const keepI = colI === 1 || colI === 2;
        if (keepI) mergeOrSwapTowers(state, j, i, L);
        else mergeOrSwapTowers(state, i, j, L);
        return;
      }
    }
  }

  if (state.loot.length > 0) collectLoot(state, state.loot[0].x, state.loot[0].y);
  const front = findFrontEnemy(state);
  if (front) focusEnemy(state, front);

  // 2.5 The wall: repair a weak gate, farm early, send letters while safe, crossbows once the board is full
  const gateRatio = state.gateHp / Math.max(1, state.gateMaxHp);
  const boardFull = state.towers.every((t) => t !== null);
  for (const id of ['wall', 'farm', 'bow', 'taunt'] as const) {
    const wanted =
      id === 'wall'
        ? gateRatio < 0.5
        : id === 'farm'
          ? state.wave <= 7
          : id === 'bow'
            ? boardFull
            : gateRatio > 0.7 && state.subPhase === 'prep' && !state.affairs.tauntNext;
    if (!wanted || getAffairBlock(state, id) || state.gold < getAffairCost(state, id)) continue;
    if (doAffair(state, id)) return;
  }

  // 3. 召唤新防御塔
  const hasEmpty = state.towers.some((t) => t === null);
  if (hasEmpty && state.gold >= getCurrentSummonCost(state)) {
    summonRandomTower(state, L, false);
    return;
  }

  // 4. 换道救火：将英雄调往离城门最近威胁所在车道
  if (!state.hero.inChallenge && state.enemies.length > 0) {
    let dangerLane = state.hero.lane;
    let maxY = -1;
    for (const e of state.enemies) {
      if (e.y > maxY) {
        maxY = e.y;
        dangerLane = e.lane;
      }
    }
    if (dangerLane !== state.hero.lane) {
      switchHeroLane(state, dangerLane, L);
      return;
    }
  }

  if (state.challenge.active && state.challenge.charge > 0 && state.challenge.charge < 0.5) {
    dodgeDuel(state);
  }

  // 5. 大招满且场上有敌群时释放大招
  if (
    state.hero.ultEnergy >= state.hero.ultMax &&
    (state.enemies.length >= 3 || state.challenge.active)
  ) {
    triggerHeroUltimate(state, L);
    return;
  }

  // 6. 备战期布好塔后提前开波赚赏金
  if (state.subPhase === 'prep' && state.prepTimer < 5.5) {
    beginWaveCombat(state, true, L);
    return;
  }

  // 7. 场面安全且金币充裕时开启挑战门刷神装材料
  if (
    autoStepTick % 7 === 0 &&
    state.wave >= 4 &&
    !state.challenge.active &&
    state.challenge.cooldownWaves === 0 &&
    state.enemies.length <= 4 &&
    state.gateHp >= state.gateMaxHp * 0.7
  ) {
    if (state.gold >= getDuelTicket(state, 'normal') + 25) startChallengeDuel(state);
  }
}
