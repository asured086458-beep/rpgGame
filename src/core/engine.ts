import { haptics } from '../audio/haptics';
import { sfx } from '../audio/sfx';
import { EQUIP_ORDER, EQUIP_SETS, EQUIPMENTS, MATERIAL_ORDER, MATERIALS } from '../config/equipments';
import { HEROES, SKILL_CARDS } from '../config/heroes';
import { PALETTE } from '../config/palette';
import { addWeeklyProgress, loadSaveData, persistSaveData, PETS, TALENTS } from '../config/progression';
import { getTowerStarMultiplier, TOWER_ORDER, TOWERS } from '../config/towers';
import { buildWaveDef, CHALLENGE_BOSSES, DIFFICULTIES, getFrenzy } from '../config/waves';
import {
  AffixId,
  DamageType,
  DifficultyDef,
  EquipId,
  GameRules,
  HeroId,
  MaterialId,
  PetId,
  PromotionDef,
  PromotionId,
  TowerId,
} from '../types';
import {
  addCorpse,
  addDamageNumber,
  addSkyBolt,
  HURT_FLASH_REST,
  HURT_FLASH_TIME,
  startUltFx,
  triggerHitStop,
  updateFeedback,
} from './feedback';
import { getGuidedTower, noteGuideAction, startGuide, updateGuide } from './guide';
import { LayoutMetrics } from './layout';
import { createSeed, random, randomItem, shuffled } from './rng';
import {
  EnemyUnit,
  HeroRuntime,
  ImpactEffect,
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

/**
 * Shows a rewarded ad and freezes the simulation until the host reports that it closed.
 * Hosts that return no promise (e.g. the studio preview) grant the reward synchronously.
 */
export function watchRewardAd(state: RuntimeState, slot: string, onReward: () => void): void {
  if (state.adStartedAt !== null) return;
  const winAny = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
  const gameObj = (winAny.GAME as Record<string, unknown> | undefined) || {};
  const fn = gameObj.watchRewardedAd as ((s: string, cb: () => void) => unknown) | undefined;
  if (typeof fn !== 'function') {
    showToast(state, '首发限免：奖励已直接发放！');
    onReward();
    return;
  }

  const startedAt = Date.now();
  state.adStartedAt = startedAt;
  const finish = () => {
    // Ignore a late close event of an ad that was already dismissed
    if (state.adStartedAt === startedAt) endRewardAd(state);
  };
  try {
    const pending = fn(slot, () => onReward()) as PromiseLike<unknown> | undefined;
    if (pending && typeof pending.then === 'function') pending.then(finish, finish);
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

export function showToast(state: RuntimeState, text: string): void {
  state.toastText = text;
  state.toastTimer = 2.2;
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
  if (state.floaters.length >= 36) {
    state.floaters.shift();
  }
  state.floaters.push({ x, y, text, color, size, outlined, age: 0, life: 0.9 });
}

export function addParticles(
  state: RuntimeState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 95,
): void {
  for (let i = 0; i < count; i++) {
    if (state.particles.length >= 120) break;
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: 2 + Math.random() * 2.8,
      color,
      age: 0,
      life: 0.26 + Math.random() * 0.3,
    });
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
  applyFreezeChance?: number;
  applyPoisonStacks?: number;
  applyStun?: number;
  applyVuln?: number;
  shieldBreak?: number;
  fromHero?: boolean;
  crit?: boolean;
}

function spawnProjectile(state: RuntimeState, opts: SpawnProjectileOpts): void {
  if (state.projectiles.length >= 96) return;
  const totalDist = Math.max(12, Math.hypot(opts.tx - opts.x, opts.ty - opts.y));
  const angle = Math.atan2(opts.ty - opts.y, opts.tx - opts.x);
  state.projectiles.push({
    x: opts.x,
    y: opts.y,
    groundX: opts.x,
    groundY: opts.y,
    startX: opts.x,
    startY: opts.y,
    tx: opts.tx,
    ty: opts.ty,
    targetUid: opts.targetUid,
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
    chainBounces: opts.chainBounces || 0,
    applyFreezeChance: opts.applyFreezeChance || 0,
    applyPoisonStacks: opts.applyPoisonStacks || 0,
    applyStun: opts.applyStun || 0,
    applyVuln: opts.applyVuln || 0,
    shieldBreak: opts.shieldBreak || 1,
    fromHero: !!opts.fromHero,
    crit: !!opts.crit,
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
    refineLevel: 0,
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
    effects: [],
    arcs: [],
    ultFx: [],
    ultFxRest: 0,
    particles: [],
    floaters: [],
    damageNumbers: [],
    corpses: [],

    cardStacks: {},
    pendingLevelUps: 0,
    pendingPromotion: false,
    currentCardChoices: [],
    rerollAdUsedThisModal: false,
    materials: { xuantie: 0, chitong: 0, longlin: 0, fengyu: 0 },
    craftedEquips: [],
    challenge: {
      unlocked: false,
      active: false,
      tierIndex: 0,
      bossHp: 600,
      bossMaxHp: 600,
      bossAtkCooldown: 1.0,
      timer: 0,
      cooldownWaves: 0,
      bossHurtFlash: 0,
      lastResultNote: '第3波开启试炼秘境',
    },
    drag: null,

    kills: 0,
    challengesWon: 0,
    settlement: null,
    toastText: '',
    toastTimer: 0,
  };
}

export function getTalentLevel(state: RuntimeState, talentId: string): number {
  return state.save.talents[talentId] || 0;
}

export function getCardStack(state: RuntimeState, cardId: string): number {
  return state.cardStacks[cardId] || 0;
}

export function hasEquip(state: RuntimeState, equipId: EquipId): boolean {
  return state.craftedEquips.includes(equipId);
}

export function hasEquipSet(state: RuntimeState, setId: 'zhenyue' | 'longfeng'): boolean {
  const pieces = EQUIP_SETS[setId].pieces;
  return hasEquip(state, pieces[0]) && hasEquip(state, pieces[1]);
}

export function getCodexBonus(state: RuntimeState) {
  const c = new Set(state.save.equipCodex);
  return {
    heroHpPct: c.has('xuantie_armor') ? 0.04 : 0,
    gateFlat: c.has('lieshi_shield') ? 4 : 0,
    towerSpdPct: c.has('chitong_crossbow') ? 0.02 : 0,
    ultDmgPct: c.has('jinglei_seal') ? 0.04 : 0,
    heroAtkPct: c.has('longlin_blade') ? 0.03 : 0,
    bossDmgPct: c.has('fengyu_boots') ? 0.03 : 0,
  };
}

export function getCurrentSummonCost(state: RuntimeState): number {
  return state.rules.summonCost + state.summonCount * state.rules.summonCostStep;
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
  return HEROES[state.hero.id].promotions.find((p) => p.id === state.hero.promotion);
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
  const petLv = state.save.petLevels[state.petId] || 1;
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
  state.rng = seed >>> 0;
  state.stepDebt = 0;
  const heroId = state.trialHeroId || state.save.selectedHero || 'shield';
  const codex = getCodexBonus(state);

  state.phase = 'playing';
  state.titleModal = 'none';
  state.battleModal = 'none';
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
  state.refineLevel = 0;
  state.laneShortage = getLaneShortage(L);
  state.gateMaxHp = state.rules.gateMaxHp + getTalentLevel(state, 't_gate') * 12 + codex.gateFlat;
  state.gateHp = state.gateMaxHp;
  state.reviveUsed = false;
  state.rerollCount = 0;

  state.hero = createInitialHero(heroId, L);
  state.petId = state.save.selectedPet || 'qilin';
  state.towers = new Array(12).fill(null);
  state.soldiers = [];
  state.enemies = [];
  state.spawnQueue = [];
  state.spawnClock = 0;
  state.projectiles = [];
  state.effects = [];
  state.arcs = [];
  state.ultFx = [];
  state.ultFxRest = 0;
  state.particles = [];
  state.floaters = [];
  state.damageNumbers = [];
  state.corpses = [];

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

  const boss0 = CHALLENGE_BOSSES[0];
  state.challenge = {
    unlocked: false,
    active: false,
    tierIndex: 0,
    bossHp: boss0.hp,
    bossMaxHp: boss0.hp,
    bossAtkCooldown: 1.1,
    timer: 0,
    cooldownWaves: 0,
    bossHurtFlash: 0,
    lastResultNote: '第3波开启试炼秘境',
  };
  state.drag = null;
  state.kills = 0;
  state.challengesWon = 0;
  state.settlement = null;

  recalcHeroStats(state, 1);
  startGuide(state);
  state.toastTimer = 0;
  // The tutorial has its own instructions
  if (!state.guide) {
    showToast(
      state,
      state.endlessMode
        ? '无尽冲榜开启：坚守更多波次！'
        : `守卫蜀道 · 难${state.save.selectedDiff}：召唤合成防御塔，拖动英雄换道堵漏！`,
    );
  }
  if (emitPhase) emitPhase();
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
  if (!free) {
    state.gold -= cost;
    state.summonCount += 1;
  }

  // 优先选中间双道隔离列空位，体验更友好
  const middle = emptyIndices.filter((i) => i % 4 === 1 || i % 4 === 2);
  const slotIndex = randomItem(state, middle.length > 0 ? middle : emptyIndices);
  const guidedTower = getGuidedTower(state);
  const towerId = guidedTower || randomItem(state, TOWER_ORDER);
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

/** Damage bonus of all towers and soldiers per refinement. */
export const REFINE_BONUS = 0.06;

/** Earlier gold is better spent on towers, so the offer would only mislead new players. */
const REFINE_FROM_WAVE = 6;

/** Refining is the use for spare gold late in a match, when another tower costs too much. */
export function canRefine(state: RuntimeState): boolean {
  return state.wave >= REFINE_FROM_WAVE && state.towers.some((t) => t !== null);
}

export function getRefineCost(state: RuntimeState): number {
  return 60 + state.refineLevel * 30;
}

export function refineTowers(state: RuntimeState, L: LayoutMetrics): boolean {
  if (!canRefine(state) || state.refineGuard > 0) return false;
  const cost = getRefineCost(state);
  if (state.gold < cost) {
    showToast(state, `军饷不足（需 ${cost} 金）`);
    return false;
  }
  state.gold -= cost;
  state.refineLevel += 1;
  for (const slot of L.towerSlots) addParticles(state, slot.cx, slot.cy, PALETTE.gold, 4, 80);
  showToast(state, `全军精锻 ${state.refineLevel} 级：塔与卫兵伤害 +${Math.round(state.refineLevel * REFINE_BONUS * 100)}%`);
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
    reassignBarracksSoldiers(state, fromIdx, toIdx, L);
    sfx.play('tap');
    return true;
  }

  if (dst.id === src.id && dst.star === src.star && dst.star < 5) {
    dst.star += 1;
    dst.investedGold += src.investedGold;
    dst.cooldown = Math.min(dst.cooldown, 0.2);
    state.towers[fromIdx] = null;
    // 清理旧兵营卫兵，让高星兵营立即补刷精锐
    state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== fromIdx);

    const slot = L.towerSlots[toIdx];
    if (slot) {
      addParticles(state, slot.cx, slot.cy, PALETTE.gold, 18, 120);
      addFloater(
        state,
        slot.cx,
        slot.cy - 20,
        dst.star === 3 ? `3★特效解锁！` : `升至 ${dst.star}★！`,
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
  state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== slotIdx);
  const slot = L.towerSlots[slotIdx];
  if (slot) {
    addFloater(state, slot.cx, slot.cy, `回收 +${refund}金`, PALETTE.goldDark, 13);
  }
  sfx.play('tap');
  return true;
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
    if (hasEquip(state, eqId)) return false;
    const recipe = EQUIPMENTS[eqId].recipe;
    return (Object.keys(recipe) as MaterialId[]).every(
      (mat) => state.materials[mat] >= (recipe[mat] || 0),
    );
  });
}

export function craftEquipment(state: RuntimeState, equipId: EquipId, L: LayoutMetrics): boolean {
  if (hasEquip(state, equipId)) return false;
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
  return true;
}

export function startChallengeDuel(state: RuntimeState): boolean {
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
  const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
  if (state.gold < boss.ticketCost) {
    showToast(state, `门票不足（需 ${boss.ticketCost} 金）`);
    return false;
  }

  state.gold -= boss.ticketCost;
  const diff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
  state.challenge.active = true;
  state.challenge.bossMaxHp = Math.round(boss.hp * (0.85 + diff.hpMult * 0.2));
  state.challenge.bossHp = state.challenge.bossMaxHp;
  state.challenge.bossAtkCooldown = 1.1;
  state.challenge.timer = boss.timeLimit;
  state.challenge.bossHurtFlash = 0;

  state.hero.inChallenge = true;
  for (const e of state.enemies) {
    e.blockedByHero = false;
  }
  sfx.play('drum');
  showToast(state, `进入挑战门单挑【${boss.name}】！正面三路靠防御塔暂守！`);
  return true;
}

export function retreatFromChallenge(state: RuntimeState): void {
  if (!state.challenge.active) return;
  state.challenge.active = false;
  state.challenge.cooldownWaves = 1;
  state.challenge.lastResultNote = '已撤回守城（门票不退）';
  state.hero.inChallenge = false;
  sfx.play('tap');
  showToast(state, '英雄已撤回正面城门驻守！');
}

/** Difficulty of the running match; endless never uses the easiest one. */
export function getMatchDifficulty(state: RuntimeState): DifficultyDef {
  const level = state.endlessMode ? Math.max(2, state.save.selectedDiff) : state.save.selectedDiff;
  return DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, level - 1))];
}

export function beginWaveCombat(state: RuntimeState, early = false, L?: LayoutMetrics): void {
  if (state.subPhase === 'combat') return;
  if (early && state.prepTimer > 0.4) {
    const bonus = Math.max(4, Math.round(state.prepTimer * 2.5));
    state.gold += bonus;
    if (L) {
      addFloater(state, L.W * 0.5, L.battleTop + 18, `提前开波 +${bonus}金`, PALETTE.goldDark, 14);
    }
  }
  state.subPhase = 'combat';
  state.prepTimer = 0;

  const diff = getMatchDifficulty(state);
  const waveDef = buildWaveDef(state.wave, diff.level);
  const frenzy = getFrenzy(state.wave);
  const hpMult =
    (1 + (state.wave - 1) * diff.hpGrowth) * diff.hpMult * frenzy.hp * state.rules.enemyHpScale;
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
        atkMult: (1 + (state.wave - 1) * 0.08) * diff.atkMult * frenzy.atk,
        speedMult: g.speedMult * diff.speedMult * frenzy.speed * state.rules.enemySpeedScale,
      });
      delayCursor += g.archetype === 'boss' ? 1.4 : g.archetype === 'elite' ? 1.15 : 0.72;
    }
  }

  state.spawnQueue = queue;
  state.spawnClock = 0;
  if (state.wave >= 3) {
    state.challenge.unlocked = true;
  }
  sfx.play('drum');
}

function getUltDamage(state: RuntimeState): number {
  const bonus = 1 + getCodexBonus(state).ultDmgPct + (hasEquip(state, 'jinglei_seal') ? 0.28 : 0);
  return Math.round(state.hero.atk * HEROES[state.hero.id].ultPower * bonus);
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

  const ultDmg = getUltDamage(state);

  if (hero.id === 'shield') {
    const shieldGain = Math.round(hero.maxHp * 0.45 * (1 + getCardStack(state, 'sh_4') * 0.3));
    hero.shield = Math.max(hero.shield, shieldGain);
    const gateHeal = 6 + getCardStack(state, 'sh_4') * 10;
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);

    if (hero.inChallenge && state.challenge.active) {
      damageChallengeBoss(state, ultDmg, L);
    }
    for (const e of state.enemies) {
      applyDamageToEnemy(state, e, ultDmg, 'physical', L, true);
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
    if (hero.inChallenge && state.challenge.active) {
      damageChallengeBoss(state, Math.round(ultDmg * arrows * 0.36), L);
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
        speed: 440 + (i % 4) * 35,
        damage: ultDmg,
        damageType: 'physical',
        splashRadius: 28,
        color: hero.promotion === 'duying' ? PALETTE.poisonMoss : PALETTE.coral,
        kind: hero.promotion === 'duying' ? 'venom_dagger' : 'arrow',
        star: 3,
        applyPoisonStacks: hero.promotion === 'duying' ? 2 : 0,
        applyVuln: 0.3,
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
    state.materials[common] += 1;
    state.materials[rare] += 1;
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
    boss: { hp: 220, atk: 44, speed: 21, gold: 60, exp: 160 },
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
    stunTimer: 0,
    poisonStacks: 0,
    poisonTimer: 0,
    vulnTimer: 0,
    vulnBonus: 0,
    hurtFlash: HURT_FLASH_REST,
    wobble: Math.random() * 6.28,
    walkPhase: Math.random() * 4,
    isMoving: true,
    attackAnimTimer: 0,
    blockedByHero: false,
    blockedBySoldierId: null,
    rewardGold: b.gold,
    rewardExp: b.exp + Math.floor(state.wave * 1.4),
  });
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

function applyDamageToEnemy(
  state: RuntimeState,
  enemy: EnemyUnit,
  rawDmg: number,
  damageType: DamageType,
  L: LayoutMetrics,
  fromHero = false,
  crit = false,
  shieldBreak = 1,
): void {
  if (enemy.hp <= 0) return;
  let dmg = rawDmg;
  const resisted =
    (damageType === 'physical' && enemy.affixes.includes('phys_immune')) ||
    (damageType === 'magic' && enemy.affixes.includes('magic_immune'));

  // 词缀物免/魔免判定
  if (damageType === 'physical' && enemy.affixes.includes('phys_immune')) {
    const pierce = fromHero && state.hero.id === 'ranger' && getCardStack(state, 'rg_6') > 0 ? 0.5 : 0.2;
    dmg *= pierce;
  } else if (damageType === 'magic' && enemy.affixes.includes('magic_immune')) {
    const pierce = getCardStack(state, 'mg_7') > 0 ? 0.55 : 0.2;
    dmg *= pierce;
  }

  // 精英/首领与飞行加成
  const codex = getCodexBonus(state);
  if (enemy.isElite) {
    dmg *=
      1 +
      codex.bossDmgPct +
      getCardStack(state, 'cm_6') * 0.26 +
      (hasEquip(state, 'fengyu_boots') ? 0.22 : 0) +
      (getCardStack(state, 'rg_8') > 0 ? 0.28 : 0);
  }
  if (enemy.isFlying && getCardStack(state, 'rg_8') > 0) {
    dmg *= 1.28;
  }
  if (fromHero && state.hero.id === 'ranger' && enemy.isFlying) {
    dmg *= 1.3;
  }
  if (state.hero.promotion === 'bingpo' && enemy.freezeTimer > 0) {
    dmg *= 1.45;
  }

  // 白虎神兽同道易伤 + 目标易伤状态 + 毒伤增伤
  if (!state.hero.inChallenge && state.hero.respawnTimer <= 0 && state.petId === 'baihu' && enemy.lane === state.hero.lane) {
    const lv = state.save.petLevels.baihu || 1;
    dmg *= 1 + 0.1 + (lv - 1) * 0.03;
  }
  if (enemy.vulnTimer > 0) {
    dmg *= 1 + enemy.vulnBonus;
  }
  if (enemy.poisonStacks > 0) {
    dmg *= 1 + enemy.poisonStacks * 0.03;
  }

  // 龙凤两件套额外无视免疫真火伤害
  if (fromHero && hasEquipSet(state, 'longfeng')) {
    dmg += rawDmg * 0.18;
  }

  dmg = Math.max(1, Math.round(dmg));
  const headY = enemy.y - (enemy.isBoss ? 34 : enemy.isElite ? 26 : 18);
  addDamageNumber(state, enemy.uid, enemy.x, headY, dmg, { crit, fromHero, resisted });
  if (crit) sfx.play('crit');

  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, dmg * shieldBreak);
    enemy.shield -= absorbed;
    dmg -= absorbed / shieldBreak;
  }
  if (dmg > 0) {
    enemy.hp -= dmg;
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

  if (fromHero) earnUltEnergy(state, 4.2);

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
    state.materials[cMat] += 1;
    state.materials[rMat] += 1;
    addFloater(
      state,
      enemy.x,
      enemy.y - 10,
      `掉落 ${MATERIALS[cMat].name}·${MATERIALS[rMat].name}`,
      PALETTE.coralDark,
      12,
    );
  } else if (enemy.archetype !== 'mini' && random(state) < 0.095) {
    const mat = randomItem(state, random(state) < 0.22 ? RARE_MATERIALS : COMMON_MATERIALS);
    state.materials[mat] += 1;
    addFloater(state, enemy.x, enemy.y - 8, `+${MATERIALS[mat].name}`, MATERIALS[mat].color, 11);
  }

  // 3★毒鼎尸爆传毒
  if (enemy.poisonStacks > 0) {
    const has3StarPoison = state.towers.some((t) => t && t.id === 'poison' && t.star >= 3);
    if (has3StarPoison) {
      for (const other of state.enemies) {
        if (other.uid !== enemy.uid && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 72) {
          other.poisonStacks = Math.min(6, other.poisonStacks + 2);
          other.poisonTimer = 4.0;
        }
      }
    }
  }

  // 分裂词缀
  if (enemy.affixes.includes('split') && enemy.archetype !== 'mini' && state.enemies.length < 66) {
    for (let s = 0; s < 2; s++) {
      state.enemies.push({
        uid: allocUid(),
        archetype: 'mini',
        lane: enemy.lane,
        x: enemy.x + (s === 0 ? -9 : 9),
        y: Math.max(L.spawnY, enemy.y - 6),
        hp: Math.max(18, Math.round(enemy.maxHp * 0.28)),
        maxHp: Math.max(18, Math.round(enemy.maxHp * 0.28)),
        shield: 0,
        maxShield: 0,
        atk: Math.max(6, Math.round(enemy.atk * 0.5)),
        speed: enemy.speed * 1.22,
        isFlying: false,
        isElite: false,
        isBoss: false,
        affixes: [],
        atkCooldown: 0.6,
        healCooldown: 9,
        slowTimer: 0,
        slowFactor: 0,
        freezeTimer: 0,
        stunTimer: 0,
        poisonStacks: 0,
        poisonTimer: 0,
        vulnTimer: 0,
        vulnBonus: 0,
        hurtFlash: HURT_FLASH_REST,
        wobble: Math.random() * 6,
        walkPhase: Math.random() * 4,
        isMoving: true,
        attackAnimTimer: 0,
        blockedByHero: false,
        blockedBySoldierId: null,
        rewardGold: 2,
        rewardExp: 4,
      });
    }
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
  const trialMult =
    1 +
    getTalentLevel(state, 't_trial') * 0.12 +
    getCardStack(state, 'cm_6') * 0.26 +
    (hasEquip(state, 'fengyu_boots') ? 0.22 : 0);
  const dmg = Math.max(1, Math.round(rawDmg * trialMult));
  state.challenge.bossHp -= dmg;
  state.challenge.bossHurtFlash = HURT_FLASH_TIME;
  const box = L.challengeBox;
  addDamageNumber(state, DUEL_BOSS_UID, box.x + box.w - 48, box.y + 32, dmg, { crit, fromHero: true });
  if (crit) sfx.play('crit');
  earnUltEnergy(state, 5);

  if (state.challenge.bossHp <= 0) {
    const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
    state.challenge.active = false;
    state.challenge.cooldownWaves = 2;
    state.challenge.tierIndex = Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex + 1);
    state.hero.inChallenge = false;
    state.challengesWon += 1;

    let bonusGold = boss.rewardGold;
    if (getCardStack(state, 'rg_5') > 0) bonusGold += 20;
    state.gold += bonusGold;
    grantHeroExp(state, boss.rewardExp);

    const droppedNames: string[] = [];
    for (let i = 0; i < boss.rareDrops; i++) {
      const m: MaterialId =
        i === 0
          ? 'longlin'
          : i === 1
            ? 'fengyu'
            : randomItem(state, MATERIAL_ORDER);
      state.materials[m] += 1;
      droppedNames.push(MATERIALS[m].name);
    }

    state.save.merit += boss.soulReward;
    addWeeklyProgress(state.save, 'duel');
    persistSaveData(state.save);

    state.challenge.lastResultNote = `斩杀${boss.name}！获 ${droppedNames.join('·')}`;
    addParticles(
      state,
      L.challengeBox.x + L.challengeBox.w * 0.5,
      L.challengeBox.y + 40,
      PALETTE.gold,
      24,
      140,
    );
    celebrateBossKill(state);
    sfx.play('promote');
    showToast(
      state,
      `试炼大捷！爆出 ${droppedNames.join('+')}、+${bonusGold}金、+${boss.soulReward}功勋！`,
    );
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

  // 波末城门修复（裂石盾 + 玄龟神兽）
  let gateHeal = hasEquip(state, 'lieshi_shield') ? 6 : 0;
  if (state.petId === 'xuanwu') {
    gateHeal += 3 + (state.save.petLevels.xuanwu || 1);
  }
  if (gateHeal > 0) {
    state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);
  }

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

  addFloater(
    state,
    L.W * 0.5,
    L.gateY - 18,
    `第${state.wave}波肃清！赏金+${waveGold} 利息+${interest}`,
    PALETTE.goldDark,
    13,
  );
  state.wave += 1;
  state.subPhase = 'prep';
  state.prepTimer = state.rules.prepSeconds;
}

function computeMatchMerit(state: RuntimeState, wavesCleared: number, won: boolean): number {
  const diff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
  return Math.round((wavesCleared * 6 + (won ? 45 : 0) + state.challengesWon * 14) * diff.rewardMult);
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
  state.drag = null;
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
  state.drag = null;
  state.restartGuard = 0.55;
  state.trialHeroId = null;

  const wavesCleared = won ? state.wave : Math.max(0, state.wave - 1);
  const rawMerit = Math.max(12, computeMatchMerit(state, wavesCleared, won));

  state.save.merit += rawMerit;
  if (won && !state.endlessMode) {
    addWeeklyProgress(state.save, 'win');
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
    wavesCleared,
    difficulty: state.save.selectedDiff,
    endless: state.endlessMode,
    meritEarned: rawMerit,
    doubled: false,
    kills: state.kills,
    equipsCrafted: state.craftedEquips.length,
    challengesWon: state.challengesWon,
  };

  sfx.play(won ? 'win' : 'lose');
  if (emitPhase) emitPhase();
}

/**
 * Combat always advances in steps of this length. A slow phone or double speed only runs more
 * steps per frame, so nobody shoots less or meets faster enemies because of the frame rate.
 */
export const SIM_STEP = 1 / 60;

/** Opens the promotion or card window that is due; it waits while the player drags something. */
function openPendingChoice(state: RuntimeState): void {
  if (state.battleModal !== 'none' || state.drag) return;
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
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.age += rawDt;
    if (p.age >= p.life) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * rawDt;
    p.y += p.vy * rawDt;
    p.vx *= Math.exp(-rawDt * 4);
    p.vy *= Math.exp(-rawDt * 4);
  }
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const f = state.floaters[i];
    f.age += rawDt;
    f.y -= 32 * rawDt;
    if (f.age >= f.life) state.floaters.splice(i, 1);
  }
  for (let i = state.arcs.length - 1; i >= 0; i--) {
    state.arcs[i].age += rawDt;
    if (state.arcs[i].age >= state.arcs[i].life) state.arcs.splice(i, 1);
  }
  for (let i = state.effects.length - 1; i >= 0; i--) {
    state.effects[i].age += rawDt;
    if (state.effects[i].age >= state.effects[i].life) state.effects.splice(i, 1);
  }
  updateFeedback(state, rawDt);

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

  // 1. 波次备战与刷怪队列
  if (state.subPhase === 'prep') {
    if (!holdPrep) state.prepTimer -= dt;
    if (state.prepTimer <= 0) {
      beginWaveCombat(state, false, L);
    }
  } else {
    const calm = getWaveRage(state) === 1;
    state.spawnClock += dt;
    if (calm && getWaveRage(state) > 1 && state.enemies.length > 0) {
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

  // 4. 更新飞行弹道
  updateProjectiles(state, dt, L);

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
    regenPct += 0.025 + ((state.save.petLevels.xuanwu || 1) - 1) * 0.007;
  }
  if (regenPct > 0 && hero.hp < hero.maxHp) {
    hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * regenPct * dt);
  }
  // The blood oath follows the current life, not the life at the last level-up
  if (getCardStack(state, 'sh_9') > 0) hero.atk = computeHeroAtk(state);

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
    const ch = state.challenge;
    if (ch.bossHurtFlash > 0) ch.bossHurtFlash = Math.max(0, ch.bossHurtFlash - dt);
    ch.timer -= dt;

    hero.atkCooldown -= dt;
    if (hero.atkCooldown <= 0) {
      hero.atkCooldown = getHeroAttackInterval(state);
      hero.recoil = 1;
      hero.shotCount += 1;
      let dmg = hero.atk;
      const crit =
        HEROES[hero.id].critRate +
        (hero.promotion === 'zhuifeng' ? 0.25 : 0) +
        getCardStack(state, 'rg_2') * 0.16 +
        (hasEquip(state, 'longlin_blade') ? 0.18 : 0);
      const isCrit = random(state) < crit;
      if (isCrit) {
        dmg *= 1.75 + (hero.promotion === 'zhuifeng' ? 0.55 : 0) + getCardStack(state, 'rg_2') * 0.35;
      }
      if (hero.id === 'ranger') {
        const shots = (hero.promotion === 'zhuifeng' ? 3 : 2) + getCardStack(state, 'rg_3');
        dmg *= shots * 0.62;
      }
      damageChallengeBoss(state, dmg, L, isCrit);
      if (hero.promotion === 'mingwang') {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.03);
      }
      sfx.play('hit');
    }

    if (ch.active) {
      const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, ch.tierIndex)];
      ch.bossAtkCooldown -= dt;
      if (ch.bossAtkCooldown <= 0) {
        ch.bossAtkCooldown = 1.15;
        applyDamageToHero(state, boss.atk, L, true);
      }
    }

    if (ch.active && ch.timer <= 0) {
      ch.active = false;
      ch.cooldownWaves = 1;
      ch.lastResultNote = '试炼超时未破，已退回守城';
      hero.inChallenge = false;
      showToast(state, '挑战门20秒时间到，英雄退回正面城门！');
    }
    return;
  }

  // 正面三路英雄自动攻击
  hero.atkCooldown -= dt;
  if (hero.atkCooldown > 0 || state.enemies.length === 0) return;

  const def = HEROES[hero.id];

  // 寻找射程内最优目标（同车道优先，精英/靠近城门优先）
  let bestTarget: EnemyUnit | null = null;
  let bestScore = -1e9;
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (hero.id === 'shield' && hero.promotion !== 'liedi' && e.lane !== hero.lane) continue;
    const dist = Math.hypot(e.x - hero.x, e.y - hero.y);
    const maxR = hero.promotion === 'liedi' ? 148 : def.range;
    if (dist > maxR) continue;
    const laneBonus = e.lane === hero.lane ? 140 : 0;
    const eliteBonus = hero.id === 'ranger' && (e.isElite || e.isFlying) ? 180 : 0;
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

  const critRate =
    def.critRate +
    (hero.promotion === 'zhuifeng' ? 0.25 : 0) +
    getCardStack(state, 'rg_2') * 0.16 +
    (hasEquip(state, 'longlin_blade') ? 0.18 : 0);
  const critMult =
    1.75 + (hero.promotion === 'zhuifeng' ? 0.55 : 0) + getCardStack(state, 'rg_2') * 0.35;

  if (hero.id === 'shield') {
    const radius =
      (hero.promotion === 'liedi' ? 120 : 76) * (1 + getCardStack(state, 'sh_3') * 0.4);
    const baseDmg = hero.atk * (1 + getCardStack(state, 'sh_3') * 0.25);
    const isCrit = random(state) < critRate;
    const finalDmg = Math.round(baseDmg * (isCrit ? critMult : 1));
    const stun = hero.promotion === 'liedi' && hero.shotCount % 4 === 0 ? 0.6 : 0;

    let hitCnt = 0;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - hero.x, e.y - hero.y) <= radius) {
        applyDamageToEnemy(state, e, finalDmg, 'physical', L, true, isCrit);
        if (stun > 0) e.stunTimer = Math.max(e.stunTimer, stun);
        if (getCardStack(state, 'sh_6') > 0) {
          e.vulnTimer = Math.max(e.vulnTimer, 4.0);
          e.vulnBonus = Math.max(e.vulnBonus, 0.2);
        }
        hitCnt++;
        if (hero.promotion === null && hitCnt >= 4) break;
      }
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
    const arrowCount = (hero.promotion === 'zhuifeng' ? 3 : 2) + getCardStack(state, 'rg_3');
    const isCrit = random(state) < critRate;
    const perDmg = Math.round(hero.atk * 0.65 * (isCrit ? critMult : 1));
    const pierce =
      (getCardStack(state, 'rg_7') > 0 ? 1 : 0) +
      (hero.promotion === 'zhuifeng' && isCrit ? 1 : 0);
    const poisonAdd =
      (hero.promotion === 'duying' ? 2 : 0) + getCardStack(state, 'rg_6');
    const projKind: ProjectileKind = hero.promotion === 'duying' ? 'venom_dagger' : 'arrow';

    for (let a = 0; a < arrowCount; a++) {
      spawnProjectile(state, {
        x: hero.x + (a - (arrowCount - 1) * 0.5) * 10,
        y: hero.y - 12,
        tx: bestTarget.x,
        ty: bestTarget.y,
        targetUid: bestTarget.uid,
        speed: 460,
        damage: perDmg,
        damageType: 'physical',
        splashRadius: 0,
        color: hero.promotion === 'duying' ? PALETTE.poisonMoss : isCrit ? PALETTE.gold : PALETTE.coral,
        kind: projKind,
        star: isCrit || hero.promotion ? 3 : 2,
        pierceLeft: pierce,
        applyPoisonStacks: poisonAdd,
        fromHero: true,
        crit: isCrit,
      });
    }
    sfx.play('shoot');
    return;
  }

  // 玄雷方士普攻：雷法真人射出金雷八卦珠触发闪电链；冰魄术士射出青玉冰晶梭；常态发射朱砂灵符球
  const isStarBlast = getCardStack(state, 'mg_9') > 0 && hero.shotCount % 4 === 0;
  const isCrit = random(state) < critRate;
  const spellDmg = Math.round(
    hero.atk *
      (1 + getCardStack(state, 'mg_1') * 0.22) *
      (hasEquip(state, 'jinglei_seal') ? 1.28 : 1) *
      (isStarBlast ? 2.0 : 1) *
      (isCrit ? critMult : 1),
  );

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
      applyVuln: 0.25,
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
      applyFreezeChance: hero.promotion === 'bingpo' ? 0.08 : 0,
      applyVuln: getCardStack(state, 'mg_4') > 0 ? 0.22 : 0,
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
  if (hero.shield > 0) {
    const abs = Math.min(hero.shield, dmg);
    hero.shield -= abs;
    dmg -= abs;
  }
  hero.hp -= dmg;
  hero.hurtFlash = 0.14;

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
      for (const e of state.enemies) {
        // The shockwave of 不动明王 crosses into the other lanes
        const inReach = hero.promotion === 'mingwang' || e.lane === hero.lane;
        if (inReach && Math.abs(e.y - hero.y) < 70) {
          applyDamageToEnemy(state, e, reflectDmg, 'true', L, true);
        }
      }
    }
  }

  if (hero.hp <= 0) {
    if (inChallenge && state.challenge.active) {
      // 挑战门内重伤不死，保底剩 15% 血弹回城门
      hero.hp = Math.max(1, Math.round(hero.maxHp * 0.15));
      hero.inChallenge = false;
      state.challenge.active = false;
      state.challenge.cooldownWaves = 1;
      state.challenge.lastResultNote = '英雄受创退回城门';
      showToast(state, '挑战受挫，英雄已撤回正面城门！');
      return;
    }

    hero.hp = 0;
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
    applyDamageToEnemy(state, curr, Math.round(damage * Math.pow(0.88, b)), 'magic', L, fromHero, crit);

    px = curr.x;
    py = curr.y;
    let nextBest: EnemyUnit | null = null;
    let bestD = 125;
    for (const cand of state.enemies) {
      if (cand.hp <= 0 || visited.has(cand.uid)) continue;
      const d = Math.hypot(cand.x - px, cand.y - py);
      if (d < bestD) {
        bestD = d;
        nextBest = cand;
      }
    }
    curr = nextBest;
  }
  sfx.play('thunder');
}

function updateTowersAndSoldiers(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  const codex = getCodexBonus(state);
  const physTalent = 1 + getTalentLevel(state, 't_phys') * 0.08;
  const magicTalent = 1 + getTalentLevel(state, 't_magic') * 0.08;
  const barracksTalent = 1 + getTalentLevel(state, 't_barracks') * 0.12;
  const globalDmgMult =
    (1 + getCardStack(state, 'cm_1') * 0.2) *
    (1 + getCardStack(state, 'tm_atk') * 0.12) *
    (1 + state.refineLevel * REFINE_BONUS) *
    (1 + HEROES[state.hero.id].towerBonus + (getPromotion(state)?.towerBonus || 0));
  const globalSpdBonus =
    codex.towerSpdPct +
    getCardStack(state, 'cm_2') * 0.16 +
    getCardStack(state, 'tm_spd') * 0.11 +
    (hasEquip(state, 'chitong_crossbow') ? 0.18 : 0);

  for (let i = 0; i < 12; i++) {
    const t = state.towers[i];
    if (!t) continue;
    if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 4);
    if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
    const slot = L.towerSlots[i];
    if (!slot) continue;
    const def = TOWERS[t.id];

    let spdMult = 1 + globalSpdBonus;
    if (
      (t.id === 'ice' || t.id === 'thunder' || t.id === 'poison') &&
      getCardStack(state, 'mg_8') > 0
    ) {
      spdMult += getCardStack(state, 'mg_8') * 0.2;
    }
    if (
      state.petId === 'qilin' &&
      !state.hero.inChallenge &&
      slot.coveredLanes.includes(state.hero.lane)
    ) {
      const lv = state.save.petLevels.qilin || 1;
      spdMult += 0.12 + (lv - 1) * 0.035;
    }

    t.cooldown -= dt * spdMult;
    if (t.cooldown > 0) continue;

    // 兵营独立派遣卫兵：从营帐大门生成，迈步跑入相邻车道驻防点
    if (t.id === 'barracks') {
      t.cooldown = def.atkInterval;
      const owned = state.soldiers.filter((s) => s.towerSlotIndex === i);
      if (owned.length < 2) {
        let chosenLane = slot.coveredLanes[owned.length % slot.coveredLanes.length];
        if (slot.coveredLanes.length > 1) {
          const c0 = state.enemies.filter((e) => e.lane === slot.coveredLanes[0]).length;
          const c1 = state.enemies.filter((e) => e.lane === slot.coveredLanes[1]).length;
          chosenLane = c1 > c0 ? slot.coveredLanes[1] : slot.coveredLanes[0];
        }
        const starMult = getTowerStarMultiplier(t.star);
        const elite = t.star >= 3;
        const maxHp = Math.round(
          135 *
            starMult *
            barracksTalent *
            (elite ? 1.45 : 1) *
            (1 + getCardStack(state, 'cm_5') * 0.3),
        );
        const atk = Math.round(def.baseAtk * starMult * barracksTalent * (elite ? 1.45 : 1) * globalDmgMult);
        const homeX = L.laneCenters[chosenLane] + (owned.length === 0 ? -6 : 6);
        const homeY = Math.min(L.heroY - 32, slot.cy + 16 + owned.length * 16);
        state.soldiers.push({
          uid: allocUid(),
          towerSlotIndex: i,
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
      continue;
    }

    // 搜寻该塔覆盖车道与射程内最靠前的敌人
    const maxRange = slot.coveredLanes.length === 1 ? 195 : 182;
    let target: EnemyUnit | null = null;
    let bestY = -1e9;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (e.isFlying && !def.canHitAir) continue;
      const inCoveredLane = slot.coveredLanes.includes(e.lane);
      const dist = Math.hypot(e.x - slot.cx, e.y - slot.cy);
      if (!inCoveredLane && dist > 118) continue;
      if (dist > maxRange) continue;
      const score = e.y + (inCoveredLane ? 60 : 0);
      if (score > bestY) {
        bestY = score;
        target = e;
      }
    }

    if (!target) {
      t.cooldown = 0.12;
      continue;
    }

    t.cooldown = def.atkInterval;
    t.shotCount += 1;
    t.recoil = 1;
    t.muzzleFlash = 0.22;
    t.fireAngle = Math.atan2(target.y - (slot.cy - 8), target.x - slot.cx);

    const flankBonus = slot.coveredLanes.length === 1 ? 1.12 : 1.0;
    const typeTalent = def.damageType === 'physical' ? physTalent : magicTalent;
    let dmg = Math.round(
      def.baseAtk * getTowerStarMultiplier(t.star) * typeTalent * globalDmgMult * flankBonus,
    );

    if (t.id === 'thunder') {
      const bounces = def.chainCount + (t.star >= 3 ? 2 : 0);
      const vuln = getCardStack(state, 'mg_4') > 0 ? 0.22 : t.star >= 3 ? 0.15 : 0;
      spawnProjectile(state, {
        x: slot.cx,
        y: slot.cy - 10,
        tx: target.x,
        ty: target.y,
        targetUid: target.uid,
        speed: 420,
        damage: dmg,
        damageType: 'magic',
        splashRadius: 0,
        color: PALETTE.gold,
        kind: 'thunder_orb',
        star: t.star,
        spinSpeed: 7.5,
        chainBounces: bounces,
        applyVuln: vuln,
        fromHero: false,
      });
      sfx.play('shoot');
      continue;
    }

    if (t.id === 'arrow') {
      const heavyShot = t.star >= 3 && t.shotCount % 3 === 0;
      if (heavyShot) dmg = Math.round(dmg * 1.85);
      spawnProjectile(state, {
        x: slot.cx,
        y: slot.cy - 8,
        tx: target.x,
        ty: target.y,
        targetUid: target.uid,
        speed: 430,
        damage: dmg,
        damageType: 'physical',
        splashRadius: 0,
        color: heavyShot ? PALETTE.gold : PALETTE.woodDark,
        kind: 'arrow',
        star: heavyShot ? Math.max(3, t.star) : t.star,
        shieldBreak: heavyShot ? 2 : 1,
        fromHero: false,
      });
      sfx.play('shoot');
    } else if (t.id === 'cannon') {
      spawnProjectile(state, {
        x: slot.cx,
        y: slot.cy - 12,
        tx: target.x,
        ty: target.y,
        targetUid: null,
        speed: 255,
        damage: dmg,
        damageType: 'physical',
        splashRadius: def.splashRadius,
        color: PALETTE.coral,
        kind: 'cannon',
        star: t.star,
        arcHeight: 54,
        spinSpeed: 6.2,
        applyStun: t.star >= 3 ? 0.45 : 0,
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
        speed: 335,
        damage: dmg,
        damageType: 'magic',
        splashRadius: def.splashRadius,
        color: PALETTE.frostJade,
        kind: 'ice',
        star: t.star,
        applyFreezeChance: t.star >= 3 ? 0.25 : 0,
        applyVuln: t.star >= 3 ? 0.15 : 0,
        fromHero: false,
      });
      sfx.play('shoot');
    } else if (t.id === 'poison') {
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
        fromHero: false,
      });
      sfx.play('shoot');
    }
  }

  // 更新兵营卫兵奔赴驻点与近战挥砍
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

    const foe = state.enemies.find(
      (e) => !e.isFlying && e.lane === s.lane && Math.hypot(e.x - s.x, e.y - s.y) <= 32,
    );
    if (foe) {
      s.isMoving = false;
      if (s.atkCooldown <= 0) {
        s.atkCooldown = 0.95;
        s.attackAnimTimer = 0.34;
        addImpactEffect(
          state,
          'melee_clash',
          (s.x + foe.x) * 0.5,
          (s.y + foe.y) * 0.5,
          15,
          s.elite ? PALETTE.gold : PALETTE.creamSoft,
          0.18,
        );
        applyDamageToEnemy(state, foe, s.atk, 'physical', L, false);
      }
    } else {
      const dx = s.homeX - s.x;
      const dy = s.homeY - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2.2) {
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

function updateProjectiles(state: RuntimeState, dt: number, L: LayoutMetrics): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (p.targetUid !== null) {
      const live = state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0);
      if (live) {
        p.tx = live.x;
        p.ty = live.y;
      }
    }

    const dx = p.tx - p.groundX;
    const dy = p.ty - p.groundY;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;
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
      state.particles.push({
        x: p.x + (Math.random() - 0.5) * 4,
        y: p.y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 14,
        r: p.star >= 3 ? 2.8 : 1.9,
        color: trailCol,
        age: 0,
        life: p.star >= 3 ? 0.24 : 0.16,
      });
    }

    if (dist <= step + 6) {
      // 金雷八卦珠命中首目标时引爆多段连锁闪电
      if (p.kind === 'thunder_orb') {
        const hitTarget =
          (p.targetUid !== null && state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0)) ||
          state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) <= 34);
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
          );
        }
        state.projectiles.splice(i, 1);
        continue;
      }

      // 落地专属爆散特效
      if (p.kind === 'cannon') {
        addImpactEffect(state, 'cannon_blast', p.tx, p.ty, p.splashRadius * 0.72, PALETTE.coral, 0.32);
        addParticles(state, p.tx, p.ty, PALETTE.gold, p.star >= 3 ? 14 : 9, 110);
      } else if (p.kind === 'poison') {
        addImpactEffect(state, 'poison_puddle', p.tx, p.ty, p.splashRadius * 0.68, PALETTE.poisonMoss, 1.35);
        addParticles(state, p.tx, p.ty, PALETTE.mint, 8, 70);
      } else if (p.kind === 'ice') {
        addImpactEffect(state, 'ice_shatter', p.tx, p.ty, Math.max(24, p.splashRadius * 0.65), PALETTE.frostJade, 0.28);
        addParticles(state, p.tx, p.ty, PALETTE.creamSoft, 7, 75);
      } else if (p.kind === 'talisman') {
        addImpactEffect(state, 'talisman_seal', p.tx, p.ty, p.splashRadius * 0.65, PALETTE.gold, 0.3);
        addParticles(state, p.tx, p.ty, PALETTE.coral, 8, 80);
      }

      // 伤害命中结算
      if (p.splashRadius > 0) {
        for (const e of [...state.enemies]) {
          if (e.hp <= 0) continue;
          if (p.kind === 'cannon' && e.isFlying) continue;
          if (Math.hypot(e.x - p.tx, e.y - p.ty) <= p.splashRadius) {
            applyProjectileEffects(state, p, e, L);
          }
        }
      } else {
        const hit =
          (p.targetUid !== null && state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0)) ||
          state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) <= 24);
        if (hit) {
          applyProjectileEffects(state, p, hit, L);
          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
            p.targetUid = null;
            p.ty = Math.max(L.spawnY, hit.y - 75);
            continue;
          }
        }
      }
      state.projectiles.splice(i, 1);
    } else {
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
): void {
  if (p.kind === 'ice') {
    e.slowTimer = Math.max(e.slowTimer, 2.5);
    e.slowFactor = Math.max(e.slowFactor, p.fromHero ? 0.38 : 0.34);
    if (p.applyFreezeChance > 0 && random(state) < p.applyFreezeChance) {
      e.freezeTimer = Math.max(e.freezeTimer, 1.1);
    }
  }
  if (p.applyPoisonStacks > 0) {
    e.poisonStacks = Math.min(6, e.poisonStacks + p.applyPoisonStacks);
    e.poisonTimer = 4.2;
  }
  if (p.applyStun > 0) {
    e.stunTimer = Math.max(e.stunTimer, p.applyStun);
    e.y = Math.max(L.spawnY, e.y - 5);
  }
  if (p.applyVuln > 0) {
    e.vulnTimer = Math.max(e.vulnTimer, 4.5);
    e.vulnBonus = Math.max(e.vulnBonus, p.applyVuln);
  }
  applyDamageToEnemy(state, e, p.damage, p.damageType, L, p.fromHero, p.crit, p.shieldBreak);
}

/**
 * This long after its start a wave turns desperate: healers stop, and the attack of everyone left
 * grows by RAGE_PER_S each second while stuns, frost and slows wear off sooner by the same factor.
 * Without it a tough hero or constant stuns can hold a wave forever.
 */
const RAGE_AFTER_S = 45;
const RAGE_PER_S = 0.05;
/** Waves beyond the regular 15 have far more life, so their rage must rise faster. */
const ENDLESS_RAGE_PER_S = 0.12;

function getWaveRage(state: RuntimeState): number {
  const perSecond = state.wave > 15 ? ENDLESS_RAGE_PER_S : RAGE_PER_S;
  return 1 + Math.max(0, state.spawnClock - RAGE_AFTER_S) * perSecond;
}

function updateEnemies(
  state: RuntimeState,
  dt: number,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  const hero = state.hero;
  const heroCanBlock = !hero.inChallenge && hero.respawnTimer <= 0;
  const heroBlockCap = getHeroBlockCap(state);
  const rage = getWaveRage(state);
  let currentHeroBlocked = 0;
  for (const e of state.enemies) {
    if (e.blockedByHero) currentHeroBlocked++;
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
    if (e.slowTimer > 0) {
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 0;
    }

    // 奇毒按秒持续伤害（中毒期间封禁治疗词缀）
    if (e.poisonStacks > 0) {
      e.poisonTimer -= dt;
      const dps = e.poisonStacks * (9 + state.wave * 1.4);
      e.hp -= dps * dt;
      if (e.hp <= 0) {
        handleEnemyDeath(state, e, L, false);
        state.enemies.splice(i, 1);
        continue;
      }
      if (e.poisonTimer <= 0) {
        e.poisonStacks = 0;
      }
    }

    // 治疗者词缀脉冲（切换举杖施法攻击帧）
    if (e.affixes.includes('healer') && e.poisonStacks === 0 && rage === 1) {
      e.healCooldown -= dt;
      if (e.healCooldown <= 0) {
        e.healCooldown = 2.0;
        e.attackAnimTimer = 0.42;
        for (const ally of state.enemies) {
          if (ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - e.x, ally.y - e.y) <= 85) {
            const healAmt = Math.round(ally.maxHp * 0.08);
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
          }
        }
        addParticles(state, e.x, e.y, PALETTE.hpGreen, 5, 45);
      }
    }

    // 冰封与眩晕硬控
    if (e.freezeTimer > 0) {
      e.isMoving = false;
      e.freezeTimer = Math.max(0, e.freezeTimer - dt * rage);
      continue;
    }
    if (e.stunTimer > 0) {
      e.isMoving = false;
      e.stunTimer = Math.max(0, e.stunTimer - dt * rage);
      continue;
    }

    // 校验兵营卫兵阻挡
    let blockingSoldier: SoldierUnit | undefined;
    if (!e.isFlying) {
      if (e.blockedBySoldierId !== null) {
        blockingSoldier = state.soldiers.find((s) => s.uid === e.blockedBySoldierId && s.hp > 0);
        if (!blockingSoldier) e.blockedBySoldierId = null;
      }
      if (!blockingSoldier) {
        for (const s of state.soldiers) {
          if (s.lane !== e.lane || s.hp <= 0) continue;
          if (Math.abs(e.y - s.y) <= 22) {
            const cnt = state.enemies.filter((o) => o.blockedBySoldierId === s.uid).length;
            if (cnt < s.blockCap) {
              e.blockedBySoldierId = s.uid;
              blockingSoldier = s;
              break;
            }
          }
        }
      }
    }

    if (blockingSoldier) {
      e.isMoving = false;
      e.atkCooldown -= dt;
      if (e.atkCooldown <= 0) {
        e.atkCooldown = 1.05;
        e.attackAnimTimer = 0.36;
        const dmgMult = hasEquipSet(state, 'zhenyue') ? 0.7 : 1.0;
        blockingSoldier.hp -= Math.max(1, Math.round(e.atk * rage * dmgMult));
        blockingSoldier.hurtFlash = 0.14;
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
      const slowAtk = hero.id === 'shield' && getCardStack(state, 'sh_7') > 0 ? 1.28 : 1.0;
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
      if (state.petId === 'baihu') {
        const lv = state.save.petLevels.baihu || 1;
        moveSlow = Math.max(moveSlow, 0.18 + (lv - 1) * 0.03);
      }
      if (hero.id === 'shield' && getCardStack(state, 'sh_7') > 0) {
        moveSlow = Math.max(moveSlow, 0.22);
      }
    }
    if (heroCanBlock && hero.id === 'mage' && getCardStack(state, 'mg_5') > 0 && Math.hypot(e.x - hero.x, e.y - hero.y) < 120) {
      moveSlow = Math.max(moveSlow, 0.3);
    }

    const effSpeed = e.speed * (1 - Math.min(0.75, moveSlow) / rage);
    const prevStep = Math.floor(e.walkPhase);
    e.isMoving = true;
    e.walkPhase += dt * (4.6 + effSpeed * 0.095);
    e.y += effSpeed * dt;
    e.x += (L.laneCenters[e.lane] - e.x) * Math.min(1, dt * 4);

    if (!e.isFlying && Math.floor(e.walkPhase) !== prevStep && state.particles.length < 105) {
      const heavy = e.archetype === 'brute' || e.isElite || e.isBoss;
      if (heavy || Math.floor(e.walkPhase) % 2 === 0) {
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
          damageCityGate(state, 18, L, emitPhase);
        }
      } else {
        const gateDmg = e.isElite ? 12 : e.archetype === 'mini' ? 2 : 5;
        state.enemies.splice(i, 1);
        damageCityGate(state, gateDmg, L, emitPhase);
      }
    }
  }
}

function damageCityGate(
  state: RuntimeState,
  baseDmg: number,
  L: LayoutMetrics,
  emitPhase?: () => void,
): void {
  const dmg = Math.max(
    1,
    Math.round(baseDmg * getMatchDifficulty(state).gateMult * getFrenzy(state.wave).atk),
  );
  state.gateHp = Math.max(0, state.gateHp - dmg);
  state.shake = 0.22;
  sfx.play('gateHurt');
  haptics.pulse('medium');
  addFloater(state, L.W * 0.5, L.gateY - 8, `城门 -${dmg}`, PALETTE.hpDanger, 14);

  if (state.gateHp <= 0) {
    if (!state.reviveUsed) {
      state.drag = null;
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
    const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
    if (state.gold >= boss.ticketCost + 25) {
      startChallengeDuel(state);
    }
  }
}
