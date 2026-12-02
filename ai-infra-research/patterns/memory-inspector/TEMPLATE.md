# Pass 静态地址与生命周期

用于核查编译后函数的内存空间、Tile 字节区间、别名和活跃源码范围。 [正式入口](index.html) 打开 MI-01 / Pass 32。数据由 `memory_map.py` 对固定的 `32_after_AllocateMemoryAddr.py` 做 AST 静态分析，嵌入 [已收录的 HTML](demo.html)，通过 [来源清单](artifact-manifest.json) 核对产物。

调用 `rtk node memory-binding.js <函数> [空间] [Tile 索引] [源码行]`。绑定从正式快照读取记录，返回函数与空间、半开地址区间、包含端点的活跃源码行范围、容量对照、View、别名和原始源码。行号表示源码位置，设备地址和时间观测需要另行取得。网页用「分析范围 → 函数」选择函数，再选择空间及 Tile。当前路由直接打开 Pass 32，函数和 Tile 由页面控件选择。

| 真实输入 | 使用同一绑定核对 |
| --- | --- |
| `online_softmax` · AIV | 在 Vec 查看第 0 个 Tile `online_cur_li_inline175__tile`。核对 `mem_vec_10` 的 [0,64) B、别名和 L547 的 MemRef，回到同一函数继续检查。 |
| `q_proj` · AIC | 函数含 Mat、Left、Right、Acc 四空间。在 Mat 选第 0 个 Tile `t__tile_2`，核对 [0,8192) B、L835–842，并验证 L843 已离开该 Tile 的活跃范围。 |

新增案例使用相同结构的静态提取数据，保留函数与地址空间身份。更新正式快照沿用 [来源构建流程](README.md)。运行 `rtk node verify-binding.cjs [重新提取的 JSON]` 验证目录跳转、产物摘要和两个真实函数。提供 JSON 时，还会逐字段对照正式 HTML 中的完整函数数据。真实浏览器验收需从函数、空间和 Tile 的选择走到源码核查再返回。
