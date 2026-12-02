# 请求运行时间轴模板

用于查看同一请求在 Host 与 Device 上的运行事件、最晚进入路径和证据。适用输入为具有明确时间单位和事件身份的 Trace。

| 契约 | 实际入口或规则 |
| --- | --- |
| 成品参考 | [请求运行时间轴](index.html) 保留统一时间轴、lane 身份、步骤控制和证据抽屉。 |
| 实现 | [Pattern 声明](pattern.json) 中的 `CriticalPathSwimlane.mount(root,data,options)`，调查工作台使用 `CriticalPathWorkbench.mount(root,data,call,options)`。 |
| 资产 | 按 [数据与接口](README.md) 提供 steps、lanes 和事件数据。原始事件引用在工作台中用于核查。 |
| 关系 | 横向位置对应统一时间，纵向 lane 标识来源；Host/Device 事件、依赖关系和计算出的 slack 口径均保留。 |
| 扩展 | 新 Trace 可适配数据入口；新增事件证据或播放从工作台能力声明检查。指标定义、混用时钟或无事件绑定的交付须按实际范围收敛。 |
| 交付检查 | 从实际入口选择步骤、核查起止和单位，验证缩放后的跨 lane 对齐；工作台走通证据与返回。静态检查、浏览器路径与用户视觉定稿分别记录。 |
