# DeepSeek V4.1 · 模型架构

[打开交互 Pattern](index.html?level=l0&layer=24&theme=dark)

[模型架构模板](template.md) · [同模板 PanGu 实例](../model-architecture-pangu/index.html)

2026-10-23 根据用户要求收录当前架构图。默认展示 L24，Layer selector 每次呈现一个主干层；支持 L0/L1/L2、模块展开、侧边输入、关联路径高亮、画布拖拽缩放与深浅主题。保留 OP 图标、独立圆形残差节点、两行 Tensor 标签和源码面板。

可从仓库直接以 `file://` 打开入口。计算图与源码面板使用由架构 JSON 和源码快照生成的离线数据包。修改这些输入后，从仓库根目录运行 `rtk python3 ai-infra-research/patterns/model-architecture-v41/build-offline.py`，加 `--check` 核对生成结果。

计算图覆盖整个视口。身份、层选择、缩放和源码面板以独立浮层叠加，适配整图时为工具组预留视线空间。工具组、独立 Info 和面板直接接入 Spatial Systems UI 的 Liquid Glass `control`、`icon` 和 `panel`。

## 来源与维护

来自 pto-design-system 的展示快照。vendor 仅包含运行所需渲染器、样式、架构数据和源码面板所用的来源文件（含原 LICENSE），不是新的模型实现。来源哈希见 source-manifest.json。当前共享工作台和模型绑定在本目录维护，来源快照保留原始指纹。

## 验证

收录时核对文件哈希、资源闭包、JavaScript 语法与 Library 目录契约。模板迭代的执行记录见工作区 `outputs/ai-infra-model-architecture-template-acceptance.md`。

## 正式图元接入

当前入口从 Library 图例加载 `tensor-role-glyph.js`、`op-icons.js` 和 `op-glyph.js`。Tensor 和权重使用 `system-value/tensor`，窗口及共享压缩 KV 使用 `system-value/kv-cache`。层内 OP 按计算类别调用 `system-op/layer-op`，无法对应正式类别的操作保留中性节点。视觉分支的逐元素残差和共享专家相加使用 `PtoOpGlyph.renderResidual({variant:"add"})`。V4.1 和 PanGu 的 HC Post 均使用 `system-add/add` 正十字。节点的操作语义与源码引用保留各自的 HC Post 实现。图层属性在正式图元外显示，Tensor 图元内部的 shape 由其 renderer 管理。来源快照与本地维护改动的指纹见 `source-manifest.json`。

## 维护位置（2026-10-23）

按用户要求，后续以 AI_Infra/patterns 中此目录为维护入口。原 PTO 文件保留为来源历史，正式预览与修改使用本目录；vendor 为本地运行依赖，不依赖外部 PTO 服务。
