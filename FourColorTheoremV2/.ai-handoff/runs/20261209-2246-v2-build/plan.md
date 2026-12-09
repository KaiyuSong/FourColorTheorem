# Four Color Theorem V2 — 架构与实施计划（plan.md）

- 作者：Claude（architect）　日期：2026-12-09　run：`20261209-2246-v2-build`
- 约束来源：`design-inputs.md`（3:0 结论 + 总控拍板的 P23/P36），本文不引入任何被否决项（无跳跃、无扣命退关、无四色开关砖、无像素风/复古模式、无 13 段关卡、无设施检修设定、无 Playwright 强制 e2e、巡逻者不因躲藏停下）。
- 所有路径均相对 `FourColorTheoremV2/`。**任何人不得修改 `../FourColorTheorem/`（V1，只读参考）**。代码与数据中禁止绝对路径。

---

## 0. 关键决策速览

| 项 | 决定 |
|---|---|
| 技术 | Canvas 2D + Web Audio，原生 ES Modules，零依赖，`node --test`，JSDoc 类型 |
| 逻辑分辨率 | **960×640**（30×20 格）。理由：20 行恰好铺满高度；40 宽关卡只需横向卷 320px，玩家能看到更多前方机关（无跳跃游戏，"看清再走"比卷屏刺激更重要）；3:2 在笔记本/显示器上留边小 |
| 格子 | TILE=32，标准关卡 40×20，终章允许 40–60 宽 × 20 高 |
| 步长 | 固定 60Hz（DT=1/60），core 内部以"帧"计时、以 px/s 给参数 |
| 主角 | **Nib（小笔尖）**——制图师最后一笔化成的墨线小人 |
| 敌人 | **擦除者 Eraser**：粉色橡皮身体 + 蓝色纸套的小机器 |
| 门 | **折痕 Fold**：站进去不属于任何区域 → 隐身 |
| 金币 | **色晶 Pigment**：未干的颜料滴；死亡会"洒掉"本次未入账的色晶 |
| 调色 | 苔绿 #6E9F5B / 霜蓝 #4F86B8 / 麦黄 #E0B13E / 赤陶 #D2603F，纸底 #F4ECDA，墨 #2B2A33 |
| 生命 | 10；死亡 -1；耗尽 → 本关重开、命回 10（P22） |
| 退关 | 掉出底部 → 上一关 `L` 点（第 1 关回本关 `S`），不扣命、保留本关未入账色晶（P11/P13） |
| 字体 | 仅系统字体栈；**不使用** V1 `Bold.ttf` |
| 空中水平速度 | **保留**：走出边缘时保留当前 vx，只受轻微空气阻力（120 px/s²），空中无输入控制。结果：普通步行跨不过"2 格宽、对岸低 1 格"的缺口，冰面全速可以（冰面滑跃，§2.3 表） |
| 手感宽容 | 梯子 ±10px 吸附 + 下落经过梯子时 5 帧抓梯缓冲；进折痕 6 帧输入缓冲 + 进门即刻清零水平速度（冰上急刹） |
| 研究采纳 | research.md 前 8 条：#1 #2 #5 #6 #7 #10 #13 #14 全部落入本计划（分别见 §2.3/§2.4、§3.3/§3.4、§5.6/§8、§3.4、§6.4/§6.5、§2.4/§3.3、§5.4/§6.5、§6.4） |

---

## 1. 目录结构与所有权

OWNER：`codex` / `claude` / `agy`（= Antigravity 产出内容、由总控写入文件）。**每个路径只有一个 owner，其他人只读**；需要改别人的文件 → 在 `.ai-handoff/runs/20261209-2246-v2-build/` 下写请求（`req-<from>-to-<owner>.md`），由 owner 修改。

```
FourColorTheoremV2/
├─ package.json                  codex   "type":"module"，零依赖，scripts 见 §1.1
├─ index.html                    claude  单 <canvas id="game">，<script type="module" src="src/game/main.js">
├─ src/
│  ├─ core/                      codex   纯逻辑，零 DOM/零 window/零 Math.random
│  │  ├─ index.js                        barrel：重新导出下列公开 API
│  │  ├─ constants.js                    TILE、FPS、物理常数（§2.3）
│  │  ├─ rng.js                          mulberry32(seed)（目前仅备用）
│  │  ├─ level-parse.js                  parseLevel(def) → LevelData
│  │  ├─ collide.js                      AABB × 瓦片、支撑判定、梯子判定
│  │  ├─ player.js                       移动/爬梯/下落/门
│  │  ├─ robots.js                       擦除者巡逻
│  │  ├─ hazards.js                      风、火相位
│  │  ├─ game.js                         createGame/step/advanceLevel/...
│  │  └─ replay.js                       encode/decode/runReplay
│  ├─ levels/                    agy     关卡内容
│  │  ├─ index.js                        export default [level1, ..., level5]
│  │  └─ level1.js … level5.js
│  ├─ game/                      claude  浏览器胶水
│  │  ├─ main.js                         启动、场景管理入口、固定步长循环
│  │  ├─ input.js                        键盘 → InputState；系统键（Esc/P/R/M/C）
│  │  ├─ save.js                         localStorage（版本化）
│  │  └─ dev.js                          ?debug=1 / ?replay=levelN / ?record=1
│  ├─ render/                    claude  palette.js paper.js ink.js tiles.js sprites.js
│  │                                     particles.js camera.js fx.js renderer.js
│  ├─ ui/                        claude  scenes.js widgets.js title.js story.js levelSelect.js
│  │                                     hud.js pause.js results.js gameOver.js ending.js
│  ├─ audio/                     claude  audio.js synth.js music.js sfx.js
│  └─ story/script.js            claude  §7.1、§7.3–7.5 文案（关名/笔记不在此，见 §7.2）
├─ scripts/                      codex
│  ├─ serve.mjs                          node:http 静态服务（默认根目录，端口 5173，参数 [dir] [--port N]）
│  ├─ build.mjs                          生成 dist/
│  ├─ lint-levels.mjs                    关卡静态检查（§3.4）
│  └─ replay.mjs                         CLI：node scripts/replay.mjs tests/replays/level3.json [--trace]
├─ tests/                        codex
│  ├─ fixtures/*.js                      单测用迷你关卡（不依赖 src/levels）
│  ├─ *.test.mjs
│  └─ replays/level{1..5}.json, level{1..5}-nocoin.json
└─ .ai-handoff/                  总控（本文件所在处）
```

### 1.1 package.json scripts（codex）
```json
{
  "start":    "node scripts/serve.mjs . --port 5173",
  "preview":  "node scripts/serve.mjs dist --port 5174",
  "test":     "node --test \"tests/**/*.test.mjs\"",
  "coverage": "node --test --experimental-test-coverage --test-coverage-include=\"src/core/**\" --test-coverage-lines=80 --test-coverage-functions=80 --test-coverage-branches=70 \"tests/**/*.test.mjs\"",
  "lint":     "node scripts/lint-levels.mjs",
  "build":    "node scripts/lint-levels.mjs && node scripts/build.mjs"
}
```
- `serve.mjs`：正确 MIME（.js→`text/javascript`，.json，.html，.svg，.ico），禁止 `..` 目录穿越，`/` → index.html，打印 URL。仅 127.0.0.1。
- `build.mjs`：清空并重建 `dist/`；复制 `index.html` 和 `src/**`（排除 `src/game/dev.js` 外的任何内容都不排除；dev.js 保留但 `?replay` 在 dist 下因缺 tests/ 而优雅降级）；扫描所有 `import ... from '...'` 相对路径并校验目标存在，否则退出码 1；写 `dist/build-info.json`（文件数、时间戳）。不做压缩/打包。

---

## 2. 核心模拟契约（owner: codex）

### 2.1 公开 API（`src/core/index.js`）

```js
/** @param {LevelDef[]} levelDefs  @param {GameOptions} [opts] @returns {GameState} */
export function createGame(levelDefs, opts) {}
/** 推进 1 帧（1/60s），原地修改并返回 state。只向 state.events **追加**，从不清空。
 *  phase 为 'levelComplete'|'gameOver'|'victory' 时只推进 frame（并记录 prevInput）。 */
export function step(state, input) {}
/** 返回已累积事件并清空 state.events（唯一的清空点）。胶水在每次 step 后调用。 */
export function drainEvents(state) {}             // → GameEvent[]
export function advanceLevel(state) {}            // levelComplete 后调用：进入下一关或 victory
export function restartLevel(state) {}            // R 键：回本关 S，不扣命；清 pending、checkpoint、stats；quickReturn=false
export function gotoLevel(state, index, entry='select') {} // 选关/调试；entry:'select'|'fall'；quickReturn=false（'fall' 由掉底内部调用时除外）
export function continueAfterGameOver(state) {}   // lives=LIVES_START，然后同 restartLevel
export function debugSkip(state) {}               // 仅 state.debug===true 时等同"立即触旗"，否则 no-op
export function getProgress(state) {}             // → Progress（存档用，纯 JSON）
export function parseLevel(def) {}                // → LevelData（lint 与测试也用）
export function createReplayDriver(replay) {}     // → ReplayDriver（§4.1，逐帧；runReplay 与浏览器 ?replay 共用）
export function runReplay(levelDefs, replay, opts) {} // → ReplayResult（内部 = createGame + createReplayDriver 循环）
export { TILE, FPS, DT, PHYS, TILE_KIND, COLOR_KEYS, WIND_DEFAULTS, FIRE_DEFAULTS } from './constants.js';
```

```js
// constants.js（数值固定，渲染层直接 import 使用）
export const TILE = 32, FPS = 60, DT = 1 / 60;
export const TILE_KIND = Object.freeze({ EMPTY: 0, GROUND: 1, ICE: 2, LADDER: 3, DOOR: 4, FLAG: 5 });
export const COLOR_KEYS = Object.freeze(['level', 'moss', 'frost', 'wheat', 'ember']); // LevelData.color 的值即此数组下标：0=本关色(#)，1..4=字符 '1'..'4'
export const WIND_DEFAULTS = Object.freeze({ period: 150, warnFrames: 36, gustFrames: 36, push: 210, dir: 1, offset: 0 });
export const FIRE_DEFAULTS = Object.freeze({ period: 200, onFrames: 100, warnFrames: 36, offsetB: 100 });
```

```js
/** @typedef {{debug?:boolean, startLevel?:number, progress?:Progress, seed?:number}} GameOptions */
/** @typedef {{left:boolean,right:boolean,up:boolean,down:boolean,action:boolean}} InputState
 *  全部为"按住"状态；core 自己用 state.prevInput 求 action 的上升沿。左右同按 = 不动。 */
/** @typedef {Object} Progress   —— 全部 0-based
 * @property {number} unlocked   已通关的关卡数，初始 0。关卡 i 可玩 ⇔ i <= min(unlocked, levels.length-1)；关卡 i 已着色 ⇔ i < unlocked。通完最后一关 = levels.length。
 * @property {string[]} banked   已入账色晶 ID
 * @property {number[]} bonusGiven 已发放全收集奖励的关卡下标（持久化，刷新后不再重复 +1 命）
 * @property {Object<string,{frames:number,deaths:number,coins:number}>} best  键为 0-based 关卡下标字符串；
 *           三项**各自独立取优**（frames、deaths 取最小，coins 取最大）；quick 通关不写入
 */
/** createGame 读取 opts.progress：banked→state.banked；bonusGiven→state.bonusGiven；
 *  另外若某关全部色晶 ID 已在 banked 中，也预置 bonusGiven（兼容旧存档）。 */
```

### 2.2 GameState 与 LevelData（渲染/音频只读）

```js
/** @typedef {Object} LevelData
 * @property {LevelDef} def             原始定义（name/note/colorKey/... 唯一数据源）
 * @property {number} width, height     格数；pxW=width*32, pxH=height*32
 * @property {Uint8Array} kind          长度 width*height，下标 ty*width+tx，值 ∈ TILE_KIND
 * @property {Uint8Array} color         同上，值为 COLOR_KEYS 下标（仅 GROUND 有意义）
 * @property {Uint8Array} ladderTop     1 = 该格为某梯子列连续段最上一格
 * @property {{tx:number,ty:number}} start
 * @property {{tx:number,ty:number}|null} landing, checkpoint
 * @property {{tx:number,ty:number}[]} flags
 * @property {{robots:{tx,ty}[], coins:{tx,ty}[], fires:{tx,ty,group:'A'|'B'}[], doors:{tx,ty}[]}} spawns  均为行优先顺序
 * @property {{period,warnFrames,gustFrames,push,dir,offset}|null} wind   已与默认值合并
 * @property {{period,onFrames,warnFrames,offsetB}|null} fire
 * 实体格（S L K R c F f D |）在 kind 中均为 EMPTY；D 为 DOOR，> 为 FLAG。 */

/** @typedef {Object} GameState
 * @property {number} frame              全局帧计数
 * @property {'playing'|'dying'|'transition'|'levelComplete'|'gameOver'|'victory'} phase
 * @property {number} phaseT             当前 phase 已持续帧数
 * @property {number} hitstop            死亡后前 6 帧为 6..1，其余 0（纯渲染提示：白闪/震屏）
 * @property {boolean} debug
 * @property {number} levelIndex         0-based
 * @property {LevelData} level
 * @property {number} lives              0..LIVES_MAX
 * @property {Player} player
 * @property {Robot[]} robots
 * @property {Coin[]} coins
 * @property {Fire[]} fires
 * @property {Door[]} doors
 * @property {number} phaseClock         机关相位时钟（见 §2.3）
 * @property {{phase:'calm'|'warn'|'gust', t:number, progress:number, dir:1|-1}|null} wind   无风关为 null
 * @property {{A:FirePhase|null, B:FirePhase|null}|null} fire   无火关为 null；某组没有任何火格时该组为 null
 * @property {Object<number,{x:number,y:number}>} checkpoints  每关已激活检查点（脚底中心像素），restartLevel 清除本关项
 * @property {{frames:number, deaths:number, coinsCollected:number, coinsTotal:number}} stats 本关统计
 * @property {Set<string>} banked
 * @property {Object<number,string[]>} pending  各关未入账色晶 ID（掉底退关时保留）
 * @property {Set<number>} bonusGiven
 * @property {number} unlocked          同 Progress.unlocked（0-based 已通关数）
 * @property {Object<string,{frames,deaths,coins}>} best   同 Progress.best；getProgress 由 banked/bonusGiven/unlocked/best 组装
 * @property {boolean} quickReturn       true ⇔ 当前关是因从更高关（from>to）掉落而进入；详见 §2.4
 * @property {{kind:'fall', from:number, to:number, t:number, dur:number}|null} transition
 * @property {GameEvent[]} events
 * @property {InputState} prevInput
 */
/** @typedef {{phase:'off'|'warn'|'on', t:number, progress:number}} FirePhase  t=段内帧，progress∈[0,1] 为当前段进度 */

/** @typedef {Object} Player
 * @property {number} x,y          hitbox 左上角像素；w=16,h=28
 * @property {number} prevX,prevY  上一帧位置（渲染插值）
 * @property {number} vx,vy        px/s
 * @property {1|-1} facing
 * @property {'idle'|'walk'|'slide'|'climb'|'fall'|'doorIn'|'hidden'|'doorOut'|'dying'} anim
 *   slide ⇔ onIce && |vx|>20 && (无水平输入 || 输入与 vx 反向)；冰上顺向按键为 walk
 * @property {number} animT        当前 anim 已持续帧数
 * @property {boolean} grounded, climbing, onIce
 * @property {boolean} hidden      doorIn/hidden/doorOut 期间为 true
 * @property {number} invuln       剩余无敌帧（重生 60 帧）
 * @property {number} walkDist     累计行走距离 px（步伐动画、footstep）
 * @property {number} climbDist    累计攀爬距离 px（攀爬动画、climbStep）
 * @property {number} grabBuffer, doorBuffer  剩余缓冲帧
 */
/** @typedef {{id:string, x:number,y:number, prevX:number,prevY:number, w:22,h:24, dir:1|-1,
 *   minX:number,maxX:number, spawnX:number, state:'walk'|'warn', t:number}} Robot
 *   warn 持续 ROBOT_WARN 帧，结束那一帧 dir 取反、state='walk' 并发 robotTurn */
/** @typedef {{id:string, tx:number,ty:number, x:number,y:number, collected:boolean, banked:boolean}} Coin
 *  x,y = 色晶所在格的**中心像素**（tx*32+16, ty*32+16）。banked=已入账（虚线空壳，不可拾取）；collected=本次已拾取未入账 */
/** @typedef {{id:string, tx:number,ty:number, group:'A'|'B'}} Fire */
/** @typedef {{id:string, tx:number,ty:number, occupied:boolean}} Door   occupied ⇔ 玩家处于 doorIn/hidden/doorOut 且在此门 */
```
ID 规则（稳定、确定）：行优先扫描序号。`r0,r1…`（擦除者）、`d0…`（折痕）、`f0…`（火，A/B 统一编号）；色晶 `L{levelNumber}:c{tx},{ty}`（levelNumber 1-based，仅 ID 中使用），全局唯一。

### 2.3 物理常数（`constants.js` 导出 `PHYS`；Antigravity 可在 `tuning.md` 提调参请求，由 codex 落地）

| 常数 | 值 | 说明 |
|---|---|---|
| `WALK_MAX` | 168 px/s | 5.25 格/s |
| `WALK_ACCEL` | 2100 px/s² | 0.08s 到满速（P16） |
| `WALK_FRICTION` | 3000 px/s² | 松手 ~0.056s 停下 |
| `ICE_MAX` | 336 px/s | 2×（P17） |
| `ICE_ACCEL` | 840 px/s² | 0.4s 到满速 |
| `ICE_FRICTION` | 480 px/s² | 满速松手滑行 ≈117px ≈ 3.7 格 |
| `ICE_TURN` | 960 px/s² | 冰上反向输入时的减速度 |
| `CLIMB_SPEED` | 120 px/s | |
| `GRAVITY` | 1800 px/s² | |
| `FALL_MAX` | 540 px/s | 无摔伤 |
| `AIR_DRAG` | 120 px/s² | 空中 vx 向 0 衰减；空中无输入加速 |
| `LADDER_SNAP` | 10 px | 玩家中心与梯子列中心距离 ≤10 才能上/下梯；开始爬时 x 吸附到列中心 |
| `GRAB_BUFFER` | 5 帧 | 下落中，若 up/down 在最近 5 帧内被按住过，且玩家经过梯格（中心距 ≤LADDER_SNAP）→ 立即抓梯（vy=vx=0） |
| `DOOR_SNAP` | 12 px | 同上，用于进门 |
| `DOOR_BUFFER` | 6 帧 | action 上升沿后 6 帧内，一旦满足进门条件即进门（冰上高速时窗口只有 ~4 帧，故需缓冲） |
| `DOOR_TRANS` | 12 帧 | 0.2s 进/出过渡（P15） |
| `ROBOT_SPEED` | 64 px/s | 关卡可覆盖 `robotSpeed` |
| `ROBOT_WARN` | 18 帧 | 0.3s 停顿+闪烁后掉头（P21） |
| `HITSTOP` | 6 帧 | 死亡顿帧 |
| `DYING` | 45 帧 | 死亡总时长（**含**前 6 帧 HITSTOP），之后重生 |
| `RESPAWN_INVULN` | 60 帧 | 1s（P23） |
| `FALL_TRANS` | 40 帧 | 掉底退关转场 |
| `LIVES_START` / `LIVES_MAX` | 10 / 99 | |

风（关卡 `wind` 参数，默认 `WIND_DEFAULTS`）：`{period:150, warnFrames:36, gustFrames:36, push:210, dir:1, offset:0}`；mechanics 含 'wind' 而 `wind` 为 null/缺省 → 全用默认，部分缺省字段 → 逐字段取默认。帧 `t=(phaseClock+offset)%period`：`t < period-warn-gust` → calm；之后 36 帧 warn（0.6s）；最后 36 帧 gust。gust 期间每帧对玩家额外位移 `push*dir*DT`（"外力位移"，不改 vx，碰墙则被墙挡住）。**免疫**：hidden、climbing（抓住标尺）。擦除者不受风。≈ 每次阵风推 126px ≈ 4 格；逆风行走净速 168-210<0 → 逆风仍会被缓慢推回，必须躲。

火（关卡 `fire` 参数，默认 `FIRE_DEFAULTS`）：`{period:200, onFrames:100, warnFrames:36, offsetB:100}`；关卡含 `F/f` 而 `fire` 为 null/缺省 → 用默认。组 A：`t=phaseClock%period`；`t < period-onFrames-warnFrames` off，接着 36 帧 warn（0.6s，P20），最后 100 帧 on。组 B 同公式但 `t=(phaseClock+offsetB)%period`。只有 on 时致命。火 hitbox：瓦片内缩左右 6px、上 10px。

**跨缺口（"滑跃"）参考表**——按 60Hz 离散积分实算（每帧先 `vy=min(vy+G·DT,FALL_MAX); y+=vy·DT`，再 `vx=max(vx-AIR_DRAG·DT,0); x+=(vx+风)·DT`），codex 的 `movement.test.mjs` 必须用引擎复现 ✓/✗ 结论。设缺口宽 g 格、对岸低 d 格；玩家宽 16，离开支撑时左缘约在崖边，脚底下落到对岸顶面前需水平移动 > g·32−16 px，否则撞对岸侧壁滑入缺口。表中数字 = 脚底下落 d·32px 时的水平位移。
| 情形 | 离地 vx (+风) | d=1（11 帧） | d=2（16 帧） | g=2 需>48 | g=3 需>80 |
|---|---|---|---|---|---|
| 普通步行 | 168 | 28.6 | 40.3 | ✗ (d=1,2) | ✗ |
| 冰面满速 | 336 | 59.4 | 85.1 | ✓ d=1（余量 11） | d=2 仅余 5px → **不可作为设计路线** |
| 步行 + 顺风阵风 | 168+210 | 67.1 | 96.3 | ✓ d=1 | ✓ d=2（余量 16）；d=1 ✗ |
| 冰面 + 顺风阵风 | 336+210 | 97.9 | 141.1 | ✓ | ✓ |
设计规则：**刻意设计的滑跃/飞渡必须有 ≥8px 余量**——即"冰面滑跃 = g2·d1"，"顺风飞渡 = g3·d2"（或 g2·d1）。冰面滑跃前需 ≥4 格纯冰助跑（0→336 需 0.4s、约 67px≈2.1 格，留足余量）。推论：①同高缺口（d=0）一律掉入（与 V1 一致）；②**阵风中步行会被意外送过 g2·d1 缺口**——风关主路线上避免出现 g2·d1 / g3·d2 的缺口（除非刻意利用）；③所有滑跃/飞渡只能是支线，主路线须有不依赖它的绕行（P36，lint BFS 不建模滑跃，天然保证）。

相位时钟 `phaseClock`：只在 phase='playing' 时每帧 +1；在 levelStart（任何 entry）、重生、restartLevel 时归零（P23"重生时复位机关相位"），故每次出生都从 calm/off 开始。

### 2.4 规则细则

**支撑与下落**：脚下 1px 处与 SOLID（`#`,`1-4`,`~`）相交，或与"梯顶"相交（ladderTop 格的上沿视为单向平台，玩家未按 down 时可站立）即 grounded。否则 vy += GRAVITY·DT（上限 FALL_MAX）。落地发 `land`（仅当落地前 vy≥240）。左右地图边缘为墙，顶部钳制。
**横向**：AABB 逐轴分离解算，先 x 后 y。站在冰上（脚下任一点为 `~`）用冰参数，`onIce=true`；冰带中嵌入的 `#` 原纸格是"摩擦垫"——脚下两点都不是 `~` 时即恢复普通参数（WALK_FRICTION 让你在 ~2 格内停下）。**空中保留离地时的 vx**，仅以 AIR_DRAG 衰减，左右输入在空中无效；落地后按地面参数继续（冰上落地保留速度继续滑）。
**梯子**：`H` 不是实体。条件 `|cx - ladderCx| ≤ LADDER_SNAP` 且（身体与 `H` 重叠且按 up）或（脚下是梯顶且按 down）或（空中、身体与 `H` 重叠且 grabBuffer>0）→ climbing，vx=vy=0，x 吸附，发 `climbStart`。grabBuffer：按住 up 或 down 的帧设为 GRAB_BUFFER(5)，否则每帧 −1。爬梯时无重力；up/down 以 CLIMB_SPEED 移动，climbDist 累加，每跨过 24px 发一次 `climbStep`；按左/右离开梯子（若脚下悬空则下落），**但若此时脚底在梯顶上沿以下 ≤6px，先吸附站上梯顶再行走**（防误坠，P2）。向上爬到梯顶：脚底与梯顶上沿对齐时自动转为站立。向下爬到底接触 SOLID → 站立。离梯发 `climbEnd`。爬梯中不可进门。
**折痕（门）**：action 上升沿时 doorBuffer=DOOR_BUFFER(6)，每帧 −1。grounded、非爬梯、`|cx - doorCx| ≤ DOOR_SNAP`、doorBuffer>0 → `doorIn`（12 帧，**vx 立即清零**——冰上"钻折痕急刹"，x 吸附门中心，hidden=true，发 `doorEnter`，doorBuffer 清零）→ `hidden`（无限期，不能移动，只响应 action 上升沿）→ `doorOut`（12 帧，仍 hidden，起始帧发 `doorExit`）→ idle，hidden=false。doorIn/doorOut 期间 action 被忽略（防抖）。**hidden 时免疫擦除者、风、火**；lint 保证 `D` 与 `F/f` 既不同格也不水平相邻，所以"躲在折痕里不会被烧、出来第一步也不会踩火"在空间上天然成立——折痕是边界线，不属于任何区域，也就没有任何区域的火。擦除者照常巡逻穿过门格（P14）。
**擦除者**：出生在 `R`，在 `[minX,maxX]` 内往返。范围 = 从 `R` 向两侧延伸的最长"可走地面"段：遇到墙(SOLID 挡身)、悬崖(脚下非 SOLID/梯顶)、`|` 标记、地图边缘即止。初始 dir=+1（若右侧无空间则 −1）。到端点 → state='warn' ROBOT_WARN 帧（停住；进入时发 `robotTurnWarn`）→ 结束帧掉头、state='walk'（发 `robotTurn`）。擦除者不爬梯、不下落、不受风。碰撞：玩家 hitbox 内缩为 12×24（底对齐、水平居中）与擦除者 22×24 相交、玩家非 hidden、invuln=0 → 死亡。
**色晶**：玩家 hitbox 与色晶中心 20×20 区域相交且非 banked、非 collected → collected=true，ID 加入 `pending[level]`，发 `coin`。**入账**（加入 `banked`）时机：触旗（levelComplete）或触碰检查点 `K`。死亡/重开/命耗尽 → 本关 pending 清空，这些色晶重新出现（"颜料未干，跌倒就洒了"——保留 V1"死亡清空本关金币"的风险感）。**掉底退关**：pending 保留（P13），回到该关时仍显示为已拾取。入账后若本关全部色晶 banked 且 `!bonusGiven.has(i)` → `lives = Math.min(LIVES_MAX, lives+1)`，bonusGiven.add(i)，发 `allCoins` 与 `extraLife`（每关仅一次，跨存档，P24/P25）。stats.coinsCollected = 本关 banked+pending 数；stats.coinsTotal = 本关色晶数。
**死亡**：在死亡帧发 `death{cause}`，lives-=1，stats.deaths++，phase='dying'，**DYING=45 帧总长，含前 6 帧 hitstop**（hitstop 只是渲染提示）。dying 期间整个世界（擦除者、相位时钟）冻结。45 帧后：若 lives>0 → 重生在 `checkpoints[levelIndex]` 或 `S`，擦除者回出生点（dir 复位）、phaseClock=0、invuln=60、本关 pending 清空，发 `respawn`（**不发** levelStart，不弹标题卡），phase='playing'；quickReturn 保持不变。若 lives==0 → phase='gameOver'，发 `gameOver`；胶水显示画面后调用 `continueAfterGameOver`。
**统计**：stats.frames 只在 phase='playing' 时 +1。restartLevel / continueAfterGameOver / 关卡下标发生变化（掉底到上一关、advanceLevel、gotoLevel）时 stats 重置为 `{frames:0,deaths:0,coinsCollected:本关banked+pending数,coinsTotal}`（"本次尝试"统计）；第 1 关掉回自身与死亡重生不重置。
**掉底**：玩家顶边 y > height·32 → 发 `fall{from,to}`。levelIndex>0：to=levelIndex−1，`quickReturn=true`，玩家出现在上一关 `L` 格（站立）。levelIndex===0：to=0，`quickReturn` **不变**（从未掉落时为 false，所以首次通关第 1 关一定显示结算），玩家回到本关 `S`，pending 同样保留（与 P13 一致），stats 不重置。phase='transition'，transition={kind:'fall',from,to,t,dur:FALL_TRANS}，世界冻结 40 帧，然后发 `levelStart{entry:'fall'}`。不扣命。上一关已 banked 色晶仍为空壳。
**旗帜**：玩家 hitbox 与任一 `>` 格相交 → pending 入账（并做全收集判定），发 `levelComplete{levelIndex,stats,quick:state.quickReturn}`，phase='levelComplete'（世界冻结）。quick=true：胶水只播 0.6s 简短晕染、不显示结算便签、不写 best，直接 `advanceLevel`。`advanceLevel`：若 levelIndex 是最后一关 → phase='victory'，发 `victory`；否则 levelIndex+1，quickReturn=false，玩家出现在该关 `checkpoints[i]`（若有，快速返场时尤其有用）否则 `S`，发 `levelStart{entry:'start'}`。非 quick 时 `progress.unlocked = max(unlocked, levelIndex+1)`（levelIndex 为刚完成关）。quick 时 unlocked 不变（该关此前必已完成）。
**检查点 `K`**（可选，P23）：只放在回放显示重跑成本高的关卡；触碰即设 `checkpoints[levelIndex]`、入账 pending、发 `checkpoint`（每关每次尝试只发一次）。lint 校验其安全（§3.4）。
**事件发射规则**：风/火相位事件仅在该关有对应机制时发；某火组没有火格时不发该组事件。所有相位事件在进入新段的那一帧发；`gustEnding`/`fireEnding` 在段结束前第 12 帧发。
**确定性**：core 不得使用 `Math.random`、`Date`、`performance`；同输入序列 → 同状态（测试断言）。浮点运算顺序固定即可。

### 2.5 事件（`state.events`；step 只追加，胶水每次 step 后 `drainEvents`）

```
levelStart {levelIndex, entry:'start'|'fall'|'restart'|'select'}   respawn 不发此事件
footstep {surface:'ground'|'ice'}       walkDist 每跨过 40px 一次
land {speed}                             落地前 vy≥240 时才发
climbStart / climbEnd
climbStep                                climbDist 每跨过 24px 一次
doorEnter {doorId} / doorExit {doorId}
coin {id, x, y, count, total}            x,y 为色晶中心像素；count=stats.coinsCollected
allCoins {levelIndex} / extraLife {lives}
checkpoint {x,y}
robotTurnWarn {id} / robotTurn {id}
windWarn / gust / windCalm               进入该段的那一帧各发一次
gustEnding                               gust 结束前 12 帧（0.2s 收尾提示）
fireWarn {group} / fireOn {group} / fireOff {group}    group:'A'|'B'，仅该组存在火格时
fireEnding {group}                       on 结束前 12 帧
death {cause:'robot'|'fire', x, y}
respawn {x, y}
fall {from, to}
levelComplete {levelIndex, stats, quick}
gameOver / victory
```

---

## 3. 关卡数据格式（内容 owner: agy；格式/解析 owner: codex）

### 3.1 文件形态（`src/levels/levelN.js`）
```js
export default {
  id: 'mossland',            // 唯一 slug
  name: '青苔原', nameEn: 'Mossland',
  colorKey: 'moss',          // 'moss'|'frost'|'wheat'|'ember'|'all'（终章）
  mechanics: [],             // [] | ['ice'] | ['wind'] | ['fire'] | ['ice','wind','fire']
  note: '先学会走路：标尺、折痕，和擦除者的脚步。',   // 标题卡笔记 ≤25 字，文本照抄 §7.2
  noteEn: 'Learn to walk: rulers, folds, and the Erasers\' steps.',
  // name/nameEn/note/noteEn 的**唯一数据源**就是本文件；UI（标题卡、选关、结算）一律从 state.level.def 或 levels 数组读取，src/story/script.js 不重复存放。
  wind: null,                // 或 {period,...}；mechanics 含 'wind' 时 null/缺省字段 → WIND_DEFAULTS；不含 'wind' 却非 null → lint 错误
  fire: null,                // 或 {period,...}；含 F/f 时 null/缺省字段 → FIRE_DEFAULTS；无 F/f 却非 null → lint 错误
  robotSpeed: 64,            // 可选
  rows: [ /* 20 条等长字符串 */ ],
};
```

### 3.2 字符图例
| 字符 | 含义 | 规则 |
|---|---|---|
| `.` | 空 | |
| `#` | 本关颜色地面（SOLID） | 终章中 `#` = 墨色中性地面 |
| `1` `2` `3` `4` | 指定区域色地面（苔绿/霜蓝/麦黄/赤陶），SOLID | 终章与装饰用 |
| `~` | 冰（SOLID，滑） | |
| `H` | 标尺梯 | 列内连续段的最上一格为"梯顶"平台 |
| `D` | 折痕（门） | 下方须 SOLID；左右相邻格不得为 `F/f` |
| `R` | 擦除者出生点 | 下方须 SOLID |
| `\|` | 擦除者巡逻止点（玩家不可见、不碰撞） | |
| `c` | 色晶 | 可悬空（空中色晶用于滑跃/飞渡支线）；**不得位于单行必经通道或梯口**（见 §3.3） |
| `F` / `f` | 火（A 组 / B 组相位） | 下方须 SOLID；不得与 `D` 水平相邻 |
| `S` | 起点（恰好 1 个） | 下方 SOLID 或梯顶 |
| `L` | 掉落落点（1–4 关恰好 1 个；终章可无） | 同上 |
| `K` | 检查点（可选，≤1） | 同上 |
| `>` | 测绘标/旗（≥1，连通成竖条） | |

每格只有一个字符，故实体格下方的地形由图例本身决定（实体格自身为 EMPTY，D 为 DOOR，> 为 FLAG）。解析结果 `LevelData` 的完整类型见 §2.2。

### 3.3 五关意图（采纳 research.md 的节拍草图；Antigravity 据此起草地图，V1 布局见附录 A 可作素材）

坐标 `(x,y)` = (列,行)，0-based，y=19 为最底行。每关遵循"起—承—转—合"。通用规则：
- 第 0 行留空给 HUD；起点与旗可在任意位置（旗为 ≥1 格的竖条，所在格须可站立到达）。每关色晶 6–10 枚，放在支线上。
- **色晶绝不堵路**（无跳跃 → 无法跳过色晶）：所有色晶（含第 1 关引导色晶）只能放在可绕行的侧台、盲端、分叉或空中，不得放在单行走廊、单格通道或梯口上。lint 的"色晶当墙"BFS 会把违规判为错误。
- **落点 `L` 放在本关旗附近的宽敞高台**（research #2）：从下一关掉下来的玩家 3–5 秒内能重新摸到旗、快速返场（lint 检查 `L→>` 距离）。`L` 附近可放 1 枚"顺手"色晶，但它**必须在本关正常游玩时也可达**（lint：从 `S` 可达）。
- **底部缺口**：1–4 关各至少 1 处，放在中后段且不在主路线必经格上；第 1 关的缺口只回本关起点（教学"掉下去不扣命"）。
- **双轨分叉**（research #4）：每关中段一处显眼分叉——安全线（梯子+折痕，零色晶，满足 P36）vs 贪心线（滑跃/顺风/抢火窗，串 2–3 枚色晶）。
- **非对称折痕**（research #3）：巡逻走廊中的 `D` 与两端折返点距离不相等（如 4 格 vs 9 格），制造可计算的时机谜题。
- **梯口缓冲**：梯子上下端 ≥2 格无火无巡逻安全格（冰/风段 3–4 格）。
- **冰道摩擦垫**（research #10）：连续冰面每 6–8 格嵌 2–3 格 `#` 原纸垫；折痕下方与两侧至少 1 格为 `#`。

**第 1 关 · 青苔原 Mossland（苔绿 · 无机制 · 教学）**
- 起 (1–15, 14–18)：`S`(2,17)，两级缓降台阶 + 第一把上升梯，2 枚引导色晶放在台阶旁的小侧台/盲端上（看得见、顺手，但不在必经格）；底部全实心、无敌人——建立起步与抓梯吸附手感。
- 承 (14–34, 11–14)：中层长廊 y≈12，1 名慢速擦除者巡逻 x16–32，非对称位 x21 设第一道折痕；观察掉头停顿→钻折痕→擦除者擦身而过→爬右侧梯口 (35)。
- 转 (16–37, 5–11)：高层分叉。安全线：左侧两道折痕的走廊 y≈8 避开 1 名擦除者；贪心线：右侧悬台 2 枚色晶 + 一处 2 格底部穿透口（掉出底部 → 回本关起点，不扣命、色晶仍在兜里）。
- 合 (2–15, 4–7)：旗在左上 (3, 4–5)，平台宽敞；`L`(10,5) 作为第 2 关掉底落点，旁边 1 枚边角色晶（正常路线也可达）。

**第 2 关 · 霜湖 Frostmere（霜蓝 · 冰）**
- 起 (1–18, 15–18)：`S`(2,17) 原纸起点，向右 10 格平直冰面，尽头 3 格原纸垫 + 实墙封口——零掉落零敌人，随意试探滑行与反向急刹。
- 承 (17–38, 11–15)：中层冰廊 y≈12，中段 3 格原纸垫 (26–28) 上设一道折痕，1 名擦除者巡逻；练"滑行→垫上减速/钻折痕急刹→等擦除者过→滑向右梯"。
- 转 (14–36, 6–11)：上层从右向左。贪心线：≥4 格纯冰助跑后**滑跃 2 格断口**（对岸低 1 格 = g2·d1，余量 11px；对岸 4 格原纸刹车区）顺收 2 枚色晶；安全线：下方绕行梯道。滑跃失败只落回中层，不直接出底。
- 合 (2–17, 4–7)：两道折痕（间隔 7 格，门下垫 2 格原纸）+ 1 名擦除者，下方有底部穿透缺口（失足 → 青苔原 `L`）；旗 (3, 4–5)；`L`(11,5) 为第 3 关落点。

**第 3 关 · 风麦田 Windfield（麦黄 · 向右阵风）**
- 起 (21–38, 15–18)：**右下出发** `S`(36,17)，必须向左逆风。底层全实心，x29 一道折痕——被吹回墙边完全安全，零成本学会"风起躲门、风歇前冲"。
- 承 (3–22, 11–16)：左梯登至中层 y≈12 向右折返，面前 3 格宽竖井，对岸站立行 y=14（低 2 格 = g3·d2）。无风走下 → 掉进下方回收层（有梯回爬）；gust 期间迈出 → 顺风飞渡到对岸 (16,14)（96px > 80px，余量 16），串 2 枚空中色晶（§2.3 表）。另设纯安全绕行梯道。
- 转 (14–37, 6–11)：高空风廊，下方底部穿透缺口（失足 → 霜湖 `L`）；每 5–6 格一道折痕、门周安全台 ≥3 格，穿插 1 名擦除者："听风停→跟在擦除者身后冲→进折痕同时避风+隐身"。
- 合 (22–38, 3–7)：逆风爬完最后短梯，再借一波顺风冲向右上旗 (36–37, 3–4)；`L`(30,4) 为第 4 关落点。

**第 4 关 · 赤陶岭 Ember Reach（赤陶 · 呼吸的火）**
- 起 (1–17, 15–18)：`S`(2,17)，向右三组"2 格火 + 3 格安全原纸台"，无敌人无深坑，用 2–3 个周期吃透 3.33s 节奏与 0.6s 音画预警。
- 承 (18–37, 10–16)：右侧多层短廊与梯子交替上升，火只铺在横廊中段，梯口 ≥2 格无火缓冲台。
- 节奏台 (33–38, 9)：5 格纯安全大平台，P23 检查点候选位（回放显示重跑 >40s 才放 `K`）。
- 转 (8–33, 6–10)：中上层从右向左，A/B 两组火（`F`/`f`）与 2 名擦除者错相运行，所有折痕建在无火格上；外侧低台 2 枚须在熄火窗下落抢吃、从副梯返回的色晶。
- 合 (2–12, 3–7)：10 格交替火桥（2 火 + 3 安全），下方穿透缺口（失足 → 风麦田 `L`）；旗 (3, 3–4)；`L`(9,4) 为第 5 关落点。

**第 5 关 · 边界之心 The Seams（四色 · 冰+风+火，两两组合推进）**——宽 40（如节奏需要可到 60）；地面按段使用 `2`（冰段区域霜蓝）`3`（风段麦黄）`4`（火段赤陶）`1`（终段苔绿）。
- 起 冰+火 (1–19, 15–18)：`S`(2,17)，6 格冰道中嵌 2 格火（火格在冰面上方空格中），熄火瞬间借 2× 速滑过，停在 4 格原纸安全区 (15–18) 的折痕处。
- 承 风+冰 (19–38, 11–16)：安全线：风 warn 时进折痕、风停后滑行上梯；高手线：冰 + 顺风越 3 格断口（g3·d1 或 g3·d2，冰+风均 ✓）卷 2 枚高空色晶。
- 节奏台 (34–38, 9)：4 格纯安全交界台，P23 检查点候选位。
- 转 风+火+擦除者 (8–34, 6–10)：从右向左逆风穿三段走廊，间歇 2 格火砖，每 6 格一道无火折痕（门内同时避风+隐身）；风 150 帧与火 200 帧在 600 帧大周期内留出多个"无风无火"窗口（§3.4 相位检查保证）。
- 合 (2–14, 3–7)：收拢压迫感——最后一道折痕过擦除者 → 无火冰道轻滑 → 旗 (4, 3–4)。触发四色依次晕染的终章转场。终章无 `L`（无下一关会掉入）。

### 3.4 `scripts/lint-levels.mjs`（codex）——错误=退出码 1，警告仅打印
- 错误：行数=20；每行等长；宽 40（终章 40–60）；仅允许图例字符；`S`=1；`>`≥1 且同列连续；level1–4 `L`=1；`K`≤1；`D/R/F/f` 下方须 SOLID，`S/L/K` 下方须 SOLID 或梯顶（`c` 不受此限）；`F/f` 与 `D` 水平相邻（`|dx|=1, dy=0`）；第 0 行无实体；`fire` 非 null 但无 F/f；`wind` 非 null 但 mechanics 不含 'wind'；`note` >25 字或缺 `noteEn`；`id` 重复。
- 可达性 BFS（近似，不模拟冰/风/火）：节点=可站立格（含梯格）；边=左右走（目标格身体不撞 SOLID；若悬空则沿列下落到第一个可站立格，掉出底部记为"出口"不算节点）、梯子上下。错误：`S→>` 不可达；`L→>` 不可达；`K→>` 不可达；**把所有 `c` 视为墙时 `S→>` 不可达**（P36 不吃色晶也能通关）。警告：某色晶不可达；某色晶处无法回到 `>`（只能掉底离开）。
  BFS 只允许"竖直下落"，不建模滑跃/顺风飞渡——因此 BFS 通过 = 主路线不依赖滑跃（滑跃支线只由回放验证）。
- 安全落点（`S`/`L`/`K` 各自检查，错误）：①脚下所在的连续非冰站立面（地面或梯顶，可被墙截断）宽 ≥2 格；②同行 ±2 格内（中间无 SOLID 阻隔）无 `F/f`；③不在任何擦除者巡逻范围 ±1 格内。冰/风关中①降为警告（由回放兜底）。
- 快速返场（research #2）：level1–4 的 `L→>` BFS 步数 **>12 警告，>25 错误**（全文唯一口径）；`L` 周围 3 格内的色晶必须 `S` 可达（错误）。
- 冰道（research #10）：连续 `~` 超过 8 格无 `#` 垫 → 警告；`D` 正下方为 `~` → 警告（折痕下应垫原纸）。
- 梯口缓冲：梯顶/梯底所在行左右 2 格内有 F/f 或擦除者巡逻范围 → 警告。
- **相位错开检查**（research #6，`npm run lint` 默认开启）：用 core 的 hazards/robots 模块无玩家空跑 1200 帧（风 150 与火 200 的最小公倍数 600 的两倍）。
  - 锚点：每个 `D` 格；每个梯子列的"顶部站立格"（梯顶格正上方一格）与"底部格"（最下一格 `H`）。
  - 相关危险（只看**同行**，`dy=0`）：同行 `|dx|≤2` 且中间无 SOLID 的火；同行 `|dx|≤2` 且中间无 SOLID 的擦除者（按其实时 x）。
  - **非致命窗口** = 连续 ≥30 帧满足：wind.phase ≠ 'gust'（无风关恒真）、相关火全部 ≠ 'on'、无相关擦除者。
  - 规则：两个 600 帧半段 [0,600)、[600,1200) **各自** ≥2 个非致命窗口，否则错误（"死锁"）。另：同一锚点相关火同时含 A、B 两组 → 错误（默认 offsetB=100 时 A/B 恰好互补，永远有一组在 on，必死锁）。
  - **默认参数可满足性演算**（每 600 帧，周期 600 = lcm(150,200)）：风非 gust = [0,114)∪[150,264)∪[300,414)∪[450,564)；火 A 非 on = [0,100)∪[200,300)∪[400,500)；火 B 非 on = [100,200)∪[300,400)∪[500,600)。
    - 风关、锚点无火：4 个 114 帧窗口 ✓。火关、锚点只有 A：3 个 100 帧窗口 ✓（B 同理）。
    - 风+火 A：交集 [0,100)=100、[200,264)=64、[400,414)=14、[450,500)=50 → ≥30 的有 **3 个** ✓。
    - 风+火 B：[100,114)=14、[150,200)=50、[300,400)=100、[500,564)=64 → **3 个** ✓。
    - 结论：默认参数下规则可满足，余量 1 个窗口留给擦除者；擦除者让窗口不足即为真实设计问题，由 agy 调整门位/巡逻范围或 `wind.offset`。（原稿"calm ∩ off 且切比雪夫 2 格"的定义只剩 1 个窗口且跨层误报，已废弃。）
- 输出：每关一行摘要 `level3 OK  coins=8 robots=5 doors=6 fires=0 reachable=yes nocoin=yes phases=ok L→>=7`；警告逐条列出但不影响退出码。

---

## 4. 回放与测试（owner: codex）

### 4.1 回放格式 `tests/replays/levelN.json`
为了让 AI 能"写"出回放而非录制，步骤支持条件推进（全部确定性）：
```json
{
  "level": 3,
  "entry": "start",
  "description": "主路线 + 全部色晶",
  "expect": { "event": "levelComplete", "maxFrames": 7200, "coins": "all", "maxDeaths": 0 },
  "steps": [
    { "hold": "R", "frames": 30 },
    { "hold": "R", "until": { "tileXMin": 8 }, "max": 300 },
    { "hold": "U", "until": { "grounded": true, "climbing": false }, "max": 240 },
    { "hold": "",  "until": { "windPhase": "calm" }, "max": 200 },
    { "hold": "A", "frames": 1 }, { "hold": "", "frames": 1 },
    { "hold": "",  "until": { "robotAway": { "id": "r2", "minDist": 96 } }, "max": 600 },
    { "hold": "L", "until": { "firePhase": "off", "tileXMax": 20 }, "max": 400 }
  ]
}
```
- `hold`：由 `L R U D A` 组成的字符串（A=action 按住；连续两步 A 中间需有一步无 A 才能形成新的上升沿）。
- `frames` 与 `until` 二选一；`until` 的所有键需同时满足；`max` 超时 → 失败并报告 `{stepIndex, frame, player:{x,y,tx,ty,anim}}`。
- 条件键：`tileXMin/tileXMax/tileYMin/tileYMax`（玩家中心所在格）、`grounded`、`climbing`、`hidden`、`windPhase`、`firePhase`（A 组）、`firePhaseB`、`robotAway{id,minDist}`（与该擦除者中心距离 ≥minDist 且其 dir 背离玩家）、`phase`。
- 步骤执行完后再空跑最多 120 帧等待 `expect.event`。`coins`: `"all"` | 数字（精确） | 省略。nocoin 回放：`"coins": 0`。
- 浏览器 `?record=1`（claude 实现，`src/game/dev.js`）：从进入关卡开始录制，输出纯 `{hold,frames}` 的 RLE 形式（兼容同一格式）；触旗时自动 `console.log` 完整 JSON 并在结算便签上显示"下载回放"按钮（Blob 下载 `levelN-rec.json`）；F9 随时停止并导出。

**逐帧驱动（codex，`src/core/replay.js`，从 index.js 导出）**——`runReplay` 与浏览器 `?replay` 共用同一实现，条件解析只此一份：
```js
/** @typedef {Object} ReplayDriver
 * @property {(state:GameState)=>InputState|null} nextInput  读当前 state，评估当前步骤的 until/frames，
 *           返回本帧应施加的输入；全部步骤结束后进入"宽限期"返回空输入，宽限 120 帧后或出错返回 null
 * @property {boolean} done          步骤已全部完成
 * @property {string|null} error     超时等失败原因，如 "step 7 timeout at frame 812 player(14,9) anim=fall"
 * @property {number} stepIndex
 */
export function createReplayDriver(replay) {}
/** runReplay：state=createGame(levelDefs,{startLevel:replay.level-1}); entry='fall' 时 gotoLevel(state,i,'fall');
 *  循环 { inp=driver.nextInput(state); if(!inp) break; step(state,inp); 收集 drainEvents; 遇到 expect.event 即停 }
 *  → {ok, frames, reason?, events, stats, trace?}；ok 需同时满足 expect.coins / maxDeaths / maxFrames。 */
```
浏览器 `?replay=<name>`（仅开发服务器）：`fetch('tests/replays/<name>.json')`（相对 index.html；`<name>` 仅允许 `[a-z0-9-]+`），创建 game 后每次 step 前调用 `driver.nextInput(state)` 代替键盘输入，跳过故事卡，触旗后照常显示结算。dist 下文件不存在 → 页面左下角提示"回放仅在 npm start 下可用"，不报错。

### 4.2 测试文件（`node --test`）
| 文件 | 内容 |
|---|---|
| `parse.test.mjs` | 图例解析、ID 生成、梯顶标记、巡逻范围计算（墙/悬崖/`\|`/边缘） |
| `movement.test.mjs` | 0.08s（5 帧±1）达 WALK_MAX；摩擦停止；左右同按不动；墙阻挡；走下平台开始下落；空中保留 vx 并按 AIR_DRAG 衰减、空中输入无效；FALL_MAX 钳制；land 事件阈值；**§2.3 滑跃表前两行**（步行掉入 g2d1，冰满速越过 g2d1）；同高 1 格缺口必掉 |
| `ice.test.mjs` | 冰上 ICE_MAX；滑行距离 110–125px；反向减速；踩上 `#` 摩擦垫恢复普通参数；离开冰面恢复普通参数 |
| `ladder.test.mjs` | 偏离 >10px 不能爬；吸附；爬到顶站立；从梯顶按下进入；爬梯中左右离开；梯中无重力；梯顶可站立行走；**下落经过梯子时按住 up/down 抓梯；松开后第 5 帧内仍能抓、第 6 帧不能** |
| `door.test.mjs` | 进门条件；DOOR_BUFFER（提前 6 帧按 action 滑到门处仍进门）；冰上高速进门 vx 立即为 0；12 帧过渡；过渡期 action 忽略；hidden 不可移动；擦除者穿过不致死；hidden 免疫风 |
| `lint.test.mjs` | 用 fixtures 构造违规关卡逐条触发 lint 错误：S 缺失、色晶堵单行通道（nocoin 不可达）、L→> >25、L 旁色晶不可达、F 与 D 水平相邻、锚点同时有 A/B 火、擦除者造成的相位死锁；并断言默认风+火 A 的锚点得到 3 个窗口 |
| `robot.test.mjs` | 往返；端点 18 帧 warn + 事件；碰撞致死；invuln 期间不致死；重生后回出生点 |
| `wind.test.mjs` | 相位序列 calm→warn(36)→gust(36)；gust 位移=push·DT·帧数；climbing/hidden 免疫；墙挡；事件各一次 |
| `fire.test.mjs` | A/B 组相位；warn 不致死、on 致死；hitbox 内缩；重生相位归零 |
| `lives.test.mjs` | 死亡 -1、顿帧、45 帧后重生；lives 0→gameOver→continue 回 10 且本关重开；LIVES_MAX |
| `coins.test.mjs` | 拾取 pending；死亡清空 pending 并复现；旗/检查点入账；banked 不可重拾不重复计数；全收集 +1 命仅一次；用 getProgress→createGame({progress}) 往返后不会再次发放（bonusGiven 持久化）；lives 不超过 LIVES_MAX |
| `fall.test.mjs` | 掉底→上一关 L、不扣命、保留 pending、quickReturn=true；上一关触旗 levelComplete.quick=true、advanceLevel 回原关且 quickReturn=false（有检查点则落在检查点）；**第 1 关掉回自身 quickReturn 仍为 false，随后首次触旗 quick=false**；死亡重生保留 quickReturn；transition 40 帧 |
| `flow.test.mjs` | levelComplete→advanceLevel→下一关；最后一关→victory；restartLevel 清 checkpoint/stats/pending；gotoLevel；debugSkip 无 debug 时 no-op；getProgress：unlocked 0-based（新档 0，通第 1 关后 1，通关全部后 5）、best 三项独立取优、quick 通关不写 best；step 只追加事件、drainEvents 清空；respawn 不发 levelStart；DYING 总长 45 含 hitstop |
| `determinism.test.mjs` | 同一回放跑两次，逐帧 state 哈希一致；core 源码 grep 无 `Math.random`/`Date`/`document`/`window` |
| `levels.test.mjs` | 对 `src/levels/index.js` 跑 lint 函数（lint 逻辑导出为 `scripts/lint-levels.mjs` 的 `lintLevel(def)`），全部无错误 |
| `replays.test.mjs` | 遍历 `tests/replays/*.json`，全部 `ok`；每关必须有主回放（coins:"all"）和 nocoin 回放；另对一条回放用 createReplayDriver 手动逐帧驱动，结果与 runReplay 完全一致 |
| `tooling.test.mjs` | build 到临时目录后 dist 含 index.html 与全部被引用模块；serve 对 `/`、`.js` MIME、`..` 穿越 返回正确 |

单测使用 `tests/fixtures/` 的迷你关卡（如 12×6），不依赖正式关卡，保证 codex 不必等 agy。覆盖率门槛见 `npm run coverage`（src/core 行≥80%、函数≥80%、分支≥70%）。

---

## 5. 渲染 / UI / 音频契约（owner: claude）

### 5.1 主循环（`src/game/main.js`）
```js
const DT = 1/60; let acc = 0, last = performance.now();
function frame(now) {
  acc += Math.min(0.25, (now - last) / 1000); last = now;
  let n = 0;
  while (acc >= DT && n < 5) {                 // 最多补 5 步，防卡顿螺旋
    if (scene.wantsSim && !paused) { step(state, input.snapshot()); for (const e of drainEvents(state)) bus.emit(e); }
    scene.update(DT); acc -= DT; n++;
  }
  if (n === 5) acc = 0;
  renderer.render(state, acc / DT, scene);     // alpha 用于 prevX→x 插值
  requestAnimationFrame(frame);
}
```
- 事件总线 `bus` 分发给：`audio/sfx.js`、`render/particles.js`、`render/fx.js`、`ui/hud.js`、`game/save.js`（levelComplete/victory 时存档）。
- 失焦（`blur`/`visibilitychange`）→ 自动暂停并挂起 AudioContext。
- 系统键在 input.js 处理：Esc/P 暂停，R → `restartLevel`，M 静音，C → `debugSkip`（仅 `?debug=1`）。方向键/WASD、Space/E → InputState。`preventDefault` 方向键与空格。
- 首次按键/点击时创建/resume AudioContext（浏览器自动播放策略）。

### 5.2 画布缩放
逻辑 960×640。`scale = min(innerWidth/960, innerHeight/640)`；CSS 尺寸 = 逻辑×scale，居中，四周为"书桌"色 letterbox；backing store = CSS 尺寸 × `devicePixelRatio`，`ctx.setTransform(scale*dpr,0,0,scale*dpr,0,0)`。所有线宽以逻辑 px 设计，因此任何缩放下都清晰（矢量绘制，非位图放大）。静态层（纸纹、关卡瓦片）按当前 backing 分辨率预渲染到离屏 canvas，resize 时重建。

### 5.3 相机（render/camera.js）
水平跟随：目标 = 玩家中心 - 960×0.42，死区 ±48px，指数平滑 `k=1-exp(-8·dt)`，钳制到 `[0, pxW-960]`。垂直固定（关卡高 = 视口高）。掉底转场时相机不跟随。震屏偏移由 fx.js 叠加（`prefers-reduced-motion` 或设置"减少动效"时禁用）。

### 5.4 场景（ui/scenes.js 场景栈）
| 场景 | 内容 | 退出 |
|---|---|---|
| title | 纸面上墨线逐笔写出"四色定理"与"Four Color Theorem V2"，四块色斑缓慢晕开；菜单：开始 / 继续（仅当 `progress.unlocked > 0 \|\| progress.banked.length > 0`）/ 选关 / 静音 | Enter/Space/点击 |
| story | 3 张卡（§7），每张墨迹插画由代码绘制 + 文字逐字浮现；任意键下一张，Esc 跳过全部；只在首次开始时自动出现 | →levelSelect 或直接第 1 关（首次） |
| levelSelect | "地图册这一页"：四个两两相邻区域（外环三块 + 中心一块）+ 终章为四区交界处的测绘标；已完成区域着色、未完成为铅笔斜线；显示每关最佳时间/色晶/印章 | 方向键选择，Enter 进入 |
| play | 游戏 + HUD；进关时标题卡（关名 + 笔记，1.8s 淡出，按键可跳过） | |
| pause | 纸片覆盖：继续 / 重开本关 / 选关 / 静音 / 减少动效 | Esc/P |
| levelComplete | 从测绘标处湿画法水彩晕染铺满屏幕（0.9s，research #13），然后"钉在纸上的便签"结算：时间、色晶 x/y、失误次数、三枚印章（完成 / 全色晶 / 无失误）。`quick:true`（重走旧页）时只播 0.6s 晕染 + 小字"回到上一页的尽头"，自动 advanceLevel | Enter → advanceLevel；回到选关时该区域以同样的晕染动画被填满 |
| gameOver | 墨水干涸画面 + 文案（§7），"蘸墨重来" | Enter → continueAfterGameOver |
| ending | §7 结局文案，地图四区依次上色，最后制作名单滚动 | Enter → title |

### 5.5 HUD（960×640 内）
- 顶部一条撕边纸带（y 0–40，半透明纸色 88%，下缘锯齿撕痕 + 投影）。
- 左：墨滴图标 × `lives`（数字，等宽字体）；其右：色晶图标 `本关 已拾/总数`，未入账的计数为斜体+小"湿"点，入账后变正体。
- 中：极简机制徽记（只是辅助，**主要预警在场景内**，research #7）——风关一面小风向标，warn 时开始转动、gust 时指向右；火关一颗小余烬，warn 时变亮。不画倒计时进度条。
- 右：关名（宋/楷体）+ 计时 `mm:ss.s`。
- 底部无 HUD。暂停时 HUD 隐藏。

### 5.6 音频（audio/*）读取
- 事件 → SFX（§8）。`windWarn`/`fireWarn`/`robotTurnWarn` 必须音画双提示（P44，research #5）：声音在事件所在帧立即以 `ctx.currentTime` 触发（零排程延迟），而对应视觉预警在前 3 帧内淡入——于是声音自然领先画面 2–3 帧；危险结束前 0.2s 由 `gustEnding`/`fireEnding` 给一声柔和收尾音。所有提示音与 BGM 音高同调（取当前关调式音），不刺耳。
- `state.wind.phase`、`state.fire.A.phase` 作为 BGM 的"侧链"：gust 时 BGM 低通 + 风声；fire on 时加低频鼓。
- 主音量、音乐、音效三个 GainNode；M 切换静音并写入存档。

### 5.7 存档（save.js）
key `fct2.save`，值 `{version:1, progress:Progress, settings:{muted, reducedMotion}, seenIntro:boolean}`（Progress 含 `bonusGiven`，均 0-based，见 §2.1）；读取失败或版本不符 → 丢弃并用默认值，不抛错。写入时机：levelComplete（非 quick）、checkpoint、victory、设置变更。选关：关卡 i 可选 ⇔ `i <= min(unlocked, 4)`，已着色 ⇔ `i < unlocked`。

---

## 6. 美术方向（owner: claude）——"制图师的手账"

### 6.1 总体
整个世界是一本摊开的地图册中的一页：暖白纸张、淡淡的蓝灰方格、所有物体都是墨线勾边 + 水彩平涂。**一切程序化绘制，不加载图片**。墨线有轻微手抖：用种子化（按瓦片坐标/实体 ID）的 1–1.5px 法向噪声生成折线，静态元素种子固定所以不闪烁；角色线条每 6 帧换一次种子（"线条沸腾 line boil"，手绘动画感，可在减少动效中关闭）。

### 6.2 调色板（render/palette.js 导出）
| 名称 | 主色 | 浅（水彩淡涂/高光） | 深（描边内影/阴影） | 用途 |
|---|---|---|---|---|
| 苔绿 moss | `#6E9F5B` | `#B9D4A6` | `#4A7339` | 第 1 关 |
| 霜蓝 frost | `#4F86B8` | `#A9CBE6` | `#335C85` | 第 2 关 |
| 麦黄 wheat | `#E0B13E` | `#F3D98E` | `#A97F1C` | 第 3 关 |
| 赤陶 ember | `#D2603F` | `#EFA58C` | `#9A3F25` | 第 4 关 |
| 纸 paper | `#F4ECDA` | `#FBF6EA` | `#E6D9BD` | 背景 |
| 格线 grid | `#D9CFB8`（细线 α .55），每 5 格主线 `#CBBFA3` | | | |
| 墨 ink | `#2B2A33` | `#5A5866`（次级线） | `#15141A` | 描边、文字、Nib |
| 铅笔 pencil | `#9A9484` | | | 未上色区域斜线、提示 |
| 冰 ice | `#DDEFF7` 面 + `#FFFFFF` 高光斜线 + 霜蓝描边 | | | |
| 火 flame | 外 `#D2603F` 中 `#F08A3C` 芯 `#FFD56B` | | | |
| 橡皮 eraser | `#F2A7B5` | `#F9D3DA` | `#C9788A` | 擦除者身体；纸套 `#4A6FA5` |
| 书桌 desk | `#2A2520` → 边缘暗角 `#1A1714` | | | letterbox |

四个主色亮度与饱和度相近（同一套水彩颜料感），两两在色相上至少相隔 ~60°，彼此相邻时边界清楚，色弱时仍可通过斜线纹样辅助区分（level select 中未完成区域用铅笔斜线，已完成区域实色）。

### 6.3 背景与视差（由远到近）
1. **纸面**（0×）：纸色底 + 预渲染的颗粒噪声（256×256 平铺，α 0.06）+ 纸纤维短线若干 + 边缘轻微暗角。
2. **方格**（1×，与关卡对齐）：32px 细格 + 160px 主格。
3. **远景测绘涂鸦**（0.3×）：淡铅笔等高线、指南针玫瑰、经纬刻度、手写地名（随关卡主题：苔原的小树符号、霜湖的波纹、麦田的麦穗、赤岭的火山三角），α 0.18。
4. **中景**（0.6×）：本关颜色的大面积淡水彩云团（浅色，α 0.25），边缘有水渍深边。
5. **关卡层**（1×）：瓦片 + 实体。
6. **前景**（1.15×）：极少量飘落纸屑/铅笔屑；风关的风线；赤陶岭的上升余烬。

### 6.4 瓦片与物件
- **地面**：区域主色水彩平涂（每格内用 2–3 个低透明圆斑做"颜料不均"，按坐标种子）；只对暴露边（与空格相邻的边）描墨线，顶面墨线 2px、侧/底 1.5px；顶面下方 3px 浅色高光条；内部稀疏 45° 墨线排线做阴影。连续地面看起来是一整块"区域"而不是一格一格。
- **冰**：淡冰蓝面、霜蓝描边、2 条白色斜高光；Nib 滑行时脚下迸出白色细晶粒。
- **标尺梯（ladder）**：两根竖直墨线为尺边，横档是刻度——每格 4 档，长短交替（像比例尺），偶数格刻小号数字。梯顶有一小三角"▲"标记可站。
- **折痕（门）**（research #14）：地面上方 1 格高的竖向立体折痕——中线为裁切虚线，左侧亮、右侧带窄投影，顶端一个小折角。Nib 走近（2 格内）时折痕微微张开，缝里露出深色书桌 `#2A2520`。躲入的 12 帧里 Nib 被压缩成半透明虚线轮廓"夹进折缝"，伴随折纸声；隐藏时缝里只剩一点墨光每 1s 呼吸一次；擦除者经过时折痕轻颤 2px（但碰不到你）。
- **色晶（coin）**：泪滴形颜料，填本关颜色（终章：从色晶格向下扫描遇到的第一块 `1–4` 地面取其色；遇到 `#` 或无地面则按 ID 序号在四色中轮换），墨线描边，左上白色高光，上下浮动 ±2px（周期 1.6s，按 ID 错相）；已入账的显示为虚线空壳。拾取：缩放弹出 + 4 颗四角星 + 一圈颜色晕。
- **火**：三层火舌（贝塞尔曲线，按帧摆动）；off 时为一小撮灰烬与一缕烟；warn 时灰烬变红并迸火星、瓦片下沿发光，频率随进度加快；on 时全火 + 热浪扭曲（只做上方 1 格的轻微水平偏移线条，非着色器）。
- **测绘标（flag）**：一根木杆（墨线双线）+ 三角旗（本关颜色；终章为四色竖条拼成的旗）+ 杆顶小十字准星；旗面缓慢飘动；达成时旗面向外泼出颜色（衔接上色转场）。
- **擦除者 Eraser**：圆角矩形粉色橡皮身（22×24），下半截套蓝色纸套（上有白色小字"ERASE"细线），两只小圆眼（墨点）+ 两条细腿交替迈步；走过的地面后方留下 0.5s 淡淡的"擦痕"（变浅的地面线），呼应设定。掉头前 warn（18 帧）：停下、身体向后仰 8°蓄力并压扁 10%、眼睛变成"><"闪烁，头顶弹出墨写"！"并溅一颗小墨点；然后翻转。
- **Nib（小笔尖）**：墨线小人，身高 ~30px：圆头（头顶一个金属笔尖形的小尖，银灰 `#8C8F99` 描墨边），火柴棍身体与四肢，2px 墨线，圆线帽；脖子上一条短围巾线（本关主色；终章为当前脚下区域色，`#` 地面上保持上一个颜色），用于表现风与速度。动画：idle 呼吸（头上下 1px，笔尖偶尔"滴"一颗小墨点）；walk 4 拍腿交替 + 手臂反向摆动，按 walkDist 驱动（不按时间，避免滑步）；slide 双臂张开身体后仰；climb 手脚交替抓刻度，按 climbDist 驱动；fall 双臂上举、身体拉长 5%；dying 身体从脚开始"倒放"成一条线卷回笔尖然后溅出墨点（ink splat 粒子）；respawn 笔尖从上方落下画出身体（0.4s）。身后拖一条 6 点的淡墨尾迹（α 0.15），速度越快越长。

### 6.5 粒子与特效（render/particles.js、fx.js）
对象池 512 个粒子。种类：`dust`（落地/转向，纸色灰点）、`iceChip`（白）、`spark`（四角星，色晶色）、`inkSplat`（死亡，墨色，落地成墨渍并保留到重生）、`scrap`（风关纸屑，gust 时数量×4 并向右加速）、`ember`（火）、`stroke`（关卡完成时向外飞的颜色笔触）。
- 死亡：core 的 6 帧 hitstop 期间画面冻结 + 白闪 2 帧（α .35）+ 震屏 6px 指数衰减 0.25s。
- 风（场景内预警，research #7）：风关的地面上按种子散布装饰——小纸旗（插在地面顶边的三角小旗）与麦穗符号。calm：轻微摇摆；warn（0.6s）：所有纸旗向右倾斜到 30°、背景墨点与纸屑开始慢慢向右漂、屏幕左缘浮现 3–5 条逐渐变长的铅笔风线；gust：风线变为高速斜向拉丝横扫全屏、纸屑×4 飞走、Nib 的围巾（一条小线）后飘；gustEnding：风线变疏。
- 火（场景内预警）：off 时灰烬冒细烟；warn 时灰烬转为暖橙热晕（径向渐变 α 0→0.5）、跳出火星，频率随进度加快；on 全火；fireEnding 时火舌变矮。
- 冰面急刹：反向输入时 Nib 后倾、脚下迸霜蓝冰屑、身后速度短线长度 ∝ |vx|（research #12，低成本附带）。
- 掉底转场：画面向上卷走露出"下一页"（上一关）的边缘，0.66s；上一关从上方"落下"Nib 并扬起尘土。
- 过关：从旗杆处向外扩散 3–4 层半透明、边缘带噪声湿边的不规则水彩环（`globalCompositeOperation='multiply'`，0.9s 覆盖全屏），把纸面的浅色水彩"染透"为本关主色，同步上行琶音 → 便签结算。选关页对应区域用同一算法填满。
- 场景切换：翻页（屏幕从右向左以纸边阴影擦过，0.45s）。

### 6.6 字体（仅系统字体）
- 标题/关名/叙事：`"STKaiti","KaiTi","Kaiti SC","Songti SC","STSong","SimSun",serif`（楷体优先，手写气质）。
- UI/数字：`"Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif`；计时与计数用 `ui-monospace,"Cascadia Mono",Consolas,monospace`。
- 英文副标题：`Georgia,"Times New Roman",serif` 斜体，墨色次级 `#5A5866`。
- 不使用 V1 `Bold.ttf`（避免跨目录复制与授权不明）。

---

## 7. 故事文案（owner: claude；§7.1/7.3–7.5 写入 `src/story/script.js`，§7.2 写入 `src/levels/*`）

### 7.1 开场三卡
**卡 1**
> 在一本没人记得名字的地图册里，有一页画着四片土地。
> 它们彼此相邻——每一片，都和另外三片共享一段边界。
> *In a forgotten atlas, one page held four lands — each sharing a border with all three others.*

**卡 2**
> 一夜之间，擦除者从页边爬了进来。
> 它们啃掉了颜色，边界变得模糊，四片土地再也分不清自己从哪里开始、到哪里结束。
> *Overnight the Erasers crept in from the margin. They ate the colors, and the borders blurred.*

**卡 3**
> 制图师落下的最后一笔，成了你——小笔尖 Nib。
> 收集散落的色晶，走到每片土地的尽头，立起测绘标，把颜色还给它。
> 躲进折痕：站在边界上的你不属于任何区域，擦除者看不见你。
> 若是失足，你会跌回下方那片已经上好色的土地。
> *You are Nib, the cartographer's last stroke. Hide in the folds; if you fall, you land in the colored land below.*

### 7.2 关卡标题卡（关名 / 笔记 ≤25 字）
本表是**规格**：总控写 `src/levels/levelN.js` 时把 name/nameEn/note/noteEn 逐字抄入，之后那里是唯一数据源（`src/story/script.js` 只存 §7.1、§7.3–7.5，不含关名与笔记）。
| 关 | name / nameEn | note | noteEn |
|---|---|---|---|
| 1 | 青苔原 / Mossland | 先学会走路：标尺、折痕，和擦除者的脚步。 | Learn to walk: rulers, folds, and the Erasers' steps. |
| 2 | 霜湖 / Frostmere | 冰面上，停下来比走起来难。 | On ice, stopping is harder than starting. |
| 3 | 风麦田 / Windfield | 风有节拍。听见它，就抓紧标尺或躲进折痕。 | The wind keeps time. Hear it, then hold a ruler or hide in a fold. |
| 4 | 赤陶岭 / Ember Reach | 火在呼吸。看清余烬，再迈步。 | The fire breathes. Read the embers, then step. |
| 5 | 边界之心 / The Seams | 四种颜色在这里相遇，一种也不能少。 | Four colors meet here. Not one can be spared. |

关卡内一次性提示（首次出现时屏幕底部铅笔小字，2.5s）：第一次靠近折痕"空格/E：躲进折痕"；第一次靠近标尺"↑↓：攀爬"；第一次掉底"你跌回了上一页——颜色还在，色晶也还在你兜里"；第一次死亡"颜料没干，洒掉的色晶回到了原处"。

### 7.3 其他文案
- 过关便签抬头：「{关名} 已重新上色」/ *{NameEn} is colored again.*
- 印章：「完成」「色晶齐全」「一笔未错」。全收集奖励：「颜料充足——墨水 +1」。
- Game Over：「墨水用完了……」次行「制图师蘸了蘸笔，又把你画了回来。」 *Out of ink… the cartographer dips the pen and draws you back.* 按钮：「蘸墨重来」。
- 暂停标题：「合上一会儿」。

### 7.4 结局
> 最后一道边界被重新描好。
> 苔绿、霜蓝、麦黄、赤陶——四片土地各自找回了颜色。
> 它们两两相邻，任何两片都不能同色；所以这一页，恰好需要全部四种颜色，一种也不能少。
> 地图又完整了。
> 至于是不是每一张地图，四种颜色都永远够用——那是另一本书里、另一群制图师的故事。
> Nib 在页边轻轻点了一下，留下一个小小的墨点：到此一游。
> *The map is whole again. These four lands, each touching the other three, needed all four colors — no fewer.*

（禁止任何"你证明了四色定理"式表述。）

### 7.5 制作名单
```
Four Color Theorem V2
原作玩法 —— Four Color Theorem（V1）
引擎 · 测试 · 工具 —— Codex（OpenAI）
关卡 · 玩法调校 —— Antigravity（Google）
美术 · 界面 · 声音 · 叙事 —— Claude（Anthropic）
所有画面与声音均由代码在你的浏览器中即时绘制与合成。
感谢游玩。
```

---

## 8. 音频规格（owner: claude，纯 Web Audio 合成）

总线：`master(0.8) → compressor → destination`；`music(0.45)`、`sfx(0.7)`；一个共享 `ConvolverNode`（程序生成 1.6s 指数衰减噪声脉冲）做小房间混响。BGM 为步进音序器（lookahead 100ms，`setTimeout` 25ms 调度，用 AudioContext 时间排程，不依赖帧率）。

| 场景/关 | 情绪 | 调式 | BPM | 配器 |
|---|---|---|---|---|
| 标题 / 选关 | 安静、好奇 | C 大调五声 | 72 | 音乐盒（sine + 3 倍频短衰减）+ 柔和 pad |
| 1 青苔原 | 轻快、温暖 | G 大调五声 | 96 | 拨弦（triangle，短包络）+ 木鱼式打击（滤波噪声）+ 低音（sine） |
| 2 霜湖 | 清冷、透明 | D 利底亚 | 84 | 钟琴（sine + 非整数泛音）+ 长延迟（3/8 拍反馈 0.35）+ 高通 pad |
| 3 风麦田 | 流动、有呼吸 | A 多利亚 | 108 | 气息笛（带通噪声 + sine）+ 固定音型拨弦；阵风时整体低通到 900Hz 并叠风声 |
| 4 赤陶岭 | 紧张、灼热 | E 弗里几亚 | 116 | 马林巴（square→低通）+ 低鼓（sine 下滑 120→50Hz）；fire on 时加 8 分音符鼓 |
| 5 边界之心 | 汇聚、恢宏 | 前四关动机依次轮奏，最终段 C 大调 | 120 | 四种音色叠加，每段对应区域音色为主 |
| 过关 | 完满 | 本关调式主和弦琶音 | — | 1.2s 上行琶音 + 钟 |
| 结局 | 温柔 | C 大调 | 66 | 音乐盒奏标题动机，最后四声分别用四关音色 |

SFX（事件 → 声音，全部 <0.6s）：
| 事件 | 声音 |
|---|---|
| footstep | 极短滤波噪声"沙"（纸面）；冰面换成高频"叮"短促 |
| land | 低通噪声"噗"，音量随 speed |
| climbStart / climbStep | 木尺"嗒"（短方波 1.2kHz，带通；climbStep 音量 0.5） |
| doorEnter / doorExit | 纸张折叠：两段噪声扫频（下行 / 上行） |
| coin | 两音上行（本关调式 5→8 度），钟音 + 闪亮高频 |
| allCoins / extraLife | 四音琶音 + 墨滴"啵" |
| checkpoint | 图钉"叮" + 纸张轻响 |
| robotTurnWarn | 橡皮"吱"（短锯齿波上滑） |
| windWarn | 0.6s 渐强的纸页沙沙声（带通噪声，中心 400→1200Hz 上扫）+ 一声低沉木笛 |
| gustEnding / fireEnding | 柔和下行两音（当前调式 5→3 度），音量 0.3 |
| gust | 宽带噪声风声 0.6s |
| fireWarn | 0.6s 内 3 声加速的"噼"（短噪声） + 低频预燃"呼" |
| fireOn / fireOff | 点燃"轰"（低通噪声爆发）/ 熄灭"嘶"（高通噪声衰减） |
| death | 墨滴溅落：下行正弦滑音 + 噪声溅射；BGM 低通 0.5s |
| respawn | 笔尖落下"笃" + 短上行刷声 |
| fall | 下行滑音 + 翻页声 |
| levelComplete | 过关琶音；BGM 淡出 |
| gameOver | 小调三音下行 |
| victory | 结局音乐 |
| UI 移动 / 确认 | 铅笔"嚓" / 盖章"咚" |

---

## 9. 任务分解

阶段 A（并行，立即开始） → 阶段 B（依赖 A） → 阶段 C（集成）。写入范围互不重叠；越界修改视为 P1。

| ID | Owner | 依赖 | 写入范围 | 内容 | 验收 |
|---|---|---|---|---|---|
| **T-core** | codex | 本计划 | `src/core/**`、`tests/fixtures/**`、`tests/{parse,movement,ice,ladder,door,robot,wind,fire,lives,coins,fall,flow,determinism}.test.mjs` | §2 全部 API 与规则 | 单测全过；`npm run coverage` 达标；core 无 DOM/随机/时间 |
| **T-tooling** | codex | — | `package.json`、`scripts/**`、`tests/{tooling,lint}.test.mjs` | serve/build/lint/replay CLI，`lintLevel` 导出 | §1.1 全部 script 可运行；tooling 测试过 |
| **T-levels** | agy（总控写入） | 本计划 §3 | `src/levels/**` | 5 关地图 + 参数 + 文案字段（note 取自 §7.2） | `npm run lint` 0 错误；每关满足 §3.3 节拍 |
| **T-replays** | codex | T-core、T-levels | `tests/replays/**`、`tests/{levels,replays}.test.mjs` | 每关 2 条回放（全色晶 / 零色晶） | 10 条回放全部 ok；`npm test` 0 |
| **T-tuning** | agy（总控写入） | T-replays 首轮 | `src/levels/**` 参数与微调；全局常数改动写 `.ai-handoff/runs/20261209-2246-v2-build/tuning.md` 交 codex | 依据回放帧数与死亡点调整难度、检查点（P23）与安全距离（P36） | 调后 lint + 回放仍全过（回放失败由 codex 修回放） |
| **T-render** | claude | 本计划 §2.2/§6 | `src/render/**` | 纸面、瓦片、精灵、粒子、相机、fx、缩放 | 用 fixture/正式关卡可渲染 5 关，60fps（中端笔记本 1080p），无报错 |
| **T-ui-story** | claude | T-render 接口 | `src/ui/**`、`src/story/**`、`index.html` | §5.4 所有场景、HUD、§7 文案 | 全部场景可达且可返回 |
| **T-audio** | claude | §2.5 事件 | `src/audio/**` | §8 BGM + SFX + 静音 | 每个事件有声音；M 静音持久化 |
| **T-integrate** | claude | 以上全部 | `src/game/**` | 主循环、输入、存档、dev 模式（`?debug=1` `?replay=levelN` `?record=1`）、Chrome 冒烟 | §10 全部 AC |

协作约定：
- codex 先提交 `src/core/index.js` 的签名与 typedef（可为桩实现）——这是 claude 与 agy 的唯一接口；接口如需变更，codex 在 handoff 目录写 `contract-change.md` 并通知总控。
- agy 的初稿可直接以附录 A 的 V1 转写为底稿修改，必须加 `S`、`L`、底部缺口和 `|`。
- 回放写不通时：先判断是关卡问题（交 agy 改图）还是回放问题（codex 改回放），由总控裁决。

---

## 10. 验收标准

- **AC-1** `npm test` 退出码 0（含全部单测、关卡 lint 测试、10 条回放、tooling 测试）。
- **AC-2** `npm run coverage` 退出码 0：`src/core/**` 行 ≥80%、函数 ≥80%、分支 ≥70%。
- **AC-3** `npm run lint` 退出码 0（无错误），5 关全部 `reachable=yes nocoin=yes phases=ok`，level1–4 `L→>` ≤25（>12 的警告需在 T-tuning 中逐条处理或在复核记录中说明理由）。
- **AC-4** `npm run build` 退出码 0，生成 `dist/`；`npm run preview` 打开 `http://127.0.0.1:5174/` 可完整游玩。
- **AC-5** `npm start` 后 `http://127.0.0.1:5173/` 可游玩；`?replay=level1`（加载 `tests/replays/level1.json`，经 `createReplayDriver` 驱动）在浏览器中自动跑通第 1 关并显示结算。
- **AC-6** 5 关主回放均到达 `levelComplete`（第 5 关后 `advanceLevel` → `victory`），nocoin 回放 coins=0 通关。
- **AC-7** Chrome/Edge 中：标题 → 故事（可跳过）→ 第 1 关 → 过关结算 全程控制台无 error/未捕获异常；Esc 暂停、R 重开、M 静音、窗口缩放保持比例且清晰。
- **AC-8** 掉底退关、躲折痕免疫擦除者、冰滑、风 warn→gust、火 warn→on、命耗尽→本关重开、全色晶 +1 命，在单测中各有至少一条断言。
- **AC-9** `?debug=1` 外按 C 无任何效果。
- **AC-10** 存档：通关第 1 关后刷新页面，"继续"可用，选关显示第 1 关已着色；损坏存档不致崩溃。
- **AC-11** `git status` 显示 `FourColorTheorem/` 零变更；`grep -rE "[A-Za-z]:\\\\|/Users/" FourColorTheoremV2/src FourColorTheoremV2/scripts FourColorTheoremV2/tests` 无命中（无绝对路径）。
- **AC-12** 零第三方依赖：package.json 无 dependencies/devDependencies；无 node_modules 需求；页面不请求任何外部网络资源（无 CDN、无外链字体）。
- **AC-13** 结局文案不含"证明"四色定理的表述；文案中所有关名/笔记与 §7 一致。

---

## 11. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| AI 手写条件回放在冰/风段不稳定 | AC-6 卡住 | 条件化步骤（`until`+相位条件）；`scripts/replay.mjs --trace` 输出失败点；必要时 agy 放宽该段 |
| 三方并行但接口漂移 | 集成返工 | §2 为唯一契约；codex 先出桩；变更走 `contract-change.md` |
| 冰滑行/风推导致"看不见的死"（推下悬崖到上一关） | 挫败 | 掉底不扣命；warn 0.6s 音画双提示；lint 安全落点；回放验证；`L` 靠近旗可快速返场 |
| 保留空中 vx 后，阵风中步行会被意外送过 2–3 格缺口 | 关卡出现非预期捷径 | §2.3 滑跃表；lint BFS 不计滑跃（主路线不依赖）；回放与 agy 试玩检查风关缺口；需要时把对岸改为同高（同高缺口必掉） |
| 相位错开检查过严导致关卡难以通过 lint | 阻塞 T-levels | 阈值（30 帧/每 600 帧 2 窗）由 agy 在 T-tuning 中提请调整，codex 落地 |
| 无跳跃 + 10 命，长关重跑成本高 | 挫败 | 按需 `K` 检查点（P23）；pending 色晶机制只惩罚收集，不惩罚进度 |
| 掉底到上一关后需重走整关 | 节奏拖沓 | `L` 应放在上一关靠近旗的位置（lint：`L→>` >12 警告、>25 错误） |
| 程序化美术性能（每帧墨线噪声） | 掉帧 | 静态层离屏预渲染；仅角色/特效每帧绘制；粒子池上限 512 |
| 系统无楷体（部分 Windows 精简版） | 观感下降 | 字体栈回退至宋体/雅黑；标题另有墨线描边装饰不依赖字体 |
| AudioContext 自动播放限制 | 无声 | 首次交互时 resume；标题页提示"按任意键" |
| 浏览器 file:// 打开 ES 模块失败 | 用户打不开 | 只支持 `npm start`/`preview`；index.html 内 `<noscript>` 与加载失败提示写明命令 |
| Node 26 coverage 参数差异 | AC-2 误判 | T-tooling 在本机实测 `--test-coverage-include` 与阈值参数，不可用时改为解析 `--test-reporter=lcov` 输出自行判定 |
| 误改 V1 目录 | AC-11 失败 | 所有任务写入范围白名单；集成前 `git status` 检查 |

---

## 12. 复核处理记录（plan-review.md，Antigravity）

全部 P0/P1 采纳；P2 全部低成本采纳。无保留异议。

| 编号 | 问题 | 处理 |
|---|---|---|
| P0-1 | 相位检查默认参数下无解、跨层误报 | 采纳建议①+②：改为"非致命窗口"（风≠gust、相关火≠on、无相关擦除者），相关危险限同行 `dy=0`、`\|dx\|≤2`、中间无墙；保留"每 600 帧半段 ≥2 个 ≥30 帧窗口"并在 §3.4 给出演算：风+A=3 窗、风+B=3 窗、纯风 4 窗、纯火 3 窗。补充"同锚点 A/B 混合即错误"（A/B 互补必死锁）。不需要给终章设 wind.offset。 |
| P0-2 | TILE_KIND 未定义、LevelData 类型不全 | §2.1 constants.js 给出 `TILE_KIND`、`COLOR_KEYS`、`WIND_DEFAULTS`、`FIRE_DEFAULTS` 具体值并从 index.js 导出；§2.2 补全 LevelData（下标公式、checkpoint/flags/spawns 结构）；Coin.x/y 明确为格中心像素。 |
| P0-3 | 无逐帧回放 API | 新增 `createReplayDriver(replay)`（§4.1），runReplay 基于它实现；浏览器 `?replay=<name>` → `tests/replays/<name>.json`，同一驱动；replays.test 断言两种用法结果一致。 |
| P0-4 | Progress 基准、bonusGiven 持久化、第 1 关误 quick | Progress 全 0-based，`unlocked`=已通关数（初始 0，可玩 `i<=unlocked`、着色 `i<unlocked`）；best 三项独立取优、quick 不写；`bonusGiven:number[]` 入存档且 createGame 对已全收集关卡兜底预置；新增 `state.quickReturn`，仅 `from>to` 掉底置 true，advance/goto/restart 清零、死亡保留；第 1 关自掉不改变它。fall.test 覆盖。 |
| P1-1 | L→> 阈值三处矛盾 | 统一为 >12 警告、>25 错误（§3.4 标注"唯一口径"）；AC-3 改为无错误 + 警告需处理/说明；§11 同步。 |
| P1-2 | lint 规则矛盾 | ①改为 F/f 与 D 水平相邻即错误（图例同步，lint.test 同步）；②安全落点拆成三条明确判据；③`c` 移出"下方须 SOLID"，允许悬空；④F/f 存在而 fire 缺省 → 用默认，fire 非 null 但无 F/f → 错误；wind 同理。 |
| P1-3 | 第 3 关坐标与滑跃表矛盾、表未扣阻力 | 按 60Hz 离散积分重算整张表（脚本实算值写入 §2.3），定"设计滑跃余量 ≥8px"：冰滑跃 = g2·d1（余量 11），顺风飞渡 = g3·d2（余量 16），冰 g3·d2 仅 5px 列为不可设计；第 3 关对岸改为 (16,14)；冰滑跃前 ≥4 格纯冰助跑。 |
| P1-4 | 引导色晶可能堵路 | §3.3 通用规则新增"色晶绝不堵路"，第 1 关引导色晶改放侧台/盲端；图例 `c` 行同步；lint"色晶当墙"BFS 判错。 |
| P1-5 | 状态/事件细节未定 | 新增 `climbStep` 事件与 `climbDist`；Robot.state 去掉 'turn'，transition.kind 只留 'fall'；DYING=45 含 6 帧 hitstop，dying 期间世界冻结；slide 触发条件、Door.occupied 范围写死；respawn 不发 levelStart；restartLevel/continue 清 checkpoint/stats/pending；某火组无格则不发该组事件；step 只追加、drainEvents 唯一清空；phaseClock 只在 playing 计数。 |
| P1-6 | 文案跨 owner 重复 | §7.2 补齐 5 关 noteEn，统一"标尺"；规定 `src/levels/levelN.js` 为关名/笔记唯一数据源，script.js 不存；lint 要求 noteEn 存在。 |
| P2-1 | 终章配色回退 | 色晶向下扫描 `1–4` 地面取色，否则按 ID 轮换；终章旗为四色竖条；围巾取脚下区域色。 |
| P2-2 | 梯顶离梯误坠 | 采纳：脚底距梯顶 ≤6px 时左右输入先吸附站上梯顶。 |
| P2-3 | 加命上限 | 采纳：`Math.min(LIVES_MAX, lives+1)`，coins.test 断言。 |
| P2-4 | record 导出 | 触旗自动 console.log + 结算页下载按钮；F9 随时导出。 |
| P2-5 | "继续"显示条件 | 采纳：`unlocked>0 \|\| banked.length>0`。 |

---

## 附录 A：V1 关卡转写（agy 底稿参考）

V1 码 → 本图例：-1..-4→`#`，-5→`~`，6→`H`，9→`D`，8→`R`，4→`c`，5→`F`，1/2→`>`。V1 起点为左下（row 18, col 0）。V1 未定义 `S/L/|`，底部多为整行实地；V2 需补。

```
L1 (V1 level 1, 地面色 1)
........................................
........................................
.............cD.R.......................
...........######H......................
cc...DR..........H......................
##########H......H.c...c................
..........H......H.##H##................
..........H......H...H..................
..........H......H...H..................
..........H......H...H..................
..........H......H...H.R................
..........H...D.RH.##H##............R...
..........H######H...H.........H##H##...
..........H######H...H.........H##H##...
..........H##........H.........H##H##...
..........H##........H.........H#####..>
..........H##........H...H###########..>
..........H##........H...H#............>
..........H##ccD.R...H...H#ccc...DR....>
########################################

L2 (冰)
........................................
........................................
........cc.DR....D..Rc..................
........~~~~~#H#~~~~~~..................
..............H.........................
..............H.........................
..............H.........................
..c.D..R......H....................DRc..
..~~~~~~~H....H................H~~~~~~..
.........H....H................H........
.........H....H................H........
.........H....H................H........
.........Hc...H................H........
.........H#####H...............H........
.........H#####H...######H######.......>
.........H#####H...#.....H.....#.......>
.........H#####H...#.....H.....#.......>
.........H#####H...#.....H.....#.......>
.....D.R.H#####H...#cc.DRHD..cR#....c..>
##~~~~~~############~~~~~~~~~~~#...#####

L3 (风)
........................................
........................................
........................................
........................................
........................................
........................................
cc..DR..........c..D.R.c..........D.Rcc#
########H......H########H......H########
........H......H........H......H........
........H......H........H......H........
........H......H........H......H........
........H......H........H......H........
........H..D.RcH........H...DRcH........
.......H########H......H########H.......
.......H........H......H........H......>
.......H........H......H........H......>
.......H........H......H........H......>
.......H........H......H........H......>
.......H........Hcc.D.RH........H...DR.>
########........########........########

L4 (火)
........................................
........................................
.......................cF..DRFc.........
.....................####H#####H........
.........................H.....H........
.........................H.....H........
..........FcF............H.....H........
........H#####H..........H.....H........
........H#....H..........H.....H.......>
cFD.R...H#....H......F.c.HDFRc.H.......>
#####H..H#....H.....H####H####.H.......>
.....H..H#....HFDcFRH....H.....H.......>
.....H..H#....######H....H.....HFF.DcFR>
.....H..H#.........#H....H.....#########
.....HFFHDcR.......#H....H..............
.....H######.......#H....H..............
.....H...###.......#H....H..............
.....H...###.......#HFDcRH..............
.....H...###.......#######..............
######...###.......#######..............
```
转写注意：V1 中 `F` 与 `D` 相邻（如 `FDc`）合法，但 V2 要求 Nib 出折痕时有至少 1 拍可读的空当——建议 agy 把与 `D` 紧邻的 `F` 设为与玩家进入方向相反的相位组或挪开 1 格。V1 第 3 关第 6 行 `Rcc#` 与 L4 行 9 `cFD.R` 等处擦除者与色晶/折痕贴得很紧，V2 需按 ROBOT_WARN 与 DOOR_TRANS 校验。
