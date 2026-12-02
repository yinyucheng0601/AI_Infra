# Unpack 索引、地址与任务核查

适用于固定 Unpack Host 和 Kernel 实现的拆分调查。实例使用 Ascend-Kernels-S8 修订 `13baf5274751fcf46aa04905c53ad285d656ac74`。先核对新配置实际走到的源码分支，再把 shape、axis、dtype 和每元素字节数交给 [共享映射](../../prototypes/_shared/unpack-mapping.js)。独立的 Compact FP16 同步分析使用原入口内的专用适配器。

| 实例 | 绑定与来源 | 代表核查 |
| --- | --- | --- |
| [Unpack Layout](index.html) | [配置](../../prototypes/compute-investigation-trial/model.js)、[源码锚点](../../prototypes/compute-investigation-trial/evidence.json) | 切换 Matrix、Row burst 与 Copy chunk 配置，重算输出到输入的映射，检查边界 Task 和原源码。 |
| [Unpack Case 3](../unpack-case3-inspector/index.html) | [配置](../../prototypes/unpack-case3/model.js)、[测试用例与核查](../../prototypes/unpack-case3/README.md) | 用公开测试的三维 INT32 `[31,17,33]` 校对 17 个输出、相对字节偏移、Row burst 的 Task/Core 与源代码。 |

- `unpack(config)` 推导归一化轴、输出切片、任务及核分配。对合法输出编号和位置，`unpackElement(model, output, position)` 返回匹配的输入位置、输入和输出相对字节偏移及所属任务。物理地址、CANN 实际搬运和设备时间需要独立证据。
- 页面沿用正式 VisualSystem 的 Task 与映射关系，保留配置选择、画布、证据面板和源码窗口。点选输出元素后核对输入及 Task 高亮，打开证据和源码后返回，检查原选择与画布上下文。同步复核和 Case 3 静态源码说明由各入口维护。
- 新案例在对应原型添加配置与同版本证据。新 Host/Kernel 版本、分支与布局先核查适配条件。两份原型的 `build.py` 都打包同一个映射模块，并生成离线入口。目录通过 `scripts/build.py` 收集原型产物。
- 验收命令为原 Layout 原型的 `rtk node verify.cjs`、`rtk node verify-sync.cjs`，以及 Case 3 原型的 `rtk python3 verify.py`、`rtk node verify-interactions.cjs`。源码和相对偏移由独立参考核对，DOM 替身用于操作回归。真实浏览器操作、独立 Skill 抽跑与设备执行各自记录。
