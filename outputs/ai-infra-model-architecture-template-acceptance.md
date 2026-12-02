# AI Infra 模型架构图模板验收

## 成品与数据

| 交付物 | 范围与证据 |
| --- | --- |
| [大模型架构图模板](../ai-infra-research/patterns/model-architecture-v41/template.md) | 使用既有 Model Graphviz、画布、Liquid Glass、源码 Inspector 和正式 OP / Tensor / KV / 残差图元。注册模型绑定，数据和来源各自加载。 |
| [DeepSeek V4.1](../ai-infra-research/patterns/model-architecture-v41/index.html) | 保持 Flash 1017、L24 默认视角和原入口。核对 V4.1 专属投影、图层证据及历史浏览路径。 |
| [OpenPanGu V2](../ai-infra-research/patterns/model-architecture-pangu/index.html) | 采用仓库的 92B 测试配置。整网从 Token IDs 到 Logits，主干 L0–45，独立 MTP L46–48。可用下拉选层，定位 Attention 或 FFN，展开后查看 DSA／SWA、KV 及 Dense／MoE 的子结构及其源码。 |
| [PanGu 来源与验证](../ai-infra-research/patterns/model-architecture-pangu/model_architecture_validation.md) | 模型包固定 6 份源码、配置和许可快照的原路径及 SHA-256。运行部署、融合／通信策略、芯片事件与实测性能未绑定。 |

## 验收记录

| 项目 | 结果 |
| --- | --- |
| 双模型实际入口 | Chrome 1280×720，通过同一页面绑定两份模型资产。验证无限画布、Liquid Glass、深浅主题、tooltip 的鼠标悬停和键盘聚焦。 |
| 模型差异 | 核对 V4.1 L24 的 CSA2 复用，PanGu L0 DSA/Dense 含 Block Post Norm、L2 SWA/MoE。V4.1 的 `Block.hc_post` 使用 `post` 与 `comb` 做多流加权混合，已切换到 HC Merge。逐元素加法保留 Add。查看展开、折叠、正式残差／KV 图元与实际端点，核查源码后继续从原层和原视角操作。 |
| 数据回归 | DeepSeek 的离线数据包与 canonical graph/source 快照相符。PanGu 构建脚本按当前快照重建结果一致。模型源证据限定在所属资产，避免在 PanGu 出现 DeepSeek 精度推导。 |
| Workflow 与 Skill 分发 | 总 Skill 先判定成品类别和模板，核对必需关系和操作，再分流为绑定资产、扩展模板变体、新建 Pattern。编辑器可见三条路径。Skill Creator 静态检查、分发包引用和内容字节一致性通过。 |
| 独立试跑 | 输入一句 PanGu 架构图需求、源码和参考页。执行者自行找到模板并选择「绑定资产」，交付隔离目录下的本地成品，独立验证整网、展开、KV、mHC、Inspector 返回和主题。发现选层 tooltip 缺失，已修共享入口并复验。此轮覆盖同源资产发现与绑定，未覆盖陌生模型的从零提取。 |
| 模型架构任务反例 | [MoE 分支选择器](../ai-infra-research/patterns/pangu-moe-dispatch/pattern.html) 可运行，但缺整网和主干选层，未通过架构图验收。 |
| 新建 Pattern 独立试跑 | [L24 ↔ L2 Attention 对照](model-architecture-template-evidence/comparison/index.html) 要求同屏、双向关系定位和同时核对两侧源码。候选架构模板只有单图、单 Inspector，RSFA 的契约是指标比较，Layer Atlas 只有单模型导航。独立执行者选择新建组合 Pattern，复用实际架构边、源码和正式图元。Chrome 验证 3 组对应关系、4 项单侧差异及 10 条真实边，覆盖双向选择、键盘聚焦、单侧无对应和双源码。试跑范围为 Attention 的代表关系。 [选型和复跑](model-architecture-template-evidence/comparison/README.md) · [验收](model-architecture-template-evidence/comparison/validation.json) |
| 第二种模板 | [Critical Path Swimlane](../ai-infra-research/patterns/critical-path-swimlane/template.md) 登记数据、运行入口、时间轴语义、适配点和验收。通过数据及接口检查。Chrome 操作真实工作台完成缩放、Fit、原始事件证据和返回。 |
| 视觉对照 | [V4.1 深色 L24](model-architecture-template-evidence/v41-dark-l24.png) · [PanGu 深色 L2](model-architecture-template-evidence/pangu-dark-l2.png) · [V4.1 浅色 L24](model-architecture-template-evidence/v41-light-l24.png) · [PanGu 浅色 L2](model-architecture-template-evidence/pangu-light-l2.png) · [PanGu 整网](model-architecture-template-evidence/pangu-dark-overview.png) · [PanGu FFN 聚焦](model-architecture-template-evidence/pangu-light-l2-ffn.png)。 |

浏览器验收覆盖 `file://` 与本机目录预览。目录的 PanGu 入口、共享模板链接、PanGu Inspector 和 V4.1 默认入口均已在回环预览服务打开。线上和设备实测仍未进入验收。

## Pattern 目录盘点

按 `catalog/assets.json` 中的正式 Pattern 登记，未登记模板的条目使用实际入口进行后续盘点。模板的浏览器覆盖按真实受测入口记录。

共 23 项，其中 2 项已登记成品模板，1 项已有图元调用契约。

| Pattern | 目录入口 | 接入状态 |
| --- | --- | --- |
| `training-graph` | [入口](../ai-infra-research/patterns/training-graph/index.html) | 待盘点输入、关系和操作契约 |
| `reduction-memory-inspector` | [入口](../ai-infra-research/patterns/reduction-memory-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `expand-broadcast-inspector` | [入口](../ai-infra-research/patterns/expand-broadcast-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `unpack-layout-inspector` | [入口](../ai-infra-research/patterns/unpack-layout-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `paged-attention-graph` | [入口](../ai-infra-research/patterns/paged-attention-graph/Design/Toolkit%20Studio/graph-style-preview.html) | 待盘点输入、关系和操作契约 |
| `model-architecture-v41` | [入口](../ai-infra-research/patterns/model-architecture-v41/index.html) | 首批 · 双模型完整路径已复验 |
| `csa-swimlane` | [入口](../ai-infra-research/patterns/csa-swimlane/index.html) | 待盘点输入、关系和操作契约 |
| `critical-path-swimlane` | [入口](../ai-infra-research/patterns/critical-path-swimlane/index.html) | 第二类 · Trace 工作台操作已复验 |
| `memory-inspector` | [入口](../ai-infra-research/patterns/memory-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `pass-error-cases` | [入口](../ai-infra-research/patterns/pass-error-cases/index.html) | 待盘点输入、关系和操作契约 |
| `atlas-950-anatomy` | [入口](../ai-infra-research/patterns/atlas-950-anatomy.md) | 待盘点输入、关系和操作契约 |
| `csa-pass-field` | [入口](../ai-infra-research/patterns/csa-pass-field/index.html) | 待盘点输入、关系和操作契约 |
| `diagram-legend-library` | [入口](../ai-infra-research/reports/llm-compute/diagram-legend-library/index.html) | 已有图元调用契约 · 供模板引用 |
| `atlas-950-explorer` | [入口](../ai-infra-research/patterns/atlas-950-explorer.md) | 待盘点输入、关系和操作契约 |
| `inference-layer-stack` | [入口](../ai-infra-research/patterns/inference-layer-stack/index.html) | 待盘点输入、关系和操作契约 |
| `pangu-layer-atlas-2` | [入口](../ai-infra-research/patterns/pangu-layer-atlas-2.md) | 待盘点输入、关系和操作契约 |
| `pangu-layer-atlas` | [入口](../ai-infra-research/patterns/pangu-layer-atlas.md) | 待盘点输入、关系和操作契约 |
| `training-visualization-integrated-v2` | [入口](../ai-infra-research/patterns/npu-memory-atlas/variants/index_training.html) | 待盘点输入、关系和操作契约 |
| `npu-memory-atlas-training` | [入口](../ai-infra-research/patterns/npu-memory-atlas/variants/index_comm.html) | 待盘点输入、关系和操作契约 |
| `unpack-case3-inspector` | [入口](../ai-infra-research/patterns/unpack-case3-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `scale-broadcast-inspector` | [入口](../ai-infra-research/patterns/scale-broadcast-inspector/index.html) | 待盘点输入、关系和操作契约 |
| `rsfa-performance-comparison` | [入口](../ai-infra-research/patterns/rsfa-performance-comparison/index.html) | 待盘点输入、关系和操作契约 |
| `rmsnorm-residency-reuse` | [入口](../ai-infra-research/patterns/rmsnorm-residency-reuse/index.html) | 待盘点输入、关系和操作契约 |
