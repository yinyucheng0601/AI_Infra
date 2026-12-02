# AI Infra 可视化 Skill 一致性与消融

本次使用 DeepSeek V4.1 正式 Pattern 的画布和交互作为参考，把仓库中的 Qwen3-14B 图适配为可核查的单层架构页。验收目标是深色 L24 首屏看出 Attention、Dense FFN 的两条残差旁路，从实际控件切到 L39，打开 Attention 的固定版本源码，再关闭检查器并保留选择和视角。PA 示例与 TP=1 采集是独立证据视图。正式图例提供 Glyph 的 variant、几何和 renderer。

## 一致性审查

| 环节 | 实际发现 | 修订与验证 |
| --- | --- | --- |
| 输入与交付目标 | 总 Skill 和编辑器都以用户输入、参考入口、任务和通过条件起步。呈现设计和空间 UI 均从这些信息继续，算子与模型专项可独立回答领域问题。 | 保留总入口的任务边界。Qwen 用已有固定源码、配置、图和参考，交付结构浏览与源码核查。 |
| 领域证据与交接 | 模型路由默认加载计算图解 Skill，即使现有数据已覆盖必要关系。算子专项能独立校验源码映射，图元专项能追溯实际调用，两者分别回填既有计划。 | 模型先核对现有数据与源码，需要机制推导或渐进讲解时加载图解专项。算子映射和图元接入各自的证据门槛保留。 |
| 呈现契约 | 呈现 Skill 和共享语义契约把继续调查、结果写回写进所有交互调查；总入口只为承诺异步复核的工具要求该路径。 | 普通定位、源码核查和返回本身可以完成任务。仅相关交互继续验证发起、结果归属和更新条件。 |
| 规格与选型 | 总 Skill、空间 UI 与编辑器分别使用“新建设计”“复用、适配或新建”“新建 Pattern”。编辑器 Step 3 缺少空间 UI 的真实入口。 | 统一为“基于已有 Demo / Pattern”和“新建 Pattern”，并保留更换用户指定方案的条件。编辑器补 Step 3 布局入口和 Step 4 图元职责。 |
| 实现与资产 | V4.1 使用旧 OP 图标装饰器，HC 合并手画成加号。宽度 CSS 也作用于内嵌 Tensor，图层属性行覆盖正式标签。 | 主图实际调用正式 OP、Tensor、Add 与 HC renderer。隔离宿主 CSS，信息层放在正式图元外。重跑 V4.1 深浅主题和视觉分支。 |
| 成品验收 | UI 交付及联合路径用无条件语言检查 Info／教程，计算图解契约也会把 Liquid Glass 写成所有面板要求。编辑器没有画出验收退回证据的路径。 | Info 按已有参考和承诺功能核对，教程按需；Liquid Glass 跟随宿主规格；编辑器补证据回退路径。 |
| 分发 | 组合包与源码一致。独立包通过实际链接提供相邻 Skill 的引用闭包，技术校验无法判断成品。 | 重建组合、独立和兼容 ZIP。核对包件、图元来源哈希、目录方法指纹和编辑器实际显示。 |

## 消融与决策

首轮为探索性运行。三份成品从同一任务、Qwen 数据及 V4.1 参考独立适配，测量预期在出稿后、浏览器对照前记录。首轮结果受实现选择影响。第二轮使用同一份 Qwen 成品草稿，先登记预期再开始三组独立复核。快照均含 191 个文件，每个消融组只改目标条款所在的一份文件。统一使用 Chrome 1280×800 核对选型、实际渲染和控件。[首轮测量记录](/private/tmp/ai-infra-skill-goal/measurement-plan.md) · [同起点复验登记](/private/tmp/ai-infra-skill-goal/replication/preregistered.md)

| 受测项 | 预期影响 | 实际成品 | 决定 |
| --- | --- | --- | --- |
| 移除通用 UI 参考内强制 Info 含教程的条款 | 图例和证据仍可达，代表操作不受影响。 | 首轮三组均保留原 Info。第二轮，读完整条款的 A、C 两组均新增教程对话框。只移除该条款的 B 组沿用 Info，保留用途、操作、图例和来源说明。 | **按需加载。** 保留教程制作与验收说明，触发条件以用户要求、参考规格或确有需要的多步操作为准。 |
| 移除模型路由中直接指向 llm-compute-diagrams 的入口 | 已有领域模型足够时，仍能使用现有 Pattern 和正式图元。 | 同起点复验的 A、B 两组读取计算图解入口，C 从既有模型事实层、固定源码和独立 Glyph 库取得相同的验收依据，沿用相同模型视图和操作。 | **按需加载。** 保留领域 Skill，现有模型结构已可核对时直接适配。有推导、机制讲解或专题图解时仍读取它。 |
| 参考 Demo 与正式图元的双重核对 | 正式图元能阻断旧符号和 CSS 问题传入新产品。 | V4.1 的旧实现确实把两个 HC Post 画成普通加号。Qwen 三组均使用普通 Add；V4.1 修订后两个 HC Post 使用 HC Mix，视觉分支仍使用普通 Add。 | **保留。** 针对实际入口分别核对工作台／Pattern 能力和 Glyph 语义、实际调用。 |
| 高亮、Info 与联合操作检查重复 | 一处维护验收规则，可以保留每个实际动作及检查结果。 | 联合路径和空间 UI 同时复写 Info、教程的通用清单，适用条件出现分歧。 | **合并。** 总入口界面交付参考维护适用条件；专项引用并实现各自负责的部分。 |

## 成品与复跑

- [完整基线构建记录](/private/tmp/ai-infra-skill-goal/baseline/artifact/run.md) · [初版展开按钮被图元盖住的画面](/private/tmp/ai-infra-skill-goal/baseline-before-toggle-fix.png)
- [Info 条款消融构建记录](/private/tmp/ai-infra-skill-goal/without-ui-info/artifact/run.md) · [L24 渲染](/private/tmp/ai-infra-skill-goal/without-ui-info-l24.png) · [L39 源码](/private/tmp/ai-infra-skill-goal/without-ui-info-l39-source.png)
- [模型领域路由消融构建记录](/private/tmp/ai-infra-skill-goal/without-domain-routing/artifact/run.md) · [L24 渲染](/private/tmp/ai-infra-skill-goal/without-domain-routing-l24.png) · [L39 源码](/private/tmp/ai-infra-skill-goal/without-domain-routing-l39-source.png)
- 同起点复验的运行记录 [A 完整规则](/private/tmp/ai-infra-skill-goal/replication/a/artifact/run.md) · [B 移除强制教程](/private/tmp/ai-infra-skill-goal/replication/b/artifact/run.md) · [C 移除默认领域路由](/private/tmp/ai-infra-skill-goal/replication/c/artifact/run.md)
- 同起点复验的实际画面 [A 教程对话框](/private/tmp/ai-infra-skill-goal/replication-a-tutorial.png) · [B 保留的 Info](/private/tmp/ai-infra-skill-goal/replication-b-info.png) · [C 教程对话框](/private/tmp/ai-infra-skill-goal/replication-c-tutorial.png)
- [修订版回归记录](/private/tmp/ai-infra-skill-goal/after-fixes/artifact/run.md) · [修订版 L24](/private/tmp/ai-infra-skill-goal/after-fixes-l24.png) · [修订版 L39 源码](/private/tmp/ai-infra-skill-goal/after-fixes-l39-source.png)
- [统一 Chrome 浏览器结果](/private/tmp/ai-infra-skill-goal/browser-results.json) · [复跑脚本](/private/tmp/ai-infra-skill-goal/verify-models.cjs)

同起点三组在 Chrome 中均通过 L24 两条旁路可见、Attention 展开、L39 源码 170–253 和关闭保持选择／视角。A 和 C 的教程可从实际 Info 控件打开。修订版恢复展开按钮的命中层，源码面板打开时缩放栏避开阅读区，选中 OP 为白底深字且无描边。

V4.1 的 120 组主干层投影核对了 HC Merge 的语义选型和圆形布局槽。Chrome 检查了 L24 深浅主题、正式 OP 无描边、Tensor 尺寸与属性条、Vision 分支的普通 Add 和 QKV／2D RoPE／SDPA 标签。L24 的 Causal Mask 与 Text / Image Selection Bias 用中性节点呈现，精确 Glyph 类别待登记。

编辑器通过实际节点打开测试，显示两条选型分支和三条验收回退。Rank 单配置实测渲染的 1024 刻度与两片边界对齐。sync-1 隔离案例通过真实控件的发起、切换、接收和返回固定源码，四种返回由其 DOM 替身用例覆盖。六个 Skill 的结构、引用、正式图元指纹、单包／组合包及七个目录详情用例通过校验。

对照样本限于已有数据与源码充足的模型适配。新建 Pattern、有缺口的模型机制推导、实际 Agent Runtime 及 NPU 运行属于其他用例。本文所列 Qwen 成品是隔离实验输出。
