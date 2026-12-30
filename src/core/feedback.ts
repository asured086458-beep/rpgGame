import { EnemyUnit, RuntimeState, WaveBanner } from './state';

/** How long the picture of each ultimate lasts; the mage's storm goes on as long as it strikes. */
const ULT_FX_LIFE = { shield: 1.7, ranger: 2, mage: 1.6 };
/**
 * A cast this long after the previous one is shown in full. In real seconds, so it stays below the
 * usual gap of about 8 seconds between two ultimates at double speed as well.
 */
const ULT_REST = 3.5;
const MAX_ULT_FX = 4;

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

export function showToast(state: RuntimeState, text: string): void {
  state.toastText = text;
  state.toastTimer = 2.2;
}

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
    for (let i = 0; i < list.length; i++) {
      const recent = list[i];
      if (recent.uid === targetUid && !recent.crit && recent.age < MERGE_WINDOW) {
        recent.amount += amount;
        recent.fromHero = recent.fromHero || !!opts.fromHero;
        recent.resisted = recent.resisted && !!opts.resisted;
        return;
      }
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

export function startUltFx(state: RuntimeState): void {
  const { id, promotion, x, y, inChallenge } = state.hero;
  const grand = state.ultFxRest <= 0;
  state.ultFxRest = ULT_REST;
  // The oldest entry of a mage carries the running storm, so the second oldest makes room
  if (state.ultFx.length >= MAX_ULT_FX) state.ultFx.splice(1, 1);
  state.ultFx.push({
    heroId: id,
    promotion,
    grand,
    seed: Math.floor(Math.random() * 100),
    x,
    y,
    away: inChallenge,
    age: 0,
    life: ULT_FX_LIFE[id],
  });
  // Freezing and shaking on every cast of a quick series would only feel like stutter
  if (grand) triggerHitStop(state, 0.1, 0.3);
  else triggerHitStop(state, 0, 0.1);
}

/** Jagged bolt from the storm clouds to the ground, with one side branch. */
export function addSkyBolt(state: RuntimeState, x: number, top: number, y: number, color: string): void {
  const steps = 7;
  const lean = (Math.random() - 0.5) * 46;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const jag = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 22;
    points.push({ x: x + lean * (1 - t) + jag, y: top + (y - top) * t });
  }
  const from = points[2 + Math.floor(Math.random() * 3)];
  const side = Math.random() < 0.5 ? -1 : 1;
  const reach = (y - top) * 0.14;
  const branch = [
    from,
    { x: from.x + side * (9 + Math.random() * 8), y: from.y + reach },
    { x: from.x + side * (16 + Math.random() * 14), y: from.y + reach * 2 },
  ];
  state.arcs.push({ points, branch, color, age: 0, life: 0.26 });
}

/** Shows a non-blocking scroll banner at the top of the battlefield for major wave moments. */
export function showWaveBanner(state: RuntimeState, banner: Omit<WaveBanner, 'age'>): void {
  state.waveBanner = { ...banner, age: 0 };
}

/** Ages the purely visual feedback; runs even while combat is frozen or paused. */
export function updateFeedback(state: RuntimeState, rawDt: number, minY = 0): void {
  if (state.waveBanner) {
    state.waveBanner.age += rawDt;
    if (state.waveBanner.age >= state.waveBanner.life) state.waveBanner = null;
  }
  if (state.ultFxRest > 0) state.ultFxRest = Math.max(0, state.ultFxRest - rawDt);
  const ultFx = state.ultFx;
  for (let i = ultFx.length - 1; i >= 0; i--) {
    const fx = ultFx[i];
    fx.age += rawDt;
    const carriesStorm = i === 0 && state.hero.ultActiveTimer > 0;
    if (fx.age >= fx.life && !carriesStorm) ultFx.splice(i, 1);
  }
  const dmgList = state.damageNumbers;
  for (let i = dmgList.length - 1; i >= 0; i--) {
    const d = dmgList[i];
    d.age += rawDt;
    d.y = Math.max(minY, d.y - (d.crit ? 26 : 34) * rawDt);
    if (d.age >= d.life) {
      const last = dmgList.length - 1;
      if (i !== last) dmgList[i] = dmgList[last];
      dmgList.pop();
    }
  }
  const corpses = state.corpses;
  for (let i = corpses.length - 1; i >= 0; i--) {
    const c = corpses[i];
    c.age += rawDt;
    if (c.age >= c.life) {
      const last = corpses.length - 1;
      if (i !== last) corpses[i] = corpses[last];
      corpses.pop();
    }
  }
}
