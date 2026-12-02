# openPangu · MoE 分支选择

在仓库中直接用 Chrome 打开 [pattern.html](pattern.html)。顶部切换 Ascend 950、TP 和通信策略，主图标出按源码顺序经过的条件，右侧显示调用目标与参数。点条件可核对 return，点调用目标可核对定义入口，按 Esc 返回并保留选择和视角。

保持 `allreduce`，用下面三组输入核对分支优先级。

| Ascend 950 | TP | 结果 | 源码 |
| --- | --- | --- | --- |
| 关 | > 1 | `_forward_allgather(use_allreduce=True)` | 366–370 |
| 开 | > 1 | `_forward_fused_moe` | 362–365 |
| 关 | = 1 | `_forward_fused_moe`，进入 fallback | 384–387 |

[呈现与路由记录](visualization-plan.md)说明为何需要专用决策图，以及与 v41 的验收对应。范围是已使用 MoE 的 Decoder Layer，包含按第 0 维拆分的 MoE 入口及单片分支选择。分支目标详情展示定义入口。数据来自用户指定文件，Git revision、整文件 SHA-256、源码片段、调用参数与条件用例见 [evidence-graph.json](evidence-graph.json)。测试从 AST 隔离执行 `_forward_single`，以 stub 记录调用参数。实际模型配置、NPU 执行和通信性能留待运行验证。

从本地源码重建数据并运行浏览器检查。

```sh
rtk python3 ai-infra-research/patterns/pangu-moe-dispatch/build.py /path/to/pangu_v2_moe.py
rtk env PLAYWRIGHT_MODULE=/path/to/playwright node ai-infra-research/patterns/pangu-moe-dispatch/verify-browser.cjs
```

浏览器检查读取仓库内两个 `file:` 入口，使用本机 Chrome。设置 `PANGU_SHOTS` 可保存截图，设置 `PANGU_REPORT` 可写入验证记录。页面与共享图元、Liquid Glass 资产通过相对路径加载。
