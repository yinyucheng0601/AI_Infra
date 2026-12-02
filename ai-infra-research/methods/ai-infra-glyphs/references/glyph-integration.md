# 现有 renderer 接入

先按[资源入口与来源](resource-access.md)选择环境。以下链接指向随包资源；checkout 模式使用正式库目录的同名文件。每次接入核对真实导出，记录具体 item、variant 和版本。

## 实色 Tensor 与 KV Cache

读取 [tensor-role-glyph.js](../assets/tensor-role-glyph.js)，调用 `PtoTensorRoleGlyph.render({variant, id, label, color, width, height, metadata})`。正式 item 为 `system-value`，variant 分别为 `tensor` 和 `kv-cache`。方格与圆点分别表示张量和缓存，纹理数量不代表实际元素数量。

标签用 `label`，第二行用 `metadata`，按内容选择高度；`minHeight(rows)` 提供纹理行数所需高度。主图和缩略图使用同一入口，外层等比缩放。对照[正式预览](../assets/filled-tensor-preview.html)核对 75% 角色色底板、100% 方格或圆点、黑字、网格尺寸和边距。实际逐元素矩阵保留数据与索引驱动的表示。

## 层内 OP

依次加载 [op-icons.js](../assets/op-icons.js) 和 [op-glyph.js](../assets/op-glyph.js)，调用 `PtoOpGlyph.render({id, category, label, x, y, width, height, compact})`。对应 `system-op / layer-op`。

坐标为左上角，宽度大于高度，高度为正值。类别从图标文件的 ID 显式选择，未知类别不得回退为 Linear。`compact: true` 使用居中文字的缩略态。返回 SVG 组，插入目标 SVG；保留调用方的对象身份与交互。

胶囊和图标底托无描边，类别图标保留线条。主题通过 `--op-glyph-fill` 与 `--op-glyph-ink` 接入。对照[图例预览](../assets/legend-library.html)中的计算与通信操作条目，检查主图及缩略态。

## Add 与 HC 合并

加载相同 OP 依赖，调用 `PtoOpGlyph.renderResidual({variant, cx, cy, diameter})`。对应 `system-add` 下的 `add` 和 `hc-merge`。坐标为圆心，直径为正值。

两者共用深色圆底和浅色圆环。逐元素加法使用加号，HC 合并使用正式 HC Mix 符号。通过 `--residual-fill`、`--residual-ring`、`--residual-ink` 接入主题。对照[图例预览](../assets/legend-library.html)的逐元素加／乘条目及 HC 合并样例，确认符号与计算语义一致。
