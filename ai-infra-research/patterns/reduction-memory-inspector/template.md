# 归约搬运请求与布局

从完整组与尾组出发，核查逻辑输入坐标、相对字节偏移、GM 请求及 UB 槽位。两个实例共用 [绑定](../../prototypes/_shared/reduction-mapping.js) 的 `bindReduction`。该适配器面向固定版本的 `KernelLogSumExp2`，输入为连续四维张量、归约轴 [0,1]、元素与块字节宽度、内层 tile 大小及当前类型是否有累加分支。 `group(c, outer, inner)` 返回请求槽、轴内列和源码分支消费标记。 `decode(offset)` 用于区分坐标越界、线性偏移仍在分配区内以及超出分配区。

| 实例 | 固定配置 | 核查路径 |
| --- | --- | --- |
| [Case 05](index.html) | FP32，[7,27,53,39]，块宽 8，尾组 8 列请求、7 列参与归约 | 选输出和输入，追至 GM、UB、Gather 和归约，再核查源码并返回。 |
| [Case 06](case6.html) | FP16，同形状同轴，块宽 16，尾组 16 列请求、7 列在轴范围内。固定源码的 FP16 累加分支为空。 | 切换完整组和尾组，点选 GM 或 UB 槽，查看相对字节偏移、额外请求与分配区边界，回查测试参数和分支源码。 |

源码采用预期轴分类，保留初始化不确定性。数学成员、源码请求、源码消费和设备访存分别记录。Case 06 页面保留请求与槽位核查，计算阶段以源码证据为准。

在 [原型目录](../../prototypes/logsumexp-case5/) 运行 `build.py`，再运行 `verify.cjs`、`verify-case6.cjs` 和 `verify-visual.cjs`。通过后由 `scripts/build.py` 收集正式页面。前两个核查脚本支持 `--catalog`，用于正式 HTML 复测。真实浏览器的选择、读证据和返回操作单独验收。
