# Tensor 图元迁移

用 `rtk python3 ai-infra-research/scripts/audit_tensor_glyphs.py --output /private/tmp/ai-infra-tensor-call-candidates.json` 刷新全仓候选清单。扫描结果用于发现调用和覆盖，页面及生成源按下表核对。

| 页面与视图 | 调用或生成源 | 目标与进度 |
|---|---|---|
| PanGu Layer Atlas 2 · 2.5D 缩略层面 | `layer_stack/layer-stack-face.js` | `tensor` 已接入，保留 RMS 与异常提示 |
| PanGu Layer Atlas 2 · 层内图 | `layer_stack/layer-front.js` | `tensor` 已接入，保留 Query 检查入口 |
| PanGu Layer Atlas 2 · 采样矩阵 | `layer_stack/pangu-layer-stack_2.html` | 保留元素级坐标、数值和异常编码 |
| Rank Memory Atlas · 核内计算图 | `patterns/npu-memory-atlas/variants/index_comm/approved-glyphs.js` | 普通 Tensor 已接入，带所有权的真实分片保留独立几何。两个宿主的 Dense 计算图通过 Chromium 样式和本地分片检查，完整 MoE 另见下一项 |
| 分布式训练与 Training Integrated V2 · 完整训练图 | `training-graph/canonical.js` 与 `index_training/full-graph-source.js` | 折叠 Attention 状态已接入，按 shape 绘制的矩阵与端口保留，离线训练页已重建，MoE 通过 Chromium |
| Training Integrated V2 · 层面缩略图 | `patterns/npu-memory-atlas/variants/index_training/stack-face-source.js` | 已接入，保留训练层结构与异常提示 |
| Paged Attention Graph · 数据节点 | `js/studio-graph-legend-skin.js` | 已接入方格 Tensor 和圆点 KV Cache，节点尺寸及语义关系沿用原图 |
| PanGu Layer Atlas · 层内图 | `layer_stack/layer-front.js` 和 `pangu-layer-stack_副本.html` | 已接入，共用层内图的旧回退已删除 |
| Inference Layer Stack · 层面、层内图和 KV Cache | [推理层栈图元](inference-value-glyph.js) 与 [样式](inference-value-glyph.css) | 保留已确认的视觉基准；DeepSeek V4.1 渐进讲解复用同一入口 |
| Reduction Memory Inspector · 应用上下文图 | `patterns/reduction-memory-inspector/index.html` 的 `renderScope` | `tensor` 已接入 |
| LogSumExp Case 5 · 应用上下文图 | `prototypes/logsumexp-case5/build.py`、`page.html`、`visual-contract.json` | 已重建离线页，六个作用域 Tensor 通过 SVG 检查，逐元素模型验证通过 |
| Reduction Memory Inspector · 算子数据与索引检查 | 同页的逐元素映射与选择 | 保留元素级渲染 |
| RMSNorm · 950 · 生命周期 Tensor | `prototypes/rmsnorm-performance-investigation/build.py`、`app.js` | 已接入内嵌 renderer 并重新收录 Pattern |
| Add + RMSNorm · 910B · 生命周期 Tensor | `prototypes/fused-add-rmsnorm-independent/build.py`、`app.js` | 已接入内嵌 renderer 并重新收录 Pattern |
| LayerNormV4 · 生命周期 Tensor | `prototypes/layernorm-v4-950/build.py`、`app.js`、`page.html` | 已接入内嵌 renderer 并重新收录 Pattern |
| 训练并行与通信报告 · 数据角色图 | `reports/llm-compute/training-parallel-communication-v1.html` 的 `tensorNode` | 已接入，25 个报告节的默认状态通过 VM 渲染，图例库重新生成 |
| AI Infra 汇报 · 49 张 Layer Atlas 层面 SVG | `ai-infra-visual-arch-v3/prepare-launch.cjs` | 已从正式 renderer 重建并验证 SVG |
| 大模型推理到集群 · 抽象 Tensor 与显式 KV 缓存对象 | `reports/llm-compute/llm-inference-dense-to-clusters-v1.html` | 已接入，24 个章节默认状态经过 VM 渲染；Chromium 验证 Attention Tensor 与 MLA 四个缓存图元 |
| DeepInfer Performance Atlas V2 · 抽象 Tensor | `reports/deepinfer-system-20261021/v2-visuals.js` 与 `build_v2.py` | 已重建离线报告，35 个状态经过 VM 渲染，Chromium 验证执行阶段 Tensor。完整来源锚点审计依赖原临时 checkout |
| Qwen3-14B · 模型架构 | `patterns/model-architecture-qwen3-14b/decorate.js` | 已迁移两行 Tensor 与参数样式。Chromium 验证展开图的图元及连线 |
| DeepSeek V4 · 模型架构 | `patterns/model-architecture-v4/vendor/patterns/model-architecture-v4/pattern.js` | 旧网格已替换，节点框保留交互边界；Chromium 验证默认视图 |
| DeepSeek V4.1 · 模型架构与现行离线报告 | `patterns/model-architecture-v41/…/decorate.js`、`deepseek-v41-architecture/sync-tensor-bundle.py` | 已迁移 Tensor 与 Attention KV Cache。L24 展开态和现行离线报告均通过 Chromium |
| 正式图例 · 循环携带、缓存索引、跨核交接 | `logic-refined.cjs` | 已统一调用实色 Tensor 与圆点 Cache；有效区矩阵仍以专用几何表达 |
| 正式图例、Skill 快照 | `build.cjs`、`scripts/package_investigation.py` | 默认 Tensor 和 KV Cache 卡片已重建，随包提供 renderer、预览和来源指纹 |
| 演示文稿 · 阅读页与 Slidev 层面 | `build.py`、`presentation/scenes/layers.html` 与各自运行脚本 | L18 行内图已同步，连线绑定正式图元底板；发布副本仍待盘点 |
| 演示文稿 · 离线 Layer Atlas iframe | `ai-infra-visual-arch-v3/sync-layer-live.py` 从 `layer_stack/pangu-layer-stack_2.html` 生成 | 已同步正式 renderer 和本地依赖，Chromium 验证架构模式 |
| `history/`、`before-ablation` | 版本快照 | 保留历史对照 |

新图元通过 `PtoTensorRoleGlyph.render` 调用。需显式声明 `tensor` 或 `kv-cache`。实际页面仍需验证样式叠加、显示位置与交互。

使用 `rtk python3 ai-infra-research/scripts/audit_tensor_glyphs.py --check` 检查已迁移调用文件的旧 renderer 回流及显式 variant。

浏览器回归入口为 `scripts/verify_tensor_glyphs_browser.cjs`。1440 × 1000 的 Chromium 实测已通过正式图例样例、PanGu 缩略图和层内图的底板透明度、角色色、黑字和几何类型，以及键盘进入和返回。可通过 `TENSOR_SCREENSHOT_DIR` 输出三个页面状态。

同一 Chromium 回归已扩到 Paged Attention 和 RMSNorm 系列三页。LayerNormV4 曾有一条活跃区间 CSS 把格子覆盖为黑色，已在页面模板删除旧规则并重新生成。四页复测均通过。

图库生成在收录 Pattern 后自动运行 Tensor 检查。覆盖范围见审计脚本中的调用与宿主条目。错误 variant、旧 renderer 及非选中态的格子或底板覆盖会报告文件和行号。已用临时副本注入错误 variant 和黑色格子覆盖，确认两类输入均被拦截。Chromium 继续负责检查实际生效的样式。

[全仓候选与来源清单](tensor-call-inventory.json)记录扫描命中、行号和可验证的副本来源。演示文稿图库的现有子集由 `ai-infra-visual-arch-v3/sync-tensor-assets.py` 同步，五个已刷新 HTML 入口的本地 JS/CSS 引用均存在。已归档 DeepSeek V4.1 v1/v2 的过往渲染作为历史对照，当前 Pattern 的两行 Tensor 已迁移。

本地 `ppt/assets/` 的 Layer Atlas、图例库与已收录 Pattern 资源已从维护源同步。六个分发 HTML 的本地脚本和样式引用已验证；预编译演示文稿运行包仍需单独核查。

Slidev 当前源码已在隔离输出目录完成生产构建，新运行块使用正式底板锚点。本地旧部署入口仍引用它原先的编译运行块，因此同步脚本在该入口的 L18 底板保留选择器兼容类。49 张层面与维护输出逐字节一致，L18 查询节点的底板与旧锚点通过 XML 校验。新构建未替换部署入口。

`llm-compute-diagrams` 独立 Skill 包也已随附同版 renderer 与预览。已逐字节核对包内两个文件与正式库。

沿当前预编译 Slidev 入口的静态依赖，定位到仍内嵌旧 L18 的有效 fixture。同步脚本现同时刷新该 fixture 和独立 layers 场景，保留旧运行时用于查询连线的选择器兼容类；两处 XML、编译块语法和同步幂等性通过。

Chromium 已从仓库中现行 Slidev 预编译入口导航到第 9 页，验证实际加载的 L18 Query 底板和格子样式。连线起点与同一底板的右边缘中心误差小于 1 SVG 单位。独立 layers 场景也使用同一图元。验证通过本地回环服务进行。

全仓扫描的 106 个候选均已有处置记录。现行 Slidev 入口的静态依赖检查会拦截包含旧 Tensor 底板的可达 fixture。三份旧 fixture 和一份旧运行块在当前入口的模块依赖中不可达，保留为其他构建的对照。内嵌 HTML 的资源另按生成来源核对，并通过 Chromium 验证当前入口，避免用模块依赖扫描代替 iframe 验收。

PanGu 迁移前后对照使用 Git 基线 `8d201fa7c5256d06c034794a887489af4d7280c5` 与当前工作树，在 1440 × 1000 的同一视口和 L18 选择下截图。Chromium 实测旧版 Query 背景不透明度为 1，当前角色色底板为 0.75。回归同时检查实际渲染的 12 × 12 单元、对称内距和至少 4 单位留白。单行、双行、缩略、圆点两种排列及代表宿主均已通过。

在交付前用 `audit_tensor_glyphs.py --check --verify-inventory <清单路径>` 比对实时扫描和已审核清单。变更项或缺少处置的候选会列出文件名并使检查失败。图库构建运行已迁移调用、宿主样式和当前分发 fixture 的检查。
