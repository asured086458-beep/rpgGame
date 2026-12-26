import { PALETTE } from '../config/palette';
import { ImpactEffect, Projectile } from '../core/state';
import { HURT_FLASH_TIME } from '../core/feedback';
import { PetId, PromotionId, TowerId } from '../types';
import { getHeroSheet, getWhiteSilhouette, HERO_RIGS, SpriteSource, spriteSize } from './sprites';

export interface CharacterRenderOpts {
  star?: number;
  promotion?: PromotionId | null;
  recoil?: number;
  hurtFlash?: number;
  time?: number;
  archetype?: string;
  frameIndex?: 0 | 1 | 2 | 3;
  swayAngle?: number;
  /** Mirrors the sprite when -1. */
  facing?: 1 | -1;
  /** Height factor for breathing, anchored at the feet. */
  stretch?: number;
}

/**
 * Hero action frames: 0 stand, 1 left step, 2 right step, 3 attack. `recoil` runs from 1 to 0
 * after each attack (from 2 after an ultimate, which holds the pose longer).
 */
export function resolveHeroAnimPose(
  hero: { recoil: number; runTimer: number; walkPhase: number },
  timeSec: number,
): { frameIndex: 0 | 1 | 2 | 3; offsetY: number; stretch: number } {
  if (hero.recoil > 0.2) {
    const t = Math.min(1, hero.recoil);
    return { frameIndex: 3, offsetY: -Math.sin(t * Math.PI * 0.5) * 5, stretch: 1 };
  }
  if (hero.runTimer > 0) {
    const step = Math.floor(hero.walkPhase) % 4;
    const sub = hero.walkPhase - Math.floor(hero.walkPhase);
    return {
      frameIndex: step === 0 ? 1 : step === 2 ? 2 : 0,
      offsetY: -Math.sin(sub * Math.PI) * 2.4,
      stretch: 1,
    };
  }
  return { frameIndex: 0, offsetY: 0, stretch: 1 + Math.sin(timeSec * 2.6) * 0.014 };
}

export const SHEET_2X2_SLOTS = new Set<string>([
  'soldier_guard',
  'soldier_elite',
  'enemy_grunt',
  'enemy_runner',
  'enemy_brute',
  'enemy_flyer',
  'enemy_shaman',
  'enemy_elite',
  'boss_final',
]);

const WALK_SEQUENCE: Array<0 | 1 | 2 | 1> = [0, 1, 2, 1];

export function resolveUnitAnimPose(
  walkPhase: number,
  isMoving: boolean,
  attackAnimTimer: number,
  lungeDir: 1 | -1,
): { frameIndex: 0 | 1 | 2 | 3; offsetY: number; swayAngle: number } {
  if (attackAnimTimer > 0) {
    const t = Math.min(1, attackAnimTimer / 0.36);
    const lunge = Math.sin(t * Math.PI) * 5.5 * lungeDir;
    return { frameIndex: 3, offsetY: lunge, swayAngle: 0 };
  }
  if (isMoving) {
    const stepIdx = ((Math.floor(walkPhase) % 4) + 4) % 4;
    const frameIndex = WALK_SEQUENCE[stepIdx];
    const sub = walkPhase - Math.floor(walkPhase);
    const hop = -Math.sin(sub * Math.PI) * 2.1;
    const swayAngle = stepIdx === 0 ? -0.042 : stepIdx === 2 ? 0.042 : 0;
    return { frameIndex, offsetY: hop, swayAngle };
  }
  return { frameIndex: 1, offsetY: 0, swayAngle: 0 };
}

const TAU = Math.PI * 2;

export function roundRectPath(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

/**
 * 统一右下接地接触阴影（左上 45° 光源 -> 右下深灰绿半透明阴影）
 */
export function drawContactShadow(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  g.save();
  g.fillStyle = PALETTE.contactShadow;
  g.beginPath();
  g.ellipse(cx + rx * 0.12, cy, rx, ry, 0, 0, TAU);
  g.fill();
  g.restore();
}

/**
 * 离线烘焙 3×2 战术微标图集（金币、城门、试炼门、锻锤、兵书、灵兽），确保 54px 内高对比可读
 */
export function bakeHudIconAtlas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cell = 64;
  const cv = document.createElement('canvas');
  cv.width = cell * 3;
  cv.height = cell * 2;
  const g = cv.getContext('2d');
  if (!g) return null;

  const drawCell = (col: number, row: number, fn: (ctx: CanvasRenderingContext2D) => void) => {
    g.save();
    g.translate(col * cell + cell * 0.5, row * cell + cell * 0.5);
    fn(g);
    g.restore();
  };

  // (0,0) 五铢铜钱
  drawCell(0, 0, (c) => {
    c.fillStyle = PALETTE.gold;
    c.strokeStyle = PALETTE.woodDark;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 0, 20, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = PALETTE.cream;
    c.fillRect(-6, -6, 12, 12);
    c.strokeRect(-6, -6, 12, 12);
  });

  // (1,0) 雄关城门
  drawCell(1, 0, (c) => {
    c.fillStyle = PALETTE.canvas;
    c.strokeStyle = PALETTE.woodDark;
    c.lineWidth = 4;
    roundRectPath(c, -20, -14, 40, 32, 6);
    c.fill();
    c.stroke();
    c.fillStyle = PALETTE.coral;
    roundRectPath(c, -9, 0, 18, 18, 8);
    c.fill();
    c.stroke();
  });

  // (2,0) 试炼挑战门
  drawCell(2, 0, (c) => {
    c.strokeStyle = PALETTE.coral;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 2, 18, Math.PI, 0);
    c.lineTo(18, 20);
    c.moveTo(-18, 2);
    c.lineTo(-18, 20);
    c.stroke();
    c.fillStyle = PALETTE.gold;
    c.beginPath();
    c.arc(0, 4, 7, 0, TAU);
    c.fill();
  });

  // (0,1) 锻造兵符
  drawCell(0, 1, (c) => {
    c.fillStyle = PALETTE.slate;
    c.strokeStyle = PALETTE.woodDark;
    c.lineWidth = 4;
    roundRectPath(c, -16, -16, 32, 16, 5);
    c.fill();
    c.stroke();
    c.fillStyle = PALETTE.wood;
    c.fillRect(-4, 0, 8, 20);
    c.strokeRect(-4, 0, 8, 20);
  });

  // (1,1) 升级兵书
  drawCell(1, 1, (c) => {
    c.fillStyle = PALETTE.cream;
    c.strokeStyle = PALETTE.woodDark;
    c.lineWidth = 4;
    roundRectPath(c, -16, -20, 32, 40, 5);
    c.fill();
    c.stroke();
    c.fillStyle = PALETTE.coral;
    c.fillRect(-8, -10, 16, 6);
    c.fillStyle = PALETTE.wood;
    c.fillRect(-8, 2, 16, 4);
  });

  // (2,1) 神兽灵印
  drawCell(2, 1, (c) => {
    c.fillStyle = PALETTE.mint;
    c.strokeStyle = PALETTE.woodDark;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 2, 18, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = PALETTE.gold;
    c.beginPath();
    c.arc(0, 2, 7, 0, TAU);
    c.fill();
  });

  return cv;
}

/**
 * 绘制所有 12 个标准槽位（3 英雄 A-Pose + 6 机关塔对称造型 + 魔卒/试炼兽/魔尊）
 * 同时供局内 Canvas 动画与 Studio __renderSlots(256) 高清特写调用
 */
export function drawCharacterSlot(
  g: CanvasRenderingContext2D,
  slotKey: string,
  size: number,
  customImg: HTMLImageElement | null,
  opts: CharacterRenderOpts = {},
): void {
  const s = size / 100;
  const star = opts.star || 1;
  const promo = opts.promotion || null;
  const recoil = opts.recoil || 0;

  g.save();
  if (opts.swayAngle) {
    g.rotate(opts.swayAngle);
  }
  if (recoil > 0) {
    g.scale(1 + recoil * 0.08, 1 - recoil * 0.06);
  }
  if (opts.stretch && opts.stretch !== 1) {
    g.translate(0, 38 * s);
    g.scale(1, opts.stretch);
    g.translate(0, -38 * s);
  }
  if (opts.facing === -1) g.scale(-1, 1);

  // 若已替换为 AI 精修 PNG 贴图（支持单帧与 2×2 四帧序列帧图集）
  if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    const isAir = opts.archetype === 'flyer';
    drawContactShadow(g, 0, (isAir ? 44 : 38) * s, 26 * s, 7.5 * s);

    if (promo || star >= 3) {
      g.save();
      g.strokeStyle = promo ? PALETTE.coral : PALETTE.gold;
      g.lineWidth = 2.6 * s;
      g.beginPath();
      g.ellipse(0, 35 * s, 26 * s, 8 * s, 0, 0, TAU);
      g.stroke();
      g.restore();
    }

    const heroSheet = HERO_RIGS[slotKey] ? getHeroSheet(slotKey, customImg) : null;
    const sprite: SpriteSource = heroSheet || customImg;
    const { w: iw, h: ih } = spriteSize(sprite);
    const targetBox = size * 0.96;

    const blit = (img: SpriteSource) => {
      if (heroSheet || (SHEET_2X2_SLOTS.has(slotKey) && iw >= 260 && ih >= 260)) {
        const cellW = Math.floor(iw / 2);
        const cellH = Math.floor(ih / 2);
        const fi = opts.frameIndex ?? (heroSheet ? 0 : 1);
        const sx = (fi % 2) * cellW;
        const sy = Math.floor(fi / 2) * cellH;
        const top = heroSheet ? 0.52 : 0.54;
        g.drawImage(img, sx, sy, cellW, cellH, -targetBox * 0.5, -targetBox * top, targetBox, targetBox);
      } else {
        const ar = iw / ih;
        const dw = ar >= 1 ? targetBox : targetBox * ar;
        const dh = ar >= 1 ? targetBox / ar : targetBox;
        g.drawImage(img, -dw * 0.5, -dh * 0.52, dw, dh);
      }
    };
    blit(sprite);

    if (opts.hurtFlash && opts.hurtFlash > 0) {
      const white = getWhiteSilhouette(sprite);
      if (white) {
        g.globalAlpha *= Math.min(1, opts.hurtFlash / HURT_FLASH_TIME) * 0.85;
        blit(white);
      }
    }
    g.restore();
    return;
  }

  const strokeInk = PALETTE.ink;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  switch (slotKey) {
    case 'hero_shield':
      drawHeroShieldAPose(g, s, promo, strokeInk);
      break;
    case 'hero_ranger':
      drawHeroRangerAPose(g, s, promo, strokeInk);
      break;
    case 'hero_mage':
      drawHeroMageAPose(g, s, promo, strokeInk);
      break;
    case 'tower_arrow':
      drawTowerArrow(g, s, star, strokeInk);
      break;
    case 'tower_cannon':
      drawTowerCannon(g, s, star, strokeInk);
      break;
    case 'tower_ice':
      drawTowerIce(g, s, star, strokeInk);
      break;
    case 'tower_thunder':
      drawTowerThunder(g, s, star, strokeInk);
      break;
    case 'tower_poison':
      drawTowerPoison(g, s, star, strokeInk);
      break;
    case 'tower_barracks':
      drawTowerBarracks(g, s, star, strokeInk);
      break;
    case 'boss_trial':
      drawBossTrial(g, s, strokeInk);
      break;
    case 'boss_final':
      drawBossFinal(g, s, strokeInk);
      break;
    case 'enemy_grunt':
    default:
      drawEnemyByArchetype(g, s, opts.archetype || 'grunt', strokeInk);
      break;
  }

  if (opts.hurtFlash && opts.hurtFlash > 0) {
    g.globalAlpha = 0.55;
    g.fillStyle = PALETTE.creamSoft;
    g.beginPath();
    g.arc(0, 0, 36 * s, 0, TAU);
    g.fill();
  }

  g.restore();
}

const DISSOLVE_STRIPS = 6;

/**
 * Death of an enemy: a white flash, then the body rises in horizontal strips that drift apart.
 * progress goes from 0 to 1.
 */
export function drawDeathDissolve(
  g: CanvasRenderingContext2D,
  img: SpriteSource | null,
  size: number,
  progress: number,
): void {
  if (!img) return;
  const { w, h } = spriteSize(img);
  if (w <= 0) return;
  const white = progress < 0.3 ? getWhiteSilhouette(img) : null;
  const sprite = white || img;
  const cellW = Math.floor(w / 2);
  const stripH = Math.floor(h / 2) / DISSOLVE_STRIPS;
  const box = size * 0.96;
  const drift = Math.max(0, progress - 0.15);

  g.save();
  g.globalAlpha = white ? 0.95 : Math.max(0, 1 - (progress - 0.3) / 0.7);
  for (let i = 0; i < DISSOLVE_STRIPS; i++) {
    // Upper strips fly further than the feet
    const rise = drift * box * 0.42 * (1 - i / DISSOLVE_STRIPS);
    const side = (i % 2 === 0 ? 1 : -1) * drift * drift * box * 0.3;
    g.drawImage(
      sprite,
      cellW,
      i * stripH,
      cellW,
      stripH,
      -box * 0.5 + side,
      -box * 0.54 + (i * box) / DISSOLVE_STRIPS - rise,
      box,
      box / DISSOLVE_STRIPS,
    );
  }
  g.restore();
}

function drawToyHead(g: CanvasRenderingContext2D, s: number, y: number, stroke: string): void {
  g.fillStyle = PALETTE.cream;
  g.strokeStyle = stroke;
  g.lineWidth = 3.2 * s;
  g.beginPath();
  g.arc(0, y * s, 17 * s, 0, TAU);
  g.fill();
  g.stroke();

  // 左上 45° 高光点
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.arc(-6 * s, (y - 6) * s, 3.5 * s, 0, TAU);
  g.fill();

  // 豆豆眼
  g.fillStyle = stroke;
  g.beginPath();
  g.arc(-6 * s, (y + 2) * s, 2.3 * s, 0, TAU);
  g.arc(6 * s, (y + 2) * s, 2.3 * s, 0, TAU);
  g.fill();
}

/**
 * 重甲盾卫 — 标准正面站立对称 A-Pose 潮玩手办
 */
function drawHeroShieldAPose(
  g: CanvasRenderingContext2D,
  s: number,
  promo: PromotionId | null,
  stroke: string,
): void {
  drawContactShadow(g, 0, 40 * s, 28 * s, 8 * s);
  g.lineWidth = 3.2 * s;
  g.strokeStyle = stroke;

  // 觉醒披风（对称垂落）
  if (promo) {
    g.fillStyle = promo === 'mingwang' ? PALETTE.gold : PALETTE.coral;
    g.beginPath();
    g.moveTo(-20 * s, -4 * s);
    g.lineTo(20 * s, -4 * s);
    g.lineTo(28 * s, 36 * s);
    g.lineTo(-28 * s, 36 * s);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // 双足对称站立
  g.fillStyle = PALETTE.woodDark;
  roundRectPath(g, -15 * s, 26 * s, 11 * s, 14 * s, 4 * s);
  g.fill();
  g.stroke();
  roundRectPath(g, 4 * s, 26 * s, 11 * s, 14 * s, 4 * s);
  g.fill();
  g.stroke();

  // 对称外展双臂 (标准 A-Pose 约 28°)
  g.fillStyle = PALETTE.slate;
  g.beginPath();
  g.moveTo(-18 * s, -2 * s);
  g.lineTo(-32 * s, 18 * s);
  g.lineTo(-23 * s, 23 * s);
  g.lineTo(-13 * s, 8 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(18 * s, -2 * s);
  g.lineTo(32 * s, 18 * s);
  g.lineTo(23 * s, 23 * s);
  g.lineTo(13 * s, 8 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 重甲躯干
  g.fillStyle = promo === 'mingwang' ? PALETTE.gold : PALETTE.wood;
  roundRectPath(g, -18 * s, -4 * s, 36 * s, 33 * s, 9 * s);
  g.fill();
  g.stroke();

  // 护心胸甲
  g.fillStyle = PALETTE.coral;
  roundRectPath(g, -11 * s, 2 * s, 22 * s, 20 * s, 6 * s);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(0, 12 * s, 5 * s, 0, TAU);
  g.fill();

  // 头部与国风兜鍪（露出豆豆眼）
  drawToyHead(g, s, -19, stroke);
  g.fillStyle = promo === 'liedi' ? PALETTE.coral : PALETTE.wood;
  g.beginPath();
  g.arc(0, -24 * s, 18 * s, Math.PI, 0);
  g.lineTo(20 * s, -22 * s);
  g.lineTo(-20 * s, -22 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 头顶红缨冠饰
  g.fillStyle = promo === 'mingwang' ? PALETTE.gold : PALETTE.coral;
  roundRectPath(g, -4 * s, -45 * s, 8 * s, 11 * s, 3 * s);
  g.fill();
  g.stroke();
}

/**
 * 追风游侠 — 标准正面站立对称 A-Pose 潮玩手办
 */
function drawHeroRangerAPose(
  g: CanvasRenderingContext2D,
  s: number,
  promo: PromotionId | null,
  stroke: string,
): void {
  drawContactShadow(g, 0, 40 * s, 25 * s, 7.5 * s);
  g.lineWidth = 3.2 * s;
  g.strokeStyle = stroke;

  if (promo) {
    g.fillStyle = promo === 'duying' ? PALETTE.poisonMoss : PALETTE.mintDeep;
    g.beginPath();
    g.moveTo(-18 * s, -3 * s);
    g.lineTo(18 * s, -3 * s);
    g.lineTo(26 * s, 35 * s);
    g.lineTo(-26 * s, 35 * s);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // 双靴
  g.fillStyle = PALETTE.wood;
  roundRectPath(g, -13 * s, 26 * s, 10 * s, 14 * s, 4 * s);
  g.fill();
  g.stroke();
  roundRectPath(g, 3 * s, 26 * s, 10 * s, 14 * s, 4 * s);
  g.fill();
  g.stroke();

  // 对称 A-Pose 双臂
  g.fillStyle = PALETTE.canvas;
  g.beginPath();
  g.moveTo(-15 * s, -2 * s);
  g.lineTo(-30 * s, 18 * s);
  g.lineTo(-22 * s, 22 * s);
  g.lineTo(-11 * s, 7 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(15 * s, -2 * s);
  g.lineTo(30 * s, 18 * s);
  g.lineTo(22 * s, 22 * s);
  g.lineTo(11 * s, 7 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 轻甲劲装躯干
  g.fillStyle = promo === 'duying' ? PALETTE.mintForest : PALETTE.mint;
  roundRectPath(g, -16 * s, -4 * s, 32 * s, 32 * s, 8 * s);
  g.fill();
  g.stroke();

  // 束腰革带
  g.fillStyle = PALETTE.wood;
  g.fillRect(-15 * s, 14 * s, 30 * s, 6 * s);
  g.fillStyle = PALETTE.gold;
  g.fillRect(-4 * s, 13 * s, 8 * s, 8 * s);

  drawToyHead(g, s, -19, stroke);

  // 游侠束发冠巾
  g.fillStyle = PALETTE.mintForest;
  g.beginPath();
  g.arc(0, -23 * s, 17 * s, Math.PI, 0);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(0, -39 * s, 5 * s, 0, TAU);
  g.fill();
  g.stroke();
}

/**
 * 玄雷方士 — 标准正面站立对称 A-Pose 潮玩手办
 */
function drawHeroMageAPose(
  g: CanvasRenderingContext2D,
  s: number,
  promo: PromotionId | null,
  stroke: string,
): void {
  drawContactShadow(g, 0, 40 * s, 26 * s, 7.5 * s);
  g.lineWidth = 3.2 * s;
  g.strokeStyle = stroke;

  // 对称广袖 A-Pose
  g.fillStyle = promo === 'bingpo' ? PALETTE.frostJade : PALETTE.canvas;
  g.beginPath();
  g.moveTo(-16 * s, -3 * s);
  g.lineTo(-33 * s, 19 * s);
  g.lineTo(-22 * s, 25 * s);
  g.lineTo(-12 * s, 10 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(16 * s, -3 * s);
  g.lineTo(33 * s, 19 * s);
  g.lineTo(22 * s, 25 * s);
  g.lineTo(12 * s, 10 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 道袍长衫
  g.fillStyle = PALETTE.cream;
  g.beginPath();
  g.moveTo(-15 * s, -4 * s);
  g.lineTo(15 * s, -4 * s);
  g.lineTo(21 * s, 36 * s);
  g.lineTo(-21 * s, 36 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 正中朱砂符绶
  g.fillStyle = promo === 'leifa' ? PALETTE.gold : promo === 'bingpo' ? PALETTE.frostJade : PALETTE.coral;
  g.fillRect(-5 * s, -3 * s, 10 * s, 38 * s);
  g.strokeRect(-5 * s, -3 * s, 10 * s, 38 * s);

  drawToyHead(g, s, -19, stroke);

  // 道冠斗笠
  g.fillStyle = PALETTE.wood;
  g.beginPath();
  g.moveTo(0, -45 * s);
  g.lineTo(20 * s, -24 * s);
  g.lineTo(-20 * s, -24 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(0, -32 * s, 4 * s, 0, TAU);
  g.fill();
}

function drawTowerBasePlinth(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawContactShadow(g, 0, 34 * s, 28 * s, 8 * s);
  g.fillStyle = star >= 3 ? PALETTE.goldSoft : PALETTE.canvas;
  g.strokeStyle = stroke;
  g.lineWidth = 3 * s;
  roundRectPath(g, -26 * s, 12 * s, 52 * s, 22 * s, 7 * s);
  g.fill();
  g.stroke();
}

function drawTowerArrow(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  g.fillStyle = PALETTE.wood;
  roundRectPath(g, -18 * s, -10 * s, 36 * s, 26 * s, 6 * s);
  g.fill();
  g.stroke();

  // 飞檐弩顶
  g.fillStyle = star >= 3 ? PALETTE.coral : PALETTE.woodDark;
  g.beginPath();
  g.moveTo(0, -34 * s);
  g.lineTo(25 * s, -10 * s);
  g.lineTo(-25 * s, -10 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 正中对称连弩弓臂
  g.strokeStyle = PALETTE.gold;
  g.lineWidth = 4 * s;
  g.beginPath();
  g.arc(0, -4 * s, 16 * s, Math.PI * 1.15, Math.PI * 1.85);
  g.stroke();
  g.beginPath();
  g.moveTo(0, -24 * s);
  g.lineTo(0, 6 * s);
  g.stroke();
}

function drawTowerCannon(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  g.fillStyle = PALETTE.wood;
  roundRectPath(g, -22 * s, 2 * s, 44 * s, 16 * s, 6 * s);
  g.fill();
  g.stroke();

  // 圆润石炮球体
  g.fillStyle = PALETTE.slateDark;
  g.beginPath();
  g.arc(0, -8 * s, 20 * s, 0, TAU);
  g.fill();
  g.stroke();

  // 左上高光
  g.fillStyle = PALETTE.slateLight;
  g.beginPath();
  g.arc(-7 * s, -15 * s, 5 * s, 0, TAU);
  g.fill();

  // 炮口红金火芯
  g.fillStyle = PALETTE.ink;
  g.beginPath();
  g.arc(0, -11 * s, 9 * s, 0, TAU);
  g.fill();
  g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.coral;
  g.beginPath();
  g.arc(0, -11 * s, 4.5 * s, 0, TAU);
  g.fill();
}

function drawTowerIce(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  g.fillStyle = PALETTE.frostJade;
  g.beginPath();
  g.moveTo(0, -36 * s);
  g.lineTo(20 * s, -6 * s);
  g.lineTo(0, 18 * s);
  g.lineTo(-20 * s, -6 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 冰晶内芯高光
  g.fillStyle = PALETTE.creamSoft;
  g.beginPath();
  g.moveTo(0, -24 * s);
  g.lineTo(9 * s, -6 * s);
  g.lineTo(0, 7 * s);
  g.lineTo(-9 * s, -6 * s);
  g.closePath();
  g.fill();
}

function drawTowerThunder(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  g.fillStyle = PALETTE.slate;
  roundRectPath(g, -18 * s, -4 * s, 36 * s, 20 * s, 6 * s);
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.cream;
  g.beginPath();
  g.arc(0, -14 * s, 17 * s, 0, TAU);
  g.fill();
  g.stroke();

  // 泥金雷纹徽记
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.moveTo(4 * s, -27 * s);
  g.lineTo(-8 * s, -13 * s);
  g.lineTo(1 * s, -13 * s);
  g.lineTo(-4 * s, 0);
  g.lineTo(9 * s, -15 * s);
  g.lineTo(0, -15 * s);
  g.closePath();
  g.fill();
}

function drawTowerPoison(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  // 青绿药鼎
  g.fillStyle = PALETTE.mintForest;
  roundRectPath(g, -20 * s, -12 * s, 40 * s, 28 * s, 11 * s);
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.mint;
  g.beginPath();
  g.ellipse(0, -12 * s, 19 * s, 7 * s, 0, 0, TAU);
  g.fill();
  g.stroke();

  // 升腾瘴气泡泡
  g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.mintLight;
  g.beginPath();
  g.arc(-6 * s, -24 * s, 5 * s, 0, TAU);
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(7 * s, -31 * s, 6.5 * s, 0, TAU);
  g.fill();
  g.stroke();
}

function drawTowerBarracks(g: CanvasRenderingContext2D, s: number, star: number, stroke: string): void {
  drawTowerBasePlinth(g, s, star, stroke);
  // 蜀汉军帐
  g.fillStyle = PALETTE.cream;
  g.beginPath();
  g.moveTo(-22 * s, 16 * s);
  g.lineTo(-14 * s, -16 * s);
  g.lineTo(14 * s, -16 * s);
  g.lineTo(22 * s, 16 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.coral;
  g.beginPath();
  g.moveTo(0, -34 * s);
  g.lineTo(22 * s, -14 * s);
  g.lineTo(-22 * s, -14 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.wood;
  roundRectPath(g, -7 * s, -1 * s, 14 * s, 17 * s, 4 * s);
  g.fill();
  g.stroke();
}

function drawEnemyByArchetype(
  g: CanvasRenderingContext2D,
  s: number,
  archetype: string,
  stroke: string,
): void {
  if (archetype === 'boss') {
    drawBossFinal(g, s, stroke);
    return;
  }
  if (archetype === 'elite') {
    drawBossTrial(g, s * 0.92, stroke);
    return;
  }

  const isFlyer = archetype === 'flyer';
  drawContactShadow(g, 0, (isFlyer ? 38 : 30) * s, 20 * s, 6 * s);
  g.strokeStyle = stroke;
  g.lineWidth = 3 * s;

  if (isFlyer) {
    // 机关飞鸢魔鸦
    g.fillStyle = PALETTE.canvasDeep;
    g.beginPath();
    g.moveTo(-30 * s, -4 * s);
    g.lineTo(0, -14 * s);
    g.lineTo(30 * s, -4 * s);
    g.lineTo(0, 8 * s);
    g.closePath();
    g.fill();
    g.stroke();
  }

  const bodyColor =
    archetype === 'runner'
      ? PALETTE.coral
      : archetype === 'brute'
        ? PALETTE.slateDark
        : archetype === 'shaman'
          ? PALETTE.mintForest
          : PALETTE.wood;

  g.fillStyle = bodyColor;
  g.beginPath();
  g.arc(0, (isFlyer ? -6 : 4) * s, (archetype === 'brute' ? 23 : 19) * s, 0, TAU);
  g.fill();
  g.stroke();

  // 小犄角
  g.fillStyle = PALETTE.canvas;
  g.beginPath();
  g.moveTo(-15 * s, -12 * s);
  g.lineTo(-22 * s, -25 * s);
  g.lineTo(-7 * s, -17 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(15 * s, -12 * s);
  g.lineTo(22 * s, -25 * s);
  g.lineTo(7 * s, -17 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 亮黄眼神与威严眉线
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(-6 * s, (isFlyer ? -6 : 3) * s, 3.4 * s, 0, TAU);
  g.arc(6 * s, (isFlyer ? -6 : 3) * s, 3.4 * s, 0, TAU);
  g.fill();
  g.strokeStyle = stroke;
  g.lineWidth = 2.4 * s;
  g.beginPath();
  g.moveTo(-10 * s, (isFlyer ? -11 : -2) * s);
  g.lineTo(-3 * s, (isFlyer ? -9 : 0) * s);
  g.moveTo(10 * s, (isFlyer ? -11 : -2) * s);
  g.lineTo(3 * s, (isFlyer ? -9 : 0) * s);
  g.stroke();
}

/**
 * 【Boss 例外】试炼镇狱兽 — 允许宽肩张臂尖角威慑剪影
 */
function drawBossTrial(g: CanvasRenderingContext2D, s: number, stroke: string): void {
  drawContactShadow(g, 0, 38 * s, 32 * s, 9 * s);
  g.strokeStyle = stroke;
  g.lineWidth = 3.4 * s;

  // 张臂利爪剪影
  g.fillStyle = PALETTE.woodDark;
  g.beginPath();
  g.moveTo(-20 * s, -8 * s);
  g.lineTo(-40 * s, -18 * s);
  g.lineTo(-34 * s, 14 * s);
  g.lineTo(-18 * s, 12 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(20 * s, -8 * s);
  g.lineTo(40 * s, -18 * s);
  g.lineTo(34 * s, 14 * s);
  g.lineTo(18 * s, 12 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 重岩兽躯
  g.fillStyle = PALETTE.slateDark;
  roundRectPath(g, -24 * s, -18 * s, 48 * s, 50 * s, 14 * s);
  g.fill();
  g.stroke();

  // 珊瑚橙双角
  g.fillStyle = PALETTE.coral;
  g.beginPath();
  g.moveTo(-18 * s, -18 * s);
  g.lineTo(-26 * s, -38 * s);
  g.lineTo(-8 * s, -18 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(18 * s, -18 * s);
  g.lineTo(26 * s, -38 * s);
  g.lineTo(8 * s, -18 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(-9 * s, -2 * s, 4.2 * s, 0, TAU);
  g.arc(9 * s, -2 * s, 4.2 * s, 0, TAU);
  g.fill();
}

/**
 * 【Boss 例外】九幽魔尊 — 终极首领张臂尖刺霸气剪影
 */
function drawBossFinal(g: CanvasRenderingContext2D, s: number, stroke: string): void {
  drawContactShadow(g, 0, 40 * s, 36 * s, 10 * s);
  g.strokeStyle = stroke;
  g.lineWidth = 3.6 * s;

  // 张臂炎翼
  g.fillStyle = PALETTE.coral;
  g.beginPath();
  g.moveTo(-22 * s, -12 * s);
  g.lineTo(-44 * s, -26 * s);
  g.lineTo(-38 * s, 16 * s);
  g.lineTo(-20 * s, 14 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.beginPath();
  g.moveTo(22 * s, -12 * s);
  g.lineTo(44 * s, -26 * s);
  g.lineTo(38 * s, 16 * s);
  g.lineTo(20 * s, 14 * s);
  g.closePath();
  g.fill();
  g.stroke();

  // 玄铁魔铠主体
  g.fillStyle = PALETTE.woodDark;
  roundRectPath(g, -26 * s, -20 * s, 52 * s, 54 * s, 15 * s);
  g.fill();
  g.stroke();

  // 黄金皇冠尖角
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.moveTo(0, -44 * s);
  g.lineTo(11 * s, -20 * s);
  g.lineTo(-11 * s, -20 * s);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = PALETTE.coral;
  g.beginPath();
  g.arc(-10 * s, -2 * s, 4.8 * s, 0, TAU);
  g.arc(10 * s, -2 * s, 4.8 * s, 0, TAU);
  g.fill();
  g.fillStyle = PALETTE.gold;
  roundRectPath(g, -12 * s, 12 * s, 24 * s, 7 * s, 3 * s);
  g.fill();
}

export function drawBarracksSoldier(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  elite: boolean,
  hpRatio: number,
  customImg: HTMLImageElement | null = null,
  walkPhase = 0,
  isMoving = false,
  attackAnimTimer = 0,
  hurtFlash = 0,
): void {
  const pose = resolveUnitAnimPose(walkPhase, isMoving, attackAnimTimer, -1);
  g.save();
  g.translate(x, y + pose.offsetY);
  drawContactShadow(g, 0, 12 - pose.offsetY * 0.4, 11, 3.8);

  if (pose.swayAngle) {
    g.rotate(pose.swayAngle);
  }

  if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    const sz = elite ? 33 : 29;
    const iw = customImg.naturalWidth || customImg.width;
    const ih = customImg.naturalHeight || customImg.height;
    const blit = (img: SpriteSource) => {
      if (iw >= 260 && ih >= 260) {
        const cellW = Math.floor(iw / 2);
        const cellH = Math.floor(ih / 2);
        const sx = (pose.frameIndex % 2) * cellW;
        const sy = Math.floor(pose.frameIndex / 2) * cellH;
        g.drawImage(img, sx, sy, cellW, cellH, -sz * 0.5, -sz * 0.58, sz, sz);
      } else {
        g.drawImage(img, -sz * 0.5, -sz * 0.58, sz, sz);
      }
    };
    blit(customImg);
    const white = hurtFlash > 0 ? getWhiteSilhouette(customImg) : null;
    if (white) {
      g.globalAlpha = Math.min(1, hurtFlash / HURT_FLASH_TIME) * 0.85;
      blit(white);
      g.globalAlpha = 1;
    }
  } else {
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 2;
    g.fillStyle = elite ? PALETTE.gold : PALETTE.mintForest;
    roundRectPath(g, -7, -3, 14, 13, 4);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.cream;
    g.beginPath();
    g.arc(0, -8, 6, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = elite ? PALETTE.coral : PALETTE.wood;
    g.beginPath();
    g.arc(7, 3, 5, 0, TAU);
    g.fill();
    g.stroke();
  }

  // 血条保持水平不随身体摇摆倾斜
  if (pose.swayAngle) {
    g.rotate(-pose.swayAngle);
  }
  g.fillStyle = PALETTE.woodDark;
  g.fillRect(-9, -20, 18, 3.5);
  g.fillStyle = PALETTE.hpGreen;
  g.fillRect(-9, -20, Math.max(0, 18 * hpRatio), 3.5);
  g.restore();
}

/**
 * 防御塔开火瞬间的塔口闪光 / 炮口火烟 / 法阵脉冲反馈
 */
export function drawTowerMuzzleFlash(
  g: CanvasRenderingContext2D,
  towerId: TowerId,
  star: number,
  cx: number,
  cy: number,
  fireAngle: number,
  flashTimer: number,
): void {
  if (flashTimer <= 0) return;
  const alpha = Math.min(1, flashTimer / 0.22);
  g.save();
  g.globalAlpha = alpha;

  if (towerId === 'barracks') {
    // 营门出兵暖金亮光
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(cx, cy + 10, 8 * alpha, 0, TAU);
    g.fill();
    g.restore();
    return;
  }

  if (towerId === 'thunder') {
    // 法坛雷鼓激波环
    g.strokeStyle = PALETTE.gold;
    g.lineWidth = star >= 3 ? 2.8 : 2;
    g.beginPath();
    g.arc(cx, cy - 8, 10 + (1 - alpha) * 14, 0, TAU);
    g.stroke();
    g.restore();
    return;
  }

  if (towerId === 'poison') {
    // 毒鼎冒泡迸溅
    g.fillStyle = PALETTE.mint;
    g.beginPath();
    g.arc(cx - 5, cy - 15 - (1 - alpha) * 6, 3.5, 0, TAU);
    g.arc(cx + 6, cy - 17 - (1 - alpha) * 7, 4, 0, TAU);
    g.fill();
    g.restore();
    return;
  }

  const mx = cx + Math.cos(fireAngle) * 14;
  const my = cy - 6 + Math.sin(fireAngle) * 14;
  g.translate(mx, my);
  g.rotate(fireAngle);

  if (towerId === 'cannon') {
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.arc(2, 0, (star >= 3 ? 9 : 7) * alpha, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, 0, 4.5 * alpha, 0, TAU);
    g.fill();
  } else if (towerId === 'ice') {
    g.strokeStyle = PALETTE.creamSoft;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(7, 0);
    g.moveTo(1, -5);
    g.lineTo(1, 5);
    g.stroke();
  } else {
    // 连弩弓弦破风闪
    g.strokeStyle = star >= 3 ? PALETTE.gold : PALETTE.creamSoft;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-2, -6);
    g.quadraticCurveTo(5, 0, -2, 6);
    g.stroke();
  }
  g.restore();
}

const PROJ_SLOT_MAP: Record<Projectile['kind'], string> = {
  arrow: 'proj_arrow',
  cannon: 'proj_cannon',
  ice: 'proj_ice',
  thunder_orb: 'proj_thunder',
  poison: 'proj_poison',
  talisman: 'proj_talisman',
  venom_dagger: 'proj_venom_dagger',
};

/**
 * 绘制 6 大防御塔与 3 大英雄射出的 3D 潮玩实体物品（支持朝向旋转、高抛投影、3★放大与金色尾迹）
 */
export function drawProjectileItem(
  g: CanvasRenderingContext2D,
  p: Projectile,
  customImages: Record<string, HTMLImageElement | null>,
): void {
  const starScale = p.star >= 3 ? 1.26 : 1.0;

  // 1. 抛物线投射物的地面分离落影（石炮弹、毒药瓮）
  const lift = Math.max(0, p.groundY - p.y);
  if (p.arcHeight > 0) {
    const shadowScale = Math.max(0.55, 1 - lift / 130);
    g.save();
    g.fillStyle = PALETTE.contactShadow;
    g.beginPath();
    g.ellipse(
      p.groundX,
      p.groundY + 4,
      7.5 * shadowScale * starScale,
      3.4 * shadowScale * starScale,
      0,
      0,
      TAU,
    );
    g.fill();
    g.restore();
  }

  // 2. 速度流光尾迹（3★+ 强化金色/属性流光带）
  g.save();
  const tailLen = (p.star >= 3 ? 19 : 12) * (p.kind === 'cannon' ? 0.75 : 1);
  const tailX = p.x - Math.cos(p.angle) * tailLen;
  const tailY = p.y - Math.sin(p.angle) * tailLen;
  g.strokeStyle =
    p.star >= 3 && (p.kind === 'arrow' || p.kind === 'thunder_orb')
      ? PALETTE.gold
      : p.kind === 'ice'
        ? PALETTE.frostJade
        : p.kind === 'poison' || p.kind === 'venom_dagger'
          ? PALETTE.mint
          : p.color;
  g.globalAlpha = p.star >= 3 ? 0.65 : 0.4;
  g.lineWidth = (p.star >= 3 ? 4.2 : 2.5);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(tailX, tailY);
  g.lineTo(p.x, p.y);
  g.stroke();
  g.restore();

  // 3. 绘制对应的 3D 实体物品贴图
  const slotKey = PROJ_SLOT_MAP[p.kind];
  const img = customImages[slotKey] || null;
  const apexBoost = 1 + Math.min(0.24, lift * 0.0045);
  const baseSize =
    p.kind === 'arrow'
      ? 23
      : p.kind === 'venom_dagger'
        ? 21
        : p.kind === 'ice'
          ? 21
          : p.kind === 'talisman'
            ? 21
            : p.kind === 'cannon'
              ? 19
              : p.kind === 'poison'
                ? 19
                : 19;
  const drawSize = baseSize * starScale * apexBoost;

  g.save();
  g.translate(p.x, p.y);
  const useSpin = p.kind === 'cannon' || p.kind === 'poison' || p.kind === 'thunder_orb';
  g.rotate(useSpin ? p.spin : p.angle);

  if (p.star >= 3) {
    // 3★+ 物品底衬金辉柔环
    g.save();
    g.globalAlpha = 0.34;
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, 0, drawSize * 0.46, 0, TAU);
    g.fill();
    g.restore();
  }

  if (img && img.complete && (img.naturalWidth || img.width) > 0) {
    g.drawImage(img, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    g.restore();
    return;
  }

  // 贴图加载前的矢量兜底造型
  g.fillStyle = p.color;
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 1.6;
  if (p.kind === 'arrow' || p.kind === 'venom_dagger') {
    g.beginPath();
    g.moveTo(drawSize * 0.45, 0);
    g.lineTo(-drawSize * 0.35, -drawSize * 0.2);
    g.lineTo(-drawSize * 0.2, 0);
    g.lineTo(-drawSize * 0.35, drawSize * 0.2);
    g.closePath();
    g.fill();
    g.stroke();
  } else {
    g.beginPath();
    g.arc(0, 0, drawSize * 0.32, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.restore();
}

/**
 * 绘制地面毒滩、石炮震波、玄冰碎晶、引雷爆环与盾卫裂地弧形刀气
 */
export function drawImpactEffectItem(g: CanvasRenderingContext2D, eff: ImpactEffect): void {
  const prog = Math.max(0, Math.min(1, eff.age / Math.max(0.01, eff.life)));
  const alpha = 1 - prog;
  g.save();

  if (eff.kind === 'poison_puddle') {
    g.globalAlpha = alpha * 0.52;
    g.fillStyle = PALETTE.mint;
    g.strokeStyle = PALETTE.poisonMoss;
    g.lineWidth = 1.8;
    g.beginPath();
    g.ellipse(eff.x, eff.y + 6, eff.radius, eff.radius * 0.48, 0, 0, TAU);
    g.fill();
    g.stroke();
    // 毒液气泡
    const bOff = Math.sin(eff.age * 9) * 5;
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(eff.x - 7, eff.y + 4 - prog * 6, 2.5, 0, TAU);
    g.arc(eff.x + 8, eff.y + 7 + bOff * 0.3, 3, 0, TAU);
    g.fill();
    g.restore();
    return;
  }

  if (eff.kind === 'crescent_slash') {
    g.translate(eff.x, eff.y);
    g.rotate(eff.angle);
    g.globalAlpha = alpha * 0.9;
    const r = eff.radius * (0.65 + prog * 0.45);
    g.strokeStyle = eff.color;
    g.lineWidth = 7 * alpha;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, r, -Math.PI * 0.42, Math.PI * 0.42);
    g.stroke();

    g.strokeStyle = PALETTE.gold;
    g.lineWidth = 3 * alpha;
    g.beginPath();
    g.arc(2, 0, r * 0.88, -Math.PI * 0.36, Math.PI * 0.36);
    g.stroke();
    g.restore();
    return;
  }

  if (eff.kind === 'ice_shatter') {
    g.translate(eff.x, eff.y);
    g.globalAlpha = alpha * 0.85;
    const r = eff.radius * (0.4 + prog * 0.75);
    g.strokeStyle = PALETTE.frostJade;
    g.lineWidth = 2.4;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + prog * 0.4;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      g.stroke();
    }
    g.restore();
    return;
  }

  if (eff.kind === 'melee_clash') {
    g.translate(eff.x, eff.y);
    g.globalAlpha = alpha;
    const r = eff.radius * (0.45 + prog * 0.65);
    g.strokeStyle = eff.color;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-r, -r * 0.5);
    g.lineTo(r, r * 0.5);
    g.moveTo(-r * 0.5, r);
    g.lineTo(r * 0.5, -r);
    g.stroke();
    g.restore();
    return;
  }

  // cannon_blast / thunder_burst / talisman_seal 扩散冲击波圆环
  g.globalAlpha = alpha * 0.85;
  const r = eff.radius * (0.35 + prog * 0.8);
  g.strokeStyle = eff.color;
  g.lineWidth = Math.max(1.5, 4.5 * alpha);
  g.beginPath();
  g.ellipse(eff.x, eff.y, r, r * 0.68, 0, 0, TAU);
  g.stroke();
  g.strokeStyle = PALETTE.gold;
  g.lineWidth = Math.max(1, 2 * alpha);
  g.beginPath();
  g.ellipse(eff.x, eff.y, r * 0.65, r * 0.44, 0, 0, TAU);
  g.stroke();
  g.restore();
}

export function drawCompanionPet(
  g: CanvasRenderingContext2D,
  petId: PetId,
  x: number,
  y: number,
  t: number,
  customImg: HTMLImageElement | null = null,
  size = 30,
): void {
  const bob = Math.sin(t * 4) * 2.5;
  g.save();
  g.translate(x, y + bob);
  drawContactShadow(g, 0, size * 0.42 - bob * 0.4, size * 0.34, size * 0.11);

  if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    g.drawImage(customImg, -size * 0.5, -size * 0.52, size, size);
    g.restore();
    return;
  }

  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 2;
  const bodyCol =
    petId === 'qilin'
      ? PALETTE.coral
      : petId === 'xuanwu'
        ? PALETTE.mintForest
        : PALETTE.cream;
  g.fillStyle = bodyCol;
  g.beginPath();
  g.arc(0, 0, 9.5, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.gold;
  g.beginPath();
  g.arc(0, -9, 3.5, 0, TAU);
  g.fill();
  g.fillStyle = PALETTE.ink;
  g.beginPath();
  g.arc(-3, -1, 1.5, 0, TAU);
  g.arc(3, -1, 1.5, 0, TAU);
  g.fill();
  g.restore();
}
