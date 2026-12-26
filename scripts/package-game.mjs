import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// WeChat rejects main packages above 4 MB; stop earlier to keep some headroom
const MAX_PACKAGE_BYTES = 3.5 * 1024 * 1024;

const folderSize = dir => readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
  const path = join(dir, entry.name);
  return sum + (entry.isDirectory() ? folderSize(path) : statSync(path).size);
}, 0);

const read = path => readFileSync(path, 'utf8');
const { title, rules, slots } = JSON.parse(read('game.json'));
const bundle = read('game.js');
const bridge = read('scripts/templates/wx-bridge.js');
const metadata = {};
const web = { assets: {}, atlases: [] };
const wx = { assets: {}, atlases: [] };
const shipped = new Set();
/** Puts an image into both packages and returns its address in each of them. */
const ship = (name, png) => {
  shipped.add(name + '.png');
  writeFileSync(`wx-minigame/images/${name}.png`, png);
  return { web: 'data:image/png;base64,' + png.toString('base64'), wx: `images/${name}.png` };
};
const { sources, atlases } = JSON.parse(read('assets/atlas/atlases.json'));
for (const { name, sprites } of atlases) {
  const url = ship('atlas_' + name, readFileSync(`assets/atlas/${name}.png`));
  web.atlases.push({ url: url.web, sprites });
  wx.atlases.push({ url: url.wx, sprites });
}
for (const [key, slot] of Object.entries(slots)) {
  metadata[key] = { tile: false, custom: true };
  const png = readFileSync(slot.file);
  if (createHash('sha256').update(png).digest('hex') === sources[key]) continue;
  // New or replaced since the atlases were built: ship it on its own, it wins over the atlas
  console.warn(`${key} is not in the atlases; run "npm run assets:pack" to pack it`);
  const url = ship(key, png);
  web.assets[key] = url.web;
  wx.assets[key] = url.wx;
}
// Images of earlier builds would only add to the package size
for (const file of readdirSync('wx-minigame/images')) {
  if (file.endsWith('.png') && !shipped.has(file)) unlinkSync('wx-minigame/images/' + file);
}
const config = images => ({ title, rules, slots: metadata, ...images });
const inline = text => text.replace(/<\/script/gi, '<\\/script');
writeFileSync('dist/index.html', read('scripts/templates/index.html')
  .replace('__CONFIG__', () => inline(JSON.stringify(config(web))))
  .replace('__BUNDLE__', () => inline(bundle)));
writeFileSync('wx-minigame/js/core-game.js', bridge + bundle);
writeFileSync('wx-minigame/js/game-assets.js', bridge +
  '\nwindow.GAME = Object.assign(window.GAME || {}, ' + JSON.stringify(config(wx)) +
  ');\n__wxRoot.GAME = window.GAME;\n');

const packageBytes = folderSize('wx-minigame');
const toMB = bytes => (bytes / 1024 / 1024).toFixed(2) + ' MB';
if (packageBytes > MAX_PACKAGE_BYTES) {
  console.error(`wx-minigame is ${toMB(packageBytes)}, over the ${toMB(MAX_PACKAGE_BYTES)} limit`);
  process.exit(1);
}
console.log(`wx-minigame: ${toMB(packageBytes)} of ${toMB(MAX_PACKAGE_BYTES)} allowed`);
