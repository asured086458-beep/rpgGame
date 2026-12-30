import { haptics } from '../audio/haptics';
import { sfx } from '../audio/sfx';
import { PALETTE } from '../config/palette';
import { persistSaveData } from '../config/progression';
import { TipId } from '../types';
import { LayoutMetrics } from './layout';
import { EnemyUnit, RuntimeState } from './state';

/**
 * The two things a player can always do in a fight without spending gold: tap an enemy to make all
 * towers aim at it, and tap the purses that enemies leave behind.
 */

/** How long all towers prefer the marked enemy, and how much more damage it takes. */
export const FOCUS_SECONDS = 4;
export const FOCUS_BONUS = 0.25;
/** Seconds until the next order; a kill within the time gives most of the wait back. */
export const FOCUS_COOLDOWN = 5;
const FOCUS_COOLDOWN_AFTER_KILL = 1.2;
/** Every third ordinary kill leaves a purse. Counting instead of rolling dice keeps matches fair. */
const KILLS_PER_BAG = 3;
/** A purse nobody picked up pays this share of its gold after BAG_SECONDS. */
export const BAG_SECONDS = 7;
export const BAG_LATE_SHARE = 0.5;
const MAX_BAGS = 8;
/** Touch radius of purses and enemies in logical px. */
const BAG_REACH = 26;
const ENEMY_REACH = 30;

export function resetCommands(state: RuntimeState): void {
  state.focusUid = null;
  state.focusTimer = 0;
  state.focusCd = 0;
  state.loot = [];
}

export function isFocused(state: RuntimeState, enemy: EnemyUnit): boolean {
  return state.focusTimer > 0 && state.focusUid === enemy.uid;
}

export function markTipSeen(state: RuntimeState, tip: TipId): void {
  if (state.save.tipsSeen.includes(tip)) return;
  state.save.tipsSeen = [...state.save.tipsSeen, tip];
  persistSaveData(state.save);
}

function addNote(state: RuntimeState, x: number, y: number, text: string, color: string): void {
  state.floaters.push({ x, y, text, color, outlined: true, size: 13, age: 0, life: 0.9 });
}

/** Orders all towers in range to shoot at this enemy first. */
export function focusEnemy(state: RuntimeState, enemy: EnemyUnit): boolean {
  if (state.phase !== 'playing' || state.focusCd > 0 || enemy.hp <= 0) return false;
  state.focusUid = enemy.uid;
  state.focusTimer = FOCUS_SECONDS;
  state.focusCd = FOCUS_COOLDOWN;
  sfx.play('order');
  haptics.pulse('light');
  markTipSeen(state, 'focus');
  return true;
}

function collectBag(state: RuntimeState, index: number, share: number): number {
  const bag = state.loot[index];
  state.loot.splice(index, 1);
  const gold = Math.max(1, Math.round(bag.gold * share));
  state.gold += gold;
  return gold;
}

/** Picks up every purse within reach of a tap; returns the gold it brought. */
export function collectLoot(state: RuntimeState, x: number, y: number): number {
  let gold = 0;
  for (let i = state.loot.length - 1; i >= 0; i--) {
    const bag = state.loot[i];
    if (Math.hypot(bag.x - x, bag.y - y) <= BAG_REACH) gold += collectBag(state, i, 1);
  }
  if (gold > 0) {
    addNote(state, x, y - 18, `+${gold}金`, PALETTE.gold);
    sfx.play('coin');
    markTipSeen(state, 'loot');
  }
  return gold;
}

/** The enemy a tap means: the closest one within reach. */
export function findTappedEnemy(state: RuntimeState, x: number, y: number): EnemyUnit | null {
  let best: EnemyUnit | null = null;
  let bestDist = ENEMY_REACH;
  for (const e of state.enemies) {
    const dist = Math.hypot(e.x - x, e.y - y);
    if (e.hp > 0 && dist <= bestDist) {
      bestDist = dist;
      best = e;
    }
  }
  return best;
}

/** The enemy closest to the gate, which the field points out while an order is ready. */
export function findFrontEnemy(state: RuntimeState): EnemyUnit | null {
  let front: EnemyUnit | null = null;
  for (const e of state.enemies) {
    if (e.hp > 0 && (!front || e.y > front.y)) front = e;
  }
  return front;
}

export function getBagGold(wave: number, elite: boolean): number {
  return (2 + Math.floor(wave / 2)) * (elite ? 3 : 1);
}

/** Called for every kill, after it was counted. */
export function noteKill(state: RuntimeState, enemy: EnemyUnit, L: LayoutMetrics): void {
  if (isFocused(state, enemy)) {
    state.focusTimer = 0;
    state.focusCd = Math.min(state.focusCd, FOCUS_COOLDOWN_AFTER_KILL);
  }
  // Those who answered a war letter are paid for in grain
  if (enemy.taunted) return;
  if (enemy.archetype === 'mini' || (!enemy.isElite && state.kills % KILLS_PER_BAG !== 0)) return;
  if (state.loot.length >= MAX_BAGS) collectBag(state, 0, BAG_LATE_SHARE);
  state.loot.push({
    x: L.laneCenters[enemy.lane],
    // Out of the row where the hero is moved
    y: Math.max(L.spawnY + 24, Math.min(L.heroY - 46, enemy.y)),
    gold: getBagGold(state.wave, enemy.isElite),
    age: 0,
  });
}

export function updateCommands(state: RuntimeState, dt: number): void {
  if (state.focusCd > 0) state.focusCd = Math.max(0, state.focusCd - dt);
  if (state.focusTimer > 0) state.focusTimer = Math.max(0, state.focusTimer - dt);
  for (let i = state.loot.length - 1; i >= 0; i--) {
    const bag = state.loot[i];
    bag.age += dt;
    if (bag.age >= BAG_SECONDS) {
      const { x, y } = bag;
      const gold = collectBag(state, i, BAG_LATE_SHARE);
      addNote(state, x, y - 12, `+${gold}金`, PALETTE.canvas);
    }
  }
}
