# Layer Stack Demo 版本登记

| 用途 | 状态 | 本地入口 |
| --- | --- | --- |
| 训练 | 最终版 | [训练可视化](../ai-infra-research/patterns/npu-memory-atlas/variants/index_training.html) |
| 推理 | 当前版 | [Inference Layer Stack](inference-layer-stack.html) |
| 训练 | `archived` | [PanGu Layer Stack](pangu-layer-stack.html) |
| 训练 | `archived` | [PanGu Layer Stack 独立版](pangu-layer-stack-standalone.html) |
| 训练 | `archived` | [PanGu Layer Atlas](pangu-layer-stack_副本.html) |
| 训练 | `archived` | [PanGu Layer Atlas 2](pangu-layer-stack_2.html) |

2.5D 层栈通过 [共享吸附几何](layer-neighbor-dock.js) 计算前后层位移。用 `rtk python3 layer_stack/scripts/sync-layer-neighbor-dock.py` 同步独立 HTML 和演示文稿副本，添加 `--check` 可核对产物。
