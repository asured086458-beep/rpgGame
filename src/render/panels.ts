import { EQUIP_PAIRS, EQUIP_SETS, EQUIPMENTS, MATERIAL_ORDER, MATERIALS } from '../config/equipments';
import { HEROES } from '../config/heroes';
import { PALETTE } from '../config/palette';
import { DAILY_MATCH_REWARD, getDailyKey, getDailyRecord, PETS, POOL_SIZE } from '../config/progression';
import { TOWER_ORDER, TOWERS } from '../config/towers';
import { DIFFICULTIES, DUEL_MODES, ORDEAL_MERIT, ORDEALS } from '../config/waves';
import {
  BOSS_CAST_S,
  BOSS_STRIKE_RANGE,
  DUEL_CHARGE_S,
  DUEL_DODGE_S,
  getCraftableEquips,
  getDuelBoss,
  getOrderCost,
  getRefinableTowers,
  getRefineCost,
  getSecondsToRage,
  hasEquip,
  hasRealAds,
  REFINE_BONUS,
} from '../core/engine';
import { getDuelBossPos, LayoutMetrics, Rect } from '../core/layout';
import { DAILY_DIFFICULTY, getDailyPlan, isSoundLineup } from '../core/match';
import { getFriendCanvas, hasFriendRank } from '../core/social';
import { DefeatAdvice, RuntimeState } from '../core/state';
import { EquipId, TowerId } from '../types';
import { drawCharacterSlot, resolveHeroAnimPose, roundRectPath } from './characters';
import { SpriteMap } from './sprites';
import { drawTextBlock } from './text';
import { clearHitsUnder, drawLine, drawToyButton, drawToyCard, UiActionTarget } from './widgets';

type G = CanvasRenderingContext2D;

/** What a rewarded button costs right now: watching a video, or nothing before ads are set up. */
export function adTag(): string {
  return hasRealAds() ? '看视频' : '限免';
}

function drawTower(g: G, sprites: SpriteMap, id: TowerId, x: number, y: number, size: number, star = 1): void {
  const { slotKey } = TOWERS[id];
  g.save();
  g.translate(x, y);
  drawCharacterSlot(g, slotKey, size, sprites[slotKey] || null, { star });
  g.restore();
}

function towerKind(id: TowerId): string {
  const def = TOWERS[id];
  if (id === 'barracks') return '出兵挡路';
  return `${def.damageType === 'physical' ? '物理' : '法术'} · ${def.canHitAir ? '可对空' : '仅对地'}`;
}

function drawBar(g: G, r: Rect, ratio: number, color: string): void {
  g.fillStyle = PALETTE.woodDark;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = color;
  g.fillRect(r.x + 1, r.y + 1, (r.w - 2) * Math.max(0, Math.min(1, ratio)), r.h - 2);
}

/** Choice of the four tower types before a match. */
export function renderDraftWindow(
  g: G,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  const card: Rect = { x: 12, y: L.hudTop + 8, w: L.W - 24, h: 468 };
  drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
  const { towerPool } = state;
  drawLine(g, `布阵：选 ${POOL_SIZE} 种塔出战（${towerPool.length}/${POOL_SIZE}）`, L.W * 0.5, card.y + 24, card.w - 24, 17, PALETTE.ink, 'center');
  drawLine(g, '本局只会召唤到这几种塔，种类越少越容易合成高星', L.W * 0.5, card.y + 47, card.w - 24, 12, PALETTE.inkSoft, 'center', '600');

  const w = (card.w - 28) / 2;
  const h = 92;
  TOWER_ORDER.forEach((id, i) => {
    const picked = towerPool.includes(id);
    const box: Rect = {
      x: card.x + 10 + (i % 2) * (w + 8),
      y: card.y + 64 + Math.floor(i / 2) * (h + 8),
      w,
      h,
    };
    drawToyCard(g, box, picked ? PALETTE.goldSoft : PALETTE.creamSoft, picked ? PALETTE.coral : PALETTE.wood, 10, 2);
    drawTower(g, sprites, id, box.x + 30, box.y + 34, 46);
    const x = box.x + 58;
    drawLine(g, TOWERS[id].shortName, x, box.y + 20, w - 90, 15, PALETTE.ink);
    drawLine(g, towerKind(id), x, box.y + 41, w - 64, 12, PALETTE.woodDark, 'left', '600');
    g.fillStyle = PALETTE.inkSoft;
    g.textAlign = 'center';
    drawTextBlock(g, TOWERS[id].roleTag, box.x + box.w * 0.5, box.y + 73, w - 14, {
      size: 12,
      weight: '600',
      anchor: 'middle',
    });
    if (picked) drawLine(g, '✓', box.x + box.w - 10, box.y + 19, 20, 17, PALETTE.coralDark, 'right');
    hits.push({ rect: box, action: 'toggle_pick', payload: id });
  });

  const full = towerPool.length === POOL_SIZE;
  const sound = isSoundLineup(towerPool);
  g.fillStyle = full && !sound ? PALETTE.coralDark : PALETTE.woodDark;
  g.textAlign = 'center';
  drawTextBlock(
    g,
    !full
      ? `再选 ${POOL_SIZE - towerPool.length} 种；点已选中的塔可以取消`
      : sound
        ? '阵容齐备：物理、法术和对空都有'
        : '阵容有缺口：最好同时带物理塔、法术塔和对空塔',
    L.W * 0.5,
    card.y + 382,
    card.w - 28,
    { size: 12.5, weight: 'bold', anchor: 'middle' },
  );
  drawToyButton(g, hits, { x: card.x + 24, y: card.y + 404, w: card.w - 48, h: 50 }, '整军出发', 'confirm_draft', {
    fill: PALETTE.coral,
    fontSize: 17,
    disabled: !full,
    radius: 12,
  });
}

/** Area of the arena window below its tabs. */
function arenaArea(L: LayoutMetrics): Rect {
  const y = L.hudTop + 90;
  return { x: 24, y, w: L.W - 48, h: L.safeBottom - 20 - y };
}

/** Where the friend ranking is painted; its size also sets the size of the shared canvas. */
export function friendRankRect(L: LayoutMetrics): Rect {
  const a = arenaArea(L);
  return { x: a.x + 8, y: a.y + 62, w: a.w - 16, h: a.h - 76 };
}

export function renderArena(
  g: G,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  const area = arenaArea(L);
  const tabs: Array<{ id: RuntimeState['arenaTab']; label: string }> = [
    { id: 'daily', label: '每日阵局' },
    { id: 'ordeal', label: '天劫词条' },
    { id: 'rank', label: '好友榜' },
  ];
  const tabW = (area.w - 12) / 3;
  tabs.forEach((tab, i) => {
    const active = state.arenaTab === tab.id;
    drawToyButton(g, hits, { x: area.x + i * (tabW + 6), y: area.y - 38, w: tabW, h: 30 }, tab.label, 'set_arena_tab', {
      payload: tab.id,
      fill: active ? PALETTE.coral : PALETTE.canvas,
      textColor: active ? PALETTE.creamSoft : PALETTE.ink,
      fontSize: 13,
      radius: 8,
    });
  });
  if (state.arenaTab === 'ordeal') renderOrdeals(g, state, area, hits);
  else if (state.arenaTab === 'rank') renderRank(g, state, L, area);
  else renderDailyPlan(g, state, area, hits, sprites);
}

function renderDailyPlan(g: G, state: RuntimeState, area: Rect, hits: UiActionTarget[], sprites: SpriteMap): void {
  const plan = getDailyPlan();
  const record = getDailyRecord(state.save);
  const hero = HEROES[plan.heroId];
  const cx = area.x + area.w * 0.5;

  const top: Rect = { x: area.x, y: area.y, w: area.w, h: 92 };
  drawToyCard(g, top, PALETTE.creamSoft, PALETTE.wood, 10, 2);
  g.save();
  g.translate(top.x + 44, top.y + 48);
  drawCharacterSlot(g, hero.slotKey, 68, sprites[hero.slotKey] || null);
  g.restore();
  const tx = top.x + 88;
  const tw = top.w - 98;
  drawLine(g, `今日阵局 · ${DIFFICULTIES[DAILY_DIFFICULTY - 1].name.split('·')[0]}强度`, tx, top.y + 20, tw, 15, PALETTE.ink);
  drawLine(g, `主将 ${hero.name} · 灵兽 ${PETS[plan.petId].name}`, tx, top.y + 44, tw, 12.5, PALETTE.woodDark);
  drawLine(
    g,
    record.plays > 0 ? `今日最佳 ${record.best} 分（已打 ${record.plays} 次）` : `今日首次打完奖励 +${DAILY_MATCH_REWARD} 功勋`,
    tx,
    top.y + 68,
    tw,
    12.5,
    PALETTE.coralDark,
  );

  const mid: Rect = { x: area.x, y: top.y + top.h + 10, w: area.w, h: 98 };
  drawToyCard(g, mid, PALETTE.creamSoft, PALETTE.wood, 10, 2);
  const step = mid.w / plan.pool.length;
  plan.pool.forEach((id, i) => {
    const x = mid.x + step * (i + 0.5);
    drawTower(g, sprites, id, x, mid.y + 40, 50);
    drawLine(g, TOWERS[id].shortName, x, mid.y + 80, step - 6, 13, PALETTE.ink, 'center');
  });

  const low: Rect = { x: area.x, y: mid.y + mid.h + 10, w: area.w, h: 74 };
  drawToyCard(g, low, PALETTE.coralSoft, PALETTE.coral, 10, 2);
  plan.ordeals.forEach((id, i) => {
    const o = ORDEALS.find((d) => d.id === id)!;
    drawLine(g, `【${o.name}】${o.desc}`, low.x + 14, low.y + 24 + i * 26, low.w - 28, 13.5, PALETTE.ink);
  });

  g.fillStyle = PALETTE.inkSoft;
  g.textAlign = 'center';
  drawTextBlock(
    g,
    '所有人今天的主将、塔和敌人都一样。天赋、灵兽等级和图鉴加成不生效，也不能复活；可以反复挑战，只记最高分。',
    cx,
    low.y + low.h + 40,
    area.w - 20,
    { size: 12.5, weight: '600', lineHeight: 18, anchor: 'middle' },
  );
  drawToyButton(
    g,
    hits,
    { x: area.x + 20, y: low.y + low.h + 80, w: area.w - 40, h: 52 },
    record.plays > 0 ? '再战今日阵局' : '开始今日阵局',
    'start_daily',
    { fill: PALETTE.coral, fontSize: 17, radius: 12 },
  );
}

function renderOrdeals(g: G, state: RuntimeState, area: Rect, hits: UiActionTarget[]): void {
  const { save } = state;
  const open = save.hardestCleared;
  const cx = area.x + area.w * 0.5;
  g.fillStyle = open ? PALETTE.woodDark : PALETTE.coralDark;
  g.textAlign = 'center';
  drawTextBlock(
    g,
    open
      ? `只在难5生效，每条让功勋 +${Math.round(ORDEAL_MERIT * 100)}%。最多带 ${save.bestOrdeals} 条通关过`
      : '通关难5之后开启：给难5叠加词条，换取更多功勋',
    cx,
    area.y + 16,
    area.w - 16,
    { size: 12.5, weight: 'bold', lineHeight: 17, anchor: 'middle' },
  );
  const step = Math.min(62, Math.floor((area.h - 84) / ORDEALS.length));
  ORDEALS.forEach((o, i) => {
    const on = open && save.ordeals.includes(o.id);
    const box: Rect = { x: area.x, y: area.y + 40 + i * step, w: area.w, h: step - 8 };
    drawToyCard(g, box, on ? PALETTE.coralSoft : PALETTE.creamSoft, on ? PALETTE.coral : PALETTE.wood, 10, 1);
    const midY = box.y + box.h * 0.5;
    drawLine(g, o.name, box.x + 14, midY - 10, box.w - 112, 14, PALETTE.ink);
    drawLine(g, o.desc, box.x + 14, midY + 11, box.w - 112, 12.5, PALETTE.woodDark, 'left', '600');
    drawToyButton(g, hits, { x: box.x + box.w - 88, y: midY - 17, w: 78, h: 34 }, !open ? '未开启' : on ? '✓ 已加' : '加上', 'toggle_ordeal', {
      payload: o.id,
      fill: on ? PALETTE.coral : PALETTE.canvas,
      textColor: on ? PALETTE.creamSoft : PALETTE.ink,
      fontSize: 13,
      disabled: !open,
      hitRect: box,
    });
  });
  const n = open ? save.ordeals.length : 0;
  drawLine(
    g,
    n > 0 ? `已加 ${n} 条：难5功勋 +${Math.round(n * ORDEAL_MERIT * 100)}%` : '当前没有加词条',
    cx,
    area.y + 40 + ORDEALS.length * step + 14,
    area.w - 16,
    13.5,
    PALETTE.coralDark,
    'center',
  );
}

function renderRank(g: G, state: RuntimeState, L: LayoutMetrics, area: Rect): void {
  const record = getDailyRecord(state.save);
  const cx = area.x + area.w * 0.5;
  drawToyCard(g, area, PALETTE.creamSoft, PALETTE.wood, 10, 2);
  drawLine(g, `每日阵局 · ${getDailyKey()}`, cx, area.y + 20, area.w - 20, 14, PALETTE.ink, 'center');
  drawLine(
    g,
    record.plays > 0 ? `我的今日最佳：${record.best} 分` : '今天还没有成绩',
    cx,
    area.y + 43,
    area.w - 20,
    13,
    PALETTE.coralDark,
    'center',
  );
  const r = friendRankRect(L);
  const shared = hasFriendRank() ? getFriendCanvas() : null;
  if (shared && shared.width > 0) {
    g.drawImage(shared, r.x, r.y, r.w, r.h);
    return;
  }
  g.fillStyle = PALETTE.inkSoft;
  g.textAlign = 'center';
  drawTextBlock(g, '好友榜需要在微信小游戏里查看。这里只保存你自己的成绩。', cx, r.y + r.h * 0.4, r.w - 40, {
    size: 13,
    weight: '600',
    lineHeight: 20,
    anchor: 'middle',
  });
}

/** Row of towers above the dock, to order the next summon or to refine one type. */
export function renderPickPanel(
  g: G,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
): void {
  const order = state.pickPanel === 'order';
  // The duel arena has to stay in sight, so the panel moves above it
  const y = state.challenge.active ? L.duelBox.y - 106 : L.challengeBox.y - 6;
  const box: Rect = { x: 8, y, w: L.W - 16, h: 102 };
  clearHitsUnder(hits, box);
  drawToyCard(g, box, PALETTE.cream, PALETTE.coral, 11, 3);

  const cost = order ? getOrderCost(state) : getRefineCost(state);
  const swap = order && state.nextTower !== null;
  const title = order
    ? swap
      ? '改换下一座塔（免费）'
      : `指定下一座塔（${cost}金）`
    : `精锻一种塔，伤害 +${Math.round(REFINE_BONUS * 100)}%（${cost}金）`;
  drawLine(g, title, box.x + 12, box.y + 17, box.w - 84, 13, PALETTE.ink);
  drawToyButton(g, hits, { x: box.x + box.w - 62, y: box.y + 5, w: 54, h: 24 }, '收起', 'toggle_pick_panel', {
    payload: state.pickPanel,
    fill: PALETTE.canvas,
    textColor: PALETTE.ink,
    fontSize: 12,
    radius: 6,
    hitRect: { x: box.x + box.w - 70, y: box.y, w: 70, h: 33 },
  });

  const ids = order ? state.towerPool : getRefinableTowers(state);
  const w = (box.w - 16 - 6 * (POOL_SIZE - 1)) / POOL_SIZE;
  const affordable = swap || state.gold >= cost;
  ids.forEach((id, i) => {
    const tile: Rect = { x: box.x + 8 + i * (w + 6), y: box.y + 34, w, h: 60 };
    const chosen = order && state.nextTower === id;
    drawToyCard(g, tile, chosen ? PALETTE.goldSoft : PALETTE.creamSoft, chosen ? PALETTE.coral : PALETTE.wood, 8, 1);
    g.save();
    if (!affordable) g.globalAlpha = 0.5;
    drawTower(g, sprites, id, tile.x + 21, tile.y + 29, 34);
    g.restore();
    const level = state.refineLevels[id];
    const count = state.towers.filter((t) => t && t.id === id).length;
    drawLine(g, TOWERS[id].shortName, tile.x + 41, tile.y + 21, w - 44, 13, PALETTE.ink);
    drawLine(g, order ? `场上${count}` : `${level}级`, tile.x + 41, tile.y + 41, w - 44, 12, PALETTE.woodDark, 'left', '600');
    hits.push({ rect: tile, action: order ? 'order_tower' : 'refine_tower', payload: id });
  });
}

const TRIAL_BOSS_SLOTS = ['boss_trial', 'boss_qiongqi', 'boss_taotie', 'boss_hundun'];

/** The duel, in place of both cabins: life bars, the charge to dodge and two buttons. */
export function renderDuelArena(
  g: G,
  state: RuntimeState,
  L: LayoutMetrics,
  hits: UiActionTarget[],
  sprites: SpriteMap,
  nowSec: number,
): void {
  const box = L.duelBox;
  const { challenge: ch, hero } = state;
  const danger = ch.frontlineDanger;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 11);
  drawToyCard(g, box, PALETTE.goldSoft, danger ? PALETTE.hpDanger : PALETTE.coral, 10, 2);
  if (danger) {
    g.save();
    g.strokeStyle = PALETTE.hpDanger;
    g.globalAlpha = 0.4 + pulse * 0.6;
    g.lineWidth = 3;
    roundRectPath(g, box.x - 1, box.y - 1, box.w + 2, box.h + 2, 11);
    g.stroke();
    g.restore();
  }

  const left = box.x + 10;
  const w = 226;
  const boss = getDuelBoss(state);
  drawLine(
    g,
    `${DUEL_MODES[ch.mode].name} · ${boss.name}`,
    left,
    box.y + 13,
    w - 46,
    12.5,
    danger ? PALETTE.hpDanger : PALETTE.coralDark,
  );
  drawLine(g, `${Math.ceil(ch.timer)}秒`, left + w, box.y + 13, 42, 12.5, PALETTE.ink, 'right');
  drawBar(g, { x: left, y: box.y + 23, w: w * 0.5 - 5, h: 7 }, hero.hp / Math.max(1, hero.maxHp), PALETTE.hpGreen);
  drawBar(g, { x: left + w * 0.5 + 5, y: box.y + 23, w: w * 0.5 - 5, h: 7 }, ch.bossHp / Math.max(1, ch.bossMaxHp), PALETTE.coral);

  // The opponent always stands on the right; it leans in while charging, and a dodge steps back
  const promoSlot = `promo_${hero.promotion}`;
  const heroSlot = hero.promotion && sprites[promoSlot] ? promoSlot : HEROES[hero.id].slotKey;
  const pose = resolveHeroAnimPose(hero, nowSec);
  const at = getDuelBossPos(L);
  const charging = ch.charge > 0;
  const progress = charging ? 1 - ch.charge / DUEL_CHARGE_S : 0;
  g.save();
  g.translate(box.x + 54 - pose.offsetY * 1.6 - (ch.dodgeTimer > 0 ? 16 : 0), at.y + 10);
  if (ch.dodgeTimer > 0) g.globalAlpha = 0.6;
  drawCharacterSlot(g, heroSlot, 40, sprites[heroSlot] || null, {
    promotion: hero.promotion,
    frameIndex: pose.frameIndex,
    stretch: pose.stretch,
  });
  g.restore();
  const bossSlot = TRIAL_BOSS_SLOTS[Math.min(TRIAL_BOSS_SLOTS.length - 1, ch.tierIndex)];
  g.save();
  g.translate(at.x - progress * 14 + (charging ? Math.sin(nowSec * 40) * progress * 1.6 : 0), at.y + 10);
  if (ch.exposed > 0) g.rotate(0.22);
  drawCharacterSlot(g, bossSlot, 44 * (1 + progress * 0.14), sprites[bossSlot] || null, { hurtFlash: ch.bossHurtFlash });
  g.restore();

  // Charge bar; pressing dodge while the marker is in the green part avoids the hit
  const bar: Rect = { x: left, y: box.y + 79, w, h: 10 };
  g.fillStyle = PALETTE.woodDark;
  roundRectPath(g, bar.x, bar.y, bar.w, bar.h, 5);
  g.fill();
  const zone = (DUEL_DODGE_S / DUEL_CHARGE_S) * (bar.w - 4);
  g.fillStyle = PALETTE.mintForest;
  g.fillRect(bar.x + bar.w - 2 - zone, bar.y + 2, zone, bar.h - 4);
  if (charging) {
    g.fillStyle = PALETTE.coral;
    g.fillRect(bar.x + 2 + progress * (bar.w - 4) - 3, bar.y - 3, 6, bar.h + 6);
  }

  const now = charging && ch.charge <= DUEL_DODGE_S;
  const ready = ch.dodgeCd <= 0;
  drawToyButton(g, hits, L.btnDodge, ch.exposed > 0 ? '破绽！猛攻' : now ? '快闪避！' : '闪避', 'dodge_duel', {
    subLabel: ch.exposed > 0 ? '受到伤害 +50%' : charging ? '滑块进绿区时点' : '等首领蓄力',
    fill: now && ready ? (pulse > 0.4 ? PALETTE.coral : PALETTE.coralDark) : ch.exposed > 0 ? PALETTE.gold : PALETTE.canvas,
    textColor: now && ready ? PALETTE.creamSoft : PALETTE.ink,
    fontSize: 16,
  });
  drawToyButton(g, hits, L.btnRetreat, danger ? '正面告急！撤回' : '撤回守城', 'retreat_challenge', {
    fill: danger ? PALETTE.hpDanger : PALETTE.wood,
    fontSize: 12.5,
    radius: 7,
  });
}

/** Life, phases and rage clock of the final boss, on top of the field. */
export function renderBossBar(g: G, state: RuntimeState, L: LayoutMetrics): void {
  const boss = state.enemies.find((e) => e.boss);
  if (!boss?.boss) return;
  const box: Rect = { x: L.W * 0.5 - 118, y: L.battleTop + 3, w: 236, h: 34 };
  const { phase, lock, cast } = boss.boss;
  if (cast > 0) {
    // The hint stands here because numbers and towers would cover it on the field
    drawToyCard(g, box, PALETTE.coralDark, PALETTE.ink, 9, 2);
    drawLine(g, '裂地蓄力！放大招打断它', box.x + box.w * 0.5, box.y + 11, box.w - 18, 14, PALETTE.creamSoft, 'center');
  } else {
    drawToyCard(g, box, PALETTE.creamSoft, PALETTE.coral, 9, 2);
    const rage = Math.ceil(getSecondsToRage(state));
    const note = lock > 0 ? '变身中，打不动' : rage > 0 ? `${rage}秒后狂暴` : '已狂暴';
    drawLine(g, `九幽魔尊 · 第${phase}段`, box.x + 9, box.y + 11, 116, 12, PALETTE.coralDark);
    drawLine(g, note, box.x + box.w - 9, box.y + 11, 96, 12, rage <= 15 ? PALETTE.hpDanger : PALETTE.woodDark, 'right');
  }
  const bar: Rect = { x: box.x + 8, y: box.y + 21, w: box.w - 16, h: 8 };
  drawBar(g, bar, boss.hp / Math.max(1, boss.maxHp), lock > 0 ? PALETTE.slateDark : PALETTE.coral);
  if (boss.shield > 0) {
    g.fillStyle = PALETTE.frostJade;
    g.fillRect(bar.x, bar.y - 2, bar.w * Math.min(1, boss.shield / Math.max(1, boss.maxShield || boss.maxHp)), 2);
  }
  g.fillStyle = PALETTE.gold;
  for (const at of [1 / 3, 2 / 3]) g.fillRect(bar.x + bar.w * at - 1, bar.y - 1, 2, bar.h + 2);
}

/** Red circle of the ground strike, filling up until it lands. */
export function drawBossStrike(g: G, state: RuntimeState, L: LayoutMetrics): void {
  const boss = state.enemies.find((e) => e.boss && e.boss.cast > 0);
  if (!boss?.boss) return;
  const t = 1 - boss.boss.cast / BOSS_CAST_S;
  g.save();
  g.beginPath();
  g.rect(0, L.battleTop, L.W, L.gateY - L.battleTop + 20);
  g.clip();
  g.fillStyle = PALETTE.coral;
  g.strokeStyle = PALETTE.hpDanger;
  g.lineWidth = 3;
  g.globalAlpha = 0.16;
  g.beginPath();
  g.arc(boss.x, boss.y, BOSS_STRIKE_RANGE, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.24;
  g.beginPath();
  g.arc(boss.x, boss.y, BOSS_STRIKE_RANGE * t, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.85;
  g.beginPath();
  g.arc(boss.x, boss.y, BOSS_STRIKE_RANGE, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** Talismans in pairs: forging one closes its rival for the rest of the match. */
export function renderForgeWindow(g: G, state: RuntimeState, L: LayoutMetrics, hits: UiActionTarget[]): void {
  const card: Rect = { x: 12, y: L.hudTop + 8, w: L.W - 24, h: Math.min(548, L.safeBottom - L.hudTop - 22) };
  drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
  drawLine(g, '兵符锻造 · 每组二选一', card.x + 14, card.y + 23, card.w - 94, 16, PALETTE.ink);
  drawToyButton(g, hits, { x: card.x + card.w - 72, y: card.y + 6, w: 62, h: 34 }, '返回', 'close_battle_modal', {
    fill: PALETTE.canvas,
    textColor: PALETTE.ink,
    fontSize: 13,
  });
  const matText = MATERIAL_ORDER.map((m) => `${MATERIALS[m].name} ${state.materials[m]}`).join('   ');
  drawLine(g, matText, card.x + 14, card.y + 54, card.w - 28, 13, PALETTE.woodDark);

  const setAreaH = 72;
  const step = Math.min(142, Math.floor((card.h - 68 - setAreaH) / EQUIP_PAIRS.length));
  const w = (card.w - 44) / 2;
  const craftable = getCraftableEquips(state);
  EQUIP_PAIRS.forEach((pair, row) => {
    const y = card.y + 68 + row * step;
    const h = step - 10;
    const taken = pair.find((id) => hasEquip(state, id));
    pair.forEach((id, col) => {
      const box: Rect = { x: card.x + 10 + col * (w + 24), y, w, h };
      drawTalisman(g, state, hits, box, id, craftable.includes(id), taken !== undefined && taken !== id);
    });
    drawLine(g, '或', card.x + card.w * 0.5, y + h * 0.5, 20, 14, PALETTE.coralDark, 'center');
  });

  g.fillStyle = PALETTE.coralDark;
  g.textAlign = 'left';
  let y = card.y + 68 + EQUIP_PAIRS.length * step + 8;
  for (const set of [EQUIP_SETS.zhenyue, EQUIP_SETS.longfeng]) {
    const text = `${set.name.slice(0, 2)}套（${set.pieces.map((id) => EQUIPMENTS[id].name).join('+')}）：${set.bonusDesc}`;
    y += drawTextBlock(g, text, card.x + 14, y, card.w - 28, { size: 11.5, weight: '600', lineHeight: 14 }) * 14 + 3;
  }
}

function drawTalisman(
  g: G,
  state: RuntimeState,
  hits: UiActionTarget[],
  box: Rect,
  id: EquipId,
  canMake: boolean,
  closed: boolean,
): void {
  const eq = EQUIPMENTS[id];
  const owned = hasEquip(state, id);
  const fill = owned ? PALETTE.mintLight : canMake ? PALETTE.goldSoft : closed ? PALETTE.canvas : PALETTE.creamSoft;
  drawToyCard(g, box, fill, canMake ? PALETTE.coral : PALETTE.wood, 9, 1);
  const color = closed ? PALETTE.inkSoft : PALETTE.ink;
  const x = box.x + 10;
  const w = box.w - 20;
  drawLine(g, eq.name, x, box.y + 15, w, 14, color);
  const recipe = MATERIAL_ORDER.filter((m) => eq.recipe[m])
    .map((m) => `${MATERIALS[m].name}×${eq.recipe[m]}`)
    .join(' ');
  drawLine(g, recipe, x, box.y + 33, w, 12, closed ? PALETTE.inkSoft : PALETTE.woodDark, 'left', '600');
  g.fillStyle = color;
  g.textAlign = 'left';
  drawTextBlock(g, eq.desc, x, box.y + 51, w, { size: 11.5, weight: '600', lineHeight: 14 });
  drawToyButton(
    g,
    hits,
    { x, y: box.y + box.h - 33, w, h: 27 },
    owned ? '已激活' : closed ? '已选另一件' : canMake ? '合成' : '材料不够',
    'craft_equip',
    {
      payload: id,
      fill: PALETTE.coral,
      disabled: owned || !canMake,
      fontSize: 13,
      radius: 7,
      hitRect: box,
    },
  );
}

/** Reason of the defeat and what to do about it, inside the settlement window. */
export function drawDefeatAdvice(g: G, advice: DefeatAdvice, box: Rect, hits: UiActionTarget[]): void {
  drawToyCard(g, box, PALETTE.coralSoft, PALETTE.coral, 10, 1);
  drawLine(g, `败因：${advice.reason}`, box.x + 12, box.y + 16, box.w - 24, 13.5, PALETTE.ink);
  g.fillStyle = PALETTE.woodDark;
  g.textAlign = 'left';
  drawTextBlock(g, advice.tip, box.x + 12, box.y + 35, box.w - 24, { size: 12, weight: '600', lineHeight: 15 });
  drawToyButton(g, hits, { x: box.x + 12, y: box.y + box.h - 36, w: box.w - 24, h: 30 }, advice.jumpLabel, 'back_to_title', {
    payload: advice.jump,
    fill: PALETTE.mintForest,
    fontSize: 13,
    radius: 7,
  });
}
