# DeepSeek V4 Pro 架构图解

[打开七步计算图](index.html) · [查看 InfraTech 原图](https://github.com/CalvinXKY/InfraTech/blob/main/models/deepseek_v4/deepseek_v4_architecture.jpg)

InfraTech 的目录介绍了 Pro 和 Flash，高清图的标题指定 **DeepSeek-V4 Pro（1.6T 总参数、49B 激活参数）**。原图中央自下向上给出主干，左右分别展开 HCA 和 CSA，右上展开 Indexer，左上展开 Router 和 Expert。交互图沿用 Training Graph 的自上向下阅读方向，可以在同一层内逐步展开这些局部。

| 播放步骤 | 可以沿图核对的关系 |
|---|---|
| 1 · 模型架构 | L4 的 Attention 和 FFN（MoE）各自读入、更新四路残差，形状均为 [B,T,4,7168]。点「整网」可看嵌入、两组路由层、输出头和 MTP。 |
| 2 · 四路残差 | 每个子层的 HC Pre 根据自己的输入生成 pre、post 和 comb。pre 将四路加权读成一路，post 将子层结果分配回四路，comb 混合四路旁路。 |
| 3 · 混合注意力 | 各层都有 128-token 滑窗。L0、L1 使用 HCA；L2–60 偶数层用 CSA，奇数层用 HCA。128 个 Q 头共享一个 512 维 KV 头。窗口和压缩历史进入同一次注意力计算。 |
| 4 · KV 压缩 | C4A 每 4 个 token 产生一个条目，通过重叠计算最多汇聚相邻两组的 8 个位置。C128A 每 128 个 token 汇聚一个独立组。Prefill 使用当前块 KV，Decode 更新窗口环，满组才追加压缩条目。 |
| 5 · 历史选择 | CSA 的 Indexer 自有 128 维压缩键，按 64 个头的加权分数选最多 1024 个可见位置，据此读取 512 维主 KV。HCA 直接生成所有已完成且因果可见的组号。 |
| 6 · 专家路由 | L0–2 用冻结的 Token ID 表决定 6 个专家编号。L3–60 给门控分数加偏置再取 Top‑6。两种路由都从原始分数取权重，归一化后乘 2.5。每个 token 另过一个共享专家，专家内部宽度为 7168 → 3072 → 7168。 |
| 7 · 输出与 MTP | 主干最后经 HC Head、RMSNorm 和词表投影输出 logits。MTP 用主干隐藏态和 token 嵌入作为输入，有自己的投影与 Block，共用嵌入和词表权重。可切换查看两个输出。 |

第 4 步可在「输入投影」「状态更新」「门控池化」和「池化写回」之间切换。蓝紫分段对应切片来源，池化沿位置轴逐通道执行。Decode 状态图按 pos=126、127、128 对齐滑窗写入、压缩组进度和主缓存槽号。pos=127 写满组时，C4A 写槽 159，C128A 写槽 128。下一个位置回绕覆盖滑窗槽 0，压缩历史保留。写回视图沿用同一位置；Prefill 以两个完整组和一个尾部位置为例。其他步骤可对焦系数矩阵、Q/KV、索引打分、专家选择与 FFN、词表读出及 MTP 融合；点击图元可查看该计算的源码位置。Decode 视图显示 KV 与分数的实际缓冲槽位；Prefill 视图显示完整组的批量计算。图中缓冲区形状按单个 batch 项标注。C4A 的两行分别对应前后 512 通道，四列对应四个位置；拼接后的 8 格保留前组 P0–P3 与当前组 C0–C3 的颜色和顺序。C128A 的 128 格逐一对应组内位置，Decode 视图定位到组满时写入的第 127 号槽。

**原图中的两个边界。** 中央的「3 × Hash」和「58 × MoE」描述的是专家编号的选择方式，两组层都执行 MoE。Pro 配置共有 62 个压缩比条目，主干 L0–60 里有 30 个 4 和 31 个 128。末尾的 0 属于 MTP L61，表示纯滑窗。原图将 MTP 放在 LM Head 上方，官方代码中 MTP 是可单独调用的分支，主干 logits 无需先经过 MTP。[官方配置](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/b5968e9190ef611bbf34a7229255be88a0e937c1/config.json) · [Transformer 与 MTP](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/b5968e9190ef611bbf34a7229255be88a0e937c1/inference/model.py#L738)

**表示与复用。** 播放、逐步展开、节点动效、四路暗灰残差、Tensor 与 KV 图元通过 V4.1 walkthrough 已接入的共享实现绘制。专家区使用 NPU Memory Atlas 的 Router、Dispatch、专家阵列和汇总结构。每页展示 8 组 × 8 位专家，六页覆盖 384 位。分组、Rank 和高亮的 6 条路径是展示输入。实际每个 token 的专家编号由权重和输入决定。[官方 MoE 实现](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/b5968e9190ef611bbf34a7229255be88a0e937c1/inference/model.py#L546)

图元可点开对应的 Pro 源码。页面资产随本地 Pattern 加载，外部链接用于回查原图和代码。所读原图的 SHA-256 为 `598355478f6f8e2f522878ec580a603c47ff956fd7fe228540bacdbb2702f7f3`。
