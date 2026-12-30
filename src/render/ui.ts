import { EQUIP_ORDER, EQUIP_PAIRS, EQUIPMENTS, MATERIAL_ORDER, MATERIALS } from '../config/equipments';
import { HERO_ORDER, HEROES, SKILL_CARDS } from '../config/heroes';
import { PALETTE } from '../config/palette';
import {
  canBuyPet,
  canBuyTalent,
  getDailyKey,
  getDailyRecord,
  getPetUpgradeCost,
  getTalentCost,
  getWeekly,
  hasDailyRewardLeft,
  isWeeklyClaimable,
  PET_MAX_LEVEL,
  PET_ORDER,
  PETS,
  TALENTS,
  WEEKLY_GOALS,
} from '../config/progression';
import { TOWER_ORDER, TOWERS } from '../config/towers';
import { AFFIXES, buildWaveDef, DIFFICULTIES, DUEL_MODES, getFrenzy } from '../config/waves';
import {
  canRefine,
  computeExpectedInterest,
  getAbandonMerit,
  getActiveOrdeals,
  getCraftableEquips,
  getCurrentSummonCost,
  getDrumCost,
  getDuelBoss,
  getDuelTicket,
  getHeroBuildSummary,
  getHeroTowerBuffForSlot,
  getMatchLevel,
  getOrderCost,
  getRefineCost,
  getSellRefundRatio,
  getTowerLiveStats,
  hasEquipSet,
  hasRealAds,
  MAX_FREE_SUMMONS,
} from '../core/engine';
import { getWaveIncome } from '../core/affairs';
import { isFocused } from '../core/command';
import { formatAmount } from '../core/feedback';
import { LayoutMetrics, Rect } from '../core/layout';
import { DamageNumber, EnemyUnit, RuntimeState } from '../core/state';
import { AffixId, EquipId, HeroId, PetId, PromotionId, TowerId } from '../types';
import {
  drawSeasonAtmosphere,
  drawTowerTacticalOverlay,
  drawWaveBanner,
  findHoveredTowerSlot,
} from './atmosphere';
import {
  bakeHudIconAtlas,
  drawBarracksSoldier,
  drawCharacterSlot,
  drawCompanionPet,
  drawContactShadow,
  drawDeathDissolve,
  drawImpactEffectItem,
  drawProjectileItem,
  drawTowerMuzzleFlash,
  resolveHeroAnimPose,
  resolveUnitAnimPose,
  roundRectPath,
} from './characters';
import { affairsPanelRect, drawTauntFlag, drawWallAffairs, renderAffairsPanel } from './affairs';
import { drawCommandTip, drawFocusMark, drawLoot, getOfferedEnemy } from './command';
import { describeGuide, drawGuide, guideBubbleRect, guideSkipRect } from './guide';
import {
  adTag,
  drawBossStrike,
  drawDefeatAdvice,
  renderArena,
  renderBossBar,
  renderDraftWindow,
  renderDuelArena,
  renderForgeWindow,
  renderPickPanel,
} from './panels';
import { drawFieldScene, drawTitleScene, drawWallScene } from './scene';
import { drawShape, setShapeView } from './shapeCache';
import { SpriteMap } from './sprites';
import { drawTextBlock, fitFont, layoutTextBlock, setFont, wrapText } from './text';
import { titleAnchors } from './titleArt';
import {
  drawIceBlock,
  drawShieldDome,
  drawSkyBolt,
  drawStunStars,
  drawUltAir,
  drawUltBanner,
  drawUltGround,
  isBellShown,
} from './ultFx';
import { drawToyButton, drawToyCard, UiActionTarget } from './widgets';

/** Sprite and drawn size of every enemy type. */
const ENEMY_SPRITES: Record<EnemyUnit['archetype'], { slot: string; size: number }> = {
  grunt: { slot: 'enemy_grunt', size: 35 },
  mini: { slot: 'enemy_grunt', size: 24 },
  runner: { slot: 'enemy_runner', size: 35 },
  brute: { slot: 'enemy_brute', size: 35 },
  flyer: { slot: 'enemy_flyer', size: 35 },
  shaman: { slot: 'enemy_shaman', size: 35 },
  elite: { slot: 'enemy_elite', size: 44 },
  boss: { slot: 'boss_final', size: 58 },
};

function getEnemySprite(e: Pick<EnemyUnit, 'archetype' | 'skin'>): { slot: string; size: number } {
  const base = ENEMY_SPRITES[e.archetype];
  return e.skin ? { slot: e.skin, size: base.size } : base;
}

let hudAtlas: HTMLCanvasElement | null = null;

function ensureAtlas(): HTMLCanvasElement | null {
  if (!hudAtlas) hudAtlas = bakeHudIconAtlas();
  return hudAtlas;
}

function drawAtlasIcon(
  g: CanvasRenderingContext2D,
  col: number,
  row: number,
  x: number,
  y: number,
  size: number,
): void {
  const atlas = ensureAtlas();
  if (!atlas) return;
  g.drawImage(atlas, col * 64, row * 64, 64, 64, x - size * 0.5, y - size * 0.5, size, size);
}

/** The three independent switches; used by the title settings and the pause menu. */
function drawSettingSwitches(
  g: CanvasRenderingContext2D,
  hits: UiActionTarget[],
  state: RuntimeState,
  area: Rect,
): void {
  const items = [
    { key: 'musicOn', label: '音乐' },
    { key: 'sfxOn', label: '音效' },
    { key: 'vibrateOn', label: '震动' },
  ] as const;
  const gap = 8;
  const w = (area.w - gap * 2) / 3;
  items.forEach((item, i) => {
    const on = state.save.settings[item.key];
    drawToyButton(
      g,
      hits,
      { x: area.x + i * (w + gap), y: area.y, w, h: area.h },
      item.label,
      'toggle_setting',
      {
        payload: item.key,
        subLabel: on ? '已开启' : '已关闭',
        fill: on ? PALETTE.mintForest : PALETTE.slateLight,
        textColor: on ? PALETTE.creamSoft : PALETTE.inkSoft,
        fontSize: 14,
      },
    );
  });
}

function drawDamageNumber(g: CanvasRenderingContext2D, d: DamageNumber): void {
  const t = d.age / d.life;
  // Critical hits pop in oversized and settle; ordinary numbers stay small and calm
  const pop = d.crit ? 1 + 0.7 * Math.max(0, 1 - d.age / 0.16) : 1;
  const size = d.crit ? 19 : d.fromHero ? 13.5 : 11.5;
  const label = d.crit ? `${formatAmount(d.amount)}!` : formatAmount(d.amount);
  g.save();
  g.globalAlpha = Math.min(1, (1 - t) * 2.2);
  g.translate(d.x, d.y);
  if (pop !== 1) g.scale(pop, pop);
  setFont(g, size, 'bold');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = d.crit ? 4 : 2.6;
  g.strokeStyle = d.crit ? PALETTE.ink : PALETTE.creamSoft;
  g.strokeText(label, 0, 0);
  g.fillStyle = d.crit
    ? PALETTE.gold
    : d.resisted
      ? PALETTE.slateDark
      : d.fromHero
        ? PALETTE.coralDark
        : PALETTE.ink;
  g.fillText(label, 0, 0);
  g.restore();
}

/** Official wording of the notice that games in China show at start; do not rephrase. */
export const HEALTH_NOTICE = [
  '抵制不良游戏，拒绝盗版游戏。',
  '注意自我保护，谨防受骗上当。',
  '适度游戏益脑，沉迷游戏伤身。',
  '合理安排时间，享受健康生活。',
];

/** Title picture without controls, shown until the notice was readable and the first image is there. */
export function renderLoadingScreen(
  g: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  L: LayoutMetrics,
  nowSec: number,
): UiActionTarget[] {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PALETTE.creamDeep;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(L.dpr * L.scale, 0, 0, L.dpr * L.scale, L.dpr * L.ox, L.dpr * L.oy);
  drawTitleScene(g, L);
  const y = titleAnchors(L).panelTop + 60;
  g.fillStyle = PALETTE.woodDark;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  setFont(g, 14, 'bold');
  g.fillText('整军备战中', L.W * 0.5, y);
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = 0.3 + 0.7 * Math.max(0, Math.sin(nowSec * 5 - i * 0.9));
    g.beginPath();
    g.arc(L.W * 0.5 + (i - 1) * 16, y + 24, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const lineH = 20;
  const lastLineY = L.safeBottom - 18;
  const firstLineY = lastLineY - (HEALTH_NOTICE.length - 1) * lineH;
  setFont(g, 14, 'bold');
  g.fillText('健康游戏忠告', L.W * 0.5, firstLineY - 25);
  setFont(g, 13, '600');
  HEALTH_NOTICE.forEach((line, i) => g.fillText(line, L.W * 0.5, firstLineY + i * lineH));
  return [];
}

export function renderFullGame(
  g: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  state: RuntimeState,
  L: LayoutMetrics,
  sprites: SpriteMap,
  nowSec: number,
): UiActionTarget[] {
  const hits: UiActionTarget[] = [];

  // 1. 暖奶油白收掉一切板外留白（严禁黑边）
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PALETTE.creamDeep;
  g.fillRect(0, 0, canvas.width, canvas.height);

  const shX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 18 * L.dpr : 0;
  const shY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 18 * L.dpr : 0;
  g.setTransform(
    L.dpr * L.scale,
    0,
    0,
    L.dpr * L.scale,
    L.dpr * L.ox + shX,
    L.dpr * L.oy + shY,
  );

  setShapeView(L.dpr * L.scale, L.dpr * L.ox, L.dpr * L.oy);

  // 主框底板
  g.fillStyle = PALETTE.cream;
  g.fillRect(0, 0, L.W, L.H);

  if (state.phase === 'title') {
    renderTitleScreen(g, state, L, hits, sprites, nowSec);
  } else {
    renderBattleScreen(g, state, L, hits, sprites, nowSec);
    if (state.phase === 'won' || state.phase === 'lost') {
      renderSettlementModal(g, state, L, hits);
    }
  }

  // Toast: on the title over the heading, in battle over the city wall, where it hides neither
  // the status bar nor any button of the dock
  if (state.toastTimer > 0 && state.toastText) {
    const alpha = Math.min(1, state.toastTimer * 2);
    g.save();
    g.globalAlpha = alpha;
    const tw = Math.min(L.W - 24, 336);
    setFont(g, 12, 'bold');
    const lineCount = wrapText(state.toastText, tw - 20, (s) => g.measureText(s).width).length;
    const th = 12 + lineCount * 16;
    // Windows fill the middle of the screen, so there the toast moves to the bottom edge
    const inWindow = state.phase === 'playing' && state.battleModal !== 'none';
    let ty = L.hudTop + 4;
    if (inWindow) ty = L.safeBottom - th;
    // The panel of the wall covers the usual place, and is often opened again right after a purchase
    else if (state.phase === 'playing' && state.pickPanel === 'affairs') ty = affairsPanelRect(state, L).y - th - 4;
    else if (state.phase === 'playing') ty = L.gateY + 9 - th * 0.5;
    const box: Rect = { x: (L.W - tw) * 0.5, y: ty, w: tw, h: th };
    drawToyCard(g, box, PALETTE.woodDark, PALETTE.gold, 14, 2);
    g.fillStyle = PALETTE.creamSoft;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    drawTextBlock(g, state.toastText, box.x + box.w * 0.5, box.y + box.h * 0.52, tw - 20, {
      size: 12,
      weight: 'bold',
      lineHeight: 16,
      anchor: 'middle',
    });
    g.restore();
  }

  return hits;
}

function renderTitleScreen(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
  nowSec: number,
): void {
  // Sky, mountains, gate tower and heading
  drawTitleScene(g, L);

  // 左上功勋胶囊（严格位于 x <= 265，避开右上微信胶囊）
  const meritPill: Rect = { x: 14, y: L.capTop + 1, w: 132, h: 30 };
  drawToyCard(g, meritPill, PALETTE.creamSoft, PALETTE.wood, 15, 2);
  drawAtlasIcon(g, 0, 0, meritPill.x + 17, meritPill.y + 15, 20);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitFont(g, `功勋 ${state.save.merit}`, 12.5, 96, 'bold');
  g.fillText(`功勋 ${state.save.merit}`, meritPill.x + 31, meritPill.y + 16);

  drawToyButton(
    g,
    hits,
    { x: 154, y: L.capTop + 1, w: 72, h: 30 },
    '设置',
    'open_title_modal',
    { payload: 'settings', fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12.5, radius: 15 },
  );

  // The chosen hero stands on the painted plinth, the pet next to it
  const { heroY, heroSize, plinthY, panelTop } = titleAnchors(L);
  const curHeroId = state.trialHeroId || state.save.selectedHero;
  const curHeroDef = HEROES[curHeroId];
  g.save();
  g.translate(L.W * 0.5, heroY);
  drawCharacterSlot(g, curHeroDef.slotKey, heroSize, sprites[curHeroDef.slotKey] || null, {
    stretch: 1 + Math.sin(nowSec * 2.6) * 0.014,
  });
  g.restore();

  const petSlotKey = `pet_${state.save.selectedPet}`;
  drawCompanionPet(
    g,
    state.save.selectedPet,
    L.W * 0.5 + 84,
    plinthY - 10,
    nowSec,
    sprites[petSlotKey] || null,
    46,
  );

  // Name plate of hero and pet
  const plate: Rect = { x: 36, y: panelTop - 36, w: L.W - 72, h: 40 };
  drawToyCard(g, plate, PALETTE.creamSoft, PALETTE.wood, 12, 2);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'center';
  const trialTag = state.trialHeroId ? '（本局免费试用）' : '';
  const nameLine = `出战：${curHeroDef.name}${trialTag} · 灵兽：${PETS[state.save.selectedPet].name}`;
  fitFont(g, nameLine, 12.5, plate.w - 20, 'bold');
  g.fillText(nameLine, L.W * 0.5, plate.y + 13);
  g.fillStyle = PALETTE.inkSoft;
  const roleLine = `${curHeroDef.roleTag} ｜ 大招【${curHeroDef.ultName}】`;
  fitFont(g, roleLine, 11, plate.w - 20, '600');
  g.fillText(roleLine, L.W * 0.5, plate.y + 29);

  // 难度分档选择区（难 1～难 5 + 无尽模式）
  const diffCard: Rect = { x: 18, y: panelTop + 12, w: L.W - 36, h: 126 };
  drawToyCard(g, diffCard, PALETTE.creamSoft, PALETTE.wood, 12, 3);

  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(g, '选择守关难度（15波防守 · 通关难1解锁无尽冲榜）', 11.5, diffCard.w - 24, 'bold');
  g.fillText('选择守关难度（15波防守 · 通关难1解锁无尽冲榜）', diffCard.x + 12, diffCard.y + 18);

  const btnW = (diffCard.w - 24 - 16) / 5;
  for (let d = 1; d <= 5; d++) {
    const unlocked = d <= state.save.maxUnlockedDiff;
    const selected = !state.endlessMode && state.save.selectedDiff === d;
    const bx = diffCard.x + 12 + (d - 1) * (btnW + 4);
    drawToyButton(
      g,
      hits,
      { x: bx, y: diffCard.y + 32, w: btnW, h: 36 },
      unlocked ? `难${d}` : `🔒难${d}`,
      'select_diff',
      {
        payload: String(d),
        fill: selected ? PALETTE.coral : unlocked ? PALETTE.canvas : PALETTE.slateLight,
        textColor: selected ? PALETTE.creamSoft : PALETTE.ink,
        fontSize: 12,
        disabled: !unlocked,
      },
    );
  }

  const activeDiff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
  g.fillStyle = PALETTE.woodDark;
  g.textAlign = 'left';
  const ordealCount = getActiveOrdeals(state).length;
  const descLine = state.endlessMode
    ? `无尽模式 · 历史最高坚守：${state.save.bestEndlessWave} 波（20波后敌军逐波狂暴）`
    : ordealCount > 0
      ? `${activeDiff.name}：已加 ${ordealCount} 条天劫词条，在演武场里调整`
      : `${activeDiff.name}：${activeDiff.introNote}（功勋×${activeDiff.rewardMult}）`;
  drawTextBlock(g, descLine, diffCard.x + 12, diffCard.y + 95, diffCard.w - 126, {
    weight: '600',
    anchor: 'middle',
  });

  // 无尽模式切换按钮
  drawToyButton(
    g,
    hits,
    { x: diffCard.x + diffCard.w - 102, y: diffCard.y + 76, w: 90, h: 36 },
    state.save.endlessUnlocked ? (state.endlessMode ? '✓无尽冲榜' : '无尽冲榜') : '🔒无尽模式',
    'toggle_endless',
    {
      fill: state.endlessMode ? PALETTE.gold : PALETTE.canvas,
      textColor: PALETTE.ink,
      fontSize: 11.5,
      disabled: !state.save.endlessUnlocked,
    },
  );

  // 主出征朱砂大按钮
  const startY = diffCard.y + diffCard.h + 14;
  drawToyButton(
    g,
    hits,
    { x: 36, y: startY, w: L.W - 72, h: 58 },
    state.endlessMode ? '开启无尽守卫' : `挥师守关 · 难${state.save.selectedDiff}`,
    'start_match',
    {
      subLabel: state.endlessMode
        ? '单局约10-15分钟 · 冲击最高波次'
        : '单局约5-8分钟 · 10级流派觉醒 · 挑战门爆神装',
      fill: PALETTE.coral,
      textColor: PALETTE.creamSoft,
      fontSize: 18,
      radius: 14,
    },
  );

  // Entrances to the arena and to everything that grows between matches
  const navY = Math.min(L.safeBottom - 56, startY + 74);
  const navItems: Array<{ id: RuntimeState['titleModal']; label: string; dot?: boolean }> = [
    { id: 'daily', label: '演武场', dot: getDailyRecord(state.save).plays === 0 },
    { id: 'heroes', label: '点将台', dot: state.save.merit >= 100 && state.save.unlockedHeroes.length < 3 },
    { id: 'pets', label: '灵兽录', dot: canBuyPet(state.save) },
    { id: 'talents', label: '天工树', dot: canBuyTalent(state.save) },
    {
      id: 'codex',
      label: '图鉴悬赏',
      dot: hasDailyRewardLeft(state.save) || WEEKLY_GOALS.some((goal) => isWeeklyClaimable(state.save, goal)),
    },
  ];
  const navGap = 5;
  const navW = (L.W - 36 - navGap * (navItems.length - 1)) / navItems.length;
  navItems.forEach((item, idx) => {
    drawToyButton(
      g,
      hits,
      { x: 18 + idx * (navW + navGap), y: navY, w: navW, h: 48 },
      item.label,
      'open_title_modal',
      {
        payload: item.id,
        fill: PALETTE.creamSoft,
        textColor: PALETTE.ink,
        fontSize: 12.5,
        badgeDot: item.dot,
      },
    );
  });

  if (state.titleModal !== 'none') {
    renderTitleModal(g, state, L, hits, sprites);
  }
}

function renderTitleModal(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  // Only the window itself may react to touches while it is open
  hits.length = 0;
  g.fillStyle = 'rgba(53, 41, 30, 0.48)';
  g.fillRect(0, 0, L.W, L.H);

  // 弹窗顶部严守 L.hudTop + 4，绝不触碰微信胶囊
  const fullH = L.safeBottom - L.hudTop - 16;
  const cardH = state.titleModal === 'settings' ? 232 : fullH;
  const card: Rect = { x: 14, y: L.hudTop + 4, w: L.W - 28, h: cardH };
  drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);

  const titles: Record<string, string> = {
    settings: '设置',
    heroes: '点将台 · 三大英雄与觉醒流派',
    pets: '灵兽录 · 随身光环养成',
    talents: '天工树 · 12节点永久加成',
    codex: '兵符图鉴与悬赏',
    daily: '演武场',
  };
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitFont(g, titles[state.titleModal] || '详情', 16, card.w - 86, 'bold');
  g.fillText(titles[state.titleModal] || '详情', card.x + 14, card.y + 24);

  drawToyButton(
    g,
    hits,
    { x: card.x + card.w - 72, y: card.y + 6, w: 62, h: 36 },
    '关闭',
    'close_title_modal',
    { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 },
  );

  if (state.titleModal === 'settings') {
    drawSettingSwitches(g, hits, state, { x: card.x + 16, y: card.y + 60, w: card.w - 32, h: 58 });
    drawToyButton(
      g,
      hits,
      { x: card.x + 16, y: card.y + 136, w: card.w - 32, h: 46 },
      state.save.guideDone ? '重看新手教学' : '下一局将显示新手教学',
      'replay_guide',
      {
        fill: PALETTE.canvas,
        textColor: PALETTE.ink,
        fontSize: 14,
        disabled: !state.save.guideDone,
      },
    );
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = 'center';
    fitFont(g, '设置会自动保存', 12, card.w - 32, '600');
    g.fillText('设置会自动保存', L.W * 0.5, card.y + 208);
    return;
  }

  if (state.titleModal === 'daily') {
    renderArena(g, state, L, hits, sprites);
    return;
  }

  if (state.titleModal === 'heroes') {
    // Three rows share the visible card height
    const step = Math.min(186, Math.floor((card.h - 58) / 3));
    HERO_ORDER.forEach((hid, idx) => {
      const def = HEROES[hid];
      const unlocked = state.save.unlockedHeroes.includes(hid);
      const selected = (state.trialHeroId || state.save.selectedHero) === hid;
      const row: Rect = { x: card.x + 10, y: card.y + 50 + idx * step, w: card.w - 20, h: step - 8 };
      const btnH = 34;
      const btnY = row.y + row.h - btnH - 6;
      drawToyCard(g, row, selected ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 10, 2);

      g.save();
      g.translate(row.x + 40, row.y + 56);
      drawCharacterSlot(g, def.slotKey, 64, sprites[def.slotKey] || null);
      g.restore();

      const textX = row.x + 78;
      const textW = row.w - 86;
      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      fitFont(g, `${def.name}（${def.attrLabel} · 阻挡${def.blockCap}）`, 13, textW, 'bold');
      g.fillText(`${def.name}（${def.attrLabel} · 阻挡${def.blockCap}）`, textX, row.y + 14);

      g.fillStyle = PALETTE.woodDark;
      const pLines = drawTextBlock(g, `特性：${def.passiveDesc}`, textX, row.y + 28, textW, {
        size: 10.5,
        lineHeight: 13,
      });
      const ultY = row.y + 30 + pLines * 13;
      g.fillStyle = PALETTE.inkSoft;
      const ultLines = drawTextBlock(
        g,
        `大招【${def.ultName}】：${def.ultDesc}`,
        textX,
        ultY,
        textW,
        { size: 10.5, lineHeight: 13 },
      );
      const promoY = Math.min(btnY - 9, ultY + ultLines * 13 + 3);
      g.fillStyle = PALETTE.coralDark;
      const promoText = `觉醒：${def.promotions[0].name}(${def.promotions[0].tag}) / ${def.promotions[1].name}(${def.promotions[1].tag})`;
      fitFont(g, promoText, 10.5, textW, 'bold');
      g.fillText(promoText, textX, promoY);

      if (unlocked) {
        drawToyButton(
          g,
          hits,
          { x: textX, y: btnY, w: 132, h: btnH },
          selected ? '✓ 当前挂帅' : '选为出战英雄',
          'pick_hero',
          {
            payload: hid,
            fill: selected ? PALETTE.mintForest : PALETTE.coral,
            fontSize: 12,
          },
        );
      } else {
        drawToyButton(
          g,
          hits,
          { x: textX, y: btnY, w: 134, h: btnH },
          `功勋解锁 (${def.unlockCost})`,
          'unlock_hero',
          {
            payload: hid,
            fill: state.save.merit >= def.unlockCost ? PALETTE.coral : PALETTE.slateLight,
            disabled: state.save.merit < def.unlockCost,
            subLabel: `或通关难${def.unlockDifficulty}直解`,
            fontSize: 11,
          },
        );
        drawToyButton(
          g,
          hits,
          { x: textX + 140, y: btnY, w: 104, h: btnH },
          state.trialHeroId === hid ? '✓已选试玩' : `${adTag()}试玩1局`,
          'trial_hero',
          {
            payload: hid,
            fill: PALETTE.gold,
            textColor: PALETTE.ink,
            fontSize: 11,
          },
        );
      }
    });
    return;
  }

  if (state.titleModal === 'pets') {
    PET_ORDER.forEach((pid, idx) => {
      const def = PETS[pid];
      const unlocked = state.save.unlockedPets.includes(pid);
      const selected = state.save.selectedPet === pid;
      const lv = state.save.petLevels[pid] || 1;
      const upCost = getPetUpgradeCost(lv);
      const row: Rect = { x: card.x + 10, y: card.y + 52 + idx * 148, w: card.w - 20, h: 136 };
      drawToyCard(g, row, selected ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 10, 2);

      drawCompanionPet(g, pid, row.x + 36, row.y + 56, 0, sprites[`pet_${pid}`] || null, 48);

      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      fitFont(g, `${def.name} · Lv.${lv}/5（${def.auraName}）`, 13.5, row.w - 80, 'bold');
      g.fillText(`${def.name} · Lv.${lv}/5（${def.auraName}）`, row.x + 68, row.y + 26);

      g.fillStyle = PALETTE.woodDark;
      drawTextBlock(g, def.desc, row.x + 68, row.y + 48, row.w - 78);

      if (!unlocked) {
        drawToyButton(
          g,
          hits,
          { x: row.x + 68, y: row.y + 86, w: 140, h: 40 },
          `解锁灵兽 (${def.unlockCost}功勋)`,
          'unlock_pet',
          {
            payload: pid,
            fill: PALETTE.coral,
            disabled: state.save.merit < def.unlockCost,
            fontSize: 11.5,
          },
        );
      } else {
        drawToyButton(
          g,
          hits,
          { x: row.x + 68, y: row.y + 86, w: 110, h: 40 },
          selected ? '✓ 随行出战' : '设为随行',
          'pick_pet',
          {
            payload: pid,
            fill: selected ? PALETTE.mintForest : PALETTE.coral,
            fontSize: 12,
          },
        );
        drawToyButton(
          g,
          hits,
          { x: row.x + 188, y: row.y + 86, w: 136, h: 40 },
          lv >= PET_MAX_LEVEL ? '已满级' : `升至Lv.${lv + 1} (${upCost}功勋)`,
          'upgrade_pet',
          {
            payload: pid,
            fill: PALETTE.gold,
            textColor: PALETTE.ink,
            disabled: lv >= PET_MAX_LEVEL || state.save.merit < upCost,
            fontSize: 11,
          },
        );
      }
    });
    return;
  }

  if (state.titleModal === 'talents') {
    g.fillStyle = PALETTE.woodDark;
    g.textAlign = 'left';
    fitFont(g, `当前可用功勋：${state.save.merit}（共12节点 · 轻量化永久增益）`, 11.5, card.w - 28, '600');
    g.fillText(`当前可用功勋：${state.save.merit}（共12节点 · 轻量化永久增益）`, card.x + 14, card.y + 48);

    const cols = 2;
    const cellW = (card.w - 28) / cols;
    const cellH = Math.min(82, Math.floor((card.h - 74) / 6) - 4);
    TALENTS.forEach((t, idx) => {
      const r = Math.floor(idx / 2);
      const c = idx % 2;
      const box: Rect = {
        x: card.x + 10 + c * (cellW + 8),
        y: card.y + 64 + r * (cellH + 5),
        w: cellW,
        h: cellH,
      };
      const lv = state.save.talents[t.id] || 0;
      const cost = getTalentCost(t, lv);
      const maxed = lv >= t.maxLevel;
      drawToyCard(g, box, lv > 0 ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 8, 1);

      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      fitFont(g, `${t.name} (${lv}/${t.maxLevel})`, 12, box.w - 14, 'bold');
      g.fillText(`${t.name} (${lv}/${t.maxLevel})`, box.x + 8, box.y + 13);

      g.fillStyle = PALETTE.inkSoft;
      drawTextBlock(g, t.desc, box.x + 8, box.y + 29, box.w - 14, { lineHeight: 13 });

      drawToyButton(
        g,
        hits,
        { x: box.x + 8, y: box.y + box.h - 25, w: box.w - 16, h: 21 },
        maxed ? '已满级' : `升级 (${cost}功勋)`,
        'upgrade_talent',
        {
          payload: t.id,
          fill: maxed ? PALETTE.mint : PALETTE.coral,
          textColor: maxed ? PALETTE.ink : PALETTE.creamSoft,
          disabled: maxed || state.save.merit < cost,
          fontSize: 11.5,
          radius: 6,
          hitRect: box,
        },
      );
    });
    return;
  }

  // 图鉴与每日悬赏：顶部双页签切换（兵符悬赏 / 机关塔图鉴）
  const tabY = card.y + 46;
  const tabW = (card.w - 28) * 0.5;
  drawToyButton(
    g,
    hits,
    { x: card.x + 10, y: tabY, w: tabW, h: 30 },
    '兵符与悬赏',
    'set_codex_tab',
    {
      payload: 'equip',
      fill: state.codexTab === 'equip' ? PALETTE.coral : PALETTE.canvas,
      textColor: state.codexTab === 'equip' ? PALETTE.creamSoft : PALETTE.ink,
      fontSize: 12,
      radius: 8,
    },
  );
  drawToyButton(
    g,
    hits,
    { x: card.x + 18 + tabW, y: tabY, w: tabW, h: 30 },
    '机关塔图鉴 (1/3/5★)',
    'set_codex_tab',
    {
      payload: 'tower',
      fill: state.codexTab === 'tower' ? PALETTE.coral : PALETTE.canvas,
      textColor: state.codexTab === 'tower' ? PALETTE.creamSoft : PALETTE.ink,
      fontSize: 12,
      radius: 8,
    },
  );

  if (state.codexTab === 'tower') {
    const area: Rect = { x: card.x + 10, y: tabY + 40, w: card.w - 20, h: card.h - 94 };
    renderTowerCodexList(g, state, area, hits, sprites);
    return;
  }

  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(
    g,
    `兵符收集图鉴（已点亮 ${state.save.equipCodex.length}/6 件永久属性）`,
    12,
    card.w - 24,
    'bold',
  );
  g.fillText(
    `兵符收集图鉴（已点亮 ${state.save.equipCodex.length}/6 件永久属性）`,
    card.x + 12,
    tabY + 42,
  );

  EQUIP_ORDER.forEach((eqId, idx) => {
    const eq = EQUIPMENTS[eqId];
    const lit = state.save.equipCodex.includes(eqId);
    const box: Rect = {
      x: card.x + 10 + (idx % 2) * ((card.w - 26) / 2 + 6),
      y: tabY + 54 + Math.floor(idx / 2) * 72,
      w: (card.w - 26) / 2,
      h: 67,
    };
    drawToyCard(g, box, lit ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 8, 1);
    g.fillStyle = lit ? PALETTE.ink : PALETTE.inkSoft;
    g.textAlign = 'left';
    fitFont(g, `${lit ? '★' : '☆'} ${eq.name}`, 11.5, box.w - 14, 'bold');
    g.fillText(`${lit ? '★' : '☆'} ${eq.name}`, box.x + 8, box.y + 13);
    drawTextBlock(g, eq.desc, box.x + 8, box.y + 28, box.w - 14, { size: 10.5, lineHeight: 13 });
    g.fillStyle = lit ? PALETTE.mintForest : PALETTE.inkSoft;
    const bonusText = eq.codexBonusDesc.replace('图鉴永久：', '永久 ');
    fitFont(g, bonusText, 10.5, box.w - 14, 'bold');
    g.fillText(bonusText, box.x + 8, box.y + 57);
  });

  // 每日军资悬赏（IAA留口，无体力墙）
  const dailyY = tabY + 272;
  const dailyBox: Rect = { x: card.x + 10, y: dailyY, w: card.w - 20, h: 78 };
  drawToyCard(g, dailyBox, PALETTE.creamSoft, PALETTE.wood, 10, 2);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(g, '每日守关军资补给（无体力限制 · 随时畅玩）', 12, dailyBox.w - 24, 'bold');
  g.fillText('每日守关军资补给（无体力限制 · 随时畅玩）', dailyBox.x + 12, dailyBox.y + 14);

  const today = getDailyKey();
  const claimedFree = state.save.dailyClaims.free === today;
  const claimedAd = state.save.dailyClaims.ad === today;

  drawToyButton(
    g,
    hits,
    { x: dailyBox.x + 12, y: dailyBox.y + 26, w: (dailyBox.w - 32) * 0.48, h: 44 },
    claimedFree ? '今日已签到' : '每日签到 +40功勋',
    'claim_daily_free',
    {
      fill: PALETTE.mintForest,
      disabled: claimedFree,
      subLabel: '免费直领',
      fontSize: 11.5,
    },
  );
  drawToyButton(
    g,
    hits,
    {
      x: dailyBox.x + 20 + (dailyBox.w - 32) * 0.48,
      y: dailyBox.y + 26,
      w: (dailyBox.w - 32) * 0.52,
      h: 44,
    },
    claimedAd ? '今日补给已领' : '军资大礼 +90功勋',
    'claim_daily_ad',
    {
      fill: PALETTE.coral,
      disabled: claimedAd,
      subLabel: hasRealAds() ? '看视频领取' : '首发限免',
      fontSize: 11.5,
    },
  );

  drawWeeklyGoals(g, state, hits, { x: dailyBox.x, y: dailyBox.y + dailyBox.h + 6, w: dailyBox.w, h: Math.min(144, card.y + card.h - (dailyBox.y + dailyBox.h + 12)) });
}

function renderTowerCodexList(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  area: Rect,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  // Six tiles to choose from; the texts are too long to show all towers at a readable size
  const cols = 3;
  const gap = 6;
  const tileW = (area.w - gap * (cols - 1)) / cols;
  const tileH = 50;
  TOWER_ORDER.forEach((tid, idx) => {
    const tower = TOWERS[tid];
    const active = state.codexTower === tid;
    const tile: Rect = {
      x: area.x + (idx % cols) * (tileW + gap),
      y: area.y + Math.floor(idx / cols) * (tileH + gap),
      w: tileW,
      h: tileH,
    };
    drawToyCard(g, tile, active ? PALETTE.goldSoft : PALETTE.creamSoft, active ? PALETTE.coral : PALETTE.wood, 9, 2);
    g.save();
    g.translate(tile.x + 28, tile.y + tile.h * 0.5 + 1);
    drawCharacterSlot(g, tower.slotKey, 38, sprites[tower.slotKey] || null, { star: 1 });
    g.restore();
    g.fillStyle = active ? PALETTE.coralDark : PALETTE.ink;
    g.textAlign = 'left';
    fitFont(g, tower.shortName, 14, tileW - 56, 'bold');
    g.fillText(tower.shortName, tile.x + 52, tile.y + tile.h * 0.52);
    hits.push({ rect: tile, action: 'pick_codex_tower', payload: tid });
  });

  const def = TOWERS[state.codexTower];
  const perks = [def.basePerk, def.star3Perk, def.star5Perk].map((perk) => {
    const [title, desc] = perk.split('：');
    return { title, desc };
  });
  const chipColors = [PALETTE.canvas, PALETTE.coralSoft, PALETTE.goldSoft];
  const headH = 72;
  const textW = area.w - 28;
  const textStyle = { size: 13, weight: '600', lineHeight: 18 };
  const perkHeights = perks.map((p) => 34 + layoutTextBlock(g, p.desc, textW, textStyle).length * 18);
  const box: Rect = {
    x: area.x,
    y: area.y + (tileH + gap) * 2 + 4,
    w: area.w,
    h: headH + perkHeights.reduce((sum, h) => sum + h, 0) + 8,
  };
  drawToyCard(g, box, PALETTE.creamSoft, PALETTE.wood, 10, 2);

  g.save();
  g.translate(box.x + 38, box.y + 38);
  drawCharacterSlot(g, def.slotKey, 58, sprites[def.slotKey] || null, { star: 3 });
  g.restore();

  const tx = box.x + 76;
  const tw = box.w - 86;
  const typeTag = `${def.damageType === 'physical' ? '物理' : '法术'}${def.canHitAir ? ' · 可对空' : ' · 仅对地'}`;
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(g, `${def.name}（${typeTag}）`, 14.5, tw, 'bold');
  g.fillText(`${def.name}（${typeTag}）`, tx, box.y + 26);
  g.fillStyle = PALETTE.woodDark;
  fitFont(g, def.roleTag, 12.5, tw, '600');
  g.fillText(def.roleTag, tx, box.y + 48);

  let y = box.y + headH;
  perks.forEach((p, i) => {
    g.fillStyle = chipColors[i];
    roundRectPath(g, box.x + 10, y, box.w - 20, 22, 6);
    g.fill();
    g.fillStyle = PALETTE.ink;
    fitFont(g, p.title, 13, textW, 'bold');
    g.fillText(p.title, box.x + 18, y + 11.5);
    drawTextBlock(g, p.desc, box.x + 14, y + 34, textW, textStyle);
    y += perkHeights[i];
  });
}

function drawWeeklyGoals(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  hits: UiActionTarget[],
  box: Rect,
): void {
  drawToyCard(g, box, PALETTE.creamSoft, PALETTE.wood, 10, 2);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  const heading = '本周目标（每周一零点刷新）';
  fitFont(g, heading, 12.5, box.w - 24, 'bold');
  g.fillText(heading, box.x + 12, box.y + 15);

  const week = getWeekly(state.save);
  const btnW = 104;
  const barW = box.w - btnW - 34;
  WEEKLY_GOALS.forEach((goal, i) => {
    const y = box.y + 28 + i * 39;
    const done = Math.min(goal.target, week.progress[goal.id] || 0);
    const claimed = week.claimed.includes(goal.id);
    const ready = isWeeklyClaimable(state.save, goal);

    g.fillStyle = PALETTE.ink;
    g.textAlign = 'left';
    const label = `${goal.name}（${done}/${goal.target}）`;
    fitFont(g, label, 12, barW, '600');
    g.fillText(label, box.x + 12, y + 11);

    g.fillStyle = PALETTE.slateLight;
    roundRectPath(g, box.x + 12, y + 22, barW, 7, 3.5);
    g.fill();
    if (done > 0) {
      g.fillStyle = PALETTE.mintForest;
      roundRectPath(g, box.x + 12, y + 22, Math.max(7, (barW * done) / goal.target), 7, 3.5);
      g.fill();
    }

    drawToyButton(
      g,
      hits,
      { x: box.x + box.w - btnW - 10, y, w: btnW, h: 34 },
      claimed ? '已领取' : `${ready ? '领取 ' : ''}+${goal.reward}功勋`,
      'claim_weekly',
      {
        payload: goal.id,
        fill: ready ? PALETTE.coral : PALETTE.canvas,
        textColor: ready ? PALETTE.creamSoft : PALETTE.ink,
        disabled: !ready,
        fontSize: 12,
        badgeDot: ready,
      },
    );
  });
}

function renderBattleScreen(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
  nowSec: number,
): void {
  // 1. 左上角轻控栏（严格避让右上胶囊）
  drawToyButton(g, hits, L.btnMenu, '菜单', 'open_pause', {
    fill: PALETTE.creamSoft,
    textColor: PALETTE.ink,
    fontSize: 11.5,
  });
  const soundOn = state.save.settings.musicOn || state.save.settings.sfxOn;
  drawToyButton(g, hits, L.btnMute, soundOn ? '音开' : '静音', 'toggle_mute', {
    fill: PALETTE.creamSoft,
    textColor: PALETTE.ink,
    fontSize: 11,
  });
  drawToyButton(g, hits, L.btnSpeed, `${state.speedMult}×速`, 'toggle_speed', {
    fill: state.speedMult === 2 ? PALETTE.gold : PALETTE.creamSoft,
    textColor: PALETTE.ink,
    fontSize: 11.5,
  });

  // 下波词缀预告胶囊
  const matchLevel = getMatchLevel(state);
  const diffLevel = state.endlessMode ? Math.max(2, matchLevel) : matchLevel;
  const previewWave = buildWaveDef(state.wave, diffLevel);
  const waveAffixes = new Set<AffixId>();
  previewWave.groups.forEach((gr) => gr.affixes.forEach((a) => waveAffixes.add(a)));
  const affixLabel =
    waveAffixes.size > 0
      ? `词缀:${Array.from(waveAffixes)
          .map((a) => AFFIXES[a].shortTag)
          .join('/')}`
      : previewWave.isBoss
        ? '预告:魔尊降临'
        : previewWave.isElite
          ? '预告:精英来袭'
          : '情报:普通魔卒';
  drawToyButton(g, hits, L.btnPreview, affixLabel, 'open_affix_modal', {
    fill: waveAffixes.size > 0 || previewWave.isElite ? PALETTE.goldSoft : PALETTE.creamSoft,
    textColor: PALETTE.ink,
    fontSize: 11,
  });

  // 2. 双行主 HUD（位于胶囊下方 L.hudTop）
  const hudCard: Rect = { x: 8, y: L.hudTop, w: L.W - 16, h: 52 };
  drawToyCard(g, hudCard, PALETTE.creamSoft, PALETTE.wood, 10, 2);

  // Row 1: 波次 + 城门血条 + 金币与利息
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const frenzy = getFrenzy(state.wave).level;
  const waveText = !state.endlessMode
    ? `波次 ${state.wave}/${state.rules.maxWaves}`
    : frenzy > 0
      ? `${state.wave}波·狂暴${frenzy}`
      : `无尽 ${state.wave}波`;
  fitFont(g, waveText, 12.5, 86, 'bold');
  g.fillText(waveText, hudCard.x + 10, hudCard.y + 15);

  // 城门血条
  const gateBar: Rect = { x: hudCard.x + 98, y: hudCard.y + 7, w: 138, h: 16 };
  g.fillStyle = PALETTE.woodDark;
  roundRectPath(g, gateBar.x, gateBar.y, gateBar.w, gateBar.h, 7);
  g.fill();
  const gateRatio = Math.max(0, Math.min(1, state.gateHp / Math.max(1, state.gateMaxHp)));
  g.fillStyle = gateRatio > 0.5 ? PALETTE.hpGreen : gateRatio > 0.25 ? PALETTE.hpWarn : PALETTE.hpDanger;
  roundRectPath(g, gateBar.x + 2, gateBar.y + 2, Math.max(0, (gateBar.w - 4) * gateRatio), gateBar.h - 4, 5);
  g.fill();
  g.fillStyle = PALETTE.creamSoft;
  g.textAlign = 'center';
  fitFont(g, `城门 ${state.gateHp}/${state.gateMaxHp}`, 10.5, gateBar.w - 8, 'bold');
  g.fillText(`城门 ${state.gateHp}/${state.gateMaxHp}`, gateBar.x + gateBar.w * 0.5, gateBar.y + 8.5);

  // 军饷与预计利息
  const grain = getWaveIncome(state);
  const goldText = `${state.gold}金 (+${computeExpectedInterest(state)}息${grain > 0 ? `+${grain}粮` : ''})`;
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'right';
  fitFont(g, goldText, 12, 130, 'bold');
  g.fillText(goldText, hudCard.x + hudCard.w - 8, hudCard.y + 15);

  // Row 2: 英雄等级经验条 + 觉醒标签 + 构筑直达 + 灵兽光环（整行可点击查看当前构筑）
  const hero = state.hero;
  const heroDef = HEROES[hero.id];
  const promoObj = hero.promotion
    ? heroDef.promotions.find((p) => p.id === hero.promotion)
    : null;
  const lvLabel = promoObj
    ? `Lv.${hero.level} ${promoObj.name}`
    : `Lv.${hero.level} ${heroDef.name}(10级觉醒)`;
  g.fillStyle = PALETTE.woodDark;
  g.textAlign = 'left';
  fitFont(g, lvLabel, 10.5, 128, 'bold');
  g.fillText(lvLabel, hudCard.x + 10, hudCard.y + 37);

  const expBar: Rect = { x: hudCard.x + 140, y: hudCard.y + 31, w: 94, h: 11 };
  g.fillStyle = PALETTE.canvasDeep;
  roundRectPath(g, expBar.x, expBar.y, expBar.w, expBar.h, 5);
  g.fill();
  const expRatio = Math.max(0, Math.min(1, hero.exp / Math.max(1, hero.expToNext)));
  g.fillStyle = PALETTE.gold;
  roundRectPath(g, expBar.x + 1, expBar.y + 1, (expBar.w - 2) * expRatio, expBar.h - 2, 4);
  g.fill();

  const buildTag: Rect = { x: hudCard.x + 239, y: hudCard.y + 28, w: 46, h: 17 };
  g.fillStyle = PALETTE.goldSoft;
  g.strokeStyle = PALETTE.wood;
  g.lineWidth = 1.2;
  roundRectPath(g, buildTag.x, buildTag.y, buildTag.w, buildTag.h, 5);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'center';
  fitFont(g, '构筑▸', 9.5, buildTag.w - 4, 'bold', 8.5);
  g.fillText('构筑▸', buildTag.x + buildTag.w * 0.5, buildTag.y + 9);

  g.fillStyle = PALETTE.mintForest;
  g.textAlign = 'right';
  fitFont(g, PETS[state.petId].auraName, 10, 78, 'bold');
  g.fillText(PETS[state.petId].auraName, hudCard.x + hudCard.w - 8, hudCard.y + 37);

  hits.push({
    rect: { x: hudCard.x + 4, y: hudCard.y + 25, w: hudCard.w - 8, h: 25 },
    action: 'open_build_modal',
  });

  // 3. Valley, roads, spawn gates and tower plinths
  drawFieldScene(g, L, state.wave);
  drawUltGround(g, state, L);
  drawTowerTacticalOverlay(g, state, L, nowSec);
  drawBossStrike(g, state, L);

  for (let lane = 0; lane < 3; lane++) {
    const cx = L.laneCenters[lane];
    // 城门前英雄驻防踏板（可点击直接换道！）
    const isHeroLane = !hero.inChallenge && hero.lane === lane;
    const padRect: Rect = { x: cx - 23, y: L.heroY - 18, w: 46, h: 34 };
    const label = isHeroLane || hero.inChallenge ? '' : '换防';
    drawShape(g, `pad|${isHeroLane}|${label}`, padRect, (c, b) => {
      c.fillStyle = isHeroLane ? PALETTE.goldSoft : 'rgba(240, 228, 204, 0.75)';
      c.strokeStyle = isHeroLane ? PALETTE.coral : PALETTE.woodLight;
      c.lineWidth = isHeroLane ? 2 : 1.2;
      roundRectPath(c, b.x, b.y, b.w, b.h, 8);
      c.fill();
      c.stroke();
      if (label) {
        c.fillStyle = PALETTE.inkSoft;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitFont(c, label, 11.5, 38, 'bold');
        c.fillText(label, b.x + b.w * 0.5, b.y + 19);
      }
    });
    hits.push({ rect: padRect, action: 'switch_lane', payload: String(lane) });
  }

  // 4. 绘制 4×3 = 12 个夹道固定塔位与防御塔
  const draggingTower =
    state.drag && state.drag.kind === 'tower' ? state.towers[state.drag.fromSlotIndex] : null;
  const hoveredSlot = draggingTower ? findHoveredTowerSlot(state, L) : null;

  for (const slot of L.towerSlots) {
    const inst = state.towers[slot.index];
    const isDragOrigin =
      state.drag && state.drag.kind === 'tower' && state.drag.fromSlotIndex === slot.index;
    const isHoverTarget = !!hoveredSlot && hoveredSlot.index === slot.index;
    const canMergeHere =
      draggingTower &&
      !isDragOrigin &&
      inst &&
      inst.id === draggingTower.id &&
      inst.star === draggingTower.star &&
      inst.star < 5;

    if (canMergeHere) {
      g.fillStyle = PALETTE.goldSoft;
      g.strokeStyle = PALETTE.coral;
      g.lineWidth = isHoverTarget ? 3.2 : 2.6;
      roundRectPath(g, slot.x, slot.y, slot.w, slot.h, 8);
      g.fill();
      g.stroke();
    } else if (isHoverTarget && !inst) {
      g.fillStyle = 'rgba(168, 216, 176, 0.45)';
      g.strokeStyle = PALETTE.mintForest;
      g.lineWidth = 2.4;
      roundRectPath(g, slot.x, slot.y, slot.w, slot.h, 8);
      g.fill();
      g.stroke();
    } else if (isHoverTarget && inst) {
      g.fillStyle = 'rgba(255, 232, 168, 0.45)';
      g.strokeStyle = PALETTE.goldDark;
      g.lineWidth = 2.4;
      roundRectPath(g, slot.x, slot.y, slot.w, slot.h, 8);
      g.fill();
      g.stroke();
    } else if (inst && state.selectedTowerSlot === slot.index && !state.drag) {
      g.fillStyle = 'rgba(255, 232, 168, 0.45)';
      g.strokeStyle = PALETTE.coral;
      g.lineWidth = 2.2;
      roundRectPath(g, slot.x, slot.y, slot.w, slot.h, 8);
      g.fill();
      g.stroke();
    } else if (inst && getHeroTowerBuffForSlot(state, slot.coveredLanes).commanded) {
      // 重甲盾卫坐镇同道号令微光框
      g.strokeStyle = 'rgba(255, 197, 61, 0.85)';
      g.lineWidth = 2;
      roundRectPath(g, slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2, 8);
      g.stroke();
    }

    if (!inst) {
      g.fillStyle = isHoverTarget
        ? PALETTE.mintForest
        : slot.coveredLanes.length === 2
          ? PALETTE.wood
          : PALETTE.slateDark;
      g.textAlign = 'center';
      const emptyLabel = isHoverTarget
        ? '放此处'
        : slot.coveredLanes.length === 2
          ? '双道位'
          : '单道位';
      fitFont(g, emptyLabel, isHoverTarget ? 10.5 : 9.5, slot.w - 6, isHoverTarget ? 'bold' : '600');
      g.fillText(emptyLabel, slot.cx, slot.cy + 1);
      continue;
    }

    if (isDragOrigin) {
      g.globalAlpha = 0.35;
    }
    const tDef = TOWERS[inst.id];
    g.save();
    g.translate(slot.cx, slot.cy - 2);
    drawCharacterSlot(g, tDef.slotKey, 46, sprites[tDef.slotKey] || null, {
      star: inst.star,
      recoil: inst.recoil,
    });
    g.restore();

    if (inst.muzzleFlash > 0) {
      drawTowerMuzzleFlash(
        g,
        inst.id,
        inst.star,
        slot.cx,
        slot.cy - 2,
        inst.fireAngle,
        inst.muzzleFlash,
      );
    }

    // 星级徽章与短名
    const badge: Rect = { x: slot.x + 4, y: slot.y + slot.h - 15, w: slot.w - 8, h: 13 };
    drawShape(g, `stars|${inst.star}`, badge, (c, b) => {
      c.fillStyle = inst.star >= 5 ? PALETTE.goldDark : inst.star >= 3 ? PALETTE.coral : PALETTE.woodDark;
      roundRectPath(c, b.x, b.y, b.w, b.h, 4);
      c.fill();
      if (inst.star >= 5) {
        c.strokeStyle = PALETTE.gold;
        c.lineWidth = 1.2;
        c.stroke();
      }
      c.fillStyle = inst.star >= 3 ? PALETTE.gold : PALETTE.creamSoft;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const stars = '★'.repeat(inst.star);
      fitFont(c, stars, 9, b.w - 2, 'bold', 7);
      c.fillText(stars, b.x + b.w * 0.5, b.y + 7);
    });

    if (state.drumTimer > 0) {
      // Rings running up the tower while the drums are beaten
      const t = (nowSec * 1.6 + slot.index * 0.13) % 1;
      g.save();
      g.globalAlpha = (1 - t) * 0.8;
      g.strokeStyle = PALETTE.coral;
      g.lineWidth = 2.4;
      g.beginPath();
      g.ellipse(slot.cx, slot.cy + 16 - t * 34, 22 - t * 6, 8 - t * 3, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    if (inst.jam && inst.jam > 0) {
      const tag: Rect = { x: slot.cx - 20, y: slot.cy - 12, w: 40, h: 19 };
      drawToyCard(g, tag, PALETTE.slateDark, PALETTE.ink, 5, 1);
      g.fillStyle = PALETTE.creamSoft;
      g.textAlign = 'center';
      fitFont(g, '震停', 11.5, 36, 'bold');
      g.fillText('震停', slot.cx, slot.cy - 2);
    }

    if (canMergeHere) {
      g.textAlign = 'center';
      g.fillStyle = PALETTE.coral;
      fitFont(g, '合升星!', 10, slot.w - 4, 'bold');
      g.fillText('合升星!', slot.cx, slot.y + 9);
    } else if (isHoverTarget) {
      g.textAlign = 'center';
      g.fillStyle = PALETTE.goldDark;
      fitFont(g, '换位', 10, slot.w - 4, 'bold');
      g.fillText('换位', slot.cx, slot.y + 9);
    }
    g.globalAlpha = 1;
  }

  // 4.8 地面残留毒滩特效（置于单位脚下）
  for (const eff of state.effects) {
    if (eff.kind === 'poison_puddle') {
      drawImpactEffectItem(g, eff);
    }
  }

  // 5. 兵营驻道卫兵（支持出帐跑步、5★统领金环与近战挥砍 2×2 序列帧）
  for (const s of state.soldiers) {
    if (s.commander) {
      g.save();
      g.strokeStyle = PALETTE.gold;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(s.x, s.y + 10, 14, 5.5, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    const soldierKey = s.elite ? 'soldier_elite' : 'soldier_guard';
    drawBarracksSoldier(
      g,
      s.x,
      s.y,
      s.elite,
      s.hp / Math.max(1, s.maxHp),
      sprites[soldierKey] || null,
      s.walkPhase,
      s.isMoving,
      s.attackAnimTimer,
      s.hurtFlash,
    );
  }

  // 6. 三路敌军与词缀角标（按兵种播放专属 2×2 四拍行走循环与攻击帧）
  for (const c of state.corpses) {
    const { slot, size } = getEnemySprite(c);
    g.save();
    g.translate(c.x, c.y);
    drawDeathDissolve(g, sprites[slot] || null, size, c.age / c.life);
    g.restore();
  }
  const offered = getOfferedEnemy(state);
  for (const e of state.enemies) {
    const { slot: slotKey, size: sz } = getEnemySprite(e);
    const pose = resolveUnitAnimPose(e.walkPhase, e.isMoving, e.attackAnimTimer, 1);
    const flyBob = e.isFlying ? Math.sin(e.wobble * 1.3) * 2.2 : 0;

    g.save();
    g.translate(e.x, e.y + pose.offsetY + flyBob);
    if (e.taunted) drawTauntFlag(g, sz, nowSec + e.wobble);
    drawCharacterSlot(g, slotKey, sz, sprites[slotKey] || null, {
      hurtFlash: e.hurtFlash,
      archetype: e.archetype,
      frameIndex: pose.frameIndex,
      swayAngle: pose.swayAngle,
    });

    // 状态圈（冰冻/眩晕/寒气层数/中毒/五行符印/物理碎甲/游侠专注准星）
    if (e.freezeTimer > 0) {
      drawIceBlock(g, sz);
    } else if (e.stunTimer > 0) {
      drawStunStars(g, -sz * 0.34, sz, nowSec);
    }
    if (e.freezeTimer <= 0 && e.chillStacks > 0) {
      g.fillStyle = PALETTE.frostJade;
      g.strokeStyle = PALETTE.slateDark;
      g.lineWidth = 1;
      for (let cs = 0; cs < Math.min(3, e.chillStacks); cs++) {
        g.beginPath();
        g.arc(-sz * 0.28 + cs * 6, sz * 0.34, 2.6, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    if (e.freezeTimer <= 0 && e.poisonStacks > 0) {
      g.fillStyle = e.poisonCorrode && e.poisonStacks >= e.poisonMaxStacks ? PALETTE.gold : PALETTE.poisonMoss;
      g.beginPath();
      g.arc(sz * 0.3, -sz * 0.25, 4, 0, Math.PI * 2);
      g.fill();
    }
    if (e.runeMarkTimer > 0) {
      // 玄雷方士五行符印小菱徽
      g.fillStyle = PALETTE.coral;
      g.strokeStyle = PALETTE.gold;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-sz * 0.3, -sz * 0.32);
      g.lineTo(-sz * 0.2, -sz * 0.22);
      g.lineTo(-sz * 0.3, -sz * 0.12);
      g.lineTo(-sz * 0.4, -sz * 0.22);
      g.closePath();
      g.fill();
      g.stroke();
    }
    if (e.physVulnTimer > 0) {
      g.fillStyle = PALETTE.coral;
      g.beginPath();
      g.arc(sz * 0.3, sz * 0.22, 2.8, 0, Math.PI * 2);
      g.fill();
    }
    if (hero.id === 'ranger' && hero.focusTargetUid === e.uid && hero.focusStacks >= 2) {
      const fr = sz * 0.44;
      g.strokeStyle = PALETTE.gold;
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, fr, 0, Math.PI * 2);
      g.stroke();
    }

    if (e === offered || isFocused(state, e)) drawFocusMark(g, state, e, sz, nowSec);

    // 血条与护盾条
    const bw = e.isBoss ? 48 : e.isElite ? 36 : 24;
    const by = -sz * 0.5 - 6;
    g.fillStyle = PALETTE.woodDark;
    g.fillRect(-bw * 0.5, by, bw, 4);
    g.fillStyle = e.isElite ? PALETTE.coral : PALETTE.hpDanger;
    g.fillRect(-bw * 0.5, by, bw * Math.max(0, e.hp / Math.max(1, e.maxHp)), 4);
    if (e.shield > 0) {
      g.fillStyle = PALETTE.frostJade;
      g.fillRect(
        -bw * 0.5,
        by - 3,
        bw * Math.max(0, Math.min(1, e.shield / Math.max(1, e.maxShield || e.maxHp))),
        2.5,
      );
    }

    // 首个词缀简标
    if (e.affixes.length > 0) {
      const af = AFFIXES[e.affixes[0]];
      drawShape(g, `affix|${af.id}`, { x: -14, y: by - 17, w: 28, h: 14 }, (c, b) => {
        c.fillStyle = af.color;
        roundRectPath(c, b.x, b.y, b.w, b.h, 4);
        c.fill();
        c.fillStyle = PALETTE.creamSoft;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitFont(c, af.shortTag, 11.5, 26, 'bold');
        c.fillText(af.shortTag, b.x + b.w * 0.5, b.y + 7.4);
      });
    }
    g.restore();
  }

  drawLoot(g, state, nowSec);

  // 7. 城门前英雄与跟随神兽
  if (!hero.inChallenge) {
    if (hero.respawnTimer > 0) {
      // 重整读秒墓碑 + 一键紧急重返按钮
      drawToyButton(
        g,
        hits,
        { x: hero.x - 44, y: hero.y - 22, w: 88, h: 40 },
        `重整 ${Math.ceil(hero.respawnTimer)}s`,
        'instant_revive_hero',
        {
          subLabel: `${adTag()}立即起身`,
          fill: PALETTE.slateDark,
          fontSize: 10.5,
        },
      );
    } else {
      // 灵兽光环淡圈
      g.save();
      g.strokeStyle = 'rgba(255, 197, 61, 0.45)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(hero.x, hero.y + 12, 26, 9, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      const activeHeroSlot =
        hero.promotion && sprites[`promo_${hero.promotion}`]
          ? `promo_${hero.promotion}`
          : heroDef.slotKey;
      const heroPose = resolveHeroAnimPose(hero, nowSec);
      g.save();
      g.translate(hero.x, hero.y);
      g.save();
      g.translate(0, heroPose.offsetY);
      drawCharacterSlot(g, activeHeroSlot, 54, sprites[activeHeroSlot] || null, {
        promotion: hero.promotion,
        hurtFlash: hero.hurtFlash,
        frameIndex: heroPose.frameIndex,
        stretch: heroPose.stretch,
        facing: hero.facing,
      });
      g.restore();
      // 英雄血条与护盾
      const hbw = 38;
      g.fillStyle = PALETTE.woodDark;
      g.fillRect(-hbw * 0.5, -32, hbw, 5);
      g.fillStyle = PALETTE.hpGreen;
      g.fillRect(-hbw * 0.5, -32, hbw * Math.max(0, hero.hp / Math.max(1, hero.maxHp)), 5);
      if (hero.shield > 0 && !isBellShown(state)) {
        drawShieldDome(g, (hero.shield / Math.max(1, hero.maxHp)) * 2.2, nowSec);
      }
      if (hero.id === 'ranger' && hero.guaranteedCrit) {
        g.fillStyle = PALETTE.gold;
        g.strokeStyle = PALETTE.ink;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(0, -45);
        g.lineTo(5, -39);
        g.lineTo(0, -33);
        g.lineTo(-5, -39);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.restore();

      const petKey = `pet_${state.petId}`;
      drawCompanionPet(
        g,
        state.petId,
        hero.x + 26,
        hero.y - 6,
        nowSec,
        sprites[petKey] || null,
        28,
      );
    }
  } else {
    // 英雄在挑战门内时，正面提示塔防独守
    const warnBanner: Rect = { x: L.W * 0.5 - 92, y: L.heroY - 12, w: 184, h: 24 };
    drawToyCard(g, warnBanner, PALETTE.goldSoft, PALETTE.coral, 7, 1);
    g.fillStyle = PALETTE.coralDark;
    g.textAlign = 'center';
    fitFont(g, '英雄试炼中 · 防御塔独守三路', 11.5, 174, 'bold');
    g.fillText('英雄试炼中 · 防御塔独守三路', L.W * 0.5, L.heroY);
  }

  // 8. 蜀道雄关城墙横梁
  drawWallScene(g, L, state.wave);
  drawWallAffairs(g, state, L, hits);

  // 9. 专属 3D 实体物品弹道、命中爆散/刀气特效、闪电链与粒子
  for (const eff of state.effects) {
    if (eff.kind !== 'poison_puddle') {
      drawImpactEffectItem(g, eff);
    }
  }
  for (const p of state.projectiles) {
    drawProjectileItem(g, p, sprites);
  }
  for (const arc of state.arcs) {
    if (arc.points.length < 2) continue;
    if (arc.branch) {
      drawSkyBolt(g, arc);
      continue;
    }
    g.save();
    g.strokeStyle = arc.color;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(arc.points[0].x, arc.points[0].y);
    for (let i = 1; i < arc.points.length; i++) {
      g.lineTo(arc.points[i].x, arc.points[i].y);
    }
    g.stroke();
    g.restore();
  }
  for (const pt of state.particles) {
    g.save();
    g.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    g.fillStyle = pt.color;
    g.beginPath();
    g.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  drawUltAir(g, state, L, nowSec);
  drawSeasonAtmosphere(g, state, L, nowSec);

  // 备战期“提前开波”战鼓按钮
  if (state.subPhase === 'prep') {
    const bonus = Math.max(4, Math.round(state.prepTimer * 2.5));
    drawToyButton(
      g,
      hits,
      L.btnEarlyWave,
      `提前开波 +${bonus}金 (${Math.ceil(state.prepTimer)}s)`,
      'early_wave',
      { fill: PALETTE.gold, textColor: PALETTE.ink, fontSize: 11, radius: 13 },
    );
  }

  // 10-11. Challenge gate and forge, or the duel arena in their place
  if (state.challenge.active) {
    renderDuelArena(g, state, L, hits, sprites, nowSec);
  } else {
    renderChallengeCabin(g, state, L, hits);
    renderForgeCabin(g, state, L, hits);
  }

  // 12. Dock: summon, order the next type, free summon (or the selling area) and ultimate
  const summonCost = getCurrentSummonCost(state);
  const { nextTower } = state;
  drawToyButton(g, hits, L.btnSummon, nextTower ? `召唤${TOWERS[nextTower].shortName}` : '召唤机关塔', 'summon_tower', {
    subLabel: `消耗 ${summonCost} 金`,
    fill: state.gold >= summonCost ? PALETTE.coral : PALETTE.slateLight,
    textColor: state.gold >= summonCost ? PALETTE.creamSoft : PALETTE.inkSoft,
    fontSize: 14,
  });

  if (draggingTower) {
    const refund = Math.max(5, Math.round(draggingTower.investedGold * getSellRefundRatio(state)));
    drawToyButton(g, hits, L.btnSell, `松手回收`, 'noop', {
      subLabel: `返还 +${refund}金`,
      fill: PALETTE.gold,
      textColor: PALETTE.ink,
      fontSize: 13,
    });
  } else {
    const orderCost = getOrderCost(state);
    const canOrder = nextTower !== null || state.gold >= orderCost;
    drawToyButton(g, hits, L.btnOrder, '指定', 'toggle_pick_panel', {
      payload: 'order',
      subLabel: nextTower ? '已选好' : `${orderCost}金`,
      fill: state.pickPanel === 'order' || nextTower ? PALETTE.goldSoft : canOrder ? PALETTE.creamSoft : PALETTE.canvas,
      textColor: canOrder ? PALETTE.ink : PALETTE.inkSoft,
      fontSize: 14,
    });

    const freeLeft = MAX_FREE_SUMMONS - state.freeSummonsUsed;
    const freeWait = state.freeSummonCooldownWaves;
    const freeReady = freeLeft > 0 && freeWait <= 0;
    drawToyButton(g, hits, L.btnFree, hasRealAds() ? '视频召唤' : '限免召唤', 'free_summon_ad', {
      subLabel: freeLeft <= 0 ? '本局用完' : freeReady ? `剩${freeLeft}次` : `再等${freeWait}波`,
      fill: PALETTE.mintForest,
      disabled: !freeReady,
      fontSize: 13,
    });
  }

  const ultReady = hero.respawnTimer <= 0 && hero.ultEnergy >= hero.ultMax;
  const ultPct = Math.floor((hero.ultEnergy / Math.max(1, hero.ultMax)) * 100);
  drawToyButton(
    g,
    hits,
    L.btnUlt,
    ultReady ? `★ ${heroDef.ultName}` : heroDef.ultName,
    'cast_ult',
    {
      subLabel: ultReady ? '能量已满 · 点击释放' : `充能 ${ultPct}%`,
      fill: ultReady ? PALETTE.gold : PALETTE.canvas,
      textColor: PALETTE.ink,
      disabled: !ultReady,
      fontSize: 13.5,
      badgeDot: ultReady,
    },
  );

  if (state.pickPanel !== 'none' && !state.guide && !draggingTower) {
    if (state.pickPanel === 'affairs') renderAffairsPanel(g, state, L, hits);
    else renderPickPanel(g, state, L, hits, sprites);
  }

  // 拖拽中的塔浮影
  if (draggingTower && state.drag) {
    const tDef = TOWERS[draggingTower.id];
    g.save();
    g.translate(state.drag.x, state.drag.y);
    drawContactShadow(g, 0, 24, 18, 6);
    drawCharacterSlot(g, tDef.slotKey, 52, sprites[tDef.slotKey] || null, {
      star: draggingTower.star,
    });
    g.restore();
  }

  // 新手引导：气泡盖住双舱，盖住的按钮不再响应
  const guideView = describeGuide(state, L);
  if (guideView) {
    const bubble = guideBubbleRect(L);
    for (let i = hits.length - 1; i >= 0; i--) {
      const r = hits[i].rect;
      if (r.y >= bubble.y && r.y + r.h <= bubble.y + bubble.h) hits.splice(i, 1);
    }
    drawGuide(g, state, L, guideView, nowSec);
    drawToyButton(g, hits, guideSkipRect(L), '跳过', 'skip_guide', {
      fill: PALETTE.canvas,
      textColor: PALETTE.ink,
      fontSize: 12.5,
    });
  }

  // 短点已建防御塔的特性精简浮卡（位于反向战场半区，绝不遮挡所选塔与底部操作坞）
  if (
    state.selectedTowerSlot !== null &&
    !state.drag &&
    state.battleModal === 'none' &&
    !guideView
  ) {
    renderTowerInfoCard(g, state, L, hits);
  }

  // 飘字置顶
  for (const d of state.damageNumbers) drawDamageNumber(g, d);
  for (const f of state.floaters) {
    g.save();
    g.globalAlpha = Math.max(0, 1 - f.age / f.life);
    g.fillStyle = f.color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitFont(g, f.text, f.size, 220, 'bold');
    if (f.outlined) {
      g.strokeStyle = PALETTE.ink;
      g.lineWidth = 3.4;
      g.lineJoin = 'round';
      g.strokeText(f.text, f.x, f.y);
    }
    g.fillText(f.text, f.x, f.y);
    g.restore();
  }
  drawCommandTip(g, state, L, nowSec);
  renderBossBar(g, state, L);
  drawWaveBanner(g, state, L, sprites);
  drawUltBanner(g, state, L, sprites);

  // 13. 局内模态弹窗（升级三选一 / 10级流派觉醒二选一 / 配方图鉴 / 词缀情报 / 暂停 / 城门复活）
  if (state.battleModal !== 'none') {
    renderBattleModal(g, state, L, hits, sprites);
  }
}

function renderTowerInfoCard(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
): void {
  const idx = state.selectedTowerSlot;
  if (idx === null) return;
  const inst = state.towers[idx];
  const slot = L.towerSlots[idx];
  if (!inst || !slot) {
    state.selectedTowerSlot = null;
    return;
  }
  const def = TOWERS[inst.id];
  const live = getTowerLiveStats(state, idx, L);
  // Perks wrap, so the card is as tall as its text
  const perkW = L.W - 44;
  const perkLine = 15;
  const perks = [
    { text: def.basePerk, active: true, color: PALETTE.ink },
    { text: def.star3Perk, active: inst.star >= 3, color: PALETTE.coralDark },
    { text: def.star5Perk, active: inst.star >= 5, color: PALETTE.coralDark },
  ].map((p) => {
    const text = `${p.active ? '✓' : '○'} ${p.text}`;
    const style = { weight: p.active ? 'bold' : 'normal', lineHeight: perkLine };
    return { ...p, text, style, lines: layoutTextBlock(g, text, perkW, style).length };
  });
  const cardH = 46 + perks.reduce((sum, p) => sum + p.lines * perkLine + 5, 0);
  // Above the tower when there is room, otherwise below it; never on the tower itself
  const above = L.battleTop + 6;
  const cardY =
    above + cardH <= slot.y - 5 ? above : Math.max(slot.y + slot.h + 6, L.heroY - cardH - 22);
  const box: Rect = { x: 12, y: cardY, w: L.W - 24, h: cardH };
  drawToyCard(g, box, PALETTE.cream, PALETTE.coral, 11, 3);

  const buffs: string[] = [];
  if (live?.commanded) buffs.push('号令↑');
  if (live?.qilinBuff) buffs.push('疾火↑');
  if (slot.coveredLanes.length === 1 && inst.id !== 'barracks') buffs.push('单道+12%');
  const typeStr = `${def.damageType === 'physical' ? '物理' : '法术'}${def.canHitAir ? '·对空' : '·对地'}`;
  const header = `${'★'.repeat(inst.star)} ${def.name}（${typeStr}）`;

  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  fitFont(g, header, 12.5, box.w - 60, 'bold');
  g.fillText(header, box.x + 10, box.y + 15);

  const statLine = live
    ? `${inst.id === 'barracks' ? '卫兵攻' : '攻击'} ${live.atk} · ${inst.id === 'barracks' ? '出兵' : '间隔'} ${live.interval.toFixed(2)}s${buffs.length > 0 ? ` · ${buffs.join(' ')}` : ''}`
    : def.roleTag;
  g.fillStyle = PALETTE.woodDark;
  fitFont(g, statLine, 10.5, box.w - 60, '600');
  g.fillText(statLine, box.x + 10, box.y + 32);

  drawToyButton(
    g,
    hits,
    { x: box.x + box.w - 46, y: box.y + 6, w: 38, h: 24 },
    '收起',
    'close_tower_info',
    { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 10.5, radius: 6 },
  );

  // The button above centers its label
  g.textAlign = 'left';
  let perkY = box.y + 52;
  for (const p of perks) {
    g.fillStyle = p.active ? p.color : PALETTE.inkSoft;
    drawTextBlock(g, p.text, box.x + 10, perkY, perkW, p.style);
    perkY += p.lines * perkLine + 5;
  }
}

function renderChallengeCabin(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
): void {
  const box = L.challengeBox;
  const ch = state.challenge;
  const boss = getDuelBoss(state);
  drawToyCard(g, box, PALETTE.creamSoft, PALETTE.wood, 10, 2);

  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(g, `挑战门 · ${boss.name}`, 11.5, box.w - 16, 'bold');
  g.fillText(`挑战门 · ${boss.name}`, box.x + 8, box.y + 15);

  const locked = state.wave < 3;
  g.fillStyle = PALETTE.inkSoft;
  const subInfo = locked
    ? '第3波解锁：单挑首领赢稀有材料'
    : ch.cooldownWaves > 0
      ? '秘境整备中，英雄先守城'
      : `胜得稀有材料×${boss.rareDrops}、${boss.rewardGold}金；凶险档奖励翻倍`;
  drawTextBlock(g, subInfo, box.x + 8, box.y + 37, box.w - 16, {
    weight: '600',
    lineHeight: 14,
    anchor: 'middle',
  });

  const r = L.btnChallengeAction;
  if (locked || ch.cooldownWaves > 0) {
    drawToyButton(g, hits, r, locked ? '第3波开启' : `冷却 ${ch.cooldownWaves} 波`, 'start_challenge', {
      disabled: true,
      fontSize: 12.5,
      radius: 7,
    });
    return;
  }
  const w = (r.w - 6) / 2;
  (['normal', 'fierce'] as const).forEach((mode, i) => {
    const ticket = getDuelTicket(state, mode);
    drawToyButton(
      g,
      hits,
      { x: r.x + i * (w + 6), y: r.y, w, h: r.h },
      `${DUEL_MODES[mode].name} ${ticket}金`,
      'start_challenge',
      {
        payload: mode,
        fill: mode === 'fierce' ? PALETTE.coralDark : PALETTE.coral,
        disabled: state.hero.respawnTimer > 0 || state.gold < ticket,
        fontSize: 12.5,
        radius: 7,
      },
    );
  });
}

function renderForgeCabin(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
): void {
  const box = L.forgeBox;
  const craftable = getCraftableEquips(state);
  drawToyCard(
    g,
    box,
    craftable.length > 0 ? PALETTE.goldSoft : PALETTE.creamSoft,
    craftable.length > 0 ? PALETTE.coral : PALETTE.wood,
    10,
    2,
  );

  const setTags: string[] = [];
  if (hasEquipSet(state, 'zhenyue')) setTags.push('镇岳套');
  if (hasEquipSet(state, 'longfeng')) setTags.push('龙凤套');

  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  const header =
    setTags.length > 0
      ? `兵符 ${state.craftedEquips.length}/${EQUIP_PAIRS.length} · ${setTags.join('/')}`
      : `兵符锻造 ${state.craftedEquips.length}/${EQUIP_PAIRS.length} ▸`;
  fitFont(g, header, 11, box.w - 14, 'bold');
  g.fillText(header, box.x + 8, box.y + 15);

  // 4 种材料实时库存条
  const matStep = (box.w - 14) / 4;
  MATERIAL_ORDER.forEach((mid, idx) => {
    const m = MATERIALS[mid];
    const mx = box.x + 8 + idx * matStep;
    g.fillStyle = m.color;
    g.textAlign = 'left';
    fitFont(g, `${m.shortName}:${state.materials[mid]}`, 10.5, matStep - 2, 'bold');
    g.fillText(`${m.shortName}:${state.materials[mid]}`, mx, box.y + 37);
  });

  // The upper half opens the window with all recipes
  hits.push({ rect: { x: box.x, y: box.y, w: box.w, h: L.btnForgeCraft.y - box.y - 2 }, action: 'open_forge_modal' });

  if (craftable.length > 0) {
    drawToyButton(g, hits, L.btnForgeCraft, '选兵符', 'open_forge_modal', {
      subLabel: '材料已齐',
      fill: PALETTE.coral,
      fontSize: 13.5,
      badgeDot: true,
      radius: 7,
    });
  } else if (canRefine(state)) {
    const cost = getRefineCost(state);
    const rich = state.gold >= cost;
    drawToyButton(g, hits, L.btnForgeCraft, '精锻塔', 'toggle_pick_panel', {
      payload: 'refine',
      subLabel: `${cost}金`,
      fill: rich ? PALETTE.gold : PALETTE.canvas,
      textColor: rich ? PALETTE.ink : PALETTE.inkSoft,
      fontSize: 13.5,
      radius: 7,
    });
  } else {
    drawToyButton(g, hits, L.btnForgeCraft, '看配方', 'open_forge_modal', {
      subLabel: '材料收集中',
      fill: PALETTE.canvas,
      textColor: PALETTE.ink,
      fontSize: 13.5,
      radius: 7,
    });
  }

  const drumCost = getDrumCost(state);
  const beating = state.drumTimer > 0;
  drawToyButton(g, hits, L.btnDrum, beating ? '强攻中' : '擂鼓', 'beat_drums', {
    subLabel: beating
      ? `${Math.ceil(state.drumTimer)}秒`
      : state.drumCd > 0
        ? `等${Math.ceil(state.drumCd)}秒`
        : `${drumCost}金`,
    fill: beating ? PALETTE.gold : state.drumCd > 0 || state.gold < drumCost ? PALETTE.canvas : PALETTE.mintForest,
    textColor: beating || state.drumCd > 0 || state.gold < drumCost ? PALETTE.ink : PALETTE.creamSoft,
    fontSize: 13.5,
    radius: 7,
  });
}

function renderBattleModal(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  // Only the window itself may react to touches while it is open
  hits.length = 0;
  g.fillStyle = 'rgba(53, 41, 30, 0.52)';
  g.fillRect(0, 0, L.W, L.H);

  // 所有局内弹窗同样置于 L.hudTop + 8 之下，避开右上胶囊
  if (state.battleModal === 'promotion') {
    const promos = HEROES[state.hero.id].promotions;
    // Both boxes get the height of the longer description, so the button never covers text
    const descW = L.W - 144;
    const descLines = Math.max(
      ...promos.map((p) => layoutTextBlock(g, p.desc, descW, { weight: '600' }).length),
    );
    const btnTop = Math.max(82, 46 + descLines * 15 + 2);
    const boxH = btnTop + 42;
    const card: Rect = { x: 16, y: L.hudTop + 34, w: L.W - 32, h: 72 + (boxH + 12) * 2 + 4 };
    drawToyCard(g, card, PALETTE.cream, PALETTE.coral, 14, 5);

    g.fillStyle = PALETTE.coralDark;
    g.textAlign = 'center';
    fitFont(g, '★ 10级流派觉醒（二选一质变） ★', 17, card.w - 24, 'bold');
    g.fillText('★ 10级流派觉醒（二选一质变） ★', L.W * 0.5, card.y + 28);
    g.fillStyle = PALETTE.inkSoft;
    fitFont(g, '选择觉醒方向并立即回满生命与大招能量', 11.5, card.w - 24, '600');
    g.fillText('选择觉醒方向并立即回满生命与大招能量', L.W * 0.5, card.y + 50);

    promos.forEach((p: { id: PromotionId; name: string; tag: string; desc: string }, idx: number) => {
      const box: Rect = { x: card.x + 14, y: card.y + 72 + idx * (boxH + 12), w: card.w - 28, h: boxH };
      drawToyCard(g, box, PALETTE.goldSoft, PALETTE.woodDark, 12, 3);

      const promoSlot = `promo_${p.id}`;
      g.save();
      g.translate(box.x + 38, box.y + 44);
      drawCharacterSlot(
        g,
        promoSlot,
        56,
        sprites[promoSlot] || sprites[HEROES[state.hero.id].slotKey] || null,
        { promotion: p.id },
      );
      g.restore();

      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      fitFont(g, `【${p.name}】 · ${p.tag}`, 14.5, box.w - 86, 'bold');
      g.fillText(`【${p.name}】 · ${p.tag}`, box.x + 72, box.y + 24);

      g.fillStyle = PALETTE.woodDark;
      drawTextBlock(g, p.desc, box.x + 72, box.y + 46, descW, { weight: '600' });

      drawToyButton(
        g,
        hits,
        { x: box.x + 12, y: box.y + btnTop, w: box.w - 24, h: 34 },
        `觉醒为 ${p.name}`,
        'pick_promotion',
        { payload: p.id, fill: PALETTE.coral, fontSize: 13, hitRect: box },
      );
    });
    return;
  }

  if (state.battleModal === 'levelup') {
    const card: Rect = { x: 14, y: L.hudTop + 16, w: L.W - 28, h: 454 };
    drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);

    g.fillStyle = PALETTE.ink;
    g.textAlign = 'center';
    fitFont(g, `英雄升至 Lv.${state.hero.level} · 选择战技强化`, 16, card.w - 24, 'bold');
    g.fillText(`英雄升至 Lv.${state.hero.level} · 选择战技强化`, L.W * 0.5, card.y + 26);

    state.currentCardChoices.forEach((cid, idx) => {
      const def = SKILL_CARDS.find((c) => c.id === cid);
      if (!def) return;
      const curStack = state.cardStacks[cid] || 0;
      const box: Rect = { x: card.x + 12, y: card.y + 50 + idx * 112, w: card.w - 24, h: 100 };
      drawToyCard(g, box, PALETTE.creamSoft, PALETTE.wood, 10, 2);

      g.fillStyle = def.accent;
      roundRectPath(g, box.x + 10, box.y + 10, 66, 18, 5);
      g.fill();
      g.fillStyle = PALETTE.creamSoft;
      g.textAlign = 'center';
      fitFont(g, def.tag, 11.5, 60, 'bold');
      g.fillText(def.tag, box.x + 43, box.y + 19.5);

      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      const stackNote = def.maxStacks < 50 ? ` (${curStack + 1}/${def.maxStacks})` : '';
      fitFont(g, `${def.name}${stackNote}`, 14, box.w - 160, 'bold');
      g.fillText(`${def.name}${stackNote}`, box.x + 84, box.y + 19);

      g.fillStyle = PALETTE.woodDark;
      drawTextBlock(g, def.desc, box.x + 12, box.y + 60, box.w - 104, {
        size: 12.5,
        lineHeight: 18,
        anchor: 'middle',
      });

      drawToyButton(
        g,
        hits,
        { x: box.x + box.w - 78, y: box.y + 32, w: 66, h: 48 },
        '选此牌',
        'pick_card',
        { payload: def.id, fill: PALETTE.coral, fontSize: 12.5, hitRect: box },
      );
    });

    // 金币刷新 & 激励视频免费刷新
    const rerollGoldCost = 14 + state.rerollCount * 6;
    drawToyButton(
      g,
      hits,
      { x: card.x + 14, y: card.y + 394, w: (card.w - 38) * 0.48, h: 44 },
      `军饷刷新 (${rerollGoldCost}金)`,
      'reroll_cards_gold',
      {
        fill: PALETTE.canvas,
        textColor: PALETTE.ink,
        disabled: state.gold < rerollGoldCost,
        fontSize: 12,
      },
    );
    drawToyButton(
      g,
      hits,
      {
        x: card.x + 24 + (card.w - 38) * 0.48,
        y: card.y + 394,
        w: (card.w - 38) * 0.52,
        h: 44,
      },
      state.rerollAdUsedThisModal ? '本轮已换过' : `${adTag()}换一批`,
      'reroll_cards_ad',
      {
        fill: PALETTE.gold,
        textColor: PALETTE.ink,
        disabled: state.rerollAdUsedThisModal,
        fontSize: 12,
      },
    );
    return;
  }

  if (state.battleModal === 'forge') {
    renderForgeWindow(g, state, L, hits);
    return;
  }

  if (state.battleModal === 'draft') {
    renderDraftWindow(g, state, L, hits, sprites);
    return;
  }

  if (state.battleModal === 'affix') {
    const card: Rect = { x: 14, y: L.hudTop + 12, w: L.W - 28, h: Math.min(492, L.safeBottom - L.hudTop - 24) };
    drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
    g.fillStyle = PALETTE.ink;
    g.textAlign = 'left';
    const heading =
      state.affixTab === 'tower'
        ? '六大机关塔特性（1★/3★/5★）'
        : state.affixTab === 'build'
          ? '本局实时构筑与战力总览'
          : '敌军七大词缀克制图鉴';
    fitFont(g, heading, 14.5, card.w - 84, 'bold');
    g.fillText(heading, card.x + 14, card.y + 24);
    drawToyButton(
      g,
      hits,
      { x: card.x + card.w - 72, y: card.y + 6, w: 62, h: 34 },
      '关闭',
      'close_battle_modal',
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 },
    );

    const tabY = card.y + 44;
    const tabGap = 6;
    const tabW = (card.w - 20 - tabGap * 2) / 3;
    const tabs: Array<{ id: 'affix' | 'tower' | 'build'; label: string }> = [
      { id: 'affix', label: '敌军词缀' },
      { id: 'tower', label: '机关塔' },
      { id: 'build', label: '当前构筑' },
    ];
    tabs.forEach((tab, idx) => {
      const active = state.affixTab === tab.id;
      drawToyButton(
        g,
        hits,
        { x: card.x + 10 + idx * (tabW + tabGap), y: tabY, w: tabW, h: 28 },
        tab.label,
        'set_affix_tab',
        {
          payload: tab.id,
          fill: active ? PALETTE.coral : PALETTE.canvas,
          textColor: active ? PALETTE.creamSoft : PALETTE.ink,
          fontSize: 11.5,
          radius: 8,
        },
      );
    });

    if (state.affixTab === 'tower') {
      renderTowerCodexList(
        g,
        state,
        { x: card.x + 10, y: tabY + 36, w: card.w - 20, h: card.h - 86 },
        hits,
        sprites,
      );
      return;
    }

    if (state.affixTab === 'build') {
      renderBuildOverview(
        g,
        state,
        { x: card.x + 10, y: tabY + 36, w: card.w - 20, h: card.h - 86 },
        sprites,
      );
      return;
    }

    const rowStep = Math.floor((card.h - 88) / 7);
    (Object.keys(AFFIXES) as AffixId[]).forEach((aid, idx) => {
      const af = AFFIXES[aid];
      const ry = tabY + 50 + idx * rowStep;
      g.fillStyle = af.color;
      roundRectPath(g, card.x + 14, ry - 10, 44, 22, 6);
      g.fill();
      g.fillStyle = PALETTE.creamSoft;
      g.textAlign = 'center';
      fitFont(g, af.name, 11.5, 40, 'bold');
      g.fillText(af.name, card.x + 36, ry + 1);

      g.fillStyle = PALETTE.ink;
      g.textAlign = 'left';
      drawTextBlock(g, af.desc, card.x + 68, ry + 1, card.w - 80, { size: 11.5, anchor: 'middle' });
    });
    return;
  }

  if (state.battleModal === 'revive') {
    const card: Rect = { x: 26, y: L.hudTop + 110, w: L.W - 52, h: 230 };
    drawToyCard(g, card, PALETTE.cream, PALETTE.coral, 14, 5);
    g.fillStyle = PALETTE.coralDark;
    g.textAlign = 'center';
    fitFont(g, '雄关告急 · 城门失守！', 18, card.w - 24, 'bold');
    g.fillText('雄关告急 · 城门失守！', L.W * 0.5, card.y + 34);

    g.fillStyle = PALETTE.ink;
    drawTextBlock(
      g,
      '紧急加固可恢复55%城门耐久，并震退眩晕全场敌军（每局仅1次）',
      L.W * 0.5,
      card.y + 76,
      card.w - 36,
      { size: 12.5, weight: '600', lineHeight: 18, anchor: 'middle' },
    );

    drawToyButton(
      g,
      hits,
      { x: card.x + 20, y: card.y + 108, w: card.w - 40, h: 48 },
      `${adTag()}紧急加固 · 继续守关`,
      'revive_gate_ad',
      { fill: PALETTE.coral, fontSize: 14 },
    );
    drawToyButton(
      g,
      hits,
      { x: card.x + 60, y: card.y + 170, w: card.w - 120, h: 44 },
      '放弃并结算功勋',
      'give_up_revive',
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 },
    );
    return;
  }

  const isPauseMenu = state.battleModal === 'pause';
  const pauseCard: Rect = {
    x: 40,
    y: L.hudTop + (isPauseMenu ? 84 : 120),
    w: L.W - 80,
    h: isPauseMenu ? 308 : 236,
  };
  drawToyCard(g, pauseCard, PALETTE.cream, PALETTE.woodDark, 14, 5);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'center';

  // Second confirmation before the current match is thrown away
  if (state.battleModal === 'confirm_restart' || state.battleModal === 'confirm_quit') {
    const restart = state.battleModal === 'confirm_restart';
    const heading = restart ? '重新开始本局？' : '撤军返回主城？';
    fitFont(g, heading, 18, pauseCard.w - 24, 'bold');
    g.fillText(heading, L.W * 0.5, pauseCard.y + 34);

    g.fillStyle = PALETTE.woodDark;
    drawTextBlock(
      g,
      `第${state.wave}波的战局将立即结束，已挣得的功勋 +${getAbandonMerit(state)} 会入账`,
      L.W * 0.5,
      pauseCard.y + 78,
      pauseCard.w - 48,
      { size: 12.5, weight: '600', lineHeight: 18, anchor: 'middle' },
    );
    drawToyButton(
      g,
      hits,
      { x: pauseCard.x + 24, y: pauseCard.y + 116, w: pauseCard.w - 48, h: 44 },
      '取消',
      'close_battle_modal',
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 14 },
    );
    drawToyButton(
      g,
      hits,
      { x: pauseCard.x + 24, y: pauseCard.y + 172, w: pauseCard.w - 48, h: 44 },
      restart ? '确认重新开始' : '确认撤军',
      state.battleModal,
      { fill: PALETTE.coral, fontSize: 14 },
    );
    return;
  }

  // 暂停菜单
  fitFont(g, '战局暂歇', 18, pauseCard.w - 24, 'bold');
  g.fillText('战局暂歇', L.W * 0.5, pauseCard.y + 34);

  drawToyButton(
    g,
    hits,
    { x: pauseCard.x + 24, y: pauseCard.y + 60, w: pauseCard.w - 48, h: 44 },
    '继续战斗',
    'close_battle_modal',
    { fill: PALETTE.coral, fontSize: 14 },
  );
  drawToyButton(
    g,
    hits,
    { x: pauseCard.x + 24, y: pauseCard.y + 116, w: pauseCard.w - 48, h: 44 },
    '重新开始本局',
    'ask_restart',
    { fill: PALETTE.gold, textColor: PALETTE.ink, fontSize: 13 },
  );
  drawToyButton(
    g,
    hits,
    { x: pauseCard.x + 24, y: pauseCard.y + 172, w: pauseCard.w - 48, h: 44 },
    '撤军返回主城',
    'ask_quit',
    { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 13 },
  );
  drawSettingSwitches(g, hits, state, {
    x: pauseCard.x + 24,
    y: pauseCard.y + 234,
    w: pauseCard.w - 48,
    h: 54,
  });
}

function renderBuildOverview(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  area: Rect,
  sprites: SpriteMap,
): void {
  const b = getHeroBuildSummary(state);
  const heroDef = HEROES[state.hero.id];
  const heroSlot =
    state.hero.promotion && sprites[`promo_${state.hero.promotion}`]
      ? `promo_${state.hero.promotion}`
      : heroDef.slotKey;

  // 1. 英雄战力摘要卡
  const heroBox: Rect = { x: area.x, y: area.y, w: area.w, h: 90 };
  drawToyCard(g, heroBox, PALETTE.creamSoft, PALETTE.wood, 10, 2);

  g.save();
  g.translate(heroBox.x + 34, heroBox.y + 46);
  drawCharacterSlot(g, heroSlot, 54, sprites[heroSlot] || null, {
    promotion: state.hero.promotion,
  });
  g.restore();

  const tx = heroBox.x + 68;
  const tw = heroBox.w - 76;
  g.textAlign = 'left';
  g.textBaseline = 'middle';

  g.fillStyle = PALETTE.ink;
  const nameLine = b.promotionName
    ? `Lv.${b.level} ${b.promotionName}（${b.heroName}）`
    : `Lv.${b.level} ${b.heroName}（10级觉醒）`;
  fitFont(g, nameLine, 13, tw, 'bold');
  g.fillText(nameLine, tx, heroBox.y + 18);

  const aps = (1 / Math.max(0.1, b.interval)).toFixed(2);
  g.fillStyle = PALETTE.woodDark;
  fitFont(g, `攻击 ${b.atk} · 攻速 ${aps}/s · 生命 ${b.hp}/${b.maxHp}`, 11, tw, '600');
  g.fillText(`攻击 ${b.atk} · 攻速 ${aps}/s · 生命 ${b.hp}/${b.maxHp}`, tx, heroBox.y + 39);

  fitFont(
    g,
    `暴击 ${Math.round(b.critRate * 100)}% (×${b.critMult.toFixed(2)}) · 阻挡 ${b.blockCap}`,
    11,
    tw,
    '600',
  );
  g.fillText(
    `暴击 ${Math.round(b.critRate * 100)}% (×${b.critMult.toFixed(2)}) · 阻挡 ${b.blockCap}`,
    tx,
    heroBox.y + 57,
  );

  g.fillStyle = PALETTE.mintForest;
  const refined = TOWER_ORDER.filter((id) => state.refineLevels[id] > 0)
    .map((id) => `${TOWERS[id].shortName.slice(0, 1)}${state.refineLevels[id]}`)
    .join(' ');
  const petTxt = `灵兽：${b.petName} Lv.${b.petLevel} [${b.petAuraName}]`;
  fitFont(g, petTxt, 10.5, tw, 'bold');
  g.fillText(petTxt, tx, heroBox.y + 75);

  // 2. 已锻造兵符与激活套装
  const eqBox: Rect = { x: area.x, y: heroBox.y + heroBox.h + 8, w: area.w, h: 66 };
  drawToyCard(g, eqBox, PALETTE.creamSoft, PALETTE.woodLight, 9, 1);

  g.fillStyle = PALETTE.ink;
  const setStr = (b.sets.length > 0 ? ` · ${b.sets.join('/')}` : '') + (refined ? ` · 精锻 ${refined}` : '');
  const forged = `已锻兵符 (${state.craftedEquips.length}/${EQUIP_PAIRS.length})${setStr}`;
  fitFont(g, forged, 11.5, eqBox.w - 16, 'bold');
  g.fillText(forged, eqBox.x + 8, eqBox.y + 15);

  if (state.craftedEquips.length === 0) {
    g.fillStyle = PALETTE.inkSoft;
    fitFont(g, '暂未锻造兵符（击败精英或进挑战门收集材料）', 10.5, eqBox.w - 16, 'normal');
    g.fillText('暂未锻造兵符（击败精英或进挑战门收集材料）', eqBox.x + 8, eqBox.y + 41);
  } else {
    const eqNames = state.craftedEquips.map((id) => EQUIPMENTS[id].name).join(' · ');
    g.fillStyle = PALETTE.coralDark;
    drawTextBlock(g, eqNames, eqBox.x + 8, eqBox.y + 42, eqBox.w - 16, {
      size: 11,
      weight: '600',
      lineHeight: 15,
      anchor: 'middle',
    });
  }

  // 3. 已叠战技强化牌（双列整洁列表）
  const cardsTop = eqBox.y + eqBox.h + 8;
  const cardsH = Math.max(88, area.y + area.h - cardsTop);
  const cardsBox: Rect = { x: area.x, y: cardsTop, w: area.w, h: cardsH };
  drawToyCard(g, cardsBox, PALETTE.creamSoft, PALETTE.woodLight, 9, 1);

  const totalStacks = b.cards.reduce((sum, c) => sum + c.stacks, 0);
  g.fillStyle = PALETTE.ink;
  g.textAlign = 'left';
  fitFont(g, `已选战技强化（${b.cards.length}种 · 共${totalStacks}层）`, 11.5, cardsBox.w - 16, 'bold');
  g.fillText(`已选战技强化（${b.cards.length}种 · 共${totalStacks}层）`, cardsBox.x + 8, cardsBox.y + 16);

  if (b.cards.length === 0) {
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = 'center';
    fitFont(g, '英雄升至 Lv.2 起解锁战技三选一构筑', 11.5, cardsBox.w - 20, '600');
    g.fillText('英雄升至 Lv.2 起解锁战技三选一构筑', cardsBox.x + cardsBox.w * 0.5, cardsBox.y + cardsBox.h * 0.56);
    return;
  }

  const cols = 2;
  const rowH = 26;
  const maxRows = Math.max(1, Math.floor((cardsBox.h - 32) / rowH));
  const maxShown = maxRows * cols;
  const shown = b.cards.slice(0, maxShown);
  const cellW = (cardsBox.w - 20) / cols;

  shown.forEach((c, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const rx = cardsBox.x + 8 + col * (cellW + 4);
    const ry = cardsBox.y + 28 + row * rowH;

    g.fillStyle = PALETTE.cream;
    g.strokeStyle = PALETTE.canvasDeep;
    g.lineWidth = 1;
    roundRectPath(g, rx, ry, cellW - 2, rowH - 4, 6);
    g.fill();
    g.stroke();

    // 彩色小标签点
    g.fillStyle = c.accent;
    roundRectPath(g, rx + 4, ry + 4, 4, rowH - 12, 2);
    g.fill();

    g.fillStyle = PALETTE.ink;
    g.textAlign = 'left';
    fitFont(g, c.name, 10.5, cellW - 44, '600');
    g.fillText(c.name, rx + 12, ry + (rowH - 4) * 0.52);

    g.fillStyle = PALETTE.coralDark;
    g.textAlign = 'right';
    fitFont(g, `×${c.stacks}`, 10.5, 28, 'bold');
    g.fillText(`×${c.stacks}`, rx + cellW - 7, ry + (rowH - 4) * 0.52);
  });

  if (b.cards.length > maxShown) {
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = 'right';
    fitFont(g, `另有 +${b.cards.length - maxShown} 项`, 10, 88, '600');
    g.fillText(`另有 +${b.cards.length - maxShown} 项`, cardsBox.x + cardsBox.w - 8, cardsBox.y + 16);
  }
}

function renderSettlementModal(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
): void {
  // Only the settlement buttons may react to touches
  hits.length = 0;
  g.fillStyle = 'rgba(53, 41, 30, 0.56)';
  g.fillRect(0, 0, L.W, L.H);

  const st = state.settlement;
  const won = state.phase === 'won';
  const adviceH = st?.advice ? 108 : 0;
  const cardH = Math.min(448 + (adviceH ? adviceH + 8 : 0), L.safeBottom - L.hudTop - 16);
  const cardY = Math.max(L.hudTop + 12, Math.round((L.hudTop + L.safeBottom - cardH) * 0.5));
  const card: Rect = { x: 20, y: cardY, w: L.W - 40, h: cardH };
  drawToyCard(g, card, PALETTE.cream, won ? PALETTE.goldDark : PALETTE.woodDark, 16, 6);

  g.fillStyle = won ? PALETTE.coralDark : PALETTE.woodDark;
  g.textAlign = 'center';
  fitFont(g, won ? '★ 蜀道大捷 · 雄关稳固 ★' : '城门失守 · 重整旗鼓', 20, card.w - 24, 'bold');
  g.fillText(won ? '★ 蜀道大捷 · 雄关稳固 ★' : '城门失守 · 重整旗鼓', L.W * 0.5, card.y + 32);

  if (st) {
    const lines = [
      st.dailyScore !== null
        ? `每日阵局：${st.wavesCleared}/15 波 · ${st.dailyScore} 分${st.dailyRecord ? '（今日新高！）' : ''}`
        : st.endless
          ? `无尽坚守波次：${st.wavesCleared} 波`
          : `通关进度：难${st.difficulty}${st.ordeals > 0 ? ` +${st.ordeals}词条` : ''} · ${st.wavesCleared}/15 波`,
      `歼灭魔军：${st.kills}   ｜   挑战门胜场：${st.challengesWon}`,
      `锻造兵符：${st.equipsCrafted} 件   ｜   获得功勋：+${st.meritEarned}${st.doubled ? ' (已双倍!)' : ''}`,
    ];
    g.fillStyle = PALETTE.ink;
    lines.forEach((ln, idx) => {
      fitFont(g, ln, 12.5, card.w - 30, idx === 2 ? 'bold' : '600');
      g.fillText(ln, L.W * 0.5, card.y + 68 + idx * 26);
    });

    // 单局战报亮点：出战流派 + 输出占比条 + 本局 MVP
    const reportBox: Rect = { x: card.x + 14, y: card.y + 144, w: card.w - 28, h: 102 };
    drawToyCard(g, reportBox, PALETTE.creamSoft, PALETTE.woodLight, 10, 1);

    const hDef = HEROES[st.heroId];
    const pDef = st.promotion ? hDef.promotions.find((p) => p.id === st.promotion) : null;
    const heroTitle = pDef ? pDef.name : hDef.name;

    const slices: Array<{ name: string; dmg: number; color: string }> = [
      { name: '英雄', dmg: st.heroDamage, color: PALETTE.coral },
    ];
    if (st.bowDamage > 0) slices.push({ name: '床弩', dmg: st.bowDamage, color: PALETTE.slateDark });
    for (const tid of TOWER_ORDER) {
      const val = st.towerDamage[tid as TowerId] || 0;
      if (val > 0) {
        slices.push({ name: TOWERS[tid].shortName, dmg: val, color: TOWERS[tid].accent });
      }
    }
    const totalDmg = slices.reduce((sum, s) => sum + s.dmg, 0);
    slices.sort((a, b) => b.dmg - a.dmg);
    const mvp = slices[0];
    const mvpPct = totalDmg > 0 ? Math.round((mvp.dmg / totalDmg) * 100) : 0;

    g.fillStyle = PALETTE.ink;
    g.textAlign = 'left';
    const refineStr = st.refineLevel > 0 ? ` · 精锻+${st.refineLevel}` : '';
    fitFont(g, `出战：Lv.${st.heroLevel} ${heroTitle}${refineStr}`, 11.5, reportBox.w - 16, 'bold');
    g.fillText(`出战：Lv.${st.heroLevel} ${heroTitle}${refineStr}`, reportBox.x + 10, reportBox.y + 18);

    g.fillStyle = PALETTE.coralDark;
    const mvpLine =
      totalDmg > 0
        ? `★ 输出MVP：${mvp.name}（${formatAmount(mvp.dmg)} · 占${mvpPct}%）`
        : '★ 输出战报：本局尚未记录有效输出';
    fitFont(g, mvpLine, 11.5, reportBox.w - 16, 'bold');
    g.fillText(mvpLine, reportBox.x + 10, reportBox.y + 38);

    // 堆叠伤害占比横条
    const bar: Rect = { x: reportBox.x + 10, y: reportBox.y + 54, w: reportBox.w - 20, h: 14 };
    g.fillStyle = PALETTE.canvasDeep;
    roundRectPath(g, bar.x, bar.y, bar.w, bar.h, 6);
    g.fill();

    if (totalDmg > 0) {
      g.save();
      roundRectPath(g, bar.x, bar.y, bar.w, bar.h, 6);
      g.clip();
      let cursorX = bar.x;
      for (const sl of slices) {
        const segW = (sl.dmg / totalDmg) * bar.w;
        if (segW < 0.8) continue;
        g.fillStyle = sl.color;
        g.fillRect(cursorX, bar.y, segW + 0.5, bar.h);
        cursorX += segW;
      }
      g.restore();

      const topLegend = slices
        .slice(0, 4)
        .map((s) => `${s.name}${Math.round((s.dmg / totalDmg) * 100)}%`)
        .join(' · ');
      g.fillStyle = PALETTE.woodDark;
      g.textAlign = 'left';
      fitFont(g, topLegend, 10.5, reportBox.w - 20, '600');
      g.fillText(topLegend, reportBox.x + 10, reportBox.y + 84);
    }

    if (st.advice) {
      const top = reportBox.y + reportBox.h + 8;
      drawDefeatAdvice(g, st.advice, { x: reportBox.x, y: top, w: reportBox.w, h: adviceH }, hits);
    }

    const btnBaseY = card.y + card.h - 152;
    if (!st.doubled && st.meritEarned > 0) {
      drawToyButton(
        g,
        hits,
        { x: card.x + 24, y: btnBaseY, w: card.w - 48, h: 44 },
        `双倍领取功勋 (+${st.meritEarned})`,
        'double_merit_ad',
        {
          subLabel: hasRealAds() ? '看视频领取' : '首发限免',
          fill: PALETTE.gold,
          textColor: PALETTE.ink,
          fontSize: 13.5,
        },
      );
    }

    drawToyButton(
      g,
      hits,
      { x: card.x + 24, y: card.y + card.h - 100, w: card.w - 48, h: 44 },
      '再来一局',
      'restart_match',
      { fill: PALETTE.coral, fontSize: 15 },
    );
    drawToyButton(
      g,
      hits,
      { x: card.x + 24, y: card.y + card.h - 48, w: card.w - 48, h: 38 },
      '返回主城养成',
      'back_to_title',
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 13 },
    );
    return;
  }

  drawToyButton(
    g,
    hits,
    { x: card.x + 24, y: card.y + card.h - 100, w: card.w - 48, h: 44 },
    '再来一局',
    'restart_match',
    { fill: PALETTE.coral, fontSize: 15 },
  );
  drawToyButton(
    g,
    hits,
    { x: card.x + 24, y: card.y + card.h - 48, w: card.w - 48, h: 38 },
    '返回主城养成',
    'back_to_title',
    { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 13 },
  );
}
