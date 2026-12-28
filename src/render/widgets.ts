import { PALETTE } from '../config/palette';
import { Rect } from '../core/layout';
import { roundRectPath } from './characters';
import { drawShape } from './shapeCache';
import { fitFont, MIN_FONT_SIZE } from './text';

export interface UiActionTarget {
  rect: Rect;
  action: string;
  payload?: string;
}

/** Card with a drop shadow, the ground of every window and panel. */
export function drawToyCard(
  g: CanvasRenderingContext2D,
  r: Rect,
  fill: string,
  border: string = PALETTE.woodDark,
  radius = 10,
  shadowOffset = 3,
): void {
  drawShape(g, `card|${fill}|${border}|${radius}|${shadowOffset}`, r, (c, b) => {
    if (shadowOffset > 0) {
      c.fillStyle = PALETTE.softShadow;
      roundRectPath(c, b.x + 2, b.y + shadowOffset, b.w, b.h, radius);
      c.fill();
    }
    c.fillStyle = fill;
    c.strokeStyle = border;
    c.lineWidth = 2;
    roundRectPath(c, b.x, b.y, b.w, b.h, radius);
    c.fill();
    c.stroke();
  });
}

export interface ToyButtonOptions {
  payload?: string;
  fill?: string;
  textColor?: string;
  subLabel?: string;
  fontSize?: number;
  disabled?: boolean;
  badgeDot?: boolean;
  radius?: number;
  /** Larger touch area, e.g. the whole card that contains the button. */
  hitRect?: Rect;
}

export function drawToyButton(
  g: CanvasRenderingContext2D,
  hits: UiActionTarget[],
  r: Rect,
  label: string,
  action: string,
  opts: ToyButtonOptions = {},
): void {
  const fill = opts.disabled ? PALETTE.slateLight : opts.fill || PALETTE.coral;
  const textCol = opts.disabled ? PALETTE.inkSoft : opts.textColor || PALETTE.creamSoft;
  const rad = opts.radius || 9;

  drawShape(g, `button|${fill}|${rad}`, r, (c, b) => {
    c.fillStyle = PALETTE.softShadow;
    roundRectPath(c, b.x + 1.5, b.y + 3, b.w, b.h, rad);
    c.fill();

    c.fillStyle = fill;
    c.strokeStyle = PALETTE.ink;
    c.lineWidth = 2;
    roundRectPath(c, b.x, b.y, b.w, b.h, rad);
    c.fill();
    c.stroke();

    // Bright upper edge: the light comes from the top left
    c.fillStyle = 'rgba(255, 255, 255, 0.24)';
    roundRectPath(c, b.x + 3, b.y + 2, b.w - 6, Math.max(4, b.h * 0.22), Math.max(3, rad - 3));
    c.fill();
  });

  g.fillStyle = textCol;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (opts.subLabel) {
    fitFont(g, label, opts.fontSize || 13, r.w - 10, 'bold');
    g.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.37);
    fitFont(g, opts.subLabel, MIN_FONT_SIZE, r.w - 8, '600');
    g.fillText(opts.subLabel, r.x + r.w * 0.5, r.y + r.h * 0.72);
  } else {
    fitFont(g, label, opts.fontSize || 13, r.w - 10, 'bold');
    g.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.52);
  }

  if (opts.badgeDot) {
    g.fillStyle = PALETTE.coral;
    g.strokeStyle = PALETTE.cream;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(r.x + r.w - 5, r.y + 5, 5.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  if (!opts.disabled) {
    hits.push({ rect: opts.hitRect || r, action, payload: opts.payload });
  }
}

/** One line of text that shrinks to the given width. */
export function drawLine(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  weight = 'bold',
): void {
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  fitFont(g, text, size, width, weight);
  g.fillText(text, x, y);
}

/** Takes touches away from everything that a panel covers. */
export function clearHitsUnder(hits: UiActionTarget[], area: Rect): void {
  for (let i = hits.length - 1; i >= 0; i--) {
    const r = hits[i].rect;
    const cx = r.x + r.w * 0.5;
    const cy = r.y + r.h * 0.5;
    if (cx >= area.x && cx <= area.x + area.w && cy >= area.y && cy <= area.y + area.h) hits.splice(i, 1);
  }
}
