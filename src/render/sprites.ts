/** Derived sprites that are baked once on the device instead of being shipped as extra images. */
export type SpriteSource = HTMLImageElement | HTMLCanvasElement;

export function spriteSize(img: SpriteSource): { w: number; h: number } {
  const natural = img as HTMLImageElement;
  return { w: natural.naturalWidth || img.width || 0, h: natural.naturalHeight || img.height || 0 };
}

function createCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

const silhouettes = new Map<SpriteSource, HTMLCanvasElement | null>();

/** The same sprite filled with white; drawn over a unit it flashes the exact outline. */
export function getWhiteSilhouette(img: SpriteSource): HTMLCanvasElement | null {
  const cached = silhouettes.get(img);
  if (cached !== undefined) return cached;
  const { w, h } = spriteSize(img);
  const g = createCanvas(w, h);
  if (g) {
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, w, h);
  }
  const result = g ? g.canvas : null;
  silhouettes.set(img, result);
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

function bakeHeroPose(img: SpriteSource, rig: HeroRig, pose: HeroPose, size: number): HTMLCanvasElement | null {
  const arms = createCanvas(size, size);
  const g = createCanvas(size, size);
  if (!arms || !g) return null;
  const px = (v: number) => Math.round(v * size);
  const { w, h } = spriteSize(img);
  const kx = w / size;
  const ky = h / size;

  // 1. Lift the arms: every column outside the torso moves a little more than its neighbour, so
  //    no cut line appears. Heads and halos above the shoulders stay in place.
  const shoulder = px(SHOULDER_Y);
  const torsoL = px(rig.center - TORSO_HALF);
  const torsoR = px(rig.center + TORSO_HALF);
  arms.drawImage(img, 0, 0, w, shoulder * ky, 0, 0, size, shoulder);
  for (let x = 0; x < size; x++) {
    const reach = x < torsoL ? (torsoL - x) / torsoL : x > torsoR ? (x - torsoR) / (size - torsoR) : 0;
    const lift = Math.sqrt(reach) * (x < torsoL ? pose.leftArm : pose.rightArm) * size;
    arms.drawImage(img, x * kx, shoulder * ky, kx, h - shoulder * ky, x, shoulder - lift, 1, size - shoulder);
  }

  // 2. Legs go behind the body and reach under it exactly as far as it is lifted; more would
  //    stick out sideways when the stance is wide
  const hip = px(HIP_Y);
  const legTop = hip + Math.min(0, px(pose.bodyY)) - 1;
  const drawLeg = (from: number, to: number, [dx, dy]: [number, number]) => {
    g.drawImage(
      img,
      px(from) * kx,
      legTop * ky,
      (px(to) - px(from)) * kx,
      h - legTop * ky,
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

const heroSheets = new Map<SpriteSource, HTMLCanvasElement | null>();

/** 2x2 action sheet of a hero (same layout as the enemy sheets), made from the still image. */
export function getHeroSheet(slotKey: string, img: SpriteSource): HTMLCanvasElement | null {
  const cached = heroSheets.get(img);
  if (cached !== undefined) return cached;
  const rig = HERO_RIGS[slotKey];
  const size = spriteSize(img).w;
  const sheet = rig && size > 0 ? createCanvas(size * 2, size * 2) : null;
  if (sheet) {
    HERO_POSES.forEach((pose, i) => {
      const cell = bakeHeroPose(img, rig, pose, size);
      if (cell) sheet.drawImage(cell, (i % 2) * size, Math.floor(i / 2) * size);
    });
  }
  const result = sheet ? sheet.canvas : null;
  heroSheets.set(img, result);
  return result;
}
