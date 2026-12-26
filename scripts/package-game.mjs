import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const { title, rules, slots } = JSON.parse(read('game.json'));
const bundle = read('game.js');
const bridge = read('scripts/templates/wx-bridge.js');
const metadata = {};
const web = {};
const wx = {};
for (const [key, slot] of Object.entries(slots)) {
  const png = readFileSync(slot.file);
  metadata[key] = { tile: false, custom: true };
  web[key] = 'data:image/png;base64,' + png.toString('base64');
  wx[key] = 'images/' + key + '.png';
  writeFileSync('wx-minigame/' + wx[key], png);
}
const config = assets => ({ title, rules, slots: metadata, assets });
const inline = text => text.replace(/<\/script/gi, '<\\/script');
writeFileSync('dist/index.html', read('scripts/templates/index.html')
  .replace('__CONFIG__', () => inline(JSON.stringify(config(web))))
  .replace('__BUNDLE__', () => inline(bundle)));
writeFileSync('wx-minigame/js/core-game.js', bridge + bundle);
writeFileSync('wx-minigame/js/game-assets.js', bridge +
  '\nwindow.GAME = Object.assign(window.GAME || {}, ' + JSON.stringify(config(wx), null, 2) +
  ');\n__wxRoot.GAME = window.GAME;\n');
