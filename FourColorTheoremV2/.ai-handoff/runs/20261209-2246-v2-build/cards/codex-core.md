# Codex · T-core / T-tooling

- 实现确定性 60Hz core、JSDoc 类型、关卡解析、进度与事件、逐帧回放，以及零依赖 serve/build/lint/replay 工具。单测使用独立 fixtures。
- Node 26.13.1 下 `npm.cmd test` 与 `npm.cmd run coverage` 均退出 0，42/42 通过。core 行 100.00%、函数 99.02%、分支 99.38%，满足 AC-2。PowerShell 拦截 npm.ps1，因此用 npm.cmd。
- 冻结公开接口无变更。Lint 将连续安全的整个 600 帧半段视为足以容纳两个 30 帧窗口。
- 正式关卡入口尚未生成时，lint/build 均以清晰错误退出。构建和 HTTP 服务已用临时 fixtures 验证；正式关卡 lint、完整构建和十条回放留待集成。
