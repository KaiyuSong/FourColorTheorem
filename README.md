# 四色定理 · Four Color Theorem

一款不能跳跃的纸面解谜平台游戏。在一本被擦除者啃掉颜色的地图册里，你扮演墨线小人 **Nib**，靠走路、爬梯子、下落和躲进地图折痕，把四片两两相邻的土地重新上色。

> 在一本没人记得名字的地图册里，有一页画着四片土地——每一片都和另外三片相邻。

## 下载试玩（Windows）

到本仓库的 **Releases** 页下载 `FourColorTheoremV2-win64.zip`，解压后双击 `FourColorTheoremV2.exe`。不用安装，也不用联网。

第一次运行时，Windows 可能提示“已保护你的电脑”。这是因为程序没有数字签名，点“更多信息”，再点“仍要运行”即可。

## 从源码运行（任意系统）

需要 Node.js 18 或更新版本，没有任何 npm 依赖。

```bash
cd FourColorTheoremV2
npm start            # 浏览器打开 http://127.0.0.1:5173/
```

## 目录

| 路径 | 内容 |
|---|---|
| [`FourColorTheoremV2/`](FourColorTheoremV2/) | **V2（当前版本）**：浏览器游戏源码、测试、打包脚本，详见其中的 README |
| [`Legacy/FourColorTheorem-V1/`](Legacy/FourColorTheorem-V1/) | 原作 V1：C++/SDL2 版（Xcode 工程），作为归档保留，没有改动 |
| [`Legacy/V2-Design-Discussion/`](Legacy/V2-Design-Discussion/) | V2 的设计讨论：三方方案、匿名投票、事实核查和最终报告（[report.md](Legacy/V2-Design-Discussion/report.md)） |

## 关于 V2

- V2 保留了 V1 的全部核心玩法：没有跳跃、梯子、躲门、巡逻敌人、金币，以及四色四关的冰、风、火机制，还有“掉出底部回到上一关”。
- 在此基础上，V2 加入了手感改进、机关预警、故事、合成音乐和纸面手账画风，关卡增加到 5 关。
- 所有画面与声音都由代码即时生成。

V2 由三个 AI 按“联合开发”流程协作完成：

| 负责方 | 分工 |
|---|---|
| Claude（Anthropic） | 美术、界面、声音、叙事、架构 |
| Codex（OpenAI） | 引擎、测试、工具 |
| Antigravity（Google） | 关卡、玩法调校、调研 |
