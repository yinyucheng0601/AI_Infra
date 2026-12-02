# Paged Attention Task 计算与分页

用于核查单 Task 内的 QK、Scale/Mask、Softmax、PV 和 Online Update，以及每一阶段对页、Stack 与同步状态的依赖。 [正式入口](<Design/Toolkit Studio/graph-style-preview.html>) 的 `task` 和 `seq` 参数绑定当前对象。Page 分片与 Stack 组合由 [共享模块](page-stack-binding.js) 推导。层栈中的逻辑执行视图也调用同一分块。

| [硬件运行输入](validation-inputs.json) | 源码策略下的逻辑结果 |
| --- | --- |
| [512 tokens](<Design/Toolkit Studio/graph-style-preview.html?task=0&seq=512>) | 4 Page、1 Stack，最后一页 128 个有效 token。 |
| [513 tokens](<Design/Toolkit Studio/graph-style-preview.html?task=0&seq=513>) | 5 Page、2 Stack，最后一页 1 个有效 token。核查尾 Stack 与 Softmax、PV 次数变化。 |

上述长度来自同一硬件运行的两个捕获输入。128 个 token 每页和 4 页每 Stack 使用已收录的 Toolkit Studio 源码规则。执行次数表示源码级数据和操作次数。物理页号、实际设备指令和时间需要各自的采集记录。

使用 `partition(length,{pageTokens,pagesPerStack})` 获得逻辑页及分组。`PtoPagedAttentionExecution.derive` 把统计绑定到稳定图节点和边。沿用正式图元、展开、缩放和同步说明。运行 `rtk node verify-template.cjs [PyPTO3-main checkout]` 核对两个实际入口的输入、边界、节点统计及捕获来源。真实浏览器的展开、选中和返回单独验收。
