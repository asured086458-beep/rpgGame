import { Rect } from '../core/layout';

/**
 * Buttons, cards and badges look the same in almost every frame, but each of them takes several
 * rounded paths with fill and stroke. They are painted once into small canvases and then copied.
 */

/** Room around a shape for its shadow and outline. */
const PAD = 5;
/** Larger shapes are rare (pop-ups) and would cost more memory than they save time. */
const MAX_AREA = 26000;
const MAX_SHAPES = 64;

const shapes = new Map<string, HTMLCanvasElement | null>();
let scale = 1;
let originX = 0;
let originY = 0;

/** Tells how logical coordinates map to device pixels in the current frame. */
export function setShapeView(k: number, x: number, y: number): void {
  if (k !== scale) shapes.clear();
  scale = k;
  originX = x;
  originY = y;
}

/**
 * Draws a shape that depends on nothing but its size and the values named in look. paint gets the
 * rectangle to fill, either on screen or inside the small canvas.
 */
export function drawShape(
  g: CanvasRenderingContext2D,
  look: string,
  r: Rect,
  paint: (g: CanvasRenderingContext2D, r: Rect) => void,
): void {
  if (typeof document === 'undefined' || r.w * r.h > MAX_AREA) {
    paint(g, r);
    return;
  }
  const key = `${look}|${Math.round(r.w * 10)}|${Math.round(r.h * 10)}`;
  let canvas = shapes.get(key);
  if (canvas === undefined) {
    canvas = document.createElement('canvas');
    canvas.width = Math.ceil((r.w + PAD * 2) * scale);
    canvas.height = Math.ceil((r.h + PAD * 2) * scale);
    const c = canvas.getContext('2d');
    if (c) {
      c.scale(scale, scale);
      paint(c, { x: PAD, y: PAD, w: r.w, h: r.h });
    } else {
      canvas = null;
    }
    if (shapes.size >= MAX_SHAPES) shapes.delete(shapes.keys().next().value as string);
    shapes.set(key, canvas);
  }
  if (!canvas) {
    paint(g, r);
    return;
  }
  // Whole device pixels keep the copy as sharp as the original
  const x = (Math.round((r.x - PAD) * scale + originX) - originX) / scale;
  const y = (Math.round((r.y - PAD) * scale + originY) - originY) / scale;
  g.drawImage(canvas, x, y, canvas.width / scale, canvas.height / scale);
}

let shadow: HTMLCanvasElement | null = null;

/** Soft ellipse under units; one picture stretched to every size. */
export function drawEllipseShadow(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
): void {
  if (!shadow && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 48;
    const c = canvas.getContext('2d');
    if (c) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(64, 24, 60, 20, 0, 0, Math.PI * 2);
      c.fill();
      shadow = canvas;
    }
  }
  if (shadow) {
    const w = (rx * 128) / 60;
    const h = (ry * 48) / 20;
    g.drawImage(shadow, cx - w * 0.5, cy - h * 0.5, w, h);
    return;
  }
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}
