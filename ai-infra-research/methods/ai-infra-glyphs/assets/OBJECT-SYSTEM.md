# 对象与视觉语言 v1

此版本作用于图例库的新「统一对象与组合」层。历史报告和 47 个来源图例保持原样；统一规则不是对历史画法已经一致的声明。

## 数据契约

对象记录与显示记录分开保存。不同语义层级通过有依据的 mapping 关系连接，不仅因名称相同而合并身份。

```js
const object = {
  id: 'value-0', kind: 'value', scope: 'model/linear-0',
  label: 'X', shape: [2, 4], dtype: 'FP16', role: 'activation',
  provenance: [{report: 'pypto-compilation-guide', anchor: 'inherited'}]
};
const presentation = {
  expanded: true, parallel: 'TP', placement: '分片',
  // 业务状态与 UI 选择不作为通用装饰绘制
};
// VisualSystem.data(object, x, y, presentation) -> SVG group
```

`id` 在所属范围内稳定；全局引用使用 `scope + id`。折叠与展开保留 ID 和元数据。矩阵 [2,4] 与向量 [6] 是两个独立形状示例，分别使用 value-0 与 vector-0，切换示例不是 reshape 操作。数值向量一格一个元素；没有 values 的矩阵只表达行列，不声称具有数值证据。

数据角色不产生新的对象类型。Tile 可以作为值的编译层级与形状/空间元数据；Token 的离散标识仍在来源层单列，不冒充特征向量。视图以 kind=view 表达索引关系，底层分配以 kind=storage 表达存储身份。示例不宣称这些字段就是某编译器的真实 schema。

## 构造规则

- 值折叠为 160×64；无缩略网格数量暗示。名称 14、shape 12，内部角色条宽 4。
- 展开格距固定 24、元素方格 20。宽=列数×24，高=行数×24。向量 [6] 是 [3] 的两倍长。外层 SVG 等比缩放；同一组合图共用尺度。
- 计算/通信胶囊 260×48，18 号居中文字；加法 38 圆、乘法 48 圆。
- Function/Kernel/Rank/分配保留名称栏容器；Task 圆角卡片；Loop 左括线；MemRef 两侧内竖线；指令与 Pass 180×32 窄条。家族尺寸相同不代表语义相同。
- 角色色：内部条或元素格；并行色：外侧括线及文字。沿用确认的五种数据角色与 DP/TP/SP/CP/PP/EP 色板，不用选中颜色覆盖数据。
- 不添加通用业务状态 tag 或外置选择角标。已完成归约、未参与路由等历史业务表示保留在来源图例，按原场景理解。
- 数据依赖用开口箭头；调用用长虚线；绑定用圆端点；跨阶段对应用点线菱形。剩余历史关系仍可在来源层检索。

## 组合模式

1. 参数化计算：X [2,4]、W [4,3] → MatMul → Y [2,3]。参数边接到操作上方，激活边左右流动；展开共 26 个格子。
2. 分片/复制/部分结果：两个 Rank 的相同布局。W [4,4] 按列切成两个 [4,2]；复制保留两个完整 [4,4]；K 维分割的 MatMul 产生两个 [2,4] 部分结果，需要逐元素求和。后者不等于输出的互斥分片。
3. 值/视图/存储：V [4,4]、FP16、连续行布局，32 B。后两行视图 [2,4] 经独立 MemRef 引用 B0 的 [16,32) B。表示绑定，不表示拷贝或先后执行。

## 复用与验证

`visual-system.js` 无 DOM 依赖，可 CommonJS 引入，也可内联为浏览器 VisualSystem。tokens、data、node、edge、wrap、render 是共用接口；`system-catalog.cjs` 维护规则条目与历史图例对应。`template.html` 保留检索、来源筛选、详情与当前 SVG 导出；构建时把渲染器和历史 SVG 全部嵌入单文件。

运行 `node build.cjs` 与 `node validate.cjs`。验证包括来源指纹、链接、检索与过滤、详情键盘、原生控件不拦截、示例元素数/长度比例、角色色与分布色共存、无通用状态标签和选择装饰、视图身份与当前导出链接。自动验证为静态与模拟 DOM；视觉验收仍需用户在页面中确认。

## 2026-10-12 视觉消融

删除顶部规则、介绍与统计、页尾阅读约定、卡片解释、详情身份说明及状态/选择控件。说明与来源仅在详情保留。数据卡片并列折叠、原张量、矩阵、向量；OP 并列原模型与 IR 样式。其余有来源的单图元直接采用来源 SVG，组合图使用共用渲染器。


## 单一图例库更新

取消来源图例独立入口。34 张卡片覆盖原 47 项图例，差异作为卡片内变体展示，来源和释义保留在详情；覆盖映射见 coverage.json，构建时检查无遗漏。此前关于独立来源层的描述已由本次更新取代。

## Tensor 网格内边距（2026-10-30）

数据角色 tensorNode 的 dataTiles 统一四边 5 单位内边距，方格保持正方形，多列/多行的剩余空间分配到格间距，不累积在左右外侧。唯一源为 training-parallel-communication-v1.html 的 dataTiles；图例库与 RMSNorm 构建读取同一函数，不保留宿主覆盖副本。

## 默认 Tensor 表示（2026-10-30）

移除图元目录的“折叠值 / Tile”展示项。原 1.4“数据角色”提升为默认 Tensor 表示及首个变体，展开矩阵、数值向量等仍保留。默认图与下载样例使用数据角色网格，不再推荐折叠卡片。

## 实色 Tensor 与 KV Cache

[图元预览](filled-tensor-preview.html)直接使用 [实色图元 renderer](tensor-role-glyph.js)。调用必须声明 `variant: 'tensor'` 或 `variant: 'kv-cache'`，并传入对象 ID、标签、角色色和适用尺寸。Tensor 使用方格，KV Cache 使用圆点。底板沿用角色色且填充不透明度为 75%，格子或圆点不透明，标签使用黑字。尺寸只改变可排布的单元数，双行标签通过 `metadata` 提供。缩略图通过同一入口传入紧凑尺寸，纹理不编码元素数量。逐元素检查视图保留独立的采样或数值渲染。

层内 OP 使用 `PtoOpGlyph.render({…, theme: "light"})` 取得浅色默认值（填充 `#d5d5d5`、文字 `#161616`）。省略主题时使用深色默认值。宿主仍可通过 `--op-glyph-fill`、`--op-glyph-ink` 提供交互状态。

### 推理层栈的 Tensor 与 KV Cache

模型架构图需要对齐 Inference Layer Stack 时，使用该页共用的 [绘制函数](inference-value-glyph.js) 与 [样式](inference-value-glyph.css)。调用 `PtoInferenceValueGlyph.append(parent, {variant, id, x, y, width, height, label})`。激活张量使用 `tensor` 的蓝色方格。持久缓存使用 `kv-cache` 的圆点，常规宽度为单排，紧凑宽度为双排。两者均使用居中标签。[推理层栈视觉基准](../../../../layer_stack/inference-layer-stack.html) 已登记在 [Tensor 迁移清单](TENSOR-MIGRATION.md)。
