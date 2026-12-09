# FourColorTheorem V2 正向验收

按 plan.md §10 执行，Windows PowerShell / Node v26.13.1。8 项通过、1 项不通过、4 项需红队。表中探针位于 evidence/verify/，命令从项目根目录运行。

| AC 编号 | 结论 | 命令 | 退出码 | 证据摘要 |
| --- | --- | --- | --- | --- |
| AC-1 | 通过 | `npm.cmd test` | 0 | 58/58 通过，0 失败、0 跳过。含 lint 单测、10 条回放和 tooling 测试。 |
| AC-2 | 通过 | `npm.cmd run coverage` | 0 | core 行 100.00%、函数 99.02%、分支 99.39%。 |
| AC-3 | 通过 | `npm.cmd run lint` | 0 | 五关均 reachable=yes、nocoin=yes、phases=ok。L 到旗依次为 10、3、6、6，零警告。 |
| AC-4 | 需红队 | `npm.cmd run build`；`node <evidence>/http.mjs preview`（启动 `npm.cmd run preview`）；`node <evidence>/probe.mjs play` | 0 / 0 / 0 | 构建报告 48 个文件。5174 的 HTML、47 个模块和 build-info JSON 均 200，MIME 正确。真实浏览器完整游玩待确认。 |
| AC-5 | 需红队 | `npm.cmd start`；`node <evidence>/http.mjs source`（启动 `node scripts/serve.mjs . --port 0`）；`node <evidence>/probe.mjs replay` | 1 / 0 / 0 | 默认 5173 已有监听进程，新启动返回 EADDRINUSE。独立端口的 HTML、47 个模块及第一关回放 JSON 均通过 HTTP 状态和 MIME 检查。实际入口在 Node 中从既有 5173 读取回放 JSON，经 createReplayDriver 进入第一关结算。Chrome 画面待确认。 |
| AC-6 | 通过 | 对 10 个文件逐个运行 `node scripts/replay.mjs tests/replays/<file>.json`；`node <evidence>/probe.mjs static` | 全部 0 | 五条主回放均完成且各收 8 个色晶，五条无色晶回放均完成且收集 0。第五关实际回放达到 levelComplete 后，advanceLevel 进入 victory。 |
| AC-7 | 需红队 | Chrome 尝试加载 5173 的 `?replay=level1`；`node <evidence>/probe.mjs play` | 浏览器读取超时 / 0 | 实际 dist 入口加替身 Canvas/DOM 走过标题、故事、Esc 跳过、第一关、结算。Esc 暂停和恢复、R 重开、M 静音、约 3:2 缩放和 DPR 2 像素尺寸均有断言。结算使用真实回放输入注入 core 并派发事件。真人操作、控制台与清晰度需复测。 |
| AC-8 | 通过 | `npm.cmd test`；`rg -n assert -g '*test.mjs' tests`（断言核对） | 0 / 0 | fall、door、ice、wind、fire、lives、coins 各有断言，分别验证掉底退关、藏身免疫、冰滑、风与火的相位切换、命耗尽后重开及全收集加一命。 |
| AC-9 | 不通过 | `node <evidence>/probe.mjs card control`；`node <evidence>/probe.mjs card press` | 0 / 0 | 两组 debug=false，同帧对照组标题卡笔记仍被绘制，按 C 组提前消失。两组保持 playing。退出 0 表示成功复现差异。 |
| AC-10 | 需红队 | `node <evidence>/probe.mjs play` | 0 | 第一关结算写入 unlocked=1。共享替身 localStorage 重启实际入口后，继续进入第二关，第一关选关面板绘制有效完成印章。损坏 JSON 回退默认进度。真实浏览器刷新和存储待确认。 |
| AC-11 | 通过 | `git -c core.excludesFile=<evidence>/empty-ignore status --porcelain=v1 --untracked-files=all -- ../FourColorTheorem/`；`rg` 扫描 src、scripts、tests（表达式见下方） | 0 / 1 | V1 Git 状态输出为空。绝对路径扫描零命中。 |
| AC-12 | 通过 | `node <evidence>/probe.mjs static`；`Test-Path node_modules`；`rg` 扫描 index.html 和 src（表达式见下方）；两个 HTTP 探针 | 0 / False / 0 / 0 | package.json 无四类依赖字段。无 node_modules 时验证命令可运行。网络相关命中只有本地回放 fetch、提示文案中的 loopback 地址和内嵌 SVG 的命名空间。模块图无外部 import。 |
| AC-13 | 通过 | `node <evidence>/probe.mjs static`；`rg` 扫描结局措辞（表达式见下方） | 0 / 1 | 中英文关名和笔记共 20 个字段逐字匹配 §7.2。结局只说这一页需要四色，并将一般问题留给另一本书。证明措辞扫描零命中。 |

```powershell
rg -n '\b[A-Za-z]:(?:\\|/)|/Users/|/home/' src scripts tests
rg -n 'https?://|@import|@font-face|fetch\(|new Image|WebSocket|XMLHttpRequest|\burl\(' index.html src
rg -n '证明|\bprov(e[ds]?|ing)\b' src/story src/ui/ending.js
```

绝对路径表达式使用盘符边界，排除了日志字符串冒号后的 JS 换行转义。rg 退出 1 表示零命中。

## 问题分级

- **P0 / P1** 无已证实问题。
- **P2 · AC-9** `src/ui/play.js:110` 在判断 C 的调试动作之前处理通用按键收卡。正常模式进入第一关，标题卡出现约半秒后按 C，可提前收起标题卡。
- **P2 · 验证环境** 5173 已被占用，既有进程保持运行。BrowserOS Neo 技能文件读取被拒，Chrome 浏览器控制接口不可用，桌面控制读取窗口状态也超时。

## 预览 import 图与回放

从 HTML 递归检查静态 import、re-export 和字面量动态 import。入口可达 46 个模块、157 条引用边，另外直接检查未从入口引用的 rng.js。47 个 JS 均为 200 text/javascript，页面为 200 text/html，build-info 为 200 application/json。见 [预览逐项响应](evidence/verify/preview.log) 和 [源码逐项响应](evidence/verify/source.log)。

| 关 | 主线帧数 / 色晶 | 无色晶帧数 / 色晶 |
| --- | --- | --- |
| 1 | 2784 / 8 | 1217 / 0 |
| 2 | 1772 / 8 | 1668 / 0 |
| 3 | 2307 / 8 | 1784 / 0 |
| 4 | 3040 / 8 | 2742 / 0 |
| 5 | 2408 / 8 | 1896 / 0 |

保留 dist/、本报告及验收证据。项目源码、脚本、测试、HTML、package.json 和 V1 未修改。
