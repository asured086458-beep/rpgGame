import { sfx } from './audio/sfx';
import { HEROES } from './config/heroes';
import { persistSaveData, PETS, TALENTS } from './config/progression';
import {
  beginWaveCombat,
  choosePromotion,
  chooseSkillCard,
  concludeMatch,
  craftEquipment,
  createRuntimeState,
  mergeOrSwapTowers,
  resolveGameRules,
  retreatFromChallenge,
  reviveCityGateByAd,
  rollSkillCardChoices,
  runAutoplayStep,
  sellTower,
  showToast,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
  watchRewardAd,
} from './core/engine';
import { computeLayoutMetrics, createEmptyLayout, pointInRect } from './core/layout';
import { RuntimeState } from './core/state';
import { drawCharacterSlot } from './render/characters';
import { renderFullGame, UiActionTarget } from './render/ui';
import { EquipId, HeroId, PetId, PromotionId } from './types';

interface HostGameGlobal {
  title?: string;
  rules?: Record<string, unknown>;
  slots?: Record<string, { file?: string; label?: string; custom?: boolean }>;
  assets?: Record<string, string>;
  watchRewardedAd?: (slot: string, onReward: () => void) => void;
}

(function bootstrap() {
  const winAny = window as unknown as Record<string, unknown>;
  const GAME: HostGameGlobal = (winAny.GAME as HostGameGlobal) || {};

  // 1. 获取或创建唯一主 2D Canvas（严守微信小游戏单 Canvas 零 DOM 架构）
  let canvas = document.getElementById('game') as HTMLCanvasElement | null;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game';
    canvas.tabIndex = 0;
    canvas.style.display = 'block';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.touchAction = 'none';
    canvas.style.outline = 'none';
    canvas.style.background = '#EAE0CE';
    (document.body || document.documentElement).appendChild(canvas);
  }
  const ctx = canvas.getContext('2d')!;

  const L = createEmptyLayout();
  computeLayoutMetrics(canvas, L);

  const rules = resolveGameRules(GAME.rules);
  const state: RuntimeState = createRuntimeState(rules, L);
  let activeHitTargets: UiActionTarget[] = [];

  // 2. 宿主通信与异常上报
  function postToHost(payload: Record<string, unknown>): void {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ source: 'dsh-game-studio', ...payload }, '*');
      }
    } catch {
      // ignore cross-origin restrictions
    }
  }

  function emitPhase(): void {
    const score = state.phase === 'won' ? state.wave * 100 + state.kills : state.kills;
    postToHost({ type: 'state', phase: state.phase, score });
  }

  window.addEventListener('error', (ev) => {
    postToHost({ type: 'error', message: String(ev.message || 'Runtime Error').slice(0, 300) });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev.reason as { message?: string } | undefined;
    postToHost({
      type: 'error',
      message: String((reason && reason.message) || ev.reason || 'Promise Error').slice(0, 300),
    });
  });

  // 3. 加载用户通过 AI 换肤替换的自定义 PNG 贴图（未替换槽位默认走高精度 Canvas 骨骼/积木矢量绘制）
  const ALL_SLOTS = [
    'hero_shield',
    'hero_ranger',
    'hero_mage',
    'promo_mingwang',
    'promo_liedi',
    'promo_zhuifeng',
    'promo_duying',
    'promo_leifa',
    'promo_bingpo',
    'tower_arrow',
    'tower_cannon',
    'tower_ice',
    'tower_thunder',
    'tower_poison',
    'tower_barracks',
    'pet_qilin',
    'pet_xuanwu',
    'pet_baihu',
    'soldier_guard',
    'soldier_elite',
    'enemy_grunt',
    'enemy_runner',
    'enemy_brute',
    'enemy_flyer',
    'enemy_shaman',
    'enemy_elite',
    'boss_trial',
    'boss_qiongqi',
    'boss_taotie',
    'boss_hundun',
    'boss_final',
    'proj_arrow',
    'proj_cannon',
    'proj_ice',
    'proj_thunder',
    'proj_poison',
    'proj_talisman',
    'proj_venom_dagger',
  ];
  const customImages: Record<string, HTMLImageElement | null> = {};
  const loadingSlots: Record<string, boolean> = {};

  function isRasterCustomSlot(key: string): boolean {
    const slotMeta = GAME.slots && GAME.slots[key];
    const url = GAME.assets && GAME.assets[key];
    if (!url) return false;
    if (slotMeta && slotMeta.custom === false) return false;
    const file = (slotMeta && slotMeta.file) || '';
    return (
      /\.(png|webp|jpg|jpeg)(\?.*)?$/i.test(url) ||
      /\.(png|webp|jpg|jpeg)$/i.test(file) ||
      /^data:image\/(png|webp|jpeg)/i.test(url)
    );
  }

  let rendersPosted = false;
  function maybePostRenders(): void {
    if (rendersPosted) return;
    for (const k of ALL_SLOTS) {
      if (loadingSlots[k]) return;
    }
    rendersPosted = true;
    try {
      postToHost({ type: 'renders', renders: renderSlots(256) });
    } catch (e) {
      const err = e as Error;
      postToHost({ type: 'error', message: `renders failed: ${err.message || err}` });
    }
  }

  for (const key of ALL_SLOTS) {
    customImages[key] = null;
    if (isRasterCustomSlot(key)) {
      const url = GAME.assets![key];
      loadingSlots[key] = true;
      const img = new Image();
      img.onload = () => {
        customImages[key] = img;
        loadingSlots[key] = false;
        maybePostRenders();
      };
      img.onerror = () => {
        loadingSlots[key] = false;
        maybePostRenders();
      };
      img.src = url;
    }
  }

  // 4. Studio 角色特写导出钩子
  function renderSlots(size = 256): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of ALL_SLOTS) {
      if (isRasterCustomSlot(key)) continue;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      if (!g) continue;
      g.translate(size * 0.5, size * 0.5);
      drawCharacterSlot(g, key, size * 0.84, null, { star: 3 });
      out[key] = c.toDataURL('image/png');
    }
    return out;
  }
  winAny.__renderSlots = renderSlots;
  maybePostRenders();

  // 5. Studio Playtest 状态巡检与自动驾驶钩子
  winAny.__gameState = function getGameState() {
    const round2 = (v: number) => {
      if (!Number.isFinite(v)) return 0;
      const r = Math.round(v * 100) / 100;
      return r === 0 ? 0 : r;
    };
    const score = (state.wave - 1) * 100 + state.kills * 5 + state.challengesWon * 50;
    const hearts = Math.max(0, Math.ceil((state.gateHp / Math.max(1, state.gateMaxHp)) * 10));
    return {
      phase: state.phase,
      score: round2(score),
      hearts,
      wave: state.wave,
      gold: state.gold,
      gateHp: state.gateHp,
      heroLevel: state.hero.level,
      heroPromotion: state.hero.promotion,
      fps: round2(state.fps),
      hero: { x: round2(state.hero.x), y: round2(state.hero.y) },
      heroOnScreen: !state.hero.inChallenge && state.hero.respawnTimer <= 0,
      pickups: [],
      enemies: state.enemies.map((e) => ({ x: round2(e.x), y: round2(e.y) })),
      world: { w: round2(L.W), h: round2(L.H) },
    };
  };

  winAny.__autoplay = function autoplay() {
    runAutoplayStep(state, L);
  };

  // 6. UI 动作分发
  function dispatchUiAction(action: string, payload?: string): void {
    sfx.unlock();
    switch (action) {
      case 'toggle_mute':
        state.muted = !state.muted;
        sfx.muted = state.muted;
        sfx.play('tap');
        break;
      case 'toggle_speed':
        state.speedMult = state.speedMult === 1 ? 2 : 1;
        sfx.play('tap');
        break;
      case 'select_diff': {
        const d = Number(payload) || 1;
        if (d <= state.save.maxUnlockedDiff) {
          state.endlessMode = false;
          state.save.selectedDiff = d;
          persistSaveData(state.save);
          sfx.play('tap');
        }
        break;
      }
      case 'toggle_endless':
        if (state.save.endlessUnlocked) {
          state.endlessMode = !state.endlessMode;
          sfx.play('tap');
        }
        break;
      case 'start_match':
        startNewMatch(state, L, emitPhase);
        break;
      case 'open_title_modal':
        state.titleModal = (payload as RuntimeState['titleModal']) || 'none';
        sfx.play('tap');
        break;
      case 'close_title_modal':
        state.titleModal = 'none';
        sfx.play('tap');
        break;
      case 'pick_hero':
        if (payload && state.save.unlockedHeroes.includes(payload as HeroId)) {
          state.save.selectedHero = payload as HeroId;
          state.trialHeroId = null;
          persistSaveData(state.save);
          sfx.play('tap');
        }
        break;
      case 'unlock_hero': {
        const hid = payload as HeroId;
        const def = HEROES[hid];
        if (def && !state.save.unlockedHeroes.includes(hid) && state.save.merit >= def.unlockCost) {
          state.save.merit -= def.unlockCost;
          state.save.unlockedHeroes.push(hid);
          state.save.selectedHero = hid;
          state.trialHeroId = null;
          persistSaveData(state.save);
          sfx.play('promote');
          showToast(state, `已永久解锁英雄【${def.name}】！`);
        }
        break;
      }
      case 'trial_hero': {
        const hid = payload as HeroId;
        if (HEROES[hid]) {
          watchRewardAd(state, 'trialHero', () => {
            state.trialHeroId = hid;
            state.titleModal = 'none';
            showToast(state, `已获【${HEROES[hid].name}】本局出战资格！`);
          });
        }
        break;
      }
      case 'pick_pet':
        if (payload && state.save.unlockedPets.includes(payload as PetId)) {
          state.save.selectedPet = payload as PetId;
          persistSaveData(state.save);
          sfx.play('tap');
        }
        break;
      case 'unlock_pet': {
        const pid = payload as PetId;
        const pDef = PETS[pid];
        if (pDef && !state.save.unlockedPets.includes(pid) && state.save.merit >= pDef.unlockCost) {
          state.save.merit -= pDef.unlockCost;
          state.save.unlockedPets.push(pid);
          state.save.selectedPet = pid;
          persistSaveData(state.save);
          sfx.play('promote');
        }
        break;
      }
      case 'upgrade_pet': {
        const pid = payload as PetId;
        const lv = state.save.petLevels[pid] || 1;
        const cost = lv * 55;
        if (lv < 5 && state.save.merit >= cost) {
          state.save.merit -= cost;
          state.save.petLevels[pid] = lv + 1;
          persistSaveData(state.save);
          sfx.play('levelup');
        }
        break;
      }
      case 'upgrade_talent': {
        const tDef = TALENTS.find((t) => t.id === payload);
        if (!tDef) break;
        const lv = state.save.talents[tDef.id] || 0;
        const cost = tDef.baseCost + lv * tDef.costStep;
        if (lv < tDef.maxLevel && state.save.merit >= cost) {
          state.save.merit -= cost;
          state.save.talents[tDef.id] = lv + 1;
          persistSaveData(state.save);
          sfx.play('levelup');
        }
        break;
      }
      case 'claim_daily_free': {
        const today = new Date().toISOString().slice(0, 10);
        if (state.save.dailyClaims.free !== today) {
          state.save.dailyClaims.free = today;
          state.save.merit += 40;
          persistSaveData(state.save);
          sfx.play('levelup');
          showToast(state, '签到成功：功勋 +40！');
        }
        break;
      }
      case 'claim_daily_ad': {
        const today = new Date().toISOString().slice(0, 10);
        if (state.save.dailyClaims.ad !== today) {
          watchRewardAd(state, 'dailySupply', () => {
            state.save.dailyClaims.ad = today;
            state.save.merit += 90;
            persistSaveData(state.save);
            sfx.play('promote');
            showToast(state, '军资补给到账：功勋 +90！');
          });
        }
        break;
      }
      case 'summon_tower':
        summonRandomTower(state, L, false);
        break;
      case 'free_summon_ad':
        if (state.freeSummonCooldownWaves <= 0) {
          if (!state.towers.some((t) => t === null)) {
            showToast(state, '请先合并或回收腾出空塔位！');
            break;
          }
          watchRewardAd(state, 'freeSummon', () => {
            if (summonRandomTower(state, L, true)) {
              state.freeSummonCooldownWaves = 2;
            }
          });
        }
        break;
      case 'cast_ult':
        triggerHeroUltimate(state, L);
        break;
      case 'early_wave':
        beginWaveCombat(state, true, L);
        break;
      case 'switch_lane':
        switchHeroLane(state, Number(payload) || 0, L);
        break;
      case 'instant_revive_hero':
        if (state.hero.respawnTimer > 0) {
          watchRewardAd(state, 'heroRevive', () => {
            state.hero.respawnTimer = 0;
            state.hero.hp = state.hero.maxHp;
            sfx.play('levelup');
            showToast(state, '英雄满血重返阵前！');
          });
        }
        break;
      case 'start_challenge':
        startChallengeDuel(state);
        break;
      case 'retreat_challenge':
        retreatFromChallenge(state);
        break;
      case 'craft_quick':
      case 'craft_equip':
        if (payload) {
          craftEquipment(state, payload as EquipId, L);
        }
        break;
      case 'open_forge_modal':
        state.battleModal = 'forge';
        state.modalGuard = 0.15;
        sfx.play('tap');
        break;
      case 'open_affix_modal':
        state.battleModal = 'affix';
        state.modalGuard = 0.15;
        sfx.play('tap');
        break;
      case 'open_pause':
        state.battleModal = 'pause';
        state.modalGuard = 0.15;
        sfx.play('tap');
        break;
      case 'close_battle_modal':
        state.battleModal = 'none';
        sfx.play('tap');
        break;
      case 'pick_card':
        if (state.modalGuard <= 0 && payload) {
          chooseSkillCard(state, payload);
        }
        break;
      case 'reroll_cards_gold': {
        const cost = 14 + state.rerollCount * 6;
        if (state.gold >= cost) {
          state.gold -= cost;
          state.rerollCount += 1;
          rollSkillCardChoices(state);
          sfx.play('tap');
        }
        break;
      }
      case 'reroll_cards_ad':
        if (!state.rerollAdUsedThisModal) {
          watchRewardAd(state, 'reroll', () => {
            state.rerollAdUsedThisModal = true;
            rollSkillCardChoices(state);
            sfx.play('levelup');
          });
        }
        break;
      case 'pick_promotion':
        if (state.modalGuard <= 0 && payload) {
          choosePromotion(state, payload as PromotionId);
        }
        break;
      case 'revive_gate_ad':
        reviveCityGateByAd(state, L);
        break;
      case 'give_up_revive':
        concludeMatch(state, false, emitPhase);
        break;
      case 'double_merit_ad':
        if (state.settlement && !state.settlement.doubled) {
          watchRewardAd(state, 'doubleCoins', () => {
            if (!state.settlement || state.settlement.doubled) return;
            state.settlement.doubled = true;
            state.save.merit += state.settlement.meritEarned;
            persistSaveData(state.save);
            sfx.play('promote');
          });
        }
        break;
      case 'restart_match':
        if (state.restartGuard <= 0) {
          startNewMatch(state, L, emitPhase);
        }
        break;
      case 'back_to_title':
        state.phase = 'title';
        state.battleModal = 'none';
        state.titleModal = 'none';
        sfx.play('tap');
        emitPhase();
        break;
    }
  }

  // 7. 坐标换算与单指拖拽/点击手势处理
  function toLogicalPoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - L.ox) / L.scale,
      y: (cy - L.oy) / L.scale,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    sfx.unlock();
    if (canvas && canvas.focus) canvas.focus();
    const pt = toLogicalPoint(e.clientX, e.clientY);

    // 1. 优先命中当前屏幕上绘制的交互按钮（倒序确保顶层弹窗优先响应）
    for (let i = activeHitTargets.length - 1; i >= 0; i--) {
      const hit = activeHitTargets[i];
      if (pointInRect(pt.x, pt.y, hit.rect, 2)) {
        dispatchUiAction(hit.action, hit.payload);
        e.preventDefault();
        return;
      }
    }

    // Playtest 默认开局兼容：标题页点击空白区域也可直接开战
    if (state.phase === 'title' && state.titleModal === 'none') {
      startNewMatch(state, L, emitPhase);
      e.preventDefault();
      return;
    }

    if (state.phase !== 'playing' || state.battleModal !== 'none') return;

    // 2. 检查是否按在某座已有防御塔上（启动拖拽合成/换位/出售）
    for (const slot of L.towerSlots) {
      if (pointInRect(pt.x, pt.y, slot, 3) && state.towers[slot.index]) {
        state.drag = {
          active: true,
          pointerId: e.pointerId,
          kind: 'tower',
          fromSlotIndex: slot.index,
          startX: pt.x,
          startY: pt.y,
          x: pt.x,
          y: pt.y,
        };
        try {
          canvas!.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        e.preventDefault();
        return;
      }
    }

    // 3. 检查是否按在城门前英雄驻防带（支持左右拖动换道）
    if (
      !state.hero.inChallenge &&
      state.hero.respawnTimer <= 0 &&
      Math.abs(pt.y - L.heroY) <= 32
    ) {
      state.drag = {
        active: true,
        pointerId: e.pointerId,
        kind: 'hero',
        fromSlotIndex: -1,
        startX: pt.x,
        startY: pt.y,
        x: pt.x,
        y: pt.y,
      };
      state.hero.x = Math.max(L.laneCenters[0], Math.min(L.laneCenters[2], pt.x));
      try {
        canvas!.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      e.preventDefault();
      return;
    }

    // 4. 点任意空塔位快捷召唤
    for (const slot of L.towerSlots) {
      if (pointInRect(pt.x, pt.y, slot, 2) && !state.towers[slot.index]) {
        summonRandomTower(state, L, false);
        e.preventDefault();
        return;
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.drag || state.drag.pointerId !== e.pointerId) return;
    const pt = toLogicalPoint(e.clientX, e.clientY);
    state.drag.x = pt.x;
    state.drag.y = pt.y;
    if (state.drag.kind === 'hero') {
      state.hero.x = Math.max(L.laneCenters[0] - 12, Math.min(L.laneCenters[2] + 12, pt.x));
      // 实时吸附最近车道编号
      let nearest = 0;
      let bestDist = Infinity;
      for (let i = 0; i < 3; i++) {
        const d = Math.abs(pt.x - L.laneCenters[i]);
        if (d < bestDist) {
          bestDist = d;
          nearest = i;
        }
      }
      if (nearest !== state.hero.lane) {
        switchHeroLane(state, nearest, L);
        state.hero.x = pt.x;
      }
    }
    e.preventDefault();
  });

  function finishDrag(e: PointerEvent): void {
    if (!state.drag || state.drag.pointerId !== e.pointerId) return;
    const pt = toLogicalPoint(e.clientX, e.clientY);
    const drag = state.drag;
    state.drag = null;

    if (drag.kind === 'hero') {
      let nearest = 0;
      let bestDist = Infinity;
      for (let i = 0; i < 3; i++) {
        const d = Math.abs(pt.x - L.laneCenters[i]);
        if (d < bestDist) {
          bestDist = d;
          nearest = i;
        }
      }
      switchHeroLane(state, nearest, L);
      return;
    }

    // 拖到底部回收按钮出售返还 70%+
    if (pointInRect(pt.x, pt.y, L.btnFreeOrSell, 10)) {
      sellTower(state, drag.fromSlotIndex, L);
      return;
    }

    // 拖到另一个塔位合并或互换
    for (const slot of L.towerSlots) {
      if (pointInRect(pt.x, pt.y, slot, 6)) {
        mergeOrSwapTowers(state, drag.fromSlotIndex, slot.index, L);
        return;
      }
    }
  }

  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);

  // 8. 桌面键盘快捷辅助（所有操作均有完整触屏按钮对应）
  document.addEventListener('keydown', (e) => {
    sfx.unlock();
    const k = (e.key || '').toLowerCase();
    if (k === 'm') {
      dispatchUiAction('toggle_mute');
      return;
    }
    if (state.phase === 'title' && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      startNewMatch(state, L, emitPhase);
      return;
    }
    if ((state.phase === 'won' || state.phase === 'lost') && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      if (state.restartGuard <= 0) startNewMatch(state, L, emitPhase);
      return;
    }
    if (state.phase !== 'playing') return;

    if (k === 'p' || k === 'escape') {
      state.battleModal = state.battleModal === 'pause' ? 'none' : 'pause';
      return;
    }
    if (state.battleModal !== 'none') return;

    if (k === 'arrowleft' || k === 'a') {
      e.preventDefault();
      switchHeroLane(state, state.hero.lane - 1, L);
    } else if (k === 'arrowright' || k === 'd') {
      e.preventDefault();
      switchHeroLane(state, state.hero.lane + 1, L);
    } else if (k === '1' || k === '2' || k === '3') {
      switchHeroLane(state, Number(k) - 1, L);
    } else if (k === ' ') {
      e.preventDefault();
      summonRandomTower(state, L, false);
    } else if (k === 'q' || k === 'e') {
      triggerHeroUltimate(state, L);
    } else if (k === 'c') {
      if (state.challenge.active) retreatFromChallenge(state);
      else startChallengeDuel(state);
    }
  });

  window.addEventListener('resize', () => {
    computeLayoutMetrics(canvas!, L);
    if (!state.drag) {
      state.hero.x = L.laneCenters[state.hero.lane];
      state.hero.y = L.heroY;
    }
  });

  // 9. 60 FPS 动画主循环
  let lastMs = 0;
  function loop(nowMs: number): void {
    requestAnimationFrame(loop);
    if (!lastMs) lastMs = nowMs;
    const rawDt = (nowMs - lastMs) / 1000;
    lastMs = nowMs;
    const dt = Number.isFinite(rawDt) ? Math.min(0.05, Math.max(0.001, rawDt)) : 1 / 60;

    if (rawDt > 0.004 && rawDt < 0.05) {
      const inst = Math.min(60, 1 / rawDt);
      state.fps = state.fps + (inst - state.fps) * 0.08;
    }

    updateSimulation(state, dt, L, emitPhase);
    activeHitTargets = renderFullGame(ctx, canvas!, state, L, customImages, nowMs / 1000);
  }

  requestAnimationFrame(loop);
})();
