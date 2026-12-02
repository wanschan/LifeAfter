# 更新公告 / CHANGES

版本号格式：`年数 + w + ISO 周数 + 该周更新序`，例如 `26w46a` = 2026 年第 46 周第 1 次更新。

---

## 26w48d

**发布日期**：2026-11-26（第 48 周 · 周四）
**版本类型**：云端 DM 接入便利性

### 新增

- **`Drama.setRemote(url)` 会落盘**。地址存进 `localStorage`（键名
  `yhj_drama_remote`），设一次就持久，刷新、重开 App 都还在。
  传 `setRemote(url, false)` 只改内存不落盘，用于临时试一个地址。
  鸿蒙 HAP 里同样生效，所以换云端地址不需要重新打包。
- **`Drama.remotePing()`**。一条命令自检云端：能不能连上、往返多少毫秒、
  走的是 `llm` 还是 `fallback`、返回的第一句话是什么。

  ```js
  await window.Drama.remotePing();
  // { ok: true, ms: 1834, source: 'llm', say: '……' }
  // { ok: false, ms: 8, reason: 'Failed to fetch' }
  ```

  以前的验证方式是「进剧本、打一句话、看气泡有没有变」；现在不进游戏也能测。

### 实测

| 场景 | 结果 |
|---|---|
| `setRemote('http://127.0.0.1:8124')` | 写入成功，`localStorage` 同步 |
| `remotePing()` 打本地 mock | `ok:true, ms:7, source:'llm'` |
| 刷新页面 | 地址保留，`Drama.remote()` 仍返回该地址 |
| `remotePing()` 打不存在的端口 | `ok:false, ms:8, reason:'Failed to fetch'` |
| `setRemote('')` | 地址清空，`localStorage` 键被删 |

云端不可达时 `remotePing()` 只返回 `ok:false`，不影响游戏，游戏内照样降级到本地原文。

### 构建

- HAP `1.2.1`（versionCode `1000003`）：4,745,185 bytes / 4.53 MB，
  md5 前 12 位 `3761d0639e1a`。
- 自包含 `rawfile/index.html` 4.49 MB，已确认含 `yhj_drama_remote` / `remotePing`。
- 编译命令（本机 `wmic.exe` 在安全策略黑名单里，hvigor 探测 locale 会崩，
  用 `D:\temp\fakebin\wmic.cmd` 占位顶上）：

  ```bash
  export DEVECO_SDK_HOME="D:/Huawei/DevEco Studio/sdk"
  export PATH="/d/temp/fakebin:$PATH"
  "D:/Huawei/DevEco Studio/tools/node/node.exe" \
    "D:/Huawei/DevEco Studio/tools/hvigor/bin/hvigorw.js" \
    assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
  ```

---

## 26w48c

**发布日期**：2026-11-26（第 48 周 · 周四）
**版本类型**：剧本杀游玩 / 本地规则 DM

### 新增

- **《西下城区》可玩了**。「剧本开始」页的「继续」不再是占位，点进去就是真正的
  剧本游玩页 `#scr-script`。剧本数据在 `assets/js/drama-data.js`，引擎在
  `assets/js/drama.js`，改剧本不用碰引擎。
- **本地规则 DM**：输入框里打「检查阀门」「看排水口」「问温特」「指认 温特」这类动作，
  引擎按 `keys` 最长匹配判定，命中就给叙述 / 给线索 / 推幕次。全部离线，
  存档进 `localStorage`（键名前缀 `yhj_drama_`）。
- **三幕结构**：第一幕三号水塔（阀门钥匙 / 排水口 / 验尸抄件）→ 第二幕四方街
  （老赫 / 玛尔塔 / 温特 / 卡尔 / 伊莱 五个人、九条可选线索）→ 第三幕指认。
- **12 条线索 + 结算判定**：指认对 `culprit` 且手里满足任意一组 `solidProof`
  才给真结局「一瓶咳嗽糖浆」，否则走「雨还在下」。两套结局文案各 5 段。
- **线索 / 人物屏** `#scr-sheet`：右上角计数实时更新（`3/12`），线索按发现顺序排、
  未发现的收成一行「还有 N 条线索没有找到」；人物页给名字、身份、配色。
- **建议动作条**：每幕给 3-5 个当前可做的动作（`hint`），点一下等于打字提交，
  手机端不用敲键盘也能推进。
- **随时重开**：输入「重开」或在结局页点「重开这一局」，状态清空重跑第一幕。
- **DM 接口按云端 AI 预留**：`Drama.ask(text)` 现在是同步规则判定，以后换成
  CloudBase 云函数只替换 `ask()` 内部实现，界面层不用动。
- **`window.toast`**：`game.js` 把内部 toast 暴露到 `window`，旁挂模块共用。

### 修复（ArkWeb 渲染）

- **线索面板整块不画**：最先做的是 `position:fixed` + `opacity` 过渡的抽屉，
  鸿蒙模拟器上只剩一层暗色遮罩、抽屉盒子完全不绘制；改成页内分栏后仍然在顶栏底下
  留旧正文残影。最终把线索 / 人物做成**独立屏** `#scr-sheet`，
  和 `scr-play`、`scr-places` 一样走 `.screen` 的 visibility 切换，问题消失。
- **顶栏必须不透明**：`.jr-hud` 原来是 `rgba(10,9,8,.94→.58)` 渐变，
  切换页面时旧内容残影会透出来，改成实色 `#0a0908`。
- **去掉 `confirm()`**：ArkWeb 里 `confirm` 不一定回得来，读档改成直接续上，
  重开走关键词「重开」。

### 云端（可选，不开也能玩）

- 新增 `cloudfunctions/drama-dm/`：CloudBase HTTP 云函数，**只做一件事**——
  把已经判定好的那句话换个说法。判定、线索、幕次、结局仍在
  `drama-data.js` 的骨架里，模型改不动剧情。
- `Drama.setRemote(url)` 打开云端通道，`Drama.setRemote('')` 关掉。
  断网 / 超时（9 秒）/ 模型报错一律自动退回本地原文，不会卡住流程。
- 云函数零第三方依赖（只用 `node:https`），冷启动快；`LLM_KEY` 只放云函数环境变量。
- 准备清单与部署命令写在 `docs/云端准备-剧本杀AI.md`。

### 说明

- 剧情参考链接（ChatGPT 分享页）本机连不上（`curl: (28) ... port 443`），
  当前《西下城区》按既有世界观写的，不是那份参考的原文 —— 原文拿到后替换
  `drama-data.js` 即可，引擎不用改。
- 礼拜堂、四方驿站两个剧本的卡片仍在，点开会显示「剧本筹备中」，
  不会进空页面。
- 自包含 HTML 4.48 MB，HAP 4.61 MB（新增 JS 约 30 KB）。
- 回归：标题 → 序章 → 世界 → 地区 → 选西下城区 → 票据动画 → 剧本开始 →
  第一幕 → 第二幕 → 指认 → 结局 → 重开 → 返回地区；世界 / 地区来回切换 3D 画布正常。

---

## 26w48b

**发布日期**：2026-11-26（第 48 周 · 周四）
**版本类型**：功能试玩 / 剧本杀模块入口

### 新增

- **地图页顶栏切换：世界 / 地区**。原来那套 3D 地形 + 四境索引归入「世界」，
  新增「地区」页签专放剧本杀。两个页签是同一个 `#scr-map` 的两态，
  切到「地区」时 3D 画布、纸图、索引、比例尺、复位按钮全部让位
  （`#scr-map.mode-region`），切回「世界」再把画布 `resize()` + `show()`
  并补一次未初始化的情况。
- **地区剧本列表**：维兰索尔三处地点
  - `维兰索尔-瓦兰 西下城区` · VALAN · LOWER WEST · 4-6 人 / 150 分钟 / 硬推理
  - `维兰索尔-瓦兰大礼拜堂` · VALAN · THE GREAT CHAPEL · 5-7 人 / 180 分钟 / 阵营
  - `维兰索尔-四方驿站` · VALAN · THE CROSSROADS POST · 3-5 人 / 120 分钟 / 本格
  卡片带编号、英文名、一句钩子文案、人数时长，进页时三张卡错开 90ms 依次升起。
- **票据入场动画**：点剧本后进 `#scr-enter`，按四拍走
  `0.06s 票面上浮 → 0.9s 沿齿孔撕下票根 → 1.5s 盖 ADMITTED 章 → 2.95s 全屏淡出`，
  3.48s 落到「剧本开始 demo」。整段是 CSS transition + `setTimeout` 时间线，
  没有 canvas、没有 filter，软件渲染设备也能跑；点屏幕任意位置可跳过。
  背景用 14 颗余烬粒子（纯 CSS `@keyframes`），不用整屏动画 GIF。
- **剧本开始 demo 页**（`#scr-drama`）：显示所选剧本的中英名、钩子文案、人数时长，
  以及「继续 / 返回地区」。DM 与 NPC 尚未接入，「继续」只是占位提示。
- **返回键适配**：HarmonyOS 侧 `__appBack()` 新增两层 ——
  `scr-drama` 回地区、`scr-enter` 期间吞掉返回（动画不打断）、
  「地区」页签下先切回「世界」再按一次才回标题页。

### 说明

- 原有 80 个剧情节点、存档、序章、25 张分场插画**一行没动**，
  回归验证：标题 → 序章 → 世界地图 → 点西陆 marker → 卡片 → 启封剧本 →
  进入正文 `scr-play`，`#play-bg` 正常挂上 `has-scene`。
- 这份是「先看效果」的 demo，剧本内容、角色、线索表都还没有。
- 自包含 HTML 从 4.42 MB 增到 4.45 MB（只多了 CSS/JS，没有新增图片）。

---

## 26w48a

**发布日期**：2026-11-25（第 48 周 · 周三）
**版本类型**：鸿蒙原生应用 / HarmonyOS ArkWeb 版

### 新增

- **HarmonyOS 应用**：`entry/` 从默认 Hello World 模板改造成真正的游戏承载页，
  用 **ArkWeb** 加载整套网页，80 个剧情节点、3D 地形、25 张分场插画、存档全部原样保留。
  不是另写一套简化版，也不需要网络。
- **`scripts/build_harmony_html.py`**：把 `index.html` + CSS + 6 个 JS + 纸图 + 4 张区域图 +
  25 张分场插画全部内联成一个 **4.42 MB** 的自包含 HTML，写入
  `entry/src/main/resources/rawfile/index.html`。运行时零外部请求，彻底绕开
  rawfile 相对路径与资源协议差异的问题。网页版改动后重跑一次即可同步。
- **返回键桥接**：网页侧注入 `window.__appBack()`，ArkTS 侧 `onBackPress()` 调用它，
  按「弹窗 → 结局页 → 子地图 → 剧本页 → 游戏内」逐层回退；到标题页再按才退出应用。
- **沉浸式全屏**：EntryAbility 设置 `setWindowLayoutFullScreen(true)`，
  状态栏与导航条配色跟游戏的暗色主题一致；屏幕方向改为自动旋转（3D 地图横屏更好用）。
- 应用名从 `LifeAfter` / `label` 改成 **余烬纪**。

### 修复（模拟器实机反馈）

- **切换背景「一闪黑一闪黑」**：换成两层 `.pb-layer` 交叉淡入——新图先 `decode()`
  再在原位淡入，旧图同时淡出，任何一帧都不会露出黑底；相邻节点复用同一张图时直接跳过；
  `decode()` 在 ArkWeb 上可能不 resolve，加了 420ms 超时兜底。序章背景同样处理。
- **地图选择页在无 WebGL 环境显示错乱**：纸图原本是页面里一块 1600×1000 的大 SVG
  （2 万多条路径 + `feDropShadow` / `feDisplacementMap` 滤镜）。实测 ArkWeb 里
  模糊层被压成 1/4 尺寸贴在角落、地形整层不渲染，日志是
  `tile memory limits exceeded, some content may not draw`。
  改为 **预烘焙位图** `assets/img/atlas.webp`（1600×1000，97 KB）+ 四个 HTML 点击热区，
  点纸上的区域名直接开卡片。新增 `scripts/bake_atlas.py` 一键重建。
- **竖屏/平板取景**：相机按宽高比分档（`baseRadius` / `baseTx`），
  430×880、390×844、412×915、768×1024 四种比例下四境地标全部入画。
- **鸿蒙端渲染瘦身**：打包时关掉 `backdrop-filter` / `mix-blend-mode`（软件渲染下每个都会
  多开一张整屏渲染表面），分场插画与区域图按 1100 宽重新编码。
  HAP 从 7.6 MB 降到 4.77 MB，自包含 HTML 从 7.12 MB 降到 4.42 MB。
- **画面只画上半截**：ArkUI 根容器加
  `expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])`，
  网页这才真正铺满整块屏幕（原来会被安全区往下挤一条状态栏）。
- **正文切场景丢下半屏**：两层全屏背景图叠加时软件合成器会丢 tile，
  鸿蒙端注入 `window.__HM_NO_XFADE = true` 走单层直切（图片已预解码，不黑帧）；
  网页版仍是双层交叉淡入。
- **标题页背景**：去掉整屏 `filter` + 40 秒无限 `transform` 动画（每帧重做滤镜栅格化），
  色调改成烘进图片本身 `assets/img/title-bg.webp`。
- **纸图模式清理**：`#scr-map.map-fallback` 下收起 3D 专用比例尺与「复位视角」，
  图例加深色药丸底衬，压在亮色纸面上也读得清。
- **`scripts/arkweb_devtools.js`**：`hdc fport` 转发 ArkWeb 的 DevTools 端口后，
  可以直接在设备上执行 JS 查 DOM、点按钮、读样式，不用再靠截图猜。
  只用 `Runtime.evaluate`，截图仍走 `hdc shell snapshot_display`。

### 说明

- 命令行编译产物为 `entry-default-unsigned.hap`（未签名），只能在 DevEco 模拟器安装；
  真机需要在 DevEco Studio 里配置签名。
- 鸿蒙应用与 GitHub Pages 网页版共用同一份剧情数据，改 `assets/js/data.js` 后
  需重跑 `build_harmony_html.py` 才会同步到应用里。
- 模拟器（三折叠）没有可用的 WebGL，地图页会走纸图降级；真机上应显示 3D 地形。

---

## 26w46b

**发布日期**：2026-11-13（第 46 周 · 周五，当日第 2 次更新）
**版本类型**：公开快照 / 静态站点结构

### 更改

- **`index.html` 与 `assets/` 提升到仓库根目录**，与 `AppScope/`、`entry/` 等工程目录同层，不再嵌在 `web/` 里。
  所有资源引用都是相对路径 `assets/...`，移动后无需改一行代码。
- 仓库根目录现在就是静态站点根目录：GitHub Pages 选 `main` + `/ (root)` 即可直接访问
  <https://wanschan.github.io/LifeAfter/>，不再需要子目录或额外配置。
- `README.md` 提到仓库根，补上在线地址、部署步骤和新的目录树；`打开游戏.bat` 同步移到根目录。
- `scripts/publish_github.py` 改为自动从 `CHANGELOG.md` 顶部读取版本号，不用每次手改 tag。

### 修复

- Pages 站点原本打开是 404：根目录没有 `index.html`，入口藏在 `web/index.html`。

---

## 26w46a

**发布日期**：2026-11-13（第 46 周 · 周五）
**版本类型**：公开版本 / Public Release

### 新增

- **旧大陆 3D 实时地形大地图**：本地 three.js r128 驱动，位移地形 + 海面 + 漂浮云层；拖拽旋转、滚轮与双指缩放、左下 KM 比例尺随视距实时更新。
- **四境三角地标**：金色为已启封、灰色为封存。点击地标镜头飞过去，同时从右侧滑出**区域详情卡**——封面插画、页码、坐标、势力 / 气候 / 时长 / 状态、一句钩子，以及「启封剧本」入口。
- **四境索引**：左下角列表与地图地标双向悬停联动；卡片左右 `‹ ›` 可在四境之间翻页；点地图空白处 / 「退后」/ ESC 均可收起卡片。
- **移动端适配**：区域详情卡改为底部抽屉，索引隐藏，翻页按钮移至底部居中并处理了安全区。
- **无 WebGL 降级**：自动切回手绘 SVG 纸图，功能不丢。
- **剧情生图脚本**：`docs/剧情文本-锈轨黄昏.md`，按一夜时间线拆成 48 张画面，含美术基调、色板、通用提示词后缀、负面词和三批出图清单。
- **离线启动**：贴图内联为 base64，`file://` 直接可用，不受 CORS 限制；根目录 `打开游戏.bat` 双击即玩。
- **发布脚本**：`scripts/publish_github.py`，一条命令创建 / 更新公开仓库并发布版本公告；token 只从环境变量读取，不落盘。

### 更改

- **地图方位对齐**：四区按标注重新落位——南印洲西北、北陆高原东北、西陆平原中部、孤山西南，坐标文案同步更新。
- **默认机位重取景**：宽屏 / 中屏 / 竖屏三套相机参数，四区全部入画，复位视角不再跳位。
- **地形板边缘羽化**：四边渐隐溶入海面，海面配色取自贴图深海采样，去掉拉远后暴露的矩形切口。
- 灯光曝光、云量、雾距、比例尺与地标标签对比度整体微调。

### 修复

- 启动崩溃：`scr-scenario`（剧本详情页）被误删导致 `#sc-back` 取不到，已重建。
- `.map-index::before` 的 `content` 声明写坏，导致左下角索引失去暗底衬、压在亮地形上看不清。
- 区域卡 `overflow:hidden` 把伸出左侧的 `‹ ›` 翻页键整组裁掉。
- 卡片页码与区域行重叠、封面过暗、移动端底部按钮贴边被切。
- 地图 UV 方向的误判（用彩色调试贴图实测后回滚到原式）。

### 当前版本包含

标题页 / 序章、剧本详情页、5 个子地图、打字机正文与键盘 1-9 选项、体力 / 精神 / 物资 / 信用 / 隐性感染状态系统、道具与线索档案、3 个手动存档槽 + 自动存档。
《西陆平原 · 锈轨黄昏》全 5 幕 80 个事件节点、5 个主线结局 + 3 个死亡结局。

### 已知问题

- 四境中目前仅「西陆平原」剧本可进入，其余三处仍为封存状态。
- 3D 地形贴图为《明日之后》官方地图站的离线素材，仅用于原型演示；公开仓库请注意素材版权。
- 低端设备或无 WebGL 环境会降级为静态纸图，不含 3D 交互。
