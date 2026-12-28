/**
 * Canvas stand-in that remembers where cards, buttons and texts were painted, so that a test can
 * tell when a text leaves its card, is hidden by a button or runs into another text.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Paint order, shared by boxes and texts. */
  order: number;
}

interface TextBox extends Box {
  text: string;
  anchorX: number;
}

/** Widths in em, measured with PingFang SC in Chrome; other fonts for Chinese are very close. */
function glyphWidth(ch: string): number {
  if (/[0-9+\-×¥]/.test(ch)) return 0.6;
  if (/[.:,;|]/.test(ch)) return 0.28;
  if (/[ ()[\]]/.test(ch)) return 0.33;
  if (/[·/•~]/.test(ch)) return 0.5;
  if (ch === '▸') return 0.44;
  if (/[MWOQ]/.test(ch)) return 0.85;
  if (/[A-Z]/.test(ch)) return 0.67;
  if (/[a-z]/.test(ch)) return 0.55;
  return 1;
}

function fontSize(font: string): number {
  const m = /([\d.]+)px/.exec(font);
  return m ? Number(m[1]) : 10;
}

const textWidth = (text: string, size: number) => [...text].reduce((sum, ch) => sum + glyphWidth(ch), 0) * size;

const contains = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

/** Smaller rounded shapes are ornaments and never carry text. */
const MIN_BOX_W = 34;
const MIN_BOX_H = 14;
/** Rounding and glyph side bearings; anything beyond is visible. */
const SLACK = 1.5;
/** Least room between a text and a button below or above it. */
const BUTTON_GAP = 3;

export interface LayoutAudit {
  g: CanvasRenderingContext2D;
  texts: () => string[];
  /** Everything wrong with the topmost layer: text out of its card, hidden or overlapping. */
  problems: () => string[];
}

export function createLayoutAudit(screenW: number, screenH: number): LayoutAudit {
  let boxes: Box[] = [];
  let texts: TextBox[] = [];
  let order = 0;
  /** Sprites and effects move the origin; only the plain screen holds windows and their texts. */
  let moved = false;
  const stack: Array<{ moved: boolean; props: Record<string, unknown> }> = [];
  let path: number[][] = [];
  let rounded = false;
  const props: Record<string, unknown> = {
    font: '10px sans-serif',
    textAlign: 'left',
    globalAlpha: 1,
    fillStyle: '#000',
  };

  const opaque = () => (props.globalAlpha as number) > 0.9 && !/^rgba|^hsla/.test(String(props.fillStyle));

  const api: Record<string, (...a: never[]) => unknown> = {
    save: () => stack.push({ moved, props: { ...props } }),
    restore: () => {
      const last = stack.pop();
      if (!last) return;
      moved = last.moved;
      Object.assign(props, last.props);
    },
    translate: () => {
      moved = true;
    },
    beginPath: () => {
      path = [];
      rounded = false;
    },
    arcTo: (x1: number, y1: number, x2: number, y2: number) => {
      rounded = true;
      path.push([x1, y1], [x2, y2]);
    },
    fill: () => {
      if (!rounded || moved || !opaque()) return;
      const xs = path.map((p) => p[0]);
      const ys = path.map((p) => p[1]);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      const box = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, order: order++ };
      if (box.w < MIN_BOX_W || box.h < MIN_BOX_H) return;
      // Whole cards below a larger one are out of sight, together with their texts
      const covered = boxes.filter((b) => contains(box, b));
      if (covered.length > 0) {
        boxes = boxes.filter((b) => !covered.includes(b));
        texts = texts.filter((t) => !covered.some((b) => contains(b, t)));
      }
      boxes.push(box);
    },
    fillRect: (_x: number, _y: number, w: number) => {
      // A veil over the whole screen starts a window; what lies below no longer matters
      if (moved || w < screenW) return;
      boxes = [];
      texts = [];
    },
    fillText: (text: string, x: number, y: number) => {
      if (moved || !text) return;
      const size = fontSize(String(props.font));
      const w = textWidth(text, size);
      const align = props.textAlign;
      const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      texts.push({ text, anchorX: x, x: left, y: y - size / 2, w, h: size, order: order++ });
    },
    measureText: (text: string) => ({ width: textWidth(text, fontSize(String(props.font))) }),
  };

  const g = new Proxy(props, {
    get: (target, key: string) => {
      if (key in api) return api[key];
      if (key in target) return target[key];
      if (key.startsWith('create')) return () => ({ addColorStop: () => undefined });
      return () => undefined;
    },
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;

  const overlap = (a: Box, b: Box) => ({
    x: Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x),
    y: Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y),
  });

  /** The smallest box below the text that holds its anchor point. */
  function homeOf(t: TextBox): Box | null {
    const cy = t.y + t.h / 2;
    let home: Box | null = null;
    for (const b of boxes) {
      if (b.order > t.order || cy < b.y || cy > b.y + b.h) continue;
      if (t.anchorX < b.x - SLACK || t.anchorX > b.x + b.w + SLACK) continue;
      if (!home || b.w * b.h <= home.w * home.h) home = b;
    }
    return home;
  }

  function problems(): string[] {
    const found: string[] = [];
    const homes = texts.map(homeOf);
    texts.forEach((t, i) => {
      const home = homes[i];
      const area = home || { x: 0, y: -Infinity, w: screenW, h: Infinity };
      const left = area.x - t.x;
      const right = t.x + t.w - area.x - area.w;
      if (left > SLACK) found.push(`「${t.text}」左侧超出 ${left.toFixed(0)}`);
      if (right > SLACK) found.push(`「${t.text}」右侧超出 ${right.toFixed(0)}`);
      if (t.y + t.h > screenH) found.push(`「${t.text}」在屏幕下方之外`);
      if (!home) return;
      if (t.y + t.h - home.y - home.h > SLACK) found.push(`「${t.text}」超出卡片下边`);
      if (home.y - t.y > SLACK) found.push(`「${t.text}」超出卡片上边`);

      // Buttons and pills that lie on the same card and were painted over the text
      for (const b of boxes) {
        if (b.order < t.order || b.x < home.x - SLACK || b.x + b.w > home.x + home.w + SLACK) continue;
        if (b.y < home.y - SLACK || b.y + b.h > home.y + home.h + SLACK) continue;
        const o = overlap(t, b);
        if (o.x > SLACK && o.y > -BUTTON_GAP) {
          found.push(`「${t.text}」被按钮盖住或贴住 ${o.y.toFixed(1)}`);
          break;
        }
      }
      for (let k = i + 1; k < texts.length; k++) {
        if (homes[k] !== home) continue;
        const o = overlap(t, texts[k]);
        if (o.x > SLACK && o.y > SLACK) found.push(`「${t.text}」与「${texts[k].text}」重叠`);
      }
    });
    return found;
  }

  return { g, texts: () => texts.map((t) => t.text), problems };
}
