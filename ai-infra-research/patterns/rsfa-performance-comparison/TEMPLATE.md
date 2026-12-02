# 同基准性能对照

用于从同一份实验捕获中核查实现收益、退化和观测波动。 [正式入口](index.html) 将 [固定实验原始数据](source/ablation_raw_data.json) 按路径、case、实现绑定到同一比率轴。来源、计时单位、数据文件与修订需要与实验记录一致。

使用 [PerformanceComparison.bind(rows)](comparison-binding.js) 绑定路径 `mode`、配置 `case`、实现 `variant`、耗时记录和样本。`select({mode,reference,metric,threshold})` 返回成对比较及缺少有效对照的数据。只在同路径、同 case 配对，每次使用相同耗时口径。源平均值保留，median 由样本重算。区间为 `[当前 min / 对照 max, 当前 max / 对照 min]`。范围跨 1 标记需复测。BM/BN 由来源记录给出，数值变化可以包含 tiling 差异。

| 实验路径 | 代表核查 |
| --- | --- |
| non-causal | 同 case 的 fused 对 baseline 有 6 组，切换口径、查看原始样本、回到图上原选择。 |
| causal | 同 case 有 12 组，覆盖 fused 的退化和边界波动，并包含 fused_split 组。回查原样本和 BM/BN，确认没有使用另一条路径的基准。 |

接入新捕获时先核对测量口径与配置兼容性，按 [原型构建器](../../prototypes/rsfa-performance-trial/build.py) 保存原始记录与哈希，再生成 `model.js`。入口可复用同口径的比率、波动、样本和证据操作。变更统计口径、输入单位或基准语义时更新对应适配规则。当前两个案例为同一捕获下的两条路径，跨轮次和设备稳定性需要对应的测量。

验收用原型的 `verify.cjs` 独立核对源记录、两个路径的分母、范围和选取证据。运行目录构建后传 `--catalog` 复测正式入口脚本。真实浏览器布局、菜单键盘路径和下载行为分别记录。
