# DeepSeek V4 · 首个 Token 分叉

打开 `index.html`。选择生成 Token 位置，查看两条路径对齐的记录。索引 48 的 Top‑4 可按 Token ID 双向核对。点选候选后可查看完整 logits，并复制带当前选择和版本的复测问题。

## 数据与呈现

| 证据范围 | 对象关系 | 检查动作 |
| --- | --- | --- |
| 历史原始发布 | 输出在零基索引 21 首次不同 | 定位 21，核对待补的接受长度和实际发布窗口 |
| 历史修正发布后 | 输出首次差异位于索引 48。相同提交前缀对应两组 row 0 Top‑4 | 对照 3831 和 95 的排名变化，生成固定 row 0、只改变 row 1 的复测问题 |
| 2026-08-24 复测 | 另一组固定版本的 AR/MTP 对照与同路径重复 | 核查同一路径序列是否也有差异，并区分逐 Token 和核心答案 |

来源为公开 Issue 的正文和两条评论，固定版本、硬件任务 ID、Top‑4 和缺失字段保存在 `evidence-graph.json`。原始 Issue 没有提供可对齐的逐步草稿、接受长度、验证窗口 ID 和提交后缀。斜纹对应缺失字段。历史 Top‑4 已经显示目标预测不同，具体是哪一层或算子造成差异仍需补采。复测数据的版本独立保存。

## Pattern 与工作台

- 调查路径为索引 → 候选 Token → 双侧 logits 和来源 → 复制复测上下文。索引、Token 候选和同路径对照项都有作用域内的身份。选中、画布和检查器分别管理。
- 复用 `sequence-navigation` 的 `stage` 变体实现索引选择与方向键导航。轴是生成 Token 位置。设备时间 Pattern 需要实际事件区间和时钟，本案例用位置对齐。
- Token 格由领域数据生成。相同 ID 的虚线使用正式图例的 `relation-mapping` marker，端口由当前排名格的边界计算。实心填充用于选择和关联。
- 复用 Unpack／Expand 工作台的 Inspector 与 Info 图标、Spatial Systems UI tokens 和 Liquid Glass 组件。来源和哈希见 `manifest.json`。构建内联资产，可直接打开生成文件。
- 交接通过当前对象的 JSON 预览与复制提供。运行复测和回收设备结果需接入实际 Agent Runtime 或人工执行。

## 复查

```sh
rtk python3 outputs/inference-agent-native/mtp/build.py
rtk python3 outputs/inference-agent-native/mtp/verify.py
rtk node --check outputs/inference-agent-native/mtp/workbench.js
```

来源快照位于同目录树的 `../source/pypto-serving/`。检查结果见 `validation.json`。
