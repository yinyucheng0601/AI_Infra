# DPLB 放置决策与设备耗时调查

Serving 性能工程师从 DPLB OFF／ON 的吞吐、token 延迟和抢占变化出发，追查请求被放入哪个 DP group、实际有哪些工作进入 dispatch，以及设备占用如何变化。

| 调查动作 | 数据前提 | 呈现与判断 |
|---|---|---|
| 选中一次 admission | PR #347 提供按 request UID 与 admission epoch 记录的 Host capture，含候选排序、prefix hit、容量限制与选择结果 | 打开候选组对照。先核对 completeness manifest 与丢失计数。 |
| 追到实际调度范围 | PR #358 记录 scheduled-load snapshot，通过 Step、execution slot 与 pipeline generation 贯穿 IPC | 展开实际参与的请求、TP 成员及有效 token。计划负载和实际参与分别标明。 |
| 核查设备耗时 | PR #359 的 adapter 消费 raw chip swimlane 和 runtime identity sidecar，核对 owner、chip rank、run、dispatch、group、slot 和 generation | 按 rank-local clock 对并发执行区间取并集，保留覆盖状态。该 adapter 计算 dispatch 耗时。SWA／CSA／HCA 与 layer ID 提供语义定位，算子独立耗时需要进一步测量。 |
| 比较两侧 | 同模型、硬件、输入负载、采样口径下的两个 capture | 核对匹配请求和覆盖。Host 证据可单独解释放置，缺少 sidecar 时设备归因待补。 |

PR #336、#347、#358 和 #359 在社区快照中均开放。#359 报告 69 事件 profile trace 和八 rank join，实际任务产物尚未取得。聚合收益只能作为此案的调查起点。

Agent 在设备输入通过校验后调用已有推理请求或多核泳道。Action 携带 capture、request UID／epoch、group、step、invocation、slot、generation 与比较基线。结果带 scope revision、每 rank 覆盖、来源和单位。迟到结果归档回原 dispatch。出现缺失或者冲突键时提示具体字段，并保留 Host 调查上下文。

- [Issue #325](https://github.com/hw-native-sys/pypto-serving/issues/325)
- [Host placement capture](https://github.com/hw-native-sys/pypto-serving/pull/347)
- [Scheduled-load bridge](https://github.com/hw-native-sys/pypto-serving/pull/358)
- [设备时序 adapter](https://github.com/hw-native-sys/pypto-serving/pull/359)
