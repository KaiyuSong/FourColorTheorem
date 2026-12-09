# Red Team Report — Four Color Theorem V2

- Executor: claude:opus (red team; did not write the code). Read-only on the project; this file is the only one written inside it.
- Date: 2026-12-09/10. Target: `http://127.0.0.1:5173/` (dev server; the orchestrator restarted it mid-run, and every test that overlapped the restart was re-run).
- Method: local headless Chrome 158 (`--headless=new --remote-debugging-port=9333`), driven over raw CDP with Node 26's global `WebSocket`. Keys are real `Input.dispatchKeyEvent` events. Screenshots come from `Page.captureScreenshot`, and I opened every one I cite. Console and exceptions come from `Runtime.exceptionThrown` and `Runtime.consoleAPICalled` (warn/error) and `Log.entryAdded`.
- Scripts and evidence are in `C:\Users\alber\AppData\Local\Temp\claude\8eadfbae44583127\ee84f9c2-8a4d-4018-8a03-afe90f3007f5\scratchpad\redteam\` (below, `RT\` is short for this path). Screenshots are in `RT\shots\`.
- `npm test`: 58/58 pass. `git status` shows only the untracked `.ai-team/` and `FourColorTheoremV2/`, so `FourColorTheorem/` is untouched.

## Summary verdict

**PASS with one P1. No P0.** In every scenario, including 25 s of random key-mashing, corrupt or throwing storage, and resizes during transitions, there was not a single console error or uncaught exception. The core rules match plan §2.4 when measured in a real browser. The game looks good: a coherent paper-atlas style, a consistent four-color palette, clean CJK/Latin typography, crisp scaling at DPR 1–3. It also plays well: a forgiving, readable stealth platformer with fair telegraphs.

**The missing-title report is a capture artifact.** The title appears by about 1.0–1.5 s and is fully legible. The orchestrator's empty screenshot reproduces with Chrome's CLI `--screenshot --virtual-time-budget=9000`. In that mode the page captures after only a few animation frames (`RT\shots\cli_title_vtb9000.png`: no title, and the blots are a dot). That capture also exposed a real small bug: the menu ignores its fade-in alpha, so it appears before the title (F-05).

The one P1 is level design: in levels 2, 4 and 5 there is a bottomless pit 1–2 tiles left of the spawn point. Walking left from the start drops you out of the world and back to the previous page. Holding Left through a quick-return can loop you there again.

## Findings

| ID | Sev | Finding | Repro | Evidence | Suspected location |
|---|---|---|---|---|---|
| F-01 | **P1** | **Bottomless pit next to the spawn in L2, L4 and L5.** In each level, walking left 1–2 tiles from `S` falls out of the bottom. That triggers the fall-back to the previous level's `L` (no life lost, but a long detour). Worse, after finishing the previous page on a quick return you reappear at `S`, so if you are still holding ←, you drop straight back. I hit exactly this loop: L2 → fall → L1 → flag → quick advance → L2 → fall again. It breaks the "landing points are safe" intent (design-inputs P36, plan §3.4 "落点安全"), and lint does not catch it because it only checks the spawn tile itself. | `?` with save unlocked≥1 → atlas → L2 → hold ←. Or `RT\t5_fall.mjs` (held ← through the quick return). | `t5_fall.mjs` output: `at flag? {"phase":"transition","level":1,"x":0,"y":643,"quick":true}`, i.e. back in L2 and immediately falling again at x=0. Map rows: L2 row 18/19 col 0 = `.`; L4 row 19 col 0 = `.`; L5 rows 19 cols 0–1 = `..` | `src/levels/level2.js` rows 18–19; `level4.js` row 19; `level5.js` row 19. `scripts/lint-levels.mjs` could add a check for "no fall-out within N tiles of S/L". |
| F-02 | P2 | **The wind warning in the scene is very subtle.** During the 0.6 s warn, the pennants tilt and faint pencil lines appear on the left edge, but at normal size it is hard to see. The HUD vane and the audio carry the cue. Research #7 wanted the main cue in the scene. | `?` → L3, watch one wind cycle | `RT\shots\wind_warn.png` vs `RT\shots\wind_gust.png`. Timing is correct: phases `warn@228 → gust@264 → calm@300` (36-frame warn). | `src/render/fx.js` / `particles.js` wind warn visuals |
| F-03 | P2 | **The fold (door) reads like a white spike or pencil, not a hiding place.** It is a 6 px white flap with a pointed tip, thinner than Nib. The "opens when Nib is within 2 tiles" slit is at most 3.2 px and was not visible in my close-up. New players may avoid doors because they look like a hazard. | L1, stand next to a door | `RT\shots\door_near.png`, `RT\shots\door_hidden.png` (zoom ×3) | `src/render/sprites.js:471-500` `drawDoor` (`w = open*3.2`) |
| F-04 | P2 | **The first key on the title screen is swallowed** whenever the title is (re-)entered, for 1.2 s: it only fast-forwards the intro. After Esc from the atlas, or after the ending, pressing Enter on "继续" does nothing the first time. | Title → ↓ → Enter (atlas) → Esc → Enter quickly | `t3_manual.mjs` output: `continue -> {"scenes":["title"]...}` after one Enter | `src/ui/title.js:415` (`if (t < 1.2) { t = 2.6; return; }`). Suggest: only on the first boot, or fast-forward and also act. |
| F-05 | P2 | **The title menu ignores its fade-in.** `menu()` sets `globalAlpha` absolutely, so the menu is fully opaque at t=0 while the title is still being written in. This is why the CLI screenshot shows the menu but no title. | Look at the title at t≈0.2–1 s | `RT\shots\cli_title_vtb9000.png`, `RT\shots\title_1000.png` (menu fully visible, key hints still faint) | `src/ui/widgets.js:131` (`ctx.globalAlpha = it.disabled ? 0.35 : 1` should multiply) |
| F-06 | P2 | The fall-slide label `↓ 青苔原` is drawn on top of the bottom hint text "你跌回了上一页——…", so the two overlap. | L2 → fall into a pit | `RT\shots\fall_l2_slide.png` | `src/render/renderer.js:448` `beginFallSlide` label position vs `ui/play.js:148-157` hint |
| F-07 | P2 | The "Enter 继续" key hint on the results screen sits on the level's ground strip at y≈610 and is barely legible (light text on mid-green). | Finish any level | `RT\shots\results_l1_allcoins.png`, `RT\shots\rp_level5_end.png` | `src/ui/results.js` `keyHint(... H - 30 ...)`. Give it a paper backing or move it inside the note. |
| F-08 | P2 | R after a fall restarts the *previous* level (correct per spec: the "current" level) and clears `quickReturn`. A player who pressed R by reflex loses the quick-return shortcut and has to replay that page in full, with a results screen. | L2 → fall → press R | `t10_spam.mjs` output: after the fall plus R, `level:0, x:72, quick:false` | `src/core/game.js:83-90`. Possibly intended, but consider "R = restart the page you fell from". |
| F-09 | P2 | Lives are not saved. Reloading refills to 10, and an earned +1 (11) is lost on reload. The bonus can't be re-earned (correct), but a reload is a free refill after near-game-over. | All-coins L1 → lives 11 → reload → 10 | `t7_bonus.mjs`: `run1 lives 11`, after reload `run2 lives 10, ev:["levelComplete"]` | `src/game/save.js` (no lives field). Design choice; document it or persist it. |
| F-10 | P2 | The ending text has a widow: "…一种 / 也不能少。" wraps with two characters on their own line. | Reach the ending | `RT\shots\ending_14s.png` | `src/ui/ending.js` wrap width |
| F-11 | P2 | Stamp labels ("色晶齐全", "一笔未错") touch or overflow the stamp ring. | Results / atlas | `RT\shots\results_l1_allcoins.png`, `RT\shots\atlas_all.png` | `src/ui/widgets.js:172` `stamp` font size |
| F-12 | P2 | Dying while returning through a previous page respawns you at that page's `S`, not near its `L`. This is a harsh penalty on the detour (plan-conformant). | L2 → fall → die on L1 | Code reading | `src/core/game.js:185` |
| F-13 | P2 | The save accepts unbounded arrays: a 200,000-entry `banked` loaded fine (no crash), but there is no cap. | `RT\t8_storage.mjs` case `huge` | Output: `banked:200000`, no errors | `src/game/save.js:324` |
| F-14 | P2 | No touch controls. At 390×844 the game scales correctly, but it can't be played on a phone. | Viewport 390×844 | `RT\shots\resize_390x844.png` | Out of scope per the plan; noting it only. |

## Acceptance and rule checks (evidence for each pass)

| Check | Result | Evidence |
|---|---|---|
| Title shows big title, EN subtitle, tagline, menu | PASS. Title starts writing at about 0.2 s and is complete by about 1.6 s; underline by 2.4 s. | `RT\shots\title_1000.png`, `title_2000.png`, `title_9000.png` |
| Title → story (read-through: 6 presses, typewriter then next) → L1 | PASS. `seenIntro:true` is written. | `t2_flow.mjs`: `story presses 6 … "seenIntro":true`; `story_step0..5.png` |
| Story skip with Esc | PASS (the first t2 run skipped via Esc straight into play) | `t2_flow` run 1 |
| Esc / P pause and resume; sim frozen while paused | PASS. Pause→frames advanced **0** in 0.5 s. P toggles; Esc toggles. | `t2_flow.mjs` output; `RT\shots\pause.png` |
| R restart | PASS (x 153 → 72, frames reset) | `t2_flow.mjs` |
| M mute, persisted across reload | PASS. Save `settings.muted:true`; after reload `muted:true`. | `t2_flow.mjs` |
| C without `?debug=1` does nothing | PASS (phase stays `playing`, level 0). With `?debug=1`, C goes to `levelComplete`. | `t2_flow.mjs`, `t6_rules.mjs debugC` |
| Manual (real-key, closed-loop) play of L1 to the flag | PASS. 0 deaths, 48.4 s. Hid in a fold while the Eraser walked past. Results shown. | `t3_manual.mjs`; `RT\shots\results_l1_manual.png` |
| Results → next page; save written; reload → atlas shows L1 colored; "继续" enters L2 | PASS (continue needs a 2nd Enter, see F-04) | `RT\shots\atlas_after_l1.png`; save `unlocked:1` |
| `?replay=level1..5` and `level3-nocoin` reach `levelComplete` in-browser | PASS, all 6. Coins 8/8 (nocoin 0/8), 0 deaths, no errors. | `RT\replays.log`; `RT\shots\rp_level*_*.png` |
| Fall from L2 → L1 `L` (13,5), lives unchanged, pending coin kept, quick return | PASS: `lives 10`, `pending {"1":["L2:c19,17"]}`, landed x=424 (=col 13). Quick return → L2 shows coin 1/8. Quick completion does not write the save. | `t5_fall.mjs`; `RT\shots\fall_l1_card.png` |
| Fall in L1 → back to own `S`, pending kept, stats kept | PASS | `t5_fall.mjs`: `L1 fall to self … x:72, pending {"0":["L1:c9,8"]…}, coins [1,8]` |
| Fold hiding immune to Erasers | PASS. Eraser came within **3.9 px** of the hidden player; still `playing`, 0 deaths. | `t6_rules.mjs door` |
| Fold hiding immune to wind | PASS. Hidden x 360 → 360 through a gust. Exposed: pushed 105 px in 0.5 s (≈210 px/s). | `t6_rules.mjs door` |
| Ice slide | PASS. Ice vmax 336 (2× of 168). Slides 115 px (~3.6 tiles) after release vs 3 px on paper. | `t6_rules.mjs ice` |
| Wind warning before gust | PASS. warn is exactly 36 frames (0.6 s) before every gust. | `t6_rules.mjs wind` |
| Fire warning before ignition | PASS. `warn@274 → on@310` (36 frames). Visuals: ash → glowing sparks → flames. | `RT\shots\fire_zoom_off/warn/on.png` |
| 10 lives → game over → current level restarts with 10 | PASS. 10 real-key deaths in L4 fire. Game-over scene, then Enter → L4 start, lives 10, deaths 0. | `t6_rules.mjs gameover`; `RT\shots\gameover.png` |
| All coins → +1 life, once only, even after reload | PASS. Run 1: `allCoins, extraLife:11`, `bonusGiven:[0]`. After reload, the same all-coin run gives no `extraLife`. | `t7_bonus.mjs` |
| Ending does not claim the theorem is proven; text matches plan §7.4 | PASS. Verbatim §7.4. "至于是不是每一张地图…另一本书里的故事". Grep finds no 证明/prove/proof in UI or story. | `RT\shots\ending_14s.png`, `credits_9s.png`; grep |
| Atlas after all 5 levels | PASS (four regions plus junction flag colored) | `RT\shots\atlas_all.png` |

## Abuse results (all PASS, zero console errors)

- **Opposite keys:** holding ←+→ gives no movement (x 71, idle). Releasing ← while still holding → walks right normally. (`t9_abuse.mjs`)
- **Key mashing:** 955 random down/up events over 25 s (arrows, WASD, Space, E, Esc, P, R, M, C, Enter). The game ended in a valid `playing` state with no errors (`RT\shots\after_mash.png`).
- **Pausing during dying:** stays `dying` and frozen while paused, then resumes and respawns. R during dying: lives 8 → 8 (no double charge).
- **Spamming action, R and E during the fall transition:** safe (R is ignored in `transition`, then applies after landing; see F-08). Spamming Space, Enter, Esc, R and P during level-complete advances exactly one level (no double advance).
- **Tab hidden for 5 s:** `document.hidden=true`, **1 frame** simulated, auto-paused. On return there is no time jump and no spiral of death (0.25 s cap, max 5 steps). A synthetic visibilitychange or blur also pauses, and held keys are cleared (dx 0 after resume, so no stuck key).
- **Corrupt save:** `{bad`, version 2, `null`, `[]`, `"hello"`, negative and float values, wrong types, and `unlocked:1e9` with a 200k-entry `banked` and junk `bonusGiven`/`best`. All boot to the title, sanitized (`unlocked` capped at 99 → playable max L5). Atlas navigation is fine.
- **localStorage getter throwing (SecurityError) and setItem throwing (QuotaExceeded):** boots, plays, mute works, no errors.
- **AudioContext before a gesture:** not created (`unlocked:false`, no ctx); it is created on the first keydown.
- **Resizing mid page-turn** (1280×720@2, 800×600, 390×844@3, 300×200, 1920×1080): letterboxed, aspect kept, crisp (`RT\shots\resize_1280x720_dpr2.png`, `resize_800x600.png`, `resize_390x844.png`; canvas backing store = CSS × DPR).
- **Rapid scene changes** (60 presses cycling Enter, Esc, ↓ and Space across title, atlas and play): consistent stack, no errors.

## Visual review

- **Title** (`title_9000.png`): complete and handsome. Brush 四色定理 with an ink underline, an italic English subtitle, a tagline, four watercolor blots, and Nib strolling a ruled line. The title is not missing or faint; it animates in from 0.2 to 1.6 s. Only the menu fade is wrong (F-05).
- **Story** (`story_step*.png`): the atlas illustration with four mutually adjacent regions, plus a pinned lined note with typewriter text. CJK wraps cleanly and the EN italics are readable.
- **Levels** (`rp_level1_02.png` … `rp_level5_01.png`, `play_l1.png`): a strong cohesive identity. Each level is tinted with its own color (moss, frost, wheat, ember), and L5 mixes all four. Ruler ladders with tick numbers are lovely and readable. Coins are clear teardrops in the level color, with banked ones shown as dashed shells. Erasers are readable, with a "!" turn telegraph (`fall_l2_slide.png`). Fire is readable in all three states. Wind is weak (F-02). Doors are weak (F-03).
- **HUD:** lives, coins, mechanic badge (vane or ember), level name and timer are clear, and there is no clipping. The timer runs while the title card covers the screen (minor).
- **Title card** (`play_l1_card.png`): good. The large 青苔原 crowds "Mossland" slightly.
- **Pause, results, game over, atlas, ending and credits:** consistent paper-note language. The palette stays consistent across scenes. Text overlaps: F-06, F-07, F-10, F-11.

## Fun and feel (as a player)

- **Controls:** responsive. Acceleration to top speed is near-instant, stops are crisp, and ladder snapping is generous (I never missed a ladder from a closed-loop walk). Fold entry with a 6-frame buffer felt reliable. Ice feels slippery but predictable, and the fold "emergency brake" is a nice touch.
- **Difficulty and fairness:** L1 is gentle. Erasers telegraph turns, and fire and wind telegraph 0.6 s ahead with sound plus visuals. Death costs little (45 frames, near-instant respawn, 1 s of invulnerability). The real unfairness is F-01 (spawn pits) and, to a lesser degree, F-12 (dying on the detour page sends you to its start).
- **Pacing:** levels take roughly 30–50 s for a skilled run. The title card, results and atlas flood give satisfying beats. Without jumping the game is about timing and reading, and the hide-and-wait rhythm works. The risk is that it feels samey by L3, because there are few verbs. L5's mixed mechanics make a good finale.

### Top 5 improvements

1. **Fill the spawn-adjacent pits in L2, L4 and L5** (or wall col 0), and add a lint rule: no fall-out within 3 tiles of `S`/`L` (F-01).
2. **Make the wind warning unmistakable in the scene:** a screen-edge pencil-streak band, grass and pennants bending hard, and Nib's scarf flicking (F-02).
3. **Redesign the fold so it reads as a safe opening:** wider, with a visible dark slit that clearly opens within 2 tiles and an inviting glow, not a spike silhouette (F-03).
4. **Respect player input on the title:** don't swallow the first key, and fade the menu in with the title (F-04, F-05).
5. **Soften the fall-back penalty:** on the detour page, respawn at `L` (or a checkpoint) instead of `S`, and/or make R from the detour page restart the page you fell from (F-08, F-12).

## 复验第1轮

The setup is unchanged: real headless Chrome 158, real keys over CDP, read-only on the project. New scripts are `RT\r1.mjs`, `r1b.mjs`–`r1e.mjs`, and the regression log is `RT\r1_regress.log`. New screenshots are `RT\shots\r1_*.png`, plus a re-shot `rp_level*`, `wind_*`, `door_*`, `fall_*`, `results_*` and `ending_*`. The round-0 screenshots are kept in `RT\shots\r0\` and `RT\shots\r0rp\`.

- `npm test`: **61/61 pass**.
- `npm run lint`: 5/5 OK.
- Console: **no errors or exceptions in any scenario**.

**Verdict: no P0 or P1 remains.** Two new P2s are listed at the end.

### Round-0 findings

| ID | Status | Evidence |
|---|---|---|
| F-01 (P1) spawn pits L2/L4/L5 | **FIXED** | `r1.mjs pits`: holding ← for 2.5 s from S stays on the same level in L2, L4 and L5. Row 19 col 0 (and L2 row 18) are now solid. `t5_fall.mjs` re-run: after the quick return, still holding ← on L2 stays at x=0 (wall), so the fall loop is gone. Note: lint has no new "no fall-out near S/L" rule, so this is fixed in data only. |
| F-02 wind warning subtle | **FIXED** (warning); see NEW-1 | `wind_warn.png`: a curtain of long pencil wind lines sweeps in from the left edge across the whole height and is unmistakable. Timing is unchanged: warn 36 f → gust (`t6_rules wind`). |
| F-03 fold looks like a spike | **FIXED** | `door_near.png`: a paper arch with a dark opening, which reads as a doorway. `door_hidden.png`: Nib's two eyes glow inside the dark slit. In-level (`rp_level2_00.png`, `rp_level5_02.png`) doors are clearly distinct from hazards. |
| F-04 first title key swallowed | **FIXED** | `r1d.mjs`: atlas → Esc → **one** Enter goes straight to `play`. `t3_manual` regression: "继续" with a single Enter → L2. |
| F-05 menu ignores fade | **FIXED** | `widgets.js:131` now multiplies alpha. `r1_title_700ms.png`: the menu is faint while the title is still being written. `r1_title_full.png`: complete. |
| F-06 fall label overlaps hint | **FIXED** | `fall_l2_slide.png`: only `↓ 青苔原` during the slide. The hint now appears after the slide (`play.js:132`). |
| F-07 results "Enter 继续" unreadable | **FIXED** | `results_l1_allcoins.png`: the key hint now sits on a paper chip and is clearly legible. |
| F-08 R after a fall restarts the detour page | Unchanged (P2, accepted as spec) | `t10_spam.mjs`: fall → R → `level:0, quick:false` |
| F-09 lives not saved | Unchanged (accepted design) | `t7_bonus.mjs`: 11 → reload → 10. The bonus is still given once only: `bonusGiven:[0]`, no `extraLife` on the second run. |
| F-10 ending widow | **Partly fixed** (P2) | `ending_14s.png`: the two-character widow is gone, but the line now breaks inside a word: "…所以这一 / 页，恰好需要…" (see NEW-2). |
| F-11 stamp text overflow | **FIXED** | `results_l1_allcoins.png`: "色晶/齐全" and "一笔/未错" are stacked on two lines inside the rings. |
| F-12 dying on the detour page → S | **FIXED** (Codex core) | `r1.mjs f12`: L2 → fall to L1 (x=424, the L cell) → killed by an Eraser → respawn **x=424 y=164 (L)**, lives 9, still `quick:true`. `game.js:62,188`. |
| F-13 unbounded save arrays | **FIXED** | `t8_storage huge`: 200k `banked` → capped at **1000**. `bonusGiven` filtered to `[0..4]`. No errors. |
| F-14 no touch controls | Unchanged (out of scope) | — |

### AC-9 and the seven P1 fixes from review-frontend-agy

| Item | Status | Evidence |
|---|---|---|
| AC-9: C without `?debug=1` does nothing, including on the title card | **PASS** | `r1_ac9_card_after_C.png`: the card is still fully shown 0.7 s after pressing C. The control (`r1_ac9_card_after_R.png`) shows that R dismisses the card. State unchanged (`playing`, L1). C is filtered globally in `main.js` before `audio.unlock` and scenes. With `?debug=1`, C → `levelComplete` (`t6_rules debugC`). |
| 1. Pause freezes visuals, no jitter | **PASS** | `r1.mjs pause`: paused for 0.7 s, `renderer.time` advanced **0.000**. The world region (x 0–290) is **pixel-identical** across two captures 700 ms apart. Pausing during the fall slide: phase stays `transition` for 1.5 s, and the slide resumes after unpausing (`r1_pause_during_fall.png`). |
| 2. No held-key leak after pause or menus | **PASS** | Hidden in a fold → Esc → **Space** on "继续" → still `hidden:true` (no `doorExit`). Story → play with → still physically held → x stays at 72 for 0.6 s (`r1b.mjs`). The player has to re-press, which is acceptable. |
| 3. R and game-over restart clear stains | **PASS** | `r1_stain_dying.png` shows the ink splat. Pressing R mid-death gives `r1_stain_R_during_dying.png` with a clean floor. Game over → "蘸墨重来" → clean (`r1_after_gameover_continue.png`, lives 10). |
| 4. Replaying a cleared level from the atlas shows it colored | **PASS** | Fresh save → all-coin L1 → results → "地图册" → re-enter L1 → `r1_replay_cleared_L1.png` shows saturated (colored) ground and dashed coin shells. Compare with the uncolored first play in `r0\…play_l1.png`. |
| 5. HUD-click pause blocked during levelComplete | **PASS** | A click at (950,10) within the 1 s flood → stack stays `["play"]`, then results appear normally. The same click during normal play → `["play","pause"]`. |
| 6. BGM survives the quick-return level change | **PASS (code-verified)** | `music.js:155` clears `fadeTimer` on every `play()`, and `fadeOut` now nulls `songName`, so the same song restarts. The music instance isn't reachable from the page, so I couldn't measure this at runtime; the quick-return flow itself runs without errors (`t5_fall.mjs`). |
| 7. Replay driver released | **PASS** | `?replay=level1` → results → Enter → L2: holding → for 0.5 s moves +86 px (keyboard works at once). `?replay=level2` → Esc → open L1: idle drift **0** over 1 s (the old driver no longer steers), and → moves +65 px. |

### Regression (all PASS, no errors)

- **Replays in the browser:** level1–5 and level3-nocoin all reach `levelComplete` (8/8 coins, 0 deaths; nocoin 0/8). See `r1_regress.log`.
- **Full keyboard flow** (`t3_manual.mjs`): a real-key closed-loop playthrough of L1 (hiding twice in folds) → results → save `unlocked:1` → reload → atlas shows L1 colored → "继续" → L2.
- **Abuse** (`t9_abuse.mjs`, `t10_spam.mjs`):
  - Opposite keys and key-mashing (842 events).
  - Pausing or pressing R during dying (lives are not double-charged).
  - Spamming during the fall and level-complete.
  - Tab hidden for 5 s (2 frames simulated, auto-paused).
  - Blur and synthetic visibilitychange.
  - No stuck keys.
  - Resizing mid-transition.
  - Rapid scene changes.
- **Storage** (`t8_storage.mjs`): every corrupt variant, plus throwing getter and throwing setItem, boots cleanly.
- **Rules re-checked:** fall-back keeps lives and pending coins; fold immunity to Erasers and wind; game over restarts the current level; the all-coins bonus is given once.

### Fresh aesthetic pass

- **Title** (`r1_title_full.png`): unchanged and lovely. The menu now fades in after the brush title.
- **Levels** (`rp_level1..5_*.png`): cohesive per-level watercolor tints. The new arch folds improve readability a lot: you can see at a glance where to hide. L5's mixed tiles look rich without getting noisy. Fire states are clear.
- **Wind:** the warning curtain is strong and readable (`wind_warn.png`).
- **Results, atlas and ending:** polished. Stamps are legible and the key chip is readable.

### New issues

| ID | Sev | Finding | Evidence | Location |
|---|---|---|---|---|
| NEW-1 | P2 | **The gust is visually weaker than its warning.** During the actual gust (the dangerous 0.6 s) the screen shows only a few thin, sparse diagonal streaks. The warn phase shows a dense curtain. The visual intensity is inverted; Nib's shove and the audio still make it obvious in play. Suggest making the gust streaks at least as dense as the warning curtain, faster and longer. | `r1_wind_gust_mid.png` (320 ms into the gust) vs `wind_warn.png` | `src/render/fx.js` / `particles.js` gust streaks |
| NEW-2 | P2 | The ending text wraps inside a word: "所以这一 / 页". Use a manual line break, or a wrap rule that keeps "这一页" together. | `ending_14s.png` | `src/ui/ending.js` wrap |
