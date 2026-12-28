import { HEROES } from '../config/heroes';
import { PALETTE } from '../config/palette';
import { getCurrentSummonCost } from '../core/engine';
import { findMergePair, GUIDE_STEPS } from '../core/guide';
import { LayoutMetrics, Rect } from '../core/layout';
import { GuideStep, RuntimeState } from '../core/state';
import { roundRectPath } from './characters';
import { drawTextBlock, fitFont } from './text';

export interface GuideView {
  title: string;
  text: string;
  /** Areas to point at: one to tap, or two to drag between. */
  targets: Rect[];
}

const LANE_NAMES = ['左路', '中路', '右路'];

function laneRect(L: LayoutMetrics, lane: number): Rect {
  return { x: L.laneCenters[lane] - 26, y: L.heroY - 21, w: 52, h: 40 };
}

/** What the tutorial says and points at right now; null while it waits. */
export function describeGuide(state: RuntimeState, L: LayoutMetrics): GuideView | null {
  const guide = state.guide;
  if (!guide || !guide.step || state.phase !== 'playing' || state.battleModal !== 'none') return null;
  const step: GuideStep = guide.step;

  if (step === 'summon') {
    return {
      title: '召唤防御塔',
      text: `点「召唤机关塔」，先造两座塔挡住敌人（${guide.summons}/2）`,
      targets: [L.btnSummon],
    };
  }
  if (step === 'merge') {
    const pair = findMergePair(state);
    if (pair) {
      const [a, b] = pair.map((i) => L.towerSlots[i]);
      return {
        title: '合成升星',
        text: '按住一座塔，拖到另一座相同的塔上，两座合成更强的一座',
        targets: [a, b],
      };
    }
    const cost = getCurrentSummonCost(state);
    return {
      title: '合成升星',
      text:
        state.gold >= cost
          ? '两座相同的塔可以合成。再召唤一座，就能凑成一对'
          : `两座相同的塔可以合成。攒够 ${cost} 金，再召唤一座凑成一对`,
      targets: [L.btnSummon],
    };
  }
  if (step === 'lane') {
    // The step stays after the enemies died, so the text must not claim that they are coming
    const lane = LANE_NAMES[guide.lane];
    const enemyThere = state.enemies.some((e) => e.lane === guide.lane);
    return {
      title: '英雄换道',
      text: enemyThere
        ? `${lane}来了敌人！点一下「换防」，或把英雄拖过去拦住他们`
        : `敌人会分三路进攻。点一下${lane}的「换防」，或把英雄拖过去，试试换道`,
      targets: [laneRect(L, state.hero.lane), laneRect(L, guide.lane)],
    };
  }
  return {
    title: '释放大招',
    text: `打敌人会积攒能量，这次先送你满能量：点「${HEROES[state.hero.id].ultName}」`,
    targets: [L.btnUlt],
  };
}

/** The bubble covers the two cabins, which are not needed while the basics are taught. */
export function guideBubbleRect(L: LayoutMetrics): Rect {
  const top = L.challengeBox.y - 2;
  return { x: 8, y: top, w: L.W - 16, h: L.challengeBox.h + 4 };
}

export function guideSkipRect(L: LayoutMetrics): Rect {
  const b = guideBubbleRect(L);
  return { x: b.x + b.w - 66, y: b.y + 6, w: 58, h: 34 };
}

export function drawPointer(g: CanvasRenderingContext2D, x: number, y: number, pressed: boolean): void {
  g.save();
  g.translate(x, y);
  if (pressed) {
    g.strokeStyle = PALETTE.coral;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, 13, 0, Math.PI * 2);
    g.stroke();
  }
  // A pointing hand: finger, palm and cuff
  g.rotate(-0.35);
  const k = pressed ? 0.92 : 1;
  g.scale(k, k);
  g.fillStyle = PALETTE.creamSoft;
  g.strokeStyle = PALETTE.ink;
  g.lineWidth = 2;
  roundRectPath(g, -4.5, 0, 9, 22, 4.5);
  g.fill();
  g.stroke();
  roundRectPath(g, -8, 15, 21, 18, 7);
  g.fill();
  g.stroke();
  g.fillStyle = PALETTE.creamSoft;
  g.fillRect(-3.4, 12, 6.8, 8);
  g.fillStyle = PALETTE.coral;
  roundRectPath(g, -6, 31, 17, 8, 3);
  g.fill();
  g.stroke();
  g.restore();
}

/** Draws highlight, pointing hand and speech bubble. The caller adds the skip button. */
export function drawGuide(
  g: CanvasRenderingContext2D,
  state: RuntimeState,
  L: LayoutMetrics,
  view: GuideView,
  nowSec: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5);
  g.save();
  for (const r of view.targets) {
    const grow = 3 + pulse * 4;
    g.globalAlpha = 0.55 + pulse * 0.45;
    g.strokeStyle = PALETTE.coral;
    g.lineWidth = 3.5;
    roundRectPath(g, r.x - grow, r.y - grow, r.w + grow * 2, r.h + grow * 2, 12);
    g.stroke();
  }
  g.restore();

  // Bubble
  const box = guideBubbleRect(L);
  g.fillStyle = PALETTE.softShadow;
  roundRectPath(g, box.x + 2, box.y + 4, box.w, box.h, 12);
  g.fill();
  g.fillStyle = PALETTE.goldSoft;
  g.strokeStyle = PALETTE.coral;
  g.lineWidth = 2.5;
  roundRectPath(g, box.x, box.y, box.w, box.h, 12);
  g.fill();
  g.stroke();

  const stepNo = GUIDE_STEPS.indexOf(state.guide!.step!) + 1;
  g.fillStyle = PALETTE.coralDark;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const heading = `新手教学 ${stepNo}/${GUIDE_STEPS.length} · ${view.title}`;
  fitFont(g, heading, 15, box.w - 90, 'bold');
  g.fillText(heading, box.x + 14, box.y + 24);
  g.fillStyle = PALETTE.ink;
  drawTextBlock(g, view.text, box.x + 14, box.y + 66, box.w - 28, {
    size: 14,
    weight: '600',
    lineHeight: 20,
    anchor: 'middle',
  });

  // The hand taps one target or drags from the first to the second; it hides during a real drag
  if (state.drag) return;
  const center = (r: Rect) => ({ x: r.x + r.w * 0.5, y: r.y + r.h * 0.5 });
  const from = center(view.targets[0]);
  const t = (nowSec % 1.8) / 1.8;
  if (view.targets.length === 1) {
    drawPointer(g, from.x + 12, from.y + (t < 0.5 ? 0 : -5), t < 0.5);
    return;
  }
  const to = center(view.targets[1]);
  const k = Math.max(0, Math.min(1, (t - 0.2) / 0.55));
  const ease = k * k * (3 - 2 * k);
  drawPointer(g, from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease, t < 0.85);
}
