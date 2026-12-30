import { PALETTE } from '../config/palette';
import { areAffairsOpen, getAffairCost } from '../core/affairs';
import { BAG_SECONDS, findFrontEnemy, FOCUS_SECONDS, isFocused } from '../core/command';
import { LayoutMetrics, Rect } from '../core/layout';
import { EnemyUnit, LootBag, RuntimeState } from '../core/state';
import { TipId } from '../types';
import { drawPointer } from './guide';
import { drawLine, drawToyCard } from './widgets';

type G = CanvasRenderingContext2D;

function drawCorners(g: G, r: number, arm: number): void {
  g.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.moveTo(sx * r, sy * (r - arm));
    g.lineTo(sx * r, sy * r);
    g.lineTo(sx * (r - arm), sy * r);
  }
  g.stroke();
}

/** Around the enemy at the origin: a full target while it is marked, thin corners as an offer. */
export function drawFocusMark(g: G, state: RuntimeState, enemy: EnemyUnit, size: number, nowSec: number): void {
  const r = size * 0.5 + 3;
  if (isFocused(state, enemy)) {
    const left = state.focusTimer / FOCUS_SECONDS;
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 5.5;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = PALETTE.creamSoft;
    g.lineWidth = 3;
    g.stroke();
    // The red part shrinks with the time that is left
    g.strokeStyle = PALETTE.coral;
    g.lineWidth = 3.4;
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    g.stroke();
    const tick = r + 3 + Math.sin(nowSec * 9) * 1.5;
    g.fillStyle = PALETTE.coral;
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(tick - 6, 0);
      g.lineTo(tick + 3, -4);
      g.lineTo(tick + 3, 4);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
    return;
  }
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const breath = r + Math.sin(nowSec * 4) * 1.5;
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 4;
  drawCorners(g, breath, 7);
  g.strokeStyle = PALETTE.gold;
  g.lineWidth = 2;
  drawCorners(g, breath, 7);
  g.restore();
}

/** The enemy that carries the offer corners: only while an order is ready. */
export function getOfferedEnemy(state: RuntimeState): EnemyUnit | null {
  return state.focusCd <= 0 && state.subPhase === 'combat' ? findFrontEnemy(state) : null;
}

function drawBag(g: G, bag: LootBag, nowSec: number): void {
  const left = BAG_SECONDS - bag.age;
  // Jumps out when it falls, blinks before it is collected
  const pop = Math.min(1, bag.age / 0.25);
  const hop = Math.sin(pop * Math.PI) * 14 + Math.max(0, Math.sin(nowSec * 5 + bag.x)) * 2;
  g.save();
  if (left < 1.6) g.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(left * 7));
  g.translate(bag.x, bag.y);
  g.fillStyle = PALETTE.contactShadow;
  g.beginPath();
  g.ellipse(0, 11, 12, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.translate(0, -hop);
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.strokeStyle = PALETTE.ink;
  g.fillStyle = PALETTE.coral;
  g.beginPath();
  g.moveTo(-5, -5);
  g.bezierCurveTo(-15, 1, -14, 12, 0, 12);
  g.bezierCurveTo(14, 12, 15, 1, 5, -5);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-5, -5);
  g.lineTo(-8, -12);
  g.lineTo(-2, -9);
  g.lineTo(2, -13);
  g.lineTo(4, -9);
  g.lineTo(8, -11);
  g.lineTo(5, -5);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.gold;
  g.fillRect(-6, -6.5, 12, 3);
  // Coin with a square hole
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(0, 4, 5.4, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.ink;
  g.fillRect(-1.6, 2.4, 3.2, 3.2);
  g.restore();
}

export function drawLoot(g: G, state: RuntimeState, nowSec: number): void {
  for (const bag of state.loot) drawBag(g, bag, nowSec);
}

const TIPS: Record<TipId, string> = {
  focus: '点敌人：众塔集火，伤害 +25%',
  loot: '点钱袋：不捡只得一半金',
  affairs: '城头军务：屯田换长期收入',
};

/** Points at an enemy or a purse until the player has tapped one for the first time. */
export function drawCommandTip(g: G, state: RuntimeState, L: LayoutMetrics, nowSec: number): void {
  if (state.guide || state.drag || state.battleModal !== 'none' || state.selectedTowerSlot !== null) return;
  const { tipsSeen } = state.save;
  let tip: TipId;
  let at: { x: number; y: number } | null = null;
  if (!tipsSeen.includes('loot') && state.loot.length > 0) {
    tip = 'loot';
    at = state.loot[0];
  } else {
    tip = 'focus';
    // Once the enemy has walked in, so that the note has room above it
    const enemy = tipsSeen.includes('focus') ? null : getOfferedEnemy(state);
    if (enemy && enemy.y > L.spawnY + 44) at = enemy;
  }
  // The wall waits for a quiet moment in which the first farm can be paid
  if (
    !at &&
    !tipsSeen.includes('affairs') &&
    state.subPhase === 'prep' &&
    !state.challenge.active &&
    state.pickPanel === 'none' &&
    areAffairsOpen(state) &&
    state.gold >= getAffairCost(state, 'farm')
  ) {
    tip = 'affairs';
    at = { x: L.btnAffairs.x + L.btnAffairs.w * 0.5, y: L.btnAffairs.y + L.btnAffairs.h * 0.5 };
  }
  if (!at) return;
  const w = 196;
  const card: Rect = {
    x: Math.max(8, Math.min(L.W - w - 8, at.x - w * 0.5)),
    y: Math.max(L.battleTop + 4, at.y - 66),
    w,
    h: 28,
  };
  drawToyCard(g, card, PALETTE.goldSoft, PALETTE.coral, 9, 2);
  drawLine(g, TIPS[tip], card.x + w * 0.5, card.y + 14.5, w - 12, 13, PALETTE.ink, 'center');
  const pressed = (nowSec % 1.2) / 1.2 < 0.5;
  drawPointer(g, at.x + 10, at.y + 8 + (pressed ? 0 : 5), pressed);
}
