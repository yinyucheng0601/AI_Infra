# Range 核查

四个原型由各自的 build.py 调用 ../range_ui.py，将控件、核查逻辑和图元内联。更新后运行三个原型构建，再执行 scripts/build.py 和 scripts/validate_catalog.py。Case 06 和自定义 Unpack 投影沿用原来的映射流程。

aiv-core-object 中的 pattern.js、pattern.css 来自 pto-design-system/patterns/aiv-core-object。仅保留两份运行依赖。容量网格按申请量展示比例，不代表物理地址。申请量、轮转槽跨度与任务字节数分开计算。各分支依据见 allocation.js 的源码链接。

输出覆盖按每个输出的任务区间验证。同步候选来自固定源码扫描，和当前配置的覆盖检查分列。case3 的 CPU 参考仅适用于原始 K = 33，变体为静态推导。未执行设备校验。
