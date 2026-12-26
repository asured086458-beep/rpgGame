// Cuts the transparent margins off every sprite and packs the rest into a few shared images.
// Reads assets/*.png, writes assets/atlas/*.png and assets/atlas/atlases.json.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ASSETS = path.join(process.cwd(), 'assets');
const OUT = path.join(ASSETS, 'atlas');

// Grouped by when they are needed. The game opens as soon as the first image is there.
// Each group has its own 256-color palette, so sprites of similar colors belong together.
const GROUPS = {
  title: ['hero_shield', 'hero_ranger', 'hero_mage', 'pet_qilin', 'pet_xuanwu', 'pet_baihu'],
  towers: ['tower_arrow', 'tower_cannon', 'tower_ice', 'tower_thunder', 'tower_poison', 'tower_barracks',
    'proj_arrow', 'proj_cannon', 'proj_ice', 'proj_thunder', 'proj_poison', 'proj_talisman', 'proj_venom_dagger'],
  units: ['soldier_guard', 'soldier_elite', 'enemy_grunt', 'enemy_runner', 'enemy_brute', 'enemy_flyer', 'enemy_shaman'],
  elites: ['enemy_elite', 'enemy_vanguard', 'enemy_twin', 'boss_final'],
  promos: ['promo_mingwang', 'promo_liedi', 'promo_zhuifeng', 'promo_duying', 'promo_leifa', 'promo_bingpo'],
  bosses: ['boss_trial', 'boss_qiongqi', 'boss_taotie', 'boss_hundun'],
};
const SHEETS = new Set([...GROUPS.units, ...GROUPS.elites]);
const MAX_WIDTH = 1024;
/** Empty pixels around each frame, so that scaling never picks up a neighbour. */
const GAP = 2;

/** Bounding box of the visible pixels inside one cell. */
function visibleBox({ data, width }, cellX, cellY, cell) {
  let x0 = cell, y0 = cell, x1 = -1, y1 = -1;
  for (let y = 0; y < cell; y++) {
    for (let x = 0; x < cell; x++) {
      if (data[((cellY + y) * width + cellX + x) * 4 + 3] <= 4) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Rows of similar height, tallest first; returns the used size. */
function pack(frames, width) {
  let x = 0, y = 0, rowH = 0, used = 0;
  for (const f of [...frames].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + f.w + GAP > width) {
      x = 0;
      y += rowH;
      rowH = 0;
    }
    f.ax = x + GAP / 2;
    f.ay = y + GAP / 2;
    x += f.w + GAP;
    rowH = Math.max(rowH, f.h + GAP);
    used = Math.max(used, x);
  }
  return { w: used, h: y + rowH };
}

await fs.mkdir(OUT, { recursive: true });
const manifest = [];
// Lets package-game.mjs notice images that changed after they were packed
const sources = {};
let bytes = 0;
let pixels = 0;
for (const [group, keys] of Object.entries(GROUPS)) {
  const frames = [];
  const cells = {};
  for (const key of keys) {
    const png = await fs.readFile(path.join(ASSETS, `${key}.png`));
    sources[key] = createHash('sha256').update(png).digest('hex');
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const grid = SHEETS.has(key) ? 2 : 1;
    const cell = info.width / grid;
    cells[key] = cell;
    for (let i = 0; i < grid * grid; i++) {
      const cx = (i % grid) * cell;
      const cy = Math.floor(i / grid) * cell;
      frames.push({ key, i, cx, cy, data, width: info.width, ...visibleBox({ data, width: info.width }, cx, cy, cell) });
    }
  }

  // The width that wastes the least space
  let best = null;
  for (let width = 256; width <= MAX_WIDTH; width += 8) {
    if (frames.some((f) => f.w + GAP > width)) continue;
    const size = pack(frames, width);
    if (size.h <= 2048 && (!best || size.w * size.h < best.w * best.h)) best = { ...size, width };
  }
  pack(frames, best.width);

  const out = Buffer.alloc(best.w * best.h * 4);
  for (const f of frames) {
    for (let y = 0; y < f.h; y++) {
      const from = ((f.cy + f.y + y) * f.width + f.cx + f.x) * 4;
      f.data.copy(out, ((f.ay + y) * best.w + f.ax) * 4, from, from + f.w * 4);
    }
  }
  const file = path.join(OUT, `${group}.png`);
  await sharp(out, { raw: { width: best.w, height: best.h, channels: 4 } })
    .png({ palette: true, quality: 100, colors: 256, dither: 0.8, compressionLevel: 9, effort: 10 })
    .toFile(file);
  const { size } = await fs.stat(file);
  bytes += size;
  pixels += best.w * best.h;

  // Per sprite: cell size, then x, y, w, h in the atlas and the offset inside the cell per frame
  const sprites = {};
  for (const key of keys) {
    sprites[key] = {
      cell: cells[key],
      frames: frames.filter((f) => f.key === key).sort((a, b) => a.i - b.i).map((f) => [f.ax, f.ay, f.w, f.h, f.x, f.y]),
    };
  }
  manifest.push({ name: group, sprites });
  console.log(`${group}: ${best.w}x${best.h}, ${(size / 1024).toFixed(1)} KB`);
}
await fs.writeFile(path.join(OUT, 'atlases.json'), JSON.stringify({ sources, atlases: manifest }) + '\n');
console.log(`total ${(bytes / 1024).toFixed(1)} KB, ${((pixels * 4) / 1024 / 1024).toFixed(2)} MB decoded`);
