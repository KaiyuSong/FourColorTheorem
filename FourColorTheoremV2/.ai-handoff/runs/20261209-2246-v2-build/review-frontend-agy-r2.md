本次只读复审已重新核对 `index.html`、`src/game/*.js`、`src/render/*.js`、`src/ui/*.js`、`src/audio/*.js`、`src/story/script.js`（并对照 `src/core/game.js`、`src/core/constants.js` 与 `src/levels/level1.js` 验证核心契约与边界）。

## 上轮审查项复核

| 编号 | 状态 | 证据 |
|---|---|---|
| P1-1 | 已修复 | [src/game/main.js:223](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L223) 主循环改为只推进 `renderer.tickUi(DT)`（[src/render/fx.js:48-50](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/fx.js#L48-L50) 仅推进场景翻页 `turn`）；世界时钟与关卡特效 `renderer.tick(dt)`（[src/render/renderer.js:183-188](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L183-L188)）移入 [src/ui/play.js:45-48](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L45-L48)，仅在 `isTop \|\| top.animBelow` 时推进，暂停或 Game Over 时完全冻结；[src/ui/play.js:91-92](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L91-L92) 仅在活跃且 `phase === 'playing'` 时传动态 `alpha`，其余固定传 `1` 消除抖动。 |
| P1-2 | 已修复 | [src/ui/scenes.js:5,17,22,27](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/scenes.js#L5-L28) 在 `set`/`push`/`pop` 每次切换场景栈时触发 `onChange()`，由 [src/game/main.js:39,148](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L39) 调用 `input.clear()` 同步清空 `down`/`held`（`stopReplay` 在 [src/game/main.js:58](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L58) 亦同步清空）。普通按键确认菜单/退出暂停不再泄漏进游戏首帧（长按触发 `ev.repeat` 的边界情形见下方新问题 P2-1）。 |
| P1-3 | 已修复 | [src/render/renderer.js:308-315](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L308-L315) 在 `levelStart` 中始终触发 `resetLevelVisuals(state)`（或重建缓存并调用之），[src/render/renderer.js:161-173](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L161-L173) 清空 `trail`、`eraseMarks`、`streaks`、`particles`（含 `stain`）、`flood`、各类计时器，并经 [src/render/fx.js:52](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/fx.js#L52) `clearTransient()` 清理 `slide`/`smudge`/`flashA`/`shakeAmp`；随后在 `entry === 'fall'` 时再置 `dropT = 0`。 |
| P1-4 | 已修复 | [src/render/renderer.js:310-313](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L310-L313) 在 `levelStart` 校验 `L.colored !== (state.levelIndex < (state.unlocked || 0))`，不一致时置空 `L` 并重建已上色瓦片层；[src/render/renderer.js:62-63](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L62-L63) `drawPreview` 同步将 `P.colored !== wantColored` 纳入缓存失效条件。 |
| P1-5 | 已修复 | [src/ui/play.js:167](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L167) 右上角点击改为路由至 `scene.key('esc')`，复用 [src/ui/play.js:115-116](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L115-L116) 的阶段校验（仅 `playing`/`dying`/`transition` 可暂停）；[src/ui/play.js:128-130](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L128-L130) 在 `levelStart` 复位 `complete = null`、`overT = -1` 及非自动进关时的 `quickNote = -1`。 |
| P1-6 | 已修复 | [src/audio/music.js:76,155-156,178-186](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/music.js#L154-L186) 保存 `fadeTimer` 并在任何 `play()`/`fadeOut()` 中 `clearTimeout`，`fadeOut()` 立即清空 `songName = null` 使同名曲目可立即重播；[src/audio/audio.js:89](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/audio.js#L89) 在 `levelComplete` 将 `wantSong = null`，避免 `unlock()` 误复活旧关 BGM。 |
| P1-7 | 已修复 | [src/game/main.js:53-59](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L53-L59) 新增 `stopReplay()`，在 [src/game/main.js:133](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L133)（`levelComplete`/`victory`/`gameOver`）、[src/game/main.js:72](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L72)（`restartLevel`/`gotoLevel`/`continueAfterGameOver`）及 [src/game/main.js:92,94,96](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L92-L96)（`title`/`select`/`play`）均立即释放 `replayDriver`。 |
| P2-1 | 已修复 | [src/ui/gameOver.js:25](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/gameOver.js#L25) 移除重复的 `app.audio.ui('gameOver')`，仅保留 [src/audio/sfx.js:115-118](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/audio/sfx.js#L115-L118) 在 `gameOver` 事件时播一次。 |
| P2-2 | 已修复 | [src/ui/results.js:46-47](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L46-L47) 点「地图册」直接 `app.go.select({ justColored: e.levelIndex })` 返回，不再先调用 `advanceLevel`。 |
| P2-3 | 已修复 | [src/ui/levelSelect.js:41-49](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/levelSelect.js#L41-L49) 移除 `setTimeout`，改为在 `update(dt)` 跨过 `0.3s` 时触发一次 `app.audio.ui('flood')`。 |
| P2-4 | 已修复 | [src/render/renderer.js:264](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L264) 改为统一正向推进 `s.x += s.v * dt`，由 [src/render/renderer.js:559-562](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L559-L562) 按 `w.dir` 处理镜像与风线尾端方向。 |
| P2-5 | 已修复 | [src/ui/hud.js:61,64-65](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/hud.js#L61-L65) 测宽前显式设置 `ctx.font = font('mono', 17, 'italic bold')`，与上方文本字体一致。 |
| P2-6 | 已修复 | [src/ui/results.js:34-35](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/results.js#L34-L35) 读取 `bonus` 后立即重置 `app.session.bonusLevel = -1`。 |
| P2-7 | 部分 | 5 项中已修复 4 项：`resize()` 清空预览缓存（[src/render/renderer.js:106](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L106)）、`particles` 落实 `reduced`（[src/render/particles.js:37-40](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/particles.js#L37-L40)）、非 debug 入口即丢弃 `C` 键（[src/game/main.js:142](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L142)、[src/ui/play.js:113](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L113)）、仅在回放成功启动后设 `replaySession = true` 禁存（[src/game/main.js:77,81,175](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/main.js#L175)）。未修复 1 项：[src/ui/story.js:62,75](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/story.js#L62) 与 [src/ui/ending.js:46,55](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/ending.js#L46) 仍每帧在 `render` 内调用未缓存的 `wrapBalanced`。 |

---

## 重点专项与新问题排查

- **折痕门绘制**（[src/render/sprites.js:473-562](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/sprites.js#L473-L562)、[src/render/renderer.js:403-411](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L403-L411)）：圆拱几何、2 格内 9→18px 展开、左右折页明暗与投影、虚线裁切线、`occupied` 裁剪内眼睛与笔尖、画布状态 `save/restore` 与 `setLineDash` 恢复均正常，无 NaN 或越界裁剪。
- **暂停冻结逻辑**：世界时钟、粒子、震屏/白闪/擦除痕/掉底卷轴与实体插值在暂停下均稳定冻结；`results` 透传 `animBelow: true` 继续水彩晕染且固定 `alpha = 1` 无抖动；翻页 `fx.turn` 独立运转不受暂停阻塞。
- **存档截断**（[src/game/save.js:16-33,58](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/save.js#L16-L33)）：`banked` 去重且先截断 `MAX_BANKED * 4` 再截断 `1000` 并限制单串长度 `< 64`；`bonusGiven` 去重并限制整数 `< 64`；`best` 限制键为纯数字、条数 `<= 64` 且统计值非负整数；读写两侧均做清洗，无原型污染或正常存档误截风险。

### P0（阻断级）
无。

### P1（需修复）
无。

### P2（建议优化）

1. **`input.js` 在 `ev.repeat` 时仍重新写入 `down`，长按跨越场景切换可绕过 `input.clear()`**
   - **位置**：[src/game/input.js:40-42](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/game/input.js#L40-L42)
   - **说明**：`if (HOLD[ev.code]) { down.add(ev.code); recompute(); }` 位于 `ev.repeat` 判断之前。若玩家按住 `ArrowRight` 连续翻过开场故事最后一卡（`NAV` 允许重复），或按住 `Space`/`E` 确认退出暂停超过系统连发延迟，虽然切换瞬间 `input.clear()` 已清空 `down`，但紧接着到达的 `ev.repeat` 事件会再次将该键写回 `down`，造成进关自动向右跑或恢复游戏约 0.4s 后误触发一次 `action` 上升沿（进出折痕）。
   - **建议**：第 40 行改为 `if (!ev.repeat && HOLD[ev.code]) { down.add(ev.code); recompute(); }`。

2. **第 1 关自掉出底也会触发「回到上一页」卡片与跌落提示并消耗一次性提示**
   - **位置**：[src/ui/play.js:132](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/play.js#L132)、[src/core/game.js:204](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/core/game.js#L204)、[src/levels/level1.js:32](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/levels/level1.js#L32)
   - **说明**：第 1 关最右侧底边（37–38 列）有开口可掉出底部，核心在自掉结束时同样发送 `{ type: 'levelStart', levelIndex: 0, entry: 'fall' }`（此时 `st.quickReturn === false`）。F-06 返工将 `showHint('fall')` 移至 `levelStart` 后未区分为真实掉回上一关，导致第 1 关自掉时弹出「回到上一页」卡片及「你跌回了上一页——颜色还在，色晶也还在你兜里」提示，并提前消耗 `app.session.hints` 中的 `'fall'`，后续从第 2 关首次掉回第 1 关时不再提示。
   - **建议**：在 `play.js:132` 改为仅当 `st.quickReturn` 为真（或记录上次 `fall` 事件 `e.to < e.from`）时再调用 `showCard('fall')` 与 `showHint('fall')`。

3. **风预警末端的卷曲弧线切线方向反向，且预警尾段旗帜倾角略大于阵风本体**
   - **位置**：[src/render/renderer.js:549-553](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L549-L553)、[src/render/renderer.js:384-385](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/render/renderer.js#L384-L385)
   - **说明**：贝塞尔风线沿 `dir` 方向抵达 `(x0 + dir * len, y - 2)`（圆心 `(x0 + dir * len, y - 7)` 正下方 `π/2` 处），但第 551 行 `arc(..., Math.PI / 2, dir > 0 ? Math.PI * 2 : -Math.PI, dir < 0)` 在 `dir > 0` 时顺时针先向左折返、在 `dir < 0` 时逆时针先向右折返，在衔接处形成 180° 尖折而非顺风向上卷曲（将末角与 `anticlockwise` 反转即可平滑衔接）；此外第 384 行 `warn` 倾角最高约 `0.92 rad`（53°），切入第 385 行 `gust` 时会小幅回弹至 `0.80 rad`（46°）。

4. **`story` 与 `ending` 每帧重复调用未缓存的 `wrapBalanced`**
   - **位置**：[src/ui/story.js:62,75](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/story.js#L62)、[src/ui/ending.js:46,55](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/ending.js#L46)、[src/ui/widgets.js:351-362](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/src/ui/widgets.js#L351-L362)
   - **说明**：`wrapBalanced` 内部在短尾行时会循环多次调用 `wrap()` 试探宽度，目前仍在每帧 `render()` 中对静态文案重复计算，建议按 `(font, maxWidth, text)` 缓存折行结果。

结论：通过
