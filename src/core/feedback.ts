import { EnemyUnit, RuntimeState } from './state';

/** How long a hit whitens the unit. */
export const HURT_FLASH_TIME = 0.14;
/**
 * Rest before the next flash (hurtFlash keeps counting down to this value). Without it a unit
 * under fire from several towers would simply stay white.
 */
export const HURT_FLASH_REST = -0.16;

/** Hits on one target within this time add up in a single number instead of piling up. */
const MERGE_WINDOW = 0.32;
const MAX_DAMAGE_NUMBERS = 24;
const MAX_CORPSES = 20;

/** 12345 -> "1.2万", so late-game numbers stay as narrow as early ones. */
export function formatAmount(n: number): string {
  if (n < 10000) return String(Math.round(n));
  return `${(Math.floor(n / 1000) / 10).toFixed(1)}万`;
}

export function addDamageNumber(
  state: RuntimeState,
  targetUid: number,
  x: number,
  y: number,
  amount: number,
  opts: { crit?: boolean; fromHero?: boolean; resisted?: boolean } = {},
): void {
  const crit = !!opts.crit;
  const list = state.damageNumbers;
  if (!crit) {
    const recent = list.find((d) => d.uid === targetUid && !d.crit && d.age < MERGE_WINDOW);
    if (recent) {
      recent.amount += amount;
      recent.fromHero = recent.fromHero || !!opts.fromHero;
      recent.resisted = recent.resisted && !!opts.resisted;
      return;
    }
  }
  if (list.length >= MAX_DAMAGE_NUMBERS) {
    // Critical hits matter most, so an ordinary number makes room first
    const drop = list.findIndex((d) => !d.crit);
    list.splice(Math.max(0, drop), 1);
  }
  list.push({
    uid: targetUid,
    x: x + (Math.random() - 0.5) * 12,
    y,
    amount,
    crit,
    fromHero: !!opts.fromHero,
    resisted: !!opts.resisted,
    age: 0,
    life: crit ? 0.95 : 0.7,
  });
}

/** Leaves a short dissolve where a killed enemy stood. */
export function addCorpse(state: RuntimeState, enemy: EnemyUnit): void {
  if (state.corpses.length >= MAX_CORPSES) state.corpses.shift();
  state.corpses.push({
    archetype: enemy.archetype,
    skin: enemy.skin,
    x: enemy.x,
    y: enemy.y,
    age: 0,
    life: enemy.isBoss ? 0.75 : enemy.isElite ? 0.5 : 0.34,
  });
}

/**
 * Freezes combat for a moment. Reserved for ultimates and boss kills: towers land hits so often
 * that freezing on each of them would feel like lag.
 */
export function triggerHitStop(state: RuntimeState, seconds: number, shake: number): void {
  state.hitStop = Math.max(state.hitStop, seconds);
  state.shake = Math.max(state.shake, shake);
}

/** Ages the purely visual feedback; runs even while combat is frozen or paused. */
export function updateFeedback(state: RuntimeState, rawDt: number): void {
  for (let i = state.damageNumbers.length - 1; i >= 0; i--) {
    const d = state.damageNumbers[i];
    d.age += rawDt;
    d.y -= (d.crit ? 26 : 34) * rawDt;
    if (d.age >= d.life) state.damageNumbers.splice(i, 1);
  }
  for (let i = state.corpses.length - 1; i >= 0; i--) {
    state.corpses[i].age += rawDt;
    if (state.corpses[i].age >= state.corpses[i].life) state.corpses.splice(i, 1);
  }
}
