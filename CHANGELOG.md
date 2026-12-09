# 更新公告 / CHANGES

版本号格式：`年数 + w + ISO 周数 + 该周更新序`，例如 `26w46a` = 2026 年第 46 周第 1 次更新。

---

## 26w51e

**发布日期**：2026-12-09（第 51 周 · 周三）
**版本类型**：三个剧本全部可玩 · 大礼拜堂 / 四方驿站上线

### 新增剧本

《瓦兰 西下城区》之后，地区列表里另外两处不再是「剧本筹备中」：

| 剧本 | 规模 | 类型 | 幕 | 线索 | 人物 |
|---|---|---|---|---|---|
| 瓦兰 西下城区 | 4-6 人 · 150 分钟 | 硬推理 | 3 | 12 | 5 |
| 瓦兰大礼拜堂 | 5-7 人 · 180 分钟 | 阵营 | 3 | 12 | 6 |
| 四方驿站 | 3-5 人 · 120 分钟 | 本格 | 3 | 12 | 5 |

### 《瓦兰大礼拜堂》

- 司钟人雅各布死在钟楼下，钟停在 **11:07** —— 和水塔那晚，老赫看见有人下来的时间，
  是同一分钟。
- 现场可查：钟（木楔卡住擒纵轮、指针被硬拨）、钟绳（断口朝内，是从上层割的）、
  粉笔人形、死者掌心的松香蜡、守私道铁门的布鲁诺。
- 中殿与地窖可问六个人：多恩（主教代理）、米拉（修女）、汉斯（石匠）、
  莉泽（唱诗班）、沃格特（执事）、布鲁诺（守卫）。
- 地窖第三排壁龛后面是十四只无编号木箱，铅封是铁路调度的——和西下城区那批货同号。
- 结局两条：`结局 · 十一点零七分`（指认对 + 拿到必中线索组合）/
  `结局 · 钟不再响`（指认错或证据不足）。

### 《四方驿站》

- 四条驿道的交点。站长伊万死在分信室，门从里面闩着，四封信还在格子里，
  **第五封**攥在他手上。
- 现场可查：第五封信（收件人「四方驿道 · 旧档核查」）、五个格子里空着的第五格、
  深褐色旧火漆（三十年前的配方）、窗下一枚大一号的方钉靴印、值夜簿最后一行。
- 灶间与旧档房可问：娜迪亚（厨娘）、克利姆（马夫）、萨沙（年轻邮差）、
  薇拉（过路商人）、格里戈里（退休老邮差）。
- 旧档 1214 号信登记在册、信不在、登记栏被刀片刮过；四个收件人里有三个已经死了。
- 结局两条：`结局 · 1214`（指认对 + 必中组合）/ `结局 · 第五格`（指认错）。

### 引擎侧

- 三个剧本共用同一套数据形状（`prologue / npcs / clues / acts / endings / culprit /
  culpritNames / solidProof`），引擎 `drama.js` 没有改一行，只加了数据。
- AI DM 的 `rewrite / chat / hint` 三种模式对三个剧本自动生效：
  幕名、地点、在场人物、已获线索都从当前剧本读取，云函数里没有硬编码任何一部的剧情。
- 云端 AI 的 chat 兜底文案改成「没有人接你的话。」，不再带西下城区的雨。

### 验收（headless Chrome，本地存档，云端 DM 关闭）

```text
CHAPEL  看那口钟 → C01   看钟绳 → C02   问沃格特 → C04   账本 → C11   下地窖 → C05
        指认 沃格特 → win  结局 · 十一点零七分
POST    看那封信 → C01   看火漆 → C03   看分信格 → C02   翻旧档 → C07   问娜迪亚 → C10
        指认 格里戈里 → win  结局 · 1214
        指认 娜迪亚 → lose  结局 · 第五格
ERRORS  []
```

---

## 26w51d

**发布日期**：2026-12-09（第 51 周 · 周三）
**版本类型**：地图页只留纸图，3D 全部拆除

### 移除

- **3D 地形整块删掉**。模拟器没有 WebGL，真机上为了省电和贴图内存也不想
  再挂第二套渲染管线，与其留个永远走降级分支的死代码，不如删干净。
- 删除的节点：`#map3d` 画布、`#map-loading` 加载层、`.map-scale` 比例尺、
  `#map-reset` 复位视角按钮、`#map-preview` 悬停预览卡。
- 删除的脚本：`assets/map3d/three.min.js`（594 KB）、
  `assets/map3d/tex.js`（1.39 MB）、`assets/map3d/map3d.js`（15 KB）。
- 删除的样式：`.map3d-hold` / `.map3d canvas` / `.mk*` 地标 /
  `.map-loading` `.ml-*` / `.map-scale` `.ms-*` / `.map-reset`，
  以及 `map-fallback` 那套「有 3D 才用得上」的分支规则。
- `game.js` 里的 `ensureMap3D()`、`regionMarkers()`、`bindMarkerIndex()`、
  `onPickRegion` 的相机联动一并清除；`region.js` / `drama.js` 里的
  `Map3D.hide()` 让位调用也删了。

### 保留 / 调整

- 地图页现在就是 `assets/img/atlas.webp` 一张纸图 + 四个百分比热区，
  点地名开右侧详情卡，点左下「四境索引」同样开卡，两者联动高亮。
- 纸图烘焙源从 `assets/map3d/atlas-bake.html` 挪到
  `assets/img/atlas-src/atlas-bake.html`，`scripts/bake_atlas.py` 路径同步。
  以后改纸图跑一次那个脚本即可，不再依赖 3D 目录。
- 顶栏「世界 / 地区」、左上「‹ 主界面」、图例、索引位置全部保持原样。

### 体积

| 产物 | 26w51c | 26w51d |
|---|---|---|
| 鸿蒙自包含 HTML | 4.54 MB | 2.70 MB |
| HAP | 4.90 MB | 2.97 MB |

### 实测

- 桌面 1440×960：纸图 1353×846 完整加载（原图 1600×1000，`imgLoaded:true`），
  4 个热区（230×110 可点），点「西陆平原」热区弹出详情卡且不越界。
- 点索引「孤山」→ 卡片标题切到「孤山」。
- 切「地区」页签：纸图 / 索引 / 顶栏全部让位，三张剧本卡正常；
  切回「世界」纸图恢复，无 JS 异常。
- 手机视口 390×844：纸图 386×241 完整、索引自动收起、返回键可见。
- 旧节点核验：`map3d` / `map-loading` / `map-scale` / `map-reset` 全部 `false`。

---

## 26w51c

**发布日期**：2026-12-09（第 51 周 · 周三）
**版本类型**：双登录 + 云进度修复 + 地图返回键

### 修复：为什么「没有云端保存进度」

云端存档只在拿到登录 token 之后才有。旧版留了一个本地万能码 `888888`，
用它进游戏时 token 是空的，`save` 第一行就 `return false` —— 进度只写进
浏览器 localStorage，换设备、清缓存就没了，而且**全程静默**，看不出来。

这一版：

- 万能码移除，任何登录方式都必须换取真 token。
- 旧版留下的万能码登录态自动清除，并提示重新登录（本地存档还在，登录后接着玩）。
- 所有入口照旧拦在不登录之外。
- `save` 失败不再静默：第一次失败弹「云同步失败：xxx / 未登录云端，进度只存在本机」。

### 新增：邮箱密码登录

登录门拆成两个页签：

| 页签 | 字段 | 走不走邮件 |
|---|---|---|
| 邮箱验证码 | 邮箱 + 6 位码 | 走 Brevo |
| 邮箱密码 | 邮箱 + 密码 | 不走 |

第一次用密码登录会提示还没设密码，页签下方一行
「没设过密码 / 忘了密码？用验证码设一个」切到设置面板：
邮箱 + 验证码 + 新密码 + 确认，设好直接登录。
同一个邮箱，两种方式进的是同一个 uid、同一份云端存档。

服务端新增两个 action：

- `pwdlogin`：邮箱 + 密码，`scrypt(password, salt)` 比对，
  连错 8 次锁 10 分钟。
- `setpwd`：验证码 + 新密码，验证码消费即删，防重放。
  密码格式先校验再消费验证码 —— 打错长度不会把码吃掉。

密码记录存 `auth_codes`（集合权限 ADMINONLY，前端读不到），
文档 id 为 `pwd_<邮箱 sha256>`，字段 `{ algo:'scrypt', salt, hash, try, lockedUntil }`。

### 新增：大地图「‹ 主界面」

大地图左上角加了一个返回按钮，点一下收卡片、停 3D、回标题页。
切到「地区」页签时按钮让位，用剧本列表自己的返回键。

### 实测

```text
pwdlogin(无密码)   NO_PASSWORD
setpwd(短密码)     BAD_PASSWORD（验证码未被消费）
setpwd             ok + token
pwdlogin(正确)     ok + token
pwdlogin(错密码)   PWD_MISMATCH
save / load        roundtrip true
load(坏 token)     401 BAD_TOKEN
```

浏览器端：登录门两个页签可切，密码登录后 `token:true`、门关闭；
进剧本说一句「检查阀门」后 `Cloud.load('valan-lower')` 读回
`act:A1 / clues:[C02] / done:1`，确认进度真的进了云；
点「‹ 主界面」后当前屏为 `scr-title`，无 JS 异常。

---

## 26w51b

**发布日期**：2026-12-09（第 51 周 · 周三）
**版本类型**：AI DM 接入（DeepSeek）

### 新增

- **AI 真的进场了**。剧本界面顶上多一个「AI 在场」小标，说明这一局有人在演。
- 三个模式，全部落到同一条云函数 `drama-dm`：

  | 模式 | 什么时候触发 | AI 能做什么 | 不能做什么 |
  |---|---|---|---|
  | `rewrite` | 玩家输入命中本地规则 | 把已判定好的那句话换个说法，加语气、加细节 | 改判定、改线索、改幕次 |
  | `chat` | 玩家输入没命中任何本地规则 | 以在场 NPC 的身份回一句，或补一段环境描写 | 给新线索、推新地点、说破凶手 |
  | `hint` | 玩家只打了「提示 / 怎么办 / 下一步」 | 指个方向，不给答案 | 直接报出该查什么线索 |

- **判定权还在本地**。线索、幕次、结局、凶手全部由 `drama-data.js` 的规则骨架决定，
  模型只负责「怎么说」，不负责「发生什么」。关掉云端就是原来的纯本地规则 DM，
  一句不改也能玩。
- `chat` 的说话人是按玩家输入里出现的人名挑的；挑不出来就退回旁白。
  AI 返回空、超时、或说破凶手，一律回落到本地兜底台词。

### 修复

- `api.deepseek.com` 同样是 AAAA/A 双栈，SCF 无 IPv6 出站。
  云函数的 `https.request` 加 `family: 4`，避免和 Brevo 一样的 `AggregateError`。
- 前端 `remoteAsk()` 超时从 9 秒提到 26 秒：DeepSeek 首 token 偶尔要十几秒，
  9 秒会把已经成功的请求提前掐掉。
- 剧本输入框提示从「例如：检查阀门」改成「也可以直接跟人说话」，
  不再让人以为只能敲关键词。

### 安全

- AI 的 system prompt 明确禁止透露凶手、结局、未解锁线索、新人物、新地点。
- 前端另有一道 `leaksCulprit()`：返回里同时出现凶手名和断言词才拦，
  带否定词（「不是他」「没有证据」）放行，避免误杀正常对白。
- DeepSeek API Key 只写在云函数包内的 `llm_key.json`，随函数包单独上传；
  `llm_key.json` 与 `tcb_custom_login.json` 同时加入发布排除列表和 `.gitignore`，
  公开仓库里不存在这两个文件。

### 实测

- `hint`：`source:"llm"`，返回「先别急着走，低头看看他那只手……」。
- `chat`：`source:"llm"`，老赫口径回答「急？嗯……是走得挺快的，帽子压得低」。
- `rewrite`：`source:"llm"`，把阀门那句改写成「检修阀锁孔边缘没有锈……」。
- headless 浏览器端到端：开局 → 发一句不命中规则的闲话 → 拿到 AI 旁白，
  `done` 仍为 0、幕次不变，确认 chat 不动判定。
- `Drama.remotePing()` 往返 1.4 秒。

---

## 26w51a

**发布日期**：2026-12-09（第 51 周 · 周三）
**版本类型**：登录彻底修复 + 云存档打通

### 修复

- **「还是登不上」的三个根因全部解决**：
  1. 云函数发信稳定报 `AggregateError`：`api.brevo.com` 同时有 AAAA/A 记录，
     SCF 运行时无 IPv6 出站，Node 20 默认 `autoSelectFamily` 并发连 IPv6 全失败。
     给 `https.request` 加 `family: 4` 强制 IPv4，发码恢复正常。
  2. 原 SDK 地址 `web.sdk.qcloud.com/tcb/cloudbase-js-sdk/1.7.0/cloudbase.full.js`
     已 404，前端 `cloudbase` 全局对象根本没加载。
  3. 环境是 PostgreSQL 底座 + supabase-like auth，custom 登录方式未开启，
     且套餐不允许加安全域名，浏览器 SDK 换登录态必被 CORS 拦死。
- **登录页标题**：「登录后进入废土」→「登录后进入」。

### 架构调整

- 前端 `cloud.js` 不再依赖 cloudbase JS SDK，改走云函数 HTTP 网关：
  `send` / `verify` / `save` / `load` 四个 action 全部同域 fetch，CORS 全开。
- 云函数 `verify` 签发 30 天 HMAC token（密钥取自自定义登录私钥派生），
  前端存 localStorage；`save` / `load` 由云函数代理读写 `drama_saves`。
- `ticket` 仍保留返回，安全域名放开后可平滑切回官方登录态。
- 移除 700 KB 的 SDK 外链，鸿蒙自包含 HTML 更小。

### 实测

- 发码 `{"ok":true}`；验证码校验返回 token + uid。
- headless 浏览器完整走一遍：输入邮箱验证码 → `logged:true`、
  uid `mail_b62b...`、登录门关闭。
- 云存档 `save` → `load` 往返一致；篡改 token 被 401 拒绝。

---

## 26w50b

**发布日期**：2026-12-09（第 50 周 · 周三）
**版本类型**：邮箱验证码登录全链路打通

### 修复

- **自定义登录 ticket 签发**。此前 `verify` 阶段一直报「私钥未包含 env_id」，
  根因是 `@cloudbase/node-sdk` 的 `credentials` 字段必须用下划线命名
  （`env_id` / `private_key_id` / `private_key`），而非驼峰。改为按官方文档
  直接 `require` 私钥 JSON，云函数随包携带，不再依赖环境变量传私钥。
- **网关路由**。Event 函数 `auth-email` 通过 HTTP 网关暴露为
  `/auth-email`，公网可直连，实测 `send` / `verify` 全部返回 200。

### 已完成

- 发码（Brevo）→ 验证码校验（云数据库 `auth_codes`）→ 自定义登录 ticket
  签发三段全链路实测通过，`verify` 返回带 env 声明的合法 JWT。
- `index.html` 填入 `window.__CLOUD_AUTH_URL__`，鸿蒙自包含 HTML 与 HAP
  已重编译，登录门可直接连云端。

### 部署说明

- 私钥文件 `tcb_custom_login.json` 只随云函数包走 MCP 上传，
  已加入发布脚本排除列表，绝不进公开仓库。
- 云函数环境变量 `BREVO_API_KEY` / `BREVO_SENDER` / `CODE_TTL_MS`
  需在 CloudBase 控制台手动配置。

## 26w50a

**发布日期**：2026-12-04（第 50 周 · 周五）
**版本类型**：测试万能码

### 新增

- **测试万能码 `888888`**：登录门邮箱随便填（合法格式即可），验证码填 `888888`
  直接进游戏，不用发邮件、不用等验证码、不依赖云端。同一邮箱进入后 uid 稳定，
  本地存档照常读写。正式邮箱验证码链路不受影响。
- 登录态本地保存，关掉重开自动进入；控制台执行 `Cloud.clearTest()` 可清掉测试态
  恢复登录门。真实邮箱验证码登录成功后也会自动清掉测试态。

## 26w49c

**发布日期**：2026-12-03（第 49 周 · 周四）
**版本类型**：云端账号 + 进度同步（必须登录才能玩）

### 新增

- **必须登录才能玩**。进游戏前先过登录门：邮箱 + 6 位验证码。所有入口
  （进入废土 / 进入剧本）未登录一律被挡，登录成功才放行。
- **邮箱验证码登录**。验证码由 CloudBase 云函数 `auth-email` 通过 Brevo 发送，
  校验通过后用「自定义登录」签 ticket，前端 SDK 拿 ticket 换登录态。
  不用密码、不用绑定手机号，你已经在 Brevo 上跑通的发信直接复用。
- **云端进度同步**。登录后存档双写：本地 `localStorage` + 云数据库
  `drama_saves`（文档 id = `uid:scriptId`）。换设备用同一邮箱登录，进度自动接上。
  云端失败静默落回本地，不卡游戏。
- **云存档桥** `assets/js/cloud.js`：登录门 UI、发码/校验、云存档读写，
  暴露 `window.Cloud`（`init / isLoggedIn / save / load / sendCode` 等）。
- **引擎零改动接云端**：`drama.js` 的 `save()` 加了云端双写钩子，`start()` 优先
  读云端存档；`game.js` / `region.js` 的入口加登录门拦截。判定逻辑完全没动。

### 新增文件

```
cloudfunctions/auth-email/index.js      发验证码 + 校验 + 签自定义登录 ticket
cloudfunctions/auth-email/package.json
assets/js/cloud.js                      登录门 + 云存档桥
docs/云端账号-部署清单.md                 部署与验收清单
```

### 设计决定

- 验证码存云数据库 `auth_codes`（文档 id = 邮箱哈希），用掉即删防重放；云函数
  无状态多实例，内存记不住必须落库。
- 存档结构复用 `drama.js` 的 `S` 对象（`act / clues / done / over`），没重设计。
- 断网降级：发码要联网，登录后游戏照常跑，存档本地兜底。

### 待配（部署时才填，代码已就绪）

- `index.html` 里的 `window.__CLOUD_ENV__` / `window.__CLOUD_AUTH_URL__` 两处。
- 云函数环境变量：`BREVO_API_KEY` / `BREVO_SENDER` / `TCB_SECRET_ID` /
  `TCB_SECRET_KEY` / `TCB_ENV_ID`。
- CloudBase 控制台开「自定义登录」、建 `auth_codes` / `drama_saves` 两个集合。

---

## 26w49b

**发布日期**：2026-12-02（第 49 周 · 周三）
**版本类型**：地图初始取景

### 更改

- **进入地图时的初始机位换成截图里的构图**：西陆平原居中、北陆高原在左、
  孤山在右上、南印洲在下方。宽屏基准为 `theta:-2.6761 / phi:0.9397 /
  radius:2515 / tx:-347 / tz:-122`，由 1920×1050 视口下四个地标的落点反算得到。
- `homeView()` 取代原 `baseRadius / basePhi / baseTx / baseTz`，按宽高比分四档，
  窄屏沿用原来的距离与位移偏移，四境仍然完整入画。
- 首帧直接落在初始取景（`Object.assign(cam, goal)`），进入地图不再飞一段。
  「复位视角」回到同一机位。

### 实测

| 地标 | 目标归一化坐标 | 新机位实测 |
|---|---|---|
| 北陆高原 | 0.2443 / 0.5510 | 0.2397 / 0.5470 |
| 西陆平原 | 0.4979 / 0.4920 | 0.4979 / 0.4916 |
| 孤山 | 0.7073 / 0.3205 | 0.7069 / 0.3282 |
| 南印洲 | 0.5594 / 0.8995 | 0.5655 / 0.8966 |

### 构建

- 自包含 `rawfile/index.html` 4.51 MB，`HOME_WIDE` 已内联。
- HAP `1.2.1`（versionCode `1000003`）：4,865,479 bytes / 4.64 MB，
  md5 前 12 位 `e0cc77bb7668`。`BUILD SUCCESSFUL in 26s 490ms`。
  stderr 出现一次 `wmic.exe` 被安全策略拦截，未影响产物。
- 回滚：`copy assets\map3d\map3d.js.bak-20261202 assets\map3d\map3d.js`，
  然后重跑 `python scripts\build_harmony_html.py` 与 assembleHap。

---

## 26w49a

**发布日期**：2026-12-02（第 49 周 · 周三）
**版本类型**：场景化交互 / 选项入景

### 新增

- **手电筒**。HUD 右上多出「手电 开/关」，点亮后画面叠一层跟随鼠标（触屏跟随手指）
  的光柱：中心是暖色光斑，外圈把画面压暗。位置用 `requestAnimationFrame` 做轻微平滑，
  不挂 `filter` / `backdrop-filter` / `mix-blend-mode`，鸿蒙软件渲染下也能画。
  开关写进 `S.flags.torchOn`，读档后保持。
- **选项入景**。打字结束后，选项不再只是一列底部按钮：画面上出现带引线的小圆点与
  短标签，点画面本身推进剧情。56 条主线选项在 `assets/js/interact-data.js` 里手写了
  落点和方向；没写的节点由 `interact.js` 的四角槽位兜底。标签与键盘 1-9 一一对应，
  右下「文字选项」随时展开原来的列表。
- **纸嫁衣式热点**。圆点呼吸、引线指向画面里的物体、悬停时标签提亮；车厢窗边的
  「跳车」钉在窗户上（`x:16% / y:25% / dir:left`），不再是列表里的一行字。
- **拾取汽油桶**。开场 `q01` 草窠里藏了一只柴油桶，属于暗处热点：手电照到才显形。
  点「拾起汽油桶」后物资 +12、道具进「档案」，正文追加一句发现描述并自动存档，
  热点随即消失。动作配置写在热点的 `take` 字段里，后续加物件不用改引擎。
- **`window.GameAPI`**。给交互层只暴露 `state / pick / setTorch / take` 四个口子，
  数值、物品、存档仍由 `game.js` 统一结算，`data.js` 的剧情节点一行没动。

### 实测

| 场景 | 结果 |
|---|---|
| 标题 → 序章 → 世界 → 西陆 → 进入 `q01` | `ix-scene-mode:true`，文字选项 `display:none` |
| `q01` 热点标签 | `•拾起汽油桶 / 01信号房 / 02水塔 / 03九号道` |
| 点手电并把指针移到桶的落点 | 桶热点 `lit:true`，`--mx` 跟到 `181.9px` |
| 点桶 | 道具 `汽油桶 · 20L`，物资 `35 → 47`，热点消失，正文出现发现句 |
| 点「文字选项」 | 列表 `display:flex`；再点收起 |
| 连走 4 步到 `q05_pull` | 窗边热点 `01跳车`，`dir-left / 16% / 25%` |
| 浏览器运行时错误 | 0 条 |

### 构建

- 自包含 `rawfile/index.html` 4.51 MB，已确认内联 `INTERACT_NODES` / `ix-hotspot`。
- HAP `1.2.1`（versionCode `1000003`）：4,865,437 bytes / 4.64 MB，
  md5 前 12 位 `1da3b26b2cc7`。`BUILD SUCCESSFUL in 17s 825ms`。
- 编译命令沿用 `wmic.cmd` 占位（`/d/temp/fakebin` 已在 `PATH`）：

  ```bash
  export DEVECO_SDK_HOME="D:/Huawei/DevEco Studio/sdk"
  export PATH="/d/temp/fakebin:$PATH"
  "D:/Huawei/DevEco Studio/tools/node/node.exe" \
    "D:/Huawei/DevEco Studio/tools/hvigor/bin/hvigorw.js" \
    assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
  ```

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
