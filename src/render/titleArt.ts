import { PALETTE } from '../config/palette';
import { LayoutMetrics } from '../core/layout';
import { random, RandomSource } from '../core/rng';
import { roundRectPath } from './characters';
import { setFont } from './text';

const TAU = Math.PI * 2;

/** Height of the controls below the picture, from panelTop to the lower edge of the last row. */
const PANELS_HEIGHT = 282;

export interface TitleAnchors {
  titleY: number;
  /** Center of the hero sprite. */
  heroY: number;
  heroSize: number;
  /** Center of the plinth under the hero. */
  plinthY: number;
  panelTop: number;
  towerScale: number;
}

/** Positions shared by the painted picture and the live hero in front of it. */
export function titleAnchors(L: LayoutMetrics): TitleAnchors {
  const titleY = L.hudTop + 12;
  // Tall screens get a taller picture instead of an empty strip at the bottom
  const slack = L.safeBottom - (titleY + 264 + PANELS_HEIGHT);
  const extra = Math.max(0, Math.min(110, slack * 0.6));
  const plinthY = titleY + 204 + extra;
  const heroSize = 108 + extra * 0.3;
  return {
    titleY,
    heroY: plinthY - heroSize * 0.39,
    heroSize,
    plinthY,
    panelTop: titleY + 264 + extra,
    towerScale: 0.84 + extra * 0.0042,
  };
}

/** A ridge of steep Shu peaks, dark at the top and lost in mist at its foot. */
function drawRidge(
  g: CanvasRenderingContext2D,
  L: LayoutMetrics,
  peaks: Array<[number, number, number]>,
  foot: number,
  color: string,
  mist: string,
): void {
  for (const [x, top, w] of peaks) {
    const h = foot - top;
    const fill = g.createLinearGradient(0, top, 0, foot);
    fill.addColorStop(0, color);
    fill.addColorStop(1, mist);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x - w, foot);
    g.bezierCurveTo(x - w * 0.62, foot - h * 0.3, x - w * 0.5, top + h * 0.12, x - w * 0.12, top);
    g.quadraticCurveTo(x + w * 0.12, top - h * 0.02, x + w * 0.24, top + h * 0.16);
    g.bezierCurveTo(x + w * 0.5, top + h * 0.34, x + w * 0.66, foot - h * 0.3, x + w, foot);
    g.closePath();
    g.fill();
    // Lit left flank
    g.fillStyle = 'rgba(255, 255, 255, 0.13)';
    g.beginPath();
    g.moveTo(x - w * 0.12, top);
    g.quadraticCurveTo(x - w * 0.3, top + h * 0.3, x - w * 0.52, foot);
    g.lineTo(x - w * 0.18, foot);
    g.quadraticCurveTo(x - w * 0.1, top + h * 0.4, x - w * 0.12, top);
    g.fill();
  }
}

function drawCloud(g: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number): void {
  g.fillStyle = `rgba(255, 252, 245, ${alpha})`;
  g.beginPath();
  g.ellipse(x, y, 34 * s, 7 * s, 0, 0, TAU);
  g.ellipse(x - 14 * s, y - 5 * s, 14 * s, 8 * s, 0, 0, TAU);
  g.ellipse(x + 8 * s, y - 7 * s, 17 * s, 10 * s, 0, 0, TAU);
  g.fill();
}

function drawRoof(g: CanvasRenderingContext2D, cx: number, y: number, half: number, h: number): void {
  g.fillStyle = '#4A3A2C';
  g.beginPath();
  g.moveTo(cx - half, y);
  g.quadraticCurveTo(cx - half * 0.66, y - h * 0.2, cx - half * 0.52, y - h);
  g.lineTo(cx + half * 0.52, y - h);
  g.quadraticCurveTo(cx + half * 0.66, y - h * 0.2, cx + half, y);
  g.lineTo(cx + half * 0.9, y + 3.5);
  g.lineTo(cx - half * 0.9, y + 3.5);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255, 241, 199, 0.22)';
  g.lineWidth = 1;
  for (let i = -5; i <= 5; i++) {
    g.beginPath();
    g.moveTo(cx + i * half * 0.095, y - h + 1);
    g.lineTo(cx + i * half * 0.165, y + 2);
    g.stroke();
  }
  g.fillStyle = PALETTE.goldDark;
  g.fillRect(cx - half * 0.54, y - h - 2.4, half * 1.08, 3);
  g.fillStyle = PALETTE.coralDark;
  g.fillRect(cx - half * 0.86, y + 2.6, half * 1.72, 2);
}

/** The gate tower of the pass; baseY is the ground in front of it. */
function drawGateTower(g: CanvasRenderingContext2D, cx: number, baseY: number): void {
  // City wall to both sides
  const wall = g.createLinearGradient(0, baseY - 62, 0, baseY);
  wall.addColorStop(0, '#D6C4A2');
  wall.addColorStop(1, '#AD9570');
  g.fillStyle = wall;
  g.beginPath();
  g.moveTo(cx - 132, baseY);
  g.lineTo(cx - 122, baseY - 56);
  g.lineTo(cx + 122, baseY - 56);
  g.lineTo(cx + 132, baseY);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(91, 68, 44, 0.16)';
  for (let row = 0; row < 7; row++) {
    for (let x = cx - 122 + (row % 2) * 9; x < cx + 116; x += 18) g.fillRect(x, baseY - 50 + row * 7.4, 15, 1);
  }
  for (let x = cx - 124; x < cx + 114; x += 17.6) {
    g.fillStyle = '#C2AD88';
    roundRectPath(g, x, baseY - 65, 11.5, 11, 1.5);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    g.fillRect(x + 1, baseY - 65, 9.5, 1.6);
  }
  // Gate
  g.fillStyle = PALETTE.woodDark;
  g.beginPath();
  g.moveTo(cx - 29, baseY);
  g.lineTo(cx - 29, baseY - 28);
  g.arc(cx, baseY - 28, 29, Math.PI, 0);
  g.lineTo(cx + 29, baseY);
  g.closePath();
  g.fill();
  g.fillStyle = '#3B2E25';
  g.beginPath();
  g.moveTo(cx - 24, baseY);
  g.lineTo(cx - 24, baseY - 27);
  g.arc(cx, baseY - 27, 24, Math.PI, 0);
  g.lineTo(cx + 24, baseY);
  g.closePath();
  g.fill();

  // Two storeys with curved roofs
  const storey = (y: number, half: number, h: number) => {
    g.fillStyle = '#B5512F';
    g.fillRect(cx - half, y - h, half * 2, h);
    const bays = Math.round(half / 11);
    const step = (half * 2) / bays;
    for (let i = 0; i < bays; i++) {
      g.fillStyle = PALETTE.goldSoft;
      roundRectPath(g, cx - half + i * step + 3, y - h + 4, step - 6, h - 7, 1.5);
      g.fill();
      g.fillStyle = PALETTE.wood;
      g.fillRect(cx - half + i * step + step * 0.5 - 0.6, y - h + 4, 1.2, h - 7);
    }
    g.fillStyle = PALETTE.woodDark;
    g.fillRect(cx - half - 4, y - 2.5, half * 2 + 8, 3.5);
  };
  storey(baseY - 57, 72, 24);
  drawRoof(g, cx, baseY - 81, 98, 17);
  storey(baseY - 97, 50, 18);
  drawRoof(g, cx, baseY - 115, 74, 19);

  for (const side of [-1, 1]) {
    // Lanterns under the eaves and banners on the wall
    const lx = cx + side * 80;
    g.strokeStyle = PALETTE.woodDark;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(lx, baseY - 78);
    g.lineTo(lx, baseY - 72);
    g.stroke();
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.ellipse(lx, baseY - 67, 5, 6, 0, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.gold;
    g.fillRect(lx - 2.5, baseY - 73.4, 5, 1.8);
    g.fillRect(lx - 2.5, baseY - 62, 5, 1.8);

    const bx = cx + side * 110;
    g.fillStyle = PALETTE.woodDark;
    g.fillRect(bx - 1, baseY - 104, 2, 50);
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.moveTo(bx, baseY - 103);
    g.quadraticCurveTo(bx + side * 12, baseY - 107, bx + side * 24, baseY - 100);
    g.lineTo(bx + side * 18, baseY - 92);
    g.lineTo(bx + side * 24, baseY - 83);
    g.quadraticCurveTo(bx + side * 12, baseY - 90, bx, baseY - 85);
    g.closePath();
    g.fill();
  }
}

/** Plank road along the cliffs at both edges of the picture. */
function drawCliffRoad(g: CanvasRenderingContext2D, L: LayoutMetrics, side: -1 | 1, top: number, foot: number): void {
  const x = (d: number) => (side < 0 ? d : L.W - d);
  const rock = g.createLinearGradient(0, top, 0, foot);
  rock.addColorStop(0, '#7F9484');
  rock.addColorStop(1, '#A9BFA6');
  g.fillStyle = rock;
  g.beginPath();
  g.moveTo(x(-4), top);
  g.lineTo(x(26), top + 12);
  g.lineTo(x(20), top + 52);
  g.lineTo(x(46), top + 84);
  g.lineTo(x(38), top + 122);
  g.lineTo(x(70), foot);
  g.lineTo(x(-4), foot);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.16)';
  g.beginPath();
  g.moveTo(x(4), top + 4);
  g.lineTo(x(26), top + 12);
  g.lineTo(x(20), top + 52);
  g.lineTo(x(8), top + 40);
  g.closePath();
  g.fill();

  const y0 = top + 92;
  const y1 = top + 116;
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 1.6;
  for (let i = 0; i <= 5; i++) {
    const px = x(4 + i * 11);
    const py = y0 + ((y1 - y0) * i) / 5;
    g.beginPath();
    g.moveTo(px, py - 11);
    g.lineTo(px, py + 13);
    g.stroke();
  }
  g.lineWidth = 4;
  g.strokeStyle = PALETTE.wood;
  g.beginPath();
  g.moveTo(x(-2), y0 - 1);
  g.lineTo(x(62), y1 + 1);
  g.stroke();
  g.lineWidth = 1.4;
  g.strokeStyle = PALETTE.woodLight;
  g.beginPath();
  g.moveTo(x(-2), y0 - 10);
  g.lineTo(x(60), y1 - 9);
  g.stroke();
}

function drawPineBranch(g: CanvasRenderingContext2D, x: number, y: number, side: -1 | 1): void {
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x - side * 22, y - 3, x - side * 46, y + 9);
  g.stroke();
  for (const [dx, dy, s] of [
    [12, -4, 1],
    [28, -2, 1.15],
    [44, 7, 0.95],
  ]) {
    g.fillStyle = '#4F7F62';
    g.beginPath();
    g.ellipse(x - side * dx, y + dy, 15 * s, 6 * s, 0, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.mintDeep;
    g.beginPath();
    g.ellipse(x - side * dx - 2, y + dy - 2, 11 * s, 3.4 * s, 0, 0, TAU);
    g.fill();
  }
}

/** The whole title screen behind the live controls: sky, peaks, pass, heading and hero plinth. */
export function paintTitleArt(g: CanvasRenderingContext2D, L: LayoutMetrics): void {
  const { titleY, plinthY, panelTop, towerScale } = titleAnchors(L);
  const rnd: RandomSource = { rng: 20 };
  const ground = plinthY - 14;

  const sky = g.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, '#F9DDB9');
  sky.addColorStop(0.45, '#FBEBD2');
  sky.addColorStop(1, '#F6EFE3');
  g.fillStyle = sky;
  g.fillRect(0, 0, L.W, L.H);

  const sunX = L.W * 0.82;
  const sunY = titleY + 104;
  const halo = g.createRadialGradient(sunX, sunY, 6, sunX, sunY, 88);
  halo.addColorStop(0, 'rgba(255, 197, 61, 0.55)');
  halo.addColorStop(1, 'rgba(255, 197, 61, 0)');
  g.fillStyle = halo;
  g.fillRect(sunX - 90, sunY - 90, 180, 180);
  g.fillStyle = '#FF9A62';
  g.beginPath();
  g.arc(sunX, sunY, 21, 0, TAU);
  g.fill();

  const y = titleY;
  drawRidge(g, L, [[40, y + 48, 66], [128, y + 66, 58], [262, y + 72, 60], [352, y + 44, 64]], ground, '#B9CDBF', '#F1EDDF');
  drawCloud(g, 96, y + 122, 1.1, 0.7);
  drawCloud(g, 306, y + 112, 1.2, 0.7);
  drawRidge(g, L, [[4, y + 84, 78], [92, y + 112, 60], [304, y + 106, 62], [392, y + 80, 76]], ground, '#8FB39B', '#D9E6D2');
  drawCliffRoad(g, L, -1, y + 92, ground + 8);
  drawCliffRoad(g, L, 1, y + 92, ground + 8);

  g.save();
  g.translate(L.W * 0.5, ground - 6);
  g.scale(towerScale, towerScale);
  drawGateTower(g, 0, 0);
  g.restore();
  drawCloud(g, 62, ground - 24, 1.2, 0.6);
  drawCloud(g, 334, ground - 18, 1.3, 0.6);

  // Foreground meadow; the panels below stand on it
  const meadow = g.createLinearGradient(0, ground - 12, 0, L.H);
  meadow.addColorStop(0, '#BFE0BF');
  meadow.addColorStop(0.35, PALETTE.mint);
  meadow.addColorStop(1, '#8CC398');
  g.fillStyle = meadow;
  g.beginPath();
  g.moveTo(0, ground + 2);
  g.quadraticCurveTo(L.W * 0.25, ground - 16, L.W * 0.5, ground - 8);
  g.quadraticCurveTo(L.W * 0.76, ground - 18, L.W, ground);
  g.lineTo(L.W, L.H);
  g.lineTo(0, L.H);
  g.closePath();
  g.fill();
  // Road from the gate to the viewer
  g.fillStyle = '#EBDFC8';
  g.beginPath();
  g.moveTo(L.W * 0.5 - 22, ground - 9);
  g.lineTo(L.W * 0.5 + 22, ground - 9);
  g.lineTo(L.W * 0.5 + 74, panelTop + 30);
  g.lineTo(L.W * 0.5 - 74, panelTop + 30);
  g.closePath();
  g.fill();
  for (let i = 0; i < 90; i++) {
    const px = random(rnd) * L.W;
    const py = ground + 8 + random(rnd) * (L.H - ground - 8);
    if (py < panelTop + 30 && Math.abs(px - L.W * 0.5) < 80) continue;
    g.fillStyle = i % 4 === 0 ? PALETTE.creamSoft : i % 4 === 1 ? PALETTE.mintDeep : '#93C99E';
    g.beginPath();
    g.ellipse(px, py, 2.6 + random(rnd) * 2, 1.3 + random(rnd), 0, 0, TAU);
    g.fill();
  }

  // Stone plinth under the hero
  const px = L.W * 0.5;
  const py = plinthY;
  g.fillStyle = PALETTE.contactShadow;
  g.beginPath();
  g.ellipse(px + 4, py + 9, 76, 15, 0, 0, TAU);
  g.fill();
  g.fillStyle = PALETTE.slateDark;
  g.beginPath();
  g.ellipse(px, py + 5, 72, 14, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#E3E5DD';
  g.beginPath();
  g.ellipse(px, py, 72, 14, 0, 0, TAU);
  g.fill();
  g.strokeStyle = PALETTE.slate;
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(px, py, 60, 10.5, 0, 0, TAU);
  g.stroke();

  drawPineBranch(g, L.W + 4, titleY + 6, 1);
  drawPineBranch(g, -4, titleY + 20, -1);
  drawHeading(g, L, titleY);
}

function drawHeading(g: CanvasRenderingContext2D, L: LayoutMetrics, titleY: number): void {
  const chars = ['蜀', '道', '守', '卫'];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  setFont(g, 50, '900');
  chars.forEach((ch, i) => {
    const x = L.W * 0.5 + (i - 1.5) * 59;
    const y = titleY + 27 + (i % 2 === 0 ? -2 : 3);
    g.strokeStyle = 'rgba(53, 41, 30, 0.28)';
    g.lineWidth = 12;
    g.strokeText(ch, x + 1.5, y + 4);
    g.strokeStyle = PALETTE.woodDark;
    g.lineWidth = 11;
    g.strokeText(ch, x, y);
    g.strokeStyle = PALETTE.goldSoft;
    g.lineWidth = 5;
    g.strokeText(ch, x, y);
    const fill = g.createLinearGradient(0, y - 24, 0, y + 24);
    fill.addColorStop(0, '#FF8A50');
    fill.addColorStop(1, PALETTE.coralDark);
    g.fillStyle = fill;
    g.fillText(ch, x, y);
  });
  const ribbon = { x: L.W * 0.5 - 122, y: titleY + 61, w: 244, h: 21 };
  g.fillStyle = 'rgba(91, 68, 44, 0.88)';
  roundRectPath(g, ribbon.x, ribbon.y, ribbon.w, ribbon.h, 10.5);
  g.fill();
  g.fillStyle = PALETTE.goldSoft;
  setFont(g, 11.5, '600');
  g.fillText('英雄走位救场 · 机关合成 · 秘境刷宝觉醒', L.W * 0.5, ribbon.y + 11);
}
