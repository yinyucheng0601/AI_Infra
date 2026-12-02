# Worker 执行泳道

适用于在同一 Rank 的 AIC/AIV 核之间核查任务的时间位置、执行区间和 Trace flow。共用 [Sequence Navigation](../sequence-navigation/navigation.js) 的时间窗导航。 [Critical Path 模板](../critical-path-swimlane/TEMPLATE.md) 用于有请求步骤、Host/Device 关系及 slack 口径的 Trace。Worker 任务、flow 和耗时比较由本入口绑定。

| 契约 | 入口与依据 |
| --- | --- |
| 实际入口 | [CSA Execution](index.html)，内置两份 Rank，也可走 Open JSON。选择 Rank 后点选核心任务，缩放对齐同一 Rank 的其他核心，核查原始事件再返回画布。 |
| 接入 | `CSATraceBinding.bind(raw,{source,rank,sha256})` 接收单份 Chrome Trace；每个 Rank 保持自己的时钟。优先使用 Worker View，只有一组 AIC/AIV 元数据时可直接接入。 |
| 时间 | Chrome Trace 的 `ts` 和 `dur` 用 µs。同一 Rank 的各 lane 共轴。负时间起点统一平移到可见区间，原 ts 和 dur 仍留在证据。多个文件的原点独立。 |
| 证据 | 任务保留文件名、原始数组索引、进程、线程、事件 ID 及时间。有固定捕获摘要时显示 SHA-256。长虚线表示 Trace flow，按原 `bind_id` 解析并记录配对位置。点线表示逻辑提示的代表连接。 |
| 两份案例 | [内置数据](data.js) 来自同一次 CSA run 的 Rank 0 与 Rank 1 独立原始文件，各有 72 个 lane、4,038 个 Worker X 事件、142 对直接 flow。每份有 172 对 flow 的端点不在所选视图。 |

新案例先检查时钟与 Worker 作用域，再通过 Open JSON 接入。同一绑定也用于离线数据生成。运行 `rtk node export.cjs <rank0.json> <rank1.json>` 后，执行 `rtk node verify.cjs <rank0.json> <rank1.json>` 对照原始事件、flow 及正式入口的选择和返回。DOM 校验与真实浏览器操作分别记录。
