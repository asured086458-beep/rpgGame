import { haptics } from '../audio/haptics';
import { sfx } from '../audio/sfx';
import {
  AFFAIRS,
  BOW_INTERVAL,
  BOW_RANGE,
  FARM_INCOME,
  getBowDamage,
  getTauntCount,
  TAUNT_HP,
  TAUNT_INCOME,
  WALL_MAX_HP,
  WALL_REPAIR,
} from '../config/affairs';
import { PALETTE } from '../config/palette';
import { AffairId, WaveDef } from '../types';
import { isFocused, markTipSeen } from './command';
import { showToast } from './feedback';
import { LayoutMetrics } from './layout';
import { AffairsState, EnemyUnit, RuntimeState, SpawnQueueItem } from './state';

/**
 * Business on the city wall: farms trade gold now for grain after every wave, a war letter trades
 * danger for grain, crossbows and masonry strengthen the gate instead of a tower. Nothing here
 * rolls dice, so the daily match stays the same for everybody.
 */

/** The first wave only teaches towers. */
export const AFFAIRS_FROM_WAVE = 2;
/** War letters would only bury a new player in the three teaching waves. */
const TAUNT_FROM_WAVE = 4;

export function createAffairs(): AffairsState {
  return {
    levels: { farm: 0, taunt: 0, bow: 0, wall: 0 },
    tauntNext: false,
    taunt: 'none',
    bowCds: [],
  };
}

/** Whether the button on the wall is shown. The tutorial has its own instructions. */
export function areAffairsOpen(state: RuntimeState): boolean {
  return state.wave >= AFFAIRS_FROM_WAVE && !state.guide;
}

/** Grain paid after every wave. */
export function getWaveIncome(state: RuntimeState): number {
  const { farm, taunt } = state.affairs.levels;
  return farm * FARM_INCOME + taunt * TAUNT_INCOME;
}

/** Price of the next level; 0 for the war letter. */
export function getAffairCost(state: RuntimeState, id: AffairId): number {
  return AFFAIRS[id].costs[state.affairs.levels[id]] || 0;
}

/** Wave a letter sent now would add enemies to: the coming one, or the one after the fight. */
export function getTauntWave(state: RuntimeState): number {
  return state.subPhase === 'combat' ? state.wave + 1 : state.wave;
}

/** Waves whose gold can still be spent; the match ends with the last one. */
function getPaydays(state: RuntimeState): number {
  return state.endlessMode ? Infinity : state.rules.maxWaves - state.wave;
}

/** Why something cannot be done at all, whatever the gold; null if it can. */
export function getAffairBlock(state: RuntimeState, id: AffairId): string | null {
  // A letter that was sent can still be taken back
  if (id === 'taunt' && state.affairs.tauntNext) return null;
  // A letter still being fought over counts as won, so that the limit holds
  const pending = id === 'taunt' && state.affairs.taunt === 'fighting' ? 1 : 0;
  if (state.affairs.levels[id] + pending >= AFFAIRS[id].maxLevel) return '已满';
  if (id === 'farm' && getPaydays(state) * FARM_INCOME < getAffairCost(state, id)) return '来不及回本';
  if (id === 'taunt') {
    const wave = getTauntWave(state);
    if (wave < TAUNT_FROM_WAVE) return `第${TAUNT_FROM_WAVE}波起`;
    if (!state.endlessMode && wave >= state.rules.maxWaves) return '决战不能下';
  }
  return null;
}

/** Does one thing from the panel; sending a war letter twice takes it back. */
export function doAffair(state: RuntimeState, id: AffairId): boolean {
  if (state.phase !== 'playing' || !areAffairsOpen(state)) return false;
  const { affairs } = state;
  const block = getAffairBlock(state, id);
  if (block) {
    showToast(state, `${AFFAIRS[id].name}：${block}`);
    return false;
  }
  const cost = getAffairCost(state, id);
  if (state.gold < cost) {
    showToast(state, `军饷不足（需 ${cost} 金）`);
    return false;
  }

  if (id === 'taunt') {
    affairs.tauntNext = !affairs.tauntNext;
    const wave = getTauntWave(state);
    showToast(
      state,
      affairs.tauntNext
        ? `战书已下：第${wave}波多来 ${getTauntCount(wave)} 敌，一个不漏才有军粮`
        : '战书已收回',
    );
    sfx.play(affairs.tauntNext ? 'order' : 'tap');
  } else {
    state.gold -= cost;
    affairs.levels[id] += 1;
    if (id === 'farm') {
      showToast(state, `屯田开垦：每波军粮共 +${getWaveIncome(state)} 金`);
    } else if (id === 'bow') {
      affairs.bowCds.push(0.4);
      showToast(state, `城头床弩 ${affairs.levels.bow} 架：射击逼近城门的敌军，无视免疫`);
    } else {
      state.gateMaxHp += WALL_MAX_HP;
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + WALL_REPAIR);
      showToast(state, `城墙加高：上限 +${WALL_MAX_HP}，修复 ${WALL_REPAIR}`);
    }
    sfx.play('craft');
  }
  haptics.pulse('light');
  markTipSeen(state, 'affairs');
  return true;
}

/**
 * Adds the enemies that answer the war letter to the queue of the starting wave. They are of the
 * kind that leads the wave, so the preview also tells what the letter will bring.
 */
export function callTauntedEnemies(
  state: RuntimeState,
  waveDef: WaveDef,
  queue: SpawnQueueItem[],
  hpMult: number,
  atkMult: number,
  speedMult: number,
): void {
  const { affairs } = state;
  affairs.taunt = affairs.tauntNext ? 'fighting' : 'none';
  affairs.tauntNext = false;
  if (affairs.taunt === 'none') return;
  const [lead] = waveDef.groups;
  const count = getTauntCount(state.wave);
  for (let i = 0; i < count; i++) {
    queue.push({
      // Between the ordinary ones, not behind them
      delay: 0.6 + i * 0.72,
      lane: (i + state.wave + 1) % 3,
      archetype: lead.archetype,
      skin: lead.skin,
      affixes: [...lead.affixes],
      hpMult: lead.hpMult * hpMult * TAUNT_HP,
      atkMult,
      speedMult: lead.speedMult * speedMult,
      taunted: true,
    });
  }
  queue.sort((a, b) => a.delay - b.delay);
}

/** One of the taunted enemies got through: no grain for this letter. */
export function failTaunt(state: RuntimeState): void {
  if (state.affairs.taunt !== 'fighting') return;
  state.affairs.taunt = 'failed';
  showToast(state, '战书失手：有敌军破门，这次没有军粮');
}

/** Pays the grain at the end of a wave; a letter that was won pays for the first time. */
export function settleAffairs(state: RuntimeState): { income: number; won: boolean } {
  const { affairs } = state;
  const won = affairs.taunt === 'fighting';
  if (won) affairs.levels.taunt += 1;
  affairs.taunt = 'none';
  const income = getWaveIncome(state);
  state.gold += income;
  return { income, won };
}

/** Places of the crossbows, between the gates of the three roads. */
export function getBowSpots(L: LayoutMetrics): Array<{ x: number; y: number }> {
  const y = L.gateY + 2;
  return [
    { x: (L.laneCenters[0] + L.laneCenters[1]) * 0.5, y },
    { x: L.laneCenters[2] + 48, y },
    { x: L.laneCenters[0] - 48, y },
  ];
}

export interface BowShot {
  target: EnemyUnit;
  damage: number;
}

/** Lets the crossbows on the wall shoot; the caller deals the damage. */
export function updateBows(state: RuntimeState, dt: number, L: LayoutMetrics): BowShot[] {
  const { bowCds } = state.affairs;
  const shots: BowShot[] = [];
  if (bowCds.length === 0) return shots;
  let target: EnemyUnit | null = null;
  for (const e of state.enemies) {
    if (e.hp <= 0 || e.y < L.gateY - BOW_RANGE) continue;
    if (isFocused(state, e)) {
      target = e;
      break;
    }
    if (!target || e.y > target.y) target = e;
  }
  const spots = getBowSpots(L);
  for (let i = 0; i < bowCds.length; i++) {
    bowCds[i] = Math.max(0, bowCds[i] - dt);
    if (!target || bowCds[i] > 0) continue;
    bowCds[i] = BOW_INTERVAL;
    state.arcs.push({
      points: [spots[i], { x: target.x, y: target.y }],
      color: PALETTE.creamSoft,
      age: 0,
      life: 0.12,
    });
    shots.push({ target, damage: getBowDamage(state.wave) });
  }
  return shots;
}
