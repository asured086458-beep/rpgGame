import { HEROES } from '../config/heroes';
import { PALETTE } from '../config/palette';
import { LayoutMetrics } from '../core/layout';
import { LightningArc, RuntimeState, UltFx } from '../core/state';
import { drawCharacterSlot, roundRectPath } from './characters';
import { SpriteMap } from './sprites';
import { fitFont } from './text';

/**
 * Pictures of the three ultimates. Everything here follows from the age of the cast, so nothing
 * has to be stored per arrow or crack, and nothing feeds back into the combat.
 *
 * Ground effects belong below the towers and units, air effects above them.
 */

const TAU = Math.PI * 2;
/** The bell hits the ground when the short combat freeze of the cast ends. */
const BELL_DROP = 0.12;
const BANNER_TIME = 0.95;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOut(t: number): number {
  const r = 1 - clamp01(t);
  return 1 - r * r * r;
}

/** Rises from 0 to 1 until a, stays, and falls back to 0 between b and c. */
function envelope(t: number, a: number, b: number, c: number): number {
  if (t <= 0 || t >= c) return 0;
  if (t < a) return t / a;
  return t <= b ? 1 : (c - t) / (c - b);
}

/** Fixed pseudo-random number for item i, the same in every frame. */
function scatter(i: number, salt: number): number {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The same rounded outline as the painted battlefield. */
function clipToField(g: CanvasRenderingContext2D, L: LayoutMetrics): void {
  roundRectPath(g, 6, L.battleTop, L.W - 12, L.gateY + 14 - L.battleTop, 12);
  g.clip();
}

function accentOf(fx: Pick<UltFx, 'heroId' | 'promotion'>): { main: string; soft: string } {
  if (fx.promotion === 'bingpo') return { main: PALETTE.frostJade, soft: PALETTE.creamSoft };
  if (fx.promotion === 'duying') return { main: PALETTE.poisonMoss, soft: PALETTE.mintLight };
  if (fx.promotion === 'liedi') return { main: PALETTE.coral, soft: PALETTE.goldSoft };
  if (fx.heroId === 'ranger' && !fx.promotion) return { main: PALETTE.coral, soft: PALETTE.goldSoft };
  return { main: PALETTE.gold, soft: PALETTE.goldSoft };
}

/** 0..1, how much of the mage's storm is there; it follows the combat clock, not the cast. */
function getStorm(state: RuntimeState): number {
  const { hero } = state;
  const fx = state.ultFx[0];
  if (!fx || fx.heroId !== 'mage' || hero.ultActiveTimer <= 0 || hero.respawnTimer > 0) return 0;
  return Math.min(clamp01(fx.age / 0.3), clamp01(hero.ultActiveTimer / 0.45));
}

// ---------------------------------------------------------------- shield

function drawShockRings(g: CanvasRenderingContext2D, fx: UltFx, main: string, soft: string): void {
  for (let i = 0; i < 3; i++) {
    const p = (fx.age - BELL_DROP - i * 0.11) / 0.62;
    if (p <= 0 || p >= 1) continue;
    const r = 24 + easeOut(p) * 400;
    const fade = 1 - p;
    g.beginPath();
    g.ellipse(fx.x, fx.y + 14, r, r * 0.9, 0, 0, TAU);
    g.globalAlpha = fade * 0.5;
    g.strokeStyle = main;
    g.lineWidth = 8 + 26 * fade;
    g.stroke();
    g.globalAlpha = fade * 0.95;
    g.strokeStyle = PALETTE.goldDark;
    g.lineWidth = 4 + 3 * fade;
    g.stroke();
    g.strokeStyle = soft;
    g.lineWidth = 1.5 + 3 * fade;
    g.stroke();
  }
}

function drawCracks(g: CanvasRenderingContext2D, fx: UltFx, main: string): void {
  const grow = easeOut((fx.age - BELL_DROP) / 0.22);
  const alpha = envelope(fx.age - BELL_DROP, 0.02, 0.4, 0.95);
  if (alpha <= 0) return;
  const heavy = fx.promotion === 'liedi';
  const rays = heavy ? 13 : 9;
  // Zigzag wedges, wide at the bell and pointed at the far end
  const wedges = (width: number, reach: number) => {
    g.beginPath();
    for (let i = 0; i < rays; i++) {
      const a = -Math.PI * (0.02 + (0.96 * (i + 0.2 + scatter(i, 1 + fx.seed) * 0.6)) / rays);
      const len = (heavy ? 150 : 96) * (0.6 + scatter(i, 2 + fx.seed) * 0.6) * grow * reach;
      const ux = Math.cos(a);
      const uy = Math.sin(a) * 0.85;
      const at = (t: number, half: number, zig: number): [number, number] => [
        fx.x + ux * (22 + len * t) - uy * (half + zig),
        fx.y + 12 + uy * (22 + len * t) + ux * (half + zig),
      ];
      const z = (i % 2 ? 1 : -1) * 5;
      g.moveTo(...at(0, width, 0));
      g.lineTo(...at(0.34, width * 0.75, z));
      g.lineTo(...at(0.62, width * 0.5, -z));
      g.lineTo(...at(1, 0, z * 0.6));
      g.lineTo(...at(0.62, -width * 0.5, -z));
      g.lineTo(...at(0.34, -width * 0.75, z));
      g.lineTo(...at(0, -width, 0));
      g.closePath();
    }
    g.fill();
  };
  g.globalAlpha = alpha * 0.7;
  g.fillStyle = PALETTE.ink;
  wedges(4.6, 1);
  // Molten light inside the cracks cools down first
  g.globalAlpha = alpha * clamp01(1.3 - fx.age * 1.3);
  g.fillStyle = main;
  wedges(2.4, 0.86);
}

function bellPath(g: CanvasRenderingContext2D, w: number, h: number): void {
  const r = w * 0.5;
  g.beginPath();
  g.moveTo(-r, 0);
  g.bezierCurveTo(-r * 0.84, -h * 0.16, -r * 0.8, -h * 0.5, -r * 0.74, -h * 0.72);
  g.bezierCurveTo(-r * 0.68, -h * 0.93, -r * 0.36, -h, 0, -h);
  g.bezierCurveTo(r * 0.36, -h, r * 0.68, -h * 0.93, r * 0.74, -h * 0.72);
  g.bezierCurveTo(r * 0.8, -h * 0.5, r * 0.84, -h * 0.16, r, 0);
  g.quadraticCurveTo(0, h * 0.13, -r, 0);
  g.closePath();
}

/** Bronze bell that drops over the hero, rings once and leaves the shield behind. */
function drawBell(g: CanvasRenderingContext2D, x: number, y: number, fx: UltFx): void {
  const { age } = fx;
  const alpha = envelope(age, 0.05, fx.grand ? 0.75 : 0.3, fx.grand ? 1.1 : 0.6);
  if (alpha <= 0) return;
  const w = 88;
  const h = 92;
  const fall = clamp01(age / BELL_DROP);
  const since = Math.max(0, age - BELL_DROP);
  const swing = Math.sin(since * 34) * Math.exp(-since * 5);
  g.save();
  g.translate(x, y + 24 - (1 - fall * fall) * 130);
  g.scale(1 + swing * 0.07, 1 - swing * 0.07);

  // Loop on top
  g.globalAlpha = alpha * 0.9;
  g.strokeStyle = PALETTE.goldDark;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, -h - 3, 8, Math.PI, TAU);
  g.stroke();

  // The body stays see-through, so that the hero remains visible inside
  bellPath(g, w, h);
  g.globalAlpha = alpha * 0.58;
  const body = g.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
  body.addColorStop(0, PALETTE.goldDark);
  body.addColorStop(0.3, PALETTE.goldSoft);
  body.addColorStop(0.55, PALETTE.gold);
  body.addColorStop(1, PALETTE.goldDark);
  g.fillStyle = body;
  g.fill();
  g.globalAlpha = alpha;
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 2.6;
  g.stroke();

  // Bands and studs of a temple bell
  g.strokeStyle = PALETTE.goldDark;
  g.lineWidth = 2.4;
  g.beginPath();
  for (const [t, half] of [[0.2, 0.42], [0.72, 0.36]]) {
    g.moveTo(-w * half, -h * t);
    g.quadraticCurveTo(0, -h * t + 10, w * half, -h * t);
  }
  g.stroke();
  g.fillStyle = PALETTE.goldDark;
  g.beginPath();
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        const px = side * (20 + col * 9);
        const py = -h * (0.35 + row * 0.11) + 5;
        g.moveTo(px + 2.4, py);
        g.arc(px, py, 2.4, 0, TAU);
      }
    }
  }
  g.fill();
  g.restore();
}

/** Shield that remains on the hero: a clear dome with a light running along its rim. */
export function drawShieldDome(g: CanvasRenderingContext2D, strength: number, nowSec: number): void {
  const r = 27;
  const k = 0.55 + 0.45 * clamp01(strength);
  g.save();
  g.globalAlpha *= k;
  g.fillStyle = 'rgba(255, 197, 61, 0.16)';
  g.strokeStyle = PALETTE.goldDark;
  g.lineWidth = 2.8;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.stroke();
  g.strokeStyle = PALETTE.goldSoft;
  g.lineWidth = 1.8;
  g.lineCap = 'round';
  const a = nowSec * 2.4;
  g.beginPath();
  g.arc(0, 0, r, a, a + 1.1);
  g.moveTo(Math.cos(a + Math.PI) * r, Math.sin(a + Math.PI) * r);
  g.arc(0, 0, r, a + Math.PI, a + Math.PI + 1.1);
  g.stroke();
  g.globalAlpha *= 0.8;
  g.beginPath();
  g.arc(0, 0, r - 6, -2.5, -1.8);
  g.stroke();
  g.restore();
}

// ---------------------------------------------------------------- ranger

const RAIN_FALL = 0.26;
const RAIN_SLANT = 0.16;

/** Casts in a quick series overlap, so each of them brings fewer arrows. */
function rainCount(fx: UltFx): number {
  return fx.grand ? 78 : 30;
}

/** Landing time and place of decorative arrow i, on the roads between spawn gate and hero. */
function rainArrow(L: LayoutMetrics, fx: UltFx, i: number): { at: number; x: number; y: number } {
  const top = L.spawnY + 26;
  return {
    at: 0.34 + (i / rainCount(fx)) * 0.8,
    x: L.laneCenters[i % 3] + (scatter(i, 5 + fx.seed) - 0.5) * 44,
    y: top + scatter(i, 6 + fx.seed) * Math.max(40, L.heroY - 34 - top),
  };
}

function arrowPath(g: CanvasRenderingContext2D, x: number, y: number, len: number): void {
  g.moveTo(x, y);
  g.lineTo(x + len * RAIN_SLANT, y - len);
}

function drawStuckArrows(g: CanvasRenderingContext2D, L: LayoutMetrics, fx: UltFx, main: string, soft: string): void {
  const out = clamp01((fx.life - fx.age) / 0.4);
  const landed: Array<{ x: number; y: number }> = [];
  g.lineWidth = 2;
  g.strokeStyle = soft;
  for (let i = 0; i < rainCount(fx); i++) {
    const a = rainArrow(L, fx, i);
    const since = fx.age - a.at;
    if (since < 0) continue;
    // Only every other arrow stays, or the road would disappear
    if (i % 2 === 0) landed.push(a);
    if (since < 0.26) {
      const p = since / 0.26;
      g.globalAlpha = 1 - p;
      g.beginPath();
      g.ellipse(a.x, a.y, 4 + p * 17, (4 + p * 17) * 0.5, 0, 0, TAU);
      g.stroke();
    }
  }
  if (landed.length === 0) return;
  // One path per part keeps the number of draw calls independent of the number of arrows
  g.globalAlpha = out * 0.3;
  g.fillStyle = PALETTE.ink;
  g.beginPath();
  for (const a of landed) {
    g.moveTo(a.x + 6, a.y + 1);
    g.ellipse(a.x, a.y + 1, 6, 2.4, 0, 0, TAU);
  }
  g.fill();
  g.globalAlpha = out;
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 2.2;
  g.beginPath();
  for (const a of landed) arrowPath(g, a.x, a.y, 19);
  g.stroke();
  g.strokeStyle = main;
  g.lineWidth = 5;
  g.beginPath();
  for (const a of landed) {
    g.moveTo(a.x + 13 * RAIN_SLANT, a.y - 13);
    g.lineTo(a.x + 20 * RAIN_SLANT, a.y - 20);
  }
  g.stroke();
}

function drawArrowRain(g: CanvasRenderingContext2D, L: LayoutMetrics, fx: UltFx, main: string, soft: string): void {
  g.lineCap = 'round';
  // The volley leaves the bow
  if (!fx.away && fx.age < 0.42) {
    for (let i = 0; i < 9; i++) {
      const p = (fx.age - i * 0.014) / 0.28;
      if (p <= 0 || p >= 1.25) continue;
      const tx = fx.x + (i - 4) * 27;
      const ty = L.battleTop - 30;
      const head = Math.min(1, p);
      const tail = Math.max(0, p - 0.3);
      const y0 = fx.y - 20;
      g.globalAlpha = clamp01(1.25 - p);
      g.beginPath();
      g.moveTo(fx.x + (tx - fx.x) * tail, y0 + (ty - y0) * tail);
      g.lineTo(fx.x + (tx - fx.x) * head, y0 + (ty - y0) * head);
      g.strokeStyle = main;
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = soft;
      g.lineWidth = 2.4;
      g.stroke();
    }
  }

  const falling: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < rainCount(fx); i++) {
    const a = rainArrow(L, fx, i);
    const left = a.at - fx.age;
    if (left <= 0 || left > RAIN_FALL) continue;
    const h = (left / RAIN_FALL) * 300;
    falling.push({ x: a.x + h * RAIN_SLANT, y: a.y - h });
  }
  if (falling.length === 0) return;
  // Trail in two steps, brighter near the arrow
  g.strokeStyle = main;
  g.globalAlpha = 0.34;
  g.lineWidth = 4.4;
  g.beginPath();
  for (const a of falling) arrowPath(g, a.x, a.y, 96);
  g.stroke();
  g.globalAlpha = 0.75;
  g.beginPath();
  for (const a of falling) arrowPath(g, a.x, a.y, 46);
  g.stroke();
  g.globalAlpha = 1;
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 2.2;
  g.beginPath();
  for (const a of falling) arrowPath(g, a.x, a.y, 24);
  g.stroke();
  // Slim steel point
  g.fillStyle = PALETTE.ink;
  g.beginPath();
  for (const a of falling) {
    g.moveTo(a.x - 1.6, a.y + 10);
    g.lineTo(a.x - 2.6, a.y - 1);
    g.lineTo(a.x + 3, a.y);
    g.closePath();
  }
  g.fill();
}

// ---------------------------------------------------------------- mage

/** Solid and broken bars of the eight trigrams, from the inside out. */
const TRIGRAMS = [0b111, 0b110, 0b101, 0b100, 0b000, 0b001, 0b010, 0b011];

/** Turning bagua circle on the ground below the storm. */
function drawArray(g: CanvasRenderingContext2D, L: LayoutMetrics, fx: UltFx, storm: number, color: string, soft: string): void {
  const open = easeOut(fx.age / 0.45);
  const R = 172 * (0.25 + 0.75 * open);
  const flash = clamp01(1 - fx.age / 0.6);
  g.save();
  g.translate(L.W * 0.5, (L.spawnY + L.heroY) * 0.5 + 6);
  g.scale(1, 0.86);
  g.rotate(fx.age * 0.45);

  g.globalAlpha = storm * (0.14 + flash * 0.3);
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.fill();

  g.beginPath();
  for (const r of [1, 0.93, 0.6, 0.27]) {
    g.moveTo(R * r, 0);
    g.arc(0, 0, R * r, 0, TAU);
  }
  // Two squares make the eight-pointed star
  for (const turn of [0, Math.PI / 4]) {
    for (let i = 0; i <= 4; i++) {
      const a = turn + (i * Math.PI) / 2;
      const x = Math.cos(a) * R * 0.6;
      const y = Math.sin(a) * R * 0.6;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
  // S-curve in the middle
  g.moveTo(0, -R * 0.27);
  g.arc(0, -R * 0.135, R * 0.135, -Math.PI / 2, Math.PI / 2);
  g.arc(0, R * 0.135, R * 0.135, -Math.PI / 2, Math.PI / 2, true);
  g.globalAlpha = storm * 0.34;
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 5;
  g.stroke();
  g.globalAlpha = storm * 0.95;
  g.strokeStyle = color;
  g.lineWidth = 2.4;
  g.stroke();

  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (let bar = 0; bar < 3; bar++) {
      const d = R * (0.69 + bar * 0.075);
      const half = R * 0.13;
      const gap = (TRIGRAMS[i] >> bar) & 1 ? 0 : R * 0.035;
      const line = (from: number, to: number) => {
        g.moveTo(ux * d - uy * from, uy * d + ux * from);
        g.lineTo(ux * d - uy * to, uy * d + ux * to);
      };
      if (gap === 0) {
        line(-half, half);
      } else {
        line(-half, -gap);
        line(gap, half);
      }
    }
  }
  g.strokeStyle = soft;
  g.lineWidth = 5.5 * open;
  g.stroke();
  g.restore();
}

/** Storm clouds along the upper edge of the field, lit from inside by every bolt. */
function drawClouds(g: CanvasRenderingContext2D, L: LayoutMetrics, state: RuntimeState, storm: number, color: string, nowSec: number): void {
  let glow = 0;
  for (const arc of state.arcs) if (arc.branch) glow = Math.max(glow, 1 - arc.age / arc.life);
  const top = L.battleTop - (1 - easeOut(storm)) * 60;
  const layers = [
    { fill: PALETTE.slateDark, y: 14, r: 27, n: 9, drift: 5 },
    { fill: '#56625D', y: 5, r: 24, n: 8, drift: -4 },
  ];
  for (const { fill, y, r, n, drift } of layers) {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const cx = ((i + 0.5) / n) * L.W + Math.sin(nowSec * 0.9 + i * 1.7) * drift;
      const cr = r * (0.8 + scatter(i, r) * 0.45);
      g.moveTo(cx + cr, top + y);
      g.ellipse(cx, top + y, cr, cr * 0.72, 0, 0, TAU);
    }
    g.globalAlpha = storm * 0.9;
    g.fillStyle = fill;
    g.fill();
    if (glow > 0) {
      g.globalAlpha = storm * glow * 0.4;
      g.fillStyle = color;
      g.fill();
    }
  }
}

/** Ice spreading over the ground from the hero, with crystals along the roads. */
function drawFrost(g: CanvasRenderingContext2D, L: LayoutMetrics, fx: UltFx): void {
  const alpha = envelope(fx.age, 0.05, 1, 1.6) * (fx.grand ? 1 : 0.6);
  if (alpha <= 0) return;
  const reach = easeOut(fx.age / 0.5) * 620;
  g.globalAlpha = alpha * 0.42;
  g.fillStyle = '#DCEFEB';
  g.beginPath();
  g.ellipse(fx.x, fx.y, reach, reach, 0, 0, TAU);
  g.fill();

  g.globalAlpha = alpha;
  g.lineWidth = 1.6;
  g.lineJoin = 'round';
  g.strokeStyle = PALETTE.shieldStone;
  const spikes: Array<{ x: number; y: number; h: number }> = [];
  for (let i = 0; i < 18; i++) {
    const x = L.laneCenters[i % 3] + (scatter(i, 8) < 0.5 ? -1 : 1) * (15 + scatter(i, 9) * 12);
    const y = L.spawnY + 40 + scatter(i, 10) * (L.heroY - L.spawnY - 40);
    const p = easeOut((fx.age - (Math.abs(fx.y - y) / 620) * 0.5) / 0.2);
    if (p <= 0) continue;
    spikes.push({ x, y, h: (17 + scatter(i, 11) * 15) * p });
  }
  // Lit side on the left, shaded side on the right
  for (const side of [-6, 7]) {
    g.beginPath();
    for (const s of spikes) {
      g.moveTo(s.x + side, s.y);
      g.lineTo(s.x - 1, s.y - s.h);
      g.lineTo(s.x + 1, s.y + 3);
      g.closePath();
    }
    g.fillStyle = side < 0 ? PALETTE.creamSoft : PALETTE.frostJade;
    g.fill();
    g.stroke();
  }
}

/** Heavy bolt of the mage's storm with its flash on the ground. */
export function drawSkyBolt(g: CanvasRenderingContext2D, arc: LightningArc): void {
  const p = clamp01(arc.age / arc.life);
  const fade = 1 - p * p;
  const end = arc.points[arc.points.length - 1];
  const trace = (pts: LightningArc['points']) => {
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  };
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';

  g.globalAlpha = fade * 0.5;
  g.fillStyle = arc.color;
  g.beginPath();
  g.ellipse(end.x, end.y + 4, 13 + p * 22, (13 + p * 22) * 0.5, 0, 0, TAU);
  g.fill();
  g.globalAlpha = fade;
  g.strokeStyle = PALETTE.creamSoft;
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + end.x;
    const r0 = 7 + p * 14;
    const r1 = r0 + 9 * (1 - p);
    g.moveTo(end.x + Math.cos(a) * r0, end.y + 4 + Math.sin(a) * r0 * 0.55);
    g.lineTo(end.x + Math.cos(a) * r1, end.y + 4 + Math.sin(a) * r1 * 0.55);
  }
  g.stroke();

  g.beginPath();
  trace(arc.points);
  g.globalAlpha = fade * 0.34;
  g.strokeStyle = arc.color;
  g.lineWidth = 13;
  g.stroke();
  g.globalAlpha = fade;
  if (arc.branch) trace(arc.branch);
  // Darker rim, otherwise the bolt drowns in the bright road
  g.strokeStyle = arc.color === PALETTE.frostJade ? PALETTE.slateDark : PALETTE.goldDark;
  g.lineWidth = 6.4;
  g.stroke();
  g.strokeStyle = arc.color;
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = PALETTE.creamSoft;
  g.lineWidth = 1.8;
  g.stroke();
  g.restore();
}

// ---------------------------------------------------------------- states on enemies

/** Three stars circling over the head of a stunned enemy. */
export function drawStunStars(g: CanvasRenderingContext2D, y: number, size: number, nowSec: number): void {
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = nowSec * 5 + (i * TAU) / 3;
    const cx = Math.cos(a) * size * 0.3;
    const cy = y + Math.sin(a) * size * 0.1;
    const r = 4.2 + Math.sin(a) * 0.8;
    for (let k = 0; k < 8; k++) {
      const b = (k * Math.PI) / 4 - Math.PI / 2;
      const d = k % 2 === 0 ? r : r * 0.4;
      if (k === 0) g.moveTo(cx + Math.cos(b) * d, cy + Math.sin(b) * d);
      else g.lineTo(cx + Math.cos(b) * d, cy + Math.sin(b) * d);
    }
    g.closePath();
  }
  g.strokeStyle = PALETTE.woodDark;
  g.lineWidth = 2.2;
  g.stroke();
  g.fillStyle = PALETTE.gold;
  g.fill();
}

/** Block of ice around a frozen enemy. */
export function drawIceBlock(g: CanvasRenderingContext2D, size: number): void {
  const w = size * 0.42;
  const top = -size * 0.5;
  const bottom = size * 0.44;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-w * 0.55, top + 3);
  g.lineTo(w * 0.1, top - 3);
  g.lineTo(w * 0.8, top + 5);
  g.lineTo(w, bottom * 0.5);
  g.lineTo(w * 0.7, bottom);
  g.lineTo(-w * 0.8, bottom);
  g.lineTo(-w, bottom * 0.1);
  g.closePath();
  g.fillStyle = 'rgba(190, 226, 219, 0.6)';
  g.fill();
  g.strokeStyle = PALETTE.shieldStone;
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = PALETTE.creamSoft;
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(-w * 0.55, top + size * 0.2);
  g.lineTo(-w * 0.2, top + size * 0.08);
  g.moveTo(-w * 0.62, top + size * 0.38);
  g.lineTo(w * 0.05, top + size * 0.14);
  g.stroke();
}

// ---------------------------------------------------------------- banner

const BANNER_LINES: Record<UltFx['heroId'], string> = {
  shield: '全场震晕 · 护盾加身',
  ranger: '三路齐射 · 破甲易伤',
  mage: '天雷连轰 · 麻痹敌军',
};

/** Short strip with the hero and the name of the ultimate; it takes no touches. */
export function drawUltBanner(g: CanvasRenderingContext2D, state: RuntimeState, L: LayoutMetrics, sprites: SpriteMap): void {
  const fx = state.ultFx.find((f) => f.grand && f.age < BANNER_TIME);
  if (!fx) return;
  const t = fx.age;
  const { main, soft } = accentOf(fx);
  const enter = easeOut(t / 0.16);
  const leave = clamp01((t - BANNER_TIME + 0.18) / 0.18);
  const h = 54;
  const y = L.battleTop + (L.heroY - L.battleTop) * 0.36;
  const def = HEROES[fx.heroId];
  g.save();
  clipToField(g, L);
  g.globalAlpha = enter * (1 - leave);
  g.translate((enter - 1) * 150 + leave * leave * 150 + t * 8, 0);

  g.beginPath();
  g.moveTo(-170, y - h * 0.5 + 9);
  g.lineTo(L.W + 170, y - h * 0.5 - 9);
  g.lineTo(L.W + 170, y + h * 0.5 - 9);
  g.lineTo(-170, y + h * 0.5 + 9);
  g.closePath();
  g.fillStyle = 'rgba(53, 41, 30, 0.86)';
  g.fill();
  g.strokeStyle = main;
  g.lineWidth = 3;
  g.stroke();

  const promo = fx.promotion ? `promo_${fx.promotion}` : '';
  const slot = promo && sprites[promo] ? promo : def.slotKey;
  g.save();
  g.translate(82, y - 8);
  drawCharacterSlot(g, slot, 96, sprites[slot] || null, { promotion: fx.promotion, frameIndex: 3 });
  g.restore();

  const promoObj = fx.promotion ? def.promotions.find((p) => p.id === fx.promotion) : null;
  const line = promoObj?.ultNote || BANNER_LINES[fx.heroId];
  const cx = L.W * 0.62;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  fitFont(g, def.ultName, 27, 200, 'bold');
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 5;
  g.strokeText(def.ultName, cx, y - 8);
  g.fillStyle = PALETTE.goldSoft;
  g.fillText(def.ultName, cx, y - 8);
  fitFont(g, line, 12, 200, 'bold');
  // Moss green is too dark for small text on the strip
  g.fillStyle = fx.promotion === 'duying' ? soft : main;
  g.fillText(line, cx, y + 15);
  g.restore();
}

// ---------------------------------------------------------------- entry points

/** Between the ground and the towers. */
export function drawUltGround(g: CanvasRenderingContext2D, state: RuntimeState, L: LayoutMetrics): void {
  if (state.ultFx.length === 0) return;
  const oldest = state.ultFx[0];
  // A storm that casts in a series keep alive for long steps back behind the fight
  const storm = getStorm(state) * (1 - 0.45 * clamp01((oldest.age - 4) / 2));
  g.save();
  clipToField(g, L);

  // A darker ground makes units and effects stand out
  let dim = storm * 0.28;
  for (const fx of state.ultFx) {
    if (fx.grand) dim = Math.max(dim, envelope(fx.age, 0.08, 0.6, 1.1) * 0.36);
  }
  if (dim > 0) {
    g.globalAlpha = dim;
    g.fillStyle = PALETTE.ink;
    g.fillRect(0, L.battleTop, L.W, L.gateY + 14 - L.battleTop);
  }
  for (const fx of state.ultFx) {
    const { main, soft } = accentOf(fx);
    if (fx.heroId === 'shield') {
      drawCracks(g, fx, main);
      drawShockRings(g, fx, main, soft);
    } else if (fx.heroId === 'ranger') {
      drawStuckArrows(g, L, fx, main, soft);
    } else if (fx.promotion === 'bingpo') {
      drawFrost(g, L, fx);
    }
  }
  if (storm > 0) {
    const { main, soft } = accentOf(oldest);
    drawArray(g, L, oldest, storm, main, soft);
  }
  g.restore();
}

/** Above units and projectiles, below the panels. */
export function drawUltAir(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  nowSec: number,
): void {
  if (state.ultFx.length === 0) return;
  g.save();
  clipToField(g, L);
  const bell = getBell(state);
  if (bell) drawBell(g, state.hero.x, state.hero.y, bell);
  for (const fx of state.ultFx) {
    if (fx.heroId !== 'ranger') continue;
    const { main, soft } = accentOf(fx);
    drawArrowRain(g, L, fx, main, soft);
  }
  const storm = getStorm(state);
  if (storm > 0) drawClouds(g, L, state, storm, accentOf(state.ultFx[0]).main, nowSec);
  g.restore();
}

/** Only the latest cast shows a bell; the hero may have fallen or left for a duel since. */
function getBell(state: RuntimeState): UltFx | null {
  const fx = state.ultFx[state.ultFx.length - 1];
  const { inChallenge, respawnTimer } = state.hero;
  return fx && fx.heroId === 'shield' && !inChallenge && respawnTimer <= 0 ? fx : null;
}

/** The bell stands in for the shield until it has faded. */
export function isBellShown(state: RuntimeState): boolean {
  const bell = getBell(state);
  return !!bell && bell.age < (bell.grand ? 0.9 : 0.45);
}
