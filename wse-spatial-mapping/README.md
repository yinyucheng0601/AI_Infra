# 空间映射 · 昇腾 910B 与 MTIA 300

在 AI_Infra 根目录执行 `rtk python3 -m http.server 8816 --bind 127.0.0.1`，打开 http://127.0.0.1:8816/wse-spatial-mapping/ 。需要同源访问 layer_stack、pass-explorer 和 ai-infra-research。

## 画布控件

左上切换计算或通信，顶部选择模型层与算子，右上设置集中管理硬件、皮肤和说明。点分屏进入双画布，再次点分屏切换方向。直接点图中的 Block 选择计算位置，点击层标题下钻。点击底部 K 进度可直接定位层级和编号。选中 Tensor 后显示切片入口。分屏、键盘选择、切片反查和控件遮挡检查见 `verify-controls.cjs`。

## 四层画布

默认 L20 · Full / QK。每层标题及旁边的展开图标可展开查看。展开 Rank 时保留 Chip 和 Core 便于追踪，Esc 返回总览。各层在自己的二维坐标里排版，映射到同一个 SVG 世界。Front 使用等比正投影，只绘制一个平面，状态行和分块共面，按原始高度为各层及连线留出空间。2.5D 倾斜，Side 从另一侧展开。Tensor、Rank、Chip、Core 平面以 planeAxes 的两个基向量投影。不同层允许分别设置宽和深，不能单独旋转其中一个方向。文字、命中区域和映射线共享相机。滚轮缩放，拖动平移，点百分比复位。悬停查看对象卡片。键盘可聚焦操作项，触屏支持长按。卡片优先放在当前层外侧，受分屏边界约束。

1. **张量切片**。左右为输入，居中为当前累加结果。选择一个 K 分段会同步两个输入、局部缓冲和当前指令。K1 为第一段，矩阵小格为角色纹理，形状见标签，区间见悬浮卡。输入来自 mapping.js，张量纹理复用 pass-explorer/vendor/tensor-role-glyph.js。点击底部「切片」可直接选择 Head、SB 或轮次，并核对 Token 和 qk_order。播放按步骤推进，速度与实测耗时无关。
2. **Rank 内分块**。默认同时显示 TP 组的 Rank 0 和 Rank 1，编号各自从 B00 开始。QK 和 PV 每个 Rank 24 块，Query、KV、输出投影分别为 64、32、16 块。选取一个 Block 会同步更新张量范围与核内通路。再点该块可聚焦单一 Rank，第三次点选可单独展开核内。按 Esc 返回总览。
3. **芯片空间映射**。默认进入 Ascend 910B。Chip 上方是同一 Rank 内按 Core ID 排列的运行记录，按该任务跨度画出各核的开始偏移和执行时长。点击核可固定读数。下方按选中的 Block 画输入、计算和交接关系，点击逻辑单元可在 Core 核对相应步骤。两侧 GM 对应两个操作数，位置不表示 HBM 分区、物理布线或路由跳数。投影算子没有匹配的逐核记录，改画实际的归约分段。
4. **核内通路**。L0A、L0B 为左右输入缓冲，L0C 为累加缓冲。它们和 L1、Cube、MTE、UB、Vector 在同一平面内按功能分区。虚线表示切片映射，进入核内视图后实线和箭头表示数据流。每个 Block 的悬浮卡按该块编号与当前队列轮次计算。KiB 取单个 Tile 元素数乘其类型字节宽度。默认 B06 第二步，Q 为 32 × 128 BF16，Kᵀ 为 128 × 128 BF16，累加为 32 × 128 FP32，对应 8、32、16 KiB。核内的 Cube、MTE2、MTE1 及混合核的 V0、V1 由编译窗口决定。选择核内单元可查指令与同步。没有将 Block 编号当作 Rank ID 或物理核坐标。

**MTIA 300**。上面两层给出作为输入的逻辑任务，下面两层同时切到 MTIA 的 PE 网格和所选 PE。使用相同编译窗口做布局分析，未采集 MTIA 运行。原图 `mtia-source.html` 不变，`mtia-adapter.js` 提供真实位置状态、分区、路由跳数和阶段，`mesh-plane.js` 的 mtiaWindow 用每个当前 Tile 的 shape 和 dtype 重算单播量与 KiB·hop。点击输入可追踪消费者，点击 C 再点空 PE 会同时移动任务和下方 PE 详情。存在多个消费者时展示序号靠前的输出。展开 Chip 可切换切分、查看全部路径及播放。独立的「MTIA 原图」沿用 128 × 128 FP16 数据，Front 支持拖动与原图代价比较。

### 映射验收

| 对象与路径 | 实现与依据 | 核对操作 |
|---|---|---|
| Tensor → Rank | `ascend.js` 调用 PtoTensorRoleGlyph.render，`rank.js` 以 R/B 复合 ID 绑定 | 选 R1/B14，核对输入切片、工作区和 Core 的同一编号 |
| Rank → Chip | `chip.js` 的 fanFromRank 和 chipDrawing，`blocks.js` 的 plate 复用 createBox3D。distributed_meta.json 指明 Ascend910B | R0 的 QK-PV Core ID 6 应显示 384.74 μs，切换 Block 不改写记录 |
| Chip → Core | `coreDrawing` 复用 plate，核内单元与 `mapping.js` 的阶段同源 | 检查 L0A 8 KiB、L0B 32 KiB、L0C 16 KiB |
| MTIA → PE | `meshDrawing` 和 `peDrawing` 复用原图坐标和共用面板组件。功能分组按 [Meta PE 介绍](https://ai.meta.com/blog/meta-mtia-scale-ai-chips-for-billions/) | 初始 QK 2 × 2 为 188 KiB·hop，PV 为 155，原图 320。移动 C₀₁ 后核内坐标同步 |

## Rank 和皮肤

Rank 背部的三条线对应两个输入和一个累加结果。选中 Block 的前沿指示它在本 Rank 的逻辑序号，下面的展开面给出核内通路。播放时的脉冲按归约步展示参与关系，时间间隔无测量含义。在单独展开的 Rank 或 Core 中，核内板的前沿也可切换 K 分段。展开 Tensor 可查看 QK-PV 的中间结果和交给 Merge 的 mᵢ、lᵢ、Oᵢ。每项按一个 32 头窗口显示，最终分两次写入，每次 16 行。

右上角的衣服按钮打开皮肤菜单。默认石墨外观沿用原来的 Tensor 和 MTIA 角色色。橙色光路使用圆角走线和橙色截面，蓝色机架使用半透明点阵与同色的蓝色填充，建筑线框使用投影网格与红色分层。外观偏好只写入本机浏览器的 wse-spatial-mapping.skin.v1。切换时保留相机、算子、切片和原图布置。原图通过 mtia-adapter.js 应用颜色与纹理，保留其原生几何和操作。

## 接入点

- 右上角拨盘直接挂载 layer_stack/inference-layer-stack.html 的 .view-dial 和 cycle-view，atlas-adapter.js 复用 setViewInstant / syncStackDial。计算图区同源载入 [DeepSeek V4.1 Flash 架构导览](../ai-infra-research/patterns/model-architecture-v41/vendor/patterns/model-architecture-v41/step1.html?guide=architecture)。architecture.js 复用导览的图元与过渡动画。左侧七个层级支持点击、上下键和连续拖动。模型层栈的 L0–39 来自主干层元数据。点 K 进度可按编号选择层和算子，通信及 MTIA 原图下在设置中选择。⌖ 进入对应层的 Attention，投影节点及稀疏注意力的 QK / PV 按算子类别关联硬件分块。入口不加载旧 GEMV 草稿。
- 四种皮肤的 Rank、昇腾 Chip 和 Core 参照 ai-infra-research/patterns/npu-memory-atlas/variants/rank-material-3d.html，blocks.js 从 layer_stack/box-3d.js 导入同一 createBox3D，由当前算子的分块和核内角色构造独立部件。板厚和表面几何不表示容量或物理核坐标。WebGL 不可用、Front 和 Side 使用同一组构件的 SVG 面。共享 Box3D 的 axes 选项同步投影分块与材质，此页面关闭底光，默认等轴测不变。同一高度并列的模块互不遮光。

## 数据依据

本地 CSA 参考样本的 Host 编排见 `passes_dump/00_frontend.py` L1774–1794，输入按两个 Rank 组织。`rank.js` 逐 Rank 读取 [Trace 明细](../pass-explorer/trace-cores.csv)，仅保留 qk_pv_aic 和 qk_pv_aiv，按最晚核函数结束减最早启动求联合跨度。悬浮卡中的数值属于一次混合核采集。没有拆分成独立的 QK、PV 或 Block 耗时。表缺失时省略实测数值。

按[昇腾官方的存储单元与搬运关系](https://www.hiascend.com/developer/techArticles/20240823-1)区分 AIC 和 AIV。板面分区用于表达逻辑依赖，厚度和位置不对应物理封装。跨核连线表达本地编译产物中的 TPUSH / TPOP 关系，未推断硬件直连或中继路径。

[分享对话](https://chatgpt.com/share/6b2b3d60-1c18-83eb-b8e0-db05213dd588) 用 V4.1 讨论模型到昇腾资源的可观测性。计算图使用 V4.1 Flash 1017 的模型数据，空间映射沿用 V4 Flash 本地 CSA 参考编译窗口。不同层的同类投影共用相同编译示例，未采集每个模型层的部署。源目录为 PyPTO3-main/Data/DeepseekV4/_jit_l3_decode_csa_20260903_010617。mapping.js 按以下编译记录推导。

|对象|源码位置|可核对的关系|
|---|---|---|
|qk_order → Block|passes_dump/00_frontend.py L1492–1523|有效块优先。示例使用全有效输入，队列表项 = Token × 5 + SB，队列位置 = Block + 24 × 轮次。样本为 256 Token。|
|Q、KV、QK、P、PV|同文件 L1555–1576|每个有效块分两个头块，每次 32 头。QKᵀ 使用 32 × 512 和 512 × 128，PV 使用块内 Exp 的 BF16 转换结果和复用的 KV。Oᵢ 为局部量，尚待 merge。索引是逻辑窗口，KV 下标指候选槽位。|
|L0 与同步|next_levels/decode_csa_test/kernels/aic/qk_pv_aic.cpp L459–535、551–626、636–706、756–825|TEXTRACT → set_flag / wait_flag → TMATMUL 或 TMATMUL_ACC。QK 每次归约 128，PV 每次 32。Event 号按头块与交替缓冲推导，可复用。Vector 交接与 MTE 不是同一条依赖。|
|核函数|next_levels/decode_csa_test/orchestration/decode_csa_test.cpp L1169–1195|24 个 SPMD Block，MixedKernels 为 48 / 49 / 49。|
|投影窗口|00_frontend.py L917–931、1067–1081、1277–1288 和同目录下的编译核 kv_proj_matmul、tp_o_a、qproj_matmul|KV 为 Split-K 的一段，输出取局部第一个分组的 Oₐ，Q 取完整 64 行分支的量化投影。L0 步长取各自 Left / Right tile 类型。|

[采集口径与证据边界](../pass-explorer/trace-analysis.md) 记录了运行时 Task 和物理 CoreId。采集未提供逐项 qk_order、有效掩码、Block → CoreId 的对应关系、逐条搬运量及等待耗时。界面未将逻辑编号绑定到实测物理核。

## 回归检查

在可解析 Playwright 的环境运行 `rtk node wse-spatial-mapping/verify.cjs`，可用 CHROME_PATH 指定 Chrome。verify-planes.cjs 比较两种硬件四层 的长边和进深方向，检查 WebGL 与 SVG 命中区域配准、逐块悬浮内容、独立展开、默认缓冲读数、路由与换位跨视图一致性，以及 390 × 810 下的展开与返回。verify-flow.cjs 以浏览器开启动画，检查从输入经 Chip、Cube 到输出的先后次序和 PE 换位。主回归检查 1440 × 900 下的图与算子联动、切片与同步、三档硬件下钻、三视角、400% 平移和分屏边界，以及 MTIA 原图交互。运行 `rtk node wse-spatial-mapping/verify-skins.cjs` 可单独检查四套外观、两个 Rank 的选择与展开、键盘菜单、切换状态保持及浏览器偏好。

## 计算与通信之间的内容切换

昇腾总览可点按或横向拖动左上角的胶囊。视角、缩放和平移保持，开始切换时暂停 K 归约播放。可用 `?mapping=fabric` 打开通信映射。MTIA 原图及 PE 对照保留计算映射，不复用昇腾部署。

- `fabric.js` 使用同一 SVG world 内的 Tensor、Rank、Chip 节点，按进度重排 Block 顶面、收起 Core，围绕当前 Rank 的参考 NPU 展开网络。Block 合并动效不表示单个分块和报文之间的绑定。
- 网络来自 `layer_stack/lingqu-hardware.js` 与配套样式的 LingquHardware.board。布局将两个 Rank 放在对称的 1、6 号参考槽以对齐 Front。其余设备只显示拓扑。槽号不代表采集配置中的 device_ids [1,3]。切换设备仅查询端口，Mesh 和八个平面高亮不表示数据包的实际路径。
- 三个通信阶段来自 CSA 的 00_frontend.py。AllGather L205–242 和 L1649，每方向 256 × 4096 × 2 字节。分组交换 L1708–1764，每方向 4 × 256 × 4096 × 2 字节。ReduceScatter L1143–1176、L1766，每方向 256 × 4096 × 2 字节。不含本地写入、协议和信号。播放只表示方向，不编码耗时。阶段可独立于矩阵算子选择。
- `verify-fabric.cjs` 使用与 verify.cjs 相同的 Chrome 和 NODE_PATH。检查中间帧、Front 对齐、双向选择、所有投影下 400% 的单屏和两种分屏交互。
