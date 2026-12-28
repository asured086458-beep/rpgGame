import { describe, expect, it } from 'vitest';
import atlasFile from '../assets/atlas/atlases.json';
import game from '../game.json';
import { HERO_ORDER, HEROES } from '../src/config/heroes';
import { buildWaveDef } from '../src/config/waves';
import {
  beginWaveCombat,
  concludeMatch,
  createRuntimeState,
  DEFAULT_RULES,
  startNewMatch,
} from '../src/core/engine';
import { addSkyBolt, showWaveBanner, startUltFx } from '../src/core/feedback';
import {
  drawSeasonAtmosphere,
  drawTowerTacticalOverlay,
  drawWaveBanner,
  getSeasonParticleCount,
} from '../src/render/atmosphere';
import { getFieldThemeIndex } from '../src/render/battlefield';
import { loadSprites } from '../src/render/spriteLoader';
import { AtlasEntry, blitSprite, Sprite, SpriteMap, spriteFromAtlas, spriteFromImage, SpriteSource } from '../src/render/sprites';
import { fitFont, wrapText } from '../src/render/text';
import { titleAnchors } from '../src/render/titleArt';
import { HEALTH_NOTICE, renderFullGame, renderLoadingScreen } from '../src/render/ui';
import { drawSkyBolt, drawUltAir, drawUltBanner, drawUltGround } from '../src/render/ultFx';
import { HeroId, PromotionId } from '../src/types';
import { createLayout } from './support/referencePlayer';

const SCREENS = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
];

/** Records the arguments of drawImage. */
function createRecorder() {
  const calls: number[][] = [];
  const g = {
    drawImage: (_img: unknown, ...args: number[]) => calls.push(args),
  } as unknown as CanvasRenderingContext2D;
  return { g, calls };
}

const image = (w: number, h: number) => ({ naturalWidth: w, naturalHeight: h }) as unknown as SpriteSource;

describe('图集', () => {
  const atlases = atlasFile.atlases as unknown as Array<{ name: string; sprites: Record<string, AtlasEntry> }>;
  const entries: Record<string, AtlasEntry> = {};
  for (const atlas of atlases) Object.assign(entries, atlas.sprites);

  it('包含全部贴图，每一帧都落在自己的格子里', () => {
    for (const slot of Object.keys(game.slots)) {
      const entry = entries[slot];
      expect(entry !== undefined, slot).toBe(true);
      expect([1, 4], slot).toContain(entry.frames.length);
      for (const [x, y, w, h, ox, oy] of entry.frames) {
        expect(Math.min(x, y, ox, oy), slot).toBeGreaterThanOrEqual(0);
        expect(Math.min(w, h), slot).toBeGreaterThan(0);
        expect(Math.max(ox + w, oy + h), slot).toBeLessThanOrEqual(entry.cell);
      }
    }
  });

  it('同一张图集里的帧互不重叠', () => {
    for (const atlas of atlases) {
      const frames = Object.values(atlas.sprites).reduce<number[][]>((all, s) => all.concat(s.frames), []);
      frames.forEach(([x, y, w, h], i) => {
        for (const [x2, y2, w2, h2] of frames.slice(i + 1)) {
          expect(x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h, atlas.name).toBe(false);
        }
      });
    }
  });

  it('标题画面用到的英雄和灵兽都在第一张图集', () => {
    const first = Object.keys(atlases[0].sprites);
    for (const slot of Object.keys(game.slots).filter((s) => /^(hero|pet)_/.test(s))) expect(first).toContain(slot);
  });

  it('裁掉透明边后，画面位置与整格绘制一致', () => {
    const sprite = spriteFromAtlas(image(500, 500), { cell: 100, frames: [[10, 20, 50, 60, 25, 40]] });
    const { g, calls } = createRecorder();
    blitSprite(g, sprite, 0, -20, -10, 40, 40);
    expect(calls).toEqual([[10, 20, 50, 60, -10, 6, 20, 24]]);

    // Rows above the visible part draw nothing, the others only their own share
    blitSprite(g, sprite, 0, 0, 0, 100, 100, { rows: [0, 0.25] });
    expect(calls).toHaveLength(1);
    blitSprite(g, sprite, 0, 0, 0, 100, 100, { rows: [0.25, 0.5] });
    expect(calls[1]).toEqual([10, 20, 50, 10, 25, 40, 50, 10]);
  });

  it('单独提供的图片按 2×2 或整张切分', () => {
    const frameCount = (slot: string, size: number) =>
      (spriteFromImage(slot, image(size, size)) as Sprite).frames.length;
    expect(frameCount('enemy_twin', 384)).toBe(4);
    expect(frameCount('enemy_twin', 192)).toBe(1);
    expect(frameCount('hero_mage', 448)).toBe(1);
    expect(spriteFromImage('hero_mage', image(0, 0))).toBeNull();
  });
});

describe('加载', () => {
  interface FakeImage {
    src: string;
    onload: () => void;
    onerror: () => void;
    naturalWidth: number;
    naturalHeight: number;
  }

  function start(config: Parameters<typeof loadSprites>[0], slots: string[]) {
    const images: FakeImage[] = [];
    const host = globalThis as unknown as { Image: unknown };
    const original = host.Image;
    host.Image = function FakeImageCtor(this: FakeImage) {
      this.naturalWidth = 100;
      this.naturalHeight = 100;
      images.push(this);
    };
    const sprites: SpriteMap = {};
    let finished = 0;
    const loader = loadSprites(config, slots, sprites, () => finished++);
    return {
      images,
      sprites,
      loader,
      finished: () => finished,
      stop: () => {
        host.Image = original;
      },
    };
  }

  const atlas = (url: string, slot: string) => ({
    url,
    sprites: { [slot]: { cell: 100, frames: [[0, 0, 100, 100, 0, 0]] } },
  });

  it('第一张图到达即可进入，其余逐张加载', () => {
    const t = start({ atlases: [atlas('a', 'hero_mage'), atlas('b', 'enemy_grunt')] }, ['hero_mage', 'enemy_grunt']);
    try {
      expect(t.loader.isReady()).toBe(false);
      expect(t.images.map((i) => i.src)).toEqual(['a']);
      t.images[0].onload();
      expect(t.loader.isReady()).toBe(true);
      expect(t.sprites.hero_mage !== null && t.sprites.enemy_grunt === null).toBe(true);
      expect(t.images.map((i) => i.src)).toEqual(['a', 'b']);
      t.images[1].onload();
      expect(t.sprites.enemy_grunt !== null).toBe(true);
      expect(t.finished()).toBe(1);
    } finally {
      t.stop();
    }
  });

  it('图片损坏时不会卡住', () => {
    const t = start({ atlases: [atlas('a', 'hero_mage'), atlas('b', 'enemy_grunt')] }, ['hero_mage', 'enemy_grunt']);
    try {
      t.images[0].onerror();
      expect(t.loader.isReady()).toBe(true);
      expect(t.sprites.hero_mage).toBeNull();
      t.images[1].onload();
      expect(t.finished()).toBe(1);
    } finally {
      t.stop();
    }
  });

  it('替换过的单张贴图优先于图集', () => {
    const t = start({ atlases: [atlas('a', 'hero_mage')], assets: { hero_mage: 'new.png' } }, ['hero_mage']);
    try {
      t.images[0].onload();
      expect(t.sprites.hero_mage).toBeNull();
      t.images[1].onload();
      expect((t.sprites.hero_mage as Sprite).source === (t.images[1] as unknown)).toBe(true);
    } finally {
      t.stop();
    }
  });
});

describe('场景与精英', () => {
  it('战场每 5 波换一次，无尽模式循环', () => {
    expect([1, 5, 6, 10, 11, 15, 16, 31].map(getFieldThemeIndex)).toEqual([0, 0, 1, 1, 2, 2, 0, 0]);
  });

  it('第 5 波和第 10 波的精英有独立形象，并带到战场上', () => {
    const skins = (wave: number) =>
      buildWaveDef(wave, 1)
        .groups.filter((g) => g.archetype === 'elite')
        .map((g) => g.skin);
    expect(skins(5)).toEqual(['enemy_vanguard']);
    expect(skins(10)).toEqual(['enemy_twin']);
    for (const skin of [...skins(5), ...skins(10)]) expect(Object.keys(game.slots)).toContain(skin as string);

    const L = createLayout();
    const state = createRuntimeState({ ...DEFAULT_RULES }, L);
    startNewMatch(state, L, undefined, 1);
    state.wave = 10;
    beginWaveCombat(state, false, L);
    expect(state.spawnQueue.filter((q) => q.skin === 'enemy_twin')).toHaveLength(2);
  });

  it('标题画面和下方按钮在各种屏幕上都放得下', () => {
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      const a = titleAnchors(L);
      const name = `${w}×${h}`;
      // The hero stays below the heading and above the name plate
      expect(a.heroY - a.heroSize * 0.52, name).toBeGreaterThan(a.titleY + 82);
      expect(a.plinthY + 19, name).toBeLessThan(a.panelTop - 36);
      expect(a.panelTop + 274, name).toBeLessThanOrEqual(L.H);
    }
  });
});

describe('健康游戏忠告', () => {
  it('四句忠告在各种屏幕的加载画面上都完整显示', () => {
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      const texts: Array<{ text: string; y: number }> = [];
      const gradient = { addColorStop: () => undefined };
      const g = new Proxy({} as Record<string, unknown>, {
        get: (target, key: string) => {
          if (key === 'fillText') return (text: string, _x: number, y: number) => texts.push({ text, y });
          if (key.startsWith('create')) return () => gradient;
          return key in target ? target[key] : () => undefined;
        },
      }) as unknown as CanvasRenderingContext2D;
      const hits = renderLoadingScreen(g, { width: w, height: h } as HTMLCanvasElement, L, 0);
      expect(hits).toHaveLength(0);
      const dotsBottom = titleAnchors(L).panelTop + 88;
      for (const line of ['健康游戏忠告', ...HEALTH_NOTICE]) {
        const drawn = texts.filter((t) => t.text === line);
        expect(drawn, `${w}×${h} ${line}`).toHaveLength(1);
        expect(drawn[0].y - 8, `${w}×${h}`).toBeGreaterThan(dotsBottom);
        expect(drawn[0].y + 8, `${w}×${h}`).toBeLessThan(L.safeBottom);
      }
    }
  });
});

/** Canvas stand-in that rejects whatever a real canvas would reject or silently drop. */
function createStrictCanvas() {
  const texts: string[] = [];
  const problems = new Set<string>();
  let depth = 0;
  const props: Record<string, unknown> = { globalAlpha: 1 };
  const g = new Proxy(props, {
    get: (target, key: string) => {
      if (key in target) return target[key];
      if (key === 'measureText') return (s: string) => ({ width: s.length * 10 });
      if (key.startsWith('create')) return () => ({ addColorStop: () => undefined });
      return (...args: unknown[]) => {
        if (key === 'save') depth++;
        if (key === 'restore') depth--;
        if (key === 'fillText') texts.push(String(args[0]));
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) problems.add(`${key}: not finite`);
        if ((key === 'arc' && (args[2] as number) < 0) || (key === 'ellipse' && Math.min(args[2] as number, args[3] as number) < 0)) {
          problems.add(`${key}: negative radius`);
        }
      };
    },
    set: (target, key: string, value) => {
      if (key === 'globalAlpha' && !(value >= 0 && value <= 1)) problems.add(`globalAlpha ${value}`);
      if (key === 'lineWidth' && !(value > 0)) problems.add(`lineWidth ${value}`);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { g, texts, problems, depth: () => depth };
}

describe('大招特效', () => {
  const variants: Array<[HeroId, PromotionId | null]> = [];
  for (const id of HERO_ORDER) {
    variants.push([id, null]);
    HEROES[id].promotions.forEach((p) => variants.push([id, p.id]));
  }

  it('九种形态从施放到结束，每一帧都能正常绘制', () => {
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      for (const [heroId, promotion] of variants) {
        for (const grand of [true, false]) {
          const state = createRuntimeState({ ...DEFAULT_RULES }, L);
          startNewMatch(state, L);
          Object.assign(state.hero, { id: heroId, promotion });
          state.ultFxRest = grand ? 0 : 5;
          startUltFx(state);
          const label = `${w}×${h} ${heroId} ${promotion} ${grand}`;
          const { g, texts, problems, depth } = createStrictCanvas();
          for (let age = 0; age <= 2.1; age += 0.05) {
            state.ultFx[0].age = age;
            state.hero.ultActiveTimer = heroId === 'mage' ? Math.max(0, 2 - age) : 0;
            state.arcs = [];
            addSkyBolt(state, 100, L.battleTop, L.heroY - 60, '#FFC53D');
            state.arcs[0].age = Math.min(0.26, age / 8);
            drawUltGround(g, state, L);
            drawUltAir(g, state, L, age);
            drawSkyBolt(g, state.arcs[0]);
            drawUltBanner(g, state, L, {});
          }
          expect([...problems].join(), label).toBe('');
          expect(depth(), label).toBe(0);
          expect(texts.includes(HEROES[heroId].ultName), label).toBe(grand);
        }
      }
    }
  });
});

describe('短屏平衡', () => {
  it('只有车道偏短的屏幕才修正英雄攻击', () => {
    const shortage = (w: number, h: number) => {
      const L = createLayout(w, h);
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      startNewMatch(state, L, undefined, 1);
      return state.laneShortage;
    };
    expect(shortage(390, 844)).toBe(0);
    expect(shortage(430, 932)).toBe(0);
    expect(shortage(375, 667)).toBeGreaterThan(0.8);
    expect(shortage(320, 568)).toBeLessThanOrEqual(1.3);
  });
});

describe('文字', () => {
  it('左括号不会留在行尾，标点不会出现在行首', () => {
    const lines = wrapText('词缀护盾（功勋×1）', 5, (s) => s.length);
    expect(lines.join('')).toBe('词缀护盾（功勋×1）');
    for (const line of lines) {
      expect(/[（【]$/.test(line), line).toBe(false);
      expect(/^[）】，。]/.test(line), line).toBe(false);
    }
  });

  it('同样的文字只测量一次', () => {
    let measured = 0;
    const g = {
      font: '',
      measureText: (s: string) => {
        measured++;
        return { width: s.length * 20 };
      },
    } as unknown as CanvasRenderingContext2D;
    fitFont(g, '缓存测试', 14, 85);
    const font = g.font;
    const first = measured;
    fitFont(g, '缓存测试', 14, 85);
    expect(first).toBeGreaterThan(0);
    expect(measured).toBe(first);
    expect(g.font).toBe(font);
  });
});

describe('战场氛围、空间战术提示与构筑/战报渲染', () => {
  it('三季飘落按帧率自动降密，且在所有屏幕与季节下安全绘制', () => {
    expect([20, 32, 42, 60].map(getSeasonParticleCount)).toEqual([0, 5, 10, 18]);
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      startNewMatch(state, L, undefined, 1);
      const { g, problems, depth } = createStrictCanvas();

      // 三季飘落与波次卷轴横幅
      for (const wave of [1, 6, 11, 15]) {
        state.wave = wave;
        showWaveBanner(state, {
          kind: wave === 15 ? 'boss' : 'season',
          title: `波次${wave}`,
          subtitle: '测试副标题',
          accent: '#FF6B35',
          iconSlot: wave === 15 ? 'boss_final' : undefined,
          life: 2,
        });
        state.waveBanner!.age = 0.5;
        drawSeasonAtmosphere(g, state, L, 1.25);
        drawWaveBanner(g, state, L, {});
      }

      // 选中远程塔、选中兵营、拖拽塔悬停、英雄号令连线
      state.towers[0] = {
        uid: 1, slotIndex: 0, id: 'arrow', star: 3, investedGold: 30,
        cooldown: 0, shotCount: 0, recoil: 0, muzzleFlash: 0, fireAngle: 0,
      };
      state.towers[1] = {
        uid: 2, slotIndex: 1, id: 'barracks', star: 2, investedGold: 20,
        cooldown: 0, shotCount: 0, recoil: 0, muzzleFlash: 0, fireAngle: 0,
      };
      state.selectedTowerSlot = 0;
      state.hero.lane = 0;
      state.hero.laneBuffTimer = 2.5;
      drawTowerTacticalOverlay(g, state, L, 0.5);
      state.selectedTowerSlot = 1;
      drawTowerTacticalOverlay(g, state, L, 0.5);
      state.drag = {
        active: true, pointerId: 1, kind: 'tower', fromSlotIndex: 0,
        startX: L.towerSlots[0].cx, startY: L.towerSlots[0].cy,
        x: L.towerSlots[2].cx, y: L.towerSlots[2].cy,
      };
      drawTowerTacticalOverlay(g, state, L, 0.5);
      state.drag = null;

      expect([...problems].join(), `${w}×${h}`).toBe('');
      expect(depth(), `${w}×${h}`).toBe(0);
    }
  });

  it('当前构筑页签、挑战门危机预警与结算战报卡片都能无错渲染', () => {
    for (const [w, h] of SCREENS) {
      const L = createLayout(w, h);
      const state = createRuntimeState({ ...DEFAULT_RULES }, L);
      state.save.guideDone = true;
      startNewMatch(state, L, undefined, 1);
      state.cardStacks.cm_1 = 2;
      state.cardStacks.sh_1 = 1;
      state.craftedEquips = ['xuantie_armor'];
      state.challenge.active = true;
      state.challenge.frontlineDanger = true;
      state.challenge.timer = 12.5;
      state.hero.inChallenge = true;

      const { g, texts, problems, depth } = createStrictCanvas();
      renderFullGame(g, { width: w, height: h } as HTMLCanvasElement, state, L, {}, 1.2);
      expect(texts.some((t) => t.includes('正面告急')), `${w}×${h}`).toBe(true);

      state.battleModal = 'affix';
      state.affixTab = 'build';
      renderFullGame(g, { width: w, height: h } as HTMLCanvasElement, state, L, {}, 1.4);
      expect(texts.some((t) => t.includes('本局实时构筑与战力总览')), `${w}×${h}`).toBe(true);

      state.damageStats.hero = 4200;
      state.damageStats.towers.cannon = 6100;
      state.damageStats.towers.arrow = 2500;
      concludeMatch(state, true);
      renderFullGame(g, { width: w, height: h } as HTMLCanvasElement, state, L, {}, 1.6);
      expect(texts.some((t) => t.includes('输出MVP：石炮')), `${w}×${h}`).toBe(true);

      expect([...problems].join(), `${w}×${h}`).toBe('');
      expect(depth(), `${w}×${h}`).toBe(0);
    }
  });
});
