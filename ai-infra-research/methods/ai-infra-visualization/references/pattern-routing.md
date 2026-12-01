# 全域 Pattern 路由与验收

这是当前库的选型索引，不是固定白名单。每次检索 catalog/assets.json 的 type=pattern，并按任务检查相关 Knowledge 与项目已有实现；目录变化后以真实入口为准。入口可能是跳转页或 Markdown 说明，须继续找到实际页面及脚本。先复用完整交互 Pattern，再接入图元。没有新的浏览器验收时，只记录源码检查，不声称页面视觉已复验。

| 表达目标 | 库中入口（相对 ai-infra-research） | 重点复用与验收 |
|---|---|---|
| 模型整体、单层与分支 | `model-architecture-v41` 的 `usageContract` · [大模型架构图](#大模型架构图) | L0/L1/L2 展开、层选择、残差、KV/权重状态、路径联动；检查源码/config 对应及重复层身份 |
| 模型层与训练状态 | patterns/pangu-layer-atlas.md、pangu-layer-atlas-2.md → 仓库根 layer_stack/ | 层叠/侧视、层内计算、激活/梯度/权重、Rank 内存联动；不要把已有示例动画当实测训练轨迹 |
| 训练内存、并行与部署 | patterns/npu-memory-atlas/variants/index_comm.html | 单 Rank/全 Rank、TP/PP/DP/EP 组、分片归属、Token 分发/回收、逻辑与物理布局；检查 world size、各组成员、内存口径与配置变化 |
| 服务器、机柜和硬件层级 | patterns/atlas-950-explorer.md、atlas-950-anatomy.md → 仓库根对应目录 | 部件选择、抽出/内部视图、跨尺度聚焦、轴测/方向切换；芯片、设备、服务器、机柜身份分开，几何不充当硬件规格证据 |
| 算子计算链 | patterns/paged-attention-graph/ | 分阶段展开、张量/OP/存储、跨核同步及选择联动；保留对象与数据依赖语义 |
| 多核与请求运行 | patterns/csa-swimlane/、critical-path-swimlane/ | Rank/AIC/AIV 泳道、Prefill/Decode、Host/Device、时间导航、依赖与原始事件；检查时钟/单位/事件归属，静态关系不能当实测时长 |
| 编译与内存诊断 | patterns/csa-pass-field/、memory-inspector/、pass-error-cases/ | Pass 差分、控制作用域、内存绑定/生命周期、候选与方案；检查前后对象身份和方案应用来源 |
| 算子映射调查 | patterns/reduction-memory-inspector/、expand-broadcast-inspector/、unpack-layout-inspector/、unpack-case3-inspector/、scale-broadcast-inspector/ | 索引、地址、广播/拆分、Task/Core、源码与交接；检查配置、边界及独立 CPU 参考 |
| 调优实验与取舍 | patterns/rsfa-performance-comparison/ | 配置×实现、收益/退化、波动与原始样本；检查基线、比值、硬件/计时口径，不能从耗时编造瓶颈 |
| 基础对象和组合语法 | reports/llm-compute/diagram-legend-library/ | Tensor/OP、调度、部署和关系的 variant 与 renderer；它是资产来源之一，不替代以上完整 Pattern |

按任务选择模型/源码、配置校验、CPU 参考、测量分析或设备实验。统一验收来源、对象身份、关系、交互和设计；不强制每个场景都具有 shape、逐元素地址、告警或继续调查。调优闭环区分观测→候选→方案→授权修改→重测，缺少环境时交付可验证方案，不宣布已优化。

组合 Pattern 时共享稳定对象 ID 和选择上下文；例如模型层→Rank 分片→服务器→运行事件，必须有真实映射依据。跨尺度或跨视图关系不存在时不要只为展示而连线。统一设计语言不等于统一成一种图或一个算子工作台。
## 模板查找与调用

模板是项目里的复用契约。先在 `ai-infra-research/patterns/` 内定位候选项目，并打开项目根目录的 `template.md`。核对适用任务、输入、关系与状态、挂载方式和验收。然后读 `pattern.json`，打开实际示例验证这些能力。若该项目是共享模板的实例，按 `templateRef` 找到维护契约的 Pattern 项目并读取其 `template.md`。没有本地契约且无共享登记的项目，先按实际入口核对能力，将缺少契约记为待补项。

资产目录 `catalog/assets.json` 是注册源。每个模板由一个 Pattern 用 `templateManifest` 登记，清单给出稳定 ID、输入、绑定入口和带数据的实际实例。同一家族的其他 Pattern 用 `templateRef` 指向模板 ID，每个关联条目都须匹配已登记实例。目录入口是 Markdown 说明页时，以 `templateEntry` 声明实际 HTML。解析结果的 `catalogInstances` 给出目录条目、说明页或目录入口，以及可运行页面。`integrationResources.usageContract` 也用于图元调用契约。

按用户任务选择模板，与真实参考核对适用范围。从工作区根目录运行随 Skill 分发的[模板解析脚本](../scripts/resolve_template.py)，省略 ID 可列出全部登记。单独安装的 Skill 使用其脚本实际位置，并通过 `--library` 指向资产 checkout。已登记的模型模板 ID 是 `llm-model-architecture`，请求时间轴是 `critical-path-swimlane`。

```sh
rtk python3 ai-infra-research/methods/ai-infra-visualization/scripts/resolve_template.py llm-model-architecture
```

读取返回的 `contract` 与 `manifest`，打开 `instances[].entry` 核对真实行为，按 `input` 和 `binding` 接入目标数据。模型架构示例入口已绑定 DeepSeek V4.1、OpenPanGu V2 和 Qwen3-14B。新增模型按契约登记模型绑定和实例数据，再从模型实例入口验收。时间轴的调查能力由其工作台挂载契约定义。先用实际入口核对必需关系、操作和状态。能直接满足时绑定资产；有缺口时再查兼容扩展，能补齐就扩展变体；兼容扩展仍无法承载时新建 Pattern。各结果在实现阶段均须绑定当前数据和证据。找不到 checkout 或资源失效时，记录缺失路径与当前能核查的范围。

## 可调用资产

分开绑定三类对象。领域呈现契约提供对象、关系、证据和操作场景；业务 Pattern 承载轴、图元、视图和双向联动；定稿工作台提供 Toolbar、Icon Buttons、Info、Inspector、导航、缩放与 Liquid UI。复用图元只覆盖业务 Pattern 的一部分。

同类迁移沿用可调用 Pattern 接口，或读取定稿 HTML 的构建入口。每个必选项在调用约束中记录「目标行为或呈现 → Pattern / 工作台组件 → 源文件与挂载点 → 数据适配与验收动作」。例如固定源码核查应绑定当前步骤与源码锚点，并复用参考 Inspector 的结构、打开与返回行为。保留现有接口；没有独立 renderer 的工作台同样可复用实际 HTML、SVG、CSS 和 JS。

在有 AI Infra 资产 checkout 时，从 catalog 的内容入口进入对应 Pattern。先查候选项目的 `template.md`，再对照 `pattern.json`、目录登记和实际调用，核实数据和支持能力。首例位于 `patterns/critical-path-swimlane/`，其 `pattern.json` 的 `workbench` 项和 README 定义声明、输入、两个 renderer 及校验方法。交付读取呈现契约和用户调用约束，先校验必选项，再挂载并记录可选项的省略。资产不可用时记录缺口与恢复条件；单独安装 Skill 时按任务提供资产 checkout 或目录允许的资产包。

## 证据缺失时的视图

适用于用户要求结构可视化、对照或交互调查，但运行数据不足的任务。按视图核对 Pattern 的输入契约。满足前提的视图挂载完整 renderer；仅引用 CSS token 或复用单个 Glyph，分别记为样式或图元复用。若设备泳道缺少可校准时间、实例 ID 或映射关系，保留绑定缺口，另选支持当前证据的结构或对照 Pattern。

主体视图呈现已识别的调查对象及其作用域，优先绑定正式 Glyph。来自告警或假设的对象标为待核，并与已绑定的运行实例区分。未解析的图元使用有明确名称的中性占位。已核关系可以连线；未知实例关系、时长、队列顺序及关键路径保留空位和补采条件。若只有 Rank 3 候选和 Device 0 冻结条件，例如可选择 Rank 3 查看所需的绑定与同步证据，实际 Rank → Device 归属留待核验。

静态或轻量视图验收可见的对象、必备关系及证据边界。承诺交互调查的视图至少走通一次「从问题定位对象 → 选择对象 → 核查来源、证据状态与补采条件 → 返回并保留选择」。交付记录列明实际挂载的 renderer、实际使用的 Glyph、未启用的视图及各自缺少的输入。仅能切换文字或表格的页面属于证据清单，交互对象视图验收仍待完成。

## 工程包路由候选

工程工具中的 `adapters.catalog_adapter.route_semantic_object(object_type, task_type)` 保留 1.3.0 的候选映射供已有消费者使用。返回候选时，根据任务和调用约束进入 catalog 检查实际入口、支持能力与数据，再由 ai-infra-glyphs 核对正式 item、variant、SVG 或 renderer 及来源。候选 ID 未在目录确认时保持待确认。没有精确图元时使用带语义名称的中性占位，并记录未解析映射。未知对象返回 unresolved。


## 大模型架构图

输入可以是源码，或源码加一张参考架构图。用户要看「某模型架构」「把已有架构图换成另一个模型」时，先按[模板查找与调用](#模板查找与调用)解析 `llm-model-architecture`。模板契约规定页面、模型资产与验收，每个实例各自维护数据及来源。

先从源码和配置取得主输入/输出、主干、代表层、Attention/FFN、Norm、残差/HC Merge、缓存与附加分支，记录层重复、条件和证据缺口。核对同角色的生产者、消费者与关键操作，先试现有模板的映射；只有发现缺口时才检查兼容扩展。只有源码时仍交付可核对的结构范围，未知层数、参数或部署状态如实标注。

选能区分模型实际结构的代表层，自行生成验收。走整网 → 选层 → 展开 → 核对源码 → 返回，同条件检查参考里适用的布局和交互。只围绕输入文件里某个局部函数生成选择器，无法通过整网架构图验收。

同类模型能复用整网、选层和源证据的结构时绑定资产。任务若要求两个独立模型同屏、沿同角色关系跨图定位，并同时核查各自源码，先查是否有跨图联动实现。单图投影和单对象 Inspector 没有对应的操作。新建组合 Pattern 可继续复用各自的模型资产、稳定 ID 与正式图元。
