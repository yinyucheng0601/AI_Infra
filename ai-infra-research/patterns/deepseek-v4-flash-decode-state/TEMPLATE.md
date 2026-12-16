# Decode State 双步模板

以「位置 p 被覆盖后，下一步的 Query 还能读到什么」为代表任务。入口为 [Flash](index.html) 和 [Qwen3-Next](../qwen3-next-decode-state/index.html)。同一界面契约允许各自的状态适配器，不能互换两份配置直接运行。

## 宿主与绑定

1. 输入一条请求的已知前缀、两个相邻的绝对位置 t 和 t+1、两个层号、追踪位置 p。先声明模型版本、缓存初始化与回滚假设、位置起点、形状的全局或分片口径。位置与词表 ID 分开存储。
2. 适配器按请求、层、状态类型、物理槽和版本标识快照。每行提供三个 states 与两个 steps。步骤的 before 和 after 必须引用同一行相邻快照，第一步 after 与第二步 before 是同一对象。改变时间、层或输入后重算快照。追踪位置、缩放和检查对象独立保存。
3. 每次写入记录覆盖、失效、聚合的来源区间和可读取的实体 ID。聚合保留多对多依赖，区分原始位置、投影、索引键、主缓存、临时排名和实际读集。压缩依赖只能说明信息来源，不能证明某个位置的实际贡献。
4. 按层纵排，横向依次为步前、t 算子、共享的中间快照、t+1 算子和步后。重复位置共用追踪 ID。画布允许按层定位、点格、定位移出、展开、暂停、反向拖动、查源码、返回。动画从绑定的事件与真实 SVG 端口生成。演示时长无性能含义。
5. 新适配器实现 [state.js](state.js) 的 pair(t, ids, pos)、snapshot 和 trackPosition 等价接口。由 [scene.js](scene.js) 定义各行和事件，检查器按角色、层和位置绑定源码，播放只读该事件序列。Qwen 的内嵌 D.cfg、slot、trace 和 scene 是旧接口，build.py 只复用其宿主、图元、相机、播放器等通用片段。

|核验对象|Qwen3-Next|DeepSeek-V4-Flash|
|---|---|---|
|层定位|48 层，每四层末为 Full Attention|取 compress_ratios 前 43 项，MTP 单列|
|位置去留|卷积宽 4 左移，p+4 离开。Full K/V 追加|p % 128 写环形槽，p+128 被覆盖|
|持续状态|卷积、递推矩阵、独立 K/V|局部 KV、主压缩器和独立索引压缩器的 KV / score、压缩条目|
|不可逆聚合|递推矩阵不能按位置取回|CSA 的 Ck 取前组前半通道与当前组后半通道，首组屏蔽前驱。HCA 每 128 个位置聚合。两者都按通道加权|
|临时量|门控、衰减、查询与输出|Query、Indexer 排名、路由、层内四路混合。只有压缩索引状态跨步持久化，排名每步重算|

## 依据和复跑

[官方配置](https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash/blob/60d8d70770c6776ff598c94bb586a859a38244f1/config.json) 决定参数。使用 [参考推理实现](https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash/blob/60d8d70770c6776ff598c94bb586a859a38244f1/inference/model.py) 的单 Token 分支。离线检查器从 source.json 读取保留原行号的节选，版权归 DeepSeek 所有。本例范围为位置 0–4095，按 ModelArgs 默认分配长度限定，与模型配置的最大上下文分开。0 表示首个位置的初始化，B 是逻辑批量。无真实 Trace。模拟分数由角色、层、位置和条目编号确定，排序取前 K。模拟的 Hash 表由层与模拟 Token ID 决定。未推算真实激活、时延或注意力权重。

本目录执行 `rtk python3 build.py` 生成独立 HTML，`rtk python3 build.py /path/to/model.py` 可从指定版本重提取节选。执行 `rtk node verify.cjs` 检验三个边界、全部层与回读。安装 Playwright 的环境执行 `rtk node browser.cjs`，可用 CHROMIUM_EXECUTABLE 指定 Chrome。更新目录指纹后，在 ai-infra-research 执行 `rtk python3 scripts/validate_catalog.py` 和 `rtk python3 scripts/build.py`。

验收时追踪 0，在 6→7 可见 C0 和 C1 重叠，在 127→128 可见局部失效后 CSA 读 C0、C1，HCA 读 C0，SWA 无对应表示。2050→2051 核查候选 512→513，且落选项仍存在于主 KV。回到 Qwen 追踪 t，在 t+4 验证卷积移出与 Full K/V 保留。

## 播放与场景

Flash 在左下角放置回放场景，底部中间复用 [Atlas 双层进度条](../npu-memory-atlas/variants/index_training/composition.css) 的游标和阶段样式，保留 Qwen 的播放时钟、键盘与逐事件控制。下层按解码步和层聚合连续事件，宽度随事件数变化。操作提示从同一时间轴读取当前事件并跟随算子，暂停保留，复位或打开源码时收起。画布常驻位置、条目与读取结果，形状和分组细节通过悬停或源码查看。

## Layer Stack 接入准备

以 [L25](index.html?layer=25) 为例，从双层对照点「层内计算图」聚焦一层，保留三份状态和两列计算。层内图完整保留 Input Tokens 到 Output Tokens 的首尾。build.py 从 layer_stack/inference-layer-stack.html 提取 FlashFront.draw、appendGlyph、appendResidualGlyph、CSA 布局与 V4 模型资产，校验主干 43 层配置。architecture.js 调用该渲染器并为两步绑定各自的状态、源码与动画。两个时间步独立折叠和展开，详情中的计算图布局和残差路径由 FlashFront 生成。双层概览保留缓存行的紧凑布局。按 data-layer-id、data-position-id 和子节点 data-node-id 定位算子。add1 以 input 为旁路，add2 以 after-attention 为旁路。每段独立生成 post 和 comb，四路汇合只在本步有效。只有 local、index、compress 的结果可以跨步继承。Layer Stack 宿主尚未挂载本视图。

两个时间步共用架构节点，各自引用对应步的状态。只有真实请求与位置可对应时才绑定 Trace，预设回放保留独立的数据来源。

高饱和填色表达主体图中的计算、状态与依赖。场景、层定位、展开按钮和检查器使用中性选中态，即使控件由 SVG 绘制也遵循 UI 规则。自动与悬停提示共用半透明黑底、背景模糊和白字。

在仓库根目录启动本地服务后，设置 ROOT_URL 并运行 rtk node compare-stack.cjs，默认使用 http://127.0.0.1:8916/ 。对照宿主及独立页的 L0、L2、L25，依次检查默认状态、MoE 展开、Attention 展开。比较前将两份图的局部坐标系调整到相同缩放。

## 展开与视野

[层内计算图](index.html?layer=25) 从 FlashFront 保留主分组和 CSA 子组的点击回调，两个时间列各自保存展开集合和返回视野。Decode 适配器管理缩放和平移。点哪一步就以该列为目标，HCA 聚焦展开区域，CSA 首次展开只显示一级算子和缓存，内部子组以点击对象的中心保持屏幕位置。收起 Attention 恢复进入前的相机，再次展开 CSA 从一级算子开始，子组按需逐级展开。

双层概览按层、时间列和算子保存独立展开状态。加号仅在本列显示当前节点的直接子项。压缩未触发时只展示投影和中间状态提交。mHC–FFN 展开至 DeepSeekMoE 为止。保留缩放，底部空间不足时按需平移。进入完整图使用「层内计算图」。
