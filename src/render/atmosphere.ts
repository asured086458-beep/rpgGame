import { PALETTE } from '../config/palette';
import { TOWERS } from '../config/towers';
import { getHeroTowerBuffForSlot, isHeroOnField } from '../core/engine';
import { LayoutMetrics, pointInRect, TowerSlotGeom } from '../core/layout';
import { RuntimeState } from '../core/state';
import { getFieldThemeIndex } from './battlefield';
import { drawCharacterSlot, roundRectPath } from './characters';
import { SpriteMap } from './sprites';
import { fitFont } from './text';

const TAU = Math.PI * 2;

/** Deterministic pseudo-random helper for pure visual motion; never touches state.rng. */
function hash01(index: number, salt: number): number {
  const v = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

/** Adaptive seasonal mote budget based on live FPS to keep mobile WeChat Mini Games smooth. */
export function getSeasonParticleCount(fps: number): number {
  if (fps < 28) return 0;
  if (fps < 38) return 5;
  if (fps < 48) return 10;
  return 18;
}

/** Returns the tower slot currently hovered by a dragged tower (excluding its origin slot). */
export function findHoveredTowerSlot(state: RuntimeState, L: LayoutMetrics): TowerSlotGeom | null {
  if (!state.drag || state.drag.kind !== 'tower') return null;
  for (const slot of L.towerSlots) {
    if (slot.index === state.drag.fromSlotIndex) continue;
    if (pointInRect(state.drag.x, state.drag.y, slot, 6)) {
      return slot;
    }
  }
  return null;
}

function clipToField(g: CanvasRenderingContext2D, L: LayoutMetrics): void {
  roundRectPath(g, 6, L.battleTop, L.W - 12, L.gateY + 14 - L.battleTop, 12);
  g.clip();
}

/**
 * Draws spatial tactical cues when inspecting or dragging a tower, plus shield hero command links:
 * - Covered lane highlights (single-lane +12% vs dual-lane coverage)
 * - Exact firing range ring for ranged towers, or soldier rally points for barracks
 * - Golden curved command arcs from the shield hero to same-lane commanded towers
 */
export function drawTowerTacticalOverlay(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  nowSec: number,
): void {
  const draggingTower =
    state.drag && state.drag.kind === 'tower' ? state.towers[state.drag.fromSlotIndex] : null;
  const hoveredSlot = draggingTower ? findHoveredTowerSlot(state, L) : null;
  let focusSlot: TowerSlotGeom | null = null;
  let focusTower = draggingTower;

  if (draggingTower) {
    focusSlot = hoveredSlot || L.towerSlots[state.drag!.fromSlotIndex] || null;
  } else if (state.selectedTowerSlot !== null && !state.drag) {
    focusTower = state.towers[state.selectedTowerSlot] || null;
    focusSlot = focusTower ? L.towerSlots[state.selectedTowerSlot] || null : null;
  }

  const fieldH = Math.max(40, L.gateY - L.battleTop);

  // 1. 覆盖车道高亮 + 精确射程圈 / 兵营驻防点
  if (focusSlot && focusTower) {
    const def = TOWERS[focusTower.id];
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);

    g.save();
    clipToField(g, L);

    // 高亮所覆盖车道
    for (const laneIdx of focusSlot.coveredLanes) {
      const lx = L.laneCenters[laneIdx];
      const rw = L.laneWidth * 0.92;
      g.fillStyle = `rgba(255, 197, 61, ${(0.14 + pulse * 0.05).toFixed(3)})`;
      g.fillRect(lx - rw * 0.5, L.battleTop + 4, rw, fieldH + 4);

      g.save();
      g.strokeStyle = 'rgba(255, 107, 53, 0.42)';
      g.lineWidth = 1.4;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(lx - rw * 0.5, L.battleTop + 6);
      g.lineTo(lx - rw * 0.5, L.gateY - 2);
      g.moveTo(lx + rw * 0.5, L.battleTop + 6);
      g.lineTo(lx + rw * 0.5, L.gateY - 2);
      g.stroke();
      g.restore();

      // 车道顶部简短标注（避开备战期提前开波按钮）
      const tagY = state.subPhase === 'prep' && laneIdx === 1 ? L.battleTop + 44 : L.battleTop + 14;
      const laneTag =
        focusSlot.coveredLanes.length === 1 && focusTower.id !== 'barracks'
          ? '单道+12%'
          : focusTower.id === 'barracks'
            ? '驻防道'
            : '射界道';
      g.fillStyle = 'rgba(62, 47, 36, 0.72)';
      roundRectPath(g, lx - 24, tagY - 7, 48, 14, 5);
      g.fill();
      g.fillStyle = PALETTE.goldSoft;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitFont(g, laneTag, 9, 44, 'bold', 8);
      g.fillText(laneTag, lx, tagY + 0.5);
    }

    if (focusTower.id === 'barracks') {
      // 兵营卫兵集结落点与出兵连线
      const cov = focusSlot.coveredLanes;
      for (let k = 0; k < 2; k++) {
        const targetLane = cov[k % cov.length];
        const px = L.laneCenters[targetLane] + (k === 0 ? -6 : 6);
        const py = Math.min(L.heroY - 32, focusSlot.cy + 16 + k * 16);

        g.save();
        g.strokeStyle = PALETTE.mintForest;
        g.lineWidth = 1.8;
        g.setLineDash([4, 4]);
        g.beginPath();
        g.moveTo(focusSlot.cx, focusSlot.cy + 10);
        g.lineTo(px, py);
        g.stroke();
        g.restore();

        g.fillStyle = 'rgba(79, 138, 91, 0.28)';
        g.strokeStyle = PALETTE.mintForest;
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(px, py + 4, 13, 6.5, 0, 0, TAU);
        g.fill();
        g.stroke();
      }
    } else {
      // 远程机关塔实际锁敌射程圆环（单道 195px / 双道 182px）
      const radius = focusSlot.coveredLanes.length === 1 ? 195 : 182;
      g.fillStyle = 'rgba(255, 248, 232, 0.09)';
      g.beginPath();
      g.arc(focusSlot.cx, focusSlot.cy, radius, 0, TAU);
      g.fill();

      g.save();
      g.strokeStyle = def.accent;
      g.globalAlpha = 0.72;
      g.lineWidth = 1.8;
      g.setLineDash([7, 5]);
      g.beginPath();
      g.arc(focusSlot.cx, focusSlot.cy, radius, 0, TAU);
      g.stroke();
      g.restore();
    }

    g.restore();
  }

  // 2. 重甲盾卫「同道号令」微光连线（拖拽英雄、刚换道或选中受号令塔时显现）
  if (!isHeroOnField(state)) return;
  const heroDragging = state.drag?.kind === 'hero';
  const focusCommanded =
    !!focusSlot &&
    !!focusTower &&
    getHeroTowerBuffForSlot(state, focusSlot.coveredLanes).commanded;
  const freshSwitchAlpha =
    state.hero.laneBuffTimer > 1.4 ? clamp01((state.hero.laneBuffTimer - 1.4) / 1.6) * 0.78 : 0;
  const linkAlpha = heroDragging || focusCommanded ? 0.82 : freshSwitchAlpha;
  if (linkAlpha <= 0.03) return;

  g.save();
  clipToField(g, L);
  g.globalAlpha = linkAlpha;
  g.strokeStyle = PALETTE.gold;
  g.lineWidth = 2;
  g.setLineDash([5, 4]);
  g.lineDashOffset = -nowSec * 24;

  const hx = state.hero.x;
  const hy = state.hero.y - 10;
  for (const slot of L.towerSlots) {
    const inst = state.towers[slot.index];
    if (!inst) continue;
    if (!getHeroTowerBuffForSlot(state, slot.coveredLanes).commanded) continue;
    const midX = (hx + slot.cx) * 0.5 + (slot.cx < hx ? -14 : 14);
    const midY = (hy + slot.cy) * 0.5;
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo(midX, midY, slot.cx, slot.cy + 12);
    g.stroke();

    g.fillStyle = PALETTE.goldSoft;
    g.beginPath();
    g.arc(slot.cx, slot.cy + 12, 3.2, 0, TAU);
    g.fill();
  }
  g.restore();
}

/**
 * Renders lightweight, purely time-driven seasonal atmosphere over the battlefield:
 * - Theme 0 (Spring Valley): drifting blossom petals
 * - Theme 1 (Autumn Ridge): tumbling maple leaves
 * - Theme 2 (Snowy Pass): falling matte snowflakes
 */
export function drawSeasonAtmosphere(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  nowSec: number,
): void {
  const count = getSeasonParticleCount(state.fps);
  if (count <= 0) return;

  const theme = getFieldThemeIndex(state.wave);
  const top = L.battleTop;
  const height = Math.max(80, L.gateY + 14 - top);
  const width = L.W - 12;

  const springColors = ['#FAF6EE', '#F7C6B5', '#FFE19C'];
  const autumnColors = ['#E8743C', '#D9542B', '#F2B544'];
  const snowColors = ['#FFFFFF', '#EEF6F5', '#D6E5E5'];

  g.save();
  clipToField(g, L);

  for (let i = 0; i < count; i++) {
    const seedA = hash01(i, theme * 7 + 1);
    const seedB = hash01(i, theme * 7 + 2);
    const seedC = hash01(i, theme * 7 + 3);
    const speedY = theme === 2 ? 22 + seedA * 24 : 18 + seedA * 20;
    const driftX = theme === 2 ? 8 + seedB * 12 : 16 + seedB * 18;
    const ySpan = height + 24;
    const xSpan = width + 32;

    const rawY = (seedB * ySpan + nowSec * speedY) % ySpan;
    const sway = Math.sin(nowSec * (1.4 + seedC * 1.4) + seedA * TAU) * (theme === 2 ? 9 : 15);
    const rawX = (seedA * xSpan + nowSec * driftX + sway) % xSpan;
    const x = 6 + ((rawX + xSpan) % xSpan) - 16;
    const y = top + rawY - 12;
    const rot = nowSec * (1.1 + seedC * 1.6) + seedB * TAU;
    const size = 2.6 + seedC * 2.6;

    if (theme === 0) {
      // 春谷花瓣
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.globalAlpha = 0.48 + seedC * 0.28;
      g.fillStyle = springColors[i % springColors.length];
      g.beginPath();
      g.ellipse(0, 0, size * 1.35, size * 0.72, 0, 0, TAU);
      g.fill();
      g.restore();
    } else if (theme === 1) {
      // 秋岭枫叶
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.globalAlpha = 0.52 + seedC * 0.3;
      g.fillStyle = autumnColors[i % autumnColors.length];
      g.beginPath();
      g.moveTo(0, -size * 1.45);
      g.lineTo(size * 1.05, 0);
      g.lineTo(0, size * 1.3);
      g.lineTo(-size * 1.05, 0);
      g.closePath();
      g.fill();
      g.restore();
    } else {
      // 寒峰飞雪
      g.globalAlpha = 0.52 + seedC * 0.36;
      g.fillStyle = snowColors[i % snowColors.length];
      g.beginPath();
      g.arc(x, y, size * 0.72, 0, TAU);
      g.fill();
    }
  }

  g.restore();
}

/** Non-blocking Guofeng scroll banner for Elite/Boss/Frenzy/Season wave transitions. */
export function drawWaveBanner(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  sprites: SpriteMap,
): void {
  const banner = state.waveBanner;
  if (!banner) return;

  const t = banner.age;
  const life = Math.max(0.5, banner.life);
  const inP = easeOutCubic(t / 0.24);
  const outP = t > life - 0.3 ? clamp01((life - t) / 0.3) : 1;
  let alpha = Math.min(inP, outP);
  if (alpha <= 0.01) return;

  // 若此时正好触发大招全屏特写横幅，自动淡让避免视觉抢戏
  if (state.ultFx.some((fx) => fx.grand && fx.age < 0.95)) {
    alpha *= 0.22;
  }

  const w = Math.min(312, L.W - 44);
  const h = 50;
  const cx = L.W * 0.5;
  const y = L.battleTop + 34 - (1 - inP) * 14;
  const x = cx - w * 0.5;

  g.save();
  g.globalAlpha = alpha;

  // 柔和阴影
  g.fillStyle = 'rgba(42, 30, 22, 0.24)';
  roundRectPath(g, x + 2, y + 4, w, h, 10);
  g.fill();

  // 卷轴宣纸底板 + 强调边框
  g.fillStyle = banner.kind === 'boss' || banner.kind === 'frenzy' ? PALETTE.goldSoft : PALETTE.cream;
  g.strokeStyle = banner.accent;
  g.lineWidth = 2.4;
  roundRectPath(g, x, y, w, h, 10);
  g.fill();
  g.stroke();

  // 左右卷轴木柄
  g.fillStyle = PALETTE.woodDark;
  roundRectPath(g, x - 5, y + 4, 8, h - 8, 4);
  g.fill();
  roundRectPath(g, x + w - 3, y + 4, 8, h - 8, 4);
  g.fill();

  // 内侧彩条装饰
  g.fillStyle = banner.accent;
  g.fillRect(x + 6, y + 7, 3.5, h - 14);
  g.fillRect(x + w - 9.5, y + 7, 3.5, h - 14);

  let textLeft = x + 18;
  let textW = w - 36;
  if (banner.iconSlot) {
    const iconX = x + 32;
    const iconY = y + h * 0.5 + 1;
    g.fillStyle = PALETTE.creamSoft;
    g.strokeStyle = banner.accent;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(iconX, iconY, 18, 0, TAU);
    g.fill();
    g.stroke();

    g.save();
    g.translate(iconX, iconY + 1);
    drawCharacterSlot(g, banner.iconSlot, 32, sprites[banner.iconSlot] || null);
    g.restore();

    textLeft = x + 58;
    textW = w - 72;
  }

  g.textAlign = banner.iconSlot ? 'left' : 'center';
  g.textBaseline = 'middle';
  const anchorX = banner.iconSlot ? textLeft : cx;

  g.fillStyle = banner.kind === 'boss' || banner.kind === 'frenzy' ? PALETTE.coralDark : PALETTE.ink;
  fitFont(g, banner.title, 14.5, textW, 'bold');
  g.fillText(banner.title, anchorX, y + 18);

  g.fillStyle = PALETTE.woodDark;
  fitFont(g, banner.subtitle, 10.5, textW, '600');
  g.fillText(banner.subtitle, anchorX, y + 36);

  g.restore();
}
