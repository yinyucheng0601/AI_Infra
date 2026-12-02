# 层叠视图与层内张量定位

用于从模型总览定位某一层，继续核查 Query、输入或输出边界。两个 Atlas 入口共用 [层选择绑定](selection-binding.js)。调用参数为 `layer`、`observation=query|in|out` 及可选的 `reference=openpangu-92b`。显式定位会停在相应层并打开张量详情，沿用原入口的画布、层选择和放大机制。输入与输出分别绑定到当前层前后的边界。

| 实例 | 代表核查 |
| --- | --- |
| [Layer Atlas · L0 Query](index.html?layer=0&reference=openpangu-92b) | L0 为 DSA/Dense。选择 Query 查看正式结构参考中的 Query → Attention Compute 张量，然后返回同一层。 |
| [Layer Atlas 2 · L2 输入](atlas-2.html?layer=2&observation=in&reference=openpangu-92b) | L2 为 SWA/MoE。核对输入边界 h₂，切换 Query 后查看同层的结构参考。再切到 L48，确认该槽位没有 92B 主干输入。 |

[结构参考](reference-data.js) 由已登记的 [OpenPanGu V2 92B 模型资产](../model-architecture-pangu/model_architecture_graph.json) 生成，保留模型 ID、修订、图摘要、层身份和 Query 张量证据。该参考的主干覆盖 L0–L45。Atlas 原场景仍提供 49 层训练观测、采样及 Rank 联动。参考入口不会替换观测数据或把参考配置解释为运行捕获。

入口从同一 checkout 打开原始 `layer_stack` 页面。回环预览通过已配置的 `ai-infra` 来源白名单打开。刷新参考运行 `rtk python3 scripts/build_layer_atlas_reference.py`，检查模式加 `--check`。运行 `rtk node patterns/pangu-layer-atlas/verify-binding.cjs` 核对两个正式入口的路由、真实层对象、Query 关系、边界与未覆盖状态。浏览器实际切层、打开结构参考、返回和缩放单独验收。
