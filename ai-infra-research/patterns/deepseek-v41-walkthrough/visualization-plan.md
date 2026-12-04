# DeepSeek V4.1‑Flash 架构讲解

默认路径从 L24 开始，在同一张图中逐步展开。整网按钮提供单独的折叠总览。模型使用 V4.1‑Flash 1017 的现有版本化源码与图数据。构图参考 InfraTech 的 V4.1 对照和官方 Figure 3–5。KV Cache 粘贴稿用于阶段和部署描述，部署口径独立于参考 `model.py`。

| 对象 / 操作 | 挂载与验收 |
| --- | --- |
| 画布、缩放、源码 | 同一 `model-architecture-v41` 预览、Graphviz、Liquid Glass 和 Inspector。独立入口开启讲解模式。比较同一视口下的图元与控件。 |
| 播放、拖动 | 直接挂载训练页的刻度与阶段标签生成器，并在隔离的播放区载入训练页的进度条和布局 CSS，播放步由模式脚本绑定。整网、选步、拖动、键盘模式切换共用同一状态。 |
| OP / Tensor / KV / 残差 / 专家 | 沿用 V4.1 的 `decorate.js`、`information-layers.js`、正式 `op-glyph.js` 与 `tensor-role-glyph.js`。状态张量与持久缓存复用 Inference Layer Stack 的 inference-value-glyph.js。专家池复用 Atlas 的 drawMoe、expert-layout 与训练图 expert-glyph。保留图元原始比例。 |
| 跨层关系与证据 | 从 canonical edge 找实际来源、目的和源码，主图用已投影的实际端口。L3 突出压缩 KV 与复用 Top‑K；L24 突出 L20 的压缩 KV 与 Indexer K 和本层生成的 Top‑K。 |
| 选中与焦点 | 导览胶囊和画布图元选中使用中性高亮实填与深色文字。键盘焦点使用下划线或独立填充。 |

| 阶段 | 在前一步基础上展开的对象 |
| --- | --- |
| 模型架构 | X → Attention 子层 → Y → FFN 子层 → Z。两个子层各有四条并行残差线，从左侧接入对应的 HC Post。 |
| Block | 展开两个子层的混合权重计算，分别连到本子层的 HC Post 与下一子层的 HC Pre。FFN 的读入权重跨到 L25 Attention。 |
| Attention | 将原有的 Attention 节点展开为 Query 与窗口 KV 两路，经稀疏注意力合流，再投影回 HC Post。 |
| KV 共享 | 在同一个注意力子层中接入压缩主 KV、Indexer K 和位置索引。默认追踪 L20 → L24。 |
| MoE | 在已有 FFN 子层内展开路由、Top-6、共享专家与结果合并。 |
| 输入与记忆 | 向 L24 输入上游延伸至其余 Block、两处 Engram、文本和图像输入。 |
| 输出与 DSpark | 从 L24 输出接到后续 Block、LM Head 与 DSpark 草稿分支。 |

主链复用训练页的 `layoutTrainingRows`，同一子层内的串行算子沿一列自上而下排列。渲染复用 `graph-renderer.js` 的按键更新，已出现的模型对象在后续默认阶段保留同一 SVG 元素。新增节点从父模块或已有输入展开，原节点随布局移位，新增或改道的边沿路径绘制。长距离镜头先拉远再聚焦，开启减少动态效果时直接定位。

### 四路残差、数据图元与专家分组

X、Y、Z 按 [B,T,4,5120] 的流维画四路。HC Pre 加权读取，HC Mixes 产生系数，HC Post 将分支写回并加上经 4×4 矩阵混合的残差。沿用推理层栈的蓝色方格 Tensor 与单排圆点 KV Cache，名称与逻辑形状同排。MoE 的专家图取自 Memory Atlas 的 index_training 计算图，核对 Router、Wr、Dispatch、EP 分组、六条选中路径和 Combine，分别标明模型配置、示例编号与并行配置。

## 本地验证

- 1280×720 Chrome。回归脚本 `verify-progression.cjs` 逐对核对六次阶段切换。七步的外层节点与容器数依次为 13、16、24、32、35、64、84，专家组内部的图元单独核查。每一步均包含上一步的对象 ID。脚本另检查首屏主链共轴、残差保留、输入 DOM 身份复用、退回首步、减少动态效果和生产者源码入口。
- 已通过交互核对 L24 读取 L20 主 KV 的生产者源码、本层 Top-K 源码，以及 L3 复用位置索引。L2 Prefill / Decode 均保留主 KV、窗口缓存和窗口值。MoE 首个分组视图高亮六个示例专家和各自的分发、返回路径。切换六页可遍历 384 个不同的专家编号，点击专家可打开源码。
- 在 1280×720 对照两个页面：42×42 播放键左上角均为 (34, 621)，进度轨道均从 (104, 629) 开始，宽 1038 px；游标高 15 px，阶段标签 y=657。讲解页有七个阶段、49 个刻度，训练页有十个阶段、73 个刻度，共用同一生成器。原 Training Graph 可打开、播放与暂停。共享架构模板的 V4.1、OpenPanGu、Qwen3、Gemma 2 和 Qwen3-Next 浏览器回归通过。目录校验通过。
- 属于基于源码的讲解。模型权重执行、逐 token 专家选择和引擎性能测量不在本次验证范围。

### Flash KV 局部视图

在原步骤的 Sparse Attention、Top-K 或共享主 KV 节点内展开局部图，同一节点 ID 继续连接输入输出。沿用正式 OP、Tensor、KV Cache 和播放条；位置、候选和数据载荷用 copy-blue / l0a-violet 实填。局部动画进入播放一次，停止后保留来源和对应位置。以 1017 配置核对 L20→L24→L25，按 DeepInfer 文档单独核对 YoCo 配置和请求生命周期。检查同一压缩位置、L2/L3 的新增字节以及 B29 的存储、命中和换入。

### 全网来源与草稿验证

整网沿两个主干分组展示全部层位，用各层的 kv_source_layer、index_source_layer 和 compress_ratio 推导角色。点 L24 或 L25 核对 KV 和下标的两条来源，再进入第四步的对应实例。第七步从 L37–39 进入三个草稿 Block，按 1017 的 block_size 展开五个位置。用正式 Tensor 和 OP 表达返回值及目标模型验证，用示例前缀区分送验和接受。进场自动播放一次，减少动态效果时直接显示结果。
