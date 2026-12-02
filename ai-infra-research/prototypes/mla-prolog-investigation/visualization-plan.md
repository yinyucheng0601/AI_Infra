# MLA Prolog 可视化与呈现契约

## 调查任务

从普通或跳过写回的 KR Cache 槽位出发，定位 token 与 Cache 区域、计算分支、异构核交接和固定版本源码。固定范围为案例目录的 MlaProlog V1 BF16 非量化路径。默认使用 token 2、KR Cache 与 PA_BSND。

| 开发者操作 | 稳定对象与关系 | 可核对的反馈 |
| --- | --- | --- |
| 从 KR 槽位反查结果来源 | kr ← rope-k ← workspace ← mm2，读取 cache-index | 高亮活跃路径，Query 与 KV 内容路径保留可选 |
| 切换布局 | 固定 token、Cache 对象和 slot，替换 layout | Page / Row 保持，物理区间重算，矩阵高亮反映写入行与列块 |
| 核查写回 | kv-write、kr-write、scatter | 行号、条件、元素区间和字节区间可核对 |
| 查看核间交接 | mm2、workspace、cv-set、cv-wait、vec-done、host-tiling | 区分 GM 数据依赖和 Set／Wait，支持跳到 Host 分核和页大小字段 |
| 返回与继续调查 | 作用域内对象、配置、源码和问题 | 关闭浮层保留选择与视角，复制与 JSON 导出共用当前结果 |

## 资产绑定

| 层 | 来源 | 适配与验收 |
| --- | --- | --- |
| 控件 | prototypes/_shared/demo-ui、Compute Investigation 成品、Liquid Glass v2 | 直接嵌入共享右上图标、位置尺寸、单一 tooltip 与教程复制。底栏高度 44 px，检查胶囊、焦点、滤镜和磨砂面板 |
| 计算图 | Paged Attention Graph | 复用正式架构路由作为障碍兜底，优先直连端口。渐进展开当前 OP 的参数输入与证据 |
| 格子 | Scale Inspector | 适配其填色和稳定选择交互。以 Cache 逻辑槽、页内行、物理列块驱动矩阵 |
| 证据 | Critical Path Swimlane、Compute Investigation | 按对象组织源码定位与返回。交接轴使用源码依赖顺序 |
| 图元 | Diagram Legend Library | 使用 LogicGlyphs 的 Tensor、OP 类别与存储 renderer。同步和 tiling 用具名节点 |

## 证据边界

选定版本的源码给出分支、读写、同步与地址表达式。固定 fixture 给出两页、每页 32 槽、BF16、KV 512 与 KR 64，以及 [11,31,32,45,-1]。它覆盖页尾、页首和负槽位。

地址是相对各自 Cache 缓冲区的推导区间，使用半开区间。具体 AIC/AIV 核号、真实事件顺序、时间与执行重叠需实际 tiling 与采集数据。当前交接导出调查上下文，后续结果需用同一对象、版本与配置回绑。
