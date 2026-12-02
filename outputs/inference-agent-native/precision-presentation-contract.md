# DeepSeek V4.1 Decode 精度门槛调查

## 开发作业

维护者看到 attention 精度检查的 CI 结果变化，需要判断合并后的 Gate 实际约束，以及是否还需设备重跑。现场路径由 Issue #1680、其报告的 CI 和 PR #1678 终态重建。原型验收要求开发者能定位输出、核查修订和参考输入、发起核查并在返回后继续比较。

## 证据与对象

| 对象 | 身份与口径 | 证据 |
|---|---|---|
| 旧运行记录 | #1675 的 job 126375932416，A5 EP2，rank 1，active rows [:72] | #1680 报告 attention_output 8282/368640，attention_hidden 25039/1474560。CI 原日志待读。 |
| 审查版本 | #1678 的历史 head 974ae4087a849dfe97503a8389a815027f5eedda | #1680 报告参考输入使用 device cache 和 attention_output，关联 job 126411176390。历史 diff 和 CI 原日志待读。 |
| 合并版本 | #1678 最终 head dee3858fdbdd374ca69fa879dd5feeaaeccc522b，merge d02a6bb9b615107cfa42cf7f1d5755dedb091792 | GitHub metadata 与逐文件 patch。最终 diff 保留 per-element atol=0.01、rtol=1/128，只把 attention_output 的异常比例预算从 2% 调至 2.5%，attention_hidden 从 1.5% 调至 2%。 |
| 输出 | attention_output 与 attention_hidden 分别绑定模型、比较器修订、rank、active rows 和运行 ID | 同名输出可以定位同一检查目标，数值只能在同次运行或已核对条件的实验中比较。 |

旧运行的异常比例落在旧、新预算之间。可对旧计数按新预算做静态阈值演算。合并版本实际运行结果需要绑定对应 revision 的设备验证记录。历史两轮 CI 的主机架构和代码基线不同，现有证据无法用于同输入、同输出归因。

## 呈现与调用

主体呈现一条按修订组织的 Gate 变更路径。输出对象保持同一位置和可选择身份。证据表以百分比呈现异常比例与门槛，同时保留准确分子分母。记录状态分为报告、源码确认、演算、缺少验证。源码位置跳转使用固定 head 或 PR diff；运行记录跳转使用 job ID。仅在补齐真实 Trace 后引入时间轴。

| 操作 | 发起上下文 | 更新及验收 |
|---|---|---|
| 选择检查输出 | model、output、比较器 revision、运行 ID、rank | 高亮关联参考与证据；不同 revision 的同名对象可连续核查。 |
| 核查合并版本 | action_id、当前选择、scope_revision、证据 ID | 回放返回 PR 终态 metadata 和 diff 的两个 budget 变更，为合并版本更新证据。 |
| 检查旧数据是否跨越新阈值 | action_id、旧运行 ID、计数及预算 ID | 显式展示静态演算。原始 CI 状态和当前设备验证状态各自保留。 |
| 请求同输入验证 | action_id、输出对象、输入与设备条件 | 缺少固定输入和设备输出时，显示具体缺口及原 CI 链接，等待工程数据。 |
| 返回与处理迟到结果 | action_id、scope_revision、保存的输出和视图位置 | 当前 scope 匹配才更新细节。迟到结果保存在原发起范围，返回后恢复选择。 |

原型以已归档资料回放调查。实际接入需验证工程工具可读 GitHub revision、私有 CI 日志或设备产物，并提供对同一组张量运行两套比较器的能力。

## 来源

- [Issue #1680](https://github.com/hw-native-sys/pypto-lib/issues/1680)
- [PR #1678](https://github.com/hw-native-sys/pypto-lib/pull/1678)
- [报告的旧 CI](https://github.com/hw-native-sys/pypto-lib/actions/runs/41766889722/job/126375932416)
- [报告的历史 head CI](https://github.com/hw-native-sys/pypto-lib/actions/runs/41780614999/job/126411176390)

GitHub Actions Job API 已确认两个 A5 任务的状态。旧失败 job 的 head 为 6aa96e504d9210e4c2010fe76543aa285a9116f9，历史成功 job 的 head 为 974ae4087a849dfe97503a8389a815027f5eedda。精确异常计数及失败日志仍需核对原产物。记录见 precision-ci-metadata.json。
