# 推理调查的 Agent-native 可视化

Agent 在调查中遇到需要开发者判断的工程对象时，打开能定位它的视图。开发者选中对象、缩小范围或指定比较基线，操作形成下一次调查的结构化输入。返回结果保留发起时的对象、数据版本和验证条件，在原视图上更新证据。

## 开发者作业

以下路径由公开记录重建，实际角色分工、频率和操作成本待验证。

| 角色与情境 | 任务 → 子任务 → 决策 → 操作 → 验证 |
|---|---|
| 模型维护者审查 Decode CI | 判断精度 Gate 是否仍覆盖预期输出 → 核对 comparator、reference 和预算 → 区分报告的历史 head 与最终合并版本 → 选择输出并追到 PR diff 与 CI → 以同组输入、设备输出核查两套判据，需要合并 revision 的 CI 或设备产物。[Issue #1680](https://github.com/hw-native-sys/pypto-lib/issues/1680) |
| Serving 开发者评估 DP 放置 | 解释吞吐、尾延迟和抢占变化 → 对齐 admission、dispatch、DP group、execution slot → 判断观测是否足以归因 → 选择慢组，核查 workload、prefix hit 与 per-rank timing → 在等价配置、输入和统计口径下复测。[Issue #325](https://github.com/hw-native-sys/pypto-serving/issues/325) |
| 模型和 Serving 开发者联查 MTP | 确认 Greedy 输出是否分叉 → 固定 committed prefix 和生成配置 → 分开检查窗口发布与目标 logits → 从首次分叉回看该步 cache/row → 同设备串行回放 AR 与 MTP，核对 token 序列和 logits。[Issue #161](https://github.com/hw-native-sys/pypto-serving/issues/161) |
| Runtime 与 Serving 开发者核查分层缓存 | 验证前缀在物理页回收后仍能完整恢复 → 查内容身份、owner、tier 和必需成员 → 判断可恢复边界 → 检查 LOAD、引用保护和完成事件 → 用正确输出、真实页复用和异常退出记录验收。[Issue #328](https://github.com/hw-native-sys/pypto-serving/issues/328) |

## 跨层对象关系

| 范围 | 身份、状态与关联前提 |
|---|---|
| Serving → Runtime | 请求以 capture 与 request/admission ID 标识，进入 Prefill、Decode、完成或抢占。Dispatch 由捕获实例、step 和 slot 限定。只有显式关联键可连接请求和 dispatch。 |
| Runtime → 部署 | 逻辑 DP/cache group 与 TP rank 成员来自运行配置或部署映射，调度选组属于运行记录。设备、Host 与 rank 的配置映射需要版本范围。跨 rank 时序需要时钟域与对齐口径。 |
| Serving → 内存与通信 | Prefix 内容身份独立于物理页，页以 owner、设备、页 ID 和 generation 区分。Restore 证据需要成员、发生阶段和实际完成状态。P/D transport 与本地缓存层使用分别记录的执行路径。 |
| 模型 → OP | 用模型版本、层实例和 OP 路径定位预期执行。运行记录需要可证实的名称映射连接到逻辑 OP。精度输出按 comparator revision、case、rank 和 active rows 判定。 |
| OP → 编译与 ISA | Pass 快照以编译实例和 Pass 序号定位。算子调用与 IR、Tile 指令的关系须由编译产物或源码证明。Tile buffer 的地址复用判定依赖分配范围与生命周期。 |
| 编译 → Runtime | 用编译产物指纹、运行配置及 name map 连接函数与任务。依赖图声明的边及设备时序观测各自保存。任务运行区间需要采集实例、时间单位和 clock domain。 |
| Runtime → 性能指标 | TTFT、TPOT、吞吐和 task duration 保存测量窗口、分母、采样、设备与版本。只有口径相同的记录进入定量对照。 |

范围来源为 repository-readmes.json 中的公开仓库入口、社区案例以及现有 Runtime Evidence Guide。运行时映射需逐案补齐。静态架构、工程推导、观测和参考架构分别携带来源类型。

## 工具与调用条件

| 现有工具 | 可供 Agent 使用的输入与输出 | 完成条件 |
|---|---|---|
| PyPTO3 Toolkit | 消费 chip_swimlane_records.json、deps.json、name_map、Pass dump；已有泳道、依赖图、IR Diff、Memory Map | 检查数据同批、Toolkit 与 simpler 兼容。发行仓提供 VSIX 和文档，扩展源码及自动化 API 仍需核查。 |
| pypto-user Skills | generate-ir-trace、incore-profiling、setup-and-run 组织执行步骤 | 从消费仓确认参数、平台、依赖和硬件权限；记录实际命令、退出状态和产物。 |
| task-submit | 向共享 Ascend 主机提交作业 | 需要可用队列、设备与权限；发起试验前固定版本、输入、设备、验证和资源范围。 |
| Runtime DFX 与 Serving 指标 | 导出或消费 task / request 级记录与聚合数据 | 先确认采集已启用并保留 capture ID、版本、单位、采样及丢失信息。 |
| Golden Validation | 用固定数据、参考实现、比较器及容差产生可复核的结果 | 确认 reference 数据血缘、每 rank 判据和当前修订。缺张量输入或设备产物时保留待验证状态。 |

## 机会与优先范围

| 候选能力 | 决定与验证依据 |
|---|---|
| 精度验证 | 首轮交付参考血缘、门槛修订与结果回写。已有明确的 PR 终态 diff 和可复查的 Issue 计数。 |
| 跨层性能归因、请求负载均衡、调度决策 | 合并为 placement → dispatch → group cost 的调查。优先取得有对应 ID 的真实采集，再重用请求泳道及拓扑。 |
| 观测完整性、同步来源 | 成为跨层调查的证据前提。Agent 先检查采集覆盖、校时与身份映射，缺失时返回具体补采项。 |
| KV Cache 状态 | 保留 State Atlas 假设。重点检查合法恢复边界、所需成员和页面 generation，待拿到分层恢复记录。 |
| 投机解码 | 保留首次分叉对照。以相同 committed prefix 对齐 AR/MTP，优先取得 token、logits 和窗口记录。 |
| 多轮调优实验 | Experiment Lineage 先用于正确性判据和测量条件版本化，后续扩至具有可重复样本的性能对照。 |
| 专家动态放置 | 待验证独立用户需求与可读取的 token-to-expert、rank、重放置记录。当前 DP 放置证据可以验证请求级路径。 |

Evidence Alignment 作为视图调用前提保留，每条跨层关联都可检查身份键、捕获范围和证据。首轮精度案例验证 Agent 发起与开发者选择这两种调用入口，随后验证请求级调查能否复用相同的操作协议。频率、成本和实际工具增益待开发者验证。

## 人机交互协议

Agent 输入包含 task、scope、对象 ID、数据 revision、来源与待回答问题。存在稳定对象以及可核查依据时，按任务调用对照、关系视图或泳道。开发者选择后返回对象与范围，比较操作须同时给出两侧基线及口径。Agent 返回 action ID、scope revision、证据引用、新渲染数据和缺口。仅匹配的结果更新当前视图，迟到结果可回到原发起范围查看。证据不足时提示缺失字段或产物，执行失败时保留已见证据并提供针对同一范围的重试。

## 设计文档能支持的映射

| 固定 revision 的设计资料 | 调查使用条件 |
|---|---|
| Serving 设计目标与实现计划 | 提供预期的 Prefill、Decode、KV Cache 与分布式运行时职责。计划中的 L2 占位函数是该文档的前提。当前服务是否走这条路径需检查 Serving 对应 revision 的实现与运行记录。 |
| machine hierarchy 与 distributed runtime 设计 | 可为逻辑层级及 HostWorker / DistWorker 提供术语。实际 DP group、rank、Host 与设备关联须使用部署配置，概念层级无法给出运行放置。 |
| runtime_async | 可用异步提交与完成区分待核查状态。原型应要求关联 ID、设备或文件 I/O 的实际完成记录，尤其适用于前缀缓存恢复和取消。 |
| tensor_layout | 可解释按 tile 连续的设计条件。遇到具体传输时仍需核对 tile_shape、布局、地址、对齐与实际指令。 |
| decode_fwd 范例 | 文档以生成的 C++ 和 DSL 为上下游，具备将 scope 绑定到代码位置的结构。循环上界只适用于该生成版本，可用于静态次数分析。实际执行次数负责由观测证据证明。 |

七份摘录及 blob SHA 见 pinned-design-documents.json。摘要保留设计目标、参考架构和生成代码分析的来源类型。

## 社区讨论对作业路径的修订

- **MTP 分叉。** 调查先跑同路径重复基线，再解释 AR 与 MTP 差异。维护者更正了早期的同步 MTP 可重复性判断。后续固定版本的 A2/A3 小规模复测中，AR 本身也出现序列波动，核心答案核查与逐 token 复现得出了不同的验收状态。对照视图应展示实验日期、版本、验收口径和同路径重复样本。[更正记录](https://github.com/hw-native-sys/pypto-serving/issues/161#issuecomment-5302373081) · [A2/A3 复测](https://github.com/hw-native-sys/pypto-serving/issues/161#issuecomment-5391624964)
- **前缀缓存恢复。** DDR PR #319 已合并，PR 说明记录了指定版本自然 HBM 回收后实际 DDR LOAD、跨 TP owner 的共享 LOAD 取消及正常清退。SSD PR #327 仍开放。视图可在恢复边界和所有者上定位上述验证，DDR OFF/ON 收益仍要有受控对照，持续 pin 压力和设备故障恢复仍有缺口。[DDR PR](https://github.com/hw-native-sys/pypto-serving/pull/319) · [SSD PR](https://github.com/hw-native-sys/pypto-serving/pull/327)
