# AI Infra Pattern 模板批量补齐计划

启动本计划时，目录有 23 个 Pattern。大模型架构图和 Critical Path 时间轴已有正式模板，图元库继续提供共享调用契约。下表覆盖剩余 20 个条目。批次按可共同验证的关系和操作组织。具体合并范围由实际入口、接口和第二个案例决定。

| 批次 | 条目 | 候选模板与共同核查 | 首批代表用例与收口条件 |
| --- | --- | --- | --- |
| 1 · 算子映射与证据核查（6） | `reduction-memory-inspector`、`expand-broadcast-inspector`、`unpack-layout-inspector`、`unpack-case3-inspector`、`scale-broadcast-inspector`、`rmsnorm-residency-reuse` | 先核对输入输出索引、实际地址、局部窗口、配置与源码锚点。Unpack 两个入口优先验证共享契约。广播与驻留若所需操作不同，分别登记适配范围。 | 用 Unpack 常规与边界配置、一个广播案例。选择对象后从逻辑索引定位到搬运或缓存依据，切换配置后重算关系，返回保留上下文。 |
| 2 · 运行、编译与对照（5） | `csa-swimlane`、`memory-inspector`、`pass-error-cases`、`csa-pass-field`、`rsfa-performance-comparison` | 时间轴先查 Critical Path 的时钟、事件与证据契约。Pass 核查前后快照、作用域、诊断与生命周期。RSFA 核查配置、指标与实验基准。按语义区分时间和源码顺序。 | 用 CSA 跨 lane 共轴、一个 Pass 前后变化、一个 RSFA 同基准对照。能回查原事件或快照、定位变化，且丢失的运行数据明确可见。 |
| 3 · 模型层与推理状态（4） | `paged-attention-graph`、`inference-layer-stack`、`pangu-layer-atlas`、`pangu-layer-atlas-2` | 核对计算阶段、层身份、缓存状态和展开联动。两个 Atlas 先查是否共用输入、选择和图元。模型结构、采集运行状态分别绑定。 | 用两个真实层或两份输入检验层切换、状态与张量追踪。确认模型架构图可复用的部分，并单独验证推理或训练新增的状态。 |
| 4 · 并行与硬件拓扑（5） | `training-graph`、`training-visualization-integrated-v2`、`npu-memory-atlas-training`、`atlas-950-anatomy`、`atlas-950-explorer` | 核对逻辑并行组、Rank、设备、物理部件、内存分片和可定位的路径。训练与硬件可分别形成模板，复用正式硬件图元和部件层级。 | 用两组可核查的训练或设备配置。验证分组切换后的归属与端点，以及选择设备后到部件或来源的路径。 |

## 每批的实施顺序

1. **核对真实入口。** 从目录打开实际成品，追到渲染器、数据、证据与配置。记录用户任务、关键关系、必需操作、状态与界面约定。先核对现有模板能否直接绑定，有缺口时检查兼容扩展，仍无法满足才记录新建 Pattern 的依据。历史页面可作为参考，是否能接入以真实接口和数据为准。
2. **先用第二个案例验证可复用性。** 每个拟登记的模板家族选另一份真实数据或配置，用同一绑定接口，或用可回归的变体验证新增能力。用独立参考核对最容易误判的关系。单例保留示例身份和缺口，待第二例补齐后再进入模板验收。
3. **补齐最小契约并注册。** 在已有 Pattern 的 `pattern.json` 登记 `template.id`、`input`、`binding`、入口和可运行实例。 `usageContract` 指向说明适用任务、关系语义、操作状态、正式视觉参考、证据和验收的文档。由一个目录条目用 `templateManifest` 和 `integrationResources.usageContract` 注册，其他实例条目用 `templateRef` 关联。Markdown 目录入口用 `templateEntry` 指定真实 HTML。用 Skill 随附的解析器按 ID 复测。
4. **走通真实入口并复测。** 验证原实例与新增实例的代表路径。记录源码或数据校验、实际渲染和浏览器操作。用未查看实现结论的执行者抽跑每个新模板家族，只给真实请求和输入。首个独立变体用例使用一份未登记模型的源码，覆盖现有架构模板没有的层内结构，并回归 DeepSeek 和 PanGu。
5. **更新目录状态。** 批次交付记录模板 ID、覆盖条目、复用方式、实际入口、样本、验收证据及剩余缺口。分别统计 20 个条目的核查状态及通过第二例、登记、入口复测的模板家族。留作示例或有未核实证据的条目应在缺口中可追踪。

## 第一批实施记录

| 模板 | 覆盖入口 | 当前证据 | 待核 |
| --- | --- | --- | --- |
| [Unpack 索引、地址与任务核查](../ai-infra-research/patterns/unpack-layout-inspector/template.md) | [Unpack Layout](../ai-infra-research/patterns/unpack-layout-inspector/index.html)、[Unpack Case 3](../ai-infra-research/patterns/unpack-case3-inspector/index.html) | 同一固定修订的两份实例共用映射接口。Layout／Expand 原有参考共检查 223,169 个元素。Case 3 用独立 CPU 参考检查 17,391 个元素，索引和数值差异均为 0。两条正式 Unpack 入口通过选取、画布、证据和上下文 DOM 回归。独立 Chrome 在 Case 3 以 `Y3[1,10] → X[1,3,10]` 核对 X +2680 B、Y3 +172 B 及 Task 3/Core 1，关闭源码保持选择。Skill 解析、目录构建与打包校验通过。 | 原 Layout 的 Chrome 复验覆盖 Y2[32] → X[98]、Task 0/Core 2 与源码返回。 |
| [广播索引与证据核查](../ai-infra-research/patterns/expand-broadcast-inspector/template.md) | [Expand](../ai-infra-research/patterns/expand-broadcast-inspector/index.html)、[Scale](../ai-infra-research/patterns/scale-broadcast-inspector/index.html) | 两条入口共用广播绑定。Expand 的独立阶段组合与索引参考通过，核对 6 个源码请求参数范围。Scale 在 4 个配置中核对 1,920 个 CPU FP32 结果，覆盖原 case1、参考变体、参数修改与 bias 开关。正式入口通过 DOM 回归；独立 Chrome 在 Scale 核对轴 0 广播、两路输出关系及 bias 开关。Skill 解析及构建、分发校验通过。 | 原 Expand 的 Chrome 复验覆盖轴 1 单阶段、轴 2 → 轴 0 两阶段及 Workspace 源码。 |
| [归一化缓冲区生命周期](../ai-infra-research/patterns/rmsnorm-residency-reuse/template.md) | [RMSNorm](../ai-infra-research/patterns/rmsnorm-residency-reuse/index.html)、[Fused Add RMSNorm](../ai-infra-research/patterns/rmsnorm-residency-reuse/fused-add.html)、[LayerNormV4](../ai-infra-research/patterns/rmsnorm-residency-reuse/layer-norm-v4.html) | 三条入口共用源码步骤区间绑定。RMSNorm 74 项、Fused Add 1,241 项模型检查通过，三个正式入口分别核对 108、105、14 个源码区间。独立 Chrome 发现并复验 Fused 4×4097 的 `resoFp32Buf`，核对首遍两块覆写同一起点，以及次遍 Add L227 → ×rstd L254 → ×γ L257 → Cast L260 保持同一选择。 | 同次抽跑已复验 RMSNorm 950 的 inQ-0 和 LayerNormV4 的 Key 800 活跃缓冲。区间按源码推导，设备执行仍未验证。 |
| [归约搬运请求与布局](../ai-infra-research/patterns/reduction-memory-inspector/template.md) | [LogSumExp Case 05](../ai-infra-research/patterns/reduction-memory-inspector/index.html)、[Case 06](../ai-infra-research/patterns/reduction-memory-inspector/case6.html) | 同一固定修订的 FP32／FP16 公开案例共用映射接口。独立参考分别核对 390,663 个数学成员，Case 05 的尾组条件模型与 12,773 项上下文检查通过。Case 06 检查 90,153 个额外请求槽，包含 9 个线性偏移超出分配区的槽，并核对 FP16 累加分支为空；正式入口通过选槽、偏移和源码锚点 DOM 检查。独立 Chrome 在 Case 06 核对地址别名、超出分配区及 FP16 累加分支源码。 | 原 Case 05 的 Chrome 复验定位尾组请求 8 列、计算 7 列及写回 28 B，返回保持输出。 |

第一批 6 个条目均已关联模板，独立执行者已按四个代表任务复跑。每个入口的浏览器覆盖按上表记录。

## 第二批实施记录

| 模板 | 覆盖入口 | 当前证据 | 待核 |
| --- | --- | --- | --- |
| [Worker 执行泳道](../ai-infra-research/patterns/csa-swimlane/TEMPLATE.md) | [CSA Execution](../ai-infra-research/patterns/csa-swimlane/index.html) | 同一 CSA run 的 Rank 0、1 独立原始文件走同一绑定，浏览器导入和离线导出共用接口。原文件哈希、每个 Rank 的 4,038 条 Worker 记录和 142 对直接 flow 都已对照。正式入口脚本通过两 Rank 的任务点选、原事件索引、缩放及返回。与 Critical Path 共用时间导航，各 Rank 的 Trace 时钟和请求步骤口径各自处理。独立 Chrome 点选 Rank 1 的 AIC_7 任务并对照原文件 `traceEvents[2918]`，确认事件、时钟和时长。Chrome 另用 Open JSON 导入两份真 Trace，核对 8,076 个渲染对象与 144 条 lane 的公共坐标轴，缩放后返回 Fit。 | 两文件原始时钟需按 Rank 解读。 |
| [同基准性能对照](../ai-infra-research/patterns/rsfa-performance-comparison/TEMPLATE.md) | [RSFA Performance Comparison](../ai-infra-research/patterns/rsfa-performance-comparison/index.html) | 同一固定捕获的 non-causal、causal 两条路径共用绑定。正式入口脚本逐条对照 30 条记录、600 个样本以及 18 个同路径同 case 比率，验证范围包络、median、缺基准时的状态及证据返回。独立 Chrome 切换两路径、avg/median 和原样本，核对同 shape 的各自基线。non-causal 的 BN 也变化，性能差异无法只归因于融合。Chrome 键盘切换对照路径，通过样本面板下载并解析 `rsfa-evidence.json`。 | 跨轮次稳定性需另有捕获。 |

| [Callable 编译阶段与快照证据](../ai-infra-research/patterns/csa-pass-field/TEMPLATE.md) | [qk_pv · P35](../ai-infra-research/patterns/csa-pass-field/index.html#view=compile&callable=qk_pv&pass=35)、[csa_merge_pack_publish · P35](../ai-infra-research/patterns/csa-pass-field/index.html#view=compile&callable=csa_merge_pack_publish&pass=35) | 两个已接入 callable 共用 Pass 绑定。正式产物校验覆盖 102 个阶段绑定、前后快照摘要和 P35 对象及源码隔离；源项目的样本与 callable 验证覆盖注册、入口状态、内存空间和布局。独立 Chrome 切换两个 P35 callable 并核查对象和源码范围，P34/P35 原文件及哈希匹配。 | P35 展开面板展示 after 行号，P34 通过绑定文件追溯。 |

| [Pass 静态地址与生命周期](../ai-infra-research/patterns/memory-inspector/TEMPLATE.md) | [Memory Inspector · MI-01](../ai-infra-research/patterns/memory-inspector/index.html) | 重提取 Pass 32 后逐字段核对正式 HTML 的 38 个函数、697 个 Tile 和 108 个 View。使用同一绑定核对 AIV `online_softmax` 和 AIC `q_proj` 的空间、地址、别名及活跃源码行。目录入口跳转通过。独立 Chrome 切换 `online_softmax · AIV`，点选 Tile 后核对 Vec `[0,64) B`、12 个别名及 L547–L619，关闭后保持函数范围。Chrome 也从 `q_proj · AIC` 的 Mat 选 `t__tile_2`，核对 8192 B 与源码 L835–842，关闭后保留函数。 | 两条范围均为静态 IR 证据。 |
| [编译告警与处理方案对照](../ai-infra-research/patterns/pass-error-cases/TEMPLATE.md) | [Pass Error Cases · CP-01](../ai-infra-research/patterns/pass-error-cases/index.html) | 同一历史报告的「拆分 scope」与「仅分离 buffer」均以融合状态为基线。核对正式产物的四路起始地址、报告的通过及失败结果、入口参数和控件。保留空缺的活跃区间、大小与首次变化 Pass。独立 Chrome 核对两方案的地址与 PASS/FAIL，重置回 74304 基线。 | 两方案刷新都会回到融合态。主因在 PyPTO3-main `Design/pass-error-cases/src/CaseApp.jsx` 的初始化与 URL 序列化。 |

第二批 5 个条目均已关联模板。独立执行者已完成五个家族的代表操作与来源核对。

## 第三批实施记录

| 模板 | 覆盖入口 | 当前证据 | 待核 |
| --- | --- | --- | --- |
| [层叠视图与层内张量定位](../ai-infra-research/patterns/pangu-layer-atlas/TEMPLATE.md) | [Layer Atlas · L0](../ai-infra-research/patterns/pangu-layer-atlas/index.html?layer=0&reference=openpangu-92b)、[Layer Atlas 2 · L2](../ai-infra-research/patterns/pangu-layer-atlas/atlas-2.html?layer=2&observation=in&reference=openpangu-92b) | 两条原始入口共用初始层、观察端点与结构参考绑定。使用固定 OpenPanGu 92B 模型资产核对 L0 DSA/Dense 与 L2 SWA/MoE、Query 关系与源码锚点。正式入口脚本通过参数转发、层选择、张量位置及 L48 无对应主干参考状态。 | 独立试跑完成，见本批小结。 |
| [Paged Attention Task 计算与分页](../ai-infra-research/patterns/paged-attention-graph/TEMPLATE.md) | [正式计算图](<../ai-infra-research/patterns/paged-attention-graph/Design/Toolkit Studio/graph-style-preview.html>) | 硬件运行记录中的输入 512、513 走同一源码分页规则，验证 4→5 Page、1→2 Stack、末页有效 token 128→1 和图节点操作次数。共享分块由层栈逻辑场景复用。 | 独立试跑完成，见本批小结。 |
| [推理调用与层栈定位](../ai-infra-research/patterns/inference-layer-stack/TEMPLATE.md) | [Qwen Prefill · L0](../ai-infra-research/patterns/inference-layer-stack/index.html?model=qwen&invocation=invocation-0&layer=0)、[Qwen Decode 1 · L39](../ai-infra-research/patterns/inference-layer-stack/index.html?model=qwen&invocation=invocation-1&layer=39) | 两次实测调用复用绑定，正式入口脚本验证调用、层序、优先于已保存场景，以及页大小与物理映射缺失字段。共享 PA 逻辑任务回归、硬件打包指纹、目录构建和分发校验通过。 | 独立试跑完成，见本批小结。 |

第三批 4 个条目均已关联模板。本机 Chrome 1440×1000 复测了三组正式入口。PanGu 两条入口能定位 L0、L2，切换输入边界和 Query，打开结构参考后保留原层，并可缩放。Paged Attention 的 512、513 长度分别显示 QK 4、5 次和 Softmax 1、2 次，可展开 QK、查看 MatMul 源码位置并关闭详情。Qwen Prefill L0 与 Decode L39 可进入层内图、展开和收起 PA，再返回原层。保存场景后，普通入口刷新恢复 Qwen 调用、层和视图。显式调用入口仍优先。独立执行者从 PanGu L2 h₂ 进入 SWA，沿两个 Query 分量定位到 `NPUPanguSparseAttention._mla_prolog` 并返回原层。PA 核查两个输入的 QK 和 Softmax 数量及源码。两次 Qwen 调用已点选 Rank 0 / Block 0 / Task 0，再返回原调用与层。

## 第四批实施记录

| 模板 | 覆盖入口 | 当前证据 | 待核 |
| --- | --- | --- | --- |
| [并行组、Rank 与训练内存分片](../ai-infra-research/patterns/training-graph/TEMPLATE.md) | [训练图](../ai-infra-research/patterns/training-graph/index.html)、[训练整合](../ai-infra-research/patterns/npu-memory-atlas/variants/index_training.html)、[NPU 训练内存 Atlas](../ai-infra-research/patterns/npu-memory-atlas/variants/index_comm.html) | 三个正式入口共用可声明轴顺序的 Rank 绑定，保留原宿主编号。以 Megatron-LM 的 TP1/EP4 和 TP2/EP4 测试参数投影到本地 8 Rank，核对组成员和专家范围。训练图 810 个状态、3,840 个部署状态，Atlas 58 项模型检查和训练时钟 2,408 项轮转均通过。目录全量重建通过。Chrome 1440×1000 在三条入口应用 TP1/EP4 与 TP2/EP4，核对固定 8 Rank。训练图验证 Rank 选择后返回，整合入口验证 4 个 EP 成员与 3 条分发连线，内存入口验证 Token 流向和 Rank 5 内存下钻后返回。独立执行者另核对 E2/E5 的分发端点和 E4–E5 分片。 | 1280×720 时打开的 Rank 检查器会盖住计算图返回按钮，关闭检查器可返回。 |
| [Atlas 950 部件定位](../ai-infra-research/patterns/atlas-950-components/TEMPLATE.md) | [Anatomy · 计算机柜](../ai-infra-research/patterns/atlas-950-components/index.html?part=compute-cabinet)、[Explorer · 950DT](../ai-infra-research/patterns/atlas-950-components/explorer.html?part=950dt-package) | 同一绑定接入两个自包含页面。单计算机柜和 950DT 部件身份分别由华为公开资料核对。Chrome 1440×1000 从两个目录入口复测三个定位、空值和未知值，以及 Anatomy 选步、重置和 Explorer 的封装 → Inner → 机柜返回。回环预览和本地文件均已检查。目录构建及分发验证通过。两份实例复用的是部件定位。公开部署规格提供对象语义，页面没有部署配置切换。独立执行者也验证了 Anatomy 机柜 → 封装 → 机柜与 Explorer 的 Inner 返回。 | 两个部件验证同产品的跨视图定位。 |

## 完成度与验收边界

四批 20 个条目已关联 14 个模板家族。将登记、源码或数据回归、实际浏览器操作、独立 Skill 抽跑分别记账。第二例要与模板声称支持的变化一致。同一采集里的两份 Rank 数据、同一模型里的两层或同一设备的两个部件，各自验证了对应维度的复用。

独立架构扩展以任务开始时的模板登记为基线，输入须含模型源码和配置，记录原模板无法表示的具体结构、兼容扩展及 DeepSeek 和 PanGu 回归。现有 Qwen3-14B 已可由主模板解析。它的离线整网验证可做参考，单凭当前登记和交付文档无法确认本计划要求的独立试跑过程。

### 独立模型试跑

[Gemma 2 2B](../ai-infra-research/patterns/model-architecture-gemma2-2b/index.html) 从 Google 发布的模型实现与配置出发。独立执行者用现有模板验证整网、局部和全局 Attention、两种 Softcap、共享权重及源码返回。该案例确认现有模板可直接绑定这些关系。

[Qwen3-Next](../ai-infra-research/patterns/model-architecture-qwen3-next/index.html) 使用此前未登记的模型源码与配置。对照测试重现旧范围切换只移动视图、仍选中上一个 token 的问题。兼容变体从 L2 两条显式状态边分别把卷积窗口和递归矩阵从 `t` 的写回定位到 `t+1` 的读取，也可沿同一关系反向回查。两类状态各有独立源码槽。L3 Full Attention 另用独立 KV 缓存。本机 Chrome 验证切换、源码定位与返回，并复跑 DeepSeek V4.1、PanGu、Qwen3-14B 和 Gemma 2 的原有路径。静态图展示固定源码里的状态依赖。 [版本、源码和验证](../ai-infra-research/patterns/model-architecture-qwen3-next/model_architecture_validation.md) · [L2 状态交接画面](model-architecture-template-evidence/independent-model-trials/qnext-dark-two-token-journey.png) · [L3 KV 画面](model-architecture-template-evidence/independent-model-trials/qnext-light-l3-kv.png)

目录构建、模板解析、Skill 分发包验证及 13 项预览测试通过。源项目的推理设备执行和公开部署未纳入本轮验收。
