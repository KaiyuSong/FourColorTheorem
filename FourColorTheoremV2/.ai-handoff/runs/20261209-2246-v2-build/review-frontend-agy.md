本次只读审查对照 [plan.md](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/.ai-handoff/runs/20261209-2246-v2-build/plan.md)（§2.1、§2.2、§2.5、§5、§10）及 [src/core/index.js](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/core/index.js)、[src/core/game.js](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/core/game.js)、[src/core/types.js](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/core/types.js)，完整覆盖 `index.html`、`src/game/*.js`、`src/render/*.js`、`src/ui/*.js`、`src/audio/*.js`、`src/story/script.js`。

---

## P0（阻断级）

无。前端对 `src/core/index.js` 的导出、状态字段与事件负载引用一致，未发现必现崩溃或未定义变量。

---

## P1（需修复）

### 1. 暂停 / 冻结阶段仍在推进渲染时钟、特效与插值，导致角色/镜头抖动且转场在暂停中走完
- **位置**：[src/game/main.js:210](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L210)、[src/game/main.js:217](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L217)、[src/render/renderer.js:180-183](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L180-L183)、[src/ui/play.js:88](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L88)
- **问题**：
  1. 主循环每帧无条件调用 `renderer.tick(DT)`，即便处于 `pause` 场景，`time` 与 `fx.update(DT)` 仍持续推进——导致暂停时震屏、白闪、掉底翻页（`fx.slide`）继续计时并提前结束，场景内旗帜/色晶/火/门仍在动画；
  2. 暂停或 `dying`/`levelComplete`/`gameOver` 期间 `core.step` 不再更新实体 `prevX/prevY`，但主循环仍将动态 `acc / DT` 传给 `scenes.render`（`main.js:217`），`drawWorld` 中 `camera.at(alpha)`、`lerp(p.prevX, p.x, alpha)`、`lerp(r.prevX, r.x, alpha)` 随 `acc / DT` 在 `[0, 1)` 周期跳动，导致画面在暂停/结算背景中持续微幅抖动。
- **触发条件**：移动过程中按 `Esc`/`P` 暂停（高刷屏尤其明显）、掉底转场时暂停，或移动中触旗进入结算。
- **建议修复**：
  - 将世界渲染时钟与关卡特效（`fx.shake/flash/smudge/slide`）与场景翻页（`fx.turn`）分离，暂停时不再推进前者；
  - 在 `play.js:88` 调用 `drawWorld` 时，当 `!isTop || st.phase !== 'playing'` 时固定传 `alpha = 1`。

### 2. 场景切换与退出暂停未清空键盘按住状态，按键残留泄漏进游戏首帧
- **位置**：[src/game/input.js:40-42](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/input.js#L40-L42)、[src/game/main.js:82-92](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L82-L92)、[src/ui/scenes.js:12-28](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/scenes.js#L12-L28)、[src/ui/pause.js:50](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/pause.js#L50)、[src/ui/results.js:105](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L105)
- **问题**：`input.js:40` 在 `keydown` 时先将 `Space`/`KeyE`/方向键写入 `held`，随后才触发 `onPress`。而 `scenes.set`/`pop`/`push` 从未调用 `input.clear()`（仅 `blur` 调用）。因此用 `Space`/`E` 确认菜单或用方向键翻过故事最后一页后，下一帧 `core.step` 立刻读到按住状态并产生 `action` 上升沿或位移。
- **触发条件**：躲在折痕中或站在折痕旁按 `Esc` 暂停，再用 `Space`/`E` 点「继续」→ 回到游戏首帧立刻触发 `doorExit`/`doorEnter`；或故事最后一卡按方向键翻页直接带跑进第 1 关。
- **建议修复**：在场景压栈/弹栈/替换切换涉及 `play` 时（如 `scenes.set`/`pop`/`push` 或 `app.go.play`、退出 `pause` 时）调用 `input.clear()`。

### 3. `restartLevel`（R 键 / 暂停重开 / Game Over 蘸墨重来）与第 1 关自掉未清理关卡视觉残留
- **位置**：[src/render/renderer.js:297-305](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L297-L305)、[src/ui/pause.js:22](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/pause.js#L22)、[src/ui/gameOver.js:32](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/gameOver.js#L32)
- **问题**：`renderer.onEvent` 仅在 `respawn` 时调用 `particles.clearStains()`，且仅在跨关 `L.level !== state.level` 时调用 `resetLevelVisuals(state)`。但 `restartLevel`（含 `continueAfterGameOver`）和第 1 关掉回自身保持同一 `LevelData` 引用且只发射 `levelStart`：
  - 死亡留下的永久墨渍（`stain`，`life: 9999`）在按 `R` 或 Game Over「蘸墨重来」后永久残留在地面；
  - `trail`、`eraseMarks`、`streaks`、`splatDone` 等旧局视觉残留不清空；
  - 掉底 `transition` 期间打开暂停并选「重开本关」，`fx.slide` 不会被清除，旧页卷轴会继续盖在新重开的关卡上。
- **触发条件**：死亡后（或死亡动画中）按 `R` 重开；Game Over 点「蘸墨重来」；第 1 关掉出底部；掉底转场中按 `Esc` →「重开本关」。
- **建议修复**：在 `renderer.onEvent` 的 `case 'levelStart'` 中调用 `R.resetLevelVisuals(state)` 并清空 `fx.slide`/`fx.smudge`（若 `e.entry === 'fall'` 则随后设置 `dropT = 0`）。

### 4. 通关某关后经地图册重玩该关，地面瓦片仍显示为“未上色”
- **位置**：[src/render/renderer.js:145-154](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L145-L154)、[src/render/renderer.js:61-69](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L61-L69)
- **问题**：`sync(state)` 仅在 `!L || L.level !== level || L.dirty` 时重建缓存。通关第 1 关后点结算便签的「地图册」时，`L.level` 仍缓存着第 1 关且 `L.colored === false`（因切去 `levelSelect` 未渲染第 2 关）；随后在地图册重选第 1 关，`L.level === state.level` 命中旧缓存，`resetLevelVisuals` 又将 `forceColored` 置 `false`，导致已通关的第 1 关整关仍渲染为未上色状态。终章通关后重玩终章同理必现。此外 `drawPreview`（第 61–69 行）也未检查 `P.colored` 是否与当前 `state.unlocked` 同步。
- **触发条件**：新档通关第 1 关 → 结算点「地图册」→ 重新进入第 1 关（或通关终章后重进终章）。
- **建议修复**：在 `resetLevelVisuals` 或 `levelStart` 进入关卡时核对 `L.colored === (state.levelIndex < (state.unlocked || 0))`，不一致则重建 `L`（或在 `sync` 中将 `colored` 纳入失效条件，仅在 `forceColored` 晕染期间保持旧态）；`drawPreview` 增加 `P.colored !== (to < (state.unlocked || 0))` 失效判断。

### 5. 点击 HUD 右上角暂停缺少阶段校验，且 `play` 内部计时器在重开时未复位
- **位置**：[src/ui/play.js:158-161](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L158-L161)、[src/ui/play.js:123-127](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L123-L127)
- **问题**：`play.key`（第 112 行）限定仅在 `playing`/`dying`/`transition` 才允许暂停，但 `play.pointer`（第 160 行）点击右上角 HUD 未检查 `st.phase`，在 `levelComplete`（1.0s 水彩晕染期间）或 `gameOver`（0.9s 延迟期间）点击右上角即可压入 `pause`。此时若选「重开本关」，`play.js` 内的 `complete`、`overT`、`quickNote` 未在 `levelStart` 时重置，重开不到 1 秒便会在新对局中强行弹出旧局的结算便签或 Game Over 界面。
- **触发条件**：触旗后 1 秒内（或命耗尽后 0.9 秒内）点击画布右上角 → 选「重开本关」。
- **建议修复**：`play.pointer` 复用 `scene.key('esc')`（或补充相同的 `st.phase` 检查）；并在 `play.event` 的 `case 'levelStart'` 清零 `complete = null; overT = -1; quickNote = -1;`。

### 6. `music.fadeOut` 的延迟定时器未在切歌时取消，可能静默终止新关 BGM
- **位置**：[src/audio/music.js:153-182](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/music.js#L153-L182)、[src/audio/sfx.js:108-109](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/sfx.js#L108-L109)
- **问题**：`levelComplete` 调用 `M.fadeOut(0.5)`，内部 `setTimeout(..., 550)` 未保存句柄，也未在 `M.play(name)` 时清除：
  1. `quick: true` 过关后 0.6s 触发下一关 `M.play`，而 `M.play` 前 0.15s 将 `songGain` 压低至 `0.0001`；若旧 `setTimeout` 稍有抖动落在 `0.60~0.75s`，检测到 `songGain.gain.value < 0.01` 会直接将新曲 `song = null; songName = null`，造成新关静音；
  2. 若 0.55s 内重新 `play` 同名曲目，`if (name === songName) return;` 直接返回，随后定时器把 BGM 停掉。
- **触发条件**：掉底快速返场（`quick: true`）触旗进下一关时遇轻微主线程抖动，或过关后 0.55s 内切换/重开。
- **建议修复**：记录 `fadeTimer` 并在 `play()`、`fadeOut()` 时 `clearTimeout(fadeTimer)`，或在 `fadeOut()` 中立即清空 `songName` 并使用递增 token 防止旧回调覆盖新曲。

### 7. 浏览器 `?replay=<name>` 完成后或中途切换关卡未释放 `replayDriver`
- **位置**：[src/game/main.js:154-208](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L154-L208)
- **问题**：`core/replay.js:120` 在命中 `expect.event` 时即停止驱动，但 `main.js:197-205` 在 `levelComplete` 后 1.0s 晕染期间仍持续调用 `replayDriver.nextInput` 且未在通关后置空 `replayDriver`：
  1. 若回放完成后点击结算「下一页」，剩余宽限帧会继续喂入 `NO_INPUT` 锁死下一关键盘约 1 秒（若回放最后一条为条件步且未完结还会误报超时）；
  2. 若回放中途按 `Esc` 选「重开本关」或「选关」，旧 `replayDriver` 仍会劫持新选关卡的输入。
- **触发条件**：`?replay=level1` 通关后点「下一页」，或回放中按 `Esc` 重开/选关。
- **建议修复**：在收到 `levelComplete`/`victory`/`gameOver` 事件，以及用户通过暂停/选关手动切换或重开关卡时，将 `replayDriver = null`。

---

## P2（建议优化）

### 1. Game Over 音效重复触发两次
- **位置**：[src/audio/sfx.js:115-118](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/sfx.js#L115-L118)、[src/audio/sfx.js:140](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/sfx.js#L140)、[src/ui/gameOver.js:25](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/gameOver.js#L25)
- **问题**：`core` 发射 `gameOver` 时 `audio.event` 立即播放 `sfx.play.gameOver()`，0.9s 后 `createGameOver.enter()` 又调用 `app.audio.ui('gameOver')` 再次播放同一三音下行旋律。
- **触发条件**：生命耗尽触发 Game Over。
- **建议修复**：仅保留一处触发（例如 `sfx.play.gameOver` 只负责淡出 BGM，进 `gameOver` 场景时播旋律）。

### 2. 终章结算便签的「地图册」按钮无法进入地图册
- **位置**：[src/ui/results.js:26-29](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L26-L29)、[src/ui/results.js:43-47](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L43-L47)
- **问题**：`act('atlas')` 先执行 `app.call('advanceLevel')`，在终章这会直接触发 `victory` → 跳转 `ending`，导致 `if (a === 'atlas') app.go.select(...)` 永不执行；在 1–4 关也会多余触发一次下一关的 `levelStart`（顺带在 `?record=1` 下误开新录制）。
- **触发条件**：通关第 5 关后在结算页选择「地图册」（或在 1–4 关开启 `?record=1` 时点「地图册」）。
- **建议修复**：`a === 'atlas'` 时直接 `app.go.select({ justColored: wasIdx })`，不要先调用 `advanceLevel`。

### 3. `levelSelect` 延迟音效 `setTimeout` 离场未清理
- **位置**：[src/ui/levelSelect.js:41](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/levelSelect.js#L41)
- **问题**：`enter()` 注册的 `setTimeout(..., 300)` 未在 `exit()` 清理，300ms 内快速进关或返回标题会在新场景播放 `flood` 音效。
- **触发条件**：通关返回地图册后 0.3 秒内按键离开。
- **建议修复**：改为在 `update(dt)` 中根据 `flood.t >= 0.3` 触发一次，或在 `exit()` 中 `clearTimeout`。

### 4. 左向阵风（`wind.dir === -1`）时风线位置计算与绘制镜像冲突
- **位置**：[src/render/renderer.js:256-259](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L256-L259)、[src/render/renderer.js:533](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L533)
- **问题**：风线在 `x = -200` 生成，第 258 行乘 `w.dir` 使其在 `-1` 时向 `-400` 移出，第 533 行又按 `VIEW_W - s.x` 镜像到屏幕右侧之外，导致左向阵风下看不到风线。
- **触发条件**：关卡配置 `wind.dir = -1`。
- **建议修复**：第 258 行去掉 `* (w.dir || 1)`，统一正向推进并由第 533 行处理镜像。

### 5. HUD 未入账色晶的“湿点”定位字体不匹配
- **位置**：[src/ui/hud.js:61-65](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/hud.js#L61-L65)
- **问题**：`text()` 内部会 `restore()` 字体，第 64 行 `ctx.measureText` 用默认 `10px sans-serif` 测宽，导致湿点偏左。
- **触发条件**：持有未入账色晶（`pending > 0`）。
- **建议修复**：测宽前设置与第 61 行一致的 `ctx.font`。

### 6. 全收集奖励提示 `app.session.bonusLevel` 未消费清除
- **位置**：[src/game/main.js:123](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L123)、[src/ui/results.js:87-89](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L87-L89)
- **问题**：同会话内再次通关此前已领过全收集奖励的关卡，结算便签仍显示「颜料充足——墨水 +1」。
- **触发条件**：某关触发 `extraLife` 后，同会话重玩并再次通关该关。
- **建议修复**：在 `results` 初始化时读取后重置 `app.session.bonusLevel = -1`（或在 `levelStart` 时清零）。

### 7. 其他细微改进项
- [src/render/renderer.js:92-106](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L92-L106)：`resize()` 未调用 `previews.clear()`，缩放窗口后旧分辨率掉底预览离屏画布会滞留直至再次覆盖；建议补充 `previews.clear()`。
- [src/render/particles.js:22](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/particles.js#L22)、[src/render/particles.js:50](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/particles.js#L50)：`reduced` 状态已存储但未在粒子发射/更新中生效。
- [src/ui/story.js:59-77](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/story.js#L59-L77) 与 [src/ui/ending.js:44-56](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/ending.js#L44-L56)：每帧重复对静态文案执行正则分词与 `measureText` 折行，可缓存折行结果降低开销。
- [src/ui/play.js:110](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L110)：非 debug 下按 `C` 虽不会触发 `debugSkip`，但在进关标题卡期间会跳过标题卡；若按 AC-9 严格要求「`?debug=1` 外按 C 无任何效果」，可在 `play.key` 入口加 `if (k === 'c' && !st.debug) return;`。
- [src/game/main.js:68](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L68)、[src/game/main.js:72](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L72)：带 `?replay=xxx` 但加载失败回退标题页后，`dev.replay` 仍为真导致整场无法存档或持久化静音；建议改为仅在回放成功启动后置标记禁用存档。

---

## 已验证通过项

- **Core 契约对齐**：所有 `src/core/index.js` API、常量、实体字段与事件名均与 `src/core` 一致。
- **存档健壮性**（[src/game/save.js](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/save.js)）：损坏 JSON、非对象数据、版本不匹配、字段越界及 `localStorage` 抛异常均已兜底返回默认存档，不会崩溃。
- **监听器与内存池**：DOM 事件监听仅在 `boot()` 注册一次，无重复绑定；粒子系统采用 512 固定对象池，静态纸面/瓦片/背景层离屏缓存且按需重建。
- **设计合规**：`C` 键跳关前后端双检 `debug`；`M` 键全局静音并持久化；结局文案（[src/story/script.js:56-66](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/story/script.js#L56-L66)）严守 §7.4，不宣称证明四色定理；[index.html](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/index.html) 与全部前端代码无外部网络资源、无外链字体、无绝对路径。

结论：需修复
