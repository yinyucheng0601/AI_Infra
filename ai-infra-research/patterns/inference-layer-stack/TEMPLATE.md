# 推理调用与层栈定位

用于从真实调用定位模型层，再查看层内计算或 KV 场景。 [正式入口](index.html) 使用 [调用绑定](invocation-binding.js) 解析 `model=qwen&invocation=<id>&layer=<index>`，停在调用与层，并开放现有计算图和观测操作。显式调用优先于此前保存的画布状态。普通入口沿用原有默认场景与恢复路径。

| 真实输入 | 代表任务 |
| --- | --- |
| [Qwen Prefill · L0](index.html?model=qwen&invocation=invocation-0&layer=0) | 从实测 Prefill 调用定位第一层，核对整网调用时长和阶段，再打开层内数据流。 |
| [Qwen Decode 1 · L39](index.html?model=qwen&invocation=invocation-1&layer=39) | 通过另一条实测调用定位末层，从 Paged Attention 查看逻辑 Token/Page 与任务，再回到相同调用和层。 |

[实测调用证据](invocation-evidence.json) 来自 [采集数据](../../../layer_stack/inference-profile-data.json)，保留调用 ID、Rank、持续时间与缺失字段。API `select(search,{invocations,layerCount})` 选择绑定并拒绝无效层。细粒度 L2 来自另一次采集，调用绑定保持其独立来源。物理页、页大小和 Token 位置在这份实测中为空。页面配置的逻辑分页通过 [共享 Page/Stack 模块](../paged-attention-graph/page-stack-binding.js) 推导，按场景参数核查。DeepSeek 的 Serving Trace 仍可走原入口。

要生成渐进式推理讲解时，按[换模型与换流程契约](../training-graph/TEMPLATE.md#换模型与换流程)声明阶段和动效锚点。可以用本页作为 Prefill、Decode、调用下钻和证据返回的参考；同一个 KV 对象的跨步关系需要额外绑定，不能从两个独立调用的可见字段自动补出。

运行 `rtk node patterns/paged-attention-graph/verify-template.cjs` 核对正式入口参数、嵌入调用与采集数据、真实两次调用的层定位和 KV 缺失字段。运行工作区的 `rtk node layer_stack/scripts/test-pa-execution.cjs` 验证逻辑 KV、Block/Task 和稳定对象身份。真实浏览器下钻与返回单独验收。
