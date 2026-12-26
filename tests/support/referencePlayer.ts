import { HEROES } from '../../src/config/heroes';
import { createDefaultSave } from '../../src/config/progression';
import { CHALLENGE_BOSSES } from '../../src/config/waves';
import {
  canRefine,
  choosePromotion,
  chooseSkillCard,
  concludeMatch,
  craftEquipment,
  createRuntimeState,
  DEFAULT_RULES,
  getCraftableEquips,
  getCurrentSummonCost,
  getRefineCost,
  mergeOrSwapTowers,
  refineTowers,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
} from '../../src/core/engine';
import { computeLayoutMetrics, createEmptyLayout, LayoutMetrics } from '../../src/core/layout';
import { random, randomItem, RandomSource } from '../../src/core/rng';
import { RuntimeState } from '../../src/core/state';
import { HeroId, SaveData } from '../../src/types';

/**
 * The yardstick for all balance numbers: someone who knows the rules, does one thing every 0.8
 * seconds, picks upgrade cards at random, watches no ads and never revives the gate. It is no
 * substitute for real players, but it plays every version of the game in the same way.
 */
export const REACTION_S = 0.8;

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

function act(state: RuntimeState, L: LayoutMetrics): void {
  const { hero } = state;
  const fighting = state.enemies.length > 0;

  if (
    hero.ultEnergy >= hero.ultMax &&
    hero.respawnTimer <= 0 &&
    (state.enemies.length >= 3 || state.challenge.active || state.enemies.some((e) => e.isBoss))
  ) {
    triggerHeroUltimate(state, L);
    return;
  }
  if (fighting && !hero.inChallenge && hero.respawnTimer <= 0) {
    const front = state.enemies.reduce((a, b) => (b.y > a.y ? b : a));
    if (front.lane !== hero.lane && front.y > L.spawnY + (L.gateY - L.spawnY) * 0.45) {
      switchHeroLane(state, front.lane, L);
      return;
    }
  }
  const craftable = getCraftableEquips(state);
  if (craftable.length > 0) {
    craftEquipment(state, craftable[0], L);
    return;
  }
  const pair = findPair(state);
  if (pair) {
    mergeOrSwapTowers(state, pair[0], pair[1], L);
    return;
  }
  const { challenge } = state;
  const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, challenge.tierIndex)];
  if (
    state.wave >= 4 &&
    !challenge.active &&
    challenge.cooldownWaves === 0 &&
    hero.respawnTimer <= 0 &&
    hero.hp > hero.maxHp * 0.6 &&
    state.enemies.length <= 4 &&
    state.gateHp >= state.gateMaxHp * 0.6 &&
    state.gold >= boss.ticketCost + 25
  ) {
    startChallengeDuel(state);
    return;
  }
  const full = state.towers.every((t) => t !== null);
  const summonCost = getCurrentSummonCost(state);
  const refineCost = getRefineCost(state);
  if (canRefine(state) && (full || refineCost < summonCost)) {
    if (state.gold >= refineCost) refineTowers(state, L);
  } else if (!full && state.gold >= summonCost) {
    summonRandomTower(state, L);
  }
}

export function playMatch(options: MatchOptions): MatchResult {
  const L = createLayout(...(options.screen || [390, 844]));
  const state = createRuntimeState({ ...DEFAULT_RULES }, L);
  state.save = {
    ...createDefaultSave(),
    guideDone: true,
    unlockedHeroes: ['shield', 'ranger', 'mage'],
    maxUnlockedDiff: 5,
    ...options.save,
    selectedHero: options.hero,
    selectedDiff: options.difficulty,
  };
  state.endlessMode = !!options.endless;
  state.speedMult = options.speed || 1;
  startNewMatch(state, L, undefined, options.seed);

  const player: RandomSource = { rng: options.seed ^ 0x5bd1e995 };
  const promotions = HEROES[options.hero].promotions;
  const meritBefore = state.save.merit;
  const frame = options.frame || 1 / 60;
  const maxSeconds = options.maxSeconds || 1800;
  const reaction = options.reaction || REACTION_S;
  let nextAction = reaction;
  let choices = 0;
  let promotionWave = 0;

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
    // The clock below is simulated time, so the frame length does not change the reactions
    if (state.phase === 'playing' && state.elapsed >= nextAction) {
      act(state, L);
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
    equips: state.craftedEquips.length,
    refines: state.refineLevel,
    state,
  };
}
