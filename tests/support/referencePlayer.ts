import { HEROES } from '../../src/config/heroes';
import { createDefaultSave } from '../../src/config/progression';
import {
  beatDrums,
  beginWaveCombat,
  canRefine,
  choosePromotion,
  chooseSkillCard,
  concludeMatch,
  craftEquipment,
  createRuntimeState,
  DEFAULT_RULES,
  dodgeDuel,
  getCraftableEquips,
  getCurrentSummonCost,
  getDrumCost,
  getDuelTicket,
  getOrderCost,
  getRefinableTowers,
  getRefineCost,
  MAX_FREE_SUMMONS,
  mergeOrSwapTowers,
  orderTower,
  refineTowers,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
} from '../../src/core/engine';
import { AFFAIR_ORDER } from '../../src/config/affairs';
import { areAffairsOpen, doAffair, getAffairBlock, getAffairCost } from '../../src/core/affairs';
import { collectLoot, findFrontEnemy, focusEnemy } from '../../src/core/command';
import { computeLayoutMetrics, createEmptyLayout, LayoutMetrics } from '../../src/core/layout';
import { rollLineup } from '../../src/core/match';
import { random, randomItem, RandomSource } from '../../src/core/rng';
import { DailyPlan, RuntimeState } from '../../src/core/state';
import { AffairId, DuelModeId, HeroId, SaveData, TowerId } from '../../src/types';

/**
 * The yardstick for all balance numbers: someone who knows the rules, does one thing every 0.8
 * seconds, takes a random sound line-up, picks upgrade cards and talismans at random, uses the
 * free summons, dodges four of five charged hits and never revives the gate. It is no substitute
 * for real players, but it plays every version of the game in the same way.
 */
export const REACTION_S = 0.8;
export const DODGE_RATE = 0.8;

export function createLayout(width = 390, height = 844): LayoutMetrics {
  const L = createEmptyLayout();
  const canvas = { clientWidth: width, clientHeight: height, style: {}, width: 0, height: 0 };
  computeLayoutMetrics(canvas as unknown as HTMLCanvasElement, L);
  return L;
}

export interface MatchOptions {
  hero: HeroId;
  /** Difficulty 1-5. */
  difficulty: number;
  seed: number;
  endless?: boolean;
  /** Plays the match of the day instead; hero, towers and seed then come from the plan. */
  daily?: DailyPlan;
  /** Permanent upgrades; a new account by default. */
  save?: Partial<SaveData>;
  screen?: [number, number];
  /** Length of one displayed frame. The player acts between frames, so it shifts actions slightly. */
  frame?: number;
  speed?: 1 | 2;
  /** Seconds between two actions; REACTION_S by default. */
  reaction?: number;
  /** Stops an unfinished match after this many seconds. */
  maxSeconds?: number;
  /** Difficulty of all duels; the ordinary one by default. */
  duelMode?: DuelModeId;
  /** Never marks an enemy, picks up a purse, calls a wave early or goes up the wall, like someone who missed it. */
  passive?: boolean;
  /** Business on the wall the player knows about; all of it by default. */
  affairs?: AffairId[];
}

export interface MatchResult {
  won: boolean;
  /** The match was cut off by maxSeconds. */
  unfinished: boolean;
  wave: number;
  /** Combat time at normal speed, without windows. */
  seconds: number;
  /** Upgrade and promotion windows the player had to answer. */
  choices: number;
  promotionWave: number;
  goldLeft: number;
  gateLeft: number;
  merit: number;
  duelsWon: number;
  /** War letters spoiled by an enemy that got through; those won are in state.affairs. */
  tauntsLost: number;
  /** Length of every duel that was decided. */
  duelSeconds: number[];
  /** Time the final boss was on the field. */
  bossSeconds: number;
  /** Highest star any tower reached. */
  topStar: number;
  /** Share of the turns on which there was nothing useful to do or to pay for. */
  idle: number;
  equips: number;
  refines: number;
  state: RuntimeState;
}

function findPair(state: RuntimeState): [number, number] | null {
  for (let i = 0; i < 12; i++) {
    const a = state.towers[i];
    if (!a || a.star >= 5) continue;
    for (let j = i + 1; j < 12; j++) {
      const b = state.towers[j];
      if (!b || b.id !== a.id || b.star !== a.star) continue;
      // The result stays in one of the two middle columns if possible
      return i % 4 === 1 || i % 4 === 2 ? [j, i] : [i, j];
    }
  }
  return null;
}

/** The type most was invested in; ordering it leads to high stars. */
function findMainTower(state: RuntimeState): TowerId | null {
  let main: TowerId | null = null;
  let most = 0;
  for (const id of state.towerPool) {
    if (id === 'barracks') continue;
    const worth = state.towers.reduce((sum, t) => sum + (t && t.id === id ? 2 ** t.star : 0), 0);
    if (worth > most) {
      most = worth;
      main = id;
    }
  }
  return main;
}

/** What is left to do without gold: give an order, pick up a purse, call the next wave early. */
function command(state: RuntimeState, L: LayoutMetrics): boolean {
  const { hero } = state;
  if (state.subPhase === 'prep' && state.enemies.length === 0) {
    if (state.loot.length > 0) return collectLoot(state, state.loot[0].x, state.loot[0].y) > 0;
    const ready = hero.respawnTimer <= 0 && hero.hp > hero.maxHp * 0.5;
    if (!ready || state.prepTimer <= 0.4) return false;
    beginWaveCombat(state, true, L);
    return true;
  }
  if (state.focusCd <= 0) {
    // A healer undoes the work of the towers; otherwise the enemy closest to the gate counts most
    const target =
      state.enemies.find((e) => e.hp > 0 && e.affixes.includes('healer') && e.y > L.spawnY + 40) ||
      findFrontEnemy(state);
    if (target && target.y > L.spawnY + 20) return focusEnemy(state, target);
  }
  return state.loot.length > 0 && collectLoot(state, state.loot[0].x, state.loot[0].y) > 0;
}

/** Last wave whose grain still pays for a farm several times over. */
const LAST_FARM_WAVE = 8;

/**
 * Business on the wall: masonry for a damaged gate, farms while they are worth it, war letters
 * while the gate holds, and crossbows once the towers have no room or cost more.
 */
function manageWall(state: RuntimeState, options: MatchOptions): boolean {
  if (options.passive || !areAffairsOpen(state)) return false;
  const gate = state.gateHp / state.gateMaxHp;
  const towers = state.towers.filter((t) => t !== null).length;
  const wanted: Record<AffairId, boolean> = {
    wall: gate < 0.5,
    farm: state.wave <= LAST_FARM_WAVE && towers >= 4,
    taunt: gate > 0.75 && state.subPhase === 'prep' && !state.affairs.tauntNext,
    bow: getAffairCost(state, 'bow') < Math.min(getCurrentSummonCost(state), getRefineCost(state)),
  };
  for (const id of options.affairs || AFFAIR_ORDER) {
    if (!wanted[id] || getAffairBlock(state, id) !== null || state.gold < getAffairCost(state, id)) continue;
    return doAffair(state, id);
  }
  return false;
}

/** Does one thing; returns false if there was nothing to do. */
function act(state: RuntimeState, L: LayoutMetrics, player: RandomSource, options: MatchOptions): boolean {
  return (
    manageWall(state, options) ||
    spend(state, L, player, options.duelMode || 'normal') ||
    (!options.passive && command(state, L))
  );
}

/** Everything that needs gold, energy or materials, in the order of its worth. */
function spend(state: RuntimeState, L: LayoutMetrics, player: RandomSource, mode: DuelModeId): boolean {
  const { hero } = state;
  const fighting = state.enemies.length > 0;

  if (
    hero.ultEnergy >= hero.ultMax &&
    hero.respawnTimer <= 0 &&
    (state.enemies.length >= 3 || state.challenge.active || state.enemies.some((e) => e.isBoss))
  ) {
    return triggerHeroUltimate(state, L);
  }
  if (fighting && !hero.inChallenge && hero.respawnTimer <= 0) {
    const front = state.enemies.reduce((a, b) => (b.y > a.y ? b : a));
    if (front.lane !== hero.lane && front.y > L.spawnY + (L.gateY - L.spawnY) * 0.45) {
      switchHeroLane(state, front.lane, L);
      return true;
    }
  }
  const craftable = getCraftableEquips(state);
  if (craftable.length > 0) return craftEquipment(state, randomItem(player, craftable), L);
  const pair = findPair(state);
  if (pair) return mergeOrSwapTowers(state, pair[0], pair[1], L);

  const full = state.towers.every((t) => t !== null);
  if (!full && state.freeSummonCooldownWaves <= 0 && state.freeSummonsUsed < MAX_FREE_SUMMONS && state.wave >= 2) {
    return summonRandomTower(state, L, true);
  }
  const { challenge } = state;
  if (
    state.wave >= 4 &&
    !challenge.active &&
    challenge.cooldownWaves === 0 &&
    hero.respawnTimer <= 0 &&
    hero.hp > hero.maxHp * 0.85 &&
    state.enemies.length <= 4 &&
    state.gateHp >= state.gateMaxHp * 0.6 &&
    state.gold >= getDuelTicket(state, mode) + 25
  ) {
    return startChallengeDuel(state, mode);
  }
  const summonCost = getCurrentSummonCost(state);
  const refineCost = getRefineCost(state);
  const main = findMainTower(state);
  if (state.enemies.length >= 4 && state.drumCd <= 0 && state.gold >= getDrumCost(state)) {
    return beatDrums(state, L);
  }
  if (canRefine(state) && (full || refineCost < summonCost)) {
    if (state.gold < refineCost) return false;
    return refineTowers(state, main || getRefinableTowers(state)[0], L);
  }
  if (full) return false;
  if (main && state.nextTower === null && state.wave >= 3 && state.gold >= getOrderCost(state) + summonCost) {
    return orderTower(state, main);
  }
  return state.gold >= summonCost && summonRandomTower(state, L);
}

export function playMatch(options: MatchOptions): MatchResult {
  const L = createLayout(...(options.screen || [390, 844]));
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  const player: RandomSource = { rng: options.seed ^ 0x5bd1e995 };
  state.save = {
    ...createDefaultSave(),
    guideDone: true,
    unlockedHeroes: ['shield', 'ranger', 'mage'],
    maxUnlockedDiff: 5,
    towerPicks: rollLineup(player),
    ...options.save,
    selectedHero: options.hero,
    selectedDiff: options.difficulty,
  };
  state.endlessMode = !!options.endless;
  state.daily = options.daily || null;
  state.speedMult = options.speed || 1;
  startNewMatch(state, L, undefined, options.seed);

  const promotions = HEROES[state.hero.id].promotions;
  const meritBefore = state.save.merit;
  const frame = options.frame || 1 / 60;
  const maxSeconds = options.maxSeconds || 1800;
  const reaction = options.reaction || REACTION_S;
  const duelSeconds: number[] = [];
  let nextAction = reaction;
  let choices = 0;
  let promotionWave = 0;
  let topStar = 0;
  let bossSeconds = 0;
  let turns = 0;
  let idleTurns = 0;
  let tauntsLost = 0;
  let spoiledWave = 0;
  let duelStart = -1;
  /** null while no hit is charged; otherwise whether the player will react to it. */
  let willDodge: boolean | null = null;

  while (state.phase === 'playing' && state.elapsed < maxSeconds) {
    updateSimulation(state, frame, L);
    if (state.battleModal === 'levelup') {
      choices++;
      chooseSkillCard(state, randomItem(player, state.currentCardChoices));
    } else if (state.battleModal === 'promotion') {
      choices++;
      promotionWave = state.wave;
      choosePromotion(state, promotions[options.seed % 2].id);
    } else if (state.battleModal === 'revive') {
      concludeMatch(state, false);
    }

    const { challenge } = state;
    if (state.affairs.taunt === 'failed' && spoiledWave !== state.wave) {
      spoiledWave = state.wave;
      tauntsLost++;
    }
    if (challenge.active && duelStart < 0) duelStart = state.elapsed;
    if (!challenge.active && duelStart >= 0) {
      duelSeconds.push(state.elapsed - duelStart);
      duelStart = -1;
    }
    if (challenge.charge <= 0) willDodge = null;
    else if (willDodge === null) willDodge = random(player) < DODGE_RATE;
    if (willDodge && challenge.charge < 0.4) dodgeDuel(state);
    const boss = state.enemies.find((e) => e.boss);
    if (boss) bossSeconds += frame * state.speedMult;

    // The clock below is simulated time, so the frame length does not change the reactions
    if (state.phase === 'playing' && state.elapsed >= nextAction) {
      turns++;
      if (!act(state, L, player, options)) idleTurns++;
      for (const t of state.towers) if (t) topStar = Math.max(topStar, t.star);
      nextAction += reaction * (0.75 + random(player) * 0.5);
    }
  }

  return {
    won: state.phase === 'won',
    unfinished: state.phase === 'playing',
    wave: state.wave,
    seconds: state.elapsed,
    choices,
    promotionWave,
    goldLeft: state.gold,
    gateLeft: state.gateHp / state.gateMaxHp,
    merit: state.save.merit - meritBefore,
    duelsWon: state.challengesWon,
    tauntsLost,
    duelSeconds,
    bossSeconds,
    topStar,
    idle: idleTurns / Math.max(1, turns),
    equips: state.craftedEquips.length,
    refines: state.refineLevel,
    state,
  };
}
