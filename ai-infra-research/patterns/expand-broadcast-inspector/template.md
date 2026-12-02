# 广播索引与证据核查

用于从输出位置定位广播源、共同引用该源的输出，以及这些关系的源码依据。两个离线界面均调用 [共享映射](../../prototypes/_shared/broadcast-mapping.js) 的 `bindBroadcast(inputShape, outputShape, bytes)`。输入 shape 由领域适配器按源码规则对齐。每个对齐维度取 1 或输出维度值。绑定返回按线性输出位置计算输出坐标、源坐标、源位置和相对字节偏移的函数，适用于连续行主序布局。

| 实例 | 配置与证据 | 代表操作 |
| --- | --- | --- |
| [Expand](index.html) | [配置和阶段适配](../../prototypes/compute-investigation-trial/model.js)依据 [固定 Host/Kernel](../../prototypes/compute-investigation-trial/evidence.json)。覆盖单阶段、两阶段和对齐请求分支。 | 选择输出，反查输入和阶段，核查 `cur_elems+align_elems-1` 候选的源码及逻辑输入边界，返回原选择，切换配置重算。 |
| [Scale](../scale-broadcast-inspector/index.html) | 固定 [case1 测试源码](../../prototypes/scale-investigation-trial/sources/test_op.py) 指定 `[2,6,10]` 与 `[6,10]`。适配器推导参数 reshape 为 `[1,6,10]`，并提供显式区分的 CPU 参考变体。 | 选择末元素，核对同一个参数影响两个输出，然后切换按通道参考配置，确认影响集合变为 20 个。开关 bias 或编辑参数后重算，并能打开固定源码、返回原上下文。 |

阶段、乘加值、数据来源和证据窗口由两个入口各自维护。复用正式图元和现有画布交互。相对字节偏移由逻辑布局推导。Expand 请求参数、Scale CPU 参考和设备访存分别验证。

新增案例时保留固定版本的来源与配置，将对齐后的广播 shape 交给绑定接口，用独立参考核对坐标、相对偏移和关联输出。运行两个原型的 `build.py`，再运行目录的 `scripts/build.py` 收集离线页面。Expand 使用 `verify.cjs`、`verify-audit.cjs` 和 `verify-spatial.cjs --catalog`。Scale 使用 `verify.py` 和目录脚本 `export_trial_covers.cjs --verify-scale-catalog` 的正式入口回归模式。记录 DOM、真实浏览器和设备验收各自的证据。
