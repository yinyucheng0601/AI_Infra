从你附加的 4 个压缩包索引（`ai-infra-visualization.zip`、`ai-infra-glyphs.zip`、`design-spatial-systems-ui.zip`、`observability-design-style.zip`、`operator-mapping-investigation.zip` 的目录与字节大小元数据）来看，这是一套围绕 **AI Infra 可视化、算子/图谱符号系统、空间系统 UI 与可观测性视觉规范** 构建的 Skill 体系。目前可见的只有目录清单和文件大小，单个文件的正文尚未展开，因此以下是基于**包结构、命名与模块划分**的初步 Review，以及快速深入审查的建议。

> **进展** 2026-12-02 核对当前工作区和重新生成的 ZIP。原文列出 5 个包名，当前完整工作流有 6 个 Skill。

### 整体架构观察

* **多层能力拆分清晰**：主轴集中在 `ai-infra-visualization`（含 `SKILL.md`、9 份 `references/*.md`、JSON Schema、关系规则校验与多类 trace/算子 adapter 脚本），并配套拆出 `ai-infra-glyphs`、`design-spatial-systems-ui`、`observability-design-style`、`operator-mapping-investigation` 等子 Skill，覆盖了从算子映射排查、图谱/执行流可视化到字形符号与界面风格的完整链路。

> **进展** 已落地。六个 Skill 同级安装，主入口按需调用领域、呈现、界面和图元能力。计算图解已有独立入口。


* **契约与校验工程化程度较高**：`ai-infra-visualization` 目录下既有 `evidence-graph`、`relation-graph`、`scoped-execution-graph`、`visualization-plan` 的 JSON Schema，又有 `validate_graph.py`、`validate_package.py`、`run_regression.py` 及测试夹具（如 `rmsnorm-relation-graph.json`、`tensor-cross-layer.json`、`pytorch-pypto-operator.json`），说明它不只是“写一段提示词让模型画图”，而是试图把结构化图契约和自动化校验纳入 Skill。

> **进展** 已验证。四份 Schema、图校验器和夹具均在。独立的 visualization-plan Schema 检查已接入工程回归，校验 Schema 和随包样例。


* **跨 Skill 打包存在冗余拷贝**：`ai-infra-glyphs.zip`、`design-spatial-systems-ui.zip`、`observability-design-style.zip` 内部都各自打包了完整的 `support/` 子目录（包含彼此的 `GUIDE.md`、`references/`、脚本和 SVG/HTML 资产）。单包独立分发时省去了外部依赖查找，但多包并存时体积膨胀（4 个包合计解压缩超 1.6 MB，其中包含多个数百 KB 的 `legend-library.html`），后续维护容易出现多份 `support/` 副本不同步的问题。

> **进展** 已修复。当前包已移除 support/。本轮打包遇到同级 Skill 入口即停止递归，仅保留本 Skill 所需的共享文档和资源。六个单包压缩体积合计 5.51 MB → 3.55 MB，减少 35.5%。见[分发说明](README.md)。



### 重点审查关注点

在进一步审阅具体文件内容时，建议重点盯住以下几点：

* **契约与语义一致性**：`cross-layer-identity-contract.md`、`presentation-semantics.md`、`task-contract.md`、`relation-rules.json` 与 `validate_graph.py` 之间的规则是否完全对齐，尤其在跨层算子/张量映射和图谱渲染时是否存在隐性冲突。

> **进展** 工程回归通过。身份作用域、关系方向和证据状态按版本校验。1.1 支持对固定 Trace 复核，1.2 校验登记的关系和证据声明，原始来源由生产方复核。Plan 新增的独立回归项通过。见[跨层身份契约](ai-infra-visualization/references/cross-layer-identity-contract.md)。


* **视觉与交互规范的落地性**：`design-spatial-systems-ui`、`observability-design-style`、`ai-infra-glyphs` 各自定义了视觉系统、图例库和控件资产（如 `liquid-glass-controls`、`op-glyph.js`、`compiler-primitives.js`），需要看它们是作为清晰可复用的设计 Token/组件规范，还是存在风格混杂、规则过重导致原型落地成本偏高的问题。

> **进展** 实现入口已具备。呈现契约定义必需对象和操作，Spatial UI 提供布局、Token 和控件，Glyph 提供正式 renderer。本轮未运行新 Agent 任务或浏览器验收，宿主操作、实际渲染和新建 Pattern 的成品效果仍待验证。


* **适配器与真实场景贴合度**：`adapters/` 下的 `pypto_trace_adapter.py`、`deepseek_capture.py`、`library_dependencies.py`、`unpack_source.py` 等脚本，输入输出假设和异常边界是否足够稳健，能否直接对接你的实际数据格式与调试链路。

> **进展** 已修复 PyPTO 的非法记录诊断。非对象记录报告从 0 开始的索引和实际类型，重复 ID 同时报首次和重复位置，两种情况的回归测试均通过。DeepSeek 和 Unpack 仍按固定来源与配置范围验证，资源扫描覆盖静态可见依赖。本轮未用新的真实采集或 Kernel 扩展覆盖。见[工程工具说明](ai-infra-visualization/references/engineering-tools.md)。



你可以贴出核心的 `SKILL.md` 或某几个关键 `references/*.md` / 脚本片段，也可以直接告诉我你想重点看哪一块（例如图谱契约与校验脚本、视觉/Glyph 规范，还是如何裁剪瘦身并融入你自己的工作流）。

从你提供的压缩包索引来看，当前这一组 Skill 包（`ai-infra-visualization.zip`、`ai-infra-glyphs.zip`、`design-spatial-systems-ui.zip`、`observability-design-style.zip`、`operator-mapping-investigation.zip`）最突出的结构问题是：**主包内含子模块，子包又反向拷贝了主包及其他兄弟包的 `support/` 全家桶**。例如 `ai-infra-glyphs`、`design-spatial-systems-ui`、`observability-design-style` 各自都塞入了包含 `ai-infra-visualization`、`llm-compute-diagrams`、`operator-mapping-investigation` 等在内的 `support/` 目录，导致同一份 `GUIDE.md`、`references/*.md`、`design-tokens.css`、`compiler-primitives.js` 和数百 KB 的图例 HTML 在多个包里反复出现。

> **进展** 当前独立 ZIP 的边界是本 Skill 入口及其所需共享文件。跨 Skill 链接通过同级安装解析，组合包包含六个完整入口。

要让样式调用和 Pattern 复用稳定生效，第一步是把“独立分发式打包”改成**同级扁平安装 + 单一事实源引用 + 显式路由边界**。

> **进展** 已落地。同级目录为维护源，ZIP 由脚本生成。分发校验核对归档字节、链接和模板入口。

### 一、 目标目录精简方案（去冗余、建单一事实源）

建议将各个 Skill 拆解为同级目录放在你的本地 skills 根目录下，每个 Skill 只保留**自身核心资产**，不再相互内嵌完整 `support/` 拷贝：

* **`ai-infra-visualization/`（主编排与契约中心）**
* 保留核心入口与契约：`SKILL.md`、`README.md`、`agents/openai.yaml`、`references/`（路由、任务契约、跨层标识、呈现语义、UI 交付与审查规范）、`scripts/`（`resolve_template.py` 与 `engineering/` 下的 Schema、校验器、适配器与测试夹具）。

> **进展** 已保留。主包包含入口、契约、模板解析、Schema、适配器及夹具。


* 清理内部自带的 `support/ai-infra-glyphs`、`support/design-spatial-systems-ui`、`support/llm-compute-diagrams`、`support/observability-design-style`、`support/operator-mapping-investigation` 冗余副本，改为按同级路径或能力声明调用其他 Skill。

> **进展** 已完成。主包 ZIP 仅有主包目录，跨 Skill 交接通过同级安装。




* **`ai-infra-glyphs/`（算子、张量与编译器图元库）**
* 保留 `SKILL.md`、`README.md`、`agents/openai.yaml`、`references/`、`assets/`（`inventory.json`、`legend-library.html`、`op-glyph.js`、`op-icons.js`、`tensor-role-glyph.js`、`visual-system.js`、`OBJECT-SYSTEM.md` 等）。

> **进展** 已保留。正式图例、清单、renderer 和对象规范随包分发，图元快照以来源哈希核验。


* 移除包内 `support/` 目录下对主包及其他兄弟包的全量拷贝。

> **进展** 已完成。单包保留本 Skill 和直接引用的共享文件，其他 Skill 入口从同级安装解析。




* **`design-spatial-systems-ui/`（空间系统 UI 与交互样式库）**
* 保留 `SKILL.md`、`README.md`、`agents/openai.yaml`、`spatial-systems-ui-style-guide.md`、`references/`（样式指南、Pattern 交互审计、液态玻璃控件、可视化 Pattern、审查规则与交付契约）、`assets/`（`design-tokens.css`、`select.css`、`liquid-glass-controls/` 等）。

> **进展** 已保留规范与控件资源。当前风格规范入口为 [references/style-guide.md](design-spatial-systems-ui/references/style-guide.md)。


* 移除包内 `support/` 冗余目录。

> **进展** 已完成。保留 Spatial UI 自身资源和少量共享契约。




* **`observability-design-style/`（可观测性与证据台样式规范）**
* 保留 `SKILL.md`、`README.md`、`agents/openai.yaml`、`observability-design-system.md`、`references/`（`evidence-workbench.md`、任务契约、呈现语义、候选审查）。

> **进展** 已保留证据台与设计系统文档。共享任务契约、呈现语义和候选审查由主 Skill 维护，单包构建时按需附带。


* 移除包内 `support/` 冗余目录。

> **进展** 已完成。保留呈现设计自身入口及交接所需的共享文件。




* **`operator-mapping-investigation/`（算子映射排查专项流程）**
* 保留 `SKILL.md`、`README.md`、`agents/openai.yaml`、`references/mapping-workflow.md` 及配套排查说明。

> **进展** 已保留 [mapping-workflow.md](operator-mapping-investigation/references/mapping-workflow.md) 和独立映射分析入口。


* 移除包内 `support/` 冗余目录。

> **进展** 已核实。当前包仅随附必要的共享映射交接文档，本轮前后压缩体积一致。




* **`llm-compute-diagrams/`（如单独使用）**
* 建议抽离为独立同级目录，保留 `GUIDE.md`/`SKILL.md`、`references/`、`assets/`（`compiler-primitives.js`、`approved-glyphs/`、`keynote-light/`、图例 HTML 与校验脚本），避免零散挂在多个包的 `support/` 下。

> **进展** 已独立同级安装和打包。使用 [SKILL.md](llm-compute-diagrams/SKILL.md) 作为入口，保留正式变体、图例和编译图解资源。





> 注：如果未来仍需向外部分发“单包离线可用”的 zip，建议在打包脚本中做构建期复制，而不是在日常编辑与 Agent 调用目录中维护多份手工副本。

> **进展** 已落地。共享文件在构建期按需复制，完整离线工作流使用[六 Skill 组合包](ai-infra-visualization-workflow.zip)。分发校验和目录校验通过，工程回归 5 项检查通过，含 32 项单元测试。

---

### 二、 各包之间的职责分工与调用关系

精简后，各包应形成“主路由定方案 → 专项流程定步骤 → 样式与图元定表达”的分层调用链，避免平级抢夺样式与布局主导权：

| 层级 / Skill 名称 | 核心职责 | 负责的“Pattern 复用”内容 | 负责的“样式调用”内容 | 与其他包的调用关系 | 核对进展 |
| --- | --- | --- | --- | --- | --- |
| **`ai-infra-visualization`** | 总入口、任务拆解、图谱契约与交付校验 | `pattern-routing.md`、图谱/执行流选型、`visualization-plan` 与 `resolve_template.py` | `presentation-semantics.md`、`ui-delivery.md` 语义与交付约束 | **上游编排者**：按任务类型路由到 `operator-mapping-investigation`、`observability-design-style`、`design-spatial-systems-ui`、`ai-infra-glyphs` | 已落地。主入口负责证据、模板选型和验收，模板解析定位到具体实例。 |
| **`operator-mapping-investigation`** | 跨层算子/张量映射分析与排查 | `mapping-workflow.md` 排查步骤与证据组织结构 | 沿用主包与可观测/图谱语义，不另起视觉规范 | 由 `ai-infra-visualization` 在算子映射/追踪排查场景下调用，产出结构化映射与证据后交由下游渲染 | 已落地。独立交付可验证映射和源码证据，需页面时回交总流程。 |
| **`observability-design-style`** | 诊断、追踪、指标与证据分析界面的视觉与工作台结构 | `evidence-workbench.md` 证据台与排查面板结构 | `observability-design-system.md` 高信息密度、低干扰的可观测层级与配色/排版规则 | 当任务偏重 Trace / 指标 / 故障定位与证据核对时调用，优先级高于偏空间特效的视觉装饰 | 职责已明确。此 Skill 定义呈现契约和验收条件，布局、配色及控件实现由 Spatial UI 接续。 |
| **`design-spatial-systems-ui`** | 空间系统、多视图工作台与交互控件样式 | `visualization-patterns.md`、`pattern-interaction-audit.md` 布局与交互规范 | `design-tokens.css`、`spatial-systems-ui-style-guide.md`、`style-guide.md`、`liquid-glass-controls` | 负责空间布局、Token 变量与控件交互；在可观测/图谱视图中需受语义与可读性约束，避免特效喧宾夺主 | 已落地。沿总流程选定的路线，负责布局、Token、组件、挂载和界面验收。 |
| **`ai-infra-glyphs`**（及 `llm-compute-diagrams` 资产） | 算子、张量角色、编译原语与计算图图元/图例资产 | 复用已有 Glyph/图元组件与图例结构，禁止自造重复图标 | `op-glyph.js`、`tensor-role-glyph.js`、`visual-system.js`、`compiler-primitives.js` 与 `inventory.json` / SVG 资产 | 作为**底层资产库**被图谱、映射排查与空间/可观测界面调用，保证跨视图符号统一 | Glyph Skill 负责选型和接入核验。计算图解另有领域推导、可挂载画布和完整渐进报告入口。 |

---

### 三、 样式调用与 Pattern 复用的落地规则（防跑偏机制）

理顺目录与调用关系后，建议在主 `SKILL.md` 和各子包入口里固化三条执行规矩：

1. **先定 Plan，再选样式与图元**：遇到可视化或界面生成任务时，先确定任务属于“算子映射排查”“执行流/图谱分析”“可观测证据台”还是“空间系统交互”，明确写出要复用的 Pattern 与已有组件/脚本（如 `op-glyph.js`、`tensor-role-glyph.js`、`compiler-primitives.js`、`design-tokens.css`），再生成页面或图表代码。

> **进展** 已写入现行流程。按交付目标和可用证据确定呈现与模板，再落实样式与图元。纯技术问答可直接答复。


2. **复用优先、扩展受限**：凡是 `ai-infra-glyphs`、`llm-compute-diagrams`、`visualization-patterns.md`、`evidence-workbench.md` 中已有对应图元或布局 Pattern 的，直接调用现有资产与类名/Token，不另写一套平行样式或新图标。

> **进展** 已写入现行流程。逐个检查实际入口能否直接承载或兼容扩展，确有能力缺口时新建 Pattern，并验收代表操作。本轮未试跑新建路线。


3. **样式按场景分主从**：复杂图谱、算子链路与可观测排查优先保证语义清晰、层级分明与对比度，遵循 `presentation-semantics.md` 和 `observability-design-system.md`；空间工作台与控件则统一走 `design-tokens.css` 与 `design-spatial-systems-ui` 规范，不在同一视图里随意混搭冲突风格。

> **进展** 已写入现行流程。呈现 Skill 定义读图目标和操作，Spatial UI 负责布局与控件，Glyph Skill 核对正式图元来源。



---

如果你手头已经有这几份包的 `SKILL.md` 或 `pattern-routing.md`、`design-tokens.css`、`evidence-workbench.md` 等关键文件，下一步可以直接贴出来，我帮你把**路由表、样式调用清单和 Pattern 复用约束**写进具体的规则文本里。s

## 补充评审意见与进展

#### 2. 拓展跨算子／新框架的适配器覆盖

- 目前 `DeepSeek`、`Unpack`、`PyPTO Trace` 等工程工具仍绑定在固定来源与配置范围内。遇到未覆盖的新 IR、Trace 或算子实现时，缺少通用的输入校验与降级边界测试。

> **进展** 部分覆盖。DeepSeek 和 Unpack 已有固定来源与配置边界检查。PyPTO Trace 接收规范化前的事件对象，现已覆盖非法记录和重复 ID 的索引诊断。主流程已要求遇到不支持的格式时收敛到可验证范围。跨格式的统一拒绝或部分接收契约，以及真实新输入的降级回归仍待建立。验收可选一个新 Trace 和一个不同算子的源码输入，核对哪些字段可保留、哪些关系只能留待确认、何时应退出。见[工程工具与适用范围](ai-infra-visualization/references/engineering-tools.md)。

#### 3. 收敛 methods/ 下的历史兼容包与双轨图元入口

- **分发产物冗余**。历史软链接与 ZIP 别名仍并存，建议明确下线或归档计划。

> **进展** 冗余成立，尚未下线。三个约 3.3 MiB 的文件是同一个组合包的现行名称和两个兼容别名。`ai-infra-investigation.zip` 另为约 560 KiB 的主 Skill 单包别名。现行下载入口已指向 `ai-infra-visualization-workflow.zip`。待处理顺序是先盘点并迁移现行文档、校验脚本和消费端的旧名引用，再停止生成别名，最后归档兼容文件与软链接。历史版本继续从对应 tag 查找。见[打包脚本](../scripts/package_investigation.py)和[现行下载入口](README.md)。

- **图元入口双轨**。Glyph Skill 指向正式快照，计算图解仍将兼容图例列为默认读取入口，建议将新任务的图元选型统一交给 Glyph Skill。

> **进展** 成立，入口尚未收敛。计算图解入口一方面引用 Glyph Skill 负责选型，另一方面仍用「默认读取」引向随包图例。后续可把新任务的默认入口指向 Glyph Skill，将旧图例保留给既有报告和离线兼容。修改后应分别核查新任务实际调用的 renderer，以及旧报告原有资产和渲染。见[计算图解入口](llm-compute-diagrams/SKILL.md)和[正式图元入口](ai-infra-glyphs/SKILL.md)。

#### 4. 结合真实执行日志精简 SKILL.md 跳转链路

- 主 Skill 与子 Skill 之间交叉引用较密集。建议结合 `skill-execution-log.md` 排查实际出现的漏读、上下文过载和多余跳转，再精简高频路径。

> **进展** 待按执行记录验证。仓库内未找到名为 `skill-execution-log.md` 的文件。现有消融复核记录了六条路由和部分异常边界，可作为对照，当前证据不足以判定上述三类问题是否发生。补齐逐步读取记录后，可用同一已有 Demo 扩展任务对照精简前后，记录实际读取顺序、重复或漏读的关键约束、返工点，以及成品代表操作是否通过。见[消融复核记录](../../outputs/ai-infra-v1.3.0-post-ablation-recheck.md)。

## 2026-12-02 深入调查

### 2. 适配器覆盖

| 实际输入 | 复现结果 | 已确认的边界 |
| --- | --- | --- |
| PyPTO `trace_view_pypto_1.json`，对象包裹 45,740 条事件 | 根对象直接传入时，把首个键当作第 0 条记录拒绝。取出 `traceEvents` 后，前 500 条全部标为 unknown，其中 498 条原始记录有 `ts/dur)。 | 当前函数接收事件列表，识别 `timestamp/duration`，需要针对原始 Trace 的容器与时间字段适配。 |
| Qwen3 Ascend profiler `trace_view.json`，6,583 条事件 | 整批在第 643 条报重复 ID。第 567 条为 flow 结束、643 条为 flow 开始，两者同用 ID 24。两端时间戳为数字字符串。 | Flow ID 表示关联，事件身份应保留来源和原始索引。时间转换需要按输入格式处理并保留原始值。 |
| 两份以上 Trace 传入 DeepSeek 投影，另测非锁定 Unpack 源和 `axis=0` | DeepSeek 均明确报指纹不匹配。Unpack 分别报源码指纹不匹配和配置超出范围。 | 固定证据投影应继续按来源和配置拒绝。扩展点在导入和降级边界。 |

这两份 Trace 可做第一批真实回归，分别检查容器识别、时间字段、同 ID 多阶段事件，以及缺字段时保留原记录。跨算子源码适配仍只测了拒绝边界，尚无第二个 Kernel 的接入结论。见[PyPTO 适配器](ai-infra-visualization/scripts/engineering/adapters/pypto_trace_adapter.py)。

### 3. 兼容包与图元入口

- **ZIP 别名**。本地三个组合包各 3,433,599 字节且 SHA256 相同。旧单包与主 Skill ZIP 同样哈希相同。当前 catalog 使用现行文件名，打包脚本仍生成三个别名，校验脚本还要求一个组合别名存在。历史 tag 下载链接仍供历史版本使用。见[打包脚本](../scripts/package_investigation.py)和[分发校验](../scripts/validate_investigation.py)。
- **目录软链接和旧 ID**。Compute Investigation Trial 的默认构建路径仍经旧目录读取 Unpack adapter。部分现行原型也会向用户生成旧 Skill 名称。旧 URL 查询参数已有兼容映射。停产 ZIP 别名与移除目录软链接是两项独立变更，后者需先迁移并复跑现有构建入口。见[默认构建路径](../prototypes/compute-investigation-trial/build.py)和[catalog 的旧 ID 映射](../web/catalog-core.js)。
- **图元入口**。冲突可定位到计算图解入口的两条指令，一条把图元选型交给 Glyph Skill，另一条仍默认打开兼容图例。旧图例同时是随包 SVG 校验器的哈希输入，Keynote 浅色还有自己的 manifest。可以先统一新任务选型指令，再逐项核查变体和 renderer 的覆盖，保留历史校验所需文件。见[计算图解入口](llm-compute-diagrams/SKILL.md)和[随包图元校验](llm-compute-diagrams/scripts/validate_approved_glyphs.py)。

### 4. Agent 执行链路

- 消融 A/B 曾将六个入口从 39,321 字节减至 20,711 字节，保留六条路线的关键决策。两题对照了实际工具产物，四题验到了方案。文件体积与产物可以对照，记录中没有逐次文档读取、上下文占用或漏读次数。见[消融实验](../../outputs/ai-infra-v1.3.0-skill-ablation.md)。
- 已有一个具体的复测案例。MoE Expert 调查试跑曾被判失败，后续规则已要求保留训练 Demo 的画布与控件，并将叠层和 Inspector 绑定到同一个选中 Dispatch。现有记录未证实失败属于漏读或跳转过深。复测可从同一训练入口开始，记录实际读过的文档及关键要求在哪里被采用，再现场走原控件切换和 Expert 计数回查。见[既有 Demo 的验收规则](ai-infra-visualization/references/ui-delivery.md#在既有-demo-上扩展)。

## 修复结果

- **适配器**。原生 Chrome Trace 支持容器和事件数组两种输入，保留原始记录、flow ID 和零基索引，数值或数字字符串的时间按微秒读取。完整复验导入 PyPTO 45,740 条和 Ascend 6,583 条。两条 flow ID 24 的记录分别保留为 raw-567 和 raw-643。缺少有效时间的记录保留为 unknown。固定 DeepSeek 采集仍确认两条关系，其他 Trace 明确拒绝。Unpack 从迁移后的默认路径成功生成，新的算子源码及 IR 仍需要领域适配。
- **分发与图元**。三个字节重复的旧 ZIP 已退出当前工作区和构建规则。Compute Investigation Trial 默认使用现行目录。旧目录软链接继续支持历史报告的路径。新计算图解从正式 Glyph Skill 选型，旧图例和浅色资产供兼容，随包 41 个 SVG 的基线校验通过。
- **跳转链路**。主入口把必保主体、原控件、状态读写和同一条证据收进已有 Demo 扩展路线。模板、呈现、布局或图元有对应需求时再查专项入口。补查到 [MoE 验收记录](../../outputs/moe-expert-dispatch/visualization-plan.md)，其中记录了 Chrome 下的原控件操作和相同 Dispatch 对象校验。该记录是本次精简的验收基线，本轮未用新 Agent 重跑，实际读取顺序和上下文用量仍待对照。
