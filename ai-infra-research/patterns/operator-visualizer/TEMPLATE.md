# Ascend Profile Viewer · 算子指令与芯片通路

从 [950 的第 71 条指令](index.html?sample=950&event=71) 开始，沿 MTE2 的读写关系找到 GM 和 L1，再选中任务打开源码与依赖。切到[另一组采集](index.html?sample=910b3&event=439)时保留该采集自己的时序与可用字段。

## 复用条件

- 用同一份采集内稳定的指令 ID 关联泳道、片上缓存、搬运和源码。输入包括执行单元、起止位置、读写对象，以及可选的跨核同步和 IR 映射。
- 有实际周期区间时显示 cyc。频率有效时可以换算为微秒。只有顺序时使用 Step。区分推导的读写依赖、同步记录和 PMU 汇总。
- 通过 sample 选择 950 或 910b3，event 指定指令，cycle 指定初始位置，view=chip 进入芯片单视图。无参数时定位 950 的 #71，检视面板收起。
- 拖动下方游标回放，点击刻度跳到对应时间段。泳道滚轮在鼠标位置缩放，Shift 滚轮平移，Alt 滚轮纵向滚动。紧凑与展开共用时间窗。
- 默认只给活动和关联对象染色。按语义区分输入 A、输入 B、累加结果和向量输出。按迭代循环使用四种蓝色，迭代身份以指令信息为准。

## 来源与构建

基于 [usernamefull/operator-visualizer](https://github.com/usernamefull/operator-visualizer/tree/12d6a3d3642321189de5b849f70b12ed12ed4106) 的界面适配版。沿用上游样例与分析逻辑，播放控件取自 DeepSeek V4 Flash Decode 和 NPU Memory Atlas，配置菜单采用训练视图的菜单样式。依赖许可见 [第三方声明](THIRD_PARTY.md)。原项目与数据的权利归各自权利人，本条目不另授软件或数据许可。

在适配版 operator-visualizer-ai-infra 中运行 `rtk bun run build:pattern` 生成相对路径构建。同步入口、图标、带内容指纹的 JS 和 CSS、依赖许可与封面，更新 pattern.json 和目录指纹。运行时仅使用包内样例，切换到其他数据时需要重新核对对象 ID 与采集能力。
