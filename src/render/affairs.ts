import {
  AFFAIR_ORDER,
  AFFAIRS,
  BOW_INTERVAL,
  FARM_INCOME,
  getTauntCount,
  TAUNT_INCOME,
  WALL_MAX_HP,
  WALL_REPAIR,
} from '../config/affairs';
import { PALETTE } from '../config/palette';
import {
  areAffairsOpen,
  getAffairBlock,
  getAffairCost,
  getBowSpots,
  getTauntWave,
  getWaveIncome,
} from '../core/affairs';
import { LayoutMetrics, Rect } from '../core/layout';
import { RuntimeState } from '../core/state';
import { AffairId } from '../types';
import { roundRectPath } from './characters';
import { drawShape } from './shapeCache';
import { clearHitsUnder, drawLine, drawToyButton, drawToyCard, UiActionTarget } from './widgets';

type G = CanvasRenderingContext2D;

/** Small crossbow at the origin, pointing up the road; it kicks back after a shot. */
function drawBow(g: G, x: number, y: number, cooldown: number): void {
  const kick = Math.max(0, cooldown - BOW_INTERVAL * 0.75) * 9;
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = PALETTE.ink;
  // Stand
  g.fillStyle = PALETTE.woodDark;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-9, 12);
  g.lineTo(-3, 0);
  g.lineTo(3, 0);
  g.lineTo(9, 12);
  g.closePath();
  g.fill();
  g.stroke();
  g.translate(0, kick);
  // Limbs and string
  for (const [color, width] of [[PALETTE.ink, 5.6], [PALETTE.coral, 3]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(-14, -2);
    g.quadraticCurveTo(0, -14, 14, -2);
    g.stroke();
  }
  g.strokeStyle = PALETTE.creamSoft;
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-14, -2);
  g.lineTo(0, 3);
  g.lineTo(14, -2);
  g.stroke();
  // Stock with the bolt on it
  g.fillStyle = PALETTE.wood;
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 1.4;
  g.beginPath();
  g.rect(-2.6, -10, 5.2, 19);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.moveTo(0, -17);
  g.lineTo(3.6, -9);
  g.lineTo(-3.6, -9);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Crossbows that were bought and the button for everything that is done from the wall. */
export function drawWallAffairs(g: G, state: RuntimeState, L: LayoutMetrics, hits: UiActionTarget[]): void {
  const { affairs } = state;
  const spots = getBowSpots(L);
  affairs.bowCds.forEach((cd, i) => drawBow(g, spots[i].x, spots[i].y, cd));
  if (!areAffairsOpen(state)) return;
  const sent = affairs.tauntNext;
  drawToyButton(g, hits, L.btnAffairs, sent ? '战书已下' : '城头军务', 'toggle_pick_panel', {
    payload: 'affairs',
    fill: sent ? PALETTE.coral : state.pickPanel === 'affairs' ? PALETTE.gold : PALETTE.goldSoft,
    textColor: sent ? PALETTE.creamSoft : PALETTE.ink,
    fontSize: 12.5,
    radius: 7,
  });
}

/** Banner on the back of an enemy that answered a war letter; the origin is the enemy. */
export function drawTauntFlag(g: G, size: number, nowSec: number): void {
  const x = size * 0.36;
  const top = -size * 0.62;
  const wave = Math.sin(nowSec * 7) * 1.8;
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x, size * 0.2);
  g.lineTo(x, top);
  g.stroke();
  g.fillStyle = PALETTE.coral;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x, top);
  g.lineTo(x + 14, top + 2 + wave);
  g.lineTo(x + 10, top + 7 + wave * 0.5);
  g.lineTo(x + 14, top + 12 + wave);
  g.lineTo(x, top + 11);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

function describeAffair(state: RuntimeState, id: AffairId): string {
  switch (id) {
    case 'farm':
      return `每波多收 ${FARM_INCOME} 金，越早越划算`;
    case 'taunt':
      return `第${getTauntWave(state)}波加${getTauntCount(getTauntWave(state))}敌，全歼每波+${TAUNT_INCOME}金`;
    case 'bow':
      return '射击逼近城门的敌军';
    case 'wall':
      return `城门修${WALL_REPAIR}，上限+${WALL_MAX_HP}`;
  }
}

/** Over the cabins; the duel arena has to stay in sight, so the panel moves above it. */
export function affairsPanelRect(state: RuntimeState, L: LayoutMetrics): Rect {
  const h = 148;
  const y = state.challenge.active ? L.duelBox.y - h - 4 : L.challengeBox.y + 98 - h;
  return { x: 8, y, w: L.W - 16, h };
}

/** Gold for later on the left, risk and the gate next to it. */
export function renderAffairsPanel(g: G, state: RuntimeState, L: LayoutMetrics, hits: UiActionTarget[]): void {
  const box = affairsPanelRect(state, L);
  clearHitsUnder(hits, box);
  drawToyCard(g, box, PALETTE.cream, PALETTE.coral, 11, 3);
  const income = getWaveIncome(state);
  const title = income > 0 ? `城头军务 · 每波军粮 +${income}金` : '城头军务 · 花在城上，还是花在塔上';
  drawLine(g, title, box.x + 12, box.y + 17, box.w - 84, 13, PALETTE.ink);
  drawToyButton(g, hits, { x: box.x + box.w - 62, y: box.y + 5, w: 54, h: 24 }, '收起', 'toggle_pick_panel', {
    payload: 'affairs',
    fill: PALETTE.canvas,
    textColor: PALETTE.ink,
    fontSize: 12,
    radius: 6,
    hitRect: { x: box.x + box.w - 70, y: box.y, w: 70, h: 33 },
  });

  const w = (box.w - 22) / 2;
  AFFAIR_ORDER.forEach((id, i) => {
    const def = AFFAIRS[id];
    const tile: Rect = { x: box.x + 8 + (i % 2) * (w + 6), y: box.y + 34 + Math.floor(i / 2) * 55, w, h: 50 };
    const sent = id === 'taunt' && state.affairs.tauntNext;
    const block = getAffairBlock(state, id);
    const cost = getAffairCost(state, id);
    const open = block === null && state.gold >= cost;
    drawToyCard(g, tile, sent ? PALETTE.goldSoft : PALETTE.creamSoft, sent ? PALETTE.coral : PALETTE.wood, 8, 1);
    drawLine(g, def.name, tile.x + 9, tile.y + 15, 34, 14, open || sent ? PALETTE.ink : PALETTE.inkSoft);
    const level = `${state.affairs.levels[id]}/${def.maxLevel}`;
    drawLine(g, level, tile.x + 43, tile.y + 15.5, 26, 11.5, PALETTE.woodDark, 'left', '600');

    const price = sent ? '点此收回' : block || (cost > 0 ? `${cost}金` : '不花钱');
    const pill: Rect = { x: tile.x + w - 82, y: tile.y + 5, w: 75, h: 20 };
    const fill = sent ? PALETTE.coral : open ? PALETTE.gold : PALETTE.canvas;
    drawShape(g, `price|${fill}`, pill, (c, b) => {
      c.fillStyle = fill;
      c.strokeStyle = PALETTE.wood;
      c.lineWidth = 1.2;
      roundRectPath(c, b.x, b.y, b.w, b.h, 6);
      c.fill();
      c.stroke();
    });
    const priceColor = sent ? PALETTE.creamSoft : open ? PALETTE.ink : PALETTE.inkSoft;
    drawLine(g, price, pill.x + pill.w * 0.5, pill.y + 10.5, pill.w - 6, 12, priceColor, 'center');
    drawLine(g, describeAffair(state, id), tile.x + 9, tile.y + 37, w - 16, 12, PALETTE.woodDark, 'left', '600');
    hits.push({ rect: tile, action: 'do_affair', payload: id });
  });
}
