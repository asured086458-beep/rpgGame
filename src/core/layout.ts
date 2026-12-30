export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TowerSlotGeom {
  row: number;
  col: number;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  coveredLanes: number[];
}

export interface LayoutMetrics {
  cssW: number;
  cssH: number;
  dpr: number;
  W: number;
  H: number;
  scale: number;
  ox: number;
  oy: number;
  safeTop: number;
  safeBottom: number;
  capTop: number;
  capBottom: number;
  capLeft: number;
  capRight: number;
  hudTop: number;
  battleTop: number;
  spawnY: number;
  gateY: number;
  heroY: number;
  laneCenters: [number, number, number];
  laneWidth: number;
  towerSlots: TowerSlotGeom[];
  btnMenu: Rect;
  btnMute: Rect;
  btnSpeed: Rect;
  btnPreview: Rect;
  btnEarlyWave: Rect;
  challengeBox: Rect;
  btnChallengeAction: Rect;
  /** While a duel runs, the arena takes the place of both cabins. */
  duelBox: Rect;
  btnDodge: Rect;
  btnRetreat: Rect;
  forgeBox: Rect;
  btnForgeCraft: Rect;
  btnDrum: Rect;
  /** On the city wall, between the gates of the middle and the right road. */
  btnAffairs: Rect;
  dockTop: number;
  btnSummon: Rect;
  btnOrder: Rect;
  btnFree: Rect;
  /** Drop area for selling a tower; covers btnOrder and btnFree during a drag. */
  btnSell: Rect;
  btnUlt: Rect;
}

declare const wx: undefined | {
  getMenuButtonBoundingClientRect?: () => {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
  getWindowInfo?: () => { safeArea?: { top: number; bottom: number } };
  getSystemInfoSync?: () => { safeArea?: { top: number; bottom: number } };
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function readSafeArea(cssW: number, cssH: number) {
  const winAny = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};
  const gameObj = (winAny.GAME as Record<string, unknown> | undefined) || {};
  const existing = (gameObj.safeArea || winAny.__wxSafeArea) as
    | {
        top?: number;
        bottom?: number;
        topHudY?: number;
        capsule?: { top: number; bottom: number; left: number; right: number; width: number; height: number };
      }
    | undefined;
  if (existing && existing.capsule) {
    return existing;
  }
  try {
    if (typeof wx !== 'undefined' && wx && typeof wx.getMenuButtonBoundingClientRect === 'function') {
      const cap = wx.getMenuButtonBoundingClientRect();
      const info =
        typeof wx.getWindowInfo === 'function'
          ? wx.getWindowInfo()
          : typeof wx.getSystemInfoSync === 'function'
            ? wx.getSystemInfoSync()
            : null;
      if (cap && cap.bottom > 0) {
        return {
          top: (info && info.safeArea && info.safeArea.top) || cap.top,
          bottom: (info && info.safeArea && info.safeArea.bottom) || cssH - 24,
          capsule: cap,
          topHudY: cap.bottom + 8,
        };
      }
    }
  } catch {
    // fallback below
  }
  const defTop = cssH > 700 ? 48 : 14;
  return {
    top: defTop,
    bottom: cssH - (cssH > 700 ? 24 : 10),
    capsule: {
      top: defTop,
      bottom: defTop + 32,
      left: cssW - 99,
      right: cssW - 12,
      width: 87,
      height: 32,
    },
    topHudY: defTop + 40,
  };
}

export function createEmptyLayout(): LayoutMetrics {
  const z: Rect = { x: 0, y: 0, w: 0, h: 0 };
  return {
    cssW: 390,
    cssH: 844,
    dpr: 1,
    W: 390,
    H: 844,
    scale: 1,
    ox: 0,
    oy: 0,
    safeTop: 48,
    safeBottom: 820,
    capTop: 51,
    capBottom: 83,
    capLeft: 291,
    capRight: 378,
    hudTop: 92,
    battleTop: 150,
    spawnY: 168,
    gateY: 562,
    heroY: 522,
    laneCenters: [89, 195, 301],
    laneWidth: 52,
    towerSlots: [],
    btnMenu: z,
    btnMute: z,
    btnSpeed: z,
    btnPreview: z,
    btnEarlyWave: z,
    challengeBox: z,
    btnChallengeAction: z,
    duelBox: z,
    btnDodge: z,
    btnRetreat: z,
    forgeBox: z,
    btnForgeCraft: z,
    btnDrum: z,
    btnAffairs: z,
    dockTop: 744,
    btnSummon: z,
    btnOrder: z,
    btnFree: z,
    btnSell: z,
    btnUlt: z,
  };
}

/** Centre of the duel boss in the arena; its damage numbers and notes rise from there. */
export function getDuelBossPos(L: LayoutMetrics): { x: number; y: number } {
  return { x: L.duelBox.x + 192, y: L.duelBox.y + 44 };
}

/** Shortest logical height that still fits the HUD, three tower rows, cabins and dock. */
const MIN_LOGICAL_H = 680;

export function computeLayoutMetrics(canvas: HTMLCanvasElement, L: LayoutMetrics): void {
  const cssW = (typeof window !== 'undefined' && window.innerWidth) || canvas.clientWidth || 390;
  const cssH = (typeof window !== 'undefined' && window.innerHeight) || canvas.clientHeight || 844;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  L.cssW = cssW;
  L.cssH = cssH;
  L.dpr = dpr;

  if (cssH >= cssW * 1.12) {
    // Fit the width; on screens too short for the layout fit the height and center instead,
    // so the bottom dock is never cropped
    L.W = 390;
    L.scale = Math.min(cssW / L.W, cssH / MIN_LOGICAL_H);
    L.H = cssH / L.scale;
    L.ox = (cssW - L.W * L.scale) * 0.5;
    L.oy = 0;
  } else {
    L.W = 390;
    L.H = 844;
    L.scale = Math.min((cssH - 12) / L.H, (cssW - 12) / L.W);
    L.ox = (cssW - L.W * L.scale) * 0.5;
    L.oy = (cssH - L.H * L.scale) * 0.5;
  }

  const raw = readSafeArea(cssW, cssH);
  const toY = (cy: number) => (cy - L.oy) / L.scale;
  const toX = (cx: number) => (cx - L.ox) / L.scale;

  L.safeTop = clamp(toY(raw.top || 48), 8, 72);
  L.safeBottom = clamp(toY(raw.bottom || cssH - 22), L.H - 42, L.H - 6);
  L.capTop = clamp(toY(raw.capsule ? raw.capsule.top : 51), 8, 72);
  L.capBottom = clamp(toY(raw.capsule ? raw.capsule.bottom : 83), 40, 108);
  L.capLeft = clamp(toX(raw.capsule ? raw.capsule.left : cssW - 99), 245, L.W - 88);
  L.capRight = clamp(toX(raw.capsule ? raw.capsule.right : cssW - 12), 320, L.W - 4);

  const rawTopHud = toY(raw.topHudY || (raw.capsule ? raw.capsule.bottom + 8 : 91));
  L.hudTop = Math.max(L.capBottom + 8, rawTopHud);

  // 左上角轻控制栏（严格限制在 x <= 276，绝不触碰右侧胶囊安全区 x >= 291）
  const topY = L.capTop + 1;
  const topH = 30;
  L.btnMenu = { x: 10, y: topY, w: 46, h: topH };
  L.btnMute = { x: 60, y: topY, w: 38, h: topH };
  L.btnSpeed = { x: 102, y: topY, w: 50, h: topH };
  L.btnPreview = { x: 156, y: topY, w: 120, h: topH };

  // 双行主 HUD 高度 54px
  L.battleTop = L.hudTop + 56;

  // 底部拇指主操作坞
  const dockH = 62;
  L.dockTop = Math.min(L.safeBottom - dockH - 4, L.H - dockH - 12);
  L.btnSummon = { x: 10, y: L.dockTop, w: 112, h: dockH };
  L.btnOrder = { x: 127, y: L.dockTop, w: 58, h: dockH };
  L.btnFree = { x: 190, y: L.dockTop, w: 74, h: dockH };
  L.btnSell = { x: 127, y: L.dockTop, w: 137, h: dockH };
  L.btnUlt = { x: 269, y: L.dockTop, w: 111, h: dockH };

  // 城门内侧双舱：左【挑战门试炼舱】 + 右【兵符锻造舱】
  const cabinH = 96;
  const cabinY = L.dockTop - cabinH - 8;
  L.challengeBox = { x: 10, y: cabinY, w: 188, h: cabinH };
  L.btnChallengeAction = { x: 18, y: cabinY + 56, w: 172, h: 32 };

  L.forgeBox = { x: 204, y: cabinY, w: 176, h: cabinH };
  L.btnForgeCraft = { x: 212, y: cabinY + 50, w: 92, h: 40 };
  L.btnDrum = { x: 309, y: cabinY + 50, w: 64, h: 40 };

  L.duelBox = { x: 10, y: cabinY, w: L.W - 20, h: cabinH };
  L.btnDodge = { x: 252, y: cabinY + 6, w: 120, h: 50 };
  L.btnRetreat = { x: 252, y: cabinY + 62, w: 120, h: 28 };

  // 城门防线与英雄换道驻守线
  L.gateY = cabinY - 22;
  L.heroY = L.gateY - 38;
  L.spawnY = L.battleTop + 20;

  // 4 列塔位 × 3 条车道 精确交错排布: 9 + 54 + 52 + 54 + 52 + 54 + 52 + 54 + 9 = 390
  const slotW = 54;
  const laneW = 52;
  const marginX = 9;
  const colLefts = [
    marginX,
    marginX + slotW + laneW,
    marginX + (slotW + laneW) * 2,
    marginX + (slotW + laneW) * 3,
  ];
  L.laneWidth = laneW;
  L.laneCenters = [
    marginX + slotW + laneW * 0.5,
    marginX + slotW * 2 + laneW * 1.5,
    marginX + slotW * 3 + laneW * 2.5,
  ];
  L.btnAffairs = { x: (L.laneCenters[1] + L.laneCenters[2]) * 0.5 - 34, y: L.gateY - 6, w: 68, h: 26 };

  // 3 行固定塔位在 spawnY 与 heroY 之间均匀分布
  const towerZoneTop = L.spawnY + 26;
  const towerZoneBottom = L.heroY - 36;
  const availH = Math.max(176, towerZoneBottom - towerZoneTop);
  const slotH = clamp(Math.floor((availH - 24) / 3), 52, 62);
  const rowGap = Math.max(8, Math.floor((availH - slotH * 3) / 2));

  const coveredByCol: number[][] = [[0], [0, 1], [1, 2], [2]];
  const slots: TowerSlotGeom[] = [];
  for (let r = 0; r < 3; r++) {
    const sy = towerZoneTop + r * (slotH + rowGap);
    for (let c = 0; c < 4; c++) {
      const sx = colLefts[c];
      slots.push({
        row: r,
        col: c,
        index: r * 4 + c,
        x: sx,
        y: sy,
        w: slotW,
        h: slotH,
        cx: sx + slotW * 0.5,
        cy: sy + slotH * 0.5,
        coveredLanes: coveredByCol[c],
      });
    }
  }
  L.towerSlots = slots;

  // Early-wave button sits on the middle spawn gate, clear of the first tower row
  L.btnEarlyWave = { x: L.W * 0.5 - 76, y: L.battleTop + 4, w: 152, h: 32 };
}

/**
 * Smallest touch area in logical px (44 real px on a 375-wide screen); smaller buttons accept
 * near misses up to it.
 */
export const MIN_TOUCH_SIZE = 46;

/**
 * Finds the pressed target. 'exact' tests the drawn rectangles, topmost first. 'near' grows
 * small rectangles to MIN_TOUCH_SIZE and picks the closest one.
 */
export function pickHitTarget<T extends { rect: Rect }>(
  targets: readonly T[],
  px: number,
  py: number,
  mode: 'exact' | 'near',
): T | null {
  if (mode === 'exact') {
    for (let i = targets.length - 1; i >= 0; i--) {
      if (pointInRect(px, py, targets[i].rect, 2)) return targets[i];
    }
    return null;
  }
  let best: T | null = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const r = t.rect;
    const dx = Math.max(r.x - px, px - r.x - r.w, 0);
    const dy = Math.max(r.y - py, py - r.y - r.h, 0);
    if (dx > Math.max(0, (MIN_TOUCH_SIZE - r.w) * 0.5)) continue;
    if (dy > Math.max(0, (MIN_TOUCH_SIZE - r.h) * 0.5)) continue;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = t;
    }
  }
  return best;
}

export function pointInRect(px: number, py: number, r: Rect, pad = 0): boolean {
  return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
}
