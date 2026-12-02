---
name: ai-infra-glyphs
description: 为 AI Infra 技术图选择、接入和核验正式对象及关系图元，适用于创建图解、迁移旧图元或修复样式漂移。领域推导与整页布局由对应工作流处理。
---

# AI Infra 图元接入

目标是让任务中的对象和关系有正确的正式图元、可追溯的实现入口和可核验的页面表现。输入是任务的对象、关系、视图与交互；输出是可运行的接入及其映射与验证结果。复用完整 Pattern 时先按任务选 Pattern，再核对它实际使用的图元。

按当前对象的语义角色核对正式图元，并将图元缺口交给[总 Skill 的模板判断](../ai-infra-visualization/references/pattern-routing.md#模板查找与调用)。共享 Glyph 可用于三种交付结果，图元可用仅证明对象可表达。Attention、FFN、KV 的兼容映射，以及普通 Add 与 HC Merge 的区别，遵循[模型架构模板入口](../ai-infra-visualization/references/pattern-routing.md#大模型架构图)。

复验已注册 Pattern 时，从解析后的实例核对实际对象、状态与图元调用。对照卷积窗口、递归矩阵与 Full Attention K/V 的存储角色；在 Atlas 950 中对照两个宿主的同一部件 ID。将正式 variant 与挂载实现交回调用方。

## 1. 确定范围和语义

列出本次任务涉及的对象和关系，记录其含义、数据角色、所在页面及视图、必须保留的交互。按实际范围覆盖主图、缩略图、展开图和检查器；有同一对象的不同表示时记录它们的身份与关联。检查已有页面时先定位每个视图的绘制入口、样式覆盖和生成来源。

在现有任务计划中为每个读图目标记录读者操作、必备对象与关系、证据来源和预期页面结果。目标涉及播放时，写明暂停后仍需辨认的对象、关系和状态。语义由上游领域模型与呈现契约提供；缺少证据时显示未知范围，补齐后再呈现依赖该证据的结论。

例如，检查 MoE Dispatch 热点时，应能从 Token 或聚合 Token 组追踪到 Expert，再追到承载它的 Rank。聚合表示需要可恢复的成员范围，负载值要有指标、单位和统计窗口；路由、部署和负载证据分别回绑来源。只有 Expert 色块或 Rank 高亮而无法追踪上述关系时，图元接入尚未满足读图目标。以总览聚合、选择展开控制密度；缩小标签或删掉必要关系不能替代分层表达。

区分抽象 Tensor 的示意格与逐元素矩阵，后者由真实索引和数据驱动。区分 Task、Kernel、Instruction、存储和计算节点；区分依赖、调用、映射、绑定与时间关系。不要从外形相似推断语义或补造关系。

## 图元与组合选型指南

从下表的表达目标选择条目，再读对应预览、variant 与来源。当前覆盖索引中的 46 个条目；其中 Layer 来源提取项保留其局限，需按来源核对，收录不意味着已批准替换所有场景。条目提供图元或局部组合；完整页面 Pattern 的数据和交互能力另按主工作流选择。

| 要表达什么 | 正式条目与预览 | 选型与核对条件 |
|---|---|---|
| 张量、参数、梯度、缓存，或需要展开查看具体元素 | [数据](assets/legend-library.html#system-value) · `system-value` | 实色示意用 tensor / kv-cache；逐元素用 matrix / vector，保持数据与索引；角色与形状分别记录 |
| 离散 Token 或序列位置编号 | [Token](assets/legend-library.html#token) · `token` | 使用 token；隐藏特征用数据图元，不能以 Token 标签代替 |
| 模型模块、IR 操作、路由或集合通信 | [计算与通信操作](assets/legend-library.html#system-op) · `system-op` | 选择 model-op / ir-op / router / communication；层内胶囊用 layer-op，类别图标显式指定 |
| 残差相加、逐元素乘法或 HC 流合并 | [逐元素加／乘](assets/legend-library.html#system-add) · `system-add` | add / multiply / hc-merge 按计算含义选；MatMul 使用 OP，不能用乘号替代 |
| MoE 专家身份及当前路由参与情况 | [MoE 专家](assets/legend-library.html#expert) · `expert` | expert / expert-inactive；未参与当前路由不表示专家参数不存在 |
| 计算处于循环作用域 | [循环范围](assets/legend-library.html#system-loop) · `system-loop` | loop；迭代次数与核数、设备数分别标记 |
| 设备端核函数定义及其内部计算 | [核函数](assets/legend-library.html#system-kernel) · `system-kernel` | kernel；函数定义与调度实例分别表示 |
| 一次调度实例、任务前置依赖 | [调度任务](assets/legend-library.html#system-task) · `system-task` | task；保留任务 ID 和目标核函数，不能以指令代替 |
| 设备执行动作、搬运或计算指令 | [设备指令](assets/legend-library.html#system-instruction) · `system-instruction` | instruction；示意类别与实测指令分别说明来源 |
| 训练或推理中的逻辑进程 | [Rank 进程](assets/legend-library.html#system-rank) · `system-rank` | rank-training / rank-inference；物理设备另用硬件资产并记录绑定 |
| 一个值如何引用存储 | [存储引用 · MemRef](assets/legend-library.html#system-memref) · `system-memref` | memref；记录引用与分配身份，纹理数量不表示地址或元素数 |
| 内存空间、容量或底层分配 | [内存空间与容量](assets/legend-library.html#system-storage) · `system-storage` | address；容量需单位，具体分配需空间、偏移和长度 |
| 定义与使用位置之间哪些值需要同时存活 | [静态生命周期](assets/legend-library.html#lifetime) · `lifetime` | lifetime；静态程序位置轴与实测时间轴分别处理 |
| 编译中间表示的局部数据流 | [中间表示 · IR](assets/legend-library.html#ir) · `ir` | ir；完整 IR 的控制、类型和函数范围按证据补齐 |
| 编译分析或变换步骤 | [编译步骤](assets/legend-library.html#system-pass) · `system-pass` | pass；保留版本与快照，不能当运行 Task |
| 生产者向消费者提供数据 | [数据依赖](assets/legend-library.html#relation-data) · `relation-data` | data / forward；连到实际端口，线长不代表耗时 |
| 参数如何参与计算 | [参数读取](assets/legend-library.html#parameter-read) · `parameter-read` | parameter-read；使用所属场景确认的线型，和梯度方向区分 |
| 梯度如何沿求导关系反传 | [反向求导关系](assets/legend-library.html#backward) · `backward` | backward；来源需支持求导关系，简写边不等于完整反向计算图 |
| 调用方调用函数定义 | [调用](assets/legend-library.html#relation-call) · `relation-call` | call；与数据输入边区分 |
| 后续任务必须等待前置任务完成 | [任务依赖](assets/legend-library.html#task-dependency) · `task-dependency` | dependency；边表示条件，等待时长需要额外时间证据 |
| 值、视图与引用或分配之间的绑定 | [存储绑定](assets/legend-library.html#relation-binding) · `relation-binding` | binding；绑定不意味着拷贝或先后顺序 |
| 两个阶段对象存在已证实对应 | [跨阶段对应](assets/legend-library.html#relation-mapping) · `relation-mapping` | mapping；保留对应证据，不能推导出运行依赖 |
| 展示验证通过、失败、失效或没有检查记录 | [检查结果](assets/legend-library.html#checks) · `checks` | verified / failed / invalidated / unknown；四态区分并给检查范围 |
| 比较实际执行区间和待解释的间隔 | [执行与等待区间](assets/legend-library.html#runtime-intervals) · `runtime-intervals` | time-event / wait-interval；时间有单位和来源，间隔原因须另有证据 |
| Layer 边界连续前向符号 | [Forward · 连续前向符号](assets/legend-library.html#layer-forward) · `layer-forward` | 来源提取表示；核对 source，不能当时间轴 |
| Layer 边界连续反向符号 | [Backward · 连续反向符号](assets/legend-library.html#layer-backward) · `layer-backward` | 来源提取表示；参数梯度与激活梯度分别识别 |
| 参考 Layer 源页的参数读取表现 | [参数读取](assets/legend-library.html#layer-parameter) · `layer-parameter` | 保留为来源对比，现有中性连线与其他参数虚线方案不能混用为同一标准 |
| Rank 内存占用的 2.5D 容量分层 | [2.5D Rank · 容量分层](assets/legend-library.html#layer-rank-volume) · `layer-rank-volume` | 来源 renderer；分层比例按容量数据，示例容量不当成设备规格 |
| 在 Rank 内定位异常分片 | [表示变体 · Rank 异常分片](assets/legend-library.html#layer-rank-shard) · `layer-rank-shard` | 来源检查分支；示例层号位置不当成真实地址 |
| 输入和参数共同参与计算并产生输出 | [参数化计算](assets/legend-library.html#pattern-compute) · `pattern-compute` | 组合输入、参数、OP、输出；shape 与参数边均应可核对 |
| 区分分片、复制和需要归约的部分结果 | [分片／复制／部分结果](assets/legend-library.html#pattern-distribution) · `pattern-distribution` | 同一基准比较索引范围与归约关系，保留 Rank 身份 |
| 解释值、视图、引用和底层分配 | [值／视图／存储](assets/legend-library.html#pattern-storage) · `pattern-storage` | 分别保留对象身份与字节范围，绑定关系可追踪 |
| 解释主干分支与残差旁路怎样汇合 | [Pattern · 残差旁路](assets/legend-library.html#layer-residual-pattern) · `layer-residual-pattern` | 来源组合；不能由局部普通残差推断整层 mHC 机制 |
| Layer 紧凑与展开表示 | [Pattern · 层内计算的紧凑／展开表示](assets/legend-library.html#layer-layer-face-pattern) · `layer-layer-face-pattern` | 保留对象 ID，按显隐节点重算间距和端口 |
| 从多个对象分面核查编译 Pass | [编译 Pass · 12 类观测对象](assets/legend-library.html#pattern-pass-observation-facets) · `pattern-pass-observation-facets` | 复用来源组合，按实际 Pass 选择分面与证据 |
| 具名操作、类别图标与残差节点一起出现 | [OP 节点 · 图标与残差汇合](assets/legend-library.html#pattern-op-icons) · `pattern-op-icons` | OP 的类别圆底与独立算术节点分开使用，核对符号语义 |
| 沿设备、Rank 和存储层级查看内存拓扑 | [NPU Memory Atlas · 硬件内存层级](assets/legend-library.html#pattern-npu-memory-atlas) · `pattern-npu-memory-atlas` | 完整组合负责层级与操作；接入前确认实际入口和硬件来源 |
| 区分张量分配形状和有效数据区域 | [有效区（valid_shape）](assets/legend-library.html#logic-valid-region) · `logic-valid-region` | 按 shape / valid_shape 显示有效范围，标注数据口径 |
| 循环变量、长度、索引或 TaskId 单值 | [标量](assets/legend-library.html#logic-scalar) · `logic-scalar` | 标量表示；不添加矩阵纹理 |
| 片上定长数组，例如一组 TaskId | [Array（片上定长数组）](assets/legend-library.html#logic-array) · `logic-array` | 一维数组；不要混同大张量或任意显存分配 |
| 多任务依赖汇合或 phase fence | [依赖汇合 / 栅栏](assets/legend-library.html#logic-barrier) · `logic-barrier` | 汇合点自身不提交 kernel，输入依赖可追踪 |
| 跨核生产消费的 C2V / V2C 管道 | [跨核管道](assets/legend-library.html#logic-pipe) · `logic-pipe` | 方向、槽数和槽容量有来源；示例两槽和 16 KB 不外推 |
| 编译解析期消耗的辅助语句 | [编译期辅助](assets/legend-library.html#logic-static) · `logic-static` | 按编译期作用表示，不画成设备运行指令 |
| 跨迭代传递值或状态 | [循环携带](assets/legend-library.html#logic-carry) · `logic-carry` | 回边连接前后迭代，和普通前向数据边区分 |
| 标量或表项参与偏移与间接寻址 | [索引 / 寻址](assets/legend-library.html#logic-index) · `logic-index` | 标出索引对象与被索引位置，不推断未确认的线性地址 |
| 实际核边界之间的通信 | [跨核通信](assets/legend-library.html#logic-xcore) · `logic-xcore` | 关系穿过有标识的核边界，通信方向与来源一致 |

只在所需对象或关系未匹配时进入第 2 步的缺失处理。多个条目组合时保留各自语义，避免为了外观统一把不同对象合并。完整图需要的必备对象与证据由第 1 步确定。

## 2. 查找正式资产并决定接入

先按[资源入口与来源](references/resource-access.md)确定当前使用 checkout 还是离线包，再查询该环境的图例、索引和对象规则。一次接入使用同一来源版本。已有资产登记时同时核对其 `glyphInventory`、renderer 和指纹。review、extract 和旧报告沿来源追溯。

对每种对象或关系依次决定：
1. variant 登记了 renderer 时，核对文件、导出、依赖、参数及指纹，调用该实现。
2. 条目没有 renderer 字段时，检查当前环境可用的生成源码、共享 renderer 和条目来源，定位实际生成函数或已确认 SVG。支持所需行为时复用该实现或 SVG，并记录入口。静态 SVG 只承诺其已定义的表现。
3. 来源不可读、语义或行为没有精确匹配时，记录 unresolved、已查来源和缺失能力。按任务需要使用语义明确的中性占位；不得声称已接入正式图元。

在现有计划或任务记录中沿用同一条记录，从读图目标追踪到页面验收。每行用「页面/视图 + 对象或关系 ID」定位；同一对象出现在主图、缩略图或展开图时，按涉及的视图分别填写并沿用其对象 ID。关系行同时记源、目标与端口（如有）。实现入口写到实际调用的文件和导出名，或具体 SVG，附来源版本及参考预览。

| 读图目标 | 页面/视图 + ID | 语义与证据来源 | item/variant、实际入口、版本与参考 | 验收动作、结果与证据 |
|---|---|---|---|---|
| 从 Token 组定位 Expert 和所在 Rank | 主图 · Expert 到 Rank 的关系 ID | 部署绑定，引用部署记录中的对应条目 | 填所选条目、实际调用及正式预览 | 沿关系选择 Rank，核对绑定端点与部署记录。填写通过、失败或未验证，并附证据位置 |

没有匹配资产或来源时，在对应字段写 `unresolved` 并注明所缺内容。若实现已定位但尚未完成运行或渲染核对，验收字段写「未验证」。

## 3. 接入页面

将数据、标签、角色、尺寸和交互通过资产支持的接口传入，保留对象身份、事件、命中区域和键盘操作。需要主题适配时使用资产公开的 token；不要用宿主 CSS 覆盖图元内部结构。生成页从维护源更新，确认离线资源和引用路径可用。迁移旧实现时逐个检查所有相关视图和实际调用路径。

使用实色 Tensor、KV Cache、层内 OP、Add 或 HC 合并时，按需读取[现有 renderer 接入](references/glyph-integration.md)。其他对象和关系继续按第 2 步追溯正式条目及其实现。

硬件使用项目批准的共享硬件源和生成流程，读取适用的项目说明。关系连到实际对象边界或端口。选择、关联、hover、焦点与语义色遵循宿主及 [Spatial Systems UI 的强调色规则](../design-spatial-systems-ui/references/style-guide.md#52-强调色)，保留数据与状态的可读性。

## 4. 按读图目标核对

先走第 1 步记录的代表任务，再核对以下条件。根据图元和任务选取适用行，将动作、结果和证据回填到第 2 步的对应记录。

### 容易误判的接入

| 反例 | 检查动作与通过条件 |
|---|---|
| Rank 与物理设备共用一个身份 | 选择 Rank，顺绑定关系定位设备。分别核对逻辑 Rank ID、物理设备 ID 和绑定来源。 |
| 用存储绑定边表达拷贝 | 沿边核对引用与分配身份。若画面还表达搬运，定位独立的搬运关系及其源码或 Trace 记录。 |
| 展开时把调度实例替换成 Kernel 定义 | 从紧凑视图进入展开视图或检查器，核对同一 Task ID，再通过调用关系核对目标 Kernel。 |
| 主图迁移后，缩略图仍走旧实现 | 分别触发主图和缩略图的绘制，核对实际入口，并在各自视图中与对应的正式预览比较。 |
| 关系在切换分支后仍指向旧端点 | 切换会改变布局或节点集合的状态，核对可见边的源、目标和实际端口。 |

| 核对对象 | 通过条件 | 失败时回到 |
|---|---|---|
| 语义与证据 | 读者能找到必备对象、沿已确认关系追踪，并读到指标口径和来源；未知有明确位置 | 第 1 步，补对象、关系或上游证据 |
| 正式资产与实际调用 | 每个涉及视图的真实绘制路径对应所记录的 item/variant、renderer/SVG 和来源版本 | 第 2–3 步，修正选型、依赖或生成源 |
| 图元表现 | 与正式预览或已确认参考对照，几何、比例、颜色、描边、文字均兑现该 variant 的规则 | 第 3 步，查宿主覆盖、变换或重复实现 |
| 关系与身份 | 连线接到实际对象端口，方向和类型符合语义；对照或切换中保留对象身份，无意移动不制造变化 | 第 1 或第 3 步，修正关系或布局绑定 |
| 状态与可读性 | 停止播放仍可识别当前对象、关系和状态；选择、hover、焦点与返回可操作，必要数据色标保持可读 | 第 3 步，修正状态反馈或按需展开 |

迁移前先从已确认参考记录期望，再修改实现；验收不能只跟着本轮代码生成期望。只有同名函数、登记条目或共享入口，均不足以证明页面最终表现一致。

仓库图例可按需运行 `rtk node ai-infra-research/reports/llm-compute/diagram-legend-library/validate.cjs`，消费页面运行自己的适用检查。浏览器核对遵循项目验证约定，分别记录源码、脚本和实际渲染证据。无法执行的检查标明未验证，并说明影响的具体条件。

交付包括接入结果、对象/关系到正式实现的映射、读图目标的通过情况、失败与未验证项。存在 unresolved 时明确已可用范围；图例校验通过只覆盖其实际检查项。

## 与其他 Skill 的交接

- 完整调查或多视图实现由 [ai-infra-visualization](../ai-infra-visualization/SKILL.md)组织。本 Skill 消费其[任务契约](../ai-infra-visualization/references/task-contract.md)中的对象、关系和证据，回填图元映射与核验结果到现有计划。
- 用户任务如何呈现、需要哪些定位与核查操作，由 [observability-design-style](../observability-design-style/SKILL.md)确定。对象或关系含义不清时，先补齐上游契约再选图元。
- 页面布局、组件、主题及交互反馈交给 [design-spatial-systems-ui](../design-spatial-systems-ui/SKILL.md)，图元接入遵循其[强调色规则](../design-spatial-systems-ui/references/style-guide.md#52-强调色)，保留图元本身的语义和几何。
- 计算机制、子层和并行关系的解释使用 [llm-compute-diagrams](../llm-compute-diagrams/SKILL.md)。具体源码索引、地址和分块关系核查使用 [operator-mapping-investigation](../operator-mapping-investigation/SKILL.md)，将确认的对象和关系交回本 Skill。

只读取当前任务需要的入口。组合工作流使用同级目录；独立包只补齐链接可达的说明和资源文件，不复制同级 Skill 的整个目录。被链接 Skill 按交接需要读取。
