import { PALETTE } from '../config/palette';
import { LayoutMetrics } from '../core/layout';
import { random, RandomSource } from '../core/rng';
import { roundRectPath } from './characters';

/**
 * The battlefield is painted by code instead of being shipped as pictures: it costs no package
 * size, stays sharp on every screen and always matches the tower slots, whose distance depends on
 * the screen height. Painting takes many draw calls, so scene.ts keeps the result in a canvas.
 */

const TAU = Math.PI * 2;

type PropKind = 'bamboo' | 'blossom' | 'maple' | 'stump' | 'pine' | 'lantern' | 'rock';

interface FieldTheme {
  groundTop: string;
  groundBottom: string;
  /** Soft patches on the ground. */
  patchLight: string;
  patchDark: string;
  /** Grass, leaves or snow along the roads. */
  tuft: string;
  tuftLight: string;
  roadEdge: string;
  roadJoint: string;
  slabs: [string, string, string];
  rock: string;
  rockLight: string;
  props: PropKind[];
  /** Small dots scattered over the ground: flowers, leaves or snow. */
  specks: string[];
}

/** Spring valley, autumn ridge and snowy pass; the match moves on every five waves. */
export const FIELD_THEMES: FieldTheme[] = [
  {
    groundTop: '#B9DFBB',
    groundBottom: '#97CBA0',
    patchLight: 'rgba(222, 240, 205, 0.5)',
    patchDark: 'rgba(92, 146, 103, 0.2)',
    tuft: '#6FA878',
    tuftLight: '#8FC495',
    roadEdge: '#B49C78',
    roadJoint: '#C9B895',
    slabs: ['#E8DDC7', '#E1D4BB', '#EDE4D2'],
    rock: '#8E9A93',
    rockLight: '#BAC5BE',
    props: ['bamboo', 'rock', 'blossom', 'bamboo', 'lantern'],
    specks: ['#FAF6EE', '#FFD98A', '#F5B79C'],
  },
  {
    groundTop: '#E6CF9A',
    groundBottom: '#D3B47C',
    patchLight: 'rgba(250, 232, 184, 0.5)',
    patchDark: 'rgba(158, 112, 58, 0.18)',
    tuft: '#B58A4A',
    tuftLight: '#D1A65F',
    roadEdge: '#A08560',
    roadJoint: '#CDB993',
    slabs: ['#EEE2CB', '#E7D8BD', '#F2E8D5'],
    rock: '#9C8D7A',
    rockLight: '#C7B9A4',
    props: ['maple', 'rock', 'stump', 'maple', 'lantern'],
    specks: ['#E8743C', '#D9542B', '#F2B544'],
  },
  {
    groundTop: '#E9EFEC',
    groundBottom: '#CBD9D6',
    patchLight: 'rgba(255, 255, 255, 0.65)',
    patchDark: 'rgba(110, 140, 142, 0.18)',
    tuft: '#F7FAF8',
    tuftLight: '#FFFFFF',
    roadEdge: '#8F9A9A',
    roadJoint: '#BFC8C6',
    slabs: ['#D9D8D1', '#CFD0CA', '#E1DFD9'],
    rock: '#7E8C8E',
    rockLight: '#F3F7F6',
    props: ['pine', 'rock', 'lantern', 'pine', 'rock'],
    specks: ['#FFFFFF', '#F7FAF8', '#B7CBCB'],
  },
];

export function getFieldThemeIndex(wave: number): number {
  return Math.floor((Math.max(1, wave) - 1) / 5) % FIELD_THEMES.length;
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}

function poly(g: CanvasRenderingContext2D, points: number[], fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}

function drawTuft(g: CanvasRenderingContext2D, x: number, y: number, s: number, theme: FieldTheme): void {
  ellipse(g, x, y, 4.2 * s, 2.4 * s, theme.tuft);
  ellipse(g, x - 0.8 * s, y - 0.9 * s, 2.8 * s, 1.5 * s, theme.tuftLight);
}

function drawRock(g: CanvasRenderingContext2D, x: number, y: number, s: number, theme: FieldTheme): void {
  ellipse(g, x + 2 * s, y + 1 * s, 15 * s, 4.5 * s, PALETTE.contactShadow);
  const stone = (ox: number, oy: number, k: number) => {
    const at = (px: number, py: number) => [x + (ox + px * k) * s, y + (oy + py * k) * s];
    poly(g, [...at(-11, 0), ...at(-9, -9), ...at(-2, -14), ...at(7, -11), ...at(11, -3), ...at(9, 1)], theme.rock);
    poly(g, [...at(-9, -9), ...at(-2, -14), ...at(7, -11), ...at(1, -7), ...at(-6, -5)], theme.rockLight);
  };
  stone(4, -1, 0.8);
  stone(-5, 1, 0.62);
}

/** Round toy-like tree crowns: a dark base, a lit middle and a highlight at the upper left. */
function drawCrown(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  dark: string,
  mid: string,
  light: string,
): void {
  ellipse(g, x, y, r, r * 0.88, dark);
  ellipse(g, x - r * 0.1, y - r * 0.12, r * 0.86, r * 0.74, mid);
  ellipse(g, x - r * 0.32, y - r * 0.38, r * 0.4, r * 0.28, light);
}

function drawTree(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  dark: string,
  mid: string,
  light: string,
): void {
  ellipse(g, x + 3 * s, y, 15 * s, 4.5 * s, PALETTE.contactShadow);
  poly(g, [x - 2.6 * s, y, x - 1.6 * s, y - 16 * s, x + 1.6 * s, y - 16 * s, x + 3 * s, y], PALETTE.wood);
  drawCrown(g, x + 7 * s, y - 17 * s, 8.5 * s, dark, mid, light);
  drawCrown(g, x - 7 * s, y - 18 * s, 9 * s, dark, mid, light);
  drawCrown(g, x, y - 26 * s, 10.5 * s, dark, mid, light);
}

function drawBamboo(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ellipse(g, x + 2 * s, y, 14 * s, 4.2 * s, PALETTE.contactShadow);
  g.lineCap = 'butt';
  const stalks: Array<[number, number, number]> = [
    [-7, 32, -2.5],
    [0, 39, 0.5],
    [7, 30, 3],
  ];
  for (const [ox, h, lean] of stalks) {
    const segments = 4;
    for (let i = 0; i < segments; i++) {
      const y0 = y - (i * h * s) / segments;
      const y1 = y - ((i + 1) * h * s) / segments + 1.1 * s;
      const x0 = x + (ox + (lean * i) / segments) * s;
      const x1 = x + (ox + (lean * (i + 1)) / segments) * s;
      g.strokeStyle = PALETTE.mintForest;
      g.lineWidth = 3.4 * s;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.strokeStyle = PALETTE.mint;
      g.lineWidth = 1 * s;
      g.beginPath();
      g.moveTo(x0 - 0.8 * s, y0 - 0.5 * s);
      g.lineTo(x1 - 0.8 * s, y1 + 0.5 * s);
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const ly = y - h * s * (0.55 + i * 0.11);
      const side = i % 2 === 0 ? 1 : -1;
      const lx = x + (ox + lean * 0.8) * s;
      g.fillStyle = i % 3 === 0 ? PALETTE.mintDeep : PALETTE.mintForest;
      g.beginPath();
      g.moveTo(lx, ly);
      g.quadraticCurveTo(lx + side * 5 * s, ly - 3.5 * s, lx + side * 10 * s, ly + 1.8 * s);
      g.quadraticCurveTo(lx + side * 5 * s, ly + 1.6 * s, lx, ly);
      g.fill();
    }
  }
}

function drawPine(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ellipse(g, x + 3 * s, y, 14 * s, 4.4 * s, PALETTE.contactShadow);
  g.fillStyle = PALETTE.wood;
  g.fillRect(x - 2 * s, y - 8 * s, 4 * s, 8 * s);
  for (let i = 0; i < 3; i++) {
    const by = y - (6 + i * 9.5) * s;
    const w = (14 - i * 3.2) * s;
    const h = 13 * s;
    poly(g, [x - w, by, x, by - h, x + w, by, x + w * 0.5, by + 2.4 * s, x, by, x - w * 0.5, by + 2.4 * s], '#5F8A78');
    // Snow lies on the lit side
    poly(g, [x - w * 0.72, by - h * 0.28, x, by - h, x + w * 0.42, by - h * 0.58, x, by - h * 0.4], '#F7FAF8');
  }
}

function drawStump(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ellipse(g, x + 2 * s, y, 13 * s, 4.5 * s, PALETTE.contactShadow);
  g.fillStyle = PALETTE.wood;
  roundRectPath(g, x - 9 * s, y - 11 * s, 18 * s, 13 * s, 3 * s);
  g.fill();
  ellipse(g, x, y - 11 * s, 9 * s, 3.8 * s, PALETTE.canvas);
  g.strokeStyle = PALETTE.woodLight;
  g.lineWidth = 0.9 * s;
  g.beginPath();
  g.ellipse(x, y - 11 * s, 5 * s, 2 * s, 0, 0, TAU);
  g.stroke();
  ellipse(g, x + 11 * s, y - 2 * s, 3.4 * s, 2.6 * s, PALETTE.coral);
  ellipse(g, x + 10 * s, y - 3 * s, 1.2 * s, 0.8 * s, PALETTE.coralSoft);
}

function drawLantern(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  const glow = g.createRadialGradient(x, y - 16 * s, 1, x, y - 16 * s, 19 * s);
  glow.addColorStop(0, 'rgba(255, 197, 61, 0.55)');
  glow.addColorStop(1, 'rgba(255, 197, 61, 0)');
  g.fillStyle = glow;
  g.fillRect(x - 20 * s, y - 36 * s, 40 * s, 40 * s);
  ellipse(g, x + 2 * s, y, 10 * s, 3.4 * s, PALETTE.contactShadow);
  g.fillStyle = PALETTE.slateDark;
  roundRectPath(g, x - 7 * s, y - 4 * s, 14 * s, 5 * s, 1.5 * s);
  g.fill();
  g.fillStyle = PALETTE.slate;
  g.fillRect(x - 2.4 * s, y - 11 * s, 4.8 * s, 8 * s);
  g.fillStyle = PALETTE.slateDark;
  roundRectPath(g, x - 7 * s, y - 21 * s, 14 * s, 11 * s, 2 * s);
  g.fill();
  g.fillStyle = PALETTE.gold;
  roundRectPath(g, x - 4.4 * s, y - 19 * s, 8.8 * s, 7.4 * s, 1.5 * s);
  g.fill();
  poly(g, [x - 11 * s, y - 20 * s, x - 4 * s, y - 27 * s, x + 4 * s, y - 27 * s, x + 11 * s, y - 20 * s], PALETTE.slate);
  ellipse(g, x, y - 28 * s, 2.2 * s, 2.2 * s, PALETTE.slateLight);
}

function drawProp(
  g: CanvasRenderingContext2D,
  kind: PropKind,
  x: number,
  y: number,
  s: number,
  theme: FieldTheme,
): void {
  if (kind === 'bamboo') drawBamboo(g, x, y, s);
  else if (kind === 'blossom') drawTree(g, x, y, s, '#E39A86', '#F4BBA8', '#FFE1D4');
  else if (kind === 'maple') drawTree(g, x, y, s, '#C9552A', '#EB7C3F', '#FFC06B');
  else if (kind === 'pine') drawPine(g, x, y, s);
  else if (kind === 'stump') drawStump(g, x, y, s);
  else if (kind === 'lantern') drawLantern(g, x, y, s);
  else drawRock(g, x, y, s, theme);
}

function drawRoad(
  g: CanvasRenderingContext2D,
  L: LayoutMetrics,
  cx: number,
  rnd: RandomSource,
  theme: FieldTheme,
): void {
  const x = cx - L.laneWidth * 0.5;
  const top = L.battleTop + 6;
  const h = L.gateY - top + 6;

  g.fillStyle = theme.roadEdge;
  roundRectPath(g, x - 2, top, L.laneWidth + 4, h, 5);
  g.fill();
  g.fillStyle = theme.roadJoint;
  g.fillRect(x, top, L.laneWidth, h);

  // Staggered slabs: rows with two and three stones alternate
  const rowH = 17;
  for (let row = 0, y = top + 1; y < top + h; row++, y += rowH) {
    const cuts = row % 2 === 0 ? [0, 0.36, 0.7, 1] : [0, 0.55, 1];
    for (let i = 0; i < cuts.length - 1; i++) {
      const shift = i === 0 ? 0 : (random(rnd) - 0.5) * 3;
      const x0 = x + cuts[i] * L.laneWidth + 0.8 + shift;
      const x1 = x + cuts[i + 1] * L.laneWidth - 0.8;
      const slabH = Math.min(rowH - 1.6, top + h - y);
      g.fillStyle = theme.slabs[Math.floor(random(rnd) * 3)];
      roundRectPath(g, x0, y, x1 - x0, slabH, 2.6);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.4)';
      g.fillRect(x0 + 2, y + 0.8, x1 - x0 - 4, 1);
    }
  }

  // The road lies slightly below the ground: shade at the upper left, light at the right
  const shade = g.createLinearGradient(x, 0, x + L.laneWidth, 0);
  shade.addColorStop(0, 'rgba(91, 68, 44, 0.24)');
  shade.addColorStop(0.14, 'rgba(91, 68, 44, 0)');
  shade.addColorStop(0.92, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
  g.fillStyle = shade;
  g.fillRect(x, top, L.laneWidth, h);

  for (let y = top + 14; y < L.gateY - 4; y += 9 + random(rnd) * 13) {
    const left = random(rnd) < 0.5;
    drawTuft(g, left ? x - 2 : x + L.laneWidth + 2, y, 0.75 + random(rnd) * 0.5, theme);
  }
}

/** The mouth of the pass from which the enemies come: cliffs with a glowing gate. */
function drawSpawnGate(g: CanvasRenderingContext2D, L: LayoutMetrics, cx: number): void {
  const top = L.battleTop;
  const floor = L.spawnY + 5;
  // Cave
  g.fillStyle = '#3B2E25';
  g.beginPath();
  g.moveTo(cx - 21, floor);
  g.lineTo(cx - 21, top + 14);
  g.quadraticCurveTo(cx, top + 2, cx + 21, top + 14);
  g.lineTo(cx + 21, floor);
  g.closePath();
  g.fill();
  const glow = g.createRadialGradient(cx, floor - 5, 1, cx, floor - 5, 20);
  glow.addColorStop(0, 'rgba(255, 107, 53, 0.85)');
  glow.addColorStop(0.5, 'rgba(212, 77, 28, 0.4)');
  glow.addColorStop(1, 'rgba(212, 77, 28, 0)');
  g.fillStyle = glow;
  g.fillRect(cx - 21, top + 5, 42, floor - top - 5);
  // The light fades out over the road
  const fade = g.createLinearGradient(0, floor, 0, floor + 22);
  fade.addColorStop(0, 'rgba(255, 107, 53, 0.32)');
  fade.addColorStop(1, 'rgba(255, 107, 53, 0)');
  g.fillStyle = fade;
  g.fillRect(cx - 21, floor, 42, 22);
  // Posts and roof
  for (const side of [-1, 1]) {
    g.fillStyle = PALETTE.woodDark;
    roundRectPath(g, cx + side * 24 - 3.5, top + 9, 7, floor - top - 7, 2);
    g.fill();
    g.fillStyle = PALETTE.wood;
    g.fillRect(cx + side * 24 - 2.4, top + 10, 1.8, floor - top - 10);
  }
  g.fillStyle = '#4A3726';
  g.beginPath();
  g.moveTo(cx - 34, top + 13);
  g.quadraticCurveTo(cx - 22, top + 11, cx - 17, top + 3);
  g.lineTo(cx + 17, top + 3);
  g.quadraticCurveTo(cx + 22, top + 11, cx + 34, top + 13);
  g.lineTo(cx + 27, top + 15.5);
  g.lineTo(cx - 27, top + 15.5);
  g.closePath();
  g.fill();
  g.fillStyle = PALETTE.coralDark;
  g.fillRect(cx - 19, top + 2, 38, 2.6);
  ellipse(g, cx, top + 10.5, 4.2, 4.2, PALETTE.coral);
  ellipse(g, cx - 1, top + 9.4, 1.5, 1.2, PALETTE.goldSoft);
}

function drawCliffs(g: CanvasRenderingContext2D, L: LayoutMetrics, rnd: RandomSource, theme: FieldTheme): void {
  const base = L.battleTop;
  const step = 17;
  for (let x = 0; x < L.W + step; x += step) {
    const nearRoad = L.laneCenters.some((cx) => Math.abs(cx - x) < L.laneWidth * 0.5 + 2);
    const h = nearRoad ? 8 : 15 + random(rnd) * 9;
    const w = step * (0.85 + random(rnd) * 0.35);
    poly(g, [x - w, base - 2, x - w * 0.8, base + h * 0.7, x - w * 0.1, base + h, x + w * 0.7, base + h * 0.75, x + w, base - 2], theme.rock);
    poly(g, [x - w * 0.8, base - 2, x - w * 0.6, base + h * 0.42, x + w * 0.05, base + h * 0.58, x + w * 0.4, base - 2], theme.rockLight);
  }
}

function drawSlotBase(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dual: boolean): void {
  g.fillStyle = PALETTE.contactShadow;
  roundRectPath(g, x + 2, y + 4, w, h, 9);
  g.fill();
  // Side of the plinth, then its top
  g.fillStyle = dual ? PALETTE.wood : PALETTE.slateDark;
  roundRectPath(g, x, y + 1, w, h, 8);
  g.fill();
  g.fillStyle = dual ? PALETTE.canvas : PALETTE.slateLight;
  roundRectPath(g, x + 1.2, y, w - 2.4, h - 2.6, 7);
  g.fill();
  g.fillStyle = dual ? PALETTE.creamSoft : '#E3E5DD';
  roundRectPath(g, x + 4, y + 3.4, w - 8, h - 9.4, 5);
  g.fill();
  g.strokeStyle = dual ? PALETTE.canvasDeep : PALETTE.slate;
  g.lineWidth = 1;
  roundRectPath(g, x + 7, y + 6.4, w - 14, h - 15.4, 3.5);
  g.stroke();
}

/** Everything of the battlefield that never moves, below the units. */
export function paintBattlefield(g: CanvasRenderingContext2D, L: LayoutMetrics, themeIndex: number): void {
  const theme = FIELD_THEMES[themeIndex];
  const rnd: RandomSource = { rng: 71 + themeIndex * 977 };
  const top = L.battleTop;
  const bottom = L.gateY + 14;

  g.save();
  roundRectPath(g, 6, top, L.W - 12, bottom - top, 12);
  g.clip();

  const ground = g.createLinearGradient(0, top, 0, bottom);
  ground.addColorStop(0, theme.groundTop);
  ground.addColorStop(1, theme.groundBottom);
  g.fillStyle = ground;
  g.fillRect(0, top, L.W, bottom - top);
  for (let i = 0; i < 30; i++) {
    const x = random(rnd) * L.W;
    const y = top + random(rnd) * (bottom - top);
    ellipse(g, x, y, 18 + random(rnd) * 30, 8 + random(rnd) * 13, i % 2 ? theme.patchLight : theme.patchDark);
  }

  for (const cx of L.laneCenters) drawRoad(g, L, cx, rnd, theme);
  drawCliffs(g, L, rnd, theme);
  for (const cx of L.laneCenters) drawSpawnGate(g, L, cx);

  // Ground cover between the roads
  const stripW = L.towerSlots[0].w;
  for (let col = 0; col < 4; col++) {
    const x0 = L.towerSlots[col].x;
    for (let y = top + 30; y < bottom - 12; y += 11) {
      const x = x0 + 4 + random(rnd) * (stripW - 8);
      if (random(rnd) < 0.3) drawTuft(g, x, y, 0.55 + random(rnd) * 0.4, theme);
      else if (random(rnd) < 0.6) {
        const r = 1 + random(rnd) * 0.9;
        ellipse(g, x, y, r, r * 0.8, theme.specks[Math.floor(random(rnd) * theme.specks.length)]);
      }
    }
  }

  // Trees and rocks fill the gaps below each tower slot; short screens get smaller ones
  let next = themeIndex;
  L.towerSlots.forEach((slot) => {
    const below = L.towerSlots[slot.index + 4];
    const gapEnd = below ? below.y : L.gateY - 6;
    const gap = gapEnd - (slot.y + slot.h);
    const kind = theme.props[next++ % theme.props.length];
    if (gap < 24) return;
    const size = Math.min(1.12, (gap - 12) / 42) * (0.88 + random(rnd) * 0.2);
    const x = slot.cx + (random(rnd) - 0.5) * 16;
    drawProp(g, kind, x, gapEnd - 5 - Math.max(0, gap - 60) * 0.4, size, theme);
    if (gap > 62) drawProp(g, 'rock', slot.cx + (x > slot.cx ? -15 : 15), gapEnd - 9, 0.55, theme);
  });

  for (const slot of L.towerSlots) {
    drawSlotBase(g, slot.x, slot.y, slot.w, slot.h, slot.coveredLanes.length === 2);
  }

  // Slightly darker rim, so that the units in the middle stand out
  const rim = g.createLinearGradient(0, top, 0, bottom);
  rim.addColorStop(0, 'rgba(53, 41, 30, 0.2)');
  rim.addColorStop(0.09, 'rgba(53, 41, 30, 0)');
  rim.addColorStop(0.9, 'rgba(53, 41, 30, 0)');
  rim.addColorStop(1, 'rgba(53, 41, 30, 0.16)');
  g.fillStyle = rim;
  g.fillRect(0, top, L.W, bottom - top);
  g.restore();
}

/** Height of the wall strip above and below gateY; it is drawn over the units. */
export const WALL_TOP = 12;
export const WALL_BOTTOM = 22;

export function paintCityWall(g: CanvasRenderingContext2D, L: LayoutMetrics, themeIndex: number): void {
  const y = L.gateY;
  const x0 = 7;
  const x1 = L.W - 7;
  const snow = themeIndex === 2;

  g.fillStyle = PALETTE.contactShadow;
  roundRectPath(g, x0 + 2, y + 3, x1 - x0, 18, 4);
  g.fill();
  // Battlements
  for (let x = x0 + 4; x < x1 - 12; x += 20.6) {
    g.fillStyle = PALETTE.wood;
    roundRectPath(g, x, y - 6, 13, 12, 2.5);
    g.fill();
    g.fillStyle = snow ? '#F7FAF8' : PALETTE.canvas;
    roundRectPath(g, x + 0.8, y - 6.6, 11.4, 4.4, 2);
    g.fill();
  }
  // Wall with bricks
  g.fillStyle = PALETTE.wood;
  roundRectPath(g, x0, y - 1, x1 - x0, 20, 4);
  g.fill();
  g.fillStyle = PALETTE.canvasDeep;
  roundRectPath(g, x0 + 1.4, y, x1 - x0 - 2.8, 17, 3);
  g.fill();
  for (let row = 0; row < 3; row++) {
    for (let x = x0 + 3 - (row % 2) * 8; x < x1 - 4; x += 16) {
      const left = Math.max(x0 + 3, x);
      const right = Math.min(x1 - 3, x + 14.8);
      if (right - left < 3) continue;
      g.fillStyle = (Math.round(x) + row) % 5 === 0 ? '#CDBB97' : PALETTE.canvas;
      g.fillRect(left, y + 1.6 + row * 5, right - left, 4);
    }
  }
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.fillRect(x0 + 4, y, x1 - x0 - 8, 1.2);
  // One gate at the end of every road
  for (const cx of L.laneCenters) {
    g.fillStyle = PALETTE.woodDark;
    roundRectPath(g, cx - 17, y - 4, 34, 22, 4);
    g.fill();
    g.fillStyle = PALETTE.coralDark;
    roundRectPath(g, cx - 14, y - 1, 13, 17, 2);
    g.fill();
    roundRectPath(g, cx + 1, y - 1, 13, 17, 2);
    g.fill();
    for (const nx of [-10.5, -5, 5, 10.5]) {
      ellipse(g, cx + nx, y + 4, 1.1, 1.1, PALETTE.gold);
      ellipse(g, cx + nx, y + 11, 1.1, 1.1, PALETTE.gold);
    }
  }
}
