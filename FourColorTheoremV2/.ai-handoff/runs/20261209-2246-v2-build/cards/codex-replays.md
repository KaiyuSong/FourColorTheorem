# codex · T-replays · done

| 关卡 | 全色晶（帧 / 色晶 / 结果） | 零色晶（帧 / 色晶 / 结果） |
| --- | --- | --- |
| 1 | 2784 / 8 / levelComplete | 1217 / 0 / levelComplete |
| 2 | 1772 / 8 / levelComplete | 1668 / 0 / levelComplete |
| 3 | 2307 / 8 / levelComplete | 1784 / 0 / levelComplete |
| 4 | 3040 / 8 / levelComplete | 2742 / 0 / levelComplete |
| 5 | 2408 / 8 / levelComplete → advanceLevel → victory | 1896 / 0 / levelComplete |

十条固定帧输入回放均零死亡，经 replay CLI --trace 验证。测试检查触旗前集齐、逐帧驱动一致性及第五关胜利。blocked 无，core 修改无。test、coverage、lint 均退出 0。
