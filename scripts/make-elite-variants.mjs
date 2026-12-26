// Derives the elites of wave 5 and wave 10 from the master sheet of the ordinary elite, so that
// all three share the same four animation frames. Run before process-sprites.mjs.
import path from 'node:path';
import sharp from 'sharp';

const MASTER_DIR = path.join(process.cwd(), 'assets-master');
const SOURCE = path.join(MASTER_DIR, 'enemy_elite_sheet.png');

const toHsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};

const toRgb = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};

const clamp01 = v => Math.max(0, Math.min(1, v));

/** Which material a pixel belongs to, judged by its color. */
const classify = ([h, s, l], x, y) => {
  // Faces and hands: their shaded parts have the hue of the red cloth, so the place decides
  const onSkin = (x > 200 && x < 316 && y > 168 && y < 240) || (x > 104 && x < 396 && y > 250 && y < 385);
  if (onSkin && h >= 9 && h < 40 && s > 0.2 && s < (y < 240 ? 0.86 : 0.68) && l > 0.5) return 'skin';
  if ((h < 22 || h > 345) && s > 0.42 && l > 0.14 && l < 0.72) return 'cloth';
  if (h >= 38 && h < 62 && s > 0.6 && l > 0.42) return 'glow';
  if (h >= 8 && h < 40 && s > 0.3 && l > 0.6) return 'skin';
  if (h >= 28 && h < 52 && s > 0.38 && l > 0.3) return 'gold';
  return 'armor';
};

const VARIANTS = {
  // Bronze armor and a jade cape
  enemy_vanguard: {
    cloth: ([, s, l]) => [172, s * 0.62, clamp01(l * 0.94)],
    armor: ([, s, l]) => [36, clamp01(s * 0.7 + 0.24), clamp01(l * 1.16 + 0.03)],
    flags: { count: 2, fill: '#3E9184', edge: '#FFC53D' },
  },
  // Black iron, ashen skin, bone-white cape and burning eyes
  enemy_twin: {
    cloth: ([, s, l]) => [40, s * 0.22, clamp01(l * 1.05 + 0.34)],
    armor: ([, s, l]) => [205, s * 0.3, clamp01(l * 0.72)],
    skin: ([, s, l]) => [150, s * 0.24, clamp01(l * 0.86)],
    glow: ([, , l]) => [14, 1, clamp01(l * 1.02)],
    gold: ([, , l]) => [42, 0.86, clamp01(l * 1.16)],
    flags: { count: 4, fill: '#D44D1C', edge: '#FFC53D' },
    fire: true,
  },
};

/** Drawn behind the figure of one frame; its shoulders are near (258, 235). */
function backdrop({ flags, fire }) {
  let svg = '';
  if (fire) {
    const tongues = Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI * (1.08 + (0.84 * i) / 12);
      const r = i % 2 ? 176 : 146;
      const x = 258 + Math.cos(a) * r;
      const y = 196 + Math.sin(a) * r * 0.92;
      const bx = 258 + Math.cos(a) * 88;
      const by = 196 + Math.sin(a) * 88;
      const nx = -Math.sin(a) * 25;
      const ny = Math.cos(a) * 25;
      return `M${bx - nx} ${by - ny}Q${(bx + x) / 2 - nx * 1.2} ${(by + y) / 2 - ny * 1.2} ${x} ${y}Q${(bx + x) / 2 + nx * 0.6} ${(by + y) / 2 + ny * 0.6} ${bx + nx} ${by + ny}Z`;
    }).join('');
    svg += `<path d="${tongues}" fill="#D9542B" stroke="#8E2F12" stroke-width="4"/>`;
    svg += `<g transform="translate(258 196) scale(0.8) translate(-258 -196)"><path d="${tongues}" fill="#FFC53D"/></g>`;
  }
  const angles = flags.count === 2 ? [-40, 40] : [-62, -34, 34, 62];
  for (const deg of angles) {
    const side = Math.sign(deg);
    svg += `<g transform="translate(${258 + side * 28} 262) rotate(${deg})">
      <rect x="-4" y="-226" width="8" height="226" rx="3" fill="#5B442C"/>
      <circle cx="0" cy="-229" r="8" fill="${flags.edge}"/>
      <path d="M0 -218 L${side * 62} -196 L${side * 44} -172 L${side * 62} -146 L0 -126Z" fill="${flags.fill}" stroke="${flags.edge}" stroke-width="7" stroke-linejoin="round"/>
    </g>`;
  }
  return svg;
}

for (const [key, variant] of Object.entries(VARIANTS)) {
  const { data, info } = await sharp(SOURCE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const hsl = toHsl(data[i], data[i + 1], data[i + 2]);
    const px = (i / 4) % info.width;
    const py = Math.floor(i / 4 / info.width);
    const recolor = variant[classify(hsl, px % (info.width / 2), py % (info.height / 2))];
    if (!recolor) continue;
    const [h, s, l] = recolor(hsl);
    const rgb = toRgb(h, clamp01(s), l);
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(rgb[c]);
  }
  const figure = await sharp(data, { raw: info }).png().toBuffer();
  const half = info.width / 2;
  const frames = [[0, 0], [half, 0], [0, half], [half, half]]
    .map(([x, y]) => `<svg x="${x + 14}" y="${y + 14}" width="${half - 28}" height="${half - 28}" viewBox="14 14 484 484">${backdrop(variant)}</svg>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${frames.join('')}</svg>`;
  const out = path.join(MASTER_DIR, `${key}_sheet.png`);
  await sharp(Buffer.from(svg)).composite([{ input: figure }]).png({ compressionLevel: 9 }).toFile(out);
  console.log(`[ok] ${out}`);
}
