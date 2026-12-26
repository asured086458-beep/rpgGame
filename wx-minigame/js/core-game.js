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
"use strict";
(() => {
  // src/audio/sfx.ts
  var SfxManager = class {
    constructor() {
      this.ctx = null;
      this.lastPlayAt = {};
      this.muted = false;
    }
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {
          });
        }
        return;
      }
      try {
        const G = typeof window !== "undefined" ? window : {};
        const AC = G.AudioContext || G.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {
          });
        }
      } catch {
        this.ctx = null;
      }
    }
    throttle(tag, minGapMs) {
      const now = Date.now();
      const prev = this.lastPlayAt[tag] || 0;
      if (now - prev < minGapMs) return false;
      this.lastPlayAt[tag] = now;
      return true;
    }
    tone(freq, dur, type = "triangle", vol = 0.06, slideTo, delay = 0) {
      if (this.muted || !this.ctx) return;
      try {
        const t0 = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(30, freq), t0);
        if (slideTo) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
        }
        gain.gain.setValueAtTime(1e-4, t0);
        gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(1e-4, t0 + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      } catch {
      }
    }
    play(name) {
      if (this.muted || !this.ctx) return;
      switch (name) {
        case "tap":
          if (!this.throttle("tap", 35)) return;
          this.tone(540, 0.055, "triangle", 0.055, 720);
          break;
        case "summon":
          this.tone(420, 0.08, "triangle", 0.07, 660);
          this.tone(660, 0.1, "sine", 0.06, 880, 0.06);
          break;
        case "merge":
          this.tone(523, 0.08, "triangle", 0.075);
          this.tone(659, 0.08, "triangle", 0.075, void 0, 0.06);
          this.tone(784, 0.14, "sine", 0.085, 1046, 0.12);
          break;
        case "shoot":
          if (!this.throttle("shoot", 65)) return;
          this.tone(760, 0.045, "triangle", 0.028, 380);
          break;
        case "cannon":
          if (!this.throttle("cannon", 110)) return;
          this.tone(150, 0.16, "sawtooth", 0.055, 58);
          break;
        case "thunder":
          if (!this.throttle("thunder", 90)) return;
          this.tone(980, 0.09, "sawtooth", 0.042, 260);
          break;
        case "hit":
          if (!this.throttle("hit", 55)) return;
          this.tone(240, 0.05, "square", 0.025, 130);
          break;
        case "ult":
          this.tone(330, 0.12, "sawtooth", 0.08, 660);
          this.tone(660, 0.22, "triangle", 0.09, 990, 0.1);
          break;
        case "levelup":
          this.tone(523, 0.09, "sine", 0.07);
          this.tone(659, 0.09, "sine", 0.07, void 0, 0.08);
          this.tone(784, 0.16, "sine", 0.08, void 0, 0.16);
          break;
        case "promote":
          this.tone(440, 0.1, "triangle", 0.08);
          this.tone(554, 0.1, "triangle", 0.08, void 0, 0.09);
          this.tone(659, 0.1, "triangle", 0.08, void 0, 0.18);
          this.tone(880, 0.25, "sine", 0.095, 1174, 0.27);
          break;
        case "craft":
          this.tone(620, 0.07, "square", 0.055, 920);
          this.tone(880, 0.18, "triangle", 0.08, 1320, 0.07);
          break;
        case "drum":
          this.tone(130, 0.18, "triangle", 0.09, 75);
          this.tone(165, 0.22, "triangle", 0.09, 85, 0.14);
          break;
        case "gateHurt":
          if (!this.throttle("gateHurt", 140)) return;
          this.tone(160, 0.2, "sawtooth", 0.08, 65);
          break;
        case "win":
          this.tone(523, 0.12, "triangle", 0.08);
          this.tone(659, 0.12, "triangle", 0.08, void 0, 0.11);
          this.tone(784, 0.12, "triangle", 0.08, void 0, 0.22);
          this.tone(1046, 0.28, "sine", 0.09, void 0, 0.33);
          break;
        case "lose":
          this.tone(320, 0.18, "sawtooth", 0.07, 220);
          this.tone(220, 0.32, "sawtooth", 0.075, 95, 0.18);
          break;
      }
    }
  };
  var sfx = new SfxManager();

  // src/config/palette.ts
  var PALETTE = {
    // 60% 主底色
    cream: "#F6EFE3",
    creamSoft: "#FAF6EE",
    creamDeep: "#EAE0CE",
    mint: "#A8D8B0",
    mintLight: "#CBEAD0",
    mintDeep: "#7EB688",
    mintForest: "#5C9267",
    // 30% 结构材质色
    wood: "#8A6D4B",
    woodDark: "#5B442C",
    woodLight: "#A88964",
    ink: "#35291E",
    inkSoft: "#635241",
    canvas: "#D9C7A7",
    canvasDeep: "#C2AD88",
    slate: "#9AA5A0",
    slateDark: "#6E7A75",
    slateLight: "#BCC5C1",
    // 10% 点睛高亮色
    coral: "#FF6B35",
    coralDark: "#D44D1C",
    coralSoft: "#FFE1D4",
    gold: "#FFC53D",
    goldDark: "#CF9211",
    goldSoft: "#FFF1C7",
    // 接地阴影与语义辅助色（全部约束在低饱和自然矿物色系内）
    contactShadow: "rgba(52, 74, 59, 0.35)",
    softShadow: "rgba(53, 41, 30, 0.16)",
    hpGreen: "#5D9E6A",
    hpWarn: "#E09A2B",
    hpDanger: "#D9542B",
    frostJade: "#84BEB4",
    poisonMoss: "#7DA352",
    shieldStone: "#7BA89E"
  };

  // src/config/heroes.ts
  var HERO_ORDER = ["shield", "ranger", "mage"];
  var HEROES = {
    shield: {
      id: "shield",
      slotKey: "hero_shield",
      name: "重甲盾卫",
      attrLabel: "力·前排镇关",
      roleTag: "高阻挡·护盾反伤",
      unlockDifficulty: 0,
      unlockCost: 0,
      baseHp: 680,
      baseAtk: 38,
      atkInterval: 0.92,
      range: 105,
      canHitAir: false,
      damageType: "physical",
      blockCap: 4,
      armor: 0.2,
      critRate: 0.08,
      ultName: "镇关金钟",
      ultDesc: "嘲讽聚拢三路前排，获45%最大生命护盾并震击周围，修城门6血",
      ultEnergyMax: 100,
      passiveDesc: "驻守车道阻挡4名地面敌军，横扫同时打击前方3名目标",
      promotions: [
        {
          id: "mingwang",
          heroId: "shield",
          name: "不动明王",
          tag: "反伤巨坦",
          desc: "阻挡+2，最大生命+45%，受击向周围反弹95%攻击的真实震伤，普攻回血",
          accent: PALETTE.gold
        },
        {
          id: "liedi",
          heroId: "shield",
          name: "裂地猛将",
          tag: "跨道震地",
          desc: "攻击+38%，普攻化为跨相邻车道的裂地冲击波（可震伤空中），每3击眩晕1秒",
          accent: PALETTE.coral
        }
      ]
    },
    ranger: {
      id: "ranger",
      slotKey: "hero_ranger",
      name: "追风游侠",
      attrLabel: "敏·点杀精英",
      roleTag: "远程连射·克空斩首",
      unlockDifficulty: 1,
      unlockCost: 100,
      baseHp: 400,
      baseAtk: 34,
      atkInterval: 0.56,
      range: 340,
      canHitAir: true,
      damageType: "physical",
      blockCap: 1,
      armor: 0.06,
      critRate: 0.2,
      ultName: "漫天箭雨",
      ultDesc: "向三路倾泻16支破甲箭雨，造成高频伤害并挂30%破甲易伤5秒",
      ultEnergyMax: 95,
      passiveDesc: "远程双连射优先锁定精英与飞行怪，对空中目标伤害+30%",
      promotions: [
        {
          id: "zhuifeng",
          heroId: "ranger",
          name: "追风神射",
          tag: "极速暴击",
          desc: "攻速+42%、暴击率+25%、暴伤+55%，普攻升为三连珠箭且暴击穿透后方",
          accent: PALETTE.gold
        },
        {
          id: "duying",
          heroId: "ranger",
          name: "毒影刺客",
          tag: "奇毒处决",
          desc: "箭矢附带2层无视护甲奇毒，对生命低于22%的普通/精英怪直接斩杀",
          accent: PALETTE.poisonMoss
        }
      ]
    },
    mage: {
      id: "mage",
      slotKey: "hero_mage",
      name: "玄雷方士",
      attrLabel: "智·群伤控场",
      roleTag: "法术溅射·天雷冰封",
      unlockDifficulty: 2,
      unlockCost: 160,
      baseHp: 380,
      baseAtk: 44,
      atkInterval: 0.88,
      range: 330,
      canHitAir: true,
      damageType: "magic",
      blockCap: 1,
      armor: 0.06,
      critRate: 0.14,
      ultName: "九霄天雷阵",
      ultDesc: "召唤4.5秒覆盖三路的天雷大阵，持续落雷轰击全场并麻痹敌人",
      ultEnergyMax: 100,
      passiveDesc: "法术灵弹命中产生范围溅射，天然克制重甲物免敌群",
      promotions: [
        {
          id: "leifa",
          heroId: "mage",
          name: "雷法真人",
          tag: "连锁神雷",
          desc: "普攻化为弹跳4目标的连锁闪电并挂25%感电易伤，大招落雷频率翻倍",
          accent: PALETTE.gold
        },
        {
          id: "bingpo",
          heroId: "mage",
          name: "冰魄术士",
          tag: "全场冰封",
          desc: "普攻范围霜冻减速38%，大招开启瞬间全场冰封2.2秒，对冰冻目标伤害+45%",
          accent: PALETTE.frostJade
        }
      ]
    }
  };
  var SKILL_CARDS = [
    // === 盾卫专属 9 张 ===
    { id: "sh_1", heroId: "shield", name: "玄甲叠锻", tag: "盾卫专属", desc: "盾卫最大生命+35%，护甲减伤+8%", maxStacks: 2, accent: PALETTE.wood },
    { id: "sh_2", heroId: "shield", name: "荆棘铁甲", tag: "盾卫专属", desc: "受击时向周围敌人反弹70%攻击力伤害", maxStacks: 2, accent: PALETTE.coral },
    { id: "sh_3", heroId: "shield", name: "八方横扫", tag: "盾卫专属", desc: "普攻横扫范围+40%，伤害+25%", maxStacks: 2, accent: PALETTE.gold },
    { id: "sh_4", heroId: "shield", name: "金钟罩城", tag: "盾卫专属", desc: "释放大招额外修复城门10血，护盾量+30%", maxStacks: 2, accent: PALETTE.mintForest },
    { id: "sh_5", heroId: "shield", name: "战意回春", tag: "盾卫专属", desc: "每秒自动回复4%最大生命", maxStacks: 2, accent: PALETTE.hpGreen },
    { id: "sh_6", heroId: "shield", name: "碎甲重锤", tag: "盾卫专属", desc: "普攻使目标受到物理伤害+20%，持续4秒", maxStacks: 1, accent: PALETTE.coral },
    { id: "sh_7", heroId: "shield", name: "镇岳威压", tag: "盾卫专属", desc: "盾卫所在车道敌人移速与攻速-22%", maxStacks: 1, accent: PALETTE.frostJade },
    { id: "sh_8", heroId: "shield", name: "屹立不倒", tag: "盾卫专属", desc: "阻挡上限+2，重整读秒缩短40%", maxStacks: 1, accent: PALETTE.wood },
    { id: "sh_9", heroId: "shield", name: "守关血誓", tag: "盾卫专属", desc: "盾卫每损失10%生命，攻击与攻速+6%", maxStacks: 1, accent: PALETTE.coral },
    // === 游侠专属 9 张 ===
    { id: "rg_1", heroId: "ranger", name: "疾风快弦", tag: "游侠专属", desc: "游侠攻速+26%", maxStacks: 2, accent: PALETTE.mintForest },
    { id: "rg_2", heroId: "ranger", name: "穿云利镞", tag: "游侠专属", desc: "游侠暴击率+16%，暴击伤害+35%", maxStacks: 2, accent: PALETTE.gold },
    { id: "rg_3", heroId: "ranger", name: "连珠箭匣", tag: "游侠专属", desc: "每次普攻额外多射出1支副箭", maxStacks: 2, accent: PALETTE.coral },
    { id: "rg_4", heroId: "ranger", name: "箭雨倾盆", tag: "游侠专属", desc: "大招箭雨箭矢数量+8，充能获取+25%", maxStacks: 2, accent: PALETTE.coral },
    { id: "rg_5", heroId: "ranger", name: "猎首重赏", tag: "游侠专属", desc: "游侠参与击杀精英或挑战BOSS额外爆20金币", maxStacks: 1, accent: PALETTE.gold },
    { id: "rg_6", heroId: "ranger", name: "淬毒羽箭", tag: "游侠专属", desc: "普攻附加1层奇毒并无视目标30%物免", maxStacks: 2, accent: PALETTE.poisonMoss },
    { id: "rg_7", heroId: "ranger", name: "穿杨贯日", tag: "游侠专属", desc: "箭矢直线穿透后方1名敌人", maxStacks: 1, accent: PALETTE.wood },
    { id: "rg_8", heroId: "ranger", name: "鹰眼锁定", tag: "游侠专属", desc: "全队连弩箭楼与游侠对精英/飞行伤害+28%", maxStacks: 1, accent: PALETTE.mintForest },
    { id: "rg_9", heroId: "ranger", name: "灵猿身法", tag: "游侠专属", desc: "游侠获得28%闪避率，换道后3秒攻速+30%", maxStacks: 1, accent: PALETTE.frostJade },
    // === 方士专属 9 张 ===
    { id: "mg_1", heroId: "mage", name: "灵爆扩界", tag: "方士专属", desc: "法术溅射半径+35%，伤害+22%", maxStacks: 2, accent: PALETTE.coral },
    { id: "mg_2", heroId: "mage", name: "引雷入体", tag: "方士专属", desc: "每次普攻有35%概率额外劈下1道落雷", maxStacks: 2, accent: PALETTE.gold },
    { id: "mg_3", heroId: "mage", name: "灵泉涌动", tag: "方士专属", desc: "大招充能速度+35%，开大回满自身生命", maxStacks: 2, accent: PALETTE.mintForest },
    { id: "mg_4", heroId: "mage", name: "感电破法", tag: "方士专属", desc: "方士与雷坛命中使目标受法术伤害+22%", maxStacks: 1, accent: PALETTE.gold },
    { id: "mg_5", heroId: "mage", name: "玄冰护体", tag: "方士专属", desc: "方士周围敌人减速30%，自身获30%生命护盾", maxStacks: 1, accent: PALETTE.frostJade },
    { id: "mg_6", heroId: "mage", name: "天雷延时", tag: "方士专属", desc: "九霄天雷阵持续时间+2秒，麻痹延长", maxStacks: 2, accent: PALETTE.coral },
    { id: "mg_7", heroId: "mage", name: "五行真解", tag: "方士专属", desc: "方士与法术塔可对魔免怪造成55%破法伤害", maxStacks: 1, accent: PALETTE.gold },
    { id: "mg_8", heroId: "mage", name: "奇门共鸣", tag: "方士专属", desc: "全场冰塔、雷坛、毒鼎攻速+20%", maxStacks: 2, accent: PALETTE.mintForest },
    { id: "mg_9", heroId: "mage", name: "星落连轰", tag: "方士专属", desc: "每第4次普攻释放双倍威力的天火灵弹", maxStacks: 1, accent: PALETTE.coral },
    // === 通用战术牌 6 张 ===
    { id: "cm_1", heroId: "common", name: "墨家机关术", tag: "通用强化", desc: "全场所有防御塔伤害+20%", maxStacks: 3, accent: PALETTE.wood },
    { id: "cm_2", heroId: "common", name: "鲁班巧簧", tag: "通用强化", desc: "全场所有防御塔攻速+16%", maxStacks: 3, accent: PALETTE.mintForest },
    { id: "cm_3", heroId: "common", name: "蜀锦钱庄", tag: "通用强化", desc: "立即获得30金币，每波利息封顶+12", maxStacks: 2, accent: PALETTE.gold },
    { id: "cm_4", heroId: "common", name: "神工开物", tag: "通用强化", desc: "立即随机获得2份锻造材料（含1份稀有）", maxStacks: 3, accent: PALETTE.coral },
    { id: "cm_5", heroId: "common", name: "铁索连城", tag: "通用强化", desc: "城门上限+25并立刻修复20血，兵营卫兵生命+30%", maxStacks: 2, accent: PALETTE.hpGreen },
    { id: "cm_6", heroId: "common", name: "斩将夺旗", tag: "通用强化", desc: "全队对精英、终极首领与挑战门BOSS伤害+26%", maxStacks: 2, accent: PALETTE.coral },
    // === 保底属性兵书 3 张（永不空选） ===
    { id: "tm_atk", heroId: "tome", name: "武侯攻伐卷", tag: "属性兵书", desc: "英雄与全塔攻击力+12%", maxStacks: 99, accent: PALETTE.coral },
    { id: "tm_spd", heroId: "tome", name: "神行疾战卷", tag: "属性兵书", desc: "英雄与全塔攻速+11%", maxStacks: 99, accent: PALETTE.gold },
    { id: "tm_hp", heroId: "tome", name: "固本培元卷", tag: "属性兵书", desc: "英雄最大生命+25%并回满，城门修复10血", maxStacks: 99, accent: PALETTE.hpGreen }
  ];

  // src/config/progression.ts
  var PET_ORDER = ["qilin", "xuanwu", "baihu"];
  var PETS = {
    qilin: {
      id: "qilin",
      name: "炎鬃幼麟",
      auraName: "疾火光环",
      desc: "跟随英雄提供攻速光环：英雄与同道防御塔攻速 +12%（每升1级+3.5%）",
      unlockCost: 0,
      accent: PALETTE.coral
    },
    xuanwu: {
      id: "xuanwu",
      name: "灵甲玄龟",
      auraName: "玄水护佑",
      desc: "英雄每秒回血 +2.5%（每级+0.7%），每波结束修复城门 4 血（每级+1）",
      unlockCost: 80,
      accent: PALETTE.mintForest
    },
    baihu: {
      id: "baihu",
      name: "霜啸白虎",
      auraName: "凛霜威压",
      desc: "英雄所在车道敌军移速 -18%（每级-3%），受全队伤害 +10%（每级+3%）",
      unlockCost: 120,
      accent: PALETTE.frostJade
    }
  };
  var TALENTS = [
    // 守备支
    { id: "t_gold", branch: "defense", name: "军资充盈", desc: "开局初始金币 +8 / 级", maxLevel: 3, baseCost: 30, costStep: 25 },
    { id: "t_gate", branch: "defense", name: "坚城铁壁", desc: "城门耐久上限 +12 / 级", maxLevel: 3, baseCost: 30, costStep: 25 },
    { id: "t_interest", branch: "defense", name: "蜀锦钱庄", desc: "每波利息封顶 +6 / 级", maxLevel: 3, baseCost: 40, costStep: 30 },
    { id: "t_refund", branch: "defense", name: "善贾精算", desc: "卖塔返还比例 +4% / 级", maxLevel: 3, baseCost: 45, costStep: 35 },
    // 兵工支
    { id: "t_phys", branch: "arsenal", name: "箭石精工", desc: "箭楼与石炮伤害 +8% / 级", maxLevel: 3, baseCost: 35, costStep: 30 },
    { id: "t_magic", branch: "arsenal", name: "奇门灵枢", desc: "冰塔/雷坛/毒鼎伤害 +8% / 级", maxLevel: 3, baseCost: 35, costStep: 30 },
    { id: "t_barracks", branch: "arsenal", name: "虎贲卫营", desc: "兵营卫兵生命与攻击 +12% / 级", maxLevel: 3, baseCost: 40, costStep: 30 },
    { id: "t_lucky", branch: "arsenal", name: "天工吉兆", desc: "召唤直接出 2★ 防御塔概率 +5% / 级", maxLevel: 3, baseCost: 55, costStep: 45 },
    // 将魂支
    { id: "t_hero", branch: "heroic", name: "将星砥砺", desc: "英雄生命与攻击 +8% / 级", maxLevel: 3, baseCost: 35, costStep: 30 },
    { id: "t_exp", branch: "heroic", name: "悟道神速", desc: "局内经验获取 +10% / 级", maxLevel: 3, baseCost: 40, costStep: 35 },
    { id: "t_trial", branch: "heroic", name: "试炼猎手", desc: "对挑战门BOSS伤害 +12% / 级", maxLevel: 3, baseCost: 45, costStep: 35 },
    { id: "t_forge", branch: "heroic", name: "洪炉赐宝", desc: "开局随机获赠锻造材料（满级必含稀有）", maxLevel: 2, baseCost: 65, costStep: 65 }
  ];
  var SAVE_STORAGE_KEY = "shudao_shouwei_save_v1";
  function createDefaultSave() {
    return {
      merit: 60,
      maxUnlockedDiff: 1,
      endlessUnlocked: false,
      bestEndlessWave: 0,
      unlockedHeroes: ["shield"],
      selectedHero: "shield",
      selectedDiff: 1,
      selectedPet: "qilin",
      unlockedPets: ["qilin"],
      petLevels: { qilin: 1, xuanwu: 1, baihu: 1 },
      talents: {},
      equipCodex: [],
      dailyClaims: {}
    };
  }
  function loadSaveData() {
    const def = createDefaultSave();
    try {
      if (typeof localStorage === "undefined") return def;
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return def;
      return {
        ...def,
        ...parsed,
        petLevels: { ...def.petLevels, ...parsed.petLevels || {} },
        talents: { ...parsed.talents || {} },
        unlockedHeroes: Array.isArray(parsed.unlockedHeroes) && parsed.unlockedHeroes.length > 0 ? parsed.unlockedHeroes : def.unlockedHeroes,
        unlockedPets: Array.isArray(parsed.unlockedPets) && parsed.unlockedPets.length > 0 ? parsed.unlockedPets : def.unlockedPets,
        equipCodex: Array.isArray(parsed.equipCodex) ? parsed.equipCodex : [],
        dailyClaims: parsed.dailyClaims && typeof parsed.dailyClaims === "object" ? parsed.dailyClaims : {}
      };
    } catch {
      return def;
    }
  }
  function persistSaveData(save) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
      }
    } catch {
    }
  }

  // src/config/equipments.ts
  var MATERIAL_ORDER = ["xuantie", "chitong", "longlin", "fengyu"];
  var MATERIALS = {
    xuantie: {
      id: "xuantie",
      name: "玄铁",
      shortName: "铁",
      color: PALETTE.slateDark,
      rare: false
    },
    chitong: {
      id: "chitong",
      name: "赤铜",
      shortName: "铜",
      color: PALETTE.coral,
      rare: false
    },
    longlin: {
      id: "longlin",
      name: "龙鳞",
      shortName: "鳞",
      color: PALETTE.mintForest,
      rare: true
    },
    fengyu: {
      id: "fengyu",
      name: "凤羽",
      shortName: "羽",
      color: PALETTE.goldDark,
      rare: true
    }
  };
  var EQUIP_ORDER = [
    "xuantie_armor",
    "lieshi_shield",
    "chitong_crossbow",
    "jinglei_seal",
    "longlin_blade",
    "fengyu_boots"
  ];
  var EQUIPMENTS = {
    xuantie_armor: {
      id: "xuantie_armor",
      name: "玄铁重铠",
      recipe: { xuantie: 2, chitong: 1 },
      setId: "zhenyue",
      desc: "英雄最大生命+45%，受击减伤+12%",
      codexBonusDesc: "图鉴永久：英雄最大生命+4%"
    },
    lieshi_shield: {
      id: "lieshi_shield",
      name: "裂石镇关盾",
      recipe: { xuantie: 2, longlin: 1 },
      setId: "zhenyue",
      desc: "英雄阻挡+1，受击震退反伤，每波修城门6血",
      codexBonusDesc: "图鉴永久：城门耐久上限+4"
    },
    chitong_crossbow: {
      id: "chitong_crossbow",
      name: "赤铜机巧弩",
      recipe: { chitong: 2, xuantie: 1 },
      desc: "英雄与全场防御塔攻速+18%",
      codexBonusDesc: "图鉴永久：全场防御塔攻速+2%"
    },
    jinglei_seal: {
      id: "jinglei_seal",
      name: "惊雷战技符",
      recipe: { chitong: 2, fengyu: 1 },
      desc: "大招充能速度+35%，法术与大招伤害+28%",
      codexBonusDesc: "图鉴永久：英雄大招伤害+4%"
    },
    longlin_blade: {
      id: "longlin_blade",
      name: "龙鳞破阵刃",
      recipe: { longlin: 2, xuantie: 1 },
      setId: "longfeng",
      desc: "英雄攻击+38%，暴击率+18%",
      codexBonusDesc: "图鉴永久：英雄攻击力+3%"
    },
    fengyu_boots: {
      id: "fengyu_boots",
      name: "凤羽踏云靴",
      recipe: { fengyu: 2, chitong: 1 },
      setId: "longfeng",
      desc: "换道移速翻倍，全队对精英与首领伤害+22%",
      codexBonusDesc: "图鉴永久：对首领伤害+3%"
    }
  };
  var EQUIP_SETS = {
    zhenyue: {
      id: "zhenyue",
      name: "镇岳两件套",
      pieces: ["xuantie_armor", "lieshi_shield"],
      bonusDesc: "英雄生命再+25%，场上所有兵营卫兵获得30%减伤光环"
    },
    longfeng: {
      id: "longfeng",
      name: "龙凤两件套",
      pieces: ["longlin_blade", "fengyu_boots"],
      bonusDesc: "英雄攻击附带18%无视免疫的真火伤害，击败精英额外+15金"
    }
  };

  // src/config/towers.ts
  var TOWER_ORDER = [
    "arrow",
    "cannon",
    "ice",
    "thunder",
    "poison",
    "barracks"
  ];
  var TOWERS = {
    arrow: {
      id: "arrow",
      slotKey: "tower_arrow",
      name: "连弩箭楼",
      shortName: "箭楼",
      roleTag: "单体点射·对空",
      damageType: "physical",
      canHitAir: true,
      baseAtk: 24,
      atkInterval: 0.68,
      splashRadius: 0,
      chainCount: 1,
      star3Perk: "3★破甲重矢：每3击造成1.85倍伤害并额外破盾",
      accent: PALETTE.wood
    },
    cannon: {
      id: "cannon",
      slotKey: "tower_cannon",
      name: "轰天石炮",
      shortName: "石炮",
      roleTag: "范围溅射·群伤",
      damageType: "physical",
      canHitAir: false,
      baseAtk: 42,
      atkInterval: 1.45,
      splashRadius: 72,
      chainCount: 1,
      star3Perk: "3★震岳碎石：溅射中心附带0.45秒眩晕与微击退",
      accent: PALETTE.coral
    },
    ice: {
      id: "ice",
      slotKey: "tower_ice",
      name: "玄冰奇塔",
      shortName: "冰塔",
      roleTag: "寒霜减速·控场",
      damageType: "magic",
      canHitAir: true,
      baseAtk: 17,
      atkInterval: 0.95,
      splashRadius: 44,
      chainCount: 1,
      star3Perk: "3★寒魄凝冰：命中25%概率冰封敌人1.1秒且易伤+15%",
      accent: PALETTE.frostJade
    },
    thunder: {
      id: "thunder",
      slotKey: "tower_thunder",
      name: "天雷法坛",
      shortName: "雷坛",
      roleTag: "连锁闪电·破甲",
      damageType: "magic",
      canHitAir: true,
      baseAtk: 22,
      atkInterval: 1.05,
      splashRadius: 0,
      chainCount: 3,
      star3Perk: "3★九霄引雷：弹跳目标+2并附加15%感电易伤",
      accent: PALETTE.gold
    },
    poison: {
      id: "poison",
      slotKey: "tower_poison",
      name: "瘴雾毒鼎",
      shortName: "毒鼎",
      roleTag: "叠毒禁疗·持续",
      damageType: "magic",
      canHitAir: true,
      baseAtk: 14,
      atkInterval: 0.92,
      splashRadius: 48,
      chainCount: 1,
      star3Perk: "3★瘟瘴扩散：中毒目标阵亡向周围传染2层奇毒并封禁回血",
      accent: PALETTE.poisonMoss
    },
    barracks: {
      id: "barracks",
      slotKey: "tower_barracks",
      name: "蜀道兵营",
      shortName: "兵营",
      roleTag: "召唤卫兵·堵路",
      damageType: "physical",
      canHitAir: false,
      baseAtk: 20,
      atkInterval: 5.6,
      splashRadius: 0,
      chainCount: 1,
      star3Perk: "3★白毦重卫：卫兵生命与攻击+45%，登场嘲讽阻挡+1",
      accent: PALETTE.mintForest
    }
  };
  function getTowerStarMultiplier(star) {
    const table = [1, 1, 2.15, 4.65, 9.8, 20.5];
    return table[Math.max(1, Math.min(5, star))] || 1;
  }

  // src/config/waves.ts
  var AFFIXES = {
    fast: {
      id: "fast",
      name: "疾行",
      shortTag: "快",
      color: PALETTE.goldDark,
      desc: "移速提升45%，冲阵极快"
    },
    flying: {
      id: "flying",
      name: "飞行",
      shortTag: "空",
      color: PALETTE.frostJade,
      desc: "低空掠阵，地面近战与石炮无法命中，可直接飞越城前阻挡"
    },
    magic_immune: {
      id: "magic_immune",
      name: "魔免",
      shortTag: "魔免",
      color: PALETTE.slateDark,
      desc: "减免80%法术伤害，需靠箭楼、石炮、兵营或物理英雄击破"
    },
    phys_immune: {
      id: "phys_immune",
      name: "物免",
      shortTag: "物免",
      color: PALETTE.wood,
      desc: "减免80%物理伤害，需靠雷坛、冰塔、毒鼎或法术真伤击破"
    },
    shield: {
      id: "shield",
      name: "护盾",
      shortTag: "盾",
      color: PALETTE.shieldStone,
      desc: "登场自带55%最大生命护盾"
    },
    split: {
      id: "split",
      name: "分裂",
      shortTag: "裂",
      color: PALETTE.mintForest,
      desc: "阵亡时在原地分裂出2只迅捷小魔卒"
    },
    healer: {
      id: "healer",
      name: "治疗",
      shortTag: "疗",
      color: PALETTE.hpGreen,
      desc: "每2秒为周围友军回复生命（中毒期间治疗失效）"
    }
  };
  var DIFFICULTIES = [
    {
      level: 1,
      name: "难1·初守剑门",
      subtitle: "新手友好 · 前3波纯教学，第5波首见精英",
      hpMult: 1,
      atkMult: 1,
      speedMult: 1,
      rewardMult: 1,
      unlockedAffixes: ["fast", "shield"],
      introNote: "词缀：疾行 / 护盾"
    },
    {
      level: 2,
      name: "难2·飞鸢掠峡",
      subtitle: "引入飞行与分裂怪，考验防空与AOE配置",
      hpMult: 1.38,
      atkMult: 1.2,
      speedMult: 1.05,
      rewardMult: 1.35,
      unlockedAffixes: ["fast", "shield", "flying", "split"],
      introNote: "新增词缀：飞行 / 分裂"
    },
    {
      level: 3,
      name: "难3·重甲迷阵",
      subtitle: "引入物免铁卫，需物理与法术混合布阵",
      hpMult: 1.82,
      atkMult: 1.4,
      speedMult: 1.08,
      rewardMult: 1.75,
      unlockedAffixes: ["fast", "shield", "flying", "split", "phys_immune"],
      introNote: "新增词缀：物免"
    },
    {
      level: 4,
      name: "难4·破法魔潮",
      subtitle: "引入魔免魔像，考验多系塔位协同",
      hpMult: 2.35,
      atkMult: 1.65,
      speedMult: 1.12,
      rewardMult: 2.2,
      unlockedAffixes: ["fast", "shield", "flying", "split", "phys_immune", "magic_immune"],
      introNote: "新增词缀：魔免"
    },
    {
      level: 5,
      name: "难5·九幽决战",
      subtitle: "全词缀解锁 + 随军巫医回血，需毒鼎禁疗与挑战神装",
      hpMult: 3.05,
      atkMult: 1.95,
      speedMult: 1.15,
      rewardMult: 2.8,
      unlockedAffixes: ["fast", "shield", "flying", "split", "phys_immune", "magic_immune", "healer"],
      introNote: "全7大词缀齐出（含治疗巫医）"
    }
  ];
  var CHALLENGE_BOSSES = [
    {
      tier: 1,
      name: "玄甲镇狱兽",
      ticketCost: 22,
      timeLimit: 20,
      hp: 620,
      atk: 24,
      rewardGold: 45,
      rewardExp: 95,
      rareDrops: 2,
      soulReward: 15
    },
    {
      tier: 2,
      name: "赤焰穷奇兽",
      ticketCost: 34,
      timeLimit: 20,
      hp: 1280,
      atk: 38,
      rewardGold: 70,
      rewardExp: 150,
      rareDrops: 2,
      soulReward: 25
    },
    {
      tier: 3,
      name: "惊雷饕餮王",
      ticketCost: 48,
      timeLimit: 20,
      hp: 2250,
      atk: 54,
      rewardGold: 105,
      rewardExp: 220,
      rareDrops: 3,
      soulReward: 35
    },
    {
      tier: 4,
      name: "太古混沌尊",
      ticketCost: 64,
      timeLimit: 20,
      hp: 3600,
      atk: 72,
      rewardGold: 150,
      rewardExp: 310,
      rareDrops: 3,
      soulReward: 50
    }
  ];
  function buildWaveDef(waveNum, difficultyLevel) {
    const diff = DIFFICULTIES[Math.max(0, Math.min(DIFFICULTIES.length - 1, difficultyLevel - 1))];
    const allowed = new Set(diff.unlockedAffixes);
    const pickAffixes = (candidates) => candidates.filter((a) => allowed.has(a));
    if (waveNum <= 3) {
      const counts = [6, 8, 10];
      const hpMults = [0.78, 0.92, 1.08];
      return {
        wave: waveNum,
        title: `第${waveNum}波 · 前哨试探`,
        isElite: false,
        isBoss: false,
        rewardGold: 18 + waveNum * 4,
        groups: [
          {
            archetype: "grunt",
            count: counts[waveNum - 1],
            affixes: [],
            hpMult: hpMults[waveNum - 1],
            speedMult: 0.92
          }
        ]
      };
    }
    if (waveNum === 4) {
      return {
        wave: 4,
        title: "第4波 · 轻骑急袭",
        isElite: false,
        isBoss: false,
        rewardGold: 32,
        groups: [
          { archetype: "grunt", count: 7, affixes: [], hpMult: 1.25, speedMult: 1 },
          { archetype: "runner", count: 5, affixes: pickAffixes(["fast"]), hpMult: 1, speedMult: 1.2 }
        ]
      };
    }
    if (waveNum === 5) {
      return {
        wave: 5,
        title: "第5波 · 精英先锋",
        isElite: true,
        isBoss: false,
        rewardGold: 48,
        groups: [
          { archetype: "grunt", count: 8, affixes: [], hpMult: 1.4, speedMult: 1 },
          { archetype: "elite", count: 1, affixes: pickAffixes(["shield"]), hpMult: 5.8, speedMult: 0.8 }
        ]
      };
    }
    if (waveNum === 6) {
      return {
        wave: 6,
        title: "第6波 · 飞羽奇袭",
        isElite: false,
        isBoss: false,
        rewardGold: 38,
        groups: [
          { archetype: "grunt", count: 8, affixes: pickAffixes(["split"]), hpMult: 1.55, speedMult: 1 },
          {
            archetype: allowed.has("flying") ? "flyer" : "runner",
            count: 5,
            affixes: pickAffixes(["flying"]),
            hpMult: 1.3,
            speedMult: 1.12
          }
        ]
      };
    }
    if (waveNum === 7) {
      return {
        wave: 7,
        title: "第7波 · 铁甲压境",
        isElite: false,
        isBoss: false,
        rewardGold: 42,
        groups: [
          {
            archetype: "brute",
            count: 6,
            affixes: pickAffixes(["phys_immune", "shield"]).slice(0, 1),
            hpMult: 2.05,
            speedMult: 0.88
          },
          { archetype: "runner", count: 6, affixes: pickAffixes(["fast"]), hpMult: 1.45, speedMult: 1.22 }
        ]
      };
    }
    if (waveNum === 8) {
      return {
        wave: 8,
        title: "第8波 · 破法魔影",
        isElite: false,
        isBoss: false,
        rewardGold: 45,
        groups: [
          {
            archetype: "brute",
            count: 6,
            affixes: pickAffixes(["magic_immune", "split"]).slice(0, 1),
            hpMult: 2.25,
            speedMult: 0.92
          },
          {
            archetype: "shaman",
            count: 4,
            affixes: pickAffixes(["healer"]),
            hpMult: 1.75,
            speedMult: 0.95
          }
        ]
      };
    }
    if (waveNum === 9) {
      return {
        wave: 9,
        title: "第9波 · 三路合围",
        isElite: false,
        isBoss: false,
        rewardGold: 48,
        groups: [
          { archetype: "grunt", count: 9, affixes: pickAffixes(["split"]), hpMult: 2.2, speedMult: 1.05 },
          {
            archetype: allowed.has("flying") ? "flyer" : "runner",
            count: 6,
            affixes: pickAffixes(["flying", "fast"]).slice(0, 1),
            hpMult: 1.85,
            speedMult: 1.18
          }
        ]
      };
    }
    if (waveNum === 10) {
      return {
        wave: 10,
        title: "第10波 · 双煞统领",
        isElite: true,
        isBoss: false,
        rewardGold: 68,
        groups: [
          { archetype: "brute", count: 6, affixes: pickAffixes(["shield"]), hpMult: 2.5, speedMult: 0.92 },
          {
            archetype: "elite",
            count: 2,
            affixes: pickAffixes(["shield", "fast"]).slice(0, 2),
            hpMult: 8.5,
            speedMult: 0.85
          }
        ]
      };
    }
    if (waveNum >= 11 && waveNum <= 14) {
      const step = waveNum - 10;
      const waveTitles = ["疾风破阵", "巫咒冥潮", "重铠洪流", "终战前夜"];
      const g1Affix = step === 1 ? pickAffixes(["fast", "flying"]).slice(0, 1) : step === 2 ? pickAffixes(["phys_immune", "healer"]).slice(0, 1) : step === 3 ? pickAffixes(["magic_immune", "shield"]).slice(0, 1) : pickAffixes(["split", "shield"]).slice(0, 2);
      return {
        wave: waveNum,
        title: `第${waveNum}波 · ${waveTitles[step - 1]}`,
        isElite: step === 4,
        isBoss: false,
        rewardGold: 52 + step * 5,
        groups: [
          {
            archetype: step % 2 === 1 && allowed.has("flying") ? "flyer" : "brute",
            count: 7 + step,
            affixes: g1Affix,
            hpMult: 2.7 + step * 0.45,
            speedMult: 1.02 + step * 0.03
          },
          {
            archetype: step >= 2 ? "shaman" : "runner",
            count: 5 + step,
            affixes: pickAffixes(step >= 2 ? ["healer", "fast"] : ["fast", "split"]).slice(0, 1),
            hpMult: 2.3 + step * 0.4,
            speedMult: 1.1
          }
        ]
      };
    }
    if (waveNum === 15) {
      return {
        wave: 15,
        title: "第15波 · 九幽魔尊降临",
        isElite: true,
        isBoss: true,
        rewardGold: 120,
        groups: [
          {
            archetype: "brute",
            count: 6,
            affixes: pickAffixes(["shield", "healer"]).slice(0, 1),
            hpMult: 4.2,
            speedMult: 0.96
          },
          {
            archetype: "elite",
            count: 2,
            affixes: pickAffixes(["fast", "phys_immune"]).slice(0, 1),
            hpMult: 10.5,
            speedMult: 0.9
          },
          {
            archetype: "boss",
            count: 1,
            affixes: ["shield"],
            hpMult: 38,
            speedMult: 0.66
          }
        ]
      };
    }
    const extra = waveNum - 15;
    const scale = Math.pow(1.17, extra) * 4.2;
    const isMilestoneBoss = waveNum % 5 === 0;
    const allAffixes = ["fast", "flying", "phys_immune", "magic_immune", "shield", "split", "healer"];
    const rotA = allAffixes[waveNum % allAffixes.length];
    const rotB = allAffixes[(waveNum + 3) % allAffixes.length];
    const groups = [
      {
        archetype: rotA === "flying" ? "flyer" : "brute",
        count: Math.min(16, 9 + Math.floor(extra / 2)),
        affixes: [rotA],
        hpMult: scale,
        speedMult: Math.min(1.45, 1.05 + extra * 0.015)
      },
      {
        archetype: rotB === "healer" ? "shaman" : "runner",
        count: Math.min(14, 7 + Math.floor(extra / 3)),
        affixes: [rotB],
        hpMult: scale * 0.85,
        speedMult: Math.min(1.5, 1.12 + extra * 0.015)
      }
    ];
    if (isMilestoneBoss) {
      groups.push({
        archetype: "boss",
        count: 1,
        affixes: ["shield", rotA === "shield" ? "fast" : rotA],
        hpMult: scale * 8.5,
        speedMult: 0.72
      });
    }
    return {
      wave: waveNum,
      title: isMilestoneBoss ? `无尽第${waveNum}波 · 魔尊再临` : `无尽第${waveNum}波 · 怒潮不息`,
      isElite: true,
      isBoss: isMilestoneBoss,
      rewardGold: 75 + Math.min(90, extra * 4),
      groups
    };
  }

  // src/core/engine.ts
  var nextUid = 1;
  function allocUid() {
    return nextUid++;
  }
  var DEFAULT_RULES = {
    duration: 0,
    difficulty: 1,
    endless: 0,
    maxWaves: 15,
    gateMaxHp: 100,
    startGold: 65,
    summonCost: 10,
    summonCostStep: 5,
    interestRate: 0.1,
    interestCap: 30,
    prepSeconds: 8,
    enemyHpScale: 1,
    enemySpeedScale: 1
  };
  function resolveGameRules(raw) {
    const out = { ...DEFAULT_RULES };
    if (!raw) return out;
    Object.keys(DEFAULT_RULES).forEach((k) => {
      const v = Number(raw[k]);
      if (Number.isFinite(v)) {
        out[k] = v;
      }
    });
    return out;
  }
  function expRequiredForLevel(level) {
    if (level < 10) {
      return Math.round(34 + (level - 1) * 16 + Math.max(0, level - 4) * 5);
    }
    return Math.round(215 + (level - 10) * 48);
  }
  function watchRewardAd(state, slot, onReward) {
    const winAny = typeof window !== "undefined" ? window : {};
    const gameObj = winAny.GAME || {};
    const fn = gameObj.watchRewardedAd;
    if (typeof fn === "function") {
      fn(slot, () => {
        onReward();
      });
    } else {
      showToast(state, "首发限免：奖励已直接发放！");
      onReward();
    }
  }
  function showToast(state, text) {
    state.toastText = text;
    state.toastTimer = 2.2;
  }
  function addFloater(state, x, y, text, color = PALETTE.ink, size = 13) {
    if (state.floaters.length >= 36) {
      state.floaters.shift();
    }
    state.floaters.push({ x, y, text, color, size, age: 0, life: 0.9 });
  }
  function addParticles(state, x, y, color, count, speed = 95) {
    for (let i = 0; i < count; i++) {
      if (state.particles.length >= 120) break;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 2.8,
        color,
        age: 0,
        life: 0.26 + Math.random() * 0.3
      });
    }
  }
  function addImpactEffect(state, kind, x, y, radius, color, life = 0.36, angle = 0) {
    if (state.effects.length >= 42) {
      state.effects.shift();
    }
    state.effects.push({ kind, x, y, radius, angle, color, age: 0, life });
  }
  function spawnProjectile(state, opts) {
    if (state.projectiles.length >= 96) return;
    const totalDist = Math.max(12, Math.hypot(opts.tx - opts.x, opts.ty - opts.y));
    const angle = Math.atan2(opts.ty - opts.y, opts.tx - opts.x);
    state.projectiles.push({
      x: opts.x,
      y: opts.y,
      groundX: opts.x,
      groundY: opts.y,
      startX: opts.x,
      startY: opts.y,
      tx: opts.tx,
      ty: opts.ty,
      targetUid: opts.targetUid,
      speed: opts.speed,
      traveled: 0,
      totalDist,
      arcHeight: opts.arcHeight || 0,
      angle,
      spin: 0,
      spinSpeed: opts.spinSpeed || 0,
      trailTimer: 0,
      damage: opts.damage,
      damageType: opts.damageType,
      splashRadius: opts.splashRadius,
      color: opts.color,
      kind: opts.kind,
      star: opts.star,
      pierceLeft: opts.pierceLeft || 0,
      chainBounces: opts.chainBounces || 0,
      applyFreezeChance: opts.applyFreezeChance || 0,
      applyPoisonStacks: opts.applyPoisonStacks || 0,
      applyStun: opts.applyStun || 0,
      applyVuln: opts.applyVuln || 0,
      fromHero: !!opts.fromHero
    });
  }
  function createInitialHero(heroId, L) {
    const def = HEROES[heroId];
    return {
      id: heroId,
      promotion: null,
      lane: 1,
      x: L.laneCenters[1],
      y: L.heroY,
      hp: def.baseHp,
      maxHp: def.baseHp,
      shield: 0,
      atk: def.baseAtk,
      atkCooldown: 0.2,
      shotCount: 0,
      ultEnergy: 35,
      ultMax: def.ultEnergyMax,
      ultActiveTimer: 0,
      ultTickTimer: 0,
      respawnTimer: 0,
      inChallenge: false,
      laneBuffTimer: 0,
      recoil: 0,
      hurtFlash: 0,
      level: 1,
      exp: 0,
      expToNext: expRequiredForLevel(1)
    };
  }
  function createRuntimeState(rules, L) {
    const save = loadSaveData();
    const heroId = save.selectedHero || "shield";
    return {
      rules,
      save,
      phase: "title",
      titleModal: "none",
      battleModal: "none",
      modalGuard: 0,
      restartGuard: 0,
      muted: false,
      speedMult: 1,
      endlessMode: rules.endless > 0,
      trialHeroId: null,
      fps: 60,
      elapsed: 0,
      matchTimer: 0,
      shake: 0,
      wave: 1,
      subPhase: "prep",
      prepTimer: rules.prepSeconds,
      gold: rules.startGold,
      summonCount: 0,
      freeSummonCooldownWaves: 0,
      gateHp: rules.gateMaxHp,
      gateMaxHp: rules.gateMaxHp,
      reviveUsed: false,
      rerollCount: 0,
      hero: createInitialHero(heroId, L),
      petId: save.selectedPet || "qilin",
      towers: new Array(12).fill(null),
      soldiers: [],
      enemies: [],
      spawnQueue: [],
      spawnClock: 0,
      projectiles: [],
      effects: [],
      arcs: [],
      particles: [],
      floaters: [],
      cardStacks: {},
      pendingLevelUps: 0,
      pendingPromotion: false,
      currentCardChoices: [],
      rerollAdUsedThisModal: false,
      materials: { xuantie: 0, chitong: 0, longlin: 0, fengyu: 0 },
      craftedEquips: [],
      challenge: {
        unlocked: false,
        active: false,
        tierIndex: 0,
        bossHp: 600,
        bossMaxHp: 600,
        bossAtkCooldown: 1,
        timer: 0,
        cooldownWaves: 0,
        bossHurtFlash: 0,
        lastResultNote: "第3波开启试炼秘境"
      },
      drag: null,
      kills: 0,
      challengesWon: 0,
      settlement: null,
      toastText: "",
      toastTimer: 0
    };
  }
  function getTalentLevel(state, talentId) {
    return state.save.talents[talentId] || 0;
  }
  function getCardStack(state, cardId) {
    return state.cardStacks[cardId] || 0;
  }
  function hasEquip(state, equipId) {
    return state.craftedEquips.includes(equipId);
  }
  function hasEquipSet(state, setId) {
    const pieces = EQUIP_SETS[setId].pieces;
    return hasEquip(state, pieces[0]) && hasEquip(state, pieces[1]);
  }
  function getCodexBonus(state) {
    const c = new Set(state.save.equipCodex);
    return {
      heroHpPct: c.has("xuantie_armor") ? 0.04 : 0,
      gateFlat: c.has("lieshi_shield") ? 4 : 0,
      towerSpdPct: c.has("chitong_crossbow") ? 0.02 : 0,
      ultDmgPct: c.has("jinglei_seal") ? 0.04 : 0,
      heroAtkPct: c.has("longlin_blade") ? 0.03 : 0,
      bossDmgPct: c.has("fengyu_boots") ? 0.03 : 0
    };
  }
  function getCurrentSummonCost(state) {
    return state.rules.summonCost + state.summonCount * state.rules.summonCostStep;
  }
  function getSellRefundRatio(state) {
    return Math.min(0.85, 0.7 + getTalentLevel(state, "t_refund") * 0.04);
  }
  function getInterestCap(state) {
    return state.rules.interestCap + getTalentLevel(state, "t_interest") * 6 + getCardStack(state, "cm_3") * 12;
  }
  function computeExpectedInterest(state) {
    return Math.min(getInterestCap(state), Math.floor(state.gold * state.rules.interestRate));
  }
  function recalcHeroStats(state, healRatio = 0) {
    const hero = state.hero;
    const def = HEROES[hero.id];
    const codex = getCodexBonus(state);
    const lvScale = 1 + (hero.level - 1) * 0.09;
    let hpMult = lvScale * (1 + getTalentLevel(state, "t_hero") * 0.08 + codex.heroHpPct) * (1 + getCardStack(state, "tm_hp") * 0.25) * (1 + getCardStack(state, "sh_1") * 0.35);
    if (hero.promotion === "mingwang") hpMult *= 1.45;
    if (hasEquip(state, "xuantie_armor")) hpMult *= 1.45;
    if (hasEquipSet(state, "zhenyue")) hpMult *= 1.25;
    let atkMult = lvScale * (1 + getTalentLevel(state, "t_hero") * 0.08 + codex.heroAtkPct) * (1 + getCardStack(state, "tm_atk") * 0.12);
    if (hero.promotion === "liedi") atkMult *= 1.38;
    if (hasEquip(state, "longlin_blade")) atkMult *= 1.38;
    if (hero.id === "shield" && getCardStack(state, "sh_9") > 0) {
      const lostTenPct = Math.floor((1 - hero.hp / Math.max(1, hero.maxHp)) * 100 / 10);
      atkMult *= 1 + Math.max(0, lostTenPct) * 0.06;
    }
    const prevMax = Math.max(1, hero.maxHp);
    const ratio = hero.hp / prevMax;
    hero.maxHp = Math.round(def.baseHp * hpMult);
    hero.atk = Math.round(def.baseAtk * atkMult);
    hero.hp = Math.min(hero.maxHp, Math.round(hero.maxHp * Math.max(ratio, healRatio)));
  }
  function getHeroBlockCap(state) {
    const def = HEROES[state.hero.id];
    let cap = def.blockCap;
    if (state.hero.promotion === "mingwang") cap += 2;
    cap += getCardStack(state, "sh_8") * 2;
    if (hasEquip(state, "lieshi_shield")) cap += 1;
    return cap;
  }
  function getHeroAttackInterval(state) {
    const hero = state.hero;
    const def = HEROES[hero.id];
    const petLv = state.save.petLevels[state.petId] || 1;
    let spdBonus = getCardStack(state, "tm_spd") * 0.11 + getCardStack(state, "rg_1") * 0.26 + (hasEquip(state, "chitong_crossbow") ? 0.18 : 0);
    if (state.petId === "qilin") {
      spdBonus += 0.12 + (petLv - 1) * 0.035;
    }
    if (hero.promotion === "zhuifeng") spdBonus += 0.42;
    if (hero.laneBuffTimer > 0) {
      if (hasEquip(state, "fengyu_boots")) spdBonus += 0.35;
      if (getCardStack(state, "rg_9") > 0) spdBonus += 0.3;
    }
    if (hero.id === "shield" && getCardStack(state, "sh_9") > 0) {
      const lostTenPct = Math.floor((1 - hero.hp / Math.max(1, hero.maxHp)) * 100 / 10);
      spdBonus += Math.max(0, lostTenPct) * 0.06;
    }
    return Math.max(0.2, def.atkInterval / (1 + spdBonus));
  }
  function startNewMatch(state, L, emitPhase) {
    const heroId = state.trialHeroId || state.save.selectedHero || "shield";
    const codex = getCodexBonus(state);
    state.phase = "playing";
    state.titleModal = "none";
    state.battleModal = "none";
    state.modalGuard = 0;
    state.restartGuard = 0;
    state.elapsed = 0;
    state.matchTimer = state.rules.duration > 0 ? state.rules.duration : 0;
    state.shake = 0;
    state.wave = 1;
    state.subPhase = "prep";
    state.prepTimer = state.rules.prepSeconds;
    state.gold = state.rules.startGold + getTalentLevel(state, "t_gold") * 8;
    state.summonCount = 0;
    state.freeSummonCooldownWaves = 0;
    state.gateMaxHp = state.rules.gateMaxHp + getTalentLevel(state, "t_gate") * 12 + codex.gateFlat;
    state.gateHp = state.gateMaxHp;
    state.reviveUsed = false;
    state.rerollCount = 0;
    state.hero = createInitialHero(heroId, L);
    state.petId = state.save.selectedPet || "qilin";
    state.towers = new Array(12).fill(null);
    state.soldiers = [];
    state.enemies = [];
    state.spawnQueue = [];
    state.spawnClock = 0;
    state.projectiles = [];
    state.effects = [];
    state.arcs = [];
    state.particles = [];
    state.floaters = [];
    state.cardStacks = {};
    state.pendingLevelUps = 0;
    state.pendingPromotion = false;
    state.currentCardChoices = [];
    state.rerollAdUsedThisModal = false;
    state.materials = { xuantie: 0, chitong: 0, longlin: 0, fengyu: 0 };
    state.craftedEquips = [];
    const forgeLv = getTalentLevel(state, "t_forge");
    if (forgeLv >= 1) {
      const commonPick = Math.random() < 0.5 ? "xuantie" : "chitong";
      state.materials[commonPick] += 1;
    }
    if (forgeLv >= 2) {
      const rarePick = Math.random() < 0.5 ? "longlin" : "fengyu";
      state.materials[rarePick] += 1;
    }
    const boss0 = CHALLENGE_BOSSES[0];
    state.challenge = {
      unlocked: false,
      active: false,
      tierIndex: 0,
      bossHp: boss0.hp,
      bossMaxHp: boss0.hp,
      bossAtkCooldown: 1.1,
      timer: 0,
      cooldownWaves: 0,
      bossHurtFlash: 0,
      lastResultNote: "第3波开启试炼秘境"
    };
    state.drag = null;
    state.kills = 0;
    state.challengesWon = 0;
    state.settlement = null;
    recalcHeroStats(state, 1);
    showToast(
      state,
      state.endlessMode ? "无尽冲榜开启：坚守更多波次！" : `守卫蜀道 · 难${state.save.selectedDiff}：召唤合成防御塔，拖动英雄换道堵漏！`
    );
    if (emitPhase) emitPhase();
  }
  function summonRandomTower(state, L, free = false) {
    const emptyIndices = [];
    for (let i = 0; i < 12; i++) {
      if (!state.towers[i]) emptyIndices.push(i);
    }
    if (emptyIndices.length === 0) {
      showToast(state, "塔位已满：拖动两个同款同星塔合成，或向下拖出售！");
      return false;
    }
    const cost = free ? 0 : getCurrentSummonCost(state);
    if (!free && state.gold < cost) {
      showToast(state, `军饷不足（需 ${cost} 金）`);
      return false;
    }
    if (!free) {
      state.gold -= cost;
      state.summonCount += 1;
    }
    emptyIndices.sort((a, b) => {
      const colA = a % 4;
      const colB = b % 4;
      const scoreA = colA === 1 || colA === 2 ? 0 : 1;
      const scoreB = colB === 1 || colB === 2 ? 0 : 1;
      return scoreA - scoreB || Math.random() - 0.5;
    });
    const slotIndex = emptyIndices[0];
    const towerId = TOWER_ORDER[Math.floor(Math.random() * TOWER_ORDER.length)];
    const luckyChance = getTalentLevel(state, "t_lucky") * 0.05;
    const star = Math.random() < luckyChance ? 2 : 1;
    state.towers[slotIndex] = {
      uid: allocUid(),
      slotIndex,
      id: towerId,
      star,
      investedGold: free ? state.rules.summonCost : cost,
      cooldown: towerId === "barracks" ? 0.5 : 0.2,
      shotCount: 0,
      recoil: 0,
      muzzleFlash: 0,
      fireAngle: Math.PI * 0.5
    };
    const slot = L.towerSlots[slotIndex];
    if (slot) {
      addParticles(state, slot.cx, slot.cy, star >= 2 ? PALETTE.gold : PALETTE.mintDeep, 12);
      addFloater(
        state,
        slot.cx,
        slot.cy - 16,
        `${star}★${TOWERS[towerId].shortName}`,
        star >= 2 ? PALETTE.coralDark : PALETTE.ink,
        12
      );
    }
    sfx.play("summon");
    return true;
  }
  function mergeOrSwapTowers(state, fromIdx, toIdx, L) {
    if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= 12 || toIdx < 0 || toIdx >= 12) return false;
    const src = state.towers[fromIdx];
    if (!src) return false;
    const dst = state.towers[toIdx];
    if (!dst) {
      src.slotIndex = toIdx;
      state.towers[toIdx] = src;
      state.towers[fromIdx] = null;
      reassignBarracksSoldiers(state, fromIdx, toIdx, L);
      sfx.play("tap");
      return true;
    }
    if (dst.id === src.id && dst.star === src.star && dst.star < 5) {
      dst.star += 1;
      dst.investedGold += src.investedGold;
      dst.cooldown = Math.min(dst.cooldown, 0.2);
      state.towers[fromIdx] = null;
      state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== fromIdx);
      const slot = L.towerSlots[toIdx];
      if (slot) {
        addParticles(state, slot.cx, slot.cy, PALETTE.gold, 18, 120);
        addFloater(
          state,
          slot.cx,
          slot.cy - 20,
          dst.star === 3 ? `3★特效解锁！` : `升至 ${dst.star}★！`,
          PALETTE.coralDark,
          14
        );
      }
      sfx.play("merge");
      return true;
    }
    src.slotIndex = toIdx;
    dst.slotIndex = fromIdx;
    state.towers[toIdx] = src;
    state.towers[fromIdx] = dst;
    reassignBarracksSoldiers(state, fromIdx, toIdx, L);
    sfx.play("tap");
    return true;
  }
  function reassignBarracksSoldiers(state, fromIdx, toIdx, L) {
    const targetSlot = L.towerSlots[toIdx];
    if (!targetSlot) return;
    for (const s of state.soldiers) {
      if (s.towerSlotIndex === fromIdx) {
        s.towerSlotIndex = toIdx;
        const lane = targetSlot.coveredLanes[0];
        s.lane = lane;
        s.homeX = L.laneCenters[lane];
        s.homeY = Math.min(L.heroY - 34, targetSlot.cy + 14);
      }
    }
  }
  function sellTower(state, slotIdx, L) {
    const t = state.towers[slotIdx];
    if (!t) return false;
    const refund = Math.max(5, Math.round(t.investedGold * getSellRefundRatio(state)));
    state.gold += refund;
    state.towers[slotIdx] = null;
    state.soldiers = state.soldiers.filter((s) => s.towerSlotIndex !== slotIdx);
    const slot = L.towerSlots[slotIdx];
    if (slot) {
      addFloater(state, slot.cx, slot.cy, `回收 +${refund}金`, PALETTE.goldDark, 13);
    }
    sfx.play("tap");
    return true;
  }
  function switchHeroLane(state, targetLane, L) {
    const clamped = Math.max(0, Math.min(2, targetLane));
    if (state.hero.lane !== clamped) {
      state.hero.lane = clamped;
      state.hero.laneBuffTimer = 3;
      for (const e of state.enemies) {
        if (e.lane !== clamped) e.blockedByHero = false;
      }
      sfx.play("tap");
    }
    if (!state.drag || state.drag.kind !== "hero") {
      state.hero.x = L.laneCenters[clamped];
    }
  }
  function getCraftableEquips(state) {
    return EQUIP_ORDER.filter((eqId) => {
      if (hasEquip(state, eqId)) return false;
      const recipe = EQUIPMENTS[eqId].recipe;
      return Object.keys(recipe).every(
        (mat) => state.materials[mat] >= (recipe[mat] || 0)
      );
    });
  }
  function craftEquipment(state, equipId, L) {
    if (hasEquip(state, equipId)) return false;
    const def = EQUIPMENTS[equipId];
    for (const mat of Object.keys(def.recipe)) {
      if (state.materials[mat] < (def.recipe[mat] || 0)) {
        showToast(state, "锻造材料不足！可挑战秘境BOSS获取稀有材料");
        return false;
      }
    }
    for (const mat of Object.keys(def.recipe)) {
      state.materials[mat] -= def.recipe[mat] || 0;
    }
    state.craftedEquips.push(equipId);
    let newCodex = false;
    if (!state.save.equipCodex.includes(equipId)) {
      state.save.equipCodex.push(equipId);
      persistSaveData(state.save);
      newCodex = true;
    }
    recalcHeroStats(state, 0);
    addParticles(state, L.forgeBox.x + L.forgeBox.w * 0.5, L.forgeBox.y + 30, PALETTE.gold, 20, 130);
    sfx.play("craft");
    const setMsg = def.setId && hasEquipSet(state, def.setId) ? ` · 激活【${EQUIP_SETS[def.setId].name}】！` : "";
    showToast(
      state,
      `合成【${def.name}】${setMsg}${newCodex ? "（新图鉴永久加成已点亮）" : ""}`
    );
    return true;
  }
  function startChallengeDuel(state) {
    if (state.wave < 3) {
      showToast(state, "第3波起解锁挑战门！");
      return false;
    }
    if (state.challenge.active) return false;
    if (state.challenge.cooldownWaves > 0) {
      showToast(state, `挑战门整备中（还需 ${state.challenge.cooldownWaves} 波）`);
      return false;
    }
    if (state.hero.respawnTimer > 0) {
      showToast(state, "英雄重整中，暂无法进入挑战门");
      return false;
    }
    const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
    if (state.gold < boss.ticketCost) {
      showToast(state, `门票不足（需 ${boss.ticketCost} 金）`);
      return false;
    }
    state.gold -= boss.ticketCost;
    const diff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
    state.challenge.active = true;
    state.challenge.bossMaxHp = Math.round(boss.hp * (0.85 + diff.hpMult * 0.2));
    state.challenge.bossHp = state.challenge.bossMaxHp;
    state.challenge.bossAtkCooldown = 1.1;
    state.challenge.timer = boss.timeLimit;
    state.challenge.bossHurtFlash = 0;
    state.hero.inChallenge = true;
    for (const e of state.enemies) {
      e.blockedByHero = false;
    }
    sfx.play("drum");
    showToast(state, `进入挑战门单挑【${boss.name}】！正面三路靠防御塔暂守！`);
    return true;
  }
  function retreatFromChallenge(state) {
    if (!state.challenge.active) return;
    state.challenge.active = false;
    state.challenge.cooldownWaves = 1;
    state.challenge.lastResultNote = "已撤回守城（门票不退）";
    state.hero.inChallenge = false;
    sfx.play("tap");
    showToast(state, "英雄已撤回正面城门驻守！");
  }
  function beginWaveCombat(state, early = false, L) {
    if (state.subPhase === "combat") return;
    if (early && state.prepTimer > 0.4) {
      const bonus = Math.max(4, Math.round(state.prepTimer * 2.5));
      state.gold += bonus;
      if (L) {
        addFloater(state, L.W * 0.5, L.battleTop + 18, `提前开波 +${bonus}金`, PALETTE.goldDark, 14);
      }
    }
    state.subPhase = "combat";
    state.prepTimer = 0;
    const diffLevel = state.endlessMode ? Math.max(2, state.save.selectedDiff) : state.save.selectedDiff;
    const waveDef = buildWaveDef(state.wave, diffLevel);
    const diff = DIFFICULTIES[Math.max(0, Math.min(4, diffLevel - 1))];
    const queue = [];
    let delayCursor = 0.25;
    for (const g of waveDef.groups) {
      for (let i = 0; i < g.count; i++) {
        const lane = g.archetype === "boss" ? 1 : (i + state.wave) % 3;
        queue.push({
          delay: delayCursor,
          lane,
          archetype: g.archetype,
          affixes: [...g.affixes],
          hpMult: g.hpMult * diff.hpMult * state.rules.enemyHpScale,
          speedMult: g.speedMult * diff.speedMult * state.rules.enemySpeedScale
        });
        delayCursor += g.archetype === "boss" ? 1.4 : g.archetype === "elite" ? 1.15 : 0.72;
      }
    }
    state.spawnQueue = queue;
    state.spawnClock = 0;
    if (state.wave >= 3) {
      state.challenge.unlocked = true;
    }
    sfx.play("drum");
  }
  function triggerHeroUltimate(state, L) {
    const hero = state.hero;
    if (hero.respawnTimer > 0 || hero.ultEnergy < hero.ultMax) return false;
    hero.ultEnergy = 0;
    state.shake = 0.3;
    sfx.play("ult");
    const codex = getCodexBonus(state);
    const ultDmgMult = (1 + codex.ultDmgPct + (hasEquip(state, "jinglei_seal") ? 0.28 : 0)) * (hasEquipSet(state, "longfeng") ? 1.18 : 1);
    if (hero.id === "shield") {
      const shieldGain = Math.round(hero.maxHp * (0.45 + getCardStack(state, "sh_4") * 0.15));
      hero.shield = Math.max(hero.shield, shieldGain);
      const gateHeal = 6 + getCardStack(state, "sh_4") * 10;
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);
      const shockDmg = Math.round(hero.atk * 2.5 * ultDmgMult);
      if (hero.inChallenge && state.challenge.active) {
        damageChallengeBoss(state, shockDmg, L);
      }
      for (const e of state.enemies) {
        applyDamageToEnemy(state, e, shockDmg, "physical", L, true);
        e.slowTimer = Math.max(e.slowTimer, 3.2);
        e.slowFactor = Math.max(e.slowFactor, 0.4);
        e.stunTimer = Math.max(e.stunTimer, 0.8);
      }
      addParticles(state, hero.x, hero.y, PALETTE.gold, 24, 150);
      addFloater(state, hero.x, hero.y - 24, `镇关金钟！城门+${gateHeal}`, PALETTE.goldDark, 14);
      return true;
    }
    if (hero.id === "ranger") {
      const arrows = 16 + getCardStack(state, "rg_4") * 8;
      const perArrowDmg = Math.round(hero.atk * 0.92 * ultDmgMult);
      if (hero.inChallenge && state.challenge.active) {
        damageChallengeBoss(state, Math.round(perArrowDmg * arrows * 0.36), L);
      }
      for (let i = 0; i < arrows; i++) {
        const target = state.enemies.length > 0 ? state.enemies[i % state.enemies.length] : null;
        const lane = target ? target.lane : i % 3;
        const tx = target ? target.x : L.laneCenters[lane];
        const ty = target ? target.y : L.spawnY + 80 + i % 5 * 45;
        spawnProjectile(state, {
          x: L.laneCenters[lane] + (Math.random() - 0.5) * 26,
          y: L.battleTop + 8,
          tx,
          ty,
          targetUid: target ? target.uid : null,
          speed: 440 + i % 4 * 35,
          damage: perArrowDmg,
          damageType: "physical",
          splashRadius: 28,
          color: hero.promotion === "duying" ? PALETTE.poisonMoss : PALETTE.coral,
          kind: hero.promotion === "duying" ? "venom_dagger" : "arrow",
          star: 3,
          applyPoisonStacks: hero.promotion === "duying" ? 2 : 0,
          applyVuln: 0.3,
          fromHero: true
        });
      }
      addFloater(state, hero.x, hero.y - 24, "漫天箭雨！", PALETTE.coralDark, 14);
      return true;
    }
    hero.ultActiveTimer = 4.5 + getCardStack(state, "mg_6") * 2;
    hero.ultTickTimer = 0.05;
    if (getCardStack(state, "mg_3") > 0) {
      hero.hp = hero.maxHp;
    }
    if (hero.promotion === "bingpo") {
      for (const e of state.enemies) {
        e.freezeTimer = Math.max(e.freezeTimer, 2.2);
      }
      addFloater(state, L.W * 0.5, L.heroY - 80, "冰魄封天 · 全场冻结！", PALETTE.frostJade, 15);
    } else {
      addFloater(state, hero.x, hero.y - 24, "九霄天雷阵！", PALETTE.goldDark, 14);
    }
    return true;
  }
  function rollSkillCardChoices(state) {
    const heroId = state.hero.id;
    const pool = SKILL_CARDS.filter((c) => {
      if (c.heroId !== heroId && c.heroId !== "common") return false;
      return getCardStack(state, c.id) < c.maxStacks;
    });
    const picked = [];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    for (const c of shuffled) {
      if (picked.length >= 3) break;
      picked.push(c.id);
    }
    const tomes = SKILL_CARDS.filter((c) => c.heroId === "tome");
    let ti = 0;
    while (picked.length < 3 && tomes.length > 0) {
      const id = tomes[ti % tomes.length].id;
      if (!picked.includes(id)) picked.push(id);
      ti++;
      if (ti > 8) break;
    }
    state.currentCardChoices = picked;
  }
  function chooseSkillCard(state, cardId) {
    const def = SKILL_CARDS.find((c) => c.id === cardId);
    if (!def) return false;
    state.cardStacks[cardId] = (state.cardStacks[cardId] || 0) + 1;
    if (cardId === "cm_3") {
      state.gold += 30;
    } else if (cardId === "cm_4") {
      const common = Math.random() < 0.5 ? "xuantie" : "chitong";
      const rare = Math.random() < 0.5 ? "longlin" : "fengyu";
      state.materials[common] += 1;
      state.materials[rare] += 1;
      showToast(state, `获得锻造材料：${MATERIALS[common].name}×1、${MATERIALS[rare].name}×1`);
    } else if (cardId === "cm_5") {
      state.gateMaxHp += 25;
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 20);
    } else if (cardId === "tm_hp") {
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 10);
    } else if (cardId === "mg_5") {
      state.hero.shield = Math.max(state.hero.shield, Math.round(state.hero.maxHp * 0.3));
    }
    recalcHeroStats(state, cardId === "tm_hp" ? 1 : 0);
    state.battleModal = "none";
    sfx.play("levelup");
    return true;
  }
  function choosePromotion(state, promoId) {
    const heroDef = HEROES[state.hero.id];
    const found = heroDef.promotions.find((p) => p.id === promoId);
    if (!found) return false;
    state.hero.promotion = promoId;
    state.pendingPromotion = false;
    state.battleModal = "none";
    recalcHeroStats(state, 1);
    state.hero.ultEnergy = state.hero.ultMax;
    sfx.play("promote");
    showToast(state, `10级流派觉醒：【${found.name}】大招已充满！`);
    return true;
  }
  function grantHeroExp(state, rawExp) {
    const mult = 1 + getTalentLevel(state, "t_exp") * 0.1;
    state.hero.exp += Math.round(rawExp * mult);
    while (state.hero.exp >= state.hero.expToNext) {
      state.hero.exp -= state.hero.expToNext;
      state.hero.level += 1;
      state.hero.expToNext = expRequiredForLevel(state.hero.level);
      recalcHeroStats(state, 0);
      if (state.hero.level === 10 && !state.hero.promotion) {
        state.pendingPromotion = true;
      } else {
        state.pendingLevelUps += 1;
      }
      sfx.play("levelup");
    }
  }
  function spawnEnemyFromItem(state, item, L) {
    const baseByArch = {
      grunt: { hp: 72, atk: 12, speed: 34, gold: 4, exp: 11 },
      runner: { hp: 56, atk: 11, speed: 48, gold: 4, exp: 11 },
      brute: { hp: 130, atk: 18, speed: 27, gold: 6, exp: 15 },
      flyer: { hp: 68, atk: 13, speed: 44, gold: 5, exp: 14 },
      shaman: { hp: 96, atk: 14, speed: 30, gold: 6, exp: 15 },
      elite: { hp: 150, atk: 28, speed: 25, gold: 18, exp: 65 },
      boss: { hp: 220, atk: 44, speed: 21, gold: 60, exp: 160 },
      mini: { hp: 38, atk: 8, speed: 52, gold: 2, exp: 5 }
    };
    const b = baseByArch[item.archetype];
    const waveScale = 1 + (state.wave - 1) * 0.13;
    const maxHp = Math.max(20, Math.round(b.hp * waveScale * item.hpMult));
    const hasFast = item.affixes.includes("fast");
    const isFlying = item.archetype === "flyer" || item.affixes.includes("flying");
    const hasShield = item.affixes.includes("shield");
    const maxShield = hasShield ? Math.round(maxHp * 0.55) : 0;
    state.enemies.push({
      uid: allocUid(),
      archetype: item.archetype,
      lane: item.lane,
      x: L.laneCenters[item.lane] + (Math.random() - 0.5) * 10,
      y: L.spawnY,
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      atk: Math.round(b.atk * (1 + (state.wave - 1) * 0.08)),
      speed: b.speed * item.speedMult * (hasFast ? 1.42 : 1),
      isFlying,
      isElite: item.archetype === "elite" || item.archetype === "boss",
      isBoss: item.archetype === "boss",
      affixes: item.affixes,
      atkCooldown: 0.7,
      healCooldown: 1.8,
      slowTimer: 0,
      slowFactor: 0,
      freezeTimer: 0,
      stunTimer: 0,
      poisonStacks: 0,
      poisonTimer: 0,
      vulnTimer: 0,
      vulnBonus: 0,
      hurtFlash: 0,
      wobble: Math.random() * 6.28,
      walkPhase: Math.random() * 4,
      isMoving: true,
      attackAnimTimer: 0,
      blockedByHero: false,
      blockedBySoldierId: null,
      rewardGold: b.gold,
      rewardExp: b.exp + Math.floor(state.wave * 1.4)
    });
  }
  function applyDamageToEnemy(state, enemy, rawDmg, damageType, L, fromHero = false) {
    if (enemy.hp <= 0) return;
    let dmg = rawDmg;
    if (damageType === "physical" && enemy.affixes.includes("phys_immune")) {
      const pierce = fromHero && state.hero.id === "ranger" && getCardStack(state, "rg_6") > 0 ? 0.5 : 0.2;
      dmg *= pierce;
    } else if (damageType === "magic" && enemy.affixes.includes("magic_immune")) {
      const pierce = getCardStack(state, "mg_7") > 0 ? 0.55 : 0.2;
      dmg *= pierce;
    }
    const codex = getCodexBonus(state);
    if (enemy.isElite) {
      dmg *= 1 + codex.bossDmgPct + getCardStack(state, "cm_6") * 0.26 + (hasEquip(state, "fengyu_boots") ? 0.22 : 0) + (getCardStack(state, "rg_8") > 0 ? 0.28 : 0);
    }
    if (enemy.isFlying && getCardStack(state, "rg_8") > 0) {
      dmg *= 1.28;
    }
    if (fromHero && state.hero.id === "ranger" && enemy.isFlying) {
      dmg *= 1.3;
    }
    if (state.hero.promotion === "bingpo" && (enemy.freezeTimer > 0 || enemy.slowTimer > 0)) {
      dmg *= 1.45;
    }
    if (!state.hero.inChallenge && state.hero.respawnTimer <= 0 && state.petId === "baihu" && enemy.lane === state.hero.lane) {
      const lv = state.save.petLevels.baihu || 1;
      dmg *= 1 + 0.1 + (lv - 1) * 0.03;
    }
    if (enemy.vulnTimer > 0) {
      dmg *= 1 + enemy.vulnBonus;
    }
    if (enemy.poisonStacks > 0) {
      dmg *= 1 + enemy.poisonStacks * 0.03;
    }
    if (fromHero && hasEquipSet(state, "longfeng")) {
      dmg += rawDmg * 0.18;
    }
    dmg = Math.max(1, Math.round(dmg));
    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, dmg);
      enemy.shield -= absorbed;
      dmg -= absorbed;
    }
    if (dmg > 0) {
      enemy.hp -= dmg;
    }
    enemy.hurtFlash = 0.14;
    if (fromHero && state.hero.promotion === "duying" && !enemy.isBoss && enemy.hp > 0 && enemy.hp / enemy.maxHp <= 0.22) {
      enemy.hp = 0;
      addFloater(state, enemy.x, enemy.y - 18, "斩杀！", PALETTE.coralDark, 13);
    }
    if (fromHero) {
      const chargeGain = 4.2 * (1 + (hasEquip(state, "jinglei_seal") ? 0.35 : 0) + getCardStack(state, "mg_3") * 0.35 + getCardStack(state, "rg_4") * 0.25);
      state.hero.ultEnergy = Math.min(state.hero.ultMax, state.hero.ultEnergy + chargeGain);
    }
    if (enemy.hp <= 0) {
      handleEnemyDeath(state, enemy, L, fromHero);
    }
  }
  function handleEnemyDeath(state, enemy, L, killedByHero) {
    state.kills += 1;
    state.gold += enemy.rewardGold;
    grantHeroExp(state, enemy.rewardExp);
    const ultBonus = enemy.isBoss ? 35 : enemy.isElite ? 16 : 3.2;
    state.hero.ultEnergy = Math.min(state.hero.ultMax, state.hero.ultEnergy + ultBonus);
    addParticles(state, enemy.x, enemy.y, enemy.isElite ? PALETTE.gold : PALETTE.woodLight, enemy.isElite ? 16 : 7);
    if (enemy.isElite) {
      let extraGold = 0;
      if (hasEquipSet(state, "longfeng")) extraGold += 15;
      if (getCardStack(state, "rg_5") > 0 && (killedByHero || state.hero.id === "ranger")) extraGold += 20;
      if (extraGold > 0) {
        state.gold += extraGold;
        addFloater(state, enemy.x, enemy.y - 22, `赏金 +${extraGold}金`, PALETTE.goldDark, 12);
      }
    }
    if (enemy.isBoss || enemy.isElite) {
      const cMat = Math.random() < 0.5 ? "xuantie" : "chitong";
      const rMat = Math.random() < 0.5 ? "longlin" : "fengyu";
      state.materials[cMat] += 1;
      state.materials[rMat] += 1;
      addFloater(
        state,
        enemy.x,
        enemy.y - 10,
        `掉落 ${MATERIALS[cMat].name}·${MATERIALS[rMat].name}`,
        PALETTE.coralDark,
        12
      );
    } else if (enemy.archetype !== "mini" && Math.random() < 0.095) {
      const mat = Math.random() < 0.22 ? Math.random() < 0.5 ? "longlin" : "fengyu" : Math.random() < 0.5 ? "xuantie" : "chitong";
      state.materials[mat] += 1;
      addFloater(state, enemy.x, enemy.y - 8, `+${MATERIALS[mat].name}`, MATERIALS[mat].color, 11);
    }
    if (enemy.poisonStacks > 0) {
      const has3StarPoison = state.towers.some((t) => t && t.id === "poison" && t.star >= 3);
      if (has3StarPoison) {
        for (const other of state.enemies) {
          if (other.uid !== enemy.uid && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 72) {
            other.poisonStacks = Math.min(6, other.poisonStacks + 2);
            other.poisonTimer = 4;
          }
        }
      }
    }
    if (enemy.affixes.includes("split") && enemy.archetype !== "mini" && state.enemies.length < 66) {
      for (let s = 0; s < 2; s++) {
        state.enemies.push({
          uid: allocUid(),
          archetype: "mini",
          lane: enemy.lane,
          x: enemy.x + (s === 0 ? -9 : 9),
          y: Math.max(L.spawnY, enemy.y - 6),
          hp: Math.max(18, Math.round(enemy.maxHp * 0.28)),
          maxHp: Math.max(18, Math.round(enemy.maxHp * 0.28)),
          shield: 0,
          maxShield: 0,
          atk: Math.max(6, Math.round(enemy.atk * 0.5)),
          speed: enemy.speed * 1.22,
          isFlying: false,
          isElite: false,
          isBoss: false,
          affixes: [],
          atkCooldown: 0.6,
          healCooldown: 9,
          slowTimer: 0,
          slowFactor: 0,
          freezeTimer: 0,
          stunTimer: 0,
          poisonStacks: 0,
          poisonTimer: 0,
          vulnTimer: 0,
          vulnBonus: 0,
          hurtFlash: 0,
          wobble: Math.random() * 6,
          walkPhase: Math.random() * 4,
          isMoving: true,
          attackAnimTimer: 0,
          blockedByHero: false,
          blockedBySoldierId: null,
          rewardGold: 2,
          rewardExp: 4
        });
      }
    }
  }
  function damageChallengeBoss(state, rawDmg, L) {
    if (!state.challenge.active) return;
    const trialMult = 1 + getTalentLevel(state, "t_trial") * 0.12 + getCardStack(state, "cm_6") * 0.26 + (hasEquip(state, "fengyu_boots") ? 0.22 : 0);
    const dmg = Math.max(1, Math.round(rawDmg * trialMult));
    state.challenge.bossHp -= dmg;
    state.challenge.bossHurtFlash = 0.14;
    state.hero.ultEnergy = Math.min(state.hero.ultMax, state.hero.ultEnergy + 5);
    if (state.challenge.bossHp <= 0) {
      const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
      state.challenge.active = false;
      state.challenge.cooldownWaves = 1;
      state.challenge.tierIndex = Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex + 1);
      state.hero.inChallenge = false;
      state.challengesWon += 1;
      let bonusGold = boss.rewardGold;
      if (getCardStack(state, "rg_5") > 0) bonusGold += 20;
      state.gold += bonusGold;
      grantHeroExp(state, boss.rewardExp);
      const droppedNames = [];
      for (let i = 0; i < boss.rareDrops; i++) {
        const m = i === 0 ? "longlin" : i === 1 ? "fengyu" : MATERIAL_ORDER[Math.floor(Math.random() * MATERIAL_ORDER.length)];
        state.materials[m] += 1;
        droppedNames.push(MATERIALS[m].name);
      }
      state.save.merit += boss.soulReward;
      persistSaveData(state.save);
      state.challenge.lastResultNote = `斩杀${boss.name}！获 ${droppedNames.join("·")}`;
      addParticles(
        state,
        L.challengeBox.x + L.challengeBox.w * 0.5,
        L.challengeBox.y + 40,
        PALETTE.gold,
        24,
        140
      );
      sfx.play("promote");
      showToast(
        state,
        `试炼大捷！爆出 ${droppedNames.join("+")}、+${bonusGold}金、+${boss.soulReward}功勋！`
      );
    }
  }
  function finishWaveAndSettleInterest(state, L, emitPhase) {
    const diffLevel = state.endlessMode ? Math.max(2, state.save.selectedDiff) : state.save.selectedDiff;
    const waveDef = buildWaveDef(state.wave, diffLevel);
    const interest = computeExpectedInterest(state);
    const waveGold = waveDef.rewardGold;
    state.gold += waveGold + interest;
    let gateHeal = hasEquip(state, "lieshi_shield") ? 6 : 0;
    if (state.petId === "xuanwu") {
      gateHeal += 3 + (state.save.petLevels.xuanwu || 1);
    }
    if (gateHeal > 0) {
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + gateHeal);
    }
    if (state.challenge.cooldownWaves > 0) {
      state.challenge.cooldownWaves -= 1;
    }
    if (state.freeSummonCooldownWaves > 0) {
      state.freeSummonCooldownWaves -= 1;
    }
    if (state.endlessMode && state.wave > state.save.bestEndlessWave) {
      state.save.bestEndlessWave = state.wave;
      persistSaveData(state.save);
    }
    if (!state.endlessMode && state.wave >= state.rules.maxWaves) {
      concludeMatch(state, true, emitPhase);
      return;
    }
    addFloater(
      state,
      L.W * 0.5,
      L.gateY - 18,
      `第${state.wave}波肃清！赏金+${waveGold} 利息+${interest}`,
      PALETTE.goldDark,
      13
    );
    state.wave += 1;
    state.subPhase = "prep";
    state.prepTimer = state.rules.prepSeconds;
  }
  function concludeMatch(state, won, emitPhase) {
    if (state.phase === "won" || state.phase === "lost") return;
    state.phase = won ? "won" : "lost";
    state.battleModal = "none";
    state.drag = null;
    state.restartGuard = 0.55;
    state.trialHeroId = null;
    const wavesCleared = won ? state.wave : Math.max(0, state.wave - 1);
    const diff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
    const rawMerit = Math.max(
      12,
      Math.round((wavesCleared * 6 + (won ? 45 : 0) + state.challengesWon * 14) * diff.rewardMult)
    );
    state.save.merit += rawMerit;
    if (won && !state.endlessMode) {
      state.save.endlessUnlocked = true;
      if (state.save.selectedDiff >= state.save.maxUnlockedDiff && state.save.maxUnlockedDiff < 5) {
        state.save.maxUnlockedDiff += 1;
      }
      if (state.save.selectedDiff >= 1 && !state.save.unlockedHeroes.includes("ranger")) {
        state.save.unlockedHeroes.push("ranger");
      }
      if (state.save.selectedDiff >= 2 && !state.save.unlockedHeroes.includes("mage")) {
        state.save.unlockedHeroes.push("mage");
      }
    }
    if (state.endlessMode && wavesCleared > state.save.bestEndlessWave) {
      state.save.bestEndlessWave = wavesCleared;
    }
    persistSaveData(state.save);
    state.settlement = {
      won,
      wavesCleared,
      difficulty: state.save.selectedDiff,
      endless: state.endlessMode,
      meritEarned: rawMerit,
      doubled: false,
      kills: state.kills,
      equipsCrafted: state.craftedEquips.length,
      challengesWon: state.challengesWon
    };
    sfx.play(won ? "win" : "lose");
    if (emitPhase) emitPhase();
  }
  function updateSimulation(state, rawDt, L, emitPhase) {
    if (state.restartGuard > 0) state.restartGuard = Math.max(0, state.restartGuard - rawDt);
    if (state.modalGuard > 0) state.modalGuard = Math.max(0, state.modalGuard - rawDt);
    if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - rawDt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - rawDt);
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.age += rawDt;
      if (p.age >= p.life) {
        state.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.vx *= Math.exp(-rawDt * 4);
      p.vy *= Math.exp(-rawDt * 4);
    }
    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.age += rawDt;
      f.y -= 32 * rawDt;
      if (f.age >= f.life) state.floaters.splice(i, 1);
    }
    for (let i = state.arcs.length - 1; i >= 0; i--) {
      state.arcs[i].age += rawDt;
      if (state.arcs[i].age >= state.arcs[i].life) state.arcs.splice(i, 1);
    }
    for (let i = state.effects.length - 1; i >= 0; i--) {
      state.effects[i].age += rawDt;
      if (state.effects[i].age >= state.effects[i].life) state.effects.splice(i, 1);
    }
    if (state.phase !== "playing") return;
    if (state.battleModal === "none" && !state.drag) {
      if (state.pendingPromotion) {
        state.battleModal = "promotion";
        state.modalGuard = 0.32;
        return;
      }
      if (state.pendingLevelUps > 0) {
        state.pendingLevelUps -= 1;
        state.rerollAdUsedThisModal = false;
        rollSkillCardChoices(state);
        state.battleModal = "levelup";
        state.modalGuard = 0.32;
        return;
      }
    }
    if (state.battleModal !== "none") return;
    if (state.rules.duration > 0) {
      state.matchTimer -= rawDt;
      if (state.matchTimer <= 0) {
        concludeMatch(state, true, emitPhase);
        return;
      }
    }
    const dt = rawDt * state.speedMult;
    state.elapsed += dt;
    if (state.subPhase === "prep") {
      state.prepTimer -= dt;
      if (state.prepTimer <= 0) {
        beginWaveCombat(state, false, L);
      }
    } else {
      state.spawnClock += dt;
      while (state.spawnQueue.length > 0 && state.spawnQueue[0].delay <= state.spawnClock && state.enemies.length < 62) {
        const nextItem = state.spawnQueue.shift();
        spawnEnemyFromItem(state, nextItem, L);
      }
    }
    updateHeroAndChallenge(state, dt, L);
    updateTowersAndSoldiers(state, dt, L);
    updateProjectiles(state, dt, L);
    updateEnemies(state, dt, L, emitPhase);
    if (state.phase === "playing" && state.subPhase === "combat" && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      finishWaveAndSettleInterest(state, L, emitPhase);
    }
  }
  function updateHeroAndChallenge(state, dt, L) {
    const hero = state.hero;
    hero.y = L.heroY;
    if (hero.recoil > 0) hero.recoil = Math.max(0, hero.recoil - dt * 4);
    if (hero.hurtFlash > 0) hero.hurtFlash = Math.max(0, hero.hurtFlash - dt);
    if (hero.laneBuffTimer > 0) hero.laneBuffTimer = Math.max(0, hero.laneBuffTimer - dt);
    if (!state.drag || state.drag.kind !== "hero") {
      const targetX = L.laneCenters[hero.lane];
      const moveSpeed = hasEquip(state, "fengyu_boots") ? 960 : 540;
      const dx = targetX - hero.x;
      if (Math.abs(dx) <= moveSpeed * dt) hero.x = targetX;
      else hero.x += Math.sign(dx) * moveSpeed * dt;
    }
    if (hero.respawnTimer > 0) {
      hero.respawnTimer -= dt;
      if (hero.respawnTimer <= 0) {
        hero.respawnTimer = 0;
        hero.hp = hero.maxHp;
        addParticles(state, hero.x, hero.y, PALETTE.gold, 16);
        addFloater(state, hero.x, hero.y - 20, "英雄重返阵前！", PALETTE.hpGreen, 13);
      }
      return;
    }
    let regenPct = getCardStack(state, "sh_5") * 0.04;
    if (state.petId === "xuanwu") {
      regenPct += 0.025 + ((state.save.petLevels.xuanwu || 1) - 1) * 7e-3;
    }
    if (regenPct > 0 && hero.hp < hero.maxHp) {
      hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * regenPct * dt);
    }
    if (hero.ultActiveTimer > 0) {
      hero.ultActiveTimer -= dt;
      hero.ultTickTimer -= dt;
      const interval = hero.promotion === "leifa" ? 0.24 : 0.44;
      if (hero.ultTickTimer <= 0) {
        hero.ultTickTimer = interval;
        const codex = getCodexBonus(state);
        const strikeDmg = Math.round(
          hero.atk * (1.25 + codex.ultDmgPct + (hasEquip(state, "jinglei_seal") ? 0.28 : 0))
        );
        const targets = [...state.enemies].sort((a, b) => b.y - a.y).slice(0, 3);
        for (const t of targets) {
          applyDamageToEnemy(state, t, strikeDmg, "magic", L, true);
          t.stunTimer = Math.max(t.stunTimer, 0.38);
          state.arcs.push({
            points: [
              { x: t.x + (Math.random() - 0.5) * 18, y: L.battleTop + 6 },
              { x: t.x + (Math.random() - 0.5) * 14, y: (L.battleTop + t.y) * 0.5 },
              { x: t.x, y: t.y }
            ],
            color: PALETTE.gold,
            age: 0,
            life: 0.18
          });
        }
        if (hero.inChallenge && state.challenge.active) {
          damageChallengeBoss(state, strikeDmg, L);
        }
        sfx.play("thunder");
      }
    }
    if (hero.inChallenge && state.challenge.active) {
      const ch = state.challenge;
      if (ch.bossHurtFlash > 0) ch.bossHurtFlash = Math.max(0, ch.bossHurtFlash - dt);
      ch.timer -= dt;
      hero.atkCooldown -= dt;
      if (hero.atkCooldown <= 0) {
        hero.atkCooldown = getHeroAttackInterval(state);
        hero.recoil = 1;
        hero.shotCount += 1;
        let dmg = hero.atk;
        const crit = HEROES[hero.id].critRate + (hero.promotion === "zhuifeng" ? 0.25 : 0) + getCardStack(state, "rg_2") * 0.16 + (hasEquip(state, "longlin_blade") ? 0.18 : 0);
        if (Math.random() < crit) {
          dmg *= 1.75 + (hero.promotion === "zhuifeng" ? 0.55 : 0) + getCardStack(state, "rg_2") * 0.35;
        }
        if (hero.id === "ranger") {
          const shots = (hero.promotion === "zhuifeng" ? 3 : 2) + getCardStack(state, "rg_3");
          dmg *= shots * 0.62;
        }
        damageChallengeBoss(state, dmg, L);
        if (hero.promotion === "mingwang") {
          hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.03);
        }
        sfx.play("hit");
      }
      if (ch.active) {
        const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, ch.tierIndex)];
        ch.bossAtkCooldown -= dt;
        if (ch.bossAtkCooldown <= 0) {
          ch.bossAtkCooldown = 1.15;
          applyDamageToHero(state, boss.atk, L, true);
        }
      }
      if (ch.active && ch.timer <= 0) {
        ch.active = false;
        ch.cooldownWaves = 1;
        ch.lastResultNote = "试炼超时未破，已退回守城";
        hero.inChallenge = false;
        showToast(state, "挑战门20秒时间到，英雄退回正面城门！");
      }
      return;
    }
    hero.atkCooldown -= dt;
    if (hero.atkCooldown > 0 || state.enemies.length === 0) return;
    const def = HEROES[hero.id];
    const canAir = def.canHitAir || hero.promotion === "liedi";
    let bestTarget = null;
    let bestScore = -1e9;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (e.isFlying && !canAir) continue;
      if (hero.id === "shield" && hero.promotion !== "liedi" && e.lane !== hero.lane) continue;
      const dist = Math.hypot(e.x - hero.x, e.y - hero.y);
      const maxR = hero.promotion === "liedi" ? 148 : def.range;
      if (dist > maxR) continue;
      const laneBonus = e.lane === hero.lane ? 140 : 0;
      const eliteBonus = hero.id === "ranger" && (e.isElite || e.isFlying) ? 180 : 0;
      const sc = e.y + laneBonus + eliteBonus;
      if (sc > bestScore) {
        bestScore = sc;
        bestTarget = e;
      }
    }
    if (!bestTarget) return;
    hero.atkCooldown = getHeroAttackInterval(state);
    hero.recoil = 1;
    hero.shotCount += 1;
    const critRate = def.critRate + (hero.promotion === "zhuifeng" ? 0.25 : 0) + getCardStack(state, "rg_2") * 0.16 + (hasEquip(state, "longlin_blade") ? 0.18 : 0);
    const critMult = 1.75 + (hero.promotion === "zhuifeng" ? 0.55 : 0) + getCardStack(state, "rg_2") * 0.35;
    if (hero.id === "shield") {
      const radius = (hero.promotion === "liedi" ? 132 : 76) * (1 + getCardStack(state, "sh_3") * 0.4);
      const baseDmg = hero.atk * (1 + getCardStack(state, "sh_3") * 0.25);
      const isCrit2 = Math.random() < critRate;
      const finalDmg = Math.round(baseDmg * (isCrit2 ? critMult : 1));
      const stun = hero.promotion === "liedi" && hero.shotCount % 3 === 0 ? 1 : 0;
      let hitCnt = 0;
      for (const e of state.enemies) {
        if (e.hp <= 0 || e.isFlying && !canAir) continue;
        if (Math.hypot(e.x - hero.x, e.y - hero.y) <= radius) {
          applyDamageToEnemy(state, e, finalDmg, "physical", L, true);
          if (stun > 0) e.stunTimer = Math.max(e.stunTimer, stun);
          if (getCardStack(state, "sh_6") > 0) {
            e.vulnTimer = Math.max(e.vulnTimer, 4);
            e.vulnBonus = Math.max(e.vulnBonus, 0.2);
          }
          hitCnt++;
          if (hero.promotion !== "liedi" && hitCnt >= 4) break;
        }
      }
      if (hero.promotion === "mingwang" && hitCnt > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * 0.025);
      }
      const slashAng = Math.atan2(bestTarget.y - hero.y, bestTarget.x - hero.x);
      addImpactEffect(
        state,
        "crescent_slash",
        hero.x + Math.cos(slashAng) * 14,
        hero.y + Math.sin(slashAng) * 14,
        hero.promotion === "liedi" ? 62 : 40,
        hero.promotion === "mingwang" ? PALETTE.gold : PALETTE.coral,
        0.26,
        slashAng
      );
      addParticles(state, bestTarget.x, bestTarget.y, PALETTE.coral, 6);
      sfx.play("hit");
      return;
    }
    if (hero.id === "ranger") {
      const arrowCount = (hero.promotion === "zhuifeng" ? 3 : 2) + getCardStack(state, "rg_3");
      const isCrit2 = Math.random() < critRate;
      const perDmg = Math.round(hero.atk * 0.65 * (isCrit2 ? critMult : 1));
      const pierce = (getCardStack(state, "rg_7") > 0 ? 1 : 0) + (hero.promotion === "zhuifeng" && isCrit2 ? 1 : 0);
      const poisonAdd = (hero.promotion === "duying" ? 2 : 0) + getCardStack(state, "rg_6");
      const projKind = hero.promotion === "duying" ? "venom_dagger" : "arrow";
      for (let a = 0; a < arrowCount; a++) {
        spawnProjectile(state, {
          x: hero.x + (a - (arrowCount - 1) * 0.5) * 10,
          y: hero.y - 12,
          tx: bestTarget.x,
          ty: bestTarget.y,
          targetUid: bestTarget.uid,
          speed: 460,
          damage: perDmg,
          damageType: "physical",
          splashRadius: 0,
          color: hero.promotion === "duying" ? PALETTE.poisonMoss : isCrit2 ? PALETTE.gold : PALETTE.coral,
          kind: projKind,
          star: isCrit2 || hero.promotion ? 3 : 2,
          pierceLeft: pierce,
          applyPoisonStacks: poisonAdd,
          fromHero: true
        });
      }
      sfx.play("shoot");
      return;
    }
    const isStarBlast = getCardStack(state, "mg_9") > 0 && hero.shotCount % 4 === 0;
    const isCrit = Math.random() < critRate;
    const spellDmg = Math.round(
      hero.atk * (1 + getCardStack(state, "mg_1") * 0.22) * (hasEquip(state, "jinglei_seal") ? 1.28 : 1) * (isStarBlast ? 2 : 1) * (isCrit ? critMult : 1)
    );
    if (hero.promotion === "leifa") {
      spawnProjectile(state, {
        x: hero.x,
        y: hero.y - 14,
        tx: bestTarget.x,
        ty: bestTarget.y,
        targetUid: bestTarget.uid,
        speed: 430,
        damage: spellDmg,
        damageType: "magic",
        splashRadius: 0,
        color: PALETTE.gold,
        kind: "thunder_orb",
        star: 3,
        spinSpeed: 8,
        chainBounces: 4,
        applyVuln: 0.25,
        fromHero: true
      });
    } else {
      spawnProjectile(state, {
        x: hero.x,
        y: hero.y - 14,
        tx: bestTarget.x,
        ty: bestTarget.y,
        targetUid: bestTarget.uid,
        speed: 355,
        damage: spellDmg,
        damageType: "magic",
        splashRadius: Math.round(54 * (1 + getCardStack(state, "mg_1") * 0.35)),
        color: hero.promotion === "bingpo" ? PALETTE.frostJade : PALETTE.coral,
        kind: hero.promotion === "bingpo" ? "ice" : "talisman",
        star: hero.promotion || isStarBlast ? 3 : 2,
        applyFreezeChance: hero.promotion === "bingpo" ? 0.28 : 0,
        applyVuln: getCardStack(state, "mg_4") > 0 ? 0.22 : 0,
        fromHero: true
      });
    }
    if (getCardStack(state, "mg_2") > 0 && Math.random() < 0.35 * getCardStack(state, "mg_2")) {
      applyDamageToEnemy(state, bestTarget, Math.round(hero.atk * 0.9), "magic", L, true);
      state.arcs.push({
        points: [
          { x: bestTarget.x, y: L.battleTop + 10 },
          { x: bestTarget.x + 8, y: (L.battleTop + bestTarget.y) * 0.5 },
          { x: bestTarget.x, y: bestTarget.y }
        ],
        color: PALETTE.gold,
        age: 0,
        life: 0.16
      });
    }
    sfx.play("shoot");
  }
  function applyDamageToHero(state, rawEnemyAtk, L, inChallenge = false) {
    const hero = state.hero;
    if (hero.respawnTimer > 0) return;
    if (hero.id === "ranger" && getCardStack(state, "rg_9") > 0 && Math.random() < 0.28) {
      addFloater(state, hero.x, hero.y - 18, "闪避", PALETTE.mintForest, 11);
      return;
    }
    let armor = HEROES[hero.id].armor + getCardStack(state, "sh_1") * 0.08;
    if (hasEquip(state, "xuantie_armor")) armor += 0.12;
    armor = Math.min(0.68, armor);
    let dmg = Math.max(1, Math.round(rawEnemyAtk * (1 - armor)));
    if (hero.shield > 0) {
      const abs = Math.min(hero.shield, dmg);
      hero.shield -= abs;
      dmg -= abs;
    }
    hero.hp -= dmg;
    hero.hurtFlash = 0.14;
    const thornsScale = (hero.promotion === "mingwang" ? 0.95 : 0) + getCardStack(state, "sh_2") * 0.7 + (hasEquip(state, "lieshi_shield") ? 0.45 : 0);
    if (thornsScale > 0) {
      const reflectDmg = Math.round(hero.atk * thornsScale);
      if (inChallenge && state.challenge.active) {
        damageChallengeBoss(state, reflectDmg, L);
      } else {
        for (const e of state.enemies) {
          if (e.lane === hero.lane && Math.abs(e.y - hero.y) < 70) {
            applyDamageToEnemy(state, e, reflectDmg, "true", L, true);
          }
        }
      }
    }
    if (hero.hp <= 0) {
      if (inChallenge && state.challenge.active) {
        hero.hp = Math.max(1, Math.round(hero.maxHp * 0.15));
        hero.inChallenge = false;
        state.challenge.active = false;
        state.challenge.cooldownWaves = 1;
        state.challenge.lastResultNote = "英雄受创退回城门";
        showToast(state, "挑战受挫，英雄已撤回正面城门！");
        return;
      }
      hero.hp = 0;
      hero.respawnTimer = getCardStack(state, "sh_8") > 0 ? 4.8 : 8;
      for (const e of state.enemies) {
        e.blockedByHero = false;
      }
      addFloater(state, hero.x, hero.y - 16, `重整 ${Math.ceil(hero.respawnTimer)}秒`, PALETTE.hpDanger, 13);
    }
  }
  function castChainLightning(state, fromX, fromY, firstTarget, damage, bounces, fromHero, L, applyVulnBonus = 0.15) {
    const visited = /* @__PURE__ */ new Set();
    let curr = firstTarget;
    let px = fromX;
    let py = fromY;
    for (let b = 0; b < bounces && curr; b++) {
      visited.add(curr.uid);
      state.arcs.push({
        points: [
          { x: px, y: py },
          { x: (px + curr.x) * 0.5 + (Math.random() - 0.5) * 14, y: (py + curr.y) * 0.5 },
          { x: curr.x, y: curr.y }
        ],
        color: PALETTE.gold,
        age: 0,
        life: 0.16
      });
      if (applyVulnBonus > 0) {
        curr.vulnTimer = Math.max(curr.vulnTimer, 3.5);
        curr.vulnBonus = Math.max(curr.vulnBonus, applyVulnBonus);
      }
      applyDamageToEnemy(state, curr, Math.round(damage * Math.pow(0.88, b)), "magic", L, fromHero);
      px = curr.x;
      py = curr.y;
      let nextBest = null;
      let bestD = 125;
      for (const cand of state.enemies) {
        if (cand.hp <= 0 || visited.has(cand.uid)) continue;
        const d = Math.hypot(cand.x - px, cand.y - py);
        if (d < bestD) {
          bestD = d;
          nextBest = cand;
        }
      }
      curr = nextBest;
    }
    sfx.play("thunder");
  }
  function updateTowersAndSoldiers(state, dt, L) {
    const codex = getCodexBonus(state);
    const physTalent = 1 + getTalentLevel(state, "t_phys") * 0.08;
    const magicTalent = 1 + getTalentLevel(state, "t_magic") * 0.08;
    const barracksTalent = 1 + getTalentLevel(state, "t_barracks") * 0.12;
    const globalDmgMult = (1 + getCardStack(state, "cm_1") * 0.2) * (1 + getCardStack(state, "tm_atk") * 0.12);
    const globalSpdBonus = codex.towerSpdPct + getCardStack(state, "cm_2") * 0.16 + getCardStack(state, "tm_spd") * 0.11 + (hasEquip(state, "chitong_crossbow") ? 0.18 : 0);
    for (let i = 0; i < 12; i++) {
      const t = state.towers[i];
      if (!t) continue;
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 4);
      if (t.muzzleFlash > 0) t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
      const slot = L.towerSlots[i];
      if (!slot) continue;
      const def = TOWERS[t.id];
      let spdMult = 1 + globalSpdBonus;
      if ((t.id === "ice" || t.id === "thunder" || t.id === "poison") && getCardStack(state, "mg_8") > 0) {
        spdMult += getCardStack(state, "mg_8") * 0.2;
      }
      if (state.petId === "qilin" && !state.hero.inChallenge && slot.coveredLanes.includes(state.hero.lane)) {
        const lv = state.save.petLevels.qilin || 1;
        spdMult += 0.12 + (lv - 1) * 0.035;
      }
      t.cooldown -= dt * spdMult;
      if (t.cooldown > 0) continue;
      if (t.id === "barracks") {
        t.cooldown = def.atkInterval;
        const owned = state.soldiers.filter((s) => s.towerSlotIndex === i);
        if (owned.length < 2) {
          let chosenLane = slot.coveredLanes[owned.length % slot.coveredLanes.length];
          if (slot.coveredLanes.length > 1) {
            const c0 = state.enemies.filter((e) => e.lane === slot.coveredLanes[0]).length;
            const c1 = state.enemies.filter((e) => e.lane === slot.coveredLanes[1]).length;
            chosenLane = c1 > c0 ? slot.coveredLanes[1] : slot.coveredLanes[0];
          }
          const starMult = getTowerStarMultiplier(t.star);
          const elite = t.star >= 3;
          const maxHp = Math.round(
            135 * starMult * barracksTalent * (elite ? 1.45 : 1) * (1 + getCardStack(state, "cm_5") * 0.3)
          );
          const atk = Math.round(def.baseAtk * starMult * barracksTalent * (elite ? 1.45 : 1) * globalDmgMult);
          const homeX = L.laneCenters[chosenLane] + (owned.length === 0 ? -6 : 6);
          const homeY = Math.min(L.heroY - 32, slot.cy + 16 + owned.length * 16);
          state.soldiers.push({
            uid: allocUid(),
            towerSlotIndex: i,
            lane: chosenLane,
            x: slot.cx,
            y: slot.cy + 10,
            homeX,
            homeY,
            hp: maxHp,
            maxHp,
            atk,
            atkCooldown: 0.3,
            blockCap: elite ? 3 : 2,
            elite,
            hurtFlash: 0,
            walkPhase: 0,
            isMoving: true,
            attackAnimTimer: 0
          });
          t.recoil = 1;
          t.muzzleFlash = 0.28;
          t.fireAngle = Math.atan2(homeY - (slot.cy + 10), homeX - slot.cx);
          addParticles(state, slot.cx, slot.cy + 10, PALETTE.canvas, 4, 42);
        }
        continue;
      }
      const maxRange = slot.coveredLanes.length === 1 ? 195 : 182;
      let target = null;
      let bestY = -1e9;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (e.isFlying && !def.canHitAir) continue;
        const inCoveredLane = slot.coveredLanes.includes(e.lane);
        const dist = Math.hypot(e.x - slot.cx, e.y - slot.cy);
        if (!inCoveredLane && dist > 118) continue;
        if (dist > maxRange) continue;
        const score = e.y + (inCoveredLane ? 60 : 0);
        if (score > bestY) {
          bestY = score;
          target = e;
        }
      }
      if (!target) {
        t.cooldown = 0.12;
        continue;
      }
      t.cooldown = def.atkInterval;
      t.shotCount += 1;
      t.recoil = 1;
      t.muzzleFlash = 0.22;
      t.fireAngle = Math.atan2(target.y - (slot.cy - 8), target.x - slot.cx);
      const flankBonus = slot.coveredLanes.length === 1 ? 1.12 : 1;
      const typeTalent = def.damageType === "physical" ? physTalent : magicTalent;
      let dmg = Math.round(
        def.baseAtk * getTowerStarMultiplier(t.star) * typeTalent * globalDmgMult * flankBonus
      );
      if (t.id === "thunder") {
        const bounces = def.chainCount + (t.star >= 3 ? 2 : 0);
        const vuln = t.star >= 3 ? 0.15 : getCardStack(state, "mg_4") > 0 ? 0.22 : 0;
        spawnProjectile(state, {
          x: slot.cx,
          y: slot.cy - 10,
          tx: target.x,
          ty: target.y,
          targetUid: target.uid,
          speed: 420,
          damage: dmg,
          damageType: "magic",
          splashRadius: 0,
          color: PALETTE.gold,
          kind: "thunder_orb",
          star: t.star,
          spinSpeed: 7.5,
          chainBounces: bounces,
          applyVuln: vuln,
          fromHero: false
        });
        sfx.play("shoot");
        continue;
      }
      if (t.id === "arrow") {
        const heavyShot = t.star >= 3 && t.shotCount % 3 === 0;
        if (heavyShot) dmg = Math.round(dmg * 1.85);
        spawnProjectile(state, {
          x: slot.cx,
          y: slot.cy - 8,
          tx: target.x,
          ty: target.y,
          targetUid: target.uid,
          speed: 430,
          damage: dmg,
          damageType: "physical",
          splashRadius: 0,
          color: heavyShot ? PALETTE.gold : PALETTE.woodDark,
          kind: "arrow",
          star: heavyShot ? Math.max(3, t.star) : t.star,
          fromHero: false
        });
        sfx.play("shoot");
      } else if (t.id === "cannon") {
        spawnProjectile(state, {
          x: slot.cx,
          y: slot.cy - 12,
          tx: target.x,
          ty: target.y,
          targetUid: null,
          speed: 255,
          damage: dmg,
          damageType: "physical",
          splashRadius: def.splashRadius,
          color: PALETTE.coral,
          kind: "cannon",
          star: t.star,
          arcHeight: 54,
          spinSpeed: 6.2,
          applyStun: t.star >= 3 ? 0.45 : 0,
          fromHero: false
        });
        addParticles(state, slot.cx, slot.cy - 12, PALETTE.canvas, 4, 38);
        sfx.play("cannon");
      } else if (t.id === "ice") {
        spawnProjectile(state, {
          x: slot.cx,
          y: slot.cy - 10,
          tx: target.x,
          ty: target.y,
          targetUid: target.uid,
          speed: 335,
          damage: dmg,
          damageType: "magic",
          splashRadius: def.splashRadius,
          color: PALETTE.frostJade,
          kind: "ice",
          star: t.star,
          applyFreezeChance: t.star >= 3 ? 0.25 : 0,
          applyVuln: t.star >= 3 ? 0.15 : 0,
          fromHero: false
        });
        sfx.play("shoot");
      } else if (t.id === "poison") {
        spawnProjectile(state, {
          x: slot.cx,
          y: slot.cy - 10,
          tx: target.x,
          ty: target.y,
          targetUid: null,
          speed: 295,
          damage: dmg,
          damageType: "magic",
          splashRadius: def.splashRadius,
          color: PALETTE.poisonMoss,
          kind: "poison",
          star: t.star,
          arcHeight: 34,
          spinSpeed: 7.2,
          applyPoisonStacks: t.star >= 3 ? 2 : 1,
          fromHero: false
        });
        sfx.play("shoot");
      }
    }
    for (let i = state.soldiers.length - 1; i >= 0; i--) {
      const s = state.soldiers[i];
      if (s.hp <= 0) {
        for (const e of state.enemies) {
          if (e.blockedBySoldierId === s.uid) e.blockedBySoldierId = null;
        }
        state.soldiers.splice(i, 1);
        continue;
      }
      if (s.hurtFlash > 0) s.hurtFlash = Math.max(0, s.hurtFlash - dt);
      if (s.attackAnimTimer > 0) s.attackAnimTimer = Math.max(0, s.attackAnimTimer - dt);
      s.atkCooldown -= dt;
      const foe = state.enemies.find(
        (e) => !e.isFlying && e.lane === s.lane && Math.hypot(e.x - s.x, e.y - s.y) <= 32
      );
      if (foe) {
        s.isMoving = false;
        if (s.atkCooldown <= 0) {
          s.atkCooldown = 0.95;
          s.attackAnimTimer = 0.34;
          addImpactEffect(
            state,
            "melee_clash",
            (s.x + foe.x) * 0.5,
            (s.y + foe.y) * 0.5,
            15,
            s.elite ? PALETTE.gold : PALETTE.creamSoft,
            0.18
          );
          applyDamageToEnemy(state, foe, s.atk, "physical", L, false);
        }
      } else {
        const dx = s.homeX - s.x;
        const dy = s.homeY - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2.2) {
          const runStep = Math.min(dist, 118 * dt);
          const prevStep = Math.floor(s.walkPhase);
          s.x += dx / dist * runStep;
          s.y += dy / dist * runStep;
          s.isMoving = true;
          s.walkPhase += dt * 10.5;
          if (Math.floor(s.walkPhase) !== prevStep && state.particles.length < 105) {
            addParticles(state, s.x, s.y + 11, PALETTE.canvas, 1, 22);
          }
        } else {
          s.x = s.homeX;
          s.y = s.homeY;
          s.isMoving = false;
        }
      }
    }
  }
  function updateProjectiles(state, dt, L) {
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      if (p.targetUid !== null) {
        const live = state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0);
        if (live) {
          p.tx = live.x;
          p.ty = live.y;
        }
      }
      const dx = p.tx - p.groundX;
      const dy = p.ty - p.groundY;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      p.spin += p.spinSpeed * dt;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0 && state.particles.length < 110) {
        p.trailTimer = p.star >= 3 ? 0.032 : 0.055;
        const trailCol = p.star >= 3 && (p.kind === "arrow" || p.kind === "thunder_orb") ? PALETTE.gold : p.kind === "cannon" ? PALETTE.coral : p.kind === "ice" ? PALETTE.frostJade : p.kind === "poison" || p.kind === "venom_dagger" ? PALETTE.mint : p.color;
        state.particles.push({
          x: p.x + (Math.random() - 0.5) * 4,
          y: p.y + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 14,
          vy: (Math.random() - 0.5) * 14,
          r: p.star >= 3 ? 2.8 : 1.9,
          color: trailCol,
          age: 0,
          life: p.star >= 3 ? 0.24 : 0.16
        });
      }
      if (dist <= step + 6) {
        if (p.kind === "thunder_orb") {
          const hitTarget = p.targetUid !== null && state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0) || state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) <= 34);
          addImpactEffect(
            state,
            "thunder_burst",
            p.tx,
            p.ty,
            p.star >= 3 ? 34 : 26,
            PALETTE.gold,
            0.24
          );
          if (hitTarget) {
            castChainLightning(
              state,
              p.tx,
              p.ty,
              hitTarget,
              p.damage,
              Math.max(1, p.chainBounces),
              p.fromHero,
              L,
              p.applyVuln
            );
          }
          state.projectiles.splice(i, 1);
          continue;
        }
        if (p.kind === "cannon") {
          addImpactEffect(state, "cannon_blast", p.tx, p.ty, p.splashRadius * 0.72, PALETTE.coral, 0.32);
          addParticles(state, p.tx, p.ty, PALETTE.gold, p.star >= 3 ? 14 : 9, 110);
        } else if (p.kind === "poison") {
          addImpactEffect(state, "poison_puddle", p.tx, p.ty, p.splashRadius * 0.68, PALETTE.poisonMoss, 1.35);
          addParticles(state, p.tx, p.ty, PALETTE.mint, 8, 70);
        } else if (p.kind === "ice") {
          addImpactEffect(state, "ice_shatter", p.tx, p.ty, Math.max(24, p.splashRadius * 0.65), PALETTE.frostJade, 0.28);
          addParticles(state, p.tx, p.ty, PALETTE.creamSoft, 7, 75);
        } else if (p.kind === "talisman") {
          addImpactEffect(state, "talisman_seal", p.tx, p.ty, p.splashRadius * 0.65, PALETTE.gold, 0.3);
          addParticles(state, p.tx, p.ty, PALETTE.coral, 8, 80);
        }
        if (p.splashRadius > 0) {
          for (const e of [...state.enemies]) {
            if (e.hp <= 0) continue;
            if (p.kind === "cannon" && e.isFlying) continue;
            if (Math.hypot(e.x - p.tx, e.y - p.ty) <= p.splashRadius) {
              applyProjectileEffects(state, p, e, L);
            }
          }
        } else {
          const hit = p.targetUid !== null && state.enemies.find((e) => e.uid === p.targetUid && e.hp > 0) || state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) <= 24);
          if (hit) {
            applyProjectileEffects(state, p, hit, L);
            if (p.pierceLeft > 0) {
              p.pierceLeft -= 1;
              p.targetUid = null;
              p.ty = Math.max(L.spawnY, hit.y - 75);
              continue;
            }
          }
        }
        state.projectiles.splice(i, 1);
      } else {
        const prevX = p.x;
        const prevY = p.y;
        p.groundX += dx / dist * step;
        p.groundY += dy / dist * step;
        p.traveled += step;
        let arcOffset = 0;
        if (p.arcHeight > 0) {
          const total = Math.max(p.totalDist, p.traveled + dist);
          const prog = Math.max(0, Math.min(1, p.traveled / Math.max(1, total)));
          arcOffset = Math.sin(prog * Math.PI) * p.arcHeight;
        }
        p.x = p.groundX;
        p.y = p.groundY - arcOffset;
        p.angle = Math.atan2(p.y - prevY, p.x - prevX);
      }
    }
  }
  function applyProjectileEffects(state, p, e, L) {
    if (p.kind === "ice") {
      e.slowTimer = Math.max(e.slowTimer, 2.5);
      e.slowFactor = Math.max(e.slowFactor, 0.34);
      if (p.applyFreezeChance > 0 && Math.random() < p.applyFreezeChance) {
        e.freezeTimer = Math.max(e.freezeTimer, 1.1);
      }
    }
    if (p.applyPoisonStacks > 0) {
      e.poisonStacks = Math.min(6, e.poisonStacks + p.applyPoisonStacks);
      e.poisonTimer = 4.2;
    }
    if (p.applyStun > 0) {
      e.stunTimer = Math.max(e.stunTimer, p.applyStun);
      e.y = Math.max(L.spawnY, e.y - 5);
    }
    if (p.applyVuln > 0) {
      e.vulnTimer = Math.max(e.vulnTimer, 4.5);
      e.vulnBonus = Math.max(e.vulnBonus, p.applyVuln);
    }
    applyDamageToEnemy(state, e, p.damage, p.damageType, L, p.fromHero);
  }
  function updateEnemies(state, dt, L, emitPhase) {
    const hero = state.hero;
    const heroCanBlock = !hero.inChallenge && hero.respawnTimer <= 0;
    const heroBlockCap = getHeroBlockCap(state);
    let currentHeroBlocked = 0;
    for (const e of state.enemies) {
      if (e.blockedByHero) currentHeroBlocked++;
    }
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.hp <= 0) {
        state.enemies.splice(i, 1);
        continue;
      }
      e.wobble += dt * 5;
      if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
      if (e.attackAnimTimer > 0) e.attackAnimTimer = Math.max(0, e.attackAnimTimer - dt);
      if (e.vulnTimer > 0) e.vulnTimer = Math.max(0, e.vulnTimer - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer <= 0) e.slowFactor = 0;
      }
      if (e.poisonStacks > 0) {
        e.poisonTimer -= dt;
        const dps = e.poisonStacks * (9 + state.wave * 1.4);
        e.hp -= dps * dt;
        if (e.hp <= 0) {
          handleEnemyDeath(state, e, L, false);
          state.enemies.splice(i, 1);
          continue;
        }
        if (e.poisonTimer <= 0) {
          e.poisonStacks = 0;
        }
      }
      if (e.affixes.includes("healer") && e.poisonStacks === 0) {
        e.healCooldown -= dt;
        if (e.healCooldown <= 0) {
          e.healCooldown = 2.1;
          e.attackAnimTimer = 0.42;
          for (const ally of state.enemies) {
            if (ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - e.x, ally.y - e.y) <= 85) {
              const healAmt = Math.round(ally.maxHp * 0.08);
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            }
          }
          addParticles(state, e.x, e.y, PALETTE.hpGreen, 5, 45);
        }
      }
      if (e.freezeTimer > 0) {
        e.isMoving = false;
        e.freezeTimer = Math.max(0, e.freezeTimer - dt);
        continue;
      }
      if (e.stunTimer > 0) {
        e.isMoving = false;
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        continue;
      }
      let blockingSoldier;
      if (!e.isFlying) {
        if (e.blockedBySoldierId !== null) {
          blockingSoldier = state.soldiers.find((s) => s.uid === e.blockedBySoldierId && s.hp > 0);
          if (!blockingSoldier) e.blockedBySoldierId = null;
        }
        if (!blockingSoldier) {
          for (const s of state.soldiers) {
            if (s.lane !== e.lane || s.hp <= 0) continue;
            if (Math.abs(e.y - s.y) <= 22) {
              const cnt = state.enemies.filter((o) => o.blockedBySoldierId === s.uid).length;
              if (cnt < s.blockCap) {
                e.blockedBySoldierId = s.uid;
                blockingSoldier = s;
                break;
              }
            }
          }
        }
      }
      if (blockingSoldier) {
        e.isMoving = false;
        e.atkCooldown -= dt;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.05;
          e.attackAnimTimer = 0.36;
          const dmgMult = hasEquipSet(state, "zhenyue") ? 0.7 : 1;
          blockingSoldier.hp -= Math.max(1, Math.round(e.atk * dmgMult));
          blockingSoldier.hurtFlash = 0.14;
        }
        continue;
      }
      if (!e.isFlying && heroCanBlock && e.lane === hero.lane) {
        if (!e.blockedByHero && e.y >= hero.y - 24 && e.y <= hero.y + 18 && currentHeroBlocked < heroBlockCap) {
          e.blockedByHero = true;
          currentHeroBlocked++;
        }
      } else {
        e.blockedByHero = false;
      }
      if (e.blockedByHero && heroCanBlock) {
        e.isMoving = false;
        e.atkCooldown -= dt;
        const slowAtk = hero.id === "shield" && getCardStack(state, "sh_7") > 0 ? 1.28 : 1;
        if (e.atkCooldown <= 0) {
          e.atkCooldown = 1.05 * slowAtk;
          e.attackAnimTimer = 0.36;
          addImpactEffect(
            state,
            "melee_clash",
            (e.x + hero.x) * 0.5,
            (e.y + hero.y) * 0.5,
            16,
            PALETTE.coral,
            0.18
          );
          applyDamageToHero(state, e.atk, L, false);
        }
        continue;
      }
      let moveSlow = e.slowFactor;
      if (heroCanBlock && e.lane === hero.lane) {
        if (state.petId === "baihu") {
          const lv = state.save.petLevels.baihu || 1;
          moveSlow = Math.max(moveSlow, 0.18 + (lv - 1) * 0.03);
        }
        if (hero.id === "shield" && getCardStack(state, "sh_7") > 0) {
          moveSlow = Math.max(moveSlow, 0.22);
        }
      }
      if (heroCanBlock && hero.id === "mage" && getCardStack(state, "mg_5") > 0 && Math.hypot(e.x - hero.x, e.y - hero.y) < 120) {
        moveSlow = Math.max(moveSlow, 0.3);
      }
      const effSpeed = e.speed * (1 - Math.min(0.75, moveSlow));
      const prevStep = Math.floor(e.walkPhase);
      e.isMoving = true;
      e.walkPhase += dt * (4.6 + effSpeed * 0.095);
      e.y += effSpeed * dt;
      e.x += (L.laneCenters[e.lane] - e.x) * Math.min(1, dt * 4);
      if (!e.isFlying && Math.floor(e.walkPhase) !== prevStep && state.particles.length < 105) {
        const heavy = e.archetype === "brute" || e.isElite || e.isBoss;
        if (heavy || Math.floor(e.walkPhase) % 2 === 0) {
          addParticles(state, e.x, e.y + 13, PALETTE.canvas, heavy ? 2 : 1, heavy ? 34 : 18);
        }
      }
      if (e.y >= L.gateY - 6) {
        if (e.isBoss) {
          e.y = L.gateY - 6;
          e.isMoving = false;
          e.atkCooldown -= dt;
          if (e.atkCooldown <= 0) {
            e.atkCooldown = 1.25;
            e.attackAnimTimer = 0.42;
            damageCityGate(state, 18, L, emitPhase);
          }
        } else {
          const gateDmg = e.isElite ? 12 : e.archetype === "mini" ? 2 : 5;
          state.enemies.splice(i, 1);
          damageCityGate(state, gateDmg, L, emitPhase);
        }
      }
    }
  }
  function damageCityGate(state, dmg, L, emitPhase) {
    state.gateHp = Math.max(0, state.gateHp - dmg);
    state.shake = 0.22;
    sfx.play("gateHurt");
    addFloater(state, L.W * 0.5, L.gateY - 8, `城门 -${dmg}`, PALETTE.hpDanger, 14);
    if (state.gateHp <= 0) {
      if (!state.reviveUsed) {
        state.battleModal = "revive";
        state.modalGuard = 0.35;
      } else {
        concludeMatch(state, false, emitPhase);
      }
    }
  }
  function reviveCityGateByAd(state, L) {
    watchRewardAd(state, "revive", () => {
      state.reviveUsed = true;
      state.gateHp = Math.round(state.gateMaxHp * 0.55);
      state.hero.respawnTimer = 0;
      state.hero.hp = state.hero.maxHp;
      state.battleModal = "none";
      for (const e of state.enemies) {
        e.y = Math.max(L.spawnY + 20, e.y - 120);
        e.stunTimer = 1.6;
      }
      addParticles(state, L.W * 0.5, L.gateY, PALETTE.gold, 28, 160);
      sfx.play("promote");
      showToast(state, "城门紧急加固完成，敌军已被震退！");
    });
  }
  var autoStepTick = 0;
  function runAutoplayStep(state, L) {
    if (state.phase !== "playing") return;
    autoStepTick++;
    if (state.battleModal === "promotion") {
      const promo = HEROES[state.hero.id].promotions[0];
      choosePromotion(state, promo.id);
      return;
    }
    if (state.battleModal === "levelup") {
      if (state.currentCardChoices.length > 0) {
        chooseSkillCard(state, state.currentCardChoices[0]);
      }
      return;
    }
    if (state.battleModal === "revive") {
      reviveCityGateByAd(state, L);
      return;
    }
    if (state.battleModal !== "none") {
      state.battleModal = "none";
      return;
    }
    const craftable = getCraftableEquips(state);
    if (craftable.length > 0) {
      craftEquipment(state, craftable[0], L);
      return;
    }
    for (let i = 0; i < 12; i++) {
      const a = state.towers[i];
      if (!a || a.star >= 5) continue;
      for (let j = i + 1; j < 12; j++) {
        const b = state.towers[j];
        if (b && b.id === a.id && b.star === a.star) {
          const colI = i % 4;
          const keepI = colI === 1 || colI === 2;
          if (keepI) mergeOrSwapTowers(state, j, i, L);
          else mergeOrSwapTowers(state, i, j, L);
          return;
        }
      }
    }
    const hasEmpty = state.towers.some((t) => t === null);
    if (hasEmpty && state.gold >= getCurrentSummonCost(state)) {
      summonRandomTower(state, L, false);
      return;
    }
    if (!state.hero.inChallenge && state.enemies.length > 0) {
      let dangerLane = state.hero.lane;
      let maxY = -1;
      for (const e of state.enemies) {
        if (e.y > maxY) {
          maxY = e.y;
          dangerLane = e.lane;
        }
      }
      if (dangerLane !== state.hero.lane) {
        switchHeroLane(state, dangerLane, L);
        return;
      }
    }
    if (state.hero.ultEnergy >= state.hero.ultMax && (state.enemies.length >= 3 || state.challenge.active)) {
      triggerHeroUltimate(state, L);
      return;
    }
    if (state.subPhase === "prep" && state.prepTimer < 5.5) {
      beginWaveCombat(state, true, L);
      return;
    }
    if (autoStepTick % 7 === 0 && state.wave >= 4 && !state.challenge.active && state.challenge.cooldownWaves === 0 && state.enemies.length <= 4 && state.gateHp >= state.gateMaxHp * 0.7) {
      const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, state.challenge.tierIndex)];
      if (state.gold >= boss.ticketCost + 25) {
        startChallengeDuel(state);
      }
    }
  }

  // src/core/layout.ts
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }
  function readSafeArea(cssW, cssH) {
    const winAny = typeof window !== "undefined" ? window : {};
    const gameObj = winAny.GAME || {};
    const existing = gameObj.safeArea || winAny.__wxSafeArea;
    if (existing && existing.capsule) {
      return existing;
    }
    try {
      if (typeof wx !== "undefined" && wx && typeof wx.getMenuButtonBoundingClientRect === "function") {
        const cap = wx.getMenuButtonBoundingClientRect();
        const info = typeof wx.getWindowInfo === "function" ? wx.getWindowInfo() : typeof wx.getSystemInfoSync === "function" ? wx.getSystemInfoSync() : null;
        if (cap && cap.bottom > 0) {
          return {
            top: info && info.safeArea && info.safeArea.top || cap.top,
            bottom: info && info.safeArea && info.safeArea.bottom || cssH - 24,
            capsule: cap,
            topHudY: cap.bottom + 8
          };
        }
      }
    } catch {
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
        height: 32
      },
      topHudY: defTop + 40
    };
  }
  function createEmptyLayout() {
    const z = { x: 0, y: 0, w: 0, h: 0 };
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
      forgeBox: z,
      btnForgeCraft: z,
      btnForgeCodex: z,
      dockTop: 744,
      btnSummon: z,
      btnFreeOrSell: z,
      btnUlt: z
    };
  }
  function computeLayoutMetrics(canvas, L) {
    const cssW = typeof window !== "undefined" && window.innerWidth || canvas.clientWidth || 390;
    const cssH = typeof window !== "undefined" && window.innerHeight || canvas.clientHeight || 844;
    const dpr = Math.min(2, typeof window !== "undefined" && window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    L.cssW = cssW;
    L.cssH = cssH;
    L.dpr = dpr;
    if (cssH >= cssW * 1.12) {
      L.W = 390;
      L.scale = cssW / L.W;
      L.H = Math.max(760, cssH / L.scale);
      L.ox = 0;
      L.oy = 0;
    } else {
      L.W = 390;
      L.H = 844;
      L.scale = Math.min((cssH - 12) / L.H, (cssW - 12) / L.W);
      L.ox = (cssW - L.W * L.scale) * 0.5;
      L.oy = (cssH - L.H * L.scale) * 0.5;
    }
    const raw = readSafeArea(cssW, cssH);
    const toY = (cy) => (cy - L.oy) / L.scale;
    const toX = (cx) => (cx - L.ox) / L.scale;
    L.safeTop = clamp(toY(raw.top || 48), 8, 72);
    L.safeBottom = clamp(toY(raw.bottom || cssH - 22), L.H - 42, L.H - 6);
    L.capTop = clamp(toY(raw.capsule ? raw.capsule.top : 51), 8, 72);
    L.capBottom = clamp(toY(raw.capsule ? raw.capsule.bottom : 83), 40, 108);
    L.capLeft = clamp(toX(raw.capsule ? raw.capsule.left : cssW - 99), 245, L.W - 88);
    L.capRight = clamp(toX(raw.capsule ? raw.capsule.right : cssW - 12), 320, L.W - 4);
    const rawTopHud = toY(raw.topHudY || (raw.capsule ? raw.capsule.bottom + 8 : 91));
    L.hudTop = Math.max(L.capBottom + 8, rawTopHud, 90);
    const topY = L.capTop + 1;
    const topH = 30;
    L.btnMenu = { x: 10, y: topY, w: 46, h: topH };
    L.btnMute = { x: 60, y: topY, w: 38, h: topH };
    L.btnSpeed = { x: 102, y: topY, w: 50, h: topH };
    L.btnPreview = { x: 156, y: topY, w: 120, h: topH };
    L.battleTop = L.hudTop + 56;
    const dockH = 62;
    L.dockTop = Math.min(L.safeBottom - dockH - 4, L.H - dockH - 12);
    L.btnSummon = { x: 10, y: L.dockTop, w: 132, h: dockH };
    L.btnFreeOrSell = { x: 148, y: L.dockTop, w: 98, h: dockH };
    L.btnUlt = { x: 252, y: L.dockTop, w: 128, h: dockH };
    const cabinH = 96;
    const cabinY = L.dockTop - cabinH - 8;
    L.challengeBox = { x: 10, y: cabinY, w: 188, h: cabinH };
    L.btnChallengeAction = { x: 18, y: cabinY + 56, w: 172, h: 32 };
    L.forgeBox = { x: 204, y: cabinY, w: 176, h: cabinH };
    L.btnForgeCraft = { x: 212, y: cabinY + 56, w: 102, h: 32 };
    L.btnForgeCodex = { x: 318, y: cabinY + 56, w: 54, h: 32 };
    L.gateY = cabinY - 22;
    L.heroY = L.gateY - 38;
    L.spawnY = L.battleTop + 20;
    const slotW = 54;
    const laneW = 52;
    const marginX = 9;
    const colLefts = [
      marginX,
      marginX + slotW + laneW,
      marginX + (slotW + laneW) * 2,
      marginX + (slotW + laneW) * 3
    ];
    L.laneWidth = laneW;
    L.laneCenters = [
      marginX + slotW + laneW * 0.5,
      marginX + slotW * 2 + laneW * 1.5,
      marginX + slotW * 3 + laneW * 2.5
    ];
    const towerZoneTop = L.spawnY + 26;
    const towerZoneBottom = L.heroY - 36;
    const availH = Math.max(176, towerZoneBottom - towerZoneTop);
    const slotH = clamp(Math.floor((availH - 24) / 3), 52, 62);
    const rowGap = Math.max(8, Math.floor((availH - slotH * 3) / 2));
    const coveredByCol = [[0], [0, 1], [1, 2], [2]];
    const slots = [];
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
          coveredLanes: coveredByCol[c]
        });
      }
    }
    L.towerSlots = slots;
    L.btnEarlyWave = { x: L.W * 0.5 - 70, y: L.spawnY + 8, w: 140, h: 26 };
  }
  function pointInRect(px, py, r, pad = 0) {
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }

  // src/render/characters.ts
  var SHEET_2X2_SLOTS = /* @__PURE__ */ new Set([
    "soldier_guard",
    "soldier_elite",
    "enemy_grunt",
    "enemy_runner",
    "enemy_brute",
    "enemy_flyer",
    "enemy_shaman",
    "enemy_elite",
    "boss_final"
  ]);
  var WALK_SEQUENCE = [0, 1, 2, 1];
  function resolveUnitAnimPose(walkPhase, isMoving, attackAnimTimer, lungeDir) {
    if (attackAnimTimer > 0) {
      const t = Math.min(1, attackAnimTimer / 0.36);
      const lunge = Math.sin(t * Math.PI) * 5.5 * lungeDir;
      return { frameIndex: 3, offsetY: lunge, swayAngle: 0 };
    }
    if (isMoving) {
      const stepIdx = (Math.floor(walkPhase) % 4 + 4) % 4;
      const frameIndex = WALK_SEQUENCE[stepIdx];
      const sub = walkPhase - Math.floor(walkPhase);
      const hop = -Math.sin(sub * Math.PI) * 2.1;
      const swayAngle = stepIdx === 0 ? -0.042 : stepIdx === 2 ? 0.042 : 0;
      return { frameIndex, offsetY: hop, swayAngle };
    }
    return { frameIndex: 1, offsetY: 0, swayAngle: 0 };
  }
  var TAU = Math.PI * 2;
  function roundRectPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }
  function drawContactShadow(g, cx, cy, rx, ry) {
    g.save();
    g.fillStyle = PALETTE.contactShadow;
    g.beginPath();
    g.ellipse(cx + rx * 0.12, cy, rx, ry, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  function bakeHudIconAtlas() {
    if (typeof document === "undefined") return null;
    const cell = 64;
    const cv = document.createElement("canvas");
    cv.width = cell * 3;
    cv.height = cell * 2;
    const g = cv.getContext("2d");
    if (!g) return null;
    const drawCell = (col, row, fn) => {
      g.save();
      g.translate(col * cell + cell * 0.5, row * cell + cell * 0.5);
      fn(g);
      g.restore();
    };
    drawCell(0, 0, (c) => {
      c.fillStyle = PALETTE.gold;
      c.strokeStyle = PALETTE.woodDark;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 20, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = PALETTE.cream;
      c.fillRect(-6, -6, 12, 12);
      c.strokeRect(-6, -6, 12, 12);
    });
    drawCell(1, 0, (c) => {
      c.fillStyle = PALETTE.canvas;
      c.strokeStyle = PALETTE.woodDark;
      c.lineWidth = 4;
      roundRectPath(c, -20, -14, 40, 32, 6);
      c.fill();
      c.stroke();
      c.fillStyle = PALETTE.coral;
      roundRectPath(c, -9, 0, 18, 18, 8);
      c.fill();
      c.stroke();
    });
    drawCell(2, 0, (c) => {
      c.strokeStyle = PALETTE.coral;
      c.lineWidth = 6;
      c.beginPath();
      c.arc(0, 2, 18, Math.PI, 0);
      c.lineTo(18, 20);
      c.moveTo(-18, 2);
      c.lineTo(-18, 20);
      c.stroke();
      c.fillStyle = PALETTE.gold;
      c.beginPath();
      c.arc(0, 4, 7, 0, TAU);
      c.fill();
    });
    drawCell(0, 1, (c) => {
      c.fillStyle = PALETTE.slate;
      c.strokeStyle = PALETTE.woodDark;
      c.lineWidth = 4;
      roundRectPath(c, -16, -16, 32, 16, 5);
      c.fill();
      c.stroke();
      c.fillStyle = PALETTE.wood;
      c.fillRect(-4, 0, 8, 20);
      c.strokeRect(-4, 0, 8, 20);
    });
    drawCell(1, 1, (c) => {
      c.fillStyle = PALETTE.cream;
      c.strokeStyle = PALETTE.woodDark;
      c.lineWidth = 4;
      roundRectPath(c, -16, -20, 32, 40, 5);
      c.fill();
      c.stroke();
      c.fillStyle = PALETTE.coral;
      c.fillRect(-8, -10, 16, 6);
      c.fillStyle = PALETTE.wood;
      c.fillRect(-8, 2, 16, 4);
    });
    drawCell(2, 1, (c) => {
      c.fillStyle = PALETTE.mint;
      c.strokeStyle = PALETTE.woodDark;
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 2, 18, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = PALETTE.gold;
      c.beginPath();
      c.arc(0, 2, 7, 0, TAU);
      c.fill();
    });
    return cv;
  }
  function drawCharacterSlot(g, slotKey, size, customImg, opts = {}) {
    var _a;
    const s = size / 100;
    const star = opts.star || 1;
    const promo = opts.promotion || null;
    const recoil = opts.recoil || 0;
    g.save();
    if (opts.swayAngle) {
      g.rotate(opts.swayAngle);
    }
    if (recoil > 0) {
      g.scale(1 + recoil * 0.08, 1 - recoil * 0.06);
    }
    if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
      const isAir = opts.archetype === "flyer";
      drawContactShadow(g, 0, (isAir ? 44 : 38) * s, 26 * s, 7.5 * s);
      if (promo || star >= 3) {
        g.save();
        g.strokeStyle = promo ? PALETTE.coral : PALETTE.gold;
        g.lineWidth = 2.6 * s;
        g.beginPath();
        g.ellipse(0, 35 * s, 26 * s, 8 * s, 0, 0, TAU);
        g.stroke();
        g.restore();
      }
      const iw = customImg.naturalWidth || customImg.width || size;
      const ih = customImg.naturalHeight || customImg.height || size;
      const targetBox = size * 0.96;
      if (SHEET_2X2_SLOTS.has(slotKey) && iw >= 260 && ih >= 260) {
        const cellW = Math.floor(iw / 2);
        const cellH = Math.floor(ih / 2);
        const fi = (_a = opts.frameIndex) != null ? _a : 1;
        const sx = fi % 2 * cellW;
        const sy = Math.floor(fi / 2) * cellH;
        g.drawImage(customImg, sx, sy, cellW, cellH, -targetBox * 0.5, -targetBox * 0.54, targetBox, targetBox);
      } else {
        const ar = iw / ih;
        const dw = ar >= 1 ? targetBox : targetBox * ar;
        const dh = ar >= 1 ? targetBox / ar : targetBox;
        g.drawImage(customImg, -dw * 0.5, -dh * 0.52, dw, dh);
      }
      if (opts.hurtFlash && opts.hurtFlash > 0) {
        g.globalAlpha = 0.42;
        g.fillStyle = PALETTE.creamSoft;
        g.beginPath();
        g.arc(0, -2 * s, 32 * s, 0, TAU);
        g.fill();
      }
      g.restore();
      return;
    }
    const strokeInk = PALETTE.ink;
    g.lineJoin = "round";
    g.lineCap = "round";
    switch (slotKey) {
      case "hero_shield":
        drawHeroShieldAPose(g, s, promo, strokeInk);
        break;
      case "hero_ranger":
        drawHeroRangerAPose(g, s, promo, strokeInk);
        break;
      case "hero_mage":
        drawHeroMageAPose(g, s, promo, strokeInk);
        break;
      case "tower_arrow":
        drawTowerArrow(g, s, star, strokeInk);
        break;
      case "tower_cannon":
        drawTowerCannon(g, s, star, strokeInk);
        break;
      case "tower_ice":
        drawTowerIce(g, s, star, strokeInk);
        break;
      case "tower_thunder":
        drawTowerThunder(g, s, star, strokeInk);
        break;
      case "tower_poison":
        drawTowerPoison(g, s, star, strokeInk);
        break;
      case "tower_barracks":
        drawTowerBarracks(g, s, star, strokeInk);
        break;
      case "boss_trial":
        drawBossTrial(g, s, strokeInk);
        break;
      case "boss_final":
        drawBossFinal(g, s, strokeInk);
        break;
      case "enemy_grunt":
      default:
        drawEnemyByArchetype(g, s, opts.archetype || "grunt", strokeInk);
        break;
    }
    if (opts.hurtFlash && opts.hurtFlash > 0) {
      g.globalAlpha = 0.55;
      g.fillStyle = PALETTE.creamSoft;
      g.beginPath();
      g.arc(0, 0, 36 * s, 0, TAU);
      g.fill();
    }
    g.restore();
  }
  function drawToyHead(g, s, y, stroke) {
    g.fillStyle = PALETTE.cream;
    g.strokeStyle = stroke;
    g.lineWidth = 3.2 * s;
    g.beginPath();
    g.arc(0, y * s, 17 * s, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = "#FFFFFF";
    g.beginPath();
    g.arc(-6 * s, (y - 6) * s, 3.5 * s, 0, TAU);
    g.fill();
    g.fillStyle = stroke;
    g.beginPath();
    g.arc(-6 * s, (y + 2) * s, 2.3 * s, 0, TAU);
    g.arc(6 * s, (y + 2) * s, 2.3 * s, 0, TAU);
    g.fill();
  }
  function drawHeroShieldAPose(g, s, promo, stroke) {
    drawContactShadow(g, 0, 40 * s, 28 * s, 8 * s);
    g.lineWidth = 3.2 * s;
    g.strokeStyle = stroke;
    if (promo) {
      g.fillStyle = promo === "mingwang" ? PALETTE.gold : PALETTE.coral;
      g.beginPath();
      g.moveTo(-20 * s, -4 * s);
      g.lineTo(20 * s, -4 * s);
      g.lineTo(28 * s, 36 * s);
      g.lineTo(-28 * s, 36 * s);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.fillStyle = PALETTE.woodDark;
    roundRectPath(g, -15 * s, 26 * s, 11 * s, 14 * s, 4 * s);
    g.fill();
    g.stroke();
    roundRectPath(g, 4 * s, 26 * s, 11 * s, 14 * s, 4 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.slate;
    g.beginPath();
    g.moveTo(-18 * s, -2 * s);
    g.lineTo(-32 * s, 18 * s);
    g.lineTo(-23 * s, 23 * s);
    g.lineTo(-13 * s, 8 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(18 * s, -2 * s);
    g.lineTo(32 * s, 18 * s);
    g.lineTo(23 * s, 23 * s);
    g.lineTo(13 * s, 8 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = promo === "mingwang" ? PALETTE.gold : PALETTE.wood;
    roundRectPath(g, -18 * s, -4 * s, 36 * s, 33 * s, 9 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.coral;
    roundRectPath(g, -11 * s, 2 * s, 22 * s, 20 * s, 6 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, 12 * s, 5 * s, 0, TAU);
    g.fill();
    drawToyHead(g, s, -19, stroke);
    g.fillStyle = promo === "liedi" ? PALETTE.coral : PALETTE.wood;
    g.beginPath();
    g.arc(0, -24 * s, 18 * s, Math.PI, 0);
    g.lineTo(20 * s, -22 * s);
    g.lineTo(-20 * s, -22 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = promo === "mingwang" ? PALETTE.gold : PALETTE.coral;
    roundRectPath(g, -4 * s, -45 * s, 8 * s, 11 * s, 3 * s);
    g.fill();
    g.stroke();
  }
  function drawHeroRangerAPose(g, s, promo, stroke) {
    drawContactShadow(g, 0, 40 * s, 25 * s, 7.5 * s);
    g.lineWidth = 3.2 * s;
    g.strokeStyle = stroke;
    if (promo) {
      g.fillStyle = promo === "duying" ? PALETTE.poisonMoss : PALETTE.mintDeep;
      g.beginPath();
      g.moveTo(-18 * s, -3 * s);
      g.lineTo(18 * s, -3 * s);
      g.lineTo(26 * s, 35 * s);
      g.lineTo(-26 * s, 35 * s);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.fillStyle = PALETTE.wood;
    roundRectPath(g, -13 * s, 26 * s, 10 * s, 14 * s, 4 * s);
    g.fill();
    g.stroke();
    roundRectPath(g, 3 * s, 26 * s, 10 * s, 14 * s, 4 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.canvas;
    g.beginPath();
    g.moveTo(-15 * s, -2 * s);
    g.lineTo(-30 * s, 18 * s);
    g.lineTo(-22 * s, 22 * s);
    g.lineTo(-11 * s, 7 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(15 * s, -2 * s);
    g.lineTo(30 * s, 18 * s);
    g.lineTo(22 * s, 22 * s);
    g.lineTo(11 * s, 7 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = promo === "duying" ? PALETTE.mintForest : PALETTE.mint;
    roundRectPath(g, -16 * s, -4 * s, 32 * s, 32 * s, 8 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.wood;
    g.fillRect(-15 * s, 14 * s, 30 * s, 6 * s);
    g.fillStyle = PALETTE.gold;
    g.fillRect(-4 * s, 13 * s, 8 * s, 8 * s);
    drawToyHead(g, s, -19, stroke);
    g.fillStyle = PALETTE.mintForest;
    g.beginPath();
    g.arc(0, -23 * s, 17 * s, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, -39 * s, 5 * s, 0, TAU);
    g.fill();
    g.stroke();
  }
  function drawHeroMageAPose(g, s, promo, stroke) {
    drawContactShadow(g, 0, 40 * s, 26 * s, 7.5 * s);
    g.lineWidth = 3.2 * s;
    g.strokeStyle = stroke;
    g.fillStyle = promo === "bingpo" ? PALETTE.frostJade : PALETTE.canvas;
    g.beginPath();
    g.moveTo(-16 * s, -3 * s);
    g.lineTo(-33 * s, 19 * s);
    g.lineTo(-22 * s, 25 * s);
    g.lineTo(-12 * s, 10 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(16 * s, -3 * s);
    g.lineTo(33 * s, 19 * s);
    g.lineTo(22 * s, 25 * s);
    g.lineTo(12 * s, 10 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.cream;
    g.beginPath();
    g.moveTo(-15 * s, -4 * s);
    g.lineTo(15 * s, -4 * s);
    g.lineTo(21 * s, 36 * s);
    g.lineTo(-21 * s, 36 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = promo === "leifa" ? PALETTE.gold : promo === "bingpo" ? PALETTE.frostJade : PALETTE.coral;
    g.fillRect(-5 * s, -3 * s, 10 * s, 38 * s);
    g.strokeRect(-5 * s, -3 * s, 10 * s, 38 * s);
    drawToyHead(g, s, -19, stroke);
    g.fillStyle = PALETTE.wood;
    g.beginPath();
    g.moveTo(0, -45 * s);
    g.lineTo(20 * s, -24 * s);
    g.lineTo(-20 * s, -24 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, -32 * s, 4 * s, 0, TAU);
    g.fill();
  }
  function drawTowerBasePlinth(g, s, star, stroke) {
    drawContactShadow(g, 0, 34 * s, 28 * s, 8 * s);
    g.fillStyle = star >= 3 ? PALETTE.goldSoft : PALETTE.canvas;
    g.strokeStyle = stroke;
    g.lineWidth = 3 * s;
    roundRectPath(g, -26 * s, 12 * s, 52 * s, 22 * s, 7 * s);
    g.fill();
    g.stroke();
  }
  function drawTowerArrow(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.wood;
    roundRectPath(g, -18 * s, -10 * s, 36 * s, 26 * s, 6 * s);
    g.fill();
    g.stroke();
    g.fillStyle = star >= 3 ? PALETTE.coral : PALETTE.woodDark;
    g.beginPath();
    g.moveTo(0, -34 * s);
    g.lineTo(25 * s, -10 * s);
    g.lineTo(-25 * s, -10 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = PALETTE.gold;
    g.lineWidth = 4 * s;
    g.beginPath();
    g.arc(0, -4 * s, 16 * s, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -24 * s);
    g.lineTo(0, 6 * s);
    g.stroke();
  }
  function drawTowerCannon(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.wood;
    roundRectPath(g, -22 * s, 2 * s, 44 * s, 16 * s, 6 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.slateDark;
    g.beginPath();
    g.arc(0, -8 * s, 20 * s, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.slateLight;
    g.beginPath();
    g.arc(-7 * s, -15 * s, 5 * s, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.ink;
    g.beginPath();
    g.arc(0, -11 * s, 9 * s, 0, TAU);
    g.fill();
    g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.coral;
    g.beginPath();
    g.arc(0, -11 * s, 4.5 * s, 0, TAU);
    g.fill();
  }
  function drawTowerIce(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.frostJade;
    g.beginPath();
    g.moveTo(0, -36 * s);
    g.lineTo(20 * s, -6 * s);
    g.lineTo(0, 18 * s);
    g.lineTo(-20 * s, -6 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.creamSoft;
    g.beginPath();
    g.moveTo(0, -24 * s);
    g.lineTo(9 * s, -6 * s);
    g.lineTo(0, 7 * s);
    g.lineTo(-9 * s, -6 * s);
    g.closePath();
    g.fill();
  }
  function drawTowerThunder(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.slate;
    roundRectPath(g, -18 * s, -4 * s, 36 * s, 20 * s, 6 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.cream;
    g.beginPath();
    g.arc(0, -14 * s, 17 * s, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.moveTo(4 * s, -27 * s);
    g.lineTo(-8 * s, -13 * s);
    g.lineTo(1 * s, -13 * s);
    g.lineTo(-4 * s, 0);
    g.lineTo(9 * s, -15 * s);
    g.lineTo(0, -15 * s);
    g.closePath();
    g.fill();
  }
  function drawTowerPoison(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.mintForest;
    roundRectPath(g, -20 * s, -12 * s, 40 * s, 28 * s, 11 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.mint;
    g.beginPath();
    g.ellipse(0, -12 * s, 19 * s, 7 * s, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.mintLight;
    g.beginPath();
    g.arc(-6 * s, -24 * s, 5 * s, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(7 * s, -31 * s, 6.5 * s, 0, TAU);
    g.fill();
    g.stroke();
  }
  function drawTowerBarracks(g, s, star, stroke) {
    drawTowerBasePlinth(g, s, star, stroke);
    g.fillStyle = PALETTE.cream;
    g.beginPath();
    g.moveTo(-22 * s, 16 * s);
    g.lineTo(-14 * s, -16 * s);
    g.lineTo(14 * s, -16 * s);
    g.lineTo(22 * s, 16 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = star >= 3 ? PALETTE.gold : PALETTE.coral;
    g.beginPath();
    g.moveTo(0, -34 * s);
    g.lineTo(22 * s, -14 * s);
    g.lineTo(-22 * s, -14 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.wood;
    roundRectPath(g, -7 * s, -1 * s, 14 * s, 17 * s, 4 * s);
    g.fill();
    g.stroke();
  }
  function drawEnemyByArchetype(g, s, archetype, stroke) {
    if (archetype === "boss") {
      drawBossFinal(g, s, stroke);
      return;
    }
    if (archetype === "elite") {
      drawBossTrial(g, s * 0.92, stroke);
      return;
    }
    const isFlyer = archetype === "flyer";
    drawContactShadow(g, 0, (isFlyer ? 38 : 30) * s, 20 * s, 6 * s);
    g.strokeStyle = stroke;
    g.lineWidth = 3 * s;
    if (isFlyer) {
      g.fillStyle = PALETTE.canvasDeep;
      g.beginPath();
      g.moveTo(-30 * s, -4 * s);
      g.lineTo(0, -14 * s);
      g.lineTo(30 * s, -4 * s);
      g.lineTo(0, 8 * s);
      g.closePath();
      g.fill();
      g.stroke();
    }
    const bodyColor = archetype === "runner" ? PALETTE.coral : archetype === "brute" ? PALETTE.slateDark : archetype === "shaman" ? PALETTE.mintForest : PALETTE.wood;
    g.fillStyle = bodyColor;
    g.beginPath();
    g.arc(0, (isFlyer ? -6 : 4) * s, (archetype === "brute" ? 23 : 19) * s, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.canvas;
    g.beginPath();
    g.moveTo(-15 * s, -12 * s);
    g.lineTo(-22 * s, -25 * s);
    g.lineTo(-7 * s, -17 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(15 * s, -12 * s);
    g.lineTo(22 * s, -25 * s);
    g.lineTo(7 * s, -17 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(-6 * s, (isFlyer ? -6 : 3) * s, 3.4 * s, 0, TAU);
    g.arc(6 * s, (isFlyer ? -6 : 3) * s, 3.4 * s, 0, TAU);
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = 2.4 * s;
    g.beginPath();
    g.moveTo(-10 * s, (isFlyer ? -11 : -2) * s);
    g.lineTo(-3 * s, (isFlyer ? -9 : 0) * s);
    g.moveTo(10 * s, (isFlyer ? -11 : -2) * s);
    g.lineTo(3 * s, (isFlyer ? -9 : 0) * s);
    g.stroke();
  }
  function drawBossTrial(g, s, stroke) {
    drawContactShadow(g, 0, 38 * s, 32 * s, 9 * s);
    g.strokeStyle = stroke;
    g.lineWidth = 3.4 * s;
    g.fillStyle = PALETTE.woodDark;
    g.beginPath();
    g.moveTo(-20 * s, -8 * s);
    g.lineTo(-40 * s, -18 * s);
    g.lineTo(-34 * s, 14 * s);
    g.lineTo(-18 * s, 12 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(20 * s, -8 * s);
    g.lineTo(40 * s, -18 * s);
    g.lineTo(34 * s, 14 * s);
    g.lineTo(18 * s, 12 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.slateDark;
    roundRectPath(g, -24 * s, -18 * s, 48 * s, 50 * s, 14 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.moveTo(-18 * s, -18 * s);
    g.lineTo(-26 * s, -38 * s);
    g.lineTo(-8 * s, -18 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(18 * s, -18 * s);
    g.lineTo(26 * s, -38 * s);
    g.lineTo(8 * s, -18 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(-9 * s, -2 * s, 4.2 * s, 0, TAU);
    g.arc(9 * s, -2 * s, 4.2 * s, 0, TAU);
    g.fill();
  }
  function drawBossFinal(g, s, stroke) {
    drawContactShadow(g, 0, 40 * s, 36 * s, 10 * s);
    g.strokeStyle = stroke;
    g.lineWidth = 3.6 * s;
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.moveTo(-22 * s, -12 * s);
    g.lineTo(-44 * s, -26 * s);
    g.lineTo(-38 * s, 16 * s);
    g.lineTo(-20 * s, 14 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(22 * s, -12 * s);
    g.lineTo(44 * s, -26 * s);
    g.lineTo(38 * s, 16 * s);
    g.lineTo(20 * s, 14 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.woodDark;
    roundRectPath(g, -26 * s, -20 * s, 52 * s, 54 * s, 15 * s);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.moveTo(0, -44 * s);
    g.lineTo(11 * s, -20 * s);
    g.lineTo(-11 * s, -20 * s);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.coral;
    g.beginPath();
    g.arc(-10 * s, -2 * s, 4.8 * s, 0, TAU);
    g.arc(10 * s, -2 * s, 4.8 * s, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.gold;
    roundRectPath(g, -12 * s, 12 * s, 24 * s, 7 * s, 3 * s);
    g.fill();
  }
  function drawBarracksSoldier(g, x, y, elite, hpRatio, customImg = null, walkPhase = 0, isMoving = false, attackAnimTimer = 0, hurtFlash = 0) {
    const pose = resolveUnitAnimPose(walkPhase, isMoving, attackAnimTimer, -1);
    g.save();
    g.translate(x, y + pose.offsetY);
    drawContactShadow(g, 0, 12 - pose.offsetY * 0.4, 11, 3.8);
    if (pose.swayAngle) {
      g.rotate(pose.swayAngle);
    }
    if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
      const sz = elite ? 33 : 29;
      const iw = customImg.naturalWidth || customImg.width;
      const ih = customImg.naturalHeight || customImg.height;
      if (iw >= 260 && ih >= 260) {
        const cellW = Math.floor(iw / 2);
        const cellH = Math.floor(ih / 2);
        const sx = pose.frameIndex % 2 * cellW;
        const sy = Math.floor(pose.frameIndex / 2) * cellH;
        g.drawImage(customImg, sx, sy, cellW, cellH, -sz * 0.5, -sz * 0.58, sz, sz);
      } else {
        g.drawImage(customImg, -sz * 0.5, -sz * 0.58, sz, sz);
      }
      if (hurtFlash > 0) {
        g.globalAlpha = 0.42;
        g.fillStyle = PALETTE.creamSoft;
        g.beginPath();
        g.arc(0, -2, sz * 0.35, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
      }
    } else {
      g.strokeStyle = PALETTE.ink;
      g.lineWidth = 2;
      g.fillStyle = elite ? PALETTE.gold : PALETTE.mintForest;
      roundRectPath(g, -7, -3, 14, 13, 4);
      g.fill();
      g.stroke();
      g.fillStyle = PALETTE.cream;
      g.beginPath();
      g.arc(0, -8, 6, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = elite ? PALETTE.coral : PALETTE.wood;
      g.beginPath();
      g.arc(7, 3, 5, 0, TAU);
      g.fill();
      g.stroke();
    }
    if (pose.swayAngle) {
      g.rotate(-pose.swayAngle);
    }
    g.fillStyle = PALETTE.woodDark;
    g.fillRect(-9, -20, 18, 3.5);
    g.fillStyle = PALETTE.hpGreen;
    g.fillRect(-9, -20, Math.max(0, 18 * hpRatio), 3.5);
    g.restore();
  }
  function drawTowerMuzzleFlash(g, towerId, star, cx, cy, fireAngle, flashTimer) {
    if (flashTimer <= 0) return;
    const alpha = Math.min(1, flashTimer / 0.22);
    g.save();
    g.globalAlpha = alpha;
    if (towerId === "barracks") {
      g.fillStyle = PALETTE.gold;
      g.beginPath();
      g.arc(cx, cy + 10, 8 * alpha, 0, TAU);
      g.fill();
      g.restore();
      return;
    }
    if (towerId === "thunder") {
      g.strokeStyle = PALETTE.gold;
      g.lineWidth = star >= 3 ? 2.8 : 2;
      g.beginPath();
      g.arc(cx, cy - 8, 10 + (1 - alpha) * 14, 0, TAU);
      g.stroke();
      g.restore();
      return;
    }
    if (towerId === "poison") {
      g.fillStyle = PALETTE.mint;
      g.beginPath();
      g.arc(cx - 5, cy - 15 - (1 - alpha) * 6, 3.5, 0, TAU);
      g.arc(cx + 6, cy - 17 - (1 - alpha) * 7, 4, 0, TAU);
      g.fill();
      g.restore();
      return;
    }
    const mx = cx + Math.cos(fireAngle) * 14;
    const my = cy - 6 + Math.sin(fireAngle) * 14;
    g.translate(mx, my);
    g.rotate(fireAngle);
    if (towerId === "cannon") {
      g.fillStyle = PALETTE.coral;
      g.beginPath();
      g.arc(2, 0, (star >= 3 ? 9 : 7) * alpha, 0, TAU);
      g.fill();
      g.fillStyle = PALETTE.gold;
      g.beginPath();
      g.arc(0, 0, 4.5 * alpha, 0, TAU);
      g.fill();
    } else if (towerId === "ice") {
      g.strokeStyle = PALETTE.creamSoft;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-5, 0);
      g.lineTo(7, 0);
      g.moveTo(1, -5);
      g.lineTo(1, 5);
      g.stroke();
    } else {
      g.strokeStyle = star >= 3 ? PALETTE.gold : PALETTE.creamSoft;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-2, -6);
      g.quadraticCurveTo(5, 0, -2, 6);
      g.stroke();
    }
    g.restore();
  }
  var PROJ_SLOT_MAP = {
    arrow: "proj_arrow",
    cannon: "proj_cannon",
    ice: "proj_ice",
    thunder_orb: "proj_thunder",
    poison: "proj_poison",
    talisman: "proj_talisman",
    venom_dagger: "proj_venom_dagger"
  };
  function drawProjectileItem(g, p, customImages) {
    const starScale = p.star >= 3 ? 1.26 : 1;
    const lift = Math.max(0, p.groundY - p.y);
    if (p.arcHeight > 0) {
      const shadowScale = Math.max(0.55, 1 - lift / 130);
      g.save();
      g.fillStyle = PALETTE.contactShadow;
      g.beginPath();
      g.ellipse(
        p.groundX,
        p.groundY + 4,
        7.5 * shadowScale * starScale,
        3.4 * shadowScale * starScale,
        0,
        0,
        TAU
      );
      g.fill();
      g.restore();
    }
    g.save();
    const tailLen = (p.star >= 3 ? 19 : 12) * (p.kind === "cannon" ? 0.75 : 1);
    const tailX = p.x - Math.cos(p.angle) * tailLen;
    const tailY = p.y - Math.sin(p.angle) * tailLen;
    g.strokeStyle = p.star >= 3 && (p.kind === "arrow" || p.kind === "thunder_orb") ? PALETTE.gold : p.kind === "ice" ? PALETTE.frostJade : p.kind === "poison" || p.kind === "venom_dagger" ? PALETTE.mint : p.color;
    g.globalAlpha = p.star >= 3 ? 0.65 : 0.4;
    g.lineWidth = p.star >= 3 ? 4.2 : 2.5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(tailX, tailY);
    g.lineTo(p.x, p.y);
    g.stroke();
    g.restore();
    const slotKey = PROJ_SLOT_MAP[p.kind];
    const img = customImages[slotKey] || null;
    const apexBoost = 1 + Math.min(0.24, lift * 45e-4);
    const baseSize = p.kind === "arrow" ? 23 : p.kind === "venom_dagger" ? 21 : p.kind === "ice" ? 21 : p.kind === "talisman" ? 21 : p.kind === "cannon" ? 19 : p.kind === "poison" ? 19 : 19;
    const drawSize = baseSize * starScale * apexBoost;
    g.save();
    g.translate(p.x, p.y);
    const useSpin = p.kind === "cannon" || p.kind === "poison" || p.kind === "thunder_orb";
    g.rotate(useSpin ? p.spin : p.angle);
    if (p.star >= 3) {
      g.save();
      g.globalAlpha = 0.34;
      g.fillStyle = PALETTE.gold;
      g.beginPath();
      g.arc(0, 0, drawSize * 0.46, 0, TAU);
      g.fill();
      g.restore();
    }
    if (img && img.complete && (img.naturalWidth || img.width) > 0) {
      g.drawImage(img, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      g.restore();
      return;
    }
    g.fillStyle = p.color;
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 1.6;
    if (p.kind === "arrow" || p.kind === "venom_dagger") {
      g.beginPath();
      g.moveTo(drawSize * 0.45, 0);
      g.lineTo(-drawSize * 0.35, -drawSize * 0.2);
      g.lineTo(-drawSize * 0.2, 0);
      g.lineTo(-drawSize * 0.35, drawSize * 0.2);
      g.closePath();
      g.fill();
      g.stroke();
    } else {
      g.beginPath();
      g.arc(0, 0, drawSize * 0.32, 0, TAU);
      g.fill();
      g.stroke();
    }
    g.restore();
  }
  function drawImpactEffectItem(g, eff) {
    const prog = Math.max(0, Math.min(1, eff.age / Math.max(0.01, eff.life)));
    const alpha = 1 - prog;
    g.save();
    if (eff.kind === "poison_puddle") {
      g.globalAlpha = alpha * 0.52;
      g.fillStyle = PALETTE.mint;
      g.strokeStyle = PALETTE.poisonMoss;
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(eff.x, eff.y + 6, eff.radius, eff.radius * 0.48, 0, 0, TAU);
      g.fill();
      g.stroke();
      const bOff = Math.sin(eff.age * 9) * 5;
      g.fillStyle = PALETTE.gold;
      g.beginPath();
      g.arc(eff.x - 7, eff.y + 4 - prog * 6, 2.5, 0, TAU);
      g.arc(eff.x + 8, eff.y + 7 + bOff * 0.3, 3, 0, TAU);
      g.fill();
      g.restore();
      return;
    }
    if (eff.kind === "crescent_slash") {
      g.translate(eff.x, eff.y);
      g.rotate(eff.angle);
      g.globalAlpha = alpha * 0.9;
      const r2 = eff.radius * (0.65 + prog * 0.45);
      g.strokeStyle = eff.color;
      g.lineWidth = 7 * alpha;
      g.lineCap = "round";
      g.beginPath();
      g.arc(0, 0, r2, -Math.PI * 0.42, Math.PI * 0.42);
      g.stroke();
      g.strokeStyle = PALETTE.gold;
      g.lineWidth = 3 * alpha;
      g.beginPath();
      g.arc(2, 0, r2 * 0.88, -Math.PI * 0.36, Math.PI * 0.36);
      g.stroke();
      g.restore();
      return;
    }
    if (eff.kind === "ice_shatter") {
      g.translate(eff.x, eff.y);
      g.globalAlpha = alpha * 0.85;
      const r2 = eff.radius * (0.4 + prog * 0.75);
      g.strokeStyle = PALETTE.frostJade;
      g.lineWidth = 2.4;
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + prog * 0.4;
        g.beginPath();
        g.moveTo(Math.cos(a) * r2 * 0.25, Math.sin(a) * r2 * 0.25);
        g.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        g.stroke();
      }
      g.restore();
      return;
    }
    if (eff.kind === "melee_clash") {
      g.translate(eff.x, eff.y);
      g.globalAlpha = alpha;
      const r2 = eff.radius * (0.45 + prog * 0.65);
      g.strokeStyle = eff.color;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(-r2, -r2 * 0.5);
      g.lineTo(r2, r2 * 0.5);
      g.moveTo(-r2 * 0.5, r2);
      g.lineTo(r2 * 0.5, -r2);
      g.stroke();
      g.restore();
      return;
    }
    g.globalAlpha = alpha * 0.85;
    const r = eff.radius * (0.35 + prog * 0.8);
    g.strokeStyle = eff.color;
    g.lineWidth = Math.max(1.5, 4.5 * alpha);
    g.beginPath();
    g.ellipse(eff.x, eff.y, r, r * 0.68, 0, 0, TAU);
    g.stroke();
    g.strokeStyle = PALETTE.gold;
    g.lineWidth = Math.max(1, 2 * alpha);
    g.beginPath();
    g.ellipse(eff.x, eff.y, r * 0.65, r * 0.44, 0, 0, TAU);
    g.stroke();
    g.restore();
  }
  function drawCompanionPet(g, petId, x, y, t, customImg = null, size = 30) {
    const bob = Math.sin(t * 4) * 2.5;
    g.save();
    g.translate(x, y + bob);
    drawContactShadow(g, 0, size * 0.42 - bob * 0.4, size * 0.34, size * 0.11);
    if (customImg && customImg.complete && (customImg.naturalWidth || customImg.width) > 0) {
      g.drawImage(customImg, -size * 0.5, -size * 0.52, size, size);
      g.restore();
      return;
    }
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 2;
    const bodyCol = petId === "qilin" ? PALETTE.coral : petId === "xuanwu" ? PALETTE.mintForest : PALETTE.cream;
    g.fillStyle = bodyCol;
    g.beginPath();
    g.arc(0, 0, 9.5, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.arc(0, -9, 3.5, 0, TAU);
    g.fill();
    g.fillStyle = PALETTE.ink;
    g.beginPath();
    g.arc(-3, -1, 1.5, 0, TAU);
    g.arc(3, -1, 1.5, 0, TAU);
    g.fill();
    g.restore();
  }

  // src/render/ui.ts
  var FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';
  var hudAtlas = null;
  function ensureAtlas() {
    if (!hudAtlas) hudAtlas = bakeHudIconAtlas();
    return hudAtlas;
  }
  function drawAtlasIcon(g, col, row, x, y, size) {
    const atlas = ensureAtlas();
    if (!atlas) return;
    g.drawImage(atlas, col * 64, row * 64, 64, 64, x - size * 0.5, y - size * 0.5, size, size);
  }
  function fitFont(g, text, size, maxW, weight = "bold") {
    let s = size;
    g.font = `${weight} ${Math.round(s)}px ${FONT_STACK}`;
    while (s > 9 && g.measureText(text).width > maxW) {
      s -= 0.8;
      g.font = `${weight} ${Math.round(s)}px ${FONT_STACK}`;
    }
  }
  function drawToyCard(g, r, fill, border = PALETTE.woodDark, radius = 10, shadowOffset = 3) {
    if (shadowOffset > 0) {
      g.fillStyle = PALETTE.softShadow;
      roundRectPath(g, r.x + 2, r.y + shadowOffset, r.w, r.h, radius);
      g.fill();
    }
    g.fillStyle = fill;
    g.strokeStyle = border;
    g.lineWidth = 2;
    roundRectPath(g, r.x, r.y, r.w, r.h, radius);
    g.fill();
    g.stroke();
  }
  function drawToyButton(g, hits, r, label, action, opts = {}) {
    const fill = opts.disabled ? PALETTE.slateLight : opts.fill || PALETTE.coral;
    const textCol = opts.disabled ? PALETTE.inkSoft : opts.textColor || PALETTE.creamSoft;
    const rad = opts.radius || 9;
    g.fillStyle = PALETTE.softShadow;
    roundRectPath(g, r.x + 1.5, r.y + 3, r.w, r.h, rad);
    g.fill();
    g.fillStyle = fill;
    g.strokeStyle = PALETTE.ink;
    g.lineWidth = 2;
    roundRectPath(g, r.x, r.y, r.w, r.h, rad);
    g.fill();
    g.stroke();
    g.fillStyle = "rgba(255, 255, 255, 0.24)";
    roundRectPath(g, r.x + 3, r.y + 2, r.w - 6, Math.max(4, r.h * 0.22), Math.max(3, rad - 3));
    g.fill();
    g.fillStyle = textCol;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (opts.subLabel) {
      fitFont(g, label, opts.fontSize || 13, r.w - 10, "bold");
      g.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.37);
      fitFont(g, opts.subLabel, 10, r.w - 8, "600");
      g.fillText(opts.subLabel, r.x + r.w * 0.5, r.y + r.h * 0.72);
    } else {
      fitFont(g, label, opts.fontSize || 13, r.w - 10, "bold");
      g.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.52);
    }
    if (opts.badgeDot) {
      g.fillStyle = PALETTE.coral;
      g.strokeStyle = PALETTE.cream;
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(r.x + r.w - 5, r.y + 5, 5.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    if (!opts.disabled) {
      hits.push({ rect: r, action, payload: opts.payload });
    }
  }
  function renderFullGame(g, canvas, state, L, customImages, nowSec) {
    const hits = [];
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
      L.dpr * L.oy + shY
    );
    g.fillStyle = PALETTE.cream;
    g.fillRect(0, 0, L.W, L.H);
    if (state.phase === "title") {
      renderTitleScreen(g, state, L, hits, customImages, nowSec);
    } else {
      renderBattleScreen(g, state, L, hits, customImages, nowSec);
      if (state.phase === "won" || state.phase === "lost") {
        renderSettlementModal(g, state, L, hits);
      }
    }
    if (state.toastTimer > 0 && state.toastText) {
      const alpha = Math.min(1, state.toastTimer * 2);
      g.save();
      g.globalAlpha = alpha;
      const tw = Math.min(L.W - 24, 336);
      const box = { x: (L.W - tw) * 0.5, y: L.hudTop + 4, w: tw, h: 28 };
      drawToyCard(g, box, PALETTE.woodDark, PALETTE.gold, 14, 2);
      g.fillStyle = PALETTE.creamSoft;
      g.textAlign = "center";
      g.textBaseline = "middle";
      fitFont(g, state.toastText, 11.5, tw - 18, "bold");
      g.fillText(state.toastText, box.x + box.w * 0.5, box.y + box.h * 0.52);
      g.restore();
    }
    return hits;
  }
  function renderTitleScreen(g, state, L, hits, customImages, nowSec) {
    g.fillStyle = PALETTE.mintLight;
    g.beginPath();
    g.moveTo(0, 250);
    g.quadraticCurveTo(95, 175, 195, 225);
    g.quadraticCurveTo(295, 165, 390, 230);
    g.lineTo(390, L.H);
    g.lineTo(0, L.H);
    g.closePath();
    g.fill();
    g.fillStyle = PALETTE.mint;
    g.beginPath();
    g.moveTo(0, 310);
    g.quadraticCurveTo(130, 255, 255, 295);
    g.quadraticCurveTo(330, 265, 390, 300);
    g.lineTo(390, L.H);
    g.lineTo(0, L.H);
    g.closePath();
    g.fill();
    const meritPill = { x: 14, y: L.capTop + 1, w: 132, h: 30 };
    drawToyCard(g, meritPill, PALETTE.creamSoft, PALETTE.wood, 15, 2);
    drawAtlasIcon(g, 0, 0, meritPill.x + 17, meritPill.y + 15, 20);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    g.textBaseline = "middle";
    fitFont(g, `功勋 ${state.save.merit}`, 12.5, 96, "bold");
    g.fillText(`功勋 ${state.save.merit}`, meritPill.x + 31, meritPill.y + 16);
    drawToyButton(
      g,
      hits,
      { x: 154, y: L.capTop + 1, w: 72, h: 30 },
      state.muted ? "静音:开" : "音效:开",
      "toggle_mute",
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 11, radius: 15 }
    );
    const titleY = L.hudTop + 12;
    const plaque = { x: 32, y: titleY, w: L.W - 64, h: 74 };
    drawToyCard(g, plaque, PALETTE.creamSoft, PALETTE.woodDark, 14, 4);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitFont(g, "蜀 道 守 卫", 30, plaque.w - 24, "bold");
    g.fillText("蜀 道 守 卫", L.W * 0.5, titleY + 28);
    g.fillStyle = PALETTE.wood;
    fitFont(g, "英雄走位救场 · 机关合成 · 秘境刷宝觉醒", 11.5, plaque.w - 20, "600");
    g.fillText("英雄走位救场 · 机关合成 · 秘境刷宝觉醒", L.W * 0.5, titleY + 55);
    const stageY = titleY + 188;
    const stageCard = { x: 24, y: titleY + 88, w: L.W - 48, h: 176 };
    drawToyCard(g, stageCard, PALETTE.creamSoft, PALETTE.wood, 14, 3);
    g.fillStyle = PALETTE.mintLight;
    roundRectPath(g, stageCard.x + 12, stageCard.y + 108, stageCard.w - 24, 54, 10);
    g.fill();
    const curHeroId = state.trialHeroId || state.save.selectedHero;
    const curHeroDef = HEROES[curHeroId];
    g.save();
    g.translate(L.W * 0.5, stageY);
    drawCharacterSlot(g, curHeroDef.slotKey, 108, customImages[curHeroDef.slotKey] || null);
    g.restore();
    const petSlotKey = `pet_${state.save.selectedPet}`;
    drawCompanionPet(
      g,
      state.save.selectedPet,
      L.W * 0.5 + 66,
      stageY + 2,
      nowSec,
      customImages[petSlotKey] || null,
      46
    );
    g.fillStyle = PALETTE.ink;
    g.textAlign = "center";
    const trialTag = state.trialHeroId ? "（本局免费试用）" : "";
    fitFont(
      g,
      `出战：${curHeroDef.name}${trialTag} · 灵兽：${PETS[state.save.selectedPet].name}`,
      12.5,
      stageCard.w - 20,
      "bold"
    );
    g.fillText(
      `出战：${curHeroDef.name}${trialTag} · 灵兽：${PETS[state.save.selectedPet].name}`,
      L.W * 0.5,
      stageCard.y + 22
    );
    g.fillStyle = PALETTE.inkSoft;
    fitFont(g, `${curHeroDef.roleTag} ｜ 大招【${curHeroDef.ultName}】`, 11, stageCard.w - 24, "600");
    g.fillText(
      `${curHeroDef.roleTag} ｜ 大招【${curHeroDef.ultName}】`,
      L.W * 0.5,
      stageCard.y + 152
    );
    const diffBoxY = stageCard.y + stageCard.h + 12;
    const diffCard = { x: 18, y: diffBoxY, w: L.W - 36, h: 126 };
    drawToyCard(g, diffCard, PALETTE.creamSoft, PALETTE.wood, 12, 3);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    fitFont(g, "选择守关难度（15波防守 · 通关难1解锁无尽冲榜）", 11.5, diffCard.w - 24, "bold");
    g.fillText("选择守关难度（15波防守 · 通关难1解锁无尽冲榜）", diffCard.x + 12, diffCard.y + 18);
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
        "select_diff",
        {
          payload: String(d),
          fill: selected ? PALETTE.coral : unlocked ? PALETTE.canvas : PALETTE.slateLight,
          textColor: selected ? PALETTE.creamSoft : PALETTE.ink,
          fontSize: 12,
          disabled: !unlocked
        }
      );
    }
    const activeDiff = DIFFICULTIES[Math.max(0, Math.min(4, state.save.selectedDiff - 1))];
    g.fillStyle = PALETTE.woodDark;
    g.textAlign = "left";
    const descLine = state.endlessMode ? `无尽模式 · 历史最高坚守：${state.save.bestEndlessWave} 波（全词缀轮转）` : `${activeDiff.name}：${activeDiff.introNote}（功勋×${activeDiff.rewardMult}）`;
    fitFont(g, descLine, 11, diffCard.w - 118, "600");
    g.fillText(descLine, diffCard.x + 12, diffCard.y + 94);
    drawToyButton(
      g,
      hits,
      { x: diffCard.x + diffCard.w - 102, y: diffCard.y + 76, w: 90, h: 36 },
      state.save.endlessUnlocked ? state.endlessMode ? "✓无尽冲榜" : "无尽冲榜" : "🔒无尽模式",
      "toggle_endless",
      {
        fill: state.endlessMode ? PALETTE.gold : PALETTE.canvas,
        textColor: PALETTE.ink,
        fontSize: 11.5,
        disabled: !state.save.endlessUnlocked
      }
    );
    const startY = diffCard.y + diffCard.h + 14;
    drawToyButton(
      g,
      hits,
      { x: 36, y: startY, w: L.W - 72, h: 58 },
      state.endlessMode ? "开启无尽守卫" : `挥师守关 · 难${state.save.selectedDiff}`,
      "start_match",
      {
        subLabel: "单局3-5分钟 · 10级流派觉醒 · 挑战门爆神装",
        fill: PALETTE.coral,
        textColor: PALETTE.creamSoft,
        fontSize: 18,
        radius: 14
      }
    );
    const navY = Math.min(L.safeBottom - 56, startY + 74);
    const navItems = [
      { id: "heroes", label: "点将台", dot: state.save.merit >= 100 && state.save.unlockedHeroes.length < 3 },
      { id: "pets", label: "灵兽录", dot: state.save.merit >= 80 && state.save.unlockedPets.length < 3 },
      { id: "talents", label: "天工树", dot: state.save.merit >= 35 },
      { id: "codex", label: "图鉴悬赏", dot: Object.keys(state.save.dailyClaims).length === 0 }
    ];
    const navW = (L.W - 36 - 18) / 4;
    navItems.forEach((item, idx) => {
      drawToyButton(
        g,
        hits,
        { x: 18 + idx * (navW + 6), y: navY, w: navW, h: 48 },
        item.label,
        "open_title_modal",
        {
          payload: item.id,
          fill: PALETTE.creamSoft,
          textColor: PALETTE.ink,
          fontSize: 12.5,
          badgeDot: item.dot
        }
      );
    });
    if (state.titleModal !== "none") {
      renderTitleModal(g, state, L, hits, customImages);
    }
  }
  function renderTitleModal(g, state, L, hits, customImages) {
    g.fillStyle = "rgba(53, 41, 30, 0.48)";
    g.fillRect(0, 0, L.W, L.H);
    const card = { x: 14, y: L.hudTop + 4, w: L.W - 28, h: L.safeBottom - L.hudTop - 16 };
    drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
    const titles = {
      heroes: "点将台 · 三大英雄与觉醒流派",
      pets: "灵兽录 · 随身光环养成",
      talents: "天工树 · 12节点永久加成",
      codex: "兵符图鉴与每日悬赏"
    };
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    g.textBaseline = "middle";
    fitFont(g, titles[state.titleModal] || "详情", 16, card.w - 86, "bold");
    g.fillText(titles[state.titleModal] || "详情", card.x + 14, card.y + 24);
    drawToyButton(
      g,
      hits,
      { x: card.x + card.w - 64, y: card.y + 10, w: 52, h: 28 },
      "关闭",
      "close_title_modal",
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 }
    );
    if (state.titleModal === "heroes") {
      HERO_ORDER.forEach((hid, idx) => {
        const def = HEROES[hid];
        const unlocked = state.save.unlockedHeroes.includes(hid);
        const selected = (state.trialHeroId || state.save.selectedHero) === hid;
        const row = { x: card.x + 10, y: card.y + 48 + idx * 176, w: card.w - 20, h: 166 };
        drawToyCard(g, row, selected ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 10, 2);
        g.save();
        g.translate(row.x + 42, row.y + 62);
        drawCharacterSlot(g, def.slotKey, 68, customImages[def.slotKey] || null);
        g.restore();
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, `${def.name}（${def.attrLabel}）`, 14, row.w - 100, "bold");
        g.fillText(`${def.name}（${def.attrLabel}）`, row.x + 84, row.y + 22);
        g.fillStyle = PALETTE.woodDark;
        fitFont(g, `定位：${def.roleTag} · 阻挡${def.blockCap}`, 11, row.w - 94, "600");
        g.fillText(`定位：${def.roleTag} · 阻挡${def.blockCap}`, row.x + 84, row.y + 42);
        fitFont(g, `大招【${def.ultName}】：${def.ultDesc}`, 10.5, row.w - 94, "normal");
        g.fillText(`大招【${def.ultName}】：${def.ultDesc}`, row.x + 84, row.y + 62);
        fitFont(
          g,
          `10级觉醒：${def.promotions[0].name} / ${def.promotions[1].name}`,
          10.5,
          row.w - 94,
          "bold"
        );
        g.fillText(
          `10级觉醒：${def.promotions[0].name} / ${def.promotions[1].name}`,
          row.x + 84,
          row.y + 82
        );
        if (unlocked) {
          drawToyButton(
            g,
            hits,
            { x: row.x + 84, y: row.y + 114, w: 120, h: 36 },
            selected ? "✓ 当前挂帅" : "选为出战英雄",
            "pick_hero",
            {
              payload: hid,
              fill: selected ? PALETTE.mintForest : PALETTE.coral,
              fontSize: 12
            }
          );
        } else {
          drawToyButton(
            g,
            hits,
            { x: row.x + 84, y: row.y + 114, w: 132, h: 36 },
            `功勋解锁 (${def.unlockCost})`,
            "unlock_hero",
            {
              payload: hid,
              fill: state.save.merit >= def.unlockCost ? PALETTE.coral : PALETTE.slateLight,
              disabled: state.save.merit < def.unlockCost,
              subLabel: `或通关难${def.unlockDifficulty}直解`,
              fontSize: 11.5
            }
          );
          drawToyButton(
            g,
            hits,
            { x: row.x + 224, y: row.y + 114, w: 106, h: 36 },
            state.trialHeroId === hid ? "✓已选试玩" : "限免试玩1局",
            "trial_hero",
            {
              payload: hid,
              fill: PALETTE.gold,
              textColor: PALETTE.ink,
              fontSize: 11.5
            }
          );
        }
      });
      return;
    }
    if (state.titleModal === "pets") {
      PET_ORDER.forEach((pid, idx) => {
        const def = PETS[pid];
        const unlocked = state.save.unlockedPets.includes(pid);
        const selected = state.save.selectedPet === pid;
        const lv = state.save.petLevels[pid] || 1;
        const upCost = lv * 55;
        const row = { x: card.x + 10, y: card.y + 52 + idx * 148, w: card.w - 20, h: 136 };
        drawToyCard(g, row, selected ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 10, 2);
        drawCompanionPet(g, pid, row.x + 36, row.y + 56, 0, customImages[`pet_${pid}`] || null, 48);
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, `${def.name} · Lv.${lv}/5（${def.auraName}）`, 13.5, row.w - 80, "bold");
        g.fillText(`${def.name} · Lv.${lv}/5（${def.auraName}）`, row.x + 68, row.y + 26);
        g.fillStyle = PALETTE.woodDark;
        fitFont(g, def.desc, 11, row.w - 78, "normal");
        g.fillText(def.desc, row.x + 68, row.y + 54);
        if (!unlocked) {
          drawToyButton(
            g,
            hits,
            { x: row.x + 68, y: row.y + 84, w: 140, h: 36 },
            `解锁灵兽 (${def.unlockCost}功勋)`,
            "unlock_pet",
            {
              payload: pid,
              fill: PALETTE.coral,
              disabled: state.save.merit < def.unlockCost,
              fontSize: 11.5
            }
          );
        } else {
          drawToyButton(
            g,
            hits,
            { x: row.x + 68, y: row.y + 84, w: 110, h: 36 },
            selected ? "✓ 随行出战" : "设为随行",
            "pick_pet",
            {
              payload: pid,
              fill: selected ? PALETTE.mintForest : PALETTE.coral,
              fontSize: 12
            }
          );
          drawToyButton(
            g,
            hits,
            { x: row.x + 188, y: row.y + 84, w: 136, h: 36 },
            lv >= 5 ? "已满级" : `升至Lv.${lv + 1} (${upCost}功勋)`,
            "upgrade_pet",
            {
              payload: pid,
              fill: PALETTE.gold,
              textColor: PALETTE.ink,
              disabled: lv >= 5 || state.save.merit < upCost,
              fontSize: 11
            }
          );
        }
      });
      return;
    }
    if (state.titleModal === "talents") {
      g.fillStyle = PALETTE.woodDark;
      g.textAlign = "left";
      fitFont(g, `当前可用功勋：${state.save.merit}（共12节点 · 轻量化永久增益）`, 11.5, card.w - 28, "600");
      g.fillText(`当前可用功勋：${state.save.merit}（共12节点 · 轻量化永久增益）`, card.x + 14, card.y + 48);
      const cols = 2;
      const cellW = (card.w - 28) / cols;
      const cellH = Math.min(82, Math.floor((card.h - 74) / 6) - 4);
      TALENTS.forEach((t, idx) => {
        const r = Math.floor(idx / 2);
        const c = idx % 2;
        const box = {
          x: card.x + 10 + c * (cellW + 8),
          y: card.y + 64 + r * (cellH + 5),
          w: cellW,
          h: cellH
        };
        const lv = state.save.talents[t.id] || 0;
        const cost = t.baseCost + lv * t.costStep;
        const maxed = lv >= t.maxLevel;
        drawToyCard(g, box, lv > 0 ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 8, 1);
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, `${t.name} (${lv}/${t.maxLevel})`, 12, box.w - 14, "bold");
        g.fillText(`${t.name} (${lv}/${t.maxLevel})`, box.x + 8, box.y + 15);
        g.fillStyle = PALETTE.inkSoft;
        fitFont(g, t.desc, 10, box.w - 14, "normal");
        g.fillText(t.desc, box.x + 8, box.y + 32);
        drawToyButton(
          g,
          hits,
          { x: box.x + 8, y: box.y + box.h - 26, w: box.w - 16, h: 21 },
          maxed ? "已满级" : `升级 (${cost}功勋)`,
          "upgrade_talent",
          {
            payload: t.id,
            fill: maxed ? PALETTE.mint : PALETTE.coral,
            textColor: maxed ? PALETTE.ink : PALETTE.creamSoft,
            disabled: maxed || state.save.merit < cost,
            fontSize: 10.5,
            radius: 6
          }
        );
      });
      return;
    }
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    fitFont(
      g,
      `兵符收集图鉴（已点亮 ${state.save.equipCodex.length}/6 件永久属性）`,
      12.5,
      card.w - 24,
      "bold"
    );
    g.fillText(
      `兵符收集图鉴（已点亮 ${state.save.equipCodex.length}/6 件永久属性）`,
      card.x + 12,
      card.y + 52
    );
    EQUIP_ORDER.forEach((eqId, idx) => {
      const eq = EQUIPMENTS[eqId];
      const lit = state.save.equipCodex.includes(eqId);
      const box = {
        x: card.x + 10 + idx % 2 * ((card.w - 26) / 2 + 6),
        y: card.y + 68 + Math.floor(idx / 2) * 76,
        w: (card.w - 26) / 2,
        h: 70
      };
      drawToyCard(g, box, lit ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 8, 1);
      g.fillStyle = lit ? PALETTE.ink : PALETTE.inkSoft;
      g.textAlign = "left";
      fitFont(g, `${lit ? "★" : "☆"} ${eq.name}`, 12, box.w - 14, "bold");
      g.fillText(`${lit ? "★" : "☆"} ${eq.name}`, box.x + 8, box.y + 18);
      fitFont(g, eq.desc, 9.8, box.w - 14, "normal");
      g.fillText(eq.desc, box.x + 8, box.y + 38);
      g.fillStyle = lit ? PALETTE.mintForest : PALETTE.inkSoft;
      fitFont(g, eq.codexBonusDesc, 9.8, box.w - 14, "bold");
      g.fillText(eq.codexBonusDesc, box.x + 8, box.y + 56);
    });
    const dailyY = card.y + 312;
    const dailyBox = { x: card.x + 10, y: dailyY, w: card.w - 20, h: 124 };
    drawToyCard(g, dailyBox, PALETTE.creamSoft, PALETTE.wood, 10, 2);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    fitFont(g, "每日守关军资补给（无体力限制 · 随时畅玩）", 12.5, dailyBox.w - 24, "bold");
    g.fillText("每日守关军资补给（无体力限制 · 随时畅玩）", dailyBox.x + 12, dailyBox.y + 22);
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const claimedFree = state.save.dailyClaims.free === today;
    const claimedAd = state.save.dailyClaims.ad === today;
    drawToyButton(
      g,
      hits,
      { x: dailyBox.x + 12, y: dailyBox.y + 48, w: (dailyBox.w - 32) * 0.48, h: 56 },
      claimedFree ? "今日已签到" : "每日签到 +40功勋",
      "claim_daily_free",
      {
        fill: PALETTE.mintForest,
        disabled: claimedFree,
        subLabel: "免费直领",
        fontSize: 12
      }
    );
    drawToyButton(
      g,
      hits,
      {
        x: dailyBox.x + 20 + (dailyBox.w - 32) * 0.48,
        y: dailyBox.y + 48,
        w: (dailyBox.w - 32) * 0.52,
        h: 56
      },
      claimedAd ? "今日补给已领" : "军资大礼 +90功勋",
      "claim_daily_ad",
      {
        fill: PALETTE.coral,
        disabled: claimedAd,
        subLabel: "首发限免 / 激励视频",
        fontSize: 12
      }
    );
  }
  function renderBattleScreen(g, state, L, hits, customImages, nowSec) {
    drawToyButton(g, hits, L.btnMenu, "菜单", "open_pause", {
      fill: PALETTE.creamSoft,
      textColor: PALETTE.ink,
      fontSize: 11.5
    });
    drawToyButton(g, hits, L.btnMute, state.muted ? "静音" : "音开", "toggle_mute", {
      fill: PALETTE.creamSoft,
      textColor: PALETTE.ink,
      fontSize: 11
    });
    drawToyButton(g, hits, L.btnSpeed, `${state.speedMult}×速`, "toggle_speed", {
      fill: state.speedMult === 2 ? PALETTE.gold : PALETTE.creamSoft,
      textColor: PALETTE.ink,
      fontSize: 11.5
    });
    const diffLevel = state.endlessMode ? Math.max(2, state.save.selectedDiff) : state.save.selectedDiff;
    const previewWave = buildWaveDef(state.wave, diffLevel);
    const waveAffixes = /* @__PURE__ */ new Set();
    previewWave.groups.forEach((gr) => gr.affixes.forEach((a) => waveAffixes.add(a)));
    const affixLabel = waveAffixes.size > 0 ? `词缀:${Array.from(waveAffixes).map((a) => AFFIXES[a].shortTag).join("/")}` : previewWave.isBoss ? "预告:魔尊降临" : previewWave.isElite ? "预告:精英来袭" : "情报:普通魔卒";
    drawToyButton(g, hits, L.btnPreview, affixLabel, "open_affix_modal", {
      fill: waveAffixes.size > 0 || previewWave.isElite ? PALETTE.goldSoft : PALETTE.creamSoft,
      textColor: PALETTE.ink,
      fontSize: 11
    });
    const hudCard = { x: 8, y: L.hudTop, w: L.W - 16, h: 52 };
    drawToyCard(g, hudCard, PALETTE.creamSoft, PALETTE.wood, 10, 2);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    g.textBaseline = "middle";
    const waveText = state.endlessMode ? `无尽 ${state.wave}波` : `波次 ${state.wave}/${state.rules.maxWaves}`;
    fitFont(g, waveText, 12.5, 86, "bold");
    g.fillText(waveText, hudCard.x + 10, hudCard.y + 15);
    const gateBar = { x: hudCard.x + 98, y: hudCard.y + 7, w: 138, h: 16 };
    g.fillStyle = PALETTE.woodDark;
    roundRectPath(g, gateBar.x, gateBar.y, gateBar.w, gateBar.h, 7);
    g.fill();
    const gateRatio = Math.max(0, Math.min(1, state.gateHp / Math.max(1, state.gateMaxHp)));
    g.fillStyle = gateRatio > 0.5 ? PALETTE.hpGreen : gateRatio > 0.25 ? PALETTE.hpWarn : PALETTE.hpDanger;
    roundRectPath(g, gateBar.x + 2, gateBar.y + 2, Math.max(0, (gateBar.w - 4) * gateRatio), gateBar.h - 4, 5);
    g.fill();
    g.fillStyle = PALETTE.creamSoft;
    g.textAlign = "center";
    fitFont(g, `城门 ${state.gateHp}/${state.gateMaxHp}`, 10.5, gateBar.w - 8, "bold");
    g.fillText(`城门 ${state.gateHp}/${state.gateMaxHp}`, gateBar.x + gateBar.w * 0.5, gateBar.y + 8.5);
    const interest = computeExpectedInterest(state);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "right";
    fitFont(g, `${state.gold}金 (+${interest}息)`, 12, 124, "bold");
    g.fillText(`${state.gold}金 (+${interest}息)`, hudCard.x + hudCard.w - 10, hudCard.y + 15);
    const hero = state.hero;
    const heroDef = HEROES[hero.id];
    const promoObj = hero.promotion ? heroDef.promotions.find((p) => p.id === hero.promotion) : null;
    const lvLabel = promoObj ? `Lv.${hero.level} ${promoObj.name}` : `Lv.${hero.level} ${heroDef.name}(10级觉醒)`;
    g.fillStyle = PALETTE.woodDark;
    g.textAlign = "left";
    fitFont(g, lvLabel, 10.5, 138, "bold");
    g.fillText(lvLabel, hudCard.x + 10, hudCard.y + 37);
    const expBar = { x: hudCard.x + 150, y: hudCard.y + 31, w: 120, h: 11 };
    g.fillStyle = PALETTE.canvasDeep;
    roundRectPath(g, expBar.x, expBar.y, expBar.w, expBar.h, 5);
    g.fill();
    const expRatio = Math.max(0, Math.min(1, hero.exp / Math.max(1, hero.expToNext)));
    g.fillStyle = PALETTE.gold;
    roundRectPath(g, expBar.x + 1, expBar.y + 1, (expBar.w - 2) * expRatio, expBar.h - 2, 4);
    g.fill();
    g.fillStyle = PALETTE.mintForest;
    g.textAlign = "right";
    fitFont(g, PETS[state.petId].auraName, 10.5, 92, "bold");
    g.fillText(PETS[state.petId].auraName, hudCard.x + hudCard.w - 10, hudCard.y + 37);
    const fieldRect = {
      x: 6,
      y: L.battleTop,
      w: L.W - 12,
      h: L.gateY - L.battleTop + 14
    };
    g.fillStyle = PALETTE.mint;
    roundRectPath(g, fieldRect.x, fieldRect.y, fieldRect.w, fieldRect.h, 12);
    g.fill();
    for (let lane = 0; lane < 3; lane++) {
      const cx = L.laneCenters[lane];
      const roadX = cx - L.laneWidth * 0.5;
      g.fillStyle = PALETTE.cream;
      g.fillRect(roadX, L.battleTop + 8, L.laneWidth, L.gateY - L.battleTop - 10);
      g.strokeStyle = PALETTE.canvas;
      g.lineWidth = 1;
      for (let ry = L.battleTop + 34; ry < L.gateY - 12; ry += 36) {
        g.beginPath();
        g.moveTo(roadX + 5, ry);
        g.lineTo(roadX + L.laneWidth - 5, ry);
        g.stroke();
      }
      g.fillStyle = PALETTE.woodDark;
      roundRectPath(g, cx - 20, L.spawnY - 12, 40, 16, 6);
      g.fill();
      g.fillStyle = PALETTE.coral;
      g.beginPath();
      g.arc(cx, L.spawnY - 4, 4.5, 0, Math.PI * 2);
      g.fill();
      const isHeroLane = !hero.inChallenge && hero.lane === lane;
      const padRect = { x: cx - 23, y: L.heroY - 18, w: 46, h: 34 };
      g.fillStyle = isHeroLane ? PALETTE.goldSoft : "rgba(217, 199, 167, 0.55)";
      g.strokeStyle = isHeroLane ? PALETTE.coral : PALETTE.woodLight;
      g.lineWidth = isHeroLane ? 2 : 1.2;
      roundRectPath(g, padRect.x, padRect.y, padRect.w, padRect.h, 8);
      g.fill();
      g.stroke();
      if (!isHeroLane && !hero.inChallenge) {
        g.fillStyle = PALETTE.inkSoft;
        g.textAlign = "center";
        fitFont(g, "换防", 9.5, 38, "bold");
        g.fillText("换防", cx, L.heroY + 1);
      }
      hits.push({ rect: padRect, action: "switch_lane", payload: String(lane) });
    }
    const draggingTower = state.drag && state.drag.kind === "tower" ? state.towers[state.drag.fromSlotIndex] : null;
    for (const slot of L.towerSlots) {
      const inst = state.towers[slot.index];
      const isDragOrigin = state.drag && state.drag.kind === "tower" && state.drag.fromSlotIndex === slot.index;
      const canMergeHere = draggingTower && !isDragOrigin && inst && inst.id === draggingTower.id && inst.star === draggingTower.star && inst.star < 5;
      g.fillStyle = canMergeHere ? PALETTE.goldSoft : slot.coveredLanes.length === 2 ? PALETTE.creamSoft : PALETTE.canvas;
      g.strokeStyle = canMergeHere ? PALETTE.coral : PALETTE.wood;
      g.lineWidth = canMergeHere ? 2.6 : 1.6;
      roundRectPath(g, slot.x, slot.y, slot.w, slot.h, 8);
      g.fill();
      g.stroke();
      if (!inst) {
        g.fillStyle = PALETTE.woodLight;
        g.textAlign = "center";
        fitFont(g, slot.coveredLanes.length === 2 ? "双道位" : "单道位", 9.5, slot.w - 6, "600");
        g.fillText(slot.coveredLanes.length === 2 ? "双道位" : "单道位", slot.cx, slot.cy + 1);
        continue;
      }
      if (isDragOrigin) {
        g.globalAlpha = 0.35;
      }
      const tDef = TOWERS[inst.id];
      g.save();
      g.translate(slot.cx, slot.cy - 2);
      drawCharacterSlot(g, tDef.slotKey, 46, customImages[tDef.slotKey] || null, {
        star: inst.star,
        recoil: inst.recoil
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
          inst.muzzleFlash
        );
      }
      g.fillStyle = inst.star >= 3 ? PALETTE.coral : PALETTE.woodDark;
      roundRectPath(g, slot.x + 4, slot.y + slot.h - 15, slot.w - 8, 13, 4);
      g.fill();
      g.fillStyle = inst.star >= 3 ? PALETTE.gold : PALETTE.creamSoft;
      g.textAlign = "center";
      fitFont(g, `${"★".repeat(inst.star)}`, 9, slot.w - 10, "bold");
      g.fillText(`${"★".repeat(inst.star)}`, slot.cx, slot.y + slot.h - 8);
      if (canMergeHere) {
        g.fillStyle = PALETTE.coral;
        fitFont(g, "合升星!", 10, slot.w - 4, "bold");
        g.fillText("合升星!", slot.cx, slot.y + 9);
      }
      g.globalAlpha = 1;
    }
    for (const eff of state.effects) {
      if (eff.kind === "poison_puddle") {
        drawImpactEffectItem(g, eff);
      }
    }
    for (const s of state.soldiers) {
      const soldierKey = s.elite ? "soldier_elite" : "soldier_guard";
      drawBarracksSoldier(
        g,
        s.x,
        s.y,
        s.elite,
        s.hp / Math.max(1, s.maxHp),
        customImages[soldierKey] || null,
        s.walkPhase,
        s.isMoving,
        s.attackAnimTimer,
        s.hurtFlash
      );
    }
    const ENEMY_SLOT_MAP = {
      grunt: "enemy_grunt",
      mini: "enemy_grunt",
      runner: "enemy_runner",
      brute: "enemy_brute",
      flyer: "enemy_flyer",
      shaman: "enemy_shaman",
      elite: "enemy_elite",
      boss: "boss_final"
    };
    for (const e of state.enemies) {
      const sz = e.isBoss ? 58 : e.isElite ? 44 : e.archetype === "mini" ? 24 : 35;
      const slotKey = ENEMY_SLOT_MAP[e.archetype] || "enemy_grunt";
      const pose = resolveUnitAnimPose(e.walkPhase, e.isMoving, e.attackAnimTimer, 1);
      const flyBob = e.isFlying ? Math.sin(e.wobble * 1.3) * 2.2 : 0;
      g.save();
      g.translate(e.x, e.y + pose.offsetY + flyBob);
      drawCharacterSlot(g, slotKey, sz, customImages[slotKey] || null, {
        hurtFlash: e.hurtFlash,
        archetype: e.archetype,
        frameIndex: pose.frameIndex,
        swayAngle: pose.swayAngle
      });
      if (e.freezeTimer > 0) {
        g.strokeStyle = PALETTE.frostJade;
        g.lineWidth = 2.5;
        g.strokeRect(-sz * 0.34, -sz * 0.34, sz * 0.68, sz * 0.68);
      } else if (e.poisonStacks > 0) {
        g.fillStyle = PALETTE.poisonMoss;
        g.beginPath();
        g.arc(sz * 0.3, -sz * 0.25, 4, 0, Math.PI * 2);
        g.fill();
      }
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
          2.5
        );
      }
      if (e.affixes.length > 0) {
        const af = AFFIXES[e.affixes[0]];
        g.fillStyle = af.color;
        roundRectPath(g, -13, by - 14, 26, 11, 3);
        g.fill();
        g.fillStyle = PALETTE.creamSoft;
        g.textAlign = "center";
        fitFont(g, af.shortTag, 8.5, 24, "bold");
        g.fillText(af.shortTag, 0, by - 8.2);
      }
      g.restore();
    }
    if (!hero.inChallenge) {
      if (hero.respawnTimer > 0) {
        drawToyButton(
          g,
          hits,
          { x: hero.x - 36, y: hero.y - 16, w: 72, h: 32 },
          `重整 ${Math.ceil(hero.respawnTimer)}s`,
          "instant_revive_hero",
          {
            subLabel: "点此限免起身",
            fill: PALETTE.slateDark,
            fontSize: 10.5
          }
        );
      } else {
        g.save();
        g.strokeStyle = "rgba(255, 197, 61, 0.45)";
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(hero.x, hero.y + 12, 26, 9, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        const activeHeroSlot = hero.promotion && customImages[`promo_${hero.promotion}`] ? `promo_${hero.promotion}` : heroDef.slotKey;
        g.save();
        g.translate(hero.x, hero.y);
        drawCharacterSlot(g, activeHeroSlot, 54, customImages[activeHeroSlot] || null, {
          promotion: hero.promotion,
          recoil: hero.recoil,
          hurtFlash: hero.hurtFlash
        });
        const hbw = 38;
        g.fillStyle = PALETTE.woodDark;
        g.fillRect(-hbw * 0.5, -32, hbw, 5);
        g.fillStyle = PALETTE.hpGreen;
        g.fillRect(-hbw * 0.5, -32, hbw * Math.max(0, hero.hp / Math.max(1, hero.maxHp)), 5);
        if (hero.shield > 0) {
          g.strokeStyle = PALETTE.gold;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(0, 0, 24, 0, Math.PI * 2);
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
          customImages[petKey] || null,
          28
        );
      }
    } else {
      const warnBanner = { x: L.W * 0.5 - 82, y: L.heroY - 11, w: 164, h: 22 };
      drawToyCard(g, warnBanner, PALETTE.goldSoft, PALETTE.coral, 7, 1);
      g.fillStyle = PALETTE.coralDark;
      g.textAlign = "center";
      fitFont(g, "英雄试炼中 · 防御塔独守三路", 10, 154, "bold");
      g.fillText("英雄试炼中 · 防御塔独守三路", L.W * 0.5, L.heroY);
    }
    const wallRect = { x: 8, y: L.gateY, w: L.W - 16, h: 18 };
    drawToyCard(g, wallRect, PALETTE.canvas, PALETTE.woodDark, 5, 2);
    for (let mx = 18; mx < L.W - 24; mx += 26) {
      g.fillStyle = PALETTE.wood;
      g.fillRect(mx, L.gateY - 4, 14, 6);
    }
    for (const eff of state.effects) {
      if (eff.kind !== "poison_puddle") {
        drawImpactEffectItem(g, eff);
      }
    }
    for (const p of state.projectiles) {
      drawProjectileItem(g, p, customImages);
    }
    for (const arc of state.arcs) {
      if (arc.points.length < 2) continue;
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
    if (state.subPhase === "prep") {
      const bonus = Math.max(4, Math.round(state.prepTimer * 2.5));
      drawToyButton(
        g,
        hits,
        L.btnEarlyWave,
        `提前开波 +${bonus}金 (${Math.ceil(state.prepTimer)}s)`,
        "early_wave",
        { fill: PALETTE.gold, textColor: PALETTE.ink, fontSize: 11, radius: 13 }
      );
    }
    renderChallengeCabin(g, state, L, hits, customImages);
    renderForgeCabin(g, state, L, hits);
    const summonCost = getCurrentSummonCost(state);
    drawToyButton(g, hits, L.btnSummon, `召唤机关塔`, "summon_tower", {
      subLabel: `消耗 ${summonCost} 金`,
      fill: state.gold >= summonCost ? PALETTE.coral : PALETTE.slateLight,
      textColor: state.gold >= summonCost ? PALETTE.creamSoft : PALETTE.inkSoft,
      fontSize: 14
    });
    if (draggingTower) {
      const refund = Math.max(5, Math.round(draggingTower.investedGold * getSellRefundRatio(state)));
      drawToyButton(g, hits, L.btnFreeOrSell, `松手回收`, "noop", {
        subLabel: `返还 +${refund}金`,
        fill: PALETTE.gold,
        textColor: PALETTE.ink,
        fontSize: 13
      });
    } else {
      const freeReady = state.freeSummonCooldownWaves <= 0;
      drawToyButton(
        g,
        hits,
        L.btnFreeOrSell,
        freeReady ? "限免召唤" : `补给冷却`,
        "free_summon_ad",
        {
          subLabel: freeReady ? "免费出1塔" : `还需${state.freeSummonCooldownWaves}波`,
          fill: freeReady ? PALETTE.mintForest : PALETTE.slateLight,
          disabled: !freeReady,
          fontSize: 12.5
        }
      );
    }
    const ultReady = hero.respawnTimer <= 0 && hero.ultEnergy >= hero.ultMax;
    const ultPct = Math.floor(hero.ultEnergy / Math.max(1, hero.ultMax) * 100);
    drawToyButton(
      g,
      hits,
      L.btnUlt,
      ultReady ? `★ ${heroDef.ultName}` : heroDef.ultName,
      "cast_ult",
      {
        subLabel: ultReady ? "能量已满 · 点击释放" : `充能 ${ultPct}%`,
        fill: ultReady ? PALETTE.gold : PALETTE.canvas,
        textColor: PALETTE.ink,
        disabled: !ultReady,
        fontSize: 13.5,
        badgeDot: ultReady
      }
    );
    if (draggingTower && state.drag) {
      const tDef = TOWERS[draggingTower.id];
      g.save();
      g.translate(state.drag.x, state.drag.y);
      drawContactShadow(g, 0, 24, 18, 6);
      drawCharacterSlot(g, tDef.slotKey, 52, customImages[tDef.slotKey] || null, {
        star: draggingTower.star
      });
      g.restore();
    }
    for (const f of state.floaters) {
      g.save();
      g.globalAlpha = Math.max(0, 1 - f.age / f.life);
      g.fillStyle = f.color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      fitFont(g, f.text, f.size, 220, "bold");
      g.fillText(f.text, f.x, f.y);
      g.restore();
    }
    if (state.battleModal !== "none") {
      renderBattleModal(g, state, L, hits, customImages);
    }
  }
  function renderChallengeCabin(g, state, L, hits, customImages) {
    const box = L.challengeBox;
    const ch = state.challenge;
    const boss = CHALLENGE_BOSSES[Math.min(CHALLENGE_BOSSES.length - 1, ch.tierIndex)];
    drawToyCard(
      g,
      box,
      ch.active ? PALETTE.goldSoft : PALETTE.creamSoft,
      ch.active ? PALETTE.coral : PALETTE.wood,
      10,
      2
    );
    if (ch.active) {
      g.fillStyle = PALETTE.coralDark;
      g.textAlign = "left";
      fitFont(g, `单挑${boss.name} (${ch.timer.toFixed(1)}s)`, 11, box.w - 16, "bold");
      g.fillText(`单挑${boss.name} (${ch.timer.toFixed(1)}s)`, box.x + 8, box.y + 13);
      const ratioRect = { x: box.x + 8, y: box.y + 22, w: box.w - 16, h: 7 };
      g.fillStyle = PALETTE.woodDark;
      g.fillRect(ratioRect.x, ratioRect.y, ratioRect.w, ratioRect.h);
      g.fillStyle = PALETTE.coral;
      g.fillRect(
        ratioRect.x,
        ratioRect.y,
        ratioRect.w * Math.max(0, ch.bossHp / Math.max(1, ch.bossMaxHp)),
        ratioRect.h
      );
      const heroDef = HEROES[state.hero.id];
      const duelHeroSlot = state.hero.promotion && customImages[`promo_${state.hero.promotion}`] ? `promo_${state.hero.promotion}` : heroDef.slotKey;
      const TRIAL_BOSS_SLOTS = ["boss_trial", "boss_qiongqi", "boss_taotie", "boss_hundun"];
      const trialBossSlot = TRIAL_BOSS_SLOTS[Math.min(TRIAL_BOSS_SLOTS.length - 1, ch.tierIndex)] || "boss_trial";
      g.save();
      g.translate(box.x + 48, box.y + 44);
      drawCharacterSlot(g, duelHeroSlot, 32, customImages[duelHeroSlot] || null, {
        promotion: state.hero.promotion,
        recoil: state.hero.recoil
      });
      g.restore();
      g.save();
      g.translate(box.x + box.w - 48, box.y + 44);
      drawCharacterSlot(g, trialBossSlot, 34, customImages[trialBossSlot] || null, {
        hurtFlash: ch.bossHurtFlash
      });
      g.restore();
      drawToyButton(g, hits, L.btnChallengeAction, "撤回守城 (弃票救家)", "retreat_challenge", {
        fill: PALETTE.wood,
        fontSize: 11.5,
        radius: 7
      });
      return;
    }
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    fitFont(g, `挑战门 · ${boss.name}`, 11.5, box.w - 16, "bold");
    g.fillText(`挑战门 · ${boss.name}`, box.x + 8, box.y + 15);
    g.fillStyle = PALETTE.inkSoft;
    const subInfo = state.wave < 3 ? "第3波解锁：20秒单挑爆稀有材料" : ch.cooldownWaves > 0 ? `秘境整备中（下波可再次开启）` : `胜获稀有材料×${boss.rareDrops} + ${boss.rewardGold}金`;
    fitFont(g, subInfo, 10, box.w - 16, "600");
    g.fillText(subInfo, box.x + 8, box.y + 36);
    const canEnter = state.wave >= 3 && ch.cooldownWaves === 0 && state.hero.respawnTimer <= 0 && state.gold >= boss.ticketCost;
    drawToyButton(
      g,
      hits,
      L.btnChallengeAction,
      state.wave < 3 ? "第3波开启" : ch.cooldownWaves > 0 ? `冷却 ${ch.cooldownWaves} 波` : `进门单挑 (${boss.ticketCost}金)`,
      "start_challenge",
      {
        fill: canEnter ? PALETTE.coral : PALETTE.slateLight,
        disabled: !canEnter,
        fontSize: 11.5,
        radius: 7
      }
    );
  }
  function renderForgeCabin(g, state, L, hits) {
    const box = L.forgeBox;
    const craftable = getCraftableEquips(state);
    drawToyCard(
      g,
      box,
      craftable.length > 0 ? PALETTE.goldSoft : PALETTE.creamSoft,
      craftable.length > 0 ? PALETTE.coral : PALETTE.wood,
      10,
      2
    );
    const setTags = [];
    if (hasEquipSet(state, "zhenyue")) setTags.push("镇岳套");
    if (hasEquipSet(state, "longfeng")) setTags.push("龙凤套");
    g.fillStyle = PALETTE.ink;
    g.textAlign = "left";
    const header = setTags.length > 0 ? `兵符坊(${state.craftedEquips.length}/6)·${setTags.join("/")}` : `兵符锻造 (${state.craftedEquips.length}/6件)`;
    fitFont(g, header, 11, box.w - 14, "bold");
    g.fillText(header, box.x + 8, box.y + 15);
    const matStep = (box.w - 14) / 4;
    MATERIAL_ORDER.forEach((mid, idx) => {
      const m = MATERIALS[mid];
      const mx = box.x + 8 + idx * matStep;
      g.fillStyle = m.color;
      g.textAlign = "left";
      fitFont(g, `${m.shortName}:${state.materials[mid]}`, 10.5, matStep - 2, "bold");
      g.fillText(`${m.shortName}:${state.materials[mid]}`, mx, box.y + 37);
    });
    if (craftable.length > 0) {
      const nextEq = EQUIPMENTS[craftable[0]];
      drawToyButton(g, hits, L.btnForgeCraft, `合成${nextEq.name.slice(0, 4)}`, "craft_quick", {
        payload: craftable[0],
        fill: PALETTE.coral,
        fontSize: 11,
        badgeDot: true,
        radius: 7
      });
    } else {
      drawToyButton(g, hits, L.btnForgeCraft, "材料收集中", "open_forge_modal", {
        fill: PALETTE.canvas,
        textColor: PALETTE.ink,
        fontSize: 11,
        radius: 7
      });
    }
    drawToyButton(g, hits, L.btnForgeCodex, "配方", "open_forge_modal", {
      fill: PALETTE.cream,
      textColor: PALETTE.ink,
      fontSize: 11,
      radius: 7
    });
  }
  function renderBattleModal(g, state, L, hits, customImages) {
    g.fillStyle = "rgba(53, 41, 30, 0.52)";
    g.fillRect(0, 0, L.W, L.H);
    if (state.battleModal === "promotion") {
      const card = { x: 16, y: L.hudTop + 34, w: L.W - 32, h: 370 };
      drawToyCard(g, card, PALETTE.cream, PALETTE.coral, 14, 5);
      g.fillStyle = PALETTE.coralDark;
      g.textAlign = "center";
      fitFont(g, "★ 10级流派觉醒（二选一质变） ★", 17, card.w - 24, "bold");
      g.fillText("★ 10级流派觉醒（二选一质变） ★", L.W * 0.5, card.y + 28);
      g.fillStyle = PALETTE.inkSoft;
      fitFont(g, "选择觉醒方向并立即回满生命与大招能量", 11.5, card.w - 24, "600");
      g.fillText("选择觉醒方向并立即回满生命与大招能量", L.W * 0.5, card.y + 50);
      const promos = HEROES[state.hero.id].promotions;
      promos.forEach((p, idx) => {
        const box = { x: card.x + 14, y: card.y + 72 + idx * 138, w: card.w - 28, h: 124 };
        drawToyCard(g, box, PALETTE.goldSoft, PALETTE.woodDark, 12, 3);
        const promoSlot = `promo_${p.id}`;
        g.save();
        g.translate(box.x + 38, box.y + 44);
        drawCharacterSlot(
          g,
          promoSlot,
          56,
          customImages[promoSlot] || customImages[HEROES[state.hero.id].slotKey] || null,
          { promotion: p.id }
        );
        g.restore();
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, `【${p.name}】 · ${p.tag}`, 14.5, box.w - 86, "bold");
        g.fillText(`【${p.name}】 · ${p.tag}`, box.x + 72, box.y + 24);
        g.fillStyle = PALETTE.woodDark;
        fitFont(g, p.desc, 11, box.w - 84, "600");
        g.fillText(p.desc, box.x + 72, box.y + 52);
        drawToyButton(
          g,
          hits,
          { x: box.x + 12, y: box.y + 78, w: box.w - 24, h: 34 },
          `觉醒为 ${p.name}`,
          "pick_promotion",
          { payload: p.id, fill: PALETTE.coral, fontSize: 13 }
        );
      });
      return;
    }
    if (state.battleModal === "levelup") {
      const card = { x: 14, y: L.hudTop + 16, w: L.W - 28, h: 454 };
      drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
      g.fillStyle = PALETTE.ink;
      g.textAlign = "center";
      fitFont(g, `英雄升至 Lv.${state.hero.level} · 选择战技强化`, 16, card.w - 24, "bold");
      g.fillText(`英雄升至 Lv.${state.hero.level} · 选择战技强化`, L.W * 0.5, card.y + 26);
      state.currentCardChoices.forEach((cid, idx) => {
        const def = SKILL_CARDS.find((c) => c.id === cid);
        if (!def) return;
        const curStack = state.cardStacks[cid] || 0;
        const box = { x: card.x + 12, y: card.y + 50 + idx * 112, w: card.w - 24, h: 100 };
        drawToyCard(g, box, PALETTE.creamSoft, PALETTE.wood, 10, 2);
        g.fillStyle = def.accent;
        roundRectPath(g, box.x + 10, box.y + 10, 66, 18, 5);
        g.fill();
        g.fillStyle = PALETTE.creamSoft;
        g.textAlign = "center";
        fitFont(g, def.tag, 10, 60, "bold");
        g.fillText(def.tag, box.x + 43, box.y + 19.5);
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        const stackNote = def.maxStacks < 50 ? ` (${curStack + 1}/${def.maxStacks})` : "";
        fitFont(g, `${def.name}${stackNote}`, 14, box.w - 160, "bold");
        g.fillText(`${def.name}${stackNote}`, box.x + 84, box.y + 19);
        g.fillStyle = PALETTE.woodDark;
        fitFont(g, def.desc, 11.5, box.w - 104, "normal");
        g.fillText(def.desc, box.x + 12, box.y + 54);
        drawToyButton(
          g,
          hits,
          { x: box.x + box.w - 78, y: box.y + 32, w: 66, h: 48 },
          "选此牌",
          "pick_card",
          { payload: def.id, fill: PALETTE.coral, fontSize: 12.5 }
        );
      });
      const rerollGoldCost = 14 + state.rerollCount * 6;
      drawToyButton(
        g,
        hits,
        { x: card.x + 14, y: card.y + 394, w: (card.w - 38) * 0.48, h: 44 },
        `军饷刷新 (${rerollGoldCost}金)`,
        "reroll_cards_gold",
        {
          fill: PALETTE.canvas,
          textColor: PALETTE.ink,
          disabled: state.gold < rerollGoldCost,
          fontSize: 12
        }
      );
      drawToyButton(
        g,
        hits,
        {
          x: card.x + 24 + (card.w - 38) * 0.48,
          y: card.y + 394,
          w: (card.w - 38) * 0.52,
          h: 44
        },
        state.rerollAdUsedThisModal ? "本轮已免费换过" : "限免免费换一批",
        "reroll_cards_ad",
        {
          fill: PALETTE.gold,
          textColor: PALETTE.ink,
          disabled: state.rerollAdUsedThisModal,
          fontSize: 12
        }
      );
      return;
    }
    if (state.battleModal === "forge") {
      const card = { x: 12, y: L.hudTop + 8, w: L.W - 24, h: L.safeBottom - L.hudTop - 22 };
      drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
      g.fillStyle = PALETTE.ink;
      g.textAlign = "left";
      fitFont(g, "兵符锻造配方与套装一览", 15, card.w - 80, "bold");
      g.fillText("兵符锻造配方与套装一览", card.x + 12, card.y + 24);
      drawToyButton(
        g,
        hits,
        { x: card.x + card.w - 62, y: card.y + 10, w: 50, h: 28 },
        "返回",
        "close_battle_modal",
        { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 }
      );
      const matText = MATERIAL_ORDER.map((m) => `${MATERIALS[m].name}:${state.materials[m]}`).join("   ");
      g.fillStyle = PALETTE.woodDark;
      fitFont(g, `当前背包材料：${matText}`, 11.5, card.w - 24, "bold");
      g.fillText(`当前背包材料：${matText}`, card.x + 12, card.y + 48);
      EQUIP_ORDER.forEach((eqId, idx) => {
        const eq = EQUIPMENTS[eqId];
        const owned = hasEquip(state, eqId);
        const canMake = getCraftableEquips(state).includes(eqId);
        const box = { x: card.x + 10, y: card.y + 64 + idx * 72, w: card.w - 20, h: 66 };
        drawToyCard(g, box, owned ? PALETTE.mintLight : canMake ? PALETTE.goldSoft : PALETTE.creamSoft, PALETTE.wood, 8, 1);
        const recipeStr = Object.entries(eq.recipe).map(([k, v]) => `${MATERIALS[k].name}×${v}`).join(" + ");
        const setTag = eq.setId ? ` [${EQUIP_SETS[eq.setId].name}]` : "";
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, `${eq.name}${setTag}（配方：${recipeStr}）`, 11.5, box.w - 88, "bold");
        g.fillText(`${eq.name}${setTag}（配方：${recipeStr}）`, box.x + 8, box.y + 18);
        g.fillStyle = PALETTE.inkSoft;
        fitFont(g, eq.desc, 10.5, box.w - 88, "normal");
        g.fillText(eq.desc, box.x + 8, box.y + 42);
        drawToyButton(
          g,
          hits,
          { x: box.x + box.w - 76, y: box.y + 15, w: 66, h: 36 },
          owned ? "已激活" : canMake ? "合成" : "缺材料",
          "craft_equip",
          {
            payload: eqId,
            fill: owned ? PALETTE.mintForest : PALETTE.coral,
            disabled: owned || !canMake,
            fontSize: 11.5
          }
        );
      });
      const setY = card.y + 504;
      g.fillStyle = PALETTE.coralDark;
      g.textAlign = "left";
      fitFont(g, `镇岳套：${EQUIP_SETS.zhenyue.bonusDesc}`, 10.2, card.w - 24, "bold");
      g.fillText(`镇岳套：${EQUIP_SETS.zhenyue.bonusDesc}`, card.x + 12, setY);
      fitFont(g, `龙凤套：${EQUIP_SETS.longfeng.bonusDesc}`, 10.2, card.w - 24, "bold");
      g.fillText(`龙凤套：${EQUIP_SETS.longfeng.bonusDesc}`, card.x + 12, setY + 18);
      return;
    }
    if (state.battleModal === "affix") {
      const card = { x: 16, y: L.hudTop + 20, w: L.W - 32, h: 430 };
      drawToyCard(g, card, PALETTE.cream, PALETTE.woodDark, 14, 5);
      g.fillStyle = PALETTE.ink;
      g.textAlign = "left";
      fitFont(g, "敌军七大词缀克制图鉴", 15, card.w - 84, "bold");
      g.fillText("敌军七大词缀克制图鉴", card.x + 14, card.y + 24);
      drawToyButton(
        g,
        hits,
        { x: card.x + card.w - 64, y: card.y + 10, w: 50, h: 28 },
        "关闭",
        "close_battle_modal",
        { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 }
      );
      Object.keys(AFFIXES).forEach((aid, idx) => {
        const af = AFFIXES[aid];
        const ry = card.y + 58 + idx * 50;
        g.fillStyle = af.color;
        roundRectPath(g, card.x + 14, ry - 10, 44, 22, 6);
        g.fill();
        g.fillStyle = PALETTE.creamSoft;
        g.textAlign = "center";
        fitFont(g, af.name, 11, 40, "bold");
        g.fillText(af.name, card.x + 36, ry + 1);
        g.fillStyle = PALETTE.ink;
        g.textAlign = "left";
        fitFont(g, af.desc, 11, card.w - 80, "normal");
        g.fillText(af.desc, card.x + 68, ry + 1);
      });
      return;
    }
    if (state.battleModal === "revive") {
      const card = { x: 26, y: L.hudTop + 110, w: L.W - 52, h: 230 };
      drawToyCard(g, card, PALETTE.cream, PALETTE.coral, 14, 5);
      g.fillStyle = PALETTE.coralDark;
      g.textAlign = "center";
      fitFont(g, "雄关告急 · 城门失守！", 18, card.w - 24, "bold");
      g.fillText("雄关告急 · 城门失守！", L.W * 0.5, card.y + 34);
      g.fillStyle = PALETTE.ink;
      fitFont(g, "紧急加固可恢复55%城门耐久并震退眩晕全场敌军（每局仅1次）", 11.5, card.w - 28, "600");
      g.fillText(
        "紧急加固可恢复55%城门耐久并震退眩晕全场敌军（每局仅1次）",
        L.W * 0.5,
        card.y + 74
      );
      drawToyButton(
        g,
        hits,
        { x: card.x + 20, y: card.y + 108, w: card.w - 40, h: 48 },
        "限免紧急加固 · 继续守关",
        "revive_gate_ad",
        { fill: PALETTE.coral, fontSize: 14 }
      );
      drawToyButton(
        g,
        hits,
        { x: card.x + 60, y: card.y + 168, w: card.w - 120, h: 36 },
        "放弃并结算功勋",
        "give_up_revive",
        { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 12 }
      );
      return;
    }
    const pauseCard = { x: 40, y: L.hudTop + 120, w: L.W - 80, h: 230 };
    drawToyCard(g, pauseCard, PALETTE.cream, PALETTE.woodDark, 14, 5);
    g.fillStyle = PALETTE.ink;
    g.textAlign = "center";
    fitFont(g, "战局暂歇", 18, pauseCard.w - 24, "bold");
    g.fillText("战局暂歇", L.W * 0.5, pauseCard.y + 34);
    drawToyButton(
      g,
      hits,
      { x: pauseCard.x + 24, y: pauseCard.y + 66, w: pauseCard.w - 48, h: 42 },
      "继续战斗",
      "close_battle_modal",
      { fill: PALETTE.coral, fontSize: 14 }
    );
    drawToyButton(
      g,
      hits,
      { x: pauseCard.x + 24, y: pauseCard.y + 118, w: pauseCard.w - 48, h: 40 },
      "重新开始本局",
      "restart_match",
      { fill: PALETTE.gold, textColor: PALETTE.ink, fontSize: 13 }
    );
    drawToyButton(
      g,
      hits,
      { x: pauseCard.x + 24, y: pauseCard.y + 168, w: pauseCard.w - 48, h: 40 },
      "撤军返回主城",
      "back_to_title",
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 13 }
    );
  }
  function renderSettlementModal(g, state, L, hits) {
    g.fillStyle = "rgba(53, 41, 30, 0.56)";
    g.fillRect(0, 0, L.W, L.H);
    const st = state.settlement;
    const won = state.phase === "won";
    const card = { x: 22, y: L.hudTop + 60, w: L.W - 44, h: 356 };
    drawToyCard(g, card, PALETTE.cream, won ? PALETTE.goldDark : PALETTE.woodDark, 16, 6);
    g.fillStyle = won ? PALETTE.coralDark : PALETTE.woodDark;
    g.textAlign = "center";
    fitFont(g, won ? "★ 蜀道大捷 · 雄关稳固 ★" : "城门失守 · 重整旗鼓", 20, card.w - 24, "bold");
    g.fillText(won ? "★ 蜀道大捷 · 雄关稳固 ★" : "城门失守 · 重整旗鼓", L.W * 0.5, card.y + 36);
    if (st) {
      const lines = [
        st.endless ? `无尽坚守波次：${st.wavesCleared} 波` : `通关进度：难${st.difficulty} · ${st.wavesCleared}/15 波`,
        `歼灭魔军：${st.kills}   ｜   挑战门胜场：${st.challengesWon}`,
        `锻造兵符：${st.equipsCrafted} 件   ｜   获得功勋：+${st.meritEarned}${st.doubled ? " (已双倍!)" : ""}`
      ];
      g.fillStyle = PALETTE.ink;
      lines.forEach((ln, idx) => {
        fitFont(g, ln, 12.5, card.w - 30, idx === 2 ? "bold" : "600");
        g.fillText(ln, L.W * 0.5, card.y + 84 + idx * 30);
      });
      if (!st.doubled) {
        drawToyButton(
          g,
          hits,
          { x: card.x + 24, y: card.y + 186, w: card.w - 48, h: 46 },
          `双倍领取功勋 (+${st.meritEarned})`,
          "double_merit_ad",
          {
            subLabel: "首发限免 / 激励视频",
            fill: PALETTE.gold,
            textColor: PALETTE.ink,
            fontSize: 13.5
          }
        );
      }
    }
    drawToyButton(
      g,
      hits,
      { x: card.x + 24, y: card.y + 246, w: card.w - 48, h: 46 },
      "再来一局",
      "restart_match",
      { fill: PALETTE.coral, fontSize: 15 }
    );
    drawToyButton(
      g,
      hits,
      { x: card.x + 24, y: card.y + 300, w: card.w - 48, h: 40 },
      "返回主城养成",
      "back_to_title",
      { fill: PALETTE.canvas, textColor: PALETTE.ink, fontSize: 13 }
    );
  }

  // src/index.ts
  (function bootstrap() {
    const winAny = window;
    const GAME = winAny.GAME || {};
    let canvas = document.getElementById("game");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "game";
      canvas.tabIndex = 0;
      canvas.style.display = "block";
      canvas.style.width = "100vw";
      canvas.style.height = "100vh";
      canvas.style.touchAction = "none";
      canvas.style.outline = "none";
      canvas.style.background = "#EAE0CE";
      (document.body || document.documentElement).appendChild(canvas);
    }
    const ctx = canvas.getContext("2d");
    const L = createEmptyLayout();
    computeLayoutMetrics(canvas, L);
    const rules = resolveGameRules(GAME.rules);
    const state = createRuntimeState(rules, L);
    let activeHitTargets = [];
    function postToHost(payload) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ source: "dsh-game-studio", ...payload }, "*");
        }
      } catch {
      }
    }
    function emitPhase() {
      const score = state.phase === "won" ? state.wave * 100 + state.kills : state.kills;
      postToHost({ type: "state", phase: state.phase, score });
    }
    window.addEventListener("error", (ev) => {
      postToHost({ type: "error", message: String(ev.message || "Runtime Error").slice(0, 300) });
    });
    window.addEventListener("unhandledrejection", (ev) => {
      const reason = ev.reason;
      postToHost({
        type: "error",
        message: String(reason && reason.message || ev.reason || "Promise Error").slice(0, 300)
      });
    });
    const ALL_SLOTS = [
      "hero_shield",
      "hero_ranger",
      "hero_mage",
      "promo_mingwang",
      "promo_liedi",
      "promo_zhuifeng",
      "promo_duying",
      "promo_leifa",
      "promo_bingpo",
      "tower_arrow",
      "tower_cannon",
      "tower_ice",
      "tower_thunder",
      "tower_poison",
      "tower_barracks",
      "pet_qilin",
      "pet_xuanwu",
      "pet_baihu",
      "soldier_guard",
      "soldier_elite",
      "enemy_grunt",
      "enemy_runner",
      "enemy_brute",
      "enemy_flyer",
      "enemy_shaman",
      "enemy_elite",
      "boss_trial",
      "boss_qiongqi",
      "boss_taotie",
      "boss_hundun",
      "boss_final",
      "proj_arrow",
      "proj_cannon",
      "proj_ice",
      "proj_thunder",
      "proj_poison",
      "proj_talisman",
      "proj_venom_dagger"
    ];
    const customImages = {};
    const loadingSlots = {};
    function isRasterCustomSlot(key) {
      const slotMeta = GAME.slots && GAME.slots[key];
      const url = GAME.assets && GAME.assets[key];
      if (!url) return false;
      if (slotMeta && slotMeta.custom === false) return false;
      const file = slotMeta && slotMeta.file || "";
      return /\.(png|webp|jpg|jpeg)(\?.*)?$/i.test(url) || /\.(png|webp|jpg|jpeg)$/i.test(file) || /^data:image\/(png|webp|jpeg)/i.test(url);
    }
    let rendersPosted = false;
    function maybePostRenders() {
      if (rendersPosted) return;
      for (const k of ALL_SLOTS) {
        if (loadingSlots[k]) return;
      }
      rendersPosted = true;
      try {
        postToHost({ type: "renders", renders: renderSlots(256) });
      } catch (e) {
        const err = e;
        postToHost({ type: "error", message: `renders failed: ${err.message || err}` });
      }
    }
    for (const key of ALL_SLOTS) {
      customImages[key] = null;
      if (isRasterCustomSlot(key)) {
        const url = GAME.assets[key];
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
    function renderSlots(size = 256) {
      const out = {};
      for (const key of ALL_SLOTS) {
        if (isRasterCustomSlot(key)) continue;
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const g = c.getContext("2d");
        if (!g) continue;
        g.translate(size * 0.5, size * 0.5);
        drawCharacterSlot(g, key, size * 0.84, null, { star: 3 });
        out[key] = c.toDataURL("image/png");
      }
      return out;
    }
    winAny.__renderSlots = renderSlots;
    maybePostRenders();
    winAny.__gameState = function getGameState() {
      const round2 = (v) => {
        if (!Number.isFinite(v)) return 0;
        const r = Math.round(v * 100) / 100;
        return r === 0 ? 0 : r;
      };
      const score = (state.wave - 1) * 100 + state.kills * 5 + state.challengesWon * 50;
      const hearts = Math.max(0, Math.ceil(state.gateHp / Math.max(1, state.gateMaxHp) * 10));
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
        world: { w: round2(L.W), h: round2(L.H) }
      };
    };
    winAny.__autoplay = function autoplay() {
      runAutoplayStep(state, L);
    };
    function dispatchUiAction(action, payload) {
      sfx.unlock();
      switch (action) {
        case "toggle_mute":
          state.muted = !state.muted;
          sfx.muted = state.muted;
          sfx.play("tap");
          break;
        case "toggle_speed":
          state.speedMult = state.speedMult === 1 ? 2 : 1;
          sfx.play("tap");
          break;
        case "select_diff": {
          const d = Number(payload) || 1;
          if (d <= state.save.maxUnlockedDiff) {
            state.endlessMode = false;
            state.save.selectedDiff = d;
            persistSaveData(state.save);
            sfx.play("tap");
          }
          break;
        }
        case "toggle_endless":
          if (state.save.endlessUnlocked) {
            state.endlessMode = !state.endlessMode;
            sfx.play("tap");
          }
          break;
        case "start_match":
          startNewMatch(state, L, emitPhase);
          break;
        case "open_title_modal":
          state.titleModal = payload || "none";
          sfx.play("tap");
          break;
        case "close_title_modal":
          state.titleModal = "none";
          sfx.play("tap");
          break;
        case "pick_hero":
          if (payload && state.save.unlockedHeroes.includes(payload)) {
            state.save.selectedHero = payload;
            state.trialHeroId = null;
            persistSaveData(state.save);
            sfx.play("tap");
          }
          break;
        case "unlock_hero": {
          const hid = payload;
          const def = HEROES[hid];
          if (def && !state.save.unlockedHeroes.includes(hid) && state.save.merit >= def.unlockCost) {
            state.save.merit -= def.unlockCost;
            state.save.unlockedHeroes.push(hid);
            state.save.selectedHero = hid;
            state.trialHeroId = null;
            persistSaveData(state.save);
            sfx.play("promote");
            showToast(state, `已永久解锁英雄【${def.name}】！`);
          }
          break;
        }
        case "trial_hero": {
          const hid = payload;
          if (HEROES[hid]) {
            watchRewardAd(state, "trialHero", () => {
              state.trialHeroId = hid;
              state.titleModal = "none";
              showToast(state, `已获【${HEROES[hid].name}】本局出战资格！`);
            });
          }
          break;
        }
        case "pick_pet":
          if (payload && state.save.unlockedPets.includes(payload)) {
            state.save.selectedPet = payload;
            persistSaveData(state.save);
            sfx.play("tap");
          }
          break;
        case "unlock_pet": {
          const pid = payload;
          const pDef = PETS[pid];
          if (pDef && !state.save.unlockedPets.includes(pid) && state.save.merit >= pDef.unlockCost) {
            state.save.merit -= pDef.unlockCost;
            state.save.unlockedPets.push(pid);
            state.save.selectedPet = pid;
            persistSaveData(state.save);
            sfx.play("promote");
          }
          break;
        }
        case "upgrade_pet": {
          const pid = payload;
          const lv = state.save.petLevels[pid] || 1;
          const cost = lv * 55;
          if (lv < 5 && state.save.merit >= cost) {
            state.save.merit -= cost;
            state.save.petLevels[pid] = lv + 1;
            persistSaveData(state.save);
            sfx.play("levelup");
          }
          break;
        }
        case "upgrade_talent": {
          const tDef = TALENTS.find((t) => t.id === payload);
          if (!tDef) break;
          const lv = state.save.talents[tDef.id] || 0;
          const cost = tDef.baseCost + lv * tDef.costStep;
          if (lv < tDef.maxLevel && state.save.merit >= cost) {
            state.save.merit -= cost;
            state.save.talents[tDef.id] = lv + 1;
            persistSaveData(state.save);
            sfx.play("levelup");
          }
          break;
        }
        case "claim_daily_free": {
          const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          if (state.save.dailyClaims.free !== today) {
            state.save.dailyClaims.free = today;
            state.save.merit += 40;
            persistSaveData(state.save);
            sfx.play("levelup");
            showToast(state, "签到成功：功勋 +40！");
          }
          break;
        }
        case "claim_daily_ad": {
          const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          if (state.save.dailyClaims.ad !== today) {
            watchRewardAd(state, "dailySupply", () => {
              state.save.dailyClaims.ad = today;
              state.save.merit += 90;
              persistSaveData(state.save);
              sfx.play("promote");
              showToast(state, "军资补给到账：功勋 +90！");
            });
          }
          break;
        }
        case "summon_tower":
          summonRandomTower(state, L, false);
          break;
        case "free_summon_ad":
          if (state.freeSummonCooldownWaves <= 0) {
            if (!state.towers.some((t) => t === null)) {
              showToast(state, "请先合并或回收腾出空塔位！");
              break;
            }
            watchRewardAd(state, "freeSummon", () => {
              if (summonRandomTower(state, L, true)) {
                state.freeSummonCooldownWaves = 2;
              }
            });
          }
          break;
        case "cast_ult":
          triggerHeroUltimate(state, L);
          break;
        case "early_wave":
          beginWaveCombat(state, true, L);
          break;
        case "switch_lane":
          switchHeroLane(state, Number(payload) || 0, L);
          break;
        case "instant_revive_hero":
          if (state.hero.respawnTimer > 0) {
            watchRewardAd(state, "heroRevive", () => {
              state.hero.respawnTimer = 0;
              state.hero.hp = state.hero.maxHp;
              sfx.play("levelup");
              showToast(state, "英雄满血重返阵前！");
            });
          }
          break;
        case "start_challenge":
          startChallengeDuel(state);
          break;
        case "retreat_challenge":
          retreatFromChallenge(state);
          break;
        case "craft_quick":
        case "craft_equip":
          if (payload) {
            craftEquipment(state, payload, L);
          }
          break;
        case "open_forge_modal":
          state.battleModal = "forge";
          state.modalGuard = 0.15;
          sfx.play("tap");
          break;
        case "open_affix_modal":
          state.battleModal = "affix";
          state.modalGuard = 0.15;
          sfx.play("tap");
          break;
        case "open_pause":
          state.battleModal = "pause";
          state.modalGuard = 0.15;
          sfx.play("tap");
          break;
        case "close_battle_modal":
          state.battleModal = "none";
          sfx.play("tap");
          break;
        case "pick_card":
          if (state.modalGuard <= 0 && payload) {
            chooseSkillCard(state, payload);
          }
          break;
        case "reroll_cards_gold": {
          const cost = 14 + state.rerollCount * 6;
          if (state.gold >= cost) {
            state.gold -= cost;
            state.rerollCount += 1;
            rollSkillCardChoices(state);
            sfx.play("tap");
          }
          break;
        }
        case "reroll_cards_ad":
          if (!state.rerollAdUsedThisModal) {
            watchRewardAd(state, "reroll", () => {
              state.rerollAdUsedThisModal = true;
              rollSkillCardChoices(state);
              sfx.play("levelup");
            });
          }
          break;
        case "pick_promotion":
          if (state.modalGuard <= 0 && payload) {
            choosePromotion(state, payload);
          }
          break;
        case "revive_gate_ad":
          reviveCityGateByAd(state, L);
          break;
        case "give_up_revive":
          concludeMatch(state, false, emitPhase);
          break;
        case "double_merit_ad":
          if (state.settlement && !state.settlement.doubled) {
            watchRewardAd(state, "doubleCoins", () => {
              if (!state.settlement || state.settlement.doubled) return;
              state.settlement.doubled = true;
              state.save.merit += state.settlement.meritEarned;
              persistSaveData(state.save);
              sfx.play("promote");
            });
          }
          break;
        case "restart_match":
          if (state.restartGuard <= 0) {
            startNewMatch(state, L, emitPhase);
          }
          break;
        case "back_to_title":
          state.phase = "title";
          state.battleModal = "none";
          state.titleModal = "none";
          sfx.play("tap");
          emitPhase();
          break;
      }
    }
    function toLogicalPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const cx = clientX - rect.left;
      const cy = clientY - rect.top;
      return {
        x: (cx - L.ox) / L.scale,
        y: (cy - L.oy) / L.scale
      };
    }
    canvas.addEventListener("pointerdown", (e) => {
      sfx.unlock();
      if (canvas && canvas.focus) canvas.focus();
      const pt = toLogicalPoint(e.clientX, e.clientY);
      for (let i = activeHitTargets.length - 1; i >= 0; i--) {
        const hit = activeHitTargets[i];
        if (pointInRect(pt.x, pt.y, hit.rect, 2)) {
          dispatchUiAction(hit.action, hit.payload);
          e.preventDefault();
          return;
        }
      }
      if (state.phase === "title" && state.titleModal === "none") {
        startNewMatch(state, L, emitPhase);
        e.preventDefault();
        return;
      }
      if (state.phase !== "playing" || state.battleModal !== "none") return;
      for (const slot of L.towerSlots) {
        if (pointInRect(pt.x, pt.y, slot, 3) && state.towers[slot.index]) {
          state.drag = {
            active: true,
            pointerId: e.pointerId,
            kind: "tower",
            fromSlotIndex: slot.index,
            startX: pt.x,
            startY: pt.y,
            x: pt.x,
            y: pt.y
          };
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
          }
          e.preventDefault();
          return;
        }
      }
      if (!state.hero.inChallenge && state.hero.respawnTimer <= 0 && Math.abs(pt.y - L.heroY) <= 32) {
        state.drag = {
          active: true,
          pointerId: e.pointerId,
          kind: "hero",
          fromSlotIndex: -1,
          startX: pt.x,
          startY: pt.y,
          x: pt.x,
          y: pt.y
        };
        state.hero.x = Math.max(L.laneCenters[0], Math.min(L.laneCenters[2], pt.x));
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
        }
        e.preventDefault();
        return;
      }
      for (const slot of L.towerSlots) {
        if (pointInRect(pt.x, pt.y, slot, 2) && !state.towers[slot.index]) {
          summonRandomTower(state, L, false);
          e.preventDefault();
          return;
        }
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!state.drag || state.drag.pointerId !== e.pointerId) return;
      const pt = toLogicalPoint(e.clientX, e.clientY);
      state.drag.x = pt.x;
      state.drag.y = pt.y;
      if (state.drag.kind === "hero") {
        state.hero.x = Math.max(L.laneCenters[0] - 12, Math.min(L.laneCenters[2] + 12, pt.x));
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
    function finishDrag(e) {
      if (!state.drag || state.drag.pointerId !== e.pointerId) return;
      const pt = toLogicalPoint(e.clientX, e.clientY);
      const drag = state.drag;
      state.drag = null;
      if (drag.kind === "hero") {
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
      if (pointInRect(pt.x, pt.y, L.btnFreeOrSell, 10)) {
        sellTower(state, drag.fromSlotIndex, L);
        return;
      }
      for (const slot of L.towerSlots) {
        if (pointInRect(pt.x, pt.y, slot, 6)) {
          mergeOrSwapTowers(state, drag.fromSlotIndex, slot.index, L);
          return;
        }
      }
    }
    canvas.addEventListener("pointerup", finishDrag);
    canvas.addEventListener("pointercancel", finishDrag);
    document.addEventListener("keydown", (e) => {
      sfx.unlock();
      const k = (e.key || "").toLowerCase();
      if (k === "m") {
        dispatchUiAction("toggle_mute");
        return;
      }
      if (state.phase === "title" && (k === "enter" || k === " ")) {
        e.preventDefault();
        startNewMatch(state, L, emitPhase);
        return;
      }
      if ((state.phase === "won" || state.phase === "lost") && (k === "enter" || k === " ")) {
        e.preventDefault();
        if (state.restartGuard <= 0) startNewMatch(state, L, emitPhase);
        return;
      }
      if (state.phase !== "playing") return;
      if (k === "p" || k === "escape") {
        state.battleModal = state.battleModal === "pause" ? "none" : "pause";
        return;
      }
      if (state.battleModal !== "none") return;
      if (k === "arrowleft" || k === "a") {
        e.preventDefault();
        switchHeroLane(state, state.hero.lane - 1, L);
      } else if (k === "arrowright" || k === "d") {
        e.preventDefault();
        switchHeroLane(state, state.hero.lane + 1, L);
      } else if (k === "1" || k === "2" || k === "3") {
        switchHeroLane(state, Number(k) - 1, L);
      } else if (k === " ") {
        e.preventDefault();
        summonRandomTower(state, L, false);
      } else if (k === "q" || k === "e") {
        triggerHeroUltimate(state, L);
      } else if (k === "c") {
        if (state.challenge.active) retreatFromChallenge(state);
        else startChallengeDuel(state);
      }
    });
    window.addEventListener("resize", () => {
      computeLayoutMetrics(canvas, L);
      if (!state.drag) {
        state.hero.x = L.laneCenters[state.hero.lane];
        state.hero.y = L.heroY;
      }
    });
    let lastMs = 0;
    function loop(nowMs) {
      requestAnimationFrame(loop);
      if (!lastMs) lastMs = nowMs;
      const rawDt = (nowMs - lastMs) / 1e3;
      lastMs = nowMs;
      const dt = Number.isFinite(rawDt) ? Math.min(0.05, Math.max(1e-3, rawDt)) : 1 / 60;
      if (rawDt > 4e-3 && rawDt < 0.05) {
        const inst = Math.min(60, 1 / rawDt);
        state.fps = state.fps + (inst - state.fps) * 0.08;
      }
      updateSimulation(state, dt, L, emitPhase);
      activeHitTargets = renderFullGame(ctx, canvas, state, L, customImages, nowMs / 1e3);
    }
    requestAnimationFrame(loop);
  })();
})();

