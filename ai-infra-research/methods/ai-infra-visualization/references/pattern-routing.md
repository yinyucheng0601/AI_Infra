# 全域 Pattern 路由与验收

以 `catalog/assets.json` 的当前 Pattern 条目和具体入口为选型依据。优先查正式目录，再按任务检查相关 Knowledge 与项目实现。入口可能是跳转页或 Markdown 说明，须继续找到实际页面及脚本。没有新的浏览器验收时，只记录已做的检查。

设计参考限于 `reviewed` 或 `validated` 的卡片及其收录页面。核对使用的具体版本与状态，用户明确否决的内容排除在外。同模板的试跑页、归档页、测试截图可用于技术核查或复盘。用户指定此类页面为修改目标时仍在原入口工作。目录收录、脚本通过、用户对新版本的验收分别记录。

先按用户要完成的判断选候选家族，再用登记解析实际入口。组合 Pattern 时用有证据的稳定对象 ID 保持选择上下文。每条跨视图关系都须有对应数据；新的浏览器验收以实际操作记录为准。

## 模板查找与调用

用户给了目录 Pattern 时，用 `--asset <Pattern ID>` 选择原实例。用户给了任务和输入时，按下表取候选家族 ID；命中多个候选，按主要判断和手头证据筛选。未知家族可省略 ID 列出全部登记，也可从目录的 `type=pattern` 及相关项目查找。

```sh
rtk python3 ai-infra-research/methods/ai-infra-visualization/scripts/resolve_template.py --asset atlas-950-explorer
rtk python3 ai-infra-research/methods/ai-infra-visualization/scripts/resolve_template.py worker-core-trace-swimlane
```

[解析脚本](../scripts/resolve_template.py) 接受 `--library <AI_Infra 或 ai-infra-research 目录>`。独立子 Skill 的 ZIP 自带共用路由与解析脚本，完整解压并传入资产 checkout 即可调用。只安装子 Skill 目录时，也可运行 checkout 中的共用脚本。登记来自 `catalog/assets.json` 的 `templateManifest`、`templateRef` 与 `templateEntry`。

- 读解析结果的 `contract` 和 `manifest`，以返回路径为准。契约可能叫 `template.md` 或 `TEMPLATE.md`。
- 指定 Pattern 时先打开 `selectedInstance.entry`，其 `data` 是这个实例的登记数据。此时顶层 `assetId` 和 `entry` 同样指向所选实例，`familyAssetId` 和 `familyEntry` 保留模板登记条目与通用入口。`catalogEntry` 可能是说明页，`entry` 可能转发到原宿主。
- 按家族查询时，顶层 `entry` 是通用入口。按 `instances[].assetId` 和 `label` 选择同时在模板清单和当前目录登记的页面，成对使用其 `entry` 和 `data`。例如 Qwen3-14B、Fused Add RMSNorm、LogSumExp Case 06 是卡片子入口。`catalogInstances` 只列独立卡片。
- `referencePages` 列出同卡片下另行收录、未绑定本模板的页面。打开具体页面时保留 `params` 查询参数。例如 `--asset training-graph` 的「推理 DS V4 Pro」可参考 Decode 压缩状态，数据接入要核对该页实现，不能套用训练模板的绑定接口。
- 按 `input`、`binding` 和契约中的参数接入本次证据。在工作记录交接所选家族/实例、输入及来源、绑定参数、必需操作和实际验证结果。绑定资产、兼容扩展或新建 Pattern 的决定来自真实入口和必需关系。缺 checkout 时列出需要的资产与可继续核查的范围。
- 把第二例检验的变化写具体。两个 Rank、两层、两种部件各自覆盖不同维度。一并核对原实例与本次实例的定位、证据、返回。CP-01 当前的方案切换在会话内验收，刷新会回到融合基线。

### 算子映射与缓冲区

调用 `operator-mapping-investigation` 核查算子源码、索引和缓冲证据，交回选定输入和独立对照结果。

| 家族 ID | 要判断的关系与实际调用 |
|---|---|
| `unpack-operator-mapping` | 输出逻辑位置 → 输入索引、字节偏移、Task/Core。传固定 Host/Kernel 修订及 shape、axis、元素宽度；Compact FP16 和 3D INT32 Case 3 分别走其适配器。当前坐标先用 CPU 参考复算。 |
| `operator-broadcast-mapping` | 查询 Expand/Scale 的输入输出映射、重用轴与实际广播阶段。绑定对齐后的 shape、元素宽度和对应算子适配器；Expand 的 Workspace 与 Scale 的 bias 步骤各有证据。 |
| `reduction-request-mapping` | LogSumExp 尾组请求槽、参与计算、越界和写回。用匹配修订、4D 连续 shape、轴 [0,1]、类型宽度和分块规则；Case 05 与 06 各查实际 Kernel 分支。 |
| `normalization-buffer-lifetime` | RMSNorm、Fused Add RMSNorm 或 LayerNormV4 选择缓冲并定位源码。用源码步骤、缓冲区间和变体配置；Fused 4×4097 可沿 `resoFp32Buf` 核查首遍重用、次遍 Add → Normalize → Cast。 |

### Trace、编译与实验

使用所选实例契约里的 Trace 解析、IR 提取或统计工具。调用 `observability-design-style` 确定时钟、差分和比较口径。任务需要解释计算与运行机制时，交给 `llm-compute-diagrams` 补主体视图。

| 家族 ID | 要判断的关系与实际调用 |
|---|---|
| `worker-core-trace-swimlane` | 设备 Rank 内 AIC/AIV Worker 任务与 flow。每 Rank 一份 Chrome Trace，`ts/dur` 为 µs；从任务回查原数组索引、pid/tid。多 Rank 各自保留原时钟。 |
| `device-perf-lane` | Device Perf Lane 设备性能工作台。按解析结果的 `binding` 从 PyPTO3 checkout 启动 Perf Lane Kit，输入运行目录、`dfx_outputs` 或聚焦版导出；浏览器可导入 `perf-lane.v1`。目录入口同时预览按特征着色的 kernel 结果 tag。 |
| `critical-path-swimlane` | 请求步骤、Host/Device 关系和关键路径。用分步、泳道与有作用域的事件证据接入工作台，核对时钟、依赖和 slack 口径。 |
| `callable-pass-evidence` | 可调用对象在 P35 等编译阶段的前后变化。用收录的 callable、Pass 序号和相邻快照，从编译层原入口切换 callable 并查证据。 |
| `static-pass-memory-inspector` | Pass 32 IR 的函数、空间、Tile、字节区间和活跃源码行。用固定 AllocateMemoryAddr 快照绑定函数与对象。时间轴采用 IR 行号。 |
| `compiler-diagnostic-proposal-comparison` | CP-01 同基线处理方案。用固定问题报告、每一路 UB 起点和记录结果，核对“拆 scope”与“仅分离 buffer”。 |
| `matched-performance-comparison` | RSFA 配置×实现收益、退化和波动。用同次捕获的 path、case、variant、毫秒样本和来源；在同 path、同 case 下选择相同统计口径和基线。 |

### 模型、层与推理

调用 `llm-compute-diagrams` 核对模型结构、状态与投影。调用实测捕获的入口时，保持模型身份、调用和层索引。

| 家族 ID | 要判断的关系与实际调用 |
|---|---|
| `llm-model-architecture` | 用 `model_architecture_graph.v1` 从整网进入代表层、展开并追源码。按[大模型架构图](#大模型架构图)核对绑定与扩展。 |
| `paged-attention-task-graph` | 单 Task 的 QK、Softmax、PV 与分页边界。用 `task`、`seq` 进入计算图，按页宽和每 Stack 页数重算次数。物理页需另有映射。 |
| `inference-invocation-layer-stack` | 按实测调用定位模型层与 PA 场景。使用 `model=qwen&invocation=<id>&layer=<n>`。调用范围看实际采集，模板中的两条路径是验收样例。KV 逻辑分页有独立来源。跨步状态交接另查同一请求、层、槽位、有效版本和中途覆盖。渐进式讲解按训练图契约的「换模型与换流程」声明阶段和动效。 |

### 并行与硬件

调用 `llm-compute-diagrams` 核对逻辑拓扑、通信与分片，调用 `ai-infra-glyphs` 核对设备与部件的正式图元。两种硬件宿主的操作与视觉由 `design-spatial-systems-ui` 核验。

| 家族 ID | 要判断的关系与实际调用 |
|---|---|
| `transformer-to-distributed-training` | 从一个基础 Transformer Block 逐步展开前向、DGRAD/WGRAD、TP/SP、MoE/EP，最后把同一批对象落到 Rank、设备和通信路径。使用 `--asset training-graph` 打开十步参考实例。换模型时绑定真实结构；换流程时重新定义各步及相邻步骤的对象延续和动效锚点。当前入口只运行已登记的训练流程。 |
| `training-rank-shard-topology` | 已进入部署配置后的 Rank/内存调查。核验 TP/PP/CP/EP、专家副本、分片和通信端点。用 `bind(dimensions,order)` 保持宿主轴顺序与 Rank 编号；按宿主的专家和内存口径检验配置变化。 |
| `atlas-950-component-selection` | 在 SVG Anatomy 和 3D Explorer 间定位同一部件。使用 `--asset` 选页面，以 `part=compute-cabinet`、`compute-drawer` 或 `950dt-package` 定位。部署规模和正式部件规格回查独立来源。 |

各家族的工作台布局、控件和状态由 `design-spatial-systems-ui` 适配。

## 可调用资产

分开绑定三类对象。领域呈现契约提供对象、关系、证据和操作场景；业务 Pattern 承载轴、图元、视图和双向联动；定稿工作台提供 Toolbar、Icon Buttons、Info、Inspector、导航、缩放与 Liquid UI。复用图元只覆盖业务 Pattern 的一部分。

同类迁移沿用可调用 Pattern 接口，或读取定稿 HTML 的构建入口。每个必选项在调用约束中记录「目标行为或呈现 → Pattern / 工作台组件 → 源文件与挂载点 → 数据适配与验收动作」。例如固定源码核查应绑定当前步骤与源码锚点，并复用参考 Inspector 的结构、打开与返回行为。保留现有接口；没有独立 renderer 的工作台同样可复用实际 HTML、SVG、CSS 和 JS。

在有 AI Infra 资产 checkout 时，从 catalog 的内容入口进入对应 Pattern。先解析候选的 `contract`、`manifest` 和实际入口，核实数据和支持能力。首例位于 `patterns/critical-path-swimlane/`，其 `pattern.json` 的 `workbench` 项和 README 定义声明、输入、两个 renderer 及校验方法。交付读取呈现契约和用户调用约束，先校验必选项，再挂载并记录可选项的省略。资产不可用时记录缺口与恢复条件；单独安装 Skill 时按任务提供资产 checkout 或目录允许的资产包。

## 证据缺失时的视图

适用于用户要求结构可视化、对照或交互调查，但运行数据不足的任务。按视图核对 Pattern 的输入契约。满足前提的视图挂载完整 renderer；仅引用 CSS token 或复用单个 Glyph，分别记为样式或图元复用。若设备泳道缺少可校准时间、实例 ID 或映射关系，保留绑定缺口，另选支持当前证据的结构或对照 Pattern。

主体视图呈现已识别的调查对象及其作用域，优先绑定正式 Glyph。来自告警或假设的对象标为待核，并与已绑定的运行实例区分。未解析的图元使用有明确名称的中性占位。已核关系可以连线；未知实例关系、时长、队列顺序及关键路径保留空位和补采条件。若只有 Rank 3 候选和 Device 0 冻结条件，例如可选择 Rank 3 查看所需的绑定与同步证据，实际 Rank → Device 归属留待核验。

静态或轻量视图验收可见的对象、必备关系及证据边界。承诺交互调查的视图至少走通一次「从问题定位对象 → 选择对象 → 核查来源、证据状态与补采条件 → 返回并保留选择」。交付记录列明实际挂载的 renderer、实际使用的 Glyph、未启用的视图及各自缺少的输入。仅能切换文字或表格的页面属于证据清单，交互对象视图验收仍待完成。

## 工程包路由候选

工程工具中的 `adapters.catalog_adapter.route_semantic_object(object_type, task_type)` 保留 1.3.0 的候选映射供已有消费者使用。返回候选时，根据任务和调用约束进入 catalog 检查实际入口、支持能力与数据，再由 ai-infra-glyphs 核对正式 item、variant、SVG 或 renderer 及来源。候选 ID 未在目录确认时保持待确认。没有精确图元时使用带语义名称的中性占位，并记录未解析映射。未知对象返回 unresolved。


## 大模型架构图

输入可以是源码，或源码加一张参考架构图。用户要看「某模型架构」「把已有架构图换成另一个模型」时，先按[模板查找与调用](#模板查找与调用)解析 `llm-model-architecture`。模板契约规定页面、模型资产与验收，每个实例各自维护数据及来源。

先从源码和配置取得主输入/输出、主干、代表层、Attention/FFN、Norm、残差/HC Merge、缓存与附加分支，记录层重复、条件和证据缺口。核对同角色的生产者、消费者与关键操作，先试现有模板的映射；只有发现缺口时才检查兼容扩展。只有源码时仍交付可核对的结构范围，未知层数、参数或部署状态如实标注。

以 Qwen3-14B 为例，在 `llm-model-architecture` 的 `instances` 中按标签找到具体页面，从整网选 L24，展开 Attention 和 SwiGLU，定位 K RMSNorm 的源码并返回原层。换模型时重新检查必需分支、状态和旁路，只有数据契约和代表操作都适用才直接绑定。

已有 workbench 时先沿页面实际加载的 iframe、模型配置、数据入口和 scope 定位整网；逐项核对模型版本、层号和 Prefill/Decode。单独提取主体时保留对象 ID、父子层次、边和展开行为。DeepSeek V4 Flash 的 csa.html 是局部 Decode 计算图，入口挂在对应 CSA Attention 内。切换阶段须明确，HCA 层禁止挂跨层 CSA 快捷节点。

Flash 的 L0 可展开代表层，显示两段 HC Pre、Norm、核心模块、HC Post 和残差 Add。Hybrid Attention 和 DeepSeekMoE 初始折叠。L1 展开模型结构，L2 展开局部计算。其他模型由其真实结构决定。普通算子保留短名，阶段、层范围等上下文只在需要处出现。

按当前可见子树先排节点，再算 frame 与端口。用相邻可见轮廓测净距，同链等距；frame 标题、分支和汇合另留空间。CSA/HCA 分栏，同一分支按行高排布。四流 residual 占独立走线区，包含最外侧线宽，避开所有祖先和子 frame 标题。总览保留左右呼吸空间，展开时 fit 当前模块。定稿 Flash 的参考值为同列 330 × 56、展开分支净距 26、L0 frame 水平居中放宽到实测包围宽的两倍。

验收须在实际本地 HTTP 入口依次打开 L0、L1、L2，点击节点自身的加号并折回，在桌面与窄窗口核对可见框、线和文字。比较最长标签、梯形按钮、四流汇合、两列边距与部分折叠后的净距。记录实际入口和状态；页面能加载或 DOM 出现加号只证明部分结果。

选能区分模型实际结构的代表层，自行生成验收。走整网 → 选层 → 展开 → 核对源码 → 返回，同条件检查参考里适用的布局和交互。只围绕输入文件里某个局部函数生成选择器，无法通过整网架构图验收。

同类模型能复用整网、选层和源证据的结构时绑定资产。任务若要求两个独立模型同屏、沿同角色关系跨图定位，并同时核查各自源码，先查是否有跨图联动实现。单图投影和单对象 Inspector 没有对应的操作。新建组合 Pattern 可继续复用各自的模型资产、稳定 ID 与正式图元。

有逐步播放和阶段跳转两类操作时，按 [双层播放条的组件来源与联动检查](../../design-spatial-systems-ui/references/style-guide.md#78-时间轴与序列导航)接入对应工作台。以当前步骤 ID 同步游标、阶段、主体和证据。
