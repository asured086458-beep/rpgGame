import { LayoutMetrics } from '../core/layout';
import { getFieldThemeIndex, paintBattlefield, paintCityWall, WALL_BOTTOM, WALL_TOP } from './battlefield';
import { paintTitleArt } from './titleArt';

/**
 * Keeps the static picture behind the current screen. Painting it takes hundreds of draw calls,
 * so it happens once and every frame only copies the result. Title and battlefield share one
 * canvas, because only one of them is visible at a time and each takes 3-5 MB.
 */
let canvas: HTMLCanvasElement | null = null;
let currentKey = '';

/** A horizontal strip of the screen inside the baked canvas; positions in device pixels. */
interface Strip {
  /** Logical range on screen. */
  top: number;
  bottom: number;
  paint: (g: CanvasRenderingContext2D) => void;
}

interface BakedStrip {
  srcY: number;
  h: number;
  deviceY: number;
}

let baked: BakedStrip[] = [];

/** Paints the strips below each other, each aligned to whole device pixels so copies stay sharp. */
function bake(key: string, L: LayoutMetrics, strips: Strip[]): boolean {
  const k = L.dpr * L.scale;
  const fullKey = [key, L.W, L.H, k, L.ox, L.oy, L.battleTop, L.gateY, L.hudTop].join('|');
  if (canvas && fullKey === currentKey) return true;
  if (!canvas) {
    if (typeof document === 'undefined') return false;
    canvas = document.createElement('canvas');
  }
  const g = canvas.getContext('2d');
  if (!g) return false;

  const originX = L.dpr * L.ox;
  const originY = L.dpr * L.oy;
  baked = [];
  let height = 0;
  for (const s of strips) {
    const deviceY = Math.floor(s.top * k + originY);
    const h = Math.ceil(s.bottom * k + originY) - deviceY;
    baked.push({ srcY: height, h, deviceY });
    height += h;
  }
  const left = Math.floor(originX);
  // Setting the size also clears the canvas
  canvas.width = Math.ceil(originX + L.W * k) - left;
  canvas.height = height;
  strips.forEach((s, i) => {
    const b = baked[i];
    g.save();
    g.beginPath();
    g.rect(0, b.srcY, canvas!.width, b.h);
    g.clip();
    g.setTransform(k, 0, 0, k, originX - left, originY - b.deviceY + b.srcY);
    s.paint(g);
    g.restore();
  });
  currentKey = fullKey;
  return true;
}

/** Copies one strip to its place; g keeps its transform, so screen shake still applies. */
function drawStrip(g: CanvasRenderingContext2D, L: LayoutMetrics, index: number): void {
  if (!canvas) return;
  const b = baked[index];
  const k = L.dpr * L.scale;
  g.drawImage(
    canvas,
    0,
    b.srcY,
    canvas.width,
    b.h,
    (Math.floor(L.dpr * L.ox) - L.dpr * L.ox) / k,
    (b.deviceY - L.dpr * L.oy) / k,
    canvas.width / k,
    b.h / k,
  );
}

export function drawTitleScene(g: CanvasRenderingContext2D, L: LayoutMetrics): void {
  const paint = (t: CanvasRenderingContext2D) => paintTitleArt(t, L);
  if (bake('title', L, [{ top: 0, bottom: L.H, paint }])) drawStrip(g, L, 0);
  else paint(g);
}

function bakeField(L: LayoutMetrics, theme: number): boolean {
  return bake(`field${theme}`, L, [
    { top: L.battleTop, bottom: L.gateY + 14, paint: (t) => paintBattlefield(t, L, theme) },
    { top: L.gateY - WALL_TOP, bottom: L.gateY + WALL_BOTTOM, paint: (t) => paintCityWall(t, L, theme) },
  ]);
}

/** Ground, roads and tower plinths; belongs below the units. */
export function drawFieldScene(g: CanvasRenderingContext2D, L: LayoutMetrics, wave: number): void {
  const theme = getFieldThemeIndex(wave);
  if (bakeField(L, theme)) drawStrip(g, L, 0);
  else paintBattlefield(g, L, theme);
}

/** The city wall; belongs above the units. */
export function drawWallScene(g: CanvasRenderingContext2D, L: LayoutMetrics, wave: number): void {
  const theme = getFieldThemeIndex(wave);
  if (bakeField(L, theme)) drawStrip(g, L, 1);
  else paintCityWall(g, L, theme);
}
