---
name: llm-compute-diagrams
description: 为大模型计算机制制作可挂载的主体画布 Pattern，或交付完整的渐进式交互图解报告，涵盖 Transformer 子层、Dense/MoE、分布式并行与通信、推理和 Traceview 泳道。用于讲清计算机制及复用本系列领域图元；具体源码索引与布局核查交给 operator-mapping-investigation，完整调查界面使用 ai-infra-visualization。普通概念问答不强制生成网页。
---

# 大模型计算图解

面向正在建立 AI Infra 概念体系的读者，默认中文。简单概念可直接答复。具体源码索引、分块与布局用 operator-mapping-investigation；完整调查用 ai-infra-visualization。先确认对应入口可读。见[旧入口兼容说明](references/operator-investigation.md)。

整网架构资产交给模型提取数据与[大模型架构图模板](../ai-infra-visualization/references/pattern-routing.md#大模型架构图)；本 Skill 为[总 Skill 的模板判断](../ai-infra-visualization/references/pattern-routing.md#模板查找与调用)提供源码支持的角色等价、结构差异和有效范围。指出可以直接映射的计算关系，以及需要保留的新增结构与状态。

接入主体前，按[模型、层与推理](../ai-infra-visualization/references/pattern-routing.md#模型层与推理)、[并行与硬件](../ai-infra-visualization/references/pattern-routing.md#并行与硬件)或 [Trace、编译与实验](../ai-infra-visualization/references/pattern-routing.md#trace编译与实验)解析实际实例。区分模型层、实测调用、PA Task、Rank 分片和设备部件等入口。把参数、稳定对象 ID、渲染依赖和证据交回总 Skill。Traceview 按请求关键路径或 Rank 内 Worker 任务选择泳道装配。

## 按交付物选择路线

- **主体画布 Pattern。** 用户要新建／扩展 Pattern、交付可嵌入画布，或总 Workflow 已确定交付范围为主体视图时，走[主体画布交付](#主体画布交付)。如果接到的任务只需提供领域依据，按任务契约交接对象、关系和证据。
- **完整交互报告。** 用户要一份可独立阅读的机制报告或渐进式系列图解时，走[完整报告交付](#完整报告交付)。默认交付可离线打开的单文件 HTML。
- 沿用用户明确指定的交付形式。局部修改按已有入口与本次范围执行。

## 两条路线共用的领域建模与图元

### 正式图元

新任务从 [ai-infra-glyphs](../ai-infra-glyphs/SKILL.md) 的正式图例、variant 和 renderer 开始，沿该入口执行选型、接入和交付核对。领域解释与渐进讲解由本 Skill 组织。

复核既有报告或需要离线兼容时，读取[随包兼容图元](references/approved-glyphs.md)和[离线图例](assets/approved-legend-library.html)。需沿用已有 Keynote 浅色资产时读取[浅色变体](references/keynote-light-glyphs.md)，记录所用 variant 和来源。

### 先确定要解释的关系

确定读者的问题与关系范围。区分通用机制、具体实现和例子；模型、论文、框架或 Trace 的具体结论以配置、论文、源码或原始记录为依据。按[文字规范](references/teaching-and-copy.md#技术概念与专业表达)统一术语，记录推导与假设。

按主题读取相关参考，避免把所有主题知识都塞入每次任务：

- 视觉、网页交互或图元实现：读取 [visual-system.md](references/visual-system.md)。
- 编译流程、IR、Pass、Kernel、Task 或设备指令图解：读取 [compiler-objects.md](references/compiler-objects.md)，核对流程、职责、证据与工具链边界。正式入口缺少所需编译组件时，核查 [compiler-primitives.js](assets/compiler-primitives.js) 是否满足当前图元规范，再复用适用的实现。
- 标题、正文、知识递进：读取 [teaching-and-copy.md](references/teaching-and-copy.md)。
- Attention、FFN、Dense、MoE、普通残差或 mHC：读取 [sublayers.md](references/sublayers.md)。
- 多卡训练、并行组和通信：读取 [parallelism.md](references/parallelism.md)。切分图例使用 [visual-system.md 的确认色板](references/visual-system.md#并行切分与-moe-图例用户确认)，区分张量填色与切分维度色；EP／MoE 标识沿用橙色。
- 生成、prefill、decode、KV cache：读取 [inference.md](references/inference.md)。涉及首个 Token 分叉、两步 Decode 或缓存演变时，先核对[比较键和状态身份](references/inference.md#生成分叉与跨步状态)。需要动态讲解时按[从结构到回放](../observability-design-style/references/visual-decisions.md#从结构到回放)安排关键帧，保留来源和下一步可核查的对象。
- 模型结构与 trace、泳道层级、异常联动：读取 [traceview.md](references/traceview.md)。

### 用统一图元承载准确语义

查阅 [visual-system.md](references/visual-system.md) 和[参考 HTML 图元页](assets/reference-guide.html)，按实际关系使用矩阵、依赖箭头、资源容器或泳道。关系字段区分包含、分片、执行和时间，并保留映射依据。图元、语义色与交互依正式字典和主题参考，涵盖 Add/Multiply、已确认色板、正方形格与 shape 标注。计算所得的系数按中间值处理，可训练参数按权重处理。图例、标签、释义和总览同步。

## 主体画布交付

1. 接收总 Workflow 的选型结果与呈现契约，或从用户要求确定代表任务。先用真实数据走通一条链。解释跨步变化时，确定前后哪一个对象应保持可辨、哪个值或关系发生变化。确认暂停后能指出变化的位置与依据，再扩展范围。
2. 实现可挂载主体、输入绑定、正式图元和完成画布任务所需的交互。需要在画布内展开、选择或对照时，沿用稳定对象 ID 与对应证据。视口、缩放和状态交接按宿主契约接入；报告封面、章节导航、正文与报告级 Info 归完整报告路线。
3. 交付数据入口、画布挂载方式、所需依赖、可运行示例与验收记录。从示例或宿主重跑约定的读图、选择、联动和证据操作。验收主体的必要状态、端口和边界布局，记录不适用及未验证项。新建可复用 Pattern 时交回模板契约与实际入口，用户确认收录后再纳入设计参考。

## 完整报告交付

### 组织渐进讲解

为每步确定读者问题、结论、图中变化、解释与来源。由完整任务定位切入，依赖顺序引入细节，最终汇合为可交互总览。相邻步骤复用输入、shape、dtype、对象身份与选中位置；切换案例时明示。形状相同的 Before/After 仍需显示操作集合、类型、存储或关系的实际变化。解释区域按需展开。

### 复用报告参考

完整报告的基础布局以资产 checkout 中的 `ai-infra-research/reports/llm-compute/pypto-compilation-guide/index.html` 为基准。对照章节标题区、左侧主体画布、右侧说明栏和底部步骤导航，同时检查窄屏排列。逐个分屏验证说明面板关闭、重新打开及画布让位与恢复，详见[完整报告验收](references/visual-delivery-contract.md#完整报告验收)。

[reference-guide.html](assets/reference-guide.html) 是用户确认过的完整离线示例，包含封面、底部文字 step 导航、右上角 info、图元释义、正方形矩阵和可缩放总览。它是视觉及交互参考，不是事实来源，也不是每个新主题的固定课程结构。

新建系列页面时可提取示例的 CSS、矩阵和连线函数、info、导航及缩放实现，先整理成统一的数据结构再扩展。示例的原始页码、重排数组、diagramId、条件分支和固定总览尺寸属于该案例；移植时同步处理，优先改为稳定页面 ID 和每张图自身的 bounds，避免复制出只能处理原 11 页的程序。

修改已有交付物时直接编辑该文件，保留用户已经接受的内容与交互；只将本次范围所需的改动引入。说明文字的修改不应顺带改变布局和图形语义。

### 实现和验收

- 默认内联 HTML/CSS/JS/SVG，主体画布可复用已验收的 Pattern。新建系列按主题保留封面、单套底部文字步骤导航和右上角 Info；解释按需展开。可点击矢量总览提供 fit、缩放、拖动与复位；小屏固定图解 fit 画布，允许页面滚动。使用[画布尺度](references/visual-system.md#画布尺度与交互验收)控制默认放大上限。
- [键盘连续阅读](references/visual-system.md#键盘连续阅读)先遍历有序子态再跨页，跨页到相邻页边界，首尾停留。章节按钮按章节跳转。只保留有助理解的对象操作。
- 按[可视化交付契约](references/visual-delivery-contract.md)核对概念、shape、图元、箭头、选中解释、导航、Info、fit、缩放后命中、边界布局和离线依赖。语法、模拟 DOM、浏览器分别记录。从报告入口走通封面、章节或步骤、总览、Info 与键盘阅读，并核对跨页语义连续性。交付实际校验过的离线 HTML 与下载入口。
- 收录 Library 时用主题图沿用目录封面尺度；按现有构建同步离线版、来源指纹与验证。已收录主题保留身份及版本，新主题单独命名；按授权发布。

## 总 Workflow 交接

接入统一 workflow 时按同组 ai-infra-visualization 的 `references/task-contract.md`（独立安装包内从本 Skill 的 `references/task-contract.md`）交付领域对象、关系、证据和缺口，由呈现 Skill 和 Systems UI 接续。

复用 catalog 分组中的模型图解时，明确选择具体变体入口，核对 renderer、依赖和该入口的浏览器记录。DeepSeek V4 与 V4.1 分别核验。
