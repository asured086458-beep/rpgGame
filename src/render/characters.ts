import { PALETTE } from '../config/palette';
import { PetId, PromotionId } from '../types';

export interface CharacterRenderOpts {
  star?: number;
  promotion?: PromotionId | null;
  recoil?: number;
  hurtFlash?: number;
  time?: number;
  archetype?: string;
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
  if (recoil > 0) {
    g.scale(1 + recoil * 0.08, 1 - recoil * 0.06);
  }

  // 若已替换为 AI 精修 PNG 贴图，统一叠加右下接地阴影、觉醒/高星底座光环与受击闪白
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

    const iw = customImg.naturalWidth || customImg.width || size;
    const ih = customImg.naturalHeight || customImg.height || size;
    const ar = iw / ih;
    const targetBox = size * 0.96;
    const dw = ar >= 1 ? targetBox : targetBox * ar;
    const dh = ar >= 1 ? targetBox / ar : targetBox;
    g.drawImage(customImg, -dw * 0.5, -dh * 0.52, dw, dh);

    if (opts.hurtFlash && opts.hurtFlash > 0) {
      g.globalAlpha = 0.42;
      g.fillStyle = PALETTE.creamSoft;
      g.beginPath();
      g.arc(0, -2 * s, 32 * s, 0, TAU);
      g.fill();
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
): void {
  g.save();
  g.translate(x, y);
  drawContactShadow(g, 0, 12, 11, 3.8);

  if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
    const sz = elite ? 32 : 28;
    g.drawImage(customImg, -sz * 0.5, -sz * 0.58, sz, sz);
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

  // 血条
  g.fillStyle = PALETTE.woodDark;
  g.fillRect(-9, -20, 18, 3.5);
  g.fillStyle = PALETTE.hpGreen;
  g.fillRect(-9, -20, Math.max(0, 18 * hpRatio), 3.5);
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
