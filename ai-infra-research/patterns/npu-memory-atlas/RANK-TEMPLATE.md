# 并行组、Rank 与训练内存分片

用于定位某层、专家和参数分片所属的 Rank，并复核 TP/EP 同组成员。接入 [Rank 坐标绑定](../training-graph/rank-pattern/coordinate-binding.js) 的 `bind(dimensions,order)`，按从快到慢的轴顺序编码或解码 Rank。宿主提供模型层范围、并行组规则、参数及设备映射。保持算子和分片对象的稳定 ID。

| 正式入口 | 宿主能力 |
| --- | --- |
| [训练可视化整合新版](variants/index_training.html) | 层栈、专家图和 Rank 互相定位；沿内存视图核查当前层分片及通信。 |
| [NPU 训练内存与 EP 通信](variants/index_comm.html) | 从 Rank 总览进入单 Rank 的内存类别、参数和通信组，通过配置切换重新绑定。 |

[渐进训练图](../training-graph/TEMPLATE.md) 也消费同一个坐标绑定，训练图采用 `TP → PP → CP → EP → 专家副本`。两个 Atlas 采用 `TP → EP → 专家副本 → CP → PP`，保留各自既有 Rank 编号。训练图的专家权重展示含 TP 切分，Atlas 的专家权重采用宿主 ETP1 口径。组成员及专家归属通过配置推导，实际设备位置、时间、内存分配与传输需要额外证据。

[两个验证配置](../training-graph/rank-pattern/validation-configs.json) 取上游 Megatron-LM 测试中的 TP1/EP4 与 TP2/EP4。投影到本地 8 Rank、PP1、CP1 的训练视图。测试参数中的 TP/EP 来自测试源码，层尺寸、Rank 编号规则和分片展示来自本地宿主，分别保留来源。逐项核对三条入口的 TP/EP 成员、不同轴顺序及专家范围。运行 `rtk node patterns/training-graph/rank-pattern/verify-template.cjs`，并复测训练图部署、Atlas 模型与训练时钟。浏览器内的配置应用、连线、选取和返回单独验收。
