# Qwen3-Next · 两个 Decode token 的状态交接

[打开整网与 Decode 状态图](index.html) · [操作与验收规格](visualization-plan.md)

用 Qwen 的 `9c7f2fb` 模型配置及 Transformers 的 `a7ed3bd` 实现。构建锁定本地快照哈希，图元 Inspector 跳转到本地行范围。模型配置来自 Hugging Face 固定版本的 raw 页面。 [Qwen 配置](https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct/blob/9c7f2fbe84465e40164a94cc16cd30b6999b0cc7/config.json) · [Transformers 配置](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/configuration_qwen3_next.py#L123-L133)

| 核对点 | 源码依据 |
|---|---|
| 48 层中每四层的最后一层是 Full Attention，L2 为 Gated DeltaNet，L3 为 Full Attention。MoE 配置为 512 路由专家、选 10 加共享专家。 | [层分派与 FFN 实例化](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L957-L977) |
| L2 卷积路径的单 token 快速分支要求卷积状态存在、长度 1、未记录回滚历史。参考实现 concat 旧窗与新 QKV，再原地保留最后 4 个槽，形状为 `[B,8192,4]`。下一 token 以同一层和 slot 读取上一步结果。 | [卷积分支](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L396-L408) · [原地更新](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L321-L336) |
| Recurrent 路径读取旧矩阵 `[B,32,128,128]`，在长度 1 且矩阵已初始化时，用 β 和 g 做衰减及 Delta Update，以 Q 读取更新后的矩阵。更新矩阵写回另一状态槽，供下一 token 从该槽读回。Z 来自原投影，门控输出阶段使用。 | [单 token 分支与门控](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L719-L783) · [参考递推实现](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L566-L630) · [写回与 Z Gate](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L842-L855) |
| L3 Full Attention 为 Q/K/V 投影、RoPE、更新本层 K/V 序列、因果 GQA、输出 sigmoid gate 路径。DynamicLayer 在序列轴追加键和值，各形状为 `[B,2,S,256]`。 | [Full Attention forward](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/models/qwen3_next/modeling_qwen3_next.py#L259-L304) · [缓存类型映射](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/cache_utils.py#L1488-L1499) · [DynamicLayer 追加](https://github.com/huggingface/transformers/blob/a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7/src/transformers/cache_utils.py#L124-L138) |

## 模板判断

已有静态模板能显示两份计算模块和两条独立的 canonical 状态边。原范围选择只展开并适配目标节点，在选择下一 token 时仍选中旧 token 的状态，源码 Inspector 也停在原端。采用兼容扩展：按声明显示两步及各 token 定位范围，优先沿显式 carry 边选择另一端，围绕新 token 适配，Inspector 保持打开状态并同步到新端。关闭 Inspector 时保留选择和视角。原模型继续使用既有范围定位。

从正常入口选择 L2，在「更多」中打开「两步状态交接」。选择左侧 Conv Window · t 或 Recurrent Matrix · t，再切换至 Decode token t+1，可沿对应交接边到右侧的读取端。用源码 Inspector 确认该状态的缓存槽。对照 L3 Full Attention / KV。源码证明逻辑缓存更新，运行中的请求、算子实现选择、采集指标和设备尚未验证。

运行 `rtk python3 ai-infra-research/patterns/model-architecture-qwen3-next/build-model.py --check` 检查源文件和离线包，再运行[共享浏览器回归](../../scripts/verify_model_architecture_template.cjs)。

Chrome 1280×720 从真实 `file://` 入口通过。两条交接线各有 canonical 端点。关闭 Inspector 保留 token、状态、展开和相机。L3 的 K/V Cache 可检查独立追加实现。DeepSeek V4.1、OpenPanGu V2、Qwen3-14B 和 Gemma 2 2B 同轮通过。 [L2 两步交接](../../../outputs/model-architecture-template-evidence/independent-model-trials/qnext-dark-two-token-journey.png) · [L3 独立 KV](../../../outputs/model-architecture-template-evidence/independent-model-trials/qnext-light-l3-kv.png)
