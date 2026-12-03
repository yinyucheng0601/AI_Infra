# Device Perf Lane 设备性能泳道

用于从 PyPTO 运行记录定位 AIC/AIV 物理核上的 Block、Task 和可疑性能区间，交互工作台由 PyPTO3 的 Perf Lane Kit 提供。[登记入口和 Tag 预览](index.html) · [Agent 启动声明](launch.json)

## Agent 调用

从 PyPTO3 checkout 根目录启动 Kit，再打开它输出的回环地址。运行期间保留服务进程。无输入时可启动内置示例；替换数据时使用用户提供的运行目录、`dfx_outputs`、聚焦版导出目录或 ZIP。浏览器内也可导入已整理的 `perf-lane.v1` JSON。

```sh
rtk node Design/perf-lane-kit/server.js --run "<运行目录或导出 ZIP>"
```

| 要判断的问题 | 工作台视图 |
| --- | --- |
| Task 在哪些物理核上执行，哪里并行度较低 | `?view=lane`。有相应数据时用 `feature` 增加 Setup、拖尾等特征。 |
| 路径包含哪些任务，回到泳道在哪里 | `?view=combined` 或 `?view=path`。关键路径与 Task 详情通过真实 ID 对齐。 |
| 只查看关键路径 | `?view=critical`。需要输入中的路径或足够的依赖和核上事件。 |

时间统一为相对采集窗口起点的 µs。物理核视图绘制 Block 区间，Task 视图绘制起止包络。Setup/计算拆分、推荐和关键路径取决于相应输入字段。聚焦版导出可能包含示例数据，采用它的专题视图时核对采集与导出来源。原 Demo 的全部专题下钻以原页范围为准。

## 泳道结果 Tag

截图对应原聚焦版的 `data-result-tag`。紫色 `#bca0f3` 表示块负载不均，左侧是 MatMul 图元，文字是完整 kernel 名。语义色跟随当前筛查特征；悬停或键盘焦点用下划线反馈。

加载 [SVG renderer](tag.js) 与 [交互样式](tag.css)。调用 `DevicePerfLaneTag.create({label, feature, iconPath, reason, maxWidth, onActivate})`，把返回的 `element` 挂到泳道的 SVG 组，并用返回的 `width/height` 放置标签。胶囊高 22、圆角 11，深色图标底直径 18，白色正式图标在 14×14 内显示，正文为 13 的深色等宽字。计算区域、避让位置及点击后聚焦的任务由宿主控制。

可选 `reason` 在胶囊下方追加证据行。长标签截断后仍保留完整可访问名称。提供 `onActivate` 时，点击、Enter 和 Space 都调用同一聚焦逻辑。该标注可以独立用于其他泳道；传入对应正式图标和真实特征 key。

[MatMul 正式路径](../../reports/llm-compute/diagram-legend-library/op-icons.js) · [预览用例](tag-example.js)

## 复核

从 Kit 打开一份运行数据，切换物理核与 Task 视图，选择代表 Task 后核对详情及关联时间范围。渲染结果 tag 时检查 kernel 名、图元、特征色和宿主焦点行为。Kit 自带的 `node --test` 覆盖核心数据、特征与关键路径口径。
