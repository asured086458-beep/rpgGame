/* Auto-generated WeChat WASubContext sandbox bridge — edit root game.js instead */
var __wxRoot = (typeof GameGlobal !== "undefined") ? GameGlobal : ((typeof globalThis !== "undefined") ? globalThis : this);
var window = __wxRoot.window || __wxRoot;
var self = __wxRoot.self || window;
var document = __wxRoot.document;
var navigator = __wxRoot.navigator;
var performance = __wxRoot.performance;
var localStorage = __wxRoot.__wxStorage;
try { if (!localStorage) localStorage = __wxRoot.localStorage; } catch (_e) {}
var Image = __wxRoot.Image;
var AudioContext = __wxRoot.AudioContext || window.AudioContext;
var webkitAudioContext = __wxRoot.webkitAudioContext || window.webkitAudioContext || AudioContext;
var HTMLCanvasElement = __wxRoot.HTMLCanvasElement;
var FinalizationRegistry = __wxRoot.FinalizationRegistry;
var CustomEvent = __wxRoot.CustomEvent;
var requestAnimationFrame = function (cb) { return (__wxRoot.requestAnimationFrame || window.requestAnimationFrame).call(window, cb); };
var cancelAnimationFrame = function (id) { return (__wxRoot.cancelAnimationFrame || window.cancelAnimationFrame).call(window, id); };

window.GAME = Object.assign(window.GAME || {}, {
  "title": "蜀道守卫",
  "rules": {
    "duration": 0,
    "difficulty": 1,
    "endless": 0,
    "maxWaves": 15,
    "gateMaxHp": 100,
    "startGold": 65,
    "summonCost": 10,
    "summonCostStep": 5,
    "interestRate": 0.1,
    "interestCap": 30,
    "prepSeconds": 8,
    "enemyHpScale": 1,
    "enemySpeedScale": 1
  },
  "slots": {
    "hero_shield": {
      "tile": false,
      "custom": true
    },
    "hero_ranger": {
      "tile": false,
      "custom": true
    },
    "hero_mage": {
      "tile": false,
      "custom": true
    },
    "promo_mingwang": {
      "tile": false,
      "custom": true
    },
    "promo_liedi": {
      "tile": false,
      "custom": true
    },
    "promo_zhuifeng": {
      "tile": false,
      "custom": true
    },
    "promo_duying": {
      "tile": false,
      "custom": true
    },
    "promo_leifa": {
      "tile": false,
      "custom": true
    },
    "promo_bingpo": {
      "tile": false,
      "custom": true
    },
    "tower_arrow": {
      "tile": false,
      "custom": true
    },
    "tower_cannon": {
      "tile": false,
      "custom": true
    },
    "tower_ice": {
      "tile": false,
      "custom": true
    },
    "tower_thunder": {
      "tile": false,
      "custom": true
    },
    "tower_poison": {
      "tile": false,
      "custom": true
    },
    "tower_barracks": {
      "tile": false,
      "custom": true
    },
    "pet_qilin": {
      "tile": false,
      "custom": true
    },
    "pet_xuanwu": {
      "tile": false,
      "custom": true
    },
    "pet_baihu": {
      "tile": false,
      "custom": true
    },
    "soldier_guard": {
      "tile": false,
      "custom": true
    },
    "soldier_elite": {
      "tile": false,
      "custom": true
    },
    "enemy_grunt": {
      "tile": false,
      "custom": true
    },
    "enemy_runner": {
      "tile": false,
      "custom": true
    },
    "enemy_brute": {
      "tile": false,
      "custom": true
    },
    "enemy_flyer": {
      "tile": false,
      "custom": true
    },
    "enemy_shaman": {
      "tile": false,
      "custom": true
    },
    "enemy_elite": {
      "tile": false,
      "custom": true
    },
    "boss_trial": {
      "tile": false,
      "custom": true
    },
    "boss_qiongqi": {
      "tile": false,
      "custom": true
    },
    "boss_taotie": {
      "tile": false,
      "custom": true
    },
    "boss_hundun": {
      "tile": false,
      "custom": true
    },
    "boss_final": {
      "tile": false,
      "custom": true
    },
    "proj_arrow": {
      "tile": false,
      "custom": true
    },
    "proj_cannon": {
      "tile": false,
      "custom": true
    },
    "proj_ice": {
      "tile": false,
      "custom": true
    },
    "proj_thunder": {
      "tile": false,
      "custom": true
    },
    "proj_poison": {
      "tile": false,
      "custom": true
    },
    "proj_talisman": {
      "tile": false,
      "custom": true
    },
    "proj_venom_dagger": {
      "tile": false,
      "custom": true
    }
  },
  "assets": {
    "hero_shield": "images/hero_shield.png",
    "hero_ranger": "images/hero_ranger.png",
    "hero_mage": "images/hero_mage.png",
    "promo_mingwang": "images/promo_mingwang.png",
    "promo_liedi": "images/promo_liedi.png",
    "promo_zhuifeng": "images/promo_zhuifeng.png",
    "promo_duying": "images/promo_duying.png",
    "promo_leifa": "images/promo_leifa.png",
    "promo_bingpo": "images/promo_bingpo.png",
    "tower_arrow": "images/tower_arrow.png",
    "tower_cannon": "images/tower_cannon.png",
    "tower_ice": "images/tower_ice.png",
    "tower_thunder": "images/tower_thunder.png",
    "tower_poison": "images/tower_poison.png",
    "tower_barracks": "images/tower_barracks.png",
    "pet_qilin": "images/pet_qilin.png",
    "pet_xuanwu": "images/pet_xuanwu.png",
    "pet_baihu": "images/pet_baihu.png",
    "soldier_guard": "images/soldier_guard.png",
    "soldier_elite": "images/soldier_elite.png",
    "enemy_grunt": "images/enemy_grunt.png",
    "enemy_runner": "images/enemy_runner.png",
    "enemy_brute": "images/enemy_brute.png",
    "enemy_flyer": "images/enemy_flyer.png",
    "enemy_shaman": "images/enemy_shaman.png",
    "enemy_elite": "images/enemy_elite.png",
    "boss_trial": "images/boss_trial.png",
    "boss_qiongqi": "images/boss_qiongqi.png",
    "boss_taotie": "images/boss_taotie.png",
    "boss_hundun": "images/boss_hundun.png",
    "boss_final": "images/boss_final.png",
    "proj_arrow": "images/proj_arrow.png",
    "proj_cannon": "images/proj_cannon.png",
    "proj_ice": "images/proj_ice.png",
    "proj_thunder": "images/proj_thunder.png",
    "proj_poison": "images/proj_poison.png",
    "proj_talisman": "images/proj_talisman.png",
    "proj_venom_dagger": "images/proj_venom_dagger.png"
  }
});
__wxRoot.GAME = window.GAME;
