# claude-frontend — T-render / T-ui-story / T-audio / T-integrate (browser glue)

**Built**
- `src/render/` palette, ink (seeded wobble), paper (grain/grid/0.3× doodles/0.6× washes), tiles (watercolor regions, merged ink edges, ruler ladders), sprites (Nib with all animations + line boil, Eraser lean-back/"!" warning, pigment drops, fire off/warn/on, fold doors, flags, pennants), particles (pool of 512), camera, fx (shake, flash, eraser smudge, watercolor flood, page slide, page turn), renderer.
- `src/ui/` scenes stack, title, story (3 cards), levelSelect (four-region atlas plus junction marker, flood on new color), play (title card, one-time hints, complete/game-over flow), hud, pause, results (stamps), gameOver, ending (no claim of a proof; credits name V1 and the 3 AIs), atlas, widgets.
- `src/audio/` synth (10 voices), music (7 songs, lookahead sequencer, gust low-pass, fire drums, frost delay), sfx (all §2.5 events plus UI sounds), audio facade (unlock on first input, M mute saved, blur suspends).
- `src/story/script.js`, `index.html`, `src/game/{main,input,save,dev}.js`.

**How I checked it**
- `node --check` passes on every file I wrote.
- Headless smoke test with a mock DOM and canvas, real core + levels, driven by keys. Full loop: title → story → play → pause → R → results → next level → fall → game over → continue → final level → ending → credits → title → atlas → play, plus a resize. Result: 0 console errors, 0 NaN draw arguments, save written correctly.
- `?replay=level1..5` and `level3-nocoin` run through `createReplayDriver` in main.js and all reach `levelComplete`.
- Mock AudioContext: every song, bar, event and UI sound runs with 0 problems.
- `npm test` 58/58; `npm run build` OK.

**Differences from the plan**
- `createGame` queues a `levelStart`; main drains it at boot. Levels are entered with `gotoLevel(i,'select')`.
- The core switches level at the **end** of the 40-frame fall. During `phase==='transition'` the renderer shows a static preview of the target page (from `parseLevel(levels[to])`) under the slide.
- A level's colored/uncolored ground is decided on entry, so the flood visibly reveals color even though `unlocked` changes at `levelComplete`.
- Hints and the first-death hint last for the session only. The save shape is exactly §5.7.

**Open risks**
- Not seen in a real browser: Chrome could not reach this machine's localhost. Visual taste, font fallback and real 60fps still need a human/red-team pass (AC-7).
- Layer resolution is capped at 2.25× to limit memory on very high-DPR screens. Sharpness could drop slightly at DPR 3.
- Results and game-over ignore Enter for the first 0.4–0.8s (anti-mash).

## 返工第1轮 (Rework round 1)

| Item | Fix |
|---|---|
| agy P1-1 clock/alpha while paused | `renderer.tick` (world time + level fx) now runs only from `play.update` while the world animates. The loop runs only `tickUi` (page-turn). `play.render` passes alpha=1 unless top/animBelow and `phase==='playing'`. |
| agy P1-2 held keys leak | `createScenes(renderer, onChange)` calls `input.clear()` on every set/push/pop. `stopReplay` also clears held keys. |
| agy P1-3 stale visuals | `levelStart` always runs `resetLevelVisuals`, which clears particles/stains, trails, flood, respawn/drop timers and `fx.clearTransient()` (slide, smudge, flash, shake). |
| agy P1-4 cleared page uncolored | `levelStart` rebuilds the cache when `colored` ≠ `levelIndex<unlocked`. The preview cache also checks `colored`. |
| agy P1-5 HUD click / timers | The pointer routes through `scene.key('esc')`, so it follows the same phase rules. `levelStart` resets `complete`/`overT` (and `quickNote` except on the auto-advance). |
| agy P1-6 fadeOut timer | `fadeTimer` is saved and cleared by any `play()`. `fadeOut` nulls `songName`. The facade drops `wantSong` on `levelComplete`, so `unlock()` can't revive the old song. |
| agy P1-7 replayDriver | `stopReplay()` runs on levelComplete/victory/gameOver and on restart/goto/continue/title/select/play. Saving is blocked only by `replaySession` (a replay that actually started). |
| AC-9 | `main` drops `C` before any scene when not `?debug=1`; `play.key` also guards it. |
| F-02 wind | Warn adds an upwind pencil-gradient band, 14 wobbling streaks with curls, pennants/wheat leaning up to about 53° with flutter, and Nib's scarf flicking. |
| F-03 fold | Redesigned as a rounded-arch dark opening, 9→18 px wide within 2 tiles, with folded-back lit/shaded flaps, a warm glow pool and a dashed cut line. When hidden, Nib's eyes and nib tip peek out. No spike. |
| F-04 / F-05 | A key fast-forwards the title intro and still acts. Menus, the underline and `hmenu` multiply `globalAlpha`, so the menu fades in. |
| F-06 | The fall hint now shows on `levelStart{fall}`, after the slide. |
| F-07 | The results key hint sits on a paper backing at H-34. |
| F-10 | `wrapBalanced` (no widows) is used in the ending and story. |
| F-11 | 4-character stamps use two rows of 2 at 15 px; 2-character stamps 17 px with maxWidth. |
| F-13 | The save dedupes and caps `banked` ≤1000, `bonusGiven`/`best` ≤64 levels. |
| agy P2 1–7 | Game-over melody plays once. "地图册" goes to the atlas without `advanceLevel`. The atlas flood chime is driven by `update` (no timer). Wind streaks mirror correctly for dir=-1. The HUD wet dot measures with its own font. `bonusLevel` is consumed by results. `resize` clears previews. Reduced motion drops scraps/speed lines and halves strokes/dust. |
| F-12 | Nothing needed: rendering uses the player position from core. |

Verification: `node --check` all OK. Smoke harness: 10/10 targeted checks pass (F-04, AC-9, P1-1…P1-5, P2-2, game over → continue, victory → ending), 0 errors, 0 NaN. Replays level1–5 + level5-nocoin reach levelComplete. After a replay the keyboard drives the next level and the save is untouched (P1-7). Music fade-token checks pass (P1-6). Audio mock 0 problems. `npm test` 61/61.

## 抛光轮
| 项 | 修复 |
|---|---|
| 1 input repeat | `input.js` 仅在 `!ev.repeat` 时加入 held 集 |
| 2 L1 自坠 | `play.js` 仅 `entry==='fall' && quickReturn` 时显示「回到上一页」卡/提示，不消耗 fall 提示 |
| 3 风线/旗 | 卷尾弧方向按 dir 平滑；旗面倾角 warn→gust 单调递增(0.85→1.0)后渐回，无回弹 |
| 4 阵风密度 | gust 每帧 3 条、更长更粗(1.5–2.8px)；警示带/帘在 gust 期间持续(末 1/3 渐隐) |
| 5 断词/孤行 | `script.js` 为 INTRO/ENDING 增加手排 `rows`(拼接 = 原文，已校验)；溢出时仅该行再平衡换行 |
| 6 换行缓存 | `widgets.layoutRows` 按 font|width|text 缓存；story/ending 全部改用 |

验证：node --check 全部通过；smoke 10/10 PASS，0 error/NaN；replay level1–5 + nocoin 均 levelComplete（level5 之后进结局，故键盘检查为 false 属预期）；audio P1-6 通过；npm test 61/61。
