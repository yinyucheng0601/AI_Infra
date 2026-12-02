# 大模型架构图模板

用于从源码和配置浏览模型整网、定位代表层、展开子层并核对来源。适用输入包括只给模型源码，或给源码和一张参考架构图。参考页确定界面和交互，模型结构由目标源码、配置及明确的证据边界决定。

| 契约 | 实际入口或规则 |
| --- | --- |
| 成品参考 | [DeepSeek V4.1](index.html) 的无限画布、Liquid Glass 控件、展开、深浅主题和源码 Inspector。 |
| 实现 | [共享页面](vendor/patterns/model-architecture-v41/pattern.html)、[模型绑定](vendor/patterns/model-architecture-v41/model-bindings.js)、[图投影](vendor/patterns/model-architecture-v41/adapter.js) 和既有 Model Graphviz。旧入口保留，实例通过模型绑定选择。 |
| 模型资产 | 使用 `model_architecture_graph.v1` 的 `roots`、`edges`、`sources`。携带稳定 ID、层 ID、来源指纹、配置范围和未知项。接口通过模型绑定提供主干、默认视角、入口数据路径、标签和根节点布局。 |
| 模型实例 | [DeepSeek V4.1 数据与来源](vendor/patterns/model-architecture-v41/model_architecture_validation.md) · [OpenPanGu V2](../model-architecture-pangu/index.html) · [Qwen3-14B](../model-architecture-qwen3-14b/architecture.html) · [Qwen3 数据与来源](../model-architecture-qwen3-14b/model_architecture_validation.md) · [Gemma 2 2B 独立试跑](../model-architecture-gemma2-2b/index.html) · [Gemma 2 数据与来源](../model-architecture-gemma2-2b/model_architecture_validation.md) · [Qwen3-Next Decode 变体](../model-architecture-qwen3-next/index.html)。 |
| 交付检查 | 以 [浏览器回归](../../scripts/verify_model_architecture_template.cjs) 验证真实入口。记录视口、主题、配置、代表层、操作和未绑定的证据。 |

## 表达与绑定

- 整体主路径从真实输入到模型输出，按模型 → 层 → 子层／模块 → OP 展开。Decoder 层先检查 Attention、FFN 及各自输入输出。每种已证实的子层结构、顺序、Norm 位置和执行条件由目标资产发出。模型范围未证实时，保留可验证的主干及代表结构，标出层数或重复区间的缺口。
- `roots.children` 表示包含。边连接产生值和消费值的实际对象。 `semanticEdgeType` 区分激活、参数、状态、控制和残差，`tensor` 携带名称及有证据的 shape / dtype。折叠时投影到可见代表对象并保留 canonical edge ID。展开和切换层后用稳定 ID 追踪对象，按可见节点重新推导端口和走线。
- 同一关系按角色与依赖匹配。以 PanGu 的 `self_attn` 和 `mlp` 为例，它们对应 Attention 与 FFN，但 Dense/MoE、DSA/SWA、Sandwich Norm、Block Post Norm 仍按各层显示。跨层融合、缓存共享和旁路关系需要源码证据；画面允许逻辑展开，Inspector 说明对应实际调用的位置。
- 图元使用正式 OP、Tensor、KV Cache 和残差 Glyph。模型专用数据可用 `presentation.opCategory`、`presentation.glyph`、`presentation.residualVariant` 声明意图。共享 adapter 优先读取模型数据中的 `presentation.residualVariant`，缺省时按节点名称映射。逐元素残差相加使用 `add`；DeepSeek V4.1 与 PanGu 的 HC Post 也按已确认的呈现使用 `add`，操作含义由节点名、连线和源码引用表达。残差边标明 `residualScope`，跟随该子层旁路；附加分支按实际作用域展开。模块父子关系、连线方向和 glyph 含义要分别核对。
- 用现有输入契约能绑定时新增模型资产和实例。可由同一布局与交互表达的新结构优先作为可回归变体。只有必需关系或操作突破现有契约时，才新建可调用 Pattern 并补齐输入、关系、交互和验收。

## 接入一个新模型

1. 在模型目录登记架构图和源码快照。图数据中 `metadata.layerIds` 按真实层实例排序，`defaultLayer` 必须在该集合中。使用 `roots.children` 组织包含关系，用明确的边描述生产者、消费者和张量角色。每个可检查节点提供 `sourceRefs`，指向可在 Inspector 读取的相对路径与行范围。
2. 在 `model-bindings.js` 注册模型 ID、主干节点、层 ID 查询、标签和根节点布局。常见 Decoder 角色使用 `/attention`、`/ffn`，可展开计算模块使用 `/attn`、`/mlp` 或 `/moe`。需要另一种初始展开时，把它作为模板变体验证。
3. 在共享页面的 `model-data-assets` 声明该模型的数据包。离线包提供 `{graph, sources}`，其中 `sources` 按模型资产记录的路径索引源码文本。实例入口以 `?model=<id>` 打开共享页面，再把实例与模板登记至 Pattern 目录。核对 `file://` 与本机目录预览都能访问。修改模型图元声明时，改模型生成源并重建 graph JSON 与离线 JS，再用 `--check` 核对。

## 单层的多 token 状态变体

当同一层有相邻 invocation 需要对照，图数据为每个 token 使用独立模块 ID。状态节点在 `attrs` 给出整数 `token_step`、跨步骤共用的 `state_key`、实际槽 `storage_slot` 以及 `state_phase`（`read` 或 `write`）。从上一 token 的已更新值连到下一 token 的读取值，沿实际同槽写入与读取声明状态边及 `temporalCarry`。如有两个互不共享的状态槽，保留两条边。

模型绑定在 `scopes` 中按适用层提供两步总览及单 token 定位。可用 `open` 保持两步展开，`layers` 限定入口，`tokenStep` 使范围切换按已选状态的 canonical carry 边找对端，再按同角色阶段找对应状态。Inspector 切换或关闭应保留真实选中的 token 与状态对象。Qwen3-Next 的 L2/L3 用例从两步交接返回源码，并核对相邻 Full Attention 具有独立 KV。

## 从模板推导验收

1. 从正常入口读取整网，找到输入、主干和输出，并选择一个与配置匹配的代表层。模型有 Dense/MoE、不同 Attention 或额外范式时，用能区别它们的层。
2. 按各个受影响的 `model` 参数打开真实入口，保留用户给的视图、层、主题和信息图层参数。检查实际 SVG 的 variant 与符号路径。展开 Attention 与 FFN，核对计算、残差旁路、Add、KV 读写的实际端点。回到折叠层后维持可识别的对象和关系。
3. 在 Inspector 核对代表操作与配置的文件和行号；关闭后检查当前层、展开状态与视角。对照深浅主题、画布、控件和正式图元。
4. 只有局部机制或分支选择的页面缺少整网和选层路径，不能通过模型架构图验收。实际操作与视觉结果优先于文件名、项目结构或脚本退出码。

## 运行验证

从工作区打开实例入口即可使用离线数据。分别运行三个实例目录的构建脚本并加 `--check`，核对页面消费的 JS 数据包与规范图、源码快照一致。有本地 Playwright 和 Chrome 时，在仓库根目录运行以下回归。可用 `ARCHITECTURE_EVIDENCE_DIR` 指定截图目录。

```sh
rtk env PLAYWRIGHT_MODULE=/path/to/playwright CHROME_PATH=/path/to/chrome node ai-infra-research/scripts/verify_model_architecture_template.cjs
```

绑定后若发现共享模板违反交付条件，记录缺口并修共享入口，再回归原实例。仅有只读参考时，把对应验收项标为未通过或未验证。
