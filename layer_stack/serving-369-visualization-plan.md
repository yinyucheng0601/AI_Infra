# Serving #369 · Layer Atlas 可视化计划

成品为原入口中的实验调查视图。沿实验选择、原图定位、局部比较、来源、返回的路径验证。以 1600×1000 与 390×844 为浏览器检查尺寸。

## 挂载与呈现

| 读图目标 | 实际入口与对象绑定 | 画法 |
| --- | --- | --- |
| 层叠 → 层内 → 返回 | 正式 Pattern inference-invocation-layer-stack 的 patterns/inference-layer-stack/index.html 跳转到原推理宿主并透传参数。invocation-binding.js 只解析 Qwen 采集调用；实验使用独立 experiment 参数与证据表，复用宿主层选择、setViewInstant、renderFront、captureSceneState、restoreSceneState。PanGu 的关联入口沿用其 PanGu 数据契约。 | 扩展推理宿主，保留架构、缩放与对象身份，关闭实验恢复相机和请求。 |
| 共享地址 | #token-workspace，层内 raw；#355 的 scratch prefill 因果窗口，不绑定 V4 Trace 或物理页 ID。 | 与相邻 query 对齐共享偏移，实测地址准备与请求延迟分行。 |
| 空闲 Rank | B1 的逻辑 EP8 rank 条件与 front-graph 的 attention、残差、moe；历史测量在四卡。 | 逻辑选择驱动现有节点和边的状态。专家交换保持参与，空闲分支复用残差。 |
| 验证头 | #request-links 的输出端口，Lib #1916 K5 TP1 目标验证投影与采样。 | 同 80 行尺度，分别选择 rank 本地请求数及服务并发。旧图使用历史固定容量。 |
| 输入预算及组合 | #request-links 的输入端口，层内 MoE 与调度范围。 | X3 全局预算和各 DP 独立预算只表达归属，不补预算或逐 Rank 数据。#364 由同一组合控件选负载，绑输入上传、Prefill 选图、MoE slab、Decode 容量。 |
| 其余方向 | serving-369-data.js 的对象 ID、挂载、方向、测量和来源。 | 有归属证据则定位；Serving 编排和 V4.1 专属对象用端口或局部视图。仅候选数据、编译与失败保留原证据口径。 |

## 图元与空间

沿用宿主 appendGlyph 内的 PtoOpGlyph.render、PtoTensorRoleGlyph.render、appendCacheGlyph 和残差 glyph。复用原 geometry 与 viewBox，实验图层以数据行、填充和连线表达变化。Rank 使用逻辑编号，证据缺失的部署与硬件映射不绑定。使用宿主 --ink / --panel 与实心选中填充，深色文字，独立键盘焦点；控件沿用 data-tooltip 入口。源内层号、形状和 V4 runtime 数据属于参考架构。比较面板使用现有底部观察空间，证据按需展开，不挂接旧 Traceview。

## 来源

Serving #369 的 GitHub API 版本更新于 2026-12-01 02:01:50 UTC。#355 和 #364 当前 PR 正文覆盖 12 月 1 日的组合栈及负载。Lib #1916 的目标验证头路径与 #387/#1902 的 propose-first 路径保留各自版本。Lib #1970 的 B1 以当前 PR 与 Issue 中的提交为依据。GitHub API 补丁与提交差异确认了 #355 的地址序列与 RoPE、#1916 的本地采样和 TP 对齐、#1970 中 d5d6bb1f 的双零条件与残差复用、#364 的 stage_full、192 行 MoE 与短尾图条件，以及 #1902 的 draft KV 与 propose-first。X3 公开记录提供实验描述和汇总，未关联可核查的实现 diff。


## 初版覆盖与证据层级

- 73 个可选条目。11 月 23 日：方向 1–5、A5 动态头、1+2+3 和 1+4+5 组合。11 月 27 日：A2、A3、B1、E1、G3，A–G 未合入记录、Serving 与 Host 对照及历史最快组合。11 月 30 日：X2–X6、X8。12 月 1 日：#355 同栈与 #364 增量各六档。
- 明细契约是 serving-369-data.js。每项记录决策、对象 ID、基线与候选、读数或运行记录、来源。对象 ID 调用 serving-369.js 内的层内图、输入、输出或组合挂载。V4.1 独有对象映射到接入边界或局部图，V4 层序保持参考语义。
- #355 的 128 槽因果窗口只推导逻辑位置。B1 EP8 的 R0 活跃、R1–R7 空闲为可复现的逻辑条件输入，历史 TPOT 属四卡。#1916 空 Rank 的 16 行投影和占位采样由 diff 的 max(1, …) 和向上对齐公式确定。
- OP 复用 diagram-legend-library/op-glyph.js（SHA-256 1b086357e0e2d0c88327908b425f6edc6f227583f6d4dfb6322ec17df2fd579e）。Tensor 与 KV 复用宿主 35 高 Tensor role viewport 和现有 Cache geometry。B1 绕行、验证头及组合标注从实际对象坐标推导端点。
- 缺同版本同负载 Trace、原始逐请求配对样本和逐 Rank 运行数据。B1 当前设备独立复测、#1970 整组比较和 #364 饱和单项归因待补。AgentX 输出差异仍待解释。

## 初版浏览器验收

- 1600×1000 与 390×844 Chrome，使用回环白名单的原 Layer Atlas 路径。通过 #369、相邻 Query、B1 双分支与历史/编译读数、动态头 rank 行数与并发切换、X3 三项读数、#364 负载选择与四处标注边界、来源链接、返回和原相机恢复。两端均通过直接 experiment 链接、Qwen 切换、层内下一层及缩放。
- 桌面遍历 73 个选项，均可打开。窄屏检查中修复了原层内导航与视角拨盘的命中重叠，并复测了 #364 四处标注的相互遮挡。截图检查基于证据抽屉收起的页面。
- 目录校验、共享硬件产物指纹检查、PA 执行映射与 Task 源码图检查通过。原型使用公开记录中的设备结果，未进行本次设备复测。

## 主体视图叠层

- Serving 是叠层开关。总览的 Embedding 与 LM Head 提供输入和验证头的对象入口；层内图的 SWA Cache 与 MoE 对应地址与 B1。图层随宿主的 SVG 相机平移和缩放。
- SWA 在原层内图的 Cache 端口旁展开共享 Token / Page 轴，连续区间使用统一坐标，局部显示位置选取、来源与恢复目标。B1 在 MoE 端口旁切换逻辑 Rank 与双零条件，当前路径改绘在原 Attention 与 FFN 图中。历史读数使用零起点的两个轮次刻度。
- A5 在原输出端连接投影与采样行轨；X3 在原输入端显示预算汇聚和拆分；#364 用同一比较范围连接有证据的输入、首层 MoE 和输出侧边界。配对读数用同一行尺度，按需打开证据。
- 底图复用原 Tensor、OP、Cache 与残差；新几何为地址区间、投影行轨、逻辑 Rank 和预算归属，使用宿主黑白灰。点击入口放大局部；用图内关闭图标或 Esc 退回，来源由相邻的文档图标打开。组合读数可通过图中控件定位 MoE 和 Decode，再回到输入端。叠层的按钮与滚轮共享 5% 缩放下限，以局部适配为 100%。宿主模型、层选择与相机控制继续可用。原 Token / Task 面板继续使用宿主数据。窄屏聚焦时让出宿主独立的 KV 缩略图区域，退出后恢复。
- 从 8897 的原入口用 Chrome 在 1600×1000 与 390×844 通过对象定位、滑窗三种边界、#355 来源、B1 双零与基线路径、TP1/TP2 行数及服务并发、X3、#364 组合负载与 MoE/Decode 往返。白色选中填充、来源关闭、原相机恢复、模型切换、选层和缩放通过。没有新增设备采集。
