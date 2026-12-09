已完整复核 [design-inputs.md](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/.ai-handoff/runs/20261209-2246-v2-build/design-inputs.md)（60 行）与 [plan.md](file:///C:/Users/alber/orca/workspaces/FourColorTheorem/Remake/FourColorTheoremV2/.ai-handoff/runs/20261209-2246-v2-build/plan.md)（全部 776 行）。整体与 `design-inputs.md` 已定结论（3:0 与 P23/P36）高度一致，未引入任何被否决项，目录所有权划分清晰；但存在 **4 项 P0 阻塞问题**（含数学无解的 lint 规则、第 1 关掉底逻辑缺陷、并行开发接口缺口），需修改后再冻结。

---

### P0（必须改才能开工）

1. **§3.4 / §3.3（第 5 关）｜相位错开检查（`--phases`）在默认风+火参数下数学无解，且跨层误报**
   - **问题**：默认风 `period=150, warn=36, gust=36`（`calm` 为 `[0,78)` mod 150）与火 `period=200, on=100, warn=36`（`off` 为 `[0,64)` mod 200，`offsetB=100`）在 600 帧周期内，`calm ∩ off` 仅重叠 `[0,64)`（64 帧）、`[200,228)`（28 帧）、`[450,464)`（14 帧），B 组对称——**满足 ≥30 帧的窗口只有 1 个**，必然触发 `<2 个 → 错误`（即使无擦除者，第 5 关也无法通过 `npm run lint`）。此外，"切比雪夫距离 2 格"会跨实体地板把上下层火格计入误报；走廊宽 ≤6 格时"3 格内无擦除者"也会恒为假。
   - **修改建议**：① 将安全窗口判定改为"非致命窗口"（`wind !== 'gust'` 且无 `fire === 'on'`，或确保窗口后段仍有安全余量），或保留 `calm ∩ off` 但放宽为"每 600 帧 ≥1 个 ≥30 帧窗口"并为第 5 关指定 `wind.offset: 15`；② 火与擦除者判定限定为**同行且中间无墙阻挡**（`dy===0`），避免跨层误判。

2. **§2.1 / §3.2｜`LevelData.kind` 缺少枚举导出与值定义，渲染层与核心层无法对接**
   - **问题**：`LevelData.kind` 是 `Uint8Array(EMPTY|GROUND|ICE|LADDER|DOOR|FLAG)`，但 §2.1 `src/core/index.js` 未导出 `TILE_KIND` 枚举也未定数值，导致 `claude`（`src/render/tiles.js`）与 `codex`（`src/core/level-parse.js`）并行开发时必然对不上。同时 `LevelData.checkpoint`、`flags`、`spawns` 各项及 `Coin.x/y`（像素中心 vs 左上角）未写明类型。
   - **修改建议**：在 `constants.js` 定义并从 `src/core/index.js` 导出 `TILE_KIND = { EMPTY:0, GROUND:1, ICE:2, LADDER:3, DOOR:4, FLAG:5 }`；补全 `LevelData`（`checkpoint:{tx,ty}|null`、`flags:{tx,ty}[]`、`spawns` 元素结构）并明确 `Coin.x/y` 为瓦片中心像素。

3. **§2.1 / §4.1 / §10 AC-5｜浏览器 `?replay=levelN` 缺少逐帧回放驱动 API**
   - **问题**：回放格式使用条件步骤（`until` + 相位/`robotAway`），但 `src/core/index.js` 仅导出一次性跑完的 `runReplay()`。AC-5 要求浏览器 `?replay=level1` 实时播放通关并显示结算，缺少逐帧 API 会迫使 `claude` 在 `src/game/dev.js` 重复实现条件解析，极易漂移。
   - **修改建议**：在 `src/core/index.js` 导出逐帧驱动（如 `createReplayDriver(replay)` → `{ nextInput(state), done, error }`），由 `runReplay()` 与 `src/game/dev.js` 共用，并明确 `?replay=<name>` 映射 `tests/replays/<name>.json`。

4. **§2.1 / §2.2 / §2.4｜`Progress.unlocked` 基准、`bonusGiven` 跨存档与第 1 关掉底误触发 `quick:true`**
   - **问题**：
     1. `Progress.unlocked` 未写明是 0-based（初始 `0`，`i<=unlocked` 可选、`i<unlocked` 已着色）还是 1-based，选关 UI 与 core 易错位 1 关；`best` 的键基准与合并规则（单项取优 vs 整局覆盖）未定。
     2. `bonusGiven` 未进 `Progress`，刷新存档后重过已全收集关卡会再次触发 `+1 命`（违背 P24/P25 每关仅一次）。
     3. 第 1 关特意设有教学底部缺口（§3.3），掉底后 `from=0, to=0` 仍触发 `levelStart{entry:'fall'}`，按 §2.4 旗帜规则会被标为 `quick:true`，导致首次通关第 1 关直接跳过结算、不记最佳成绩并显示"回到上一页的尽头"；且 `GameState` 未定义保存该状态的字段。
   - **修改建议**：明确 `unlocked` 初始 `0`（0-based：`i <= unlocked` 可玩、`i < unlocked` 已着色）；`best` 按 0-based `levelIndex` 索引且时间/死亡/色晶三项独立取优；`createGame` 初始化时若某关色晶已全部在 `opts.progress.banked` 中则预置 `bonusGiven[i]=true`（或直接持久化）；`GameState` 增加 `quickReturn: boolean`，仅当跨关掉底（`from > to`）时置 `true`，`advanceLevel`/`gotoLevel`/`restartLevel` 时清零、死亡重生保留。

---

### P1（应改）

1. **§3.4 / §10 AC-3 / §11｜`L→>` 距离阈值三处矛盾**
   - **问题**：§3.4 为 `>12 警告，>25 错误`；§10 AC-3 要求 `≤12`（硬性验收）；§11 写 `lint 警告：>25 格`。
   - **修改建议**：三处统一口径（建议统一为 `>12` 警告、`>25` 错误，并修正 §11；若 AC-3 硬卡 `≤12`，则 §3.4 直接改为 `>12` 错误）。

2. **§3.2 / §3.4 / §4.2｜`lint-levels.mjs` 多条规则表述矛盾或无法构造测试**
   - **问题**：① 单字符网格中 `F/f` 与 `D` 不可能同格，§3.4"`F/f` 不与 D 相邻同格（同格即错）"与 §4.2 `lint.test.mjs`"D 与 F 同格"无法构造夹具；② `S/L/K` 安全落点"左右各 2 格（共 ≥2 格连续非冰地面，含自身）"前后矛盾，且贴墙起点 `S(2,17)` 左侧不足 2 格；③ 放置规则把 `c` 与 `D/R/F/f/S/L/K` 并列，但 §3.3 第 3/5 关明确有空中色晶；④ 关卡含 `F/f` 但 `fire: null` 时的行为未约定。
   - **修改建议**：① 改为禁止 `F/f` 与 `D` 水平相邻（`|dx|===1 && dy===0` 报错或警告），同步修改 `lint.test.mjs`；② 拆清为"所在连续非冰地面宽 ≥2 格，且同行 ±2 格内无 `F/f`、不在擦除者巡逻范围 ±1 格内"；③ 将 `c` 移出"下方须 SOLID"列表；④ 明确含 `F/f` 或 `mechanics` 含 `'wind'` 时，参数缺省或为 `null` 是报错还是用默认值。

3. **§3.3（第 3 关承段） / §2.3｜坐标与滑跃表矛盾，存在不可达风险**
   - **问题**：§3.3 写"中层 y≈12 ... 3 格宽竖井、对岸低 2 格 ... 顺风飞渡到对岸 `(16,13)`"——`y=12` 到 `y=13` 仅低 1 格（`d=1`），按 §2.3 表 `g=3, d=1` 步行+顺风最多飞 ~67–70px（需 >80px），无法过涧。另外 §2.3 表中 `g=3, d=2` 的 88px/99px 未扣完 `AIR_DRAG=120` 衰减（实算约 85px/96px），冰面余量仅 ~5px。
   - **修改建议**：将对岸坐标改为 `(16,14)`（`d=2`）；按 60Hz 离散步长校准 §2.3 滑跃表数值，并在 §3.3 注明冰面滑跃前至少预留 3–4 格纯冰助跑（满速需 ~2.1 格）。

4. **§3.3（第 1 关起段） / §3.4｜无跳跃模式下引导色晶可能触发 nocoin 失败**
   - **问题**：§3.4 把所有 `c` 视为墙做 BFS，而无跳跃游戏无法跳过单格必经通道上的色晶；§3.3 第 1 关起段"两级缓降台阶 + 第一把上升梯，2 枚引导色晶"若放在必经路径上会直接违反 P36。
   - **修改建议**：在 §3.3 通用规则补充明确：所有色晶（含第 1 关引导色晶）必须位于可绕行侧台、盲端或分叉上，不得堵塞单行走廊或梯口。

5. **§2.1 / §2.2 / §2.4 / §2.5 / §8｜核心状态与事件契约存在多处未定细节**
   - **问题**：① §8 需"攀爬中每 24px 播木尺'嗒'"，但 §2.5 无 `climbStep` 事件、`Player` 无 `climbDist`；② `Robot.state` 的 `'turn'` 与 `transition.kind` 的 `'complete'|'respawn'` 在 §2.4 无对应实现；③ `hitstop=6` 是否包含在 `DYING=45` 帧内未说明（影响单测和回放）；④ `Player.anim='slide'` 触发条件（冰上移动 vs 仅反向急刹）与 `Door.occupied` 是否覆盖 `doorIn`/`doorOut` 未定义；⑤ 重生发 `respawn` 是否同时发 `levelStart{entry:'respawn'}`（可能误弹标题卡）、`restartLevel`/`continueAfterGameOver` 是否重置 `checkpoint` 与 `stats`、无 `f` 瓦片时是否发 B 组火事件、以及 `step()` 不清空 `state.events` 均未写明。
   - **修改建议**：补充 `climbStep` 事件（或 `climbDist`）；移除未用枚举值或补帧数定义；逐条用 1 句话定死上述边界（`DYING=45` 含/不含 `hitstop`、`step()` 只追加不清空 `events`、重生不发 `levelStart`、`restartLevel` 清 `checkpoint` 与 `stats`、仅存在对应组火瓦片时发射该组火事件）。

6. **§3.1 / §7.2 / §9｜关卡文案跨 owner 重复且已有分歧**
   - **问题**：§3.1（`agy`）第 1 关示例写"梯子"，§7.2（`claude`）写"标尺"；且 §3.1 要求 `noteEn`，§7.2 未提供第 2–5 关英文笔记。
   - **修改建议**：在 §7.2 补齐 5 关 `noteEn`，统一用"标尺"，并规定关名/笔记以 `src/levels/levelN.js` 为唯一数据源（`src/story/script.js` 不重复维护）。

---

### P2（建议）

1. **§6.4｜终章 `colorKey:'all'` 下的配色回退**：空中色晶脚下非 `1-4` 地面，建议规定向下扫描最近 `1-4` 地面色（无则按 ID 轮换 4 色），并明确终章旗帜/围巾默认色。
2. **§2.4｜梯顶边缘离梯手感**：爬梯时若脚底距梯顶 ≤6px 按左/右，建议自动吸附站上梯顶再移动，避免无跳跃模式下提前按键误坠。
3. **§2.4｜加命上限**：全收集奖励处显式注明 `lives = Math.min(LIVES_MAX, lives + 1)`。
4. **§4.1 / §9｜`?record=1` 导出方式**：补充结束录制与导出 JSON 的触发方式（如通关自动打印控制台并提供下载）。
5. **§5.4｜标题页"继续"显示条件**：建议改为 `progress.unlocked > 0 || progress.banked.length > 0`（避免仅调静音写入存档后出现空"继续"）。

结论：需修改后冻结
