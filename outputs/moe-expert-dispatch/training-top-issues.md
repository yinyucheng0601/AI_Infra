# 大模型训练 Top 12 痛点

跟踪范围为 [训练调查 Demo](index.html)。覆盖按现有入口能否定位问题并核查证据判断。当前数据为 Atlas 回放与合成样本，具体口径见 [实现与验收记录](visualization-plan.md)。

当前进度为 7 项已覆盖、1 项部分覆盖、4 项待实现。

| # | 痛点 | 状态 | 已有证据与待补项 |
|---|---|---|---|
| 1 | Loss 异常 | 已覆盖 | 「Loss 异常」展示 S16 突增。点「看梯度」定位同一合成 Run 的 L11 · Step 16。待补震荡、不收敛和 Rank 级证据。 |
| 2 | 梯度异常 | 已覆盖 | Layer × Step 矩阵覆盖梯度爆炸、消失与选中单元的分布。待补 NaN 样本。 |
| 3 | 精度问题 | 待实现 | 同一输入下对照 BF16／FP16 与参考精度，定位 Activation、Gradient 或权重误差首次放大的位置。 |
| 4 | 算子性能问题 | 已覆盖 | 从 Rank 拖尾的 R38 计算段定位 L19 的 `PROJ_DGRAD`，对照同形状 BF16 Kernel 耗时并核算拖尾贡献。待补实测 Trace 和对应的实现／Pass 版本。 |
| 5 | Layer 性能不均 | 待实现 | Layer Stack 可浏览层结构。待补逐层耗时、计算量及训练 Step 的关键路径。 |
| 6 | Rank 负载不均 | 已覆盖 | 「Rank 拖尾」以 Step 8 的 16 Rank DP 同步为例，可从 R38 告警查到跨 Rank 就绪时间与等待区间，并对照 Token 数。待补实测全步 Trace。 |
| 7 | 通信瓶颈 | 部分覆盖 | 已有逻辑 Token 流量和 Dispatch 等待。待补 collective 字节数、耗时和有效带宽。 |
| 8 | 计算通信无法重叠 | 已覆盖 | 「Dispatch 晚到」可定位依赖等待，对照同等 Token 负载下的正常推进。待补整步与跨 Rank 覆盖。 |
| 9 | 内存压力 | 已覆盖 | 可定位 HBM 低余量 Rank，查看分项账本和步内趋势。待接入 OOM 失败现场和 Checkpoint 对照。 |
| 10 | MoE 负载不均 | 已覆盖 | 可从热点 Rank／Expert 回查 Router 命中、Token 与来源 Rank。 |
| 11 | 长序列问题 | 待实现 | 对照 Sequence Length 或 CP 配置，查看 Attention、通信量及 Activation 峰值。 |
| 12 | 集群问题 | 待实现 | 已有 Rank 物理排布。待补 Rank 到设备／链路的映射，以及 HCCS、RoCE 或灵衢的故障证据。 |
