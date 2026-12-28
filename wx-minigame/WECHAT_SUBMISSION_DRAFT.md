# 《蜀道守卫》微信小游戏提审与资质审核材料草案

> 由 `@zseven-w/dsh-game-studio` 自动生成。提交至 `mp.weixin.qq.com` 前请对照游戏内实际文案做最终核对。

## 一、基础信息核对
- **游戏名称**：`蜀道守卫`（须保证后台注册名、软著/自审报告、启动页及主界面标题**一字不差**，纯简体中文）
- **AppID**：`wx3213b1002adf32c8`
- **屏幕方向**：竖屏（`game.json` -> `deviceOrientation: "portrait"`）
- **服务类目**：`游戏 > 休闲游戏`
- **网络连接**：选择 **`单机游戏`**（本地构建不采集手机号、相册或定位权限）

## 二、小程序介绍与版本更新说明（可直接复制）
- **小程序介绍（<=120字）**：
  > 《蜀道守卫》是一款轻松上手的原创竖屏休闲小游戏。点按滑动即可随时开局，单局节奏明快，适合碎片时间放松体验。
- **版本更新说明（提交审核用，勿写 git 日志或英文术语）**：
  > 1.《蜀道守卫》首个正式版本，提供完整核心关卡与流畅触控操作体验；
  > 2. 优化右上角微信胶囊安全区排版与多机型屏幕适配；
  > 3. 完善音效震动设置开关与健康游戏忠告提示。

## 三、微信「资质审核」五大系统功能说明模板
1. **货币系统**：游戏内仅设局内闯关/结算产出的虚拟积分或代币，仅可通过正常游玩关卡与每日签到免费获取，不支持任何人民币充值购买或反向兑换。
2. **道具系统**：游戏内辅助道具仅用于单局解围或增益，均通过局内游玩产出或免费获取，无现金付费道具。
3. **设置系统**：支持玩家随时独立开启或关闭背景音乐、操作音效与触感震动反馈，并提供重新开始与返回主界面入口。
4. **商城/工坊系统**（*请将名称改为游戏内实际入口名*）：仅消耗游玩免费产出的虚拟代币解锁外观/图鉴。若含随机抽取机制，须在界面与本说明中明确公示各品质抽取概率，且声明未开通任何现金充值入口。
5. **自定义系统**：纯本地单机闯关玩法，无玩家自由输入昵称签名、无公屏聊天、无自定义图片上传等 UGC 内容。

## 四、关键截图避坑清单（实测必查）
- **图 01（启动页适龄提示）**：**必须截取微信原生启动页自带的官方绿色 `CADPA 8+ / 12+` 适龄角标**，严禁在 Canvas 内自绘非标准绿色适龄胶囊（会被判定样式不规范打回）。
- **右上角胶囊避让**：所有右上角分数、计时器、设置按钮顶部须低于 `y = 88px`（竖屏），运行 `game_studio_playtest({ path, platform: "wechat" })` 可直接预览胶囊叠层截图。
- **无死链广告按钮**：流量主满 100 UV 开通前，保持 `wx-config.js` 中 `adUnitIds.default: ""` 与 `noAdFallbackMode: "free"`，杜绝“广告加载失败”弹窗导致审核驳回。

## 五、好友榜与激励视频上线步骤 / Friend ranking and rewarded videos

**好友榜**
1. 在 `mp.weixin.qq.com` 的「设置 → 游戏 → 排行榜设置」里新增排行榜，字段名填 `daily_score`，按分数从高到低排列。
2. 在用户隐私保护指引里说明会用到「微信朋友信息」，用途写“展示好友的每日阵局成绩”。
3. 用两个互为好友的微信号在真机上各打一局今日阵局，确认演武场的好友榜能看到对方。
4. 有了好友榜，第三部分第 5 条要补充一句：“好友榜只在微信开放数据域内展示好友昵称、头像和分数，游戏本身无法读取”。

**激励视频**
1. 开通流量主后新建激励视频广告位，把 ID 填进 `wx-config.js` 的 `adUnitIds.default`。按钮上的“限免”会自动变成“看视频”。
2. 想分别统计每个入口时，再给同名的位置单独填 ID；没填的仍用 `default`。
3. 每个入口都有每日次数上限，见 `src/config/progression.ts` 的 `AD_DAILY_LIMITS`；每局的免费召唤最多 3 次。

**Friend ranking**
1. Add a ranking in `mp.weixin.qq.com` under Settings → Game → Ranking, with the key `daily_score`, highest score first.
2. State in the privacy guideline that WeChat friend information is used "to show friends' scores of the daily match".
3. Check it on real phones with two accounts that are friends: both play the daily match, then open the ranking in the arena.
4. Extend item 5 of part three: names, avatars and scores of friends are only shown inside WeChat's open data context and cannot be read by the game.

**Rewarded videos**
1. Create a rewarded video unit and put its id into `adUnitIds.default` in `wx-config.js`. The buttons then say "watch a video" instead of "free".
2. Give a slot its own id only to measure it separately; slots without one use `default`.
3. Every slot has a daily limit (`AD_DAILY_LIMITS` in `src/config/progression.ts`), and a match allows 3 free summons.
