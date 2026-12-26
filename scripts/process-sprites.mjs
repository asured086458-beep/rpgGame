import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SLOTS = [
  // 基础三大英雄（单帧）
  { key: 'hero_shield', size: 224 },
  { key: 'hero_ranger', size: 224 },
  { key: 'hero_mage', size: 224 },
  // 六大10级流派觉醒形态（单帧）
  { key: 'promo_mingwang', size: 224 },
  { key: 'promo_liedi', size: 224 },
  { key: 'promo_zhuifeng', size: 224 },
  { key: 'promo_duying', size: 224 },
  { key: 'promo_leifa', size: 224 },
  { key: 'promo_bingpo', size: 224 },
  // 六大机关防御塔（单帧）
  { key: 'tower_arrow', size: 192 },
  { key: 'tower_cannon', size: 192 },
  { key: 'tower_ice', size: 192 },
  { key: 'tower_thunder', size: 192 },
  { key: 'tower_poison', size: 192 },
  { key: 'tower_barracks', size: 192 },
  // 三只随行灵兽（单帧）
  { key: 'pet_qilin', size: 160 },
  { key: 'pet_xuanwu', size: 160 },
  { key: 'pet_baihu', size: 160 },
  // 挑战门四阶秘境BOSS（单帧）
  { key: 'boss_trial', size: 224 },
  { key: 'boss_qiongqi', size: 224 },
  { key: 'boss_taotie', size: 224 },
  { key: 'boss_hundun', size: 224 },

  // ===== 9 类车道行进/接战单位：2×2 四帧序列帧图集（3格行走 + 1格攻击） =====
  { key: 'soldier_guard', cellSize: 160, sheet2x2: true, srcName: 'soldier_guard_sheet.png' },
  { key: 'soldier_elite', cellSize: 160, sheet2x2: true, srcName: 'soldier_elite_sheet.png' },
  { key: 'enemy_grunt', cellSize: 160, sheet2x2: true, srcName: 'enemy_grunt_sheet.png' },
  { key: 'enemy_runner', cellSize: 160, sheet2x2: true, srcName: 'enemy_runner_sheet.png' },
  { key: 'enemy_brute', cellSize: 160, sheet2x2: true, srcName: 'enemy_brute_sheet.png' },
  { key: 'enemy_flyer', cellSize: 160, sheet2x2: true, centerY: true, srcName: 'enemy_flyer_sheet.png' },
  { key: 'enemy_shaman', cellSize: 160, sheet2x2: true, srcName: 'enemy_shaman_sheet.png' },
  { key: 'enemy_elite', cellSize: 192, sheet2x2: true, srcName: 'enemy_elite_sheet.png' },
  { key: 'enemy_vanguard', cellSize: 192, sheet2x2: true, srcName: 'enemy_vanguard_sheet.png' },
  { key: 'enemy_twin', cellSize: 192, sheet2x2: true, srcName: 'enemy_twin_sheet.png' },
  { key: 'boss_final', cellSize: 208, sheet2x2: true, srcName: 'boss_final_sheet.png' },

  // ===== 7 种防御塔与英雄专属实体投射物贴图 =====
  { key: 'proj_arrow', size: 128, centerY: true },
  { key: 'proj_cannon', size: 128, centerY: true },
  { key: 'proj_ice', size: 128, centerY: true },
  { key: 'proj_thunder', size: 128, centerY: true },
  { key: 'proj_poison', size: 128, centerY: true },
  { key: 'proj_talisman', size: 128, centerY: true },
  { key: 'proj_venom_dagger', size: 128, centerY: true },
];

const ROOT = process.cwd();
const MASTER_DIR = path.join(ROOT, 'assets-master');
const OUT_DIR = path.join(ROOT, 'assets');

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function processSingle({ key, size, centerY = false }) {
  const srcPath = path.join(MASTER_DIR, `${key}.png`);
  if (!(await exists(srcPath))) {
    console.warn(`[skip] ${srcPath} not found`);
    return null;
  }

  const inner = Math.round(size * 0.9);
  const trimmedBuf = await sharp(srcPath)
    .ensureAlpha()
    .trim({ threshold: 8 })
    .resize(inner, inner, { fit: 'inside', withoutEnlargement: false })
    .png()
    .toBuffer();

  const meta = await sharp(trimmedBuf).metadata();
  const w = meta.width || inner;
  const h = meta.height || inner;
  const left = Math.max(0, Math.floor((size - w) / 2));
  const top = Math.max(0, Math.floor((size - h) * (centerY ? 0.5 : 0.62)));

  const outPath = path.join(OUT_DIR, `${key}.png`);
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: trimmedBuf, left, top }])
    .png({ palette: true, quality: 90, compressionLevel: 9, effort: 8 })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(`[ok-1x1] ${key}.png -> ${size}x${size}, ${(stat.size / 1024).toFixed(1)} KB`);
  return stat.size;
}

/**
 * 2×2 序列帧四象限独立裁切、统一身体比例与脚底基线锁死对齐
 */
async function processSheet2x2({ key, cellSize, centerY = false, srcName }) {
  const sheetSrc = path.join(MASTER_DIR, srcName);
  const fallbackSingle = path.join(MASTER_DIR, `${key}.png`);
  if (!(await exists(sheetSrc))) {
    if (await exists(fallbackSingle)) {
      return processSingle({ key, size: cellSize, centerY });
    }
    console.warn(`[skip] ${sheetSrc} not found`);
    return null;
  }

  const srcMeta = await sharp(sheetSrc).metadata();
  const sw = srcMeta.width || 1024;
  const sh = srcMeta.height || 1024;
  const halfW = Math.floor(sw / 2);
  const halfH = Math.floor(sh / 2);
  // 2.5% 内缩安全边，剥离可能出现在中轴线或边缘的细微分隔像素
  const padX = Math.floor(halfW * 0.025);
  const padY = Math.floor(halfH * 0.025);

  const quads = [
    { col: 0, row: 0, left: padX, top: padY, width: halfW - padX * 2, height: halfH - padY * 2 },
    { col: 1, row: 0, left: halfW + padX, top: padY, width: halfW - padX * 2, height: halfH - padY * 2 },
    { col: 0, row: 1, left: padX, top: halfH + padY, width: halfW - padX * 2, height: halfH - padY * 2 },
    { col: 1, row: 1, left: halfW + padX, top: halfH + padY, width: halfW - padX * 2, height: halfH - padY * 2 },
  ];

  const rawTrimmed = [];
  for (const q of quads) {
    const quadBuf = await sharp(sheetSrc)
      .ensureAlpha()
      .extract({ left: q.left, top: q.top, width: q.width, height: q.height })
      .png()
      .toBuffer();
    let sub = quadBuf;
    try {
      sub = await sharp(quadBuf).trim({ threshold: 10 }).png().toBuffer();
    } catch {
      // keep untrimmed quadrant if completely full
    }
    const m = await sharp(sub).metadata();
    rawTrimmed.push({
      ...q,
      buf: sub,
      w: m.width || 1,
      h: m.height || 1,
    });
  }

  // 以行走前3帧的中位高度为基准统一缩放比例，同时确保任意一帧不超出单格 90%
  const walkHeights = [rawTrimmed[0].h, rawTrimmed[1].h, rawTrimmed[2].h].sort((a, b) => a - b);
  const refH = walkHeights[1] || rawTrimmed[0].h;
  const targetRefH = cellSize * 0.84;
  let unifiedScale = targetRefH / Math.max(1, refH);
  for (const item of rawTrimmed) {
    const maxScaleW = (cellSize * 0.9) / item.w;
    const maxScaleH = (cellSize * 0.9) / item.h;
    unifiedScale = Math.min(unifiedScale, maxScaleW, maxScaleH);
  }

  const composites = [];
  const baselineY = Math.round(cellSize * 0.94);

  for (const item of rawTrimmed) {
    const nw = Math.max(1, Math.round(item.w * unifiedScale));
    const nh = Math.max(1, Math.round(item.h * unifiedScale));
    const resized = await sharp(item.buf).resize(nw, nh, { fit: 'fill' }).png().toBuffer();

    const cellLeft = item.col * cellSize + Math.max(0, Math.floor((cellSize - nw) / 2));
    const cellTop = centerY
      ? item.row * cellSize + Math.max(0, Math.floor((cellSize - nh) / 2))
      : item.row * cellSize + Math.max(0, baselineY - nh);

    composites.push({ input: resized, left: cellLeft, top: cellTop });
  }

  const sheetSize = cellSize * 2;
  const outPath = path.join(OUT_DIR, `${key}.png`);
  await sharp({
    create: {
      width: sheetSize,
      height: sheetSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .png({ palette: true, quality: 88, compressionLevel: 9, effort: 8 })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(
    `[ok-2x2] ${key}.png -> ${sheetSize}x${sheetSize} (cell ${cellSize}), ${(stat.size / 1024).toFixed(1)} KB`,
  );
  return stat.size;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  let total = 0;
  let count = 0;
  for (const item of SLOTS) {
    const bytes = item.sheet2x2 ? await processSheet2x2(item) : await processSingle(item);
    if (bytes) {
      total += bytes;
      count++;
    }
  }
  console.log(`Processed ${count}/${SLOTS.length} assets, total ${(total / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
