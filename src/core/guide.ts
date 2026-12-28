import { persistSaveData } from '../config/progression';
import { TowerId } from '../types';
import { GuideStep, RuntimeState } from './state';

/** Combat preparation waits for the player at most this long per step, so nobody gets stuck. */
const MAX_PREP_HOLD_S = 25;
/** The tutorial gives up after this wave if the player ignored it. */
const LAST_GUIDE_WAVE = 4;
/** Two different towers first; the next one is then a copy, which guarantees a merge pair. */
const FIRST_TOWERS: TowerId[] = ['arrow', 'cannon'];

export const GUIDE_STEPS: GuideStep[] = ['summon', 'merge', 'lane', 'ult'];

export function startGuide(state: RuntimeState): void {
  state.guide =
    state.save.guideDone || state.endlessMode || state.daily
      ? null
      : {
          done: { summon: false, merge: false, lane: false, ult: false },
          summons: 0,
          step: null,
          stepTime: 0,
          lane: -1,
        };
}

export function endGuide(state: RuntimeState): void {
  state.guide = null;
  state.save.guideDone = true;
  persistSaveData(state.save);
}

/** Slots of two towers that can be merged right now. */
export function findMergePair(state: RuntimeState): [number, number] | null {
  for (let i = 0; i < state.towers.length; i++) {
    const a = state.towers[i];
    if (!a || a.star >= 5) continue;
    for (let j = i + 1; j < state.towers.length; j++) {
      const b = state.towers[j];
      if (b && b.id === a.id && b.star === a.star) return [i, j];
    }
  }
  return null;
}

/** Tower type the tutorial wants next; null leaves the summon random. */
export function getGuidedTower(state: RuntimeState): TowerId | null {
  const guide = state.guide;
  if (!guide || guide.done.merge) return null;
  if (guide.summons < FIRST_TOWERS.length) return FIRST_TOWERS[guide.summons];
  if (findMergePair(state)) return null;
  const single = state.towers.find((t) => t && t.star === 1);
  return single ? single.id : null;
}

/** Reports something the player did; actions count even before the tutorial asks for them. */
export function noteGuideAction(state: RuntimeState, action: GuideStep): void {
  const guide = state.guide;
  if (!guide) return;
  if (action === 'summon') {
    guide.summons += 1;
    if (guide.summons < FIRST_TOWERS.length) return;
  }
  guide.done[action] = true;
  if (guide.step === action) guide.step = null;
}

/** Busiest lane the hero is not standing in, or -1. */
function findThreatLane(state: RuntimeState): number {
  let lane = -1;
  let maxY = -Infinity;
  for (const e of state.enemies) {
    if (e.lane !== state.hero.lane && e.y > maxY) {
      maxY = e.y;
      lane = e.lane;
    }
  }
  return lane;
}

function pickStep(state: RuntimeState): GuideStep | null {
  const guide = state.guide!;
  const { done } = guide;
  const heroFree = !state.hero.inChallenge && state.hero.respawnTimer <= 0;
  const fighting = state.subPhase === 'combat' && state.enemies.length > 0 && heroFree;

  if (!done.summon) return 'summon';
  if (!done.merge && !(fighting && state.wave >= 3 && !done.lane)) {
    return state.wave >= 2 || findMergePair(state) ? 'merge' : null;
  }
  // Once shown, a step stays until the player did it: enemies may die before a beginner has read it
  if (!done.lane) {
    const shown = guide.step === 'lane' && heroFree;
    if (!shown && (!fighting || state.wave < 2)) return null;
    const stillThere = state.enemies.some((e) => e.lane === guide.lane);
    if (!stillThere || guide.lane === state.hero.lane) {
      const threat = findThreatLane(state);
      if (threat >= 0 || !shown) guide.lane = threat;
    }
    return guide.lane >= 0 && guide.lane !== state.hero.lane ? 'lane' : null;
  }
  if (done.ult || state.wave < 3) return null;
  const shown = guide.step === 'ult' && heroFree && state.subPhase === 'combat';
  return fighting || shown ? 'ult' : null;
}

/** Chooses what to teach now. Returns true while the preparation countdown should wait. */
export function updateGuide(state: RuntimeState, dt: number): boolean {
  const guide = state.guide;
  if (!guide) return false;
  if (GUIDE_STEPS.every((s) => guide.done[s]) || state.wave > LAST_GUIDE_WAVE) {
    endGuide(state);
    return false;
  }
  const step = pickStep(state);
  if (step !== guide.step) {
    guide.step = step;
    guide.stepTime = 0;
    // The first ultimate is on the house: the step must not wait for the energy bar
    if (step === 'ult') state.hero.ultEnergy = state.hero.ultMax;
  }
  guide.stepTime += dt;
  return (step === 'summon' || step === 'merge') && guide.stepTime < MAX_PREP_HOLD_S;
}
