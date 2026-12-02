# Gemma 2 2B 源码与模板验证

[打开整网计算架构](index.html) · [呈现与验收规格](visualization-plan.md)

独立输入为 Google 的 `gemma_pytorch`，固定在 `014acb7ac4563a5f77c76d7ff98f31b568c16508`。配置是 `get_model_config("2b-v2")`，采用默认 BF16 配置且 `quant=False`。配置 AST 提取、Python 源码与许可证的 SHA-256、稳定节点及边的源码行号由 [构建脚本](build-model.py) 核查。离线 Inspector 使用同一快照。 [配置与入口](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/config.py#L119-L135) · [配置分派](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/config.py#L312-L325)

| 从画面核查 | 官方依据 |
|---|---|
| 26 层，偶数局部因果、奇数全局因果。实际局部 mask 还取决于调用者传入 `local_mask`；官方 `generate` 路径提供该参数。 | [配置](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/config.py#L119-L135) · [层实例化与逐层缓存](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L468-L506) · [mask 构造](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L669-L679) |
| Attention 先做 Q/K RoPE 和按位置写 K/V。8Q／4KV，按 2 倍扩展 K/V。缩放 QKᵀ 后应用 soft-cap 50，再加 mask 和执行 FP32 softmax。S 是缓存序列长度，局部 4096 是 mask 的范围。 | [Attention](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L224-L338) |
| Attention 与 FFN 均为 pre RMSNorm → 计算 → post RMSNorm → 残差相加。FFN 有独立 Gate / Up 投影，tanh GELU 后逐元素乘，再投影回 2304 维。 | [Decoder](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L394-L458) · [GeGLU](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L193-L212) |
| Embedding 乘 √2304。lookup 与词表投影共用一个参数对象。词表投影对选定输出位置执行，应用 soft-cap 30。贪心返回 capped logits，随机采样分支原地进行温度缩放。图中输出 shape 对应官方 `generate` 每步一个输出位置。 | [模型入口](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L590-L620) · [Sampler](https://github.com/google/gemma_pytorch/blob/014acb7ac4563a5f77c76d7ff98f31b568c16508/gemma/model.py#L35-L88) |

## 模板判定

采用**绑定资产**。Local 和 Global 作为实际层身份、标签和不同 mask 输入映射，Attention 与 GeGLU 用已有模块折叠。两处 soft-cap 的算子、参数和次序均在图上有独立对象。单个共享权重可用两个既有类型的参数边表达，并在 Inspector 返回两个消费者。GeGLU 的乘法以有名称的 Gate OP 和两条实际输入边表达。新增模型绑定和数据声明即可调用既有画布、图元、路由和 Inspector。本案例作为模板实例进入清单，供独立复跑。

## 复跑

- `rtk python3 ai-infra-research/patterns/model-architecture-gemma2-2b/build-model.py --check`
- [共享浏览器回归](../../scripts/verify_model_architecture_template.cjs) 走真实文件入口、相同视口与控件路径。部署状态、设备表现与实际采集精度待运行验证。

Chrome 1280×720 从真实 `file://` 入口通过。总览的共享参数有两个消费者，L0、L1、L25 展开后的 mask、soft-cap 50、GeGLU 输入、残差旁路和源码范围匹配数据，关闭 Inspector 保留相机和展开层。通过深浅主题、无悬空端点、无路由失败和无未解析图元。 [整网](../../../outputs/model-architecture-template-evidence/independent-model-trials/gemma2-dark-overview.png) · [L25 Attention](../../../outputs/model-architecture-template-evidence/independent-model-trials/gemma2-light-l25-attention.png)
