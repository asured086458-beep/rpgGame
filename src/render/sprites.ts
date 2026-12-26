/**
 * Sprites are frames inside shared images. The packer cuts off their transparent margins, so
 * every frame knows where it belongs inside its original square cell; drawing code only deals
 * with the cell. Some sprites are baked here on the device instead of being shipped as images.
 */
export type SpriteSource = HTMLImageElement | HTMLCanvasElement;

export interface SpriteFrame {
  /** Place in the source image. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Offset of the visible part inside the cell. */
  ox: number;
  oy: number;
}

export interface Sprite {
  source: SpriteSource;
  cellW: number;
  cellH: number;
  /** One frame, or four: 0-2 walking, 3 attack. */
  frames: SpriteFrame[];
}

export type SpriteMap = Record<string, Sprite | null>;

/** Entry of scripts/build-atlases.mjs: [x, y, w, h, ox, oy] per frame. */
export interface AtlasEntry {
  cell: number;
  frames: number[][];
}

/** Units whose image holds four frames in a 2x2 grid. */
const SHEET_2X2_SLOTS = new Set<string>([
  'soldier_guard',
  'soldier_elite',
  'enemy_grunt',
  'enemy_runner',
  'enemy_brute',
  'enemy_flyer',
  'enemy_shaman',
  'enemy_elite',
  'enemy_vanguard',
  'enemy_twin',
  'boss_final',
]);

export function spriteFromAtlas(source: SpriteSource, entry: AtlasEntry): Sprite {
  return {
    source,
    cellW: entry.cell,
    cellH: entry.cell,
    frames: entry.frames.map(([x, y, w, h, ox, oy]) => ({ x, y, w, h, ox, oy })),
  };
}

/** Sprite from an image of its own, as used for replaced skins. */
export function spriteFromImage(slotKey: string, source: SpriteSource): Sprite | null {
  const natural = source as HTMLImageElement;
  const w = natural.naturalWidth || source.width || 0;
  const h = natural.naturalHeight || source.height || 0;
  if (w <= 0 || h <= 0) return null;
  const grid = SHEET_2X2_SLOTS.has(slotKey) && w >= 260 && h >= 260 ? 2 : 1;
  const cellW = Math.floor(w / grid);
  const cellH = Math.floor(h / grid);
  const frames: SpriteFrame[] = [];
  for (let i = 0; i < grid * grid; i++) {
    frames.push({ x: (i % grid) * cellW, y: Math.floor(i / grid) * cellH, w: cellW, h: cellH, ox: 0, oy: 0 });
  }
  return { source, cellW, cellH, frames };
}

export interface BlitOptions {
  /** Draws the outline of the sprite filled with white. */
  white?: boolean;
  /** Draws only the rows between these fractions of the cell height. */
  rows?: [number, number];
}

/** Draws one frame so that its whole cell fills the given box. */
export function blitSprite(
  g: CanvasRenderingContext2D,
  sprite: Sprite,
  frameIndex: number,
  left: number,
  top: number,
  w: number,
  h: number,
  opts: BlitOptions = {},
): void {
  const f = sprite.frames[frameIndex] || sprite.frames[0];
  const white = opts.white ? getWhiteFrame(sprite, f) : null;
  if (opts.white && !white) return;
  const [from, to] = opts.rows || [0, 1];
  const y0 = Math.max(f.oy, from * sprite.cellH);
  const y1 = Math.min(f.oy + f.h, to * sprite.cellH);
  if (y1 <= y0) return;
  const kx = w / sprite.cellW;
  const ky = h / sprite.cellH;
  g.drawImage(
    white || sprite.source,
    white ? 0 : f.x,
    (white ? 0 : f.y) + y0 - f.oy,
    f.w,
    y1 - y0,
    left + f.ox * kx,
    top + y0 * ky,
    f.w * kx,
    (y1 - y0) * ky,
  );
}

function createCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

const silhouettes = new Map<SpriteFrame, HTMLCanvasElement | null>();

/** The same frame filled with white; drawn over a unit it flashes the exact outline. */
function getWhiteFrame(sprite: Sprite, f: SpriteFrame): HTMLCanvasElement | null {
  const cached = silhouettes.get(f);
  if (cached !== undefined) return cached;
  const g = createCanvas(f.w, f.h);
  if (g) {
    g.drawImage(sprite.source, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, f.w, f.h);
  }
  const result = g ? g.canvas : null;
  silhouettes.set(f, result);
  return result;
}

/**
 * Outer edges of the boots and the gap between them, as fractions of the image width. Measured
 * from the opaque pixels of each image; measure again when a hero image is replaced.
 */
interface HeroRig {
  left: number;
  center: number;
  right: number;
}

export const HERO_RIGS: Record<string, HeroRig> = {
  hero_shield: { left: 0.308, center: 0.5, right: 0.692 },
  hero_ranger: { left: 0.304, center: 0.5, right: 0.681 },
  hero_mage: { left: 0.304, center: 0.5, right: 0.69 },
  promo_mingwang: { left: 0.31, center: 0.5, right: 0.685 },
  promo_liedi: { left: 0.393, center: 0.58, right: 0.772 },
  promo_zhuifeng: { left: 0.348, center: 0.54, right: 0.717 },
  promo_duying: { left: 0.308, center: 0.5, right: 0.69 },
  promo_leifa: { left: 0.308, center: 0.5, right: 0.692 },
  promo_bingpo: { left: 0.304, center: 0.5, right: 0.69 },
};

/** Offsets as fractions of the image size; y points down. */
interface HeroPose {
  leftLeg: [number, number];
  rightLeg: [number, number];
  bodyY: number;
  /** Sideways shift of the head; the body bends smoothly down to the hips. */
  bend: number;
  /** How far the hands are lifted. */
  leftArm: number;
  rightArm: number;
}

/** Frame order of the baked sheet: stand, left step, right step, attack. */
const HERO_POSES: HeroPose[] = [
  { leftLeg: [0, 0], rightLeg: [0, 0], bodyY: 0, bend: 0, leftArm: 0, rightArm: 0 },
  { leftLeg: [0.01, -0.055], rightLeg: [-0.01, 0], bodyY: -0.018, bend: -0.03, leftArm: -0.03, rightArm: 0.05 },
  { leftLeg: [0.01, 0], rightLeg: [-0.01, -0.055], bodyY: -0.018, bend: 0.03, leftArm: 0.05, rightArm: -0.03 },
  { leftLeg: [-0.025, 0], rightLeg: [0.035, 0], bodyY: 0.03, bend: 0.085, leftArm: -0.04, rightArm: 0.17 },
];

const HIP_Y = 0.85;
const SHOULDER_Y = 0.42;
const TORSO_HALF = 0.15;

/** img is one full cell of size x size pixels. */
function bakeHeroPose(img: SpriteSource, rig: HeroRig, pose: HeroPose, size: number): HTMLCanvasElement | null {
  const arms = createCanvas(size, size);
  const g = createCanvas(size, size);
  if (!arms || !g) return null;
  const px = (v: number) => Math.round(v * size);

  // 1. Lift the arms: every column outside the torso moves a little more than its neighbour, so
  //    no cut line appears. Heads and halos above the shoulders stay in place.
  const shoulder = px(SHOULDER_Y);
  const torsoL = px(rig.center - TORSO_HALF);
  const torsoR = px(rig.center + TORSO_HALF);
  arms.drawImage(img, 0, 0, size, shoulder, 0, 0, size, shoulder);
  for (let x = 0; x < size; x++) {
    const reach = x < torsoL ? (torsoL - x) / torsoL : x > torsoR ? (x - torsoR) / (size - torsoR) : 0;
    const lift = Math.sqrt(reach) * (x < torsoL ? pose.leftArm : pose.rightArm) * size;
    arms.drawImage(img, x, shoulder, 1, size - shoulder, x, shoulder - lift, 1, size - shoulder);
  }

  // 2. Legs go behind the body and reach under it exactly as far as it is lifted; more would
  //    stick out sideways when the stance is wide
  const hip = px(HIP_Y);
  const legTop = hip + Math.min(0, px(pose.bodyY)) - 1;
  const drawLeg = (from: number, to: number, [dx, dy]: [number, number]) => {
    g.drawImage(
      img,
      px(from),
      legTop,
      px(to) - px(from),
      size - legTop,
      px(from) + px(dx),
      legTop + px(dy),
      px(to) - px(from),
      size - legTop,
    );
  };
  drawLeg(rig.left, rig.center, pose.leftLeg);
  drawLeg(rig.center, rig.right, pose.rightLeg);

  // 3. The body, bent row by row; next to the legs only capes and weapons are left of it
  const bodyY = px(pose.bodyY);
  const src = arms.canvas;
  for (let y = 0; y < hip; y++) {
    const shift = pose.bend * size * Math.pow(1 - y / hip, 1.2);
    g.drawImage(src, 0, y, size, 1, shift, y + bodyY, size, 1);
  }
  const l = px(rig.left);
  const r = px(rig.right);
  g.drawImage(src, 0, hip, l, size - hip, 0, hip + bodyY, l, size - hip);
  g.drawImage(src, r, hip, size - r, size - hip, r, hip + bodyY, size - r, size - hip);
  return g.canvas;
}

const heroSheets = new Map<Sprite, Sprite | null>();

/** Four action frames of a hero (same order as the enemy sheets), made from the still image. */
export function getHeroSheet(slotKey: string, sprite: Sprite): Sprite | null {
  const cached = heroSheets.get(sprite);
  if (cached !== undefined) return cached;
  const rig = HERO_RIGS[slotKey];
  const size = sprite.cellW;
  const still = rig ? createCanvas(size, size) : null;
  const sheet = rig ? createCanvas(size * 2, size * 2) : null;
  if (still && sheet) {
    blitSprite(still, sprite, 0, 0, 0, size, size);
    HERO_POSES.forEach((pose, i) => {
      const cell = bakeHeroPose(still.canvas, rig, pose, size);
      if (cell) sheet.drawImage(cell, (i % 2) * size, Math.floor(i / 2) * size);
    });
  }
  const result: Sprite | null =
    still && sheet
      ? {
          source: sheet.canvas,
          cellW: size,
          cellH: size,
          frames: HERO_POSES.map((_, i) => ({
            x: (i % 2) * size,
            y: Math.floor(i / 2) * size,
            w: size,
            h: size,
            ox: 0,
            oy: 0,
          })),
        }
      : null;
  heroSheets.set(sprite, result);
  return result;
}
