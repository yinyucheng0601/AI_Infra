# DeepSeek V4.1 L24 与 OpenPanGu V2 L2

打开 [Attention 架构对照](index.html)。点击任一侧关系，同角色关系会在另一侧定位。使用两列各自的「查看源码」打开相关代码。单侧关系的对面会标明无对应关系。

| 候选 | 实际能力 | 缺口 |
| --- | --- | --- |
| 模型架构 V4.1 / PanGu 实例 | 同一投影与画布组件，分别读取规范图。当前图支持关系 hover 和节点源码 Inspector。 | 页面实例持有单个模型、图、视角、选择和 Inspector。 |
| RSFA Performance Comparison | 在同一基准下对照配置与指标。 | 输入契约没有架构边、双边语义映射或两个源码上下文。 |
| PanGu Layer Atlas | 在单模型层间导航和查看层内计算。 | 缺少左右两个固定视图和跨模型关系。 |

采用新的组合 Pattern。原有投影以单图为单位，并排挂载两个实例仍需定义跨图配对、单侧关系和双边证据的宿主契约。此实现使用规范架构数据和正式 KV Cache、HC Merge 图元。

- DeepSeek inference/model.py:766–791 和 PanGu npu_pangu.py:1296–1337 支持窗口 KV 读取对应关系。
- DeepSeek L24 从 L20 读取压缩 KV、索引 K 和候选掩码。PanGu L2 为 SWA，同层无对应跨层读边。PanGu L2 的 Attention 后归一化见 pangu_v2_moe.py:1732–1740 和 1514–1653。DeepSeek Block.forward 的 Attention 输出直接进入 hc_post。
- 试跑开始时 DeepSeek 原图把 HC Post 映射为 add。inference/model.py:964–968 对子层结果和残差流进行加权混合。正式模板和此对照都已使用 hc-merge，并沿用原节点 ID。
- [规范边、配对、源码片段和指纹](evidence-graph.json)。本例范围为 Attention 代表关系。FFN、整层其它关系、部署和运行追踪不在此次验证范围。

在本目录运行 `rtk python3 build.py` 可读取本地参考资产并重新生成绑定数据。浏览器复跑使用 `rtk node check.cjs`，用 PLAYWRIGHT_MODULE 和 CHROME_PATH 指定运行环境。

[浏览器验证](validation.json) · [浅色单侧关系](comparison-light.png) · [深色双源码](sources.png)
