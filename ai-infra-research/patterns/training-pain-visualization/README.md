# 训练痛点可视化

从 [入口](index.html) 打开训练 Atlas，主画布展示逐层播放。左下角选择「EP 负载」「EP 流量」或「内存压力」会切入 Rank 调查。

EP 视图读取训练计算图的 Dispatch 路由记录。内存压力读取 Atlas 回放账本。数据由宿主配置推导，页面用于复核路由和内存模型。操作证据见[验收记录](visualization-plan.md)。

`atlas/` 收录本 Demo 使用的 Rank 坐标绑定、Rank 模型和正式图元版本。其余运行依赖直接引用 Library 已发布的训练 Atlas 和图元库。`composition.css` 的导入路径以及 Rank 模型的 CommonJS 路径随包位置调整。
