# Pass Explorer · QK-PV 编译与执行

[打开画布](./index.html) · [从 P23 的 AIV 41 查看 Exp](./index.html?pass=23&chain=core&worker=41&op=exp)

[完整导览](./index.html?tour=1) · [直接体验 TraceView](./index.html?tour=trace)

## 观察路径

1. 默认打开 P11，输入为 256 Token、N = 1027。修改输入，观察任务数量与分核。播放时，每个有效任务会依次处理各个头块，完成后进入下一轮。
2. 保留输入，沿底部 Pass 刻度切换编译阶段。默认保留阶段入口和图变化点，可展开全部 52 步。
3. 从左下角「分析视图」打开 TraceView，点选核上的任务，定位对应函数。再选算子，在源码分屏查看 DSL、Pass IR、PTO 或 C++。

## 复用边界

单文件入口内嵌图、编译快照、代码和时间轴。链接可指定 pass、tokens、n、tileM 和 stages。迁移到其他算子时需同步替换图和代码映射、任务分配规则，以及按 Rank、核和任务区分的执行记录。

本例使用 CSA qk_pv 的参考编译快照。调整输入后，画布按分核与循环规则推导变化。TraceView 保留两份独立的 Rank 记录，每份 121 条事件。核上任务能定位到函数，具体算子由用户选择。任务耗时不能当作单个算子的实测耗时。
