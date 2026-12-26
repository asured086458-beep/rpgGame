import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SLOTS = [
  // 基础三大英雄
  { key: 'hero_shield', size: 224 },
  { key: 'hero_ranger', size: 224 },
  { key: 'hero_mage', size: 224 },
  // 六大10级流派觉醒形态
  { key: 'promo_mingwang', size: 224 },
  { key: 'promo_liedi', size: 224 },
  { key: 'promo_zhuifeng', size: 224 },
  { key: 'promo_duying', size: 224 },
  { key: 'promo_leifa', size: 224 },
  { key: 'promo_bingpo', size: 224 },
  // 六大机关防御塔
  { key: 'tower_arrow', size: 192 },
  { key: 'tower_cannon', size: 192 },
  { key: 'tower_ice', size: 192 },
  { key: 'tower_thunder', size: 192 },
  { key: 'tower_poison', size: 192 },
  { key: 'tower_barracks', size: 192 },
  // 三只随行灵兽与两阶兵营卫兵
  { key: 'pet_qilin', size: 160 },
  { key: 'pet_xuanwu', size: 160 },
  { key: 'pet_baihu', size: 160 },
  { key: 'soldier_guard', size: 160 },
  { key: 'soldier_elite', size: 160 },
  // 六类魔军兵种与主线精英
  { key: 'enemy_grunt', size: 160 },
  { key: 'enemy_runner', size: 160 },
  { key: 'enemy_brute', size: 160 },
  { key: 'enemy_flyer', size: 160 },
  { key: 'enemy_shaman', size: 160 },
  { key: 'enemy_elite', size: 192 },
  // 四阶试炼秘境BOSS + 15波终极魔尊
  { key: 'boss_trial', size: 224 },
  { key: 'boss_qiongqi', size: 224 },
  { key: 'boss_taotie', size: 224 },
  { key: 'boss_hundun', size: 224 },
  { key: 'boss_final', size: 224 },
];

const ROOT = process.cwd();
const MASTER_DIR = path.join(ROOT, 'assets-master');
const OUT_DIR = path.join(ROOT, 'assets');

async function processOne({ key, size }) {
  const srcPath = path.join(MASTER_DIR, `${key}.png`);
  try {
    await fs.access(srcPath);
  } catch {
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
  const top = Math.max(0, Math.floor((size - h) * 0.62));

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

  const { data, info } = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let clearCorners = 0;
  const coords = [
    [0, 0],
    [info.width - 1, 0],
    [0, info.height - 1],
    [info.width - 1, info.height - 1],
  ];
  for (const [cx, cy] of coords) {
    const a = data[(cy * info.width + cx) * 4 + 3];
    if (a < 10) clearCorners++;
  }
  const stat = await fs.stat(outPath);
  console.log(
    `[ok] ${key}.png -> ${size}x${size}, ${(stat.size / 1024).toFixed(1)} KB, clearCorners=${clearCorners}/4`,
  );
  return stat.size;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  let total = 0;
  let count = 0;
  for (const item of SLOTS) {
    const bytes = await processOne(item);
    if (bytes) {
      total += bytes;
      count++;
    }
  }
  console.log(`Processed ${count}/${SLOTS.length} sprites, total ${(total / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
