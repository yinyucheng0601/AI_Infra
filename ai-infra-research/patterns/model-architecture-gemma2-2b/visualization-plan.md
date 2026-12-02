# Gemma 2 2B 整网计算架构

任务是从可打开的整网依赖图定位任意 Decoder 层、展开两种代表层的计算并返回浏览上下文。版本固定为 Google gemma_pytorch 014acb7 的 `2b-v2`。首屏保留 Token IDs、Embedding 及缩放、Decoder、Final RMSNorm、Sampler 中的位置提取、共享权重的 logits 投影、soft-cap、logits 与采样输出。签出全源配置作为 Inspector 证据。

沿用 [整网架构图模板](../model-architecture-v41/template.md) 的无限画布、层选择、折叠、Liquid Glass、深浅主题和源码 Inspector。数据以稳定层 ID、显式张量边和本地源快照绑定。默认 L0，另验 L1 与尾层 L25。L0 与 L1 的 Mask 条件应能从图与源码读出，Attention 与 FFN 的前后 RMSNorm 及残差合并次序应保持一致。共享 Embedding 参数在图中只有一个源对象，并分别连向 lookup 与 logits 投影。

| 语义 | 正式图元和绑定 |
|---|---|
| OP | `system-op/model-op`，沿用模板 `decorate.js` 的正式渲染，数据指定 `opCategory` |
| 激活、权重、KV Cache | `system-value/tensor`（分别用 activation/weight 角色）及 `system-value/kv-cache`，沿用模板数据角色和 `presentation.glyph` |
| 残差相加与旁路 | `system-add/add`，沿用模板 `presentation.residualVariant`；旁路为有实际端点的残差边。逐元素门控以带 `gate` 类别的 OP 及两个输入端表达 |
| 选中与焦点 | 继承定稿模板的实心高亮填充和深色文字，键盘焦点沿用独立填充／文字反馈 |

沿正常 HTML 入口验收 1280×720 整网同屏、层选择、Attention 与 FFN 展开、源码定位、关闭返回、两种主题。另核对图中边与 canonical 来源一致、路由无越框、角色图元已解析。范围是官方 PyTorch 静态结构，运行张量按源码约束记录，设备、性能和运行策略无测量输入。
