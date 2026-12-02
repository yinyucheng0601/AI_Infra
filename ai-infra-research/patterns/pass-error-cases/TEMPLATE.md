# 编译告警与处理方案对照

用于从 [CP-01 正式入口](index.html#case=CP-01&node=allocation.74304) 核查 4 路 scale 的 UB 起始地址、共同基线及方案结果。数据来自 [Issue #1723 的历史报告](https://github.com/hw-native-sys/pypto/issues/1723)，内嵌于收录 HTML。运行 `rtk node case-binding.js <separate|materialized>`，读取同一产物中的两个方案。 `bindComparison(data,variant)` 按 head 对齐地址，按地址分组，并保留报告的精度结果和来源。

| 方案 | 共用基线 | 公开记录 |
| --- | --- | --- |
| `separate` · 拆分 mix_x scope | 融合 scope 的 4 路均指向 74304 | 拆分后 4 个独立地址，报告精度通过。 |
| `materialized` · 仅分离 buffer | 同一融合 scope 基线 | 地址分离，报告结果仍失败。 |

正式页面从融合状态开始。选择 UB 绑定或打开「选择处理方案」，分别查看差异、应用对应方案，核查四路地址与结果，再回到基线。应用使用历史记录中的方案状态。地址是报告的起点，区间大小、活跃范围和首次发生地址变化的 Pass 保持未知。参考 Pass 导航可用于讨论排查顺序。逐 Pass 证据使用有真实快照的输入。

新增报告先固定基线、对象身份、方案及结果，再接入唯一来源项目构建。运行 `rtk node verify-binding.cjs` 核对正式 HTML 的指纹、两个方案、入口参数与证据边界。实际页面的应用和返回操作单独验收。
