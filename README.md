# 蜀道守卫（Shudao Shouwei）

一款 **国风机关潮玩手办风** 竖屏「英雄防守 × 随机合成 × 肉鸽觉醒」单源双端小游戏，同时支持 **微信小游戏（`< 4 MB` 单主包直出）** 与 **Web 浏览器**。

---

## 核心玩法与系统

- **三车道 + 4×3 夹道塔位**：敌军分左、中、右 3 路冲向底部城门；两侧单道位专注高伤点杀，中间两列双道隔离位兼顾双路控场与范围输出，支持单指拖拽同星合成（`1★~5★`，`3★` 解锁专属质变特效）、跨位互换与向下拖入回收（返还 `70%+` 军饷）。
- **三大英雄走位救场 & 10 级流派觉醒**：
  - **重甲盾卫（力）**：高阻挡横扫 + 大招【镇关金钟】（全场震晕减速、护盾、修城门）；10 级二选一觉醒 **不动明王（反伤巨坦）** / **裂地猛将（跨道震地）**。
  - **追风游侠（敏）**：远程连射优先锁精英与飞行 + 大招【漫天箭雨】；10 级二选一觉醒 **追风神射（三连暴击穿透）** / **毒影刺客（奇毒斩杀）**。
  - **玄雷方士（智）**：法术溅射破物免 + 大招【九霄天雷阵】；10 级二选一觉醒 **雷法真人（连锁神雷）** / **冰魄术士（全场冰封）**。
- **挑战门（试炼秘境）双线抉择**：第 3 波起可花门票随时进门限时 20 秒单挑秘境 BOSS；单挑期间**正面三路失去英雄驻守，全靠防御塔硬撑**（可随时点“撤回守城”弃票救家），击败必爆稀有锻造材料与功勋。
- **兵符锻造与双两件套**：玄铁、赤铜、龙鳞、凤羽 4 种材料，6 件战技兵符与 **镇岳两件套 / 龙凤两件套**；集齐配方自动亮红点一键合成，首次合成永久点亮局外图鉴属性。
- **经济博弈与七大词缀**：提前开波换赏金、每波余额 `+10%` 存钱吃息；难 1～难 5 递进解锁 **疾行、护盾、飞行、分裂、物免、魔免、治疗** 7 大词缀，通关难 1 解锁 **无尽冲榜模式**（20 波后敌军逐波狂暴）；第 6 波起可在兵符坊花余钱 **精锻塔**，全军塔伤害每级 +6%。
- **轻量化局外养成 & 纯 IAA 兼容**：3 只随行灵兽光环（炎鬃幼麟 / 灵甲玄龟 / 霜啸白虎）、12 节点天工树、每日签到军资、每周目标；未开通流量主时所有激励点自动切换为“首发限免”零报错发奖。

---

## 工程目录与开发命令

- [src/types.ts](file:///Users/xuh/Desktop/aiProjects/rpgGame/src/types.ts)：全局类型与接口定义
- [src/config/](file:///Users/xuh/Desktop/aiProjects/rpgGame/src/config)：锁色板 `60/30/10`、英雄与 27 张技能牌、6 类防御塔、兵符套装、15 波+无尽曲线、12 节点天赋与灵兽配置表
- [src/core/](file:///Users/xuh/Desktop/aiProjects/rpgGame/src/core)：微信胶囊安全区自适应布局、战斗与挑战门模拟引擎、智能巡检 `autoplay`
- [src/render/](file:///Users/xuh/Desktop/aiProjects/rpgGame/src/render)：A-Pose 国风潮玩角色/机关塔渲染器、3×2 离线战术微标图集与单 Canvas 全界面 UI
- [src/audio/sfx.ts](file:///Users/xuh/Desktop/aiProjects/rpgGame/src/audio/sfx.ts)：零外部音频文件的 WebAudio 离线合成音效
- [tests/balance.test.ts](file:///Users/xuh/Desktop/aiProjects/rpgGame/tests/balance.test.ts)：配置规模校验与三大英雄 15 波全流程模拟测试
- [dist/index.html](file:///Users/xuh/Desktop/aiProjects/rpgGame/dist/index.html)：单文件离线可玩 Web 包
- [wx-minigame/](file:///Users/xuh/Desktop/aiProjects/rpgGame/wx-minigame)：微信开发者工具可直接导入运行的 `< 4 MB` 微信小游戏工程

```bash
npm run build   # 类型检查、压缩打包 game.js 并同步贴图到 Web 和微信小游戏；小游戏目录超过 3.5 MB 时失败
                # Typecheck, minify and package; fails when wx-minigame exceeds 3.5 MB
npm test        # 运行全部测试，包含 3 英雄 × 5 难度各 100 局的通关率检查
                # Run all tests, including win rates over 100 matches per hero and difficulty
npm run assets  # 从 assets-master/ 重新生成全部贴图和图集
                # Rebuild all sprites and atlases from assets-master/
npm run assets:pack # 只改了 assets/*.png 时，重新裁边并合并图集
                    # After changing assets/*.png only: trim and pack the atlases again
```

### 贴图与场景 / Sprites and scenes

游戏只发布 `assets/atlas/` 里的 6 张图集，`assets/*.png` 是源文件。替换某张源图后没有重新打包时，构建会给出提示，并把这张图单独放进包里，画面仍然正确，只是体积变大。战场和标题画面由 `src/render/battlefield.ts`、`src/render/titleArt.ts` 用代码绘制，进入画面时画一次并缓存，不占包体积。

Only the 6 atlases in `assets/atlas/` are shipped; `assets/*.png` are their sources. If a source image changes without packing again, the build prints a warning and ships that image on its own: the game still looks right, but the package grows. Battlefields and title picture are painted by `src/render/battlefield.ts` and `src/render/titleArt.ts`, once per screen, and take no package space.

### 改数值前必读 / Before changing numbers

`tests/support/referencePlayer.ts` 是固定水平的模拟玩家，每次用同样的种子打同样的对局。`tests/difficulty/` 要求它在难 1～5 的通关率为 95%、85%、65%、40%、20%，上下不超过 10 个百分点，三位英雄彼此相差也不超过 10 个百分点；超出时测试失败并列出三位英雄的实际数值。模拟玩家不能代替真人，上线后要用真实通关率校准目标。

`tests/support/referencePlayer.ts` is a simulated player of fixed skill that plays the same seeded matches every time. `tests/difficulty/` expects it to win 95 %, 85 %, 65 %, 40 % and 20 % of matches at difficulty 1–5, within 10 points, with the three heroes at most 10 points apart; a failing test lists the actual numbers. It does not replace real players: calibrate the targets with real win rates after release.
