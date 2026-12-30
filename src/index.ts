import { setAudioBackground, unlockAudio } from './audio/context';
import { haptics } from './audio/haptics';
import { music } from './audio/music';
import { sfx } from './audio/sfx';
import { SongId } from './audio/songs';
import { HEROES } from './config/heroes';
import {
  claimWeeklyGoal,
  getDailyKey,
  getPetUpgradeCost,
  getTalentCost,
  persistSaveData,
  PET_MAX_LEVEL,
  PETS,
  POOL_SIZE,
  TALENTS,
} from './config/progression';
import { TOWER_ORDER } from './config/towers';
import { ORDEALS } from './config/waves';
import { doAffair } from './core/affairs';
import { collectLoot, findTappedEnemy, focusEnemy } from './core/command';
import {
  abandonMatch,
  askAbandonMatch,
  autoPauseMatch,
  beatDrums,
  beginWaveCombat,
  choosePromotion,
  chooseSkillCard,
  closeBattleModal,
  concludeMatch,
  craftEquipment,
  createRuntimeState,
  dodgeDuel,
  endRewardAd,
  isHeroOnField,
  MAX_FREE_SUMMONS,
  mergeOrSwapTowers,
  openBattleModal,
  orderTower,
  refineTowers,
  resolveGameRules,
  retreatFromChallenge,
  reviveCityGateByAd,
  rollSkillCardChoices,
  runAutoplayStep,
  sellTower,
  showToast,
  SIM_STEP,
  startChallengeDuel,
  startNewMatch,
  summonRandomTower,
  switchHeroLane,
  triggerHeroUltimate,
  updateSimulation,
  watchRewardAd,
} from './core/engine';
import { endGuide } from './core/guide';
import { computeLayoutMetrics, createEmptyLayout, pickHitTarget, pointInRect } from './core/layout';
import { getDailyPlan } from './core/match';
import { requestFriendRank, submitDailyScore } from './core/social';
import { RuntimeState } from './core/state';
import { drawCharacterSlot } from './render/characters';
import { loadSprites, SpriteConfig } from './render/spriteLoader';
import { SpriteMap } from './render/sprites';
import { friendRankRect } from './render/panels';
import { renderFullGame, renderLoadingScreen } from './render/ui';
import { UiActionTarget } from './render/widgets';
import {
  AffairId,
  DuelModeId,
  EquipId,
  HeroId,
  OrdealId,
  PetId,
  PromotionId,
  TowerId,
  WeeklyGoalId,
} from './types';

interface HostGameGlobal extends SpriteConfig {
  title?: string;
  rules?: Record<string, unknown>;
  watchRewardedAd?: (slot: string, onReward: () => void) => unknown;
}

/** Taps can only reach the canvas this long into an ad if its close event was lost. */
const AD_STUCK_MS = 8000;

/** The health notice on the loading screen stays at least this long, so that it can be read. */
const NOTICE_MS = 2500;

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
  applySettings();
  let activeHitTargets: UiActionTarget[] = [];

  /** Hands the saved switches to the audio and vibration modules. */
  function applySettings(): void {
    const { musicOn, sfxOn, vibrateOn } = state.save.settings;
    music.enabled = musicOn;
    sfx.enabled = sfxOn;
    haptics.enabled = vibrateOn;
  }

  function pickSong(): SongId | null {
    // Rewarded videos bring their own sound
    if (state.adStartedAt !== null) return null;
    if (state.phase !== 'playing') return 'title';
    return state.challenge.active || state.enemies.some((e) => e.isBoss) ? 'boss' : 'battle';
  }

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
    const ended = state.phase === 'won' || state.phase === 'lost';
    if (ended && state.settlement?.dailyRecord) submitDailyScore(state.save.daily.key, state.save.daily.best);
  }

  /** Starts a match; the player first chooses the towers, unless the match brings its own. */
  function launchMatch(): void {
    startNewMatch(state, L, emitPhase);
    if (!state.guide && !state.daily) {
      state.battleModal = 'draft';
      // The start button of the window lies where the last tap may have been
      state.modalGuard = 0.3;
    }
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

  // 3. Sprites load in the background; a slot without an image is drawn as vector shapes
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
    'enemy_vanguard',
    'enemy_twin',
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
  const sprites: SpriteMap = {};
  const loader = loadSprites(GAME, ALL_SLOTS, sprites, () => {
    try {
      postToHost({ type: 'renders', renders: renderSlots(256) });
    } catch (e) {
      const err = e as Error;
      postToHost({ type: 'error', message: `renders failed: ${err.message || err}` });
    }
  });

  // 4. Studio 角色特写导出钩子
  function renderSlots(size = 256): Record<string, string> {
    const out: Record<string, string> = {};
    for (const key of ALL_SLOTS) {
      if (loader.hasImage(key)) continue;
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
    unlockAudio();
    const settings = state.save.settings;
    switch (action) {
      case 'toggle_mute': {
        // Quick switch in battle: music and effects together
        const on = !(settings.musicOn || settings.sfxOn);
        settings.musicOn = on;
        settings.sfxOn = on;
        applySettings();
        persistSaveData(state.save);
        sfx.play('tap');
        break;
      }
      case 'toggle_setting': {
        const key = payload as 'musicOn' | 'sfxOn' | 'vibrateOn';
        settings[key] = !settings[key];
        applySettings();
        persistSaveData(state.save);
        sfx.play('tap');
        if (key === 'vibrateOn') haptics.pulse('medium');
        break;
      }
      case 'replay_guide':
        state.save.guideDone = false;
        state.endlessMode = false;
        persistSaveData(state.save);
        sfx.play('tap');
        showToast(state, '下一局会重新讲解四个基本操作');
        break;
      case 'skip_guide':
        endGuide(state);
        sfx.play('tap');
        break;
      case 'toggle_speed':
        state.speedMult = state.speedMult === 1 ? 2 : 1;
        state.save.settings.speedMult = state.speedMult;
        persistSaveData(state.save);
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
        state.daily = null;
        launchMatch();
        break;
      case 'start_daily':
        state.endlessMode = false;
        state.daily = getDailyPlan();
        launchMatch();
        break;
      case 'toggle_pick': {
        const pool = state.towerPool;
        const id = payload as TowerId;
        if (pool.includes(id)) state.towerPool = pool.filter((t) => t !== id);
        else if (pool.length < POOL_SIZE) state.towerPool = TOWER_ORDER.filter((t) => t === id || pool.includes(t));
        else {
          showToast(state, `最多带 ${POOL_SIZE} 种塔，先点掉一种再换`);
          break;
        }
        sfx.play('tap');
        break;
      }
      case 'confirm_draft':
        if (state.modalGuard > 0 || state.towerPool.length !== POOL_SIZE) break;
        state.save.towerPicks = [...state.towerPool];
        persistSaveData(state.save);
        state.battleModal = 'none';
        sfx.play('drum');
        break;
      case 'toggle_ordeal': {
        if (!state.save.hardestCleared) break;
        const chosen = state.save.ordeals;
        const id = payload as OrdealId;
        state.save.ordeals = ORDEALS.map((o) => o.id).filter((o) =>
          o === id ? !chosen.includes(o) : chosen.includes(o),
        );
        persistSaveData(state.save);
        sfx.play('tap');
        break;
      }
      case 'set_arena_tab':
        state.arenaTab = payload as RuntimeState['arenaTab'];
        if (state.arenaTab === 'rank') {
          const r = friendRankRect(L);
          const px = L.dpr * L.scale;
          requestFriendRank(getDailyKey(), r.w * px, r.h * px, px);
        }
        sfx.play('tap');
        break;
      case 'open_title_modal':
        state.titleModal = (payload as RuntimeState['titleModal']) || 'none';
        if (state.titleModal === 'codex') state.codexTab = 'equip';
        if (state.titleModal === 'daily') state.arenaTab = 'daily';
        sfx.play('tap');
        break;
      case 'close_title_modal':
        state.titleModal = 'none';
        sfx.play('tap');
        break;
      case 'set_codex_tab':
        state.codexTab = payload === 'tower' ? 'tower' : 'equip';
        sfx.play('tap');
        break;
      case 'pick_codex_tower':
        state.codexTower = payload as TowerId;
        sfx.play('tap');
        break;
      case 'set_affix_tab':
        state.affixTab = payload === 'tower' ? 'tower' : payload === 'build' ? 'build' : 'affix';
        sfx.play('tap');
        break;
      case 'close_tower_info':
        state.selectedTowerSlot = null;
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
        const cost = getPetUpgradeCost(lv);
        if (lv < PET_MAX_LEVEL && state.save.merit >= cost) {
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
        const cost = getTalentCost(tDef, lv);
        if (lv < tDef.maxLevel && state.save.merit >= cost) {
          state.save.merit -= cost;
          state.save.talents[tDef.id] = lv + 1;
          persistSaveData(state.save);
          sfx.play('levelup');
        }
        break;
      }
      case 'claim_daily_free': {
        const today = getDailyKey();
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
        const today = getDailyKey();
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
      case 'claim_weekly': {
        const paid = claimWeeklyGoal(state.save, payload as WeeklyGoalId);
        if (paid > 0) {
          persistSaveData(state.save);
          sfx.play('promote');
          showToast(state, `本周目标达成：功勋 +${paid}！`);
        }
        break;
      }
      case 'summon_tower':
        summonRandomTower(state, L, false);
        break;
      case 'toggle_pick_panel': {
        const panel = payload as RuntimeState['pickPanel'];
        state.pickPanel = state.pickPanel === panel ? 'none' : panel;
        state.selectedTowerSlot = null;
        sfx.play('tap');
        break;
      }
      case 'order_tower':
        if (orderTower(state, payload as TowerId)) state.pickPanel = 'none';
        break;
      case 'refine_tower':
        if (refineTowers(state, payload as TowerId, L)) state.pickPanel = 'none';
        break;
      case 'do_affair':
        if (doAffair(state, payload as AffairId)) state.pickPanel = 'none';
        break;
      case 'beat_drums':
        beatDrums(state, L);
        break;
      case 'dodge_duel':
        dodgeDuel(state);
        break;
      case 'free_summon_ad':
        if (state.freeSummonCooldownWaves <= 0 && state.freeSummonsUsed < MAX_FREE_SUMMONS) {
          if (!state.towers.some((t) => t === null)) {
            showToast(state, '请先合并或回收腾出空塔位！');
            break;
          }
          watchRewardAd(state, 'freeSummon', () => {
            if (state.phase !== 'playing') return;
            summonRandomTower(state, L, true);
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
            if (state.phase !== 'playing') return;
            state.hero.respawnTimer = 0;
            state.hero.hp = state.hero.maxHp;
            sfx.play('levelup');
            showToast(state, '英雄满血重返阵前！');
          });
        }
        break;
      case 'start_challenge':
        startChallengeDuel(state, (payload as DuelModeId) || 'normal');
        break;
      case 'retreat_challenge':
        retreatFromChallenge(state);
        break;
      case 'craft_equip':
        if (payload) {
          craftEquipment(state, payload as EquipId, L);
        }
        break;
      case 'open_forge_modal':
        if (openBattleModal(state, 'forge')) sfx.play('tap');
        break;
      case 'open_affix_modal':
        if (openBattleModal(state, 'affix')) {
          state.affixTab = 'affix';
          sfx.play('tap');
        }
        break;
      case 'open_build_modal':
        if (openBattleModal(state, 'affix')) {
          state.affixTab = 'build';
          sfx.play('tap');
        }
        break;
      case 'open_pause':
        if (openBattleModal(state, 'pause')) sfx.play('tap');
        break;
      case 'close_battle_modal':
        if (closeBattleModal(state)) sfx.play('tap');
        break;
      case 'ask_restart':
        if (askAbandonMatch(state, 'confirm_restart')) sfx.play('tap');
        break;
      case 'ask_quit':
        if (askAbandonMatch(state, 'confirm_quit')) sfx.play('tap');
        break;
      case 'confirm_restart':
      case 'confirm_quit': {
        if (state.battleModal !== action || state.modalGuard > 0) break;
        const wasDaily = state.daily !== null;
        const merit = abandonMatch(state);
        if (action === 'confirm_restart') {
          if (wasDaily) state.daily = getDailyPlan();
          launchMatch();
        } else {
          sfx.play('tap');
          emitPhase();
        }
        if (merit > 0) showToast(state, `上一局功勋 +${merit} 已入账`);
        break;
      }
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
            if (state.battleModal !== 'levelup') return;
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
          // Past midnight this is already the match of the new day
          if (state.daily) state.daily = getDailyPlan();
          launchMatch();
        }
        break;
      case 'back_to_title':
        // Only reachable from the settlement screen; a running match leaves through confirm_quit
        if (state.phase === 'playing') break;
        state.phase = 'title';
        state.battleModal = 'none';
        // The advice after a defeat leads straight to the window that helps
        state.titleModal = (payload as RuntimeState['titleModal']) || 'none';
        state.codexTab = 'equip';
        state.arenaTab = 'daily';
        state.daily = null;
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
    unlockAudio();
    if (canvas && canvas.focus) canvas.focus();
    const pt = toLogicalPoint(e.clientX, e.clientY);

    if (state.adStartedAt !== null) {
      if (Date.now() - state.adStartedAt > AD_STUCK_MS) endRewardAd(state);
      return;
    }

    // 1. 优先命中当前屏幕上绘制的交互按钮（倒序确保顶层弹窗优先响应）
    const direct = pickHitTarget(activeHitTargets, pt.x, pt.y, 'exact');
    if (direct) {
      dispatchUiAction(direct.action, direct.payload);
      e.preventDefault();
      return;
    }

    if (state.phase === 'playing' && state.battleModal === 'none' && pressBattlefield(pt, e)) {
      e.preventDefault();
      return;
    }

    // 5. Small buttons accept near misses, but only after the battlefield had its chance
    const near = pickHitTarget(activeHitTargets, pt.x, pt.y, 'near');
    if (near) {
      dispatchUiAction(near.action, near.payload);
      e.preventDefault();
    }
  });

  /** Starts a drag or summons a tower; returns false when the press hit nothing. */
  function pressBattlefield(pt: { x: number; y: number }, e: PointerEvent): boolean {
    // Purses and enemies are on the roads; a tower always keeps the touches on its own plinth
    const onRoad = pt.y > L.battleTop && pt.y < L.gateY && !L.towerSlots.some((s) => pointInRect(pt.x, pt.y, s, 0));
    if (onRoad) {
      if (collectLoot(state, pt.x, pt.y) > 0) return true;
      const enemy = findTappedEnemy(state, pt.x, pt.y);
      // Close to the hero the nearer one is meant, or the hero could not be dragged in a melee
      const heroNear =
        isHeroOnField(state) && Math.abs(pt.y - L.heroY) <= 32
          ? Math.hypot(pt.x - state.hero.x, pt.y - state.hero.y)
          : Infinity;
      if (enemy && Math.hypot(pt.x - enemy.x, pt.y - enemy.y) < heroNear) {
        state.selectedTowerSlot = null;
        focusEnemy(state, enemy);
        return true;
      }
    }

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
        return true;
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
      return true;
    }

    // 4. 点任意空塔位快捷召唤（若当前打开了塔浮卡则先收起浮卡，避免误花金币）
    for (const slot of L.towerSlots) {
      if (pointInRect(pt.x, pt.y, slot, 2) && !state.towers[slot.index]) {
        if (state.selectedTowerSlot !== null) {
          state.selectedTowerSlot = null;
          sfx.play('tap');
          return true;
        }
        summonRandomTower(state, L, false);
        return true;
      }
    }
    if (state.selectedTowerSlot !== null) {
      state.selectedTowerSlot = null;
      return true;
    }
    return false;
  }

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

    // 短点已建防御塔（未拖拽）：切换该塔的精简特性浮卡
    const movedDist = Math.hypot(pt.x - drag.startX, pt.y - drag.startY);
    const originSlot = L.towerSlots[drag.fromSlotIndex];
    if (movedDist < 10 && originSlot && pointInRect(pt.x, pt.y, originSlot, 6)) {
      state.selectedTowerSlot =
        state.selectedTowerSlot === drag.fromSlotIndex ? null : drag.fromSlotIndex;
      sfx.play('tap');
      return;
    }

    // 拖到底部回收按钮出售返还 70%+
    if (pointInRect(pt.x, pt.y, L.btnSell, 10)) {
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

  canvas.addEventListener('pointerup', (e) => {
    // Some browsers only allow sound once the finger is lifted
    unlockAudio();
    finishDrag(e);
  });
  // A system gesture interrupted the drag: put the unit back, never merge, swap or sell
  canvas.addEventListener('pointercancel', (e) => {
    if (state.drag && state.drag.pointerId === e.pointerId) state.drag = null;
  });

  // Pause when the app goes to background (the WeChat adapter maps wx.onHide to this event)
  document.addEventListener('visibilitychange', () => {
    setAudioBackground(document.hidden);
    if (document.hidden) autoPauseMatch(state);
  });

  // 8. 桌面键盘快捷辅助（所有操作均有完整触屏按钮对应）
  document.addEventListener('keydown', (e) => {
    unlockAudio();
    const k = (e.key || '').toLowerCase();
    if (k === 'm') {
      dispatchUiAction('toggle_mute');
      return;
    }
    if (state.adStartedAt !== null) return;
    if (state.phase === 'title' && state.titleModal === 'none' && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      dispatchUiAction('start_match');
      return;
    }
    if ((state.phase === 'won' || state.phase === 'lost') && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      dispatchUiAction('restart_match');
      return;
    }
    if (state.phase !== 'playing') return;
    if (state.battleModal === 'draft' && (k === 'enter' || k === ' ')) {
      e.preventDefault();
      dispatchUiAction('confirm_draft');
      return;
    }

    if (k === 'p' || k === 'escape') {
      if (!closeBattleModal(state)) openBattleModal(state, 'pause');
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
    } else if (k === 'f') {
      dodgeDuel(state);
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
  let firstFrameMs: number | null = null;

  /**
   * Frame timestamps jitter around multiples of the 60 Hz step. Rounding small deviations keeps
   * one step per frame; otherwise some frames would run no step and the next one two.
   */
  function smoothFrameTime(dt: number): number {
    const steps = Math.round(dt / SIM_STEP);
    return steps > 0 && Math.abs(dt - steps * SIM_STEP) < 0.002 ? steps * SIM_STEP : dt;
  }

  function loop(nowMs: number): void {
    requestAnimationFrame(loop);
    if (!lastMs) lastMs = nowMs;
    const rawDt = (nowMs - lastMs) / 1000;
    lastMs = nowMs;
    const dt = Number.isFinite(rawDt) ? smoothFrameTime(Math.min(0.05, Math.max(0.001, rawDt))) : 1 / 60;

    if (rawDt > 0.004 && rawDt < 0.05) {
      const inst = Math.min(60, 1 / rawDt);
      state.fps = state.fps + (inst - state.fps) * 0.08;
    }

    updateSimulation(state, dt, L, emitPhase);
    sfx.warmUp();
    music.update(pickSong(), state.phase === 'playing' && state.battleModal !== 'none');
    if (firstFrameMs === null) firstFrameMs = nowMs;
    activeHitTargets = loader.isReady() && nowMs - firstFrameMs >= NOTICE_MS
      ? renderFullGame(ctx, canvas!, state, L, sprites, nowMs / 1000)
      : renderLoadingScreen(ctx, canvas!, L, nowMs / 1000);
  }

  requestAnimationFrame(loop);
})();
