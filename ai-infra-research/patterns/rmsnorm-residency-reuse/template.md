# 归一化算子的缓冲区生命周期

用于核查某个源码步骤持有哪些数据、输入是否需要重读，以及选择缓冲区后能否回到同一配置的源码。各实例保留自己的源码适配、执行泳道和缓冲区视图，共用 [生命周期绑定](../../prototypes/_shared/source-lifetime.js)。

输入为当前配置下的源码步骤、带稳定 ID 的缓冲区区间，以及各端点的固定版本源码引用。使用 `bindSourceLifetimes(items, bounds)` 绑定半开区间 `[start,end)`。`at(step)` 返回该步有效的区间。 `locate(id, step)` 在当前步骤有效时保留当前步骤，否则定位到区间起点。源码锚点由实例适配器提供，跨循环的起止源码行分别核查。

| 实例 | 数据来源 | 代表任务 |
| --- | --- | --- |
| [RMSNorm · 950](index.html) | [固定 Kernel、实现配置和估算记录](../../prototypes/rmsnorm-performance-investigation/model.json) | 比较整行驻留与两遍分块，找出 X 的重读步骤，检查当前队列对象及 Alloc／Free 证据。估算有独立标定范围。 |
| [Fused Add RMSNorm · 910B](fused-add.html) | [公开用例与固定 Host/Kernel](../../prototypes/fused-add-rmsnorm-independent/model.json) | 比较整行与分块路径。切到 4×4097，选择 `resoFp32Buf`，核对首遍平方和与 chunk 覆写。沿同一缓冲追踪次遍的 Add（L227）、原地缩放（L254、L257）和转出 Y（L260）。查看源码并关闭，检查保留步骤和所选区间。 |
| [LayerNormV4 · 950](layer-norm-v4.html) | [构建器](../../prototypes/layernorm-v4-950/build.py) 将固定源码快照及两种 Host tiling 用例嵌入 HTML 的 `DATA` | 切换 key 800 和 500，定位分块和尾块预取或单 tile 的 UB 区间。选择区间后核查 Tensor、字节量、源码以及返回后的步骤。 |

新增案例先固定 Host/Kernel、配置和有效的 tiling 分支，再按各自的源码模型绑定区间、来源及操作。步骤轴表示源码顺序。缓冲区预留、数据有效区间、指令访问、物理地址和设备时间需要各自的证据。

复验先运行 RMSNorm 与 Fused Add 的 `verify.py`，再运行 `rtk node scripts/verify_residency_template.cjs`。运行各原型构建和目录 `scripts/build.py` 后，加 `--catalog` 检查三条正式 HTML 内的实例数据、绑定、区间边界与源码引用。浏览器验收从配置切换、点选区间和步骤、核查源码再返回走通完整路径。
