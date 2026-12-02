# openPangu MoE 分支选择 · visualization plan

- 代表任务：保持 `allreduce` 和 `TP > 1`，切换 Ascend 950，核对 `_forward_allgather(use_allreduce=True)` 与 `_forward_fused_moe` 的优先级，再关闭源码返回同一分支和视角。补测 `TP = 1` 时的 fallback。
- 领域路由使用 model-architecture-extractor 的源码事实、条件分支与稳定 ID 约定。只覆盖 Decoder Layer → MoE → `_forward_single` 这一段，取实际源码 AST；卡型和 TP 是所选条件，层数、专家数及运行观测待真实配置或采集。
- observability-design-style 定义交互调查：保持条件、优先级和目标同屏，区分已判定、命中和短路跳过；选择任何判定或实现均能查看源码。用独立 AST 执行结果验证界面计算。
- 新建 Pattern：检查 catalog 中的模型架构 V4/V4.1、Pangu Layer Atlas 及训练计算图。V4.1 的 `PtoV41Adapter.project` 接收层级展开和固定 DeepSeek 图投影，能定位分支对象；缺少三个外部条件的状态输入、按源码先后求值以及跳过行反馈。Layer Atlas 负责层和训练浏览。以 v41 为验收参考，单独实现可求值的决策图。
- design-spatial-systems-ui：对照 v41 真正入口的深色坐标画布、顶部身份及浮动操作、底部缩放、右侧源码。桌面 1280×720。源码面板覆盖右侧，保留场景 transform 和所选对象；窄屏将源码放入全宽覆盖层，画布支持拖动及缩放。
- 工作台：复用 v41 的共享 Liquid Glass runtime/CSS，组件宿主为顶部参数栏、信息按钮、缩放栏及源码面板；新图使用专用 renderer。保留作用于该任务的选中、源码、缩放、适配、主题和信息；DeepSeek 的层选择、架构投影和实测信息图层由当前范围裁剪。
- ai-infra-glyphs：入口 MoE 使用 `system-op / layer-op / router` 及 `PtoOpGlyph.render`，128×32，圆角 16、15px 图标、原 badge。正式入口 `reports/llm-compute/diagram-legend-library/op-glyph.js`（SHA-256 `1b086357e0e2d0c88327908b425f6edc6f227583f6d4dfb6322ec17df2fd579e`），图标 `op-icons.js`（`a2d430dcf655d38bcb09428f7b2645990e761a3b6abee1b3401b8cc18e804408`）。条件与函数调用使用带标签的中性节点和控制流箭头，避免混为计算 OP 或张量。
- 选择填充 `#ddf893` 与黑字，焦点用下划线或填充；当前命中与手动查看的证据对象分别维护。所有操作有单一 hover/focus 提示。关系从矩形端口起止，条件切换保持几何和 ID。

## 验收结果

- 通过。1280×720 实际渲染对照，v41 和新页均从 `file:` 入口打开，顶栏 Liquid Glass 滤镜生效。新页首屏同时展示六条规则、调用目标和当前命中读数。源码浮层会覆盖右列部分内容，条件列及当前路径起点保持可见，关闭后恢复完整右列。
- 通过。20 组条件的调用目标及参数与隔离执行的 Python 分支一致。覆盖 Ascend 950 优先、TP 门槛、两种 `use_allreduce` 和 fallback。
- 通过。拖动、缩放、适配、键盘选中、核对源码，Esc 关闭后焦点、选择和画布 transform 保留。检查选中 fill、无选中 stroke、正式 router 胶囊几何、图例与深浅主题。390×844 检查源码面板触达与边界。
- 通过。目录校验 57 项，Chrome 两页执行期间无控制台或加载错误。机器记录见 [validation.json](validation.json)。
- 待运行验证。真实模型配置、NPU 执行和通信观测。
