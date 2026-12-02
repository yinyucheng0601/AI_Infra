# Pattern 交互状态源码盘点

依据 catalog/assets.json 中「交互 Pattern」条目。该清单记录源码搜索证据，计算样式、交互行为和视觉验收仍需在实际页面逐项核对。

| Pattern | 入口 | 状态实现线索 |
|---|---|---|
| training-graph | patterns/training-graph/index.html | patterns/training-graph/index.html:11、patterns/training-graph/demo.css:3、patterns/training-graph/liquid-glass.css:6、patterns/training-graph/layer-stack-progress.css:2 |
| reduction-memory-inspector | patterns/reduction-memory-inspector/index.html | patterns/reduction-memory-inspector/index.html:4 |
| expand-broadcast-inspector | patterns/expand-broadcast-inspector/index.html | patterns/expand-broadcast-inspector/index.html:2 |
| unpack-layout-inspector | patterns/unpack-layout-inspector/index.html | patterns/unpack-layout-inspector/index.html:2 |
| paged-attention-graph | patterns/paged-attention-graph/Design/Toolkit Studio/graph-style-preview.html | 入口及同目录样式未检出，需追溯依赖 |
| model-architecture-v41 | patterns/model-architecture-v41/index.html | 入口及同目录样式未检出，需追溯依赖 |
| csa-swimlane | patterns/csa-swimlane/index.html | patterns/csa-swimlane/index.html:1、patterns/csa-swimlane/style.css:1、patterns/csa-swimlane/view.js:51 |
| critical-path-swimlane | patterns/critical-path-swimlane/index.html | patterns/critical-path-swimlane/index.html:11、patterns/critical-path-swimlane/pattern.css:8、patterns/critical-path-swimlane/evidence-view.css:7、patterns/critical-path-swimlane/selector.css:7 |
| memory-inspector | patterns/memory-inspector/index.html | 入口及同目录样式未检出，需追溯依赖 |
| pass-error-cases | patterns/pass-error-cases/index.html | patterns/pass-error-cases/index.html:10 |
| atlas-950-anatomy | patterns/atlas-950-anatomy.md | 入口需追溯实际源码 |
| csa-pass-field | patterns/csa-pass-field/index.html | patterns/csa-pass-field/index.html:11 |
| diagram-legend-library | reports/llm-compute/diagram-legend-library/index.html | reports/llm-compute/diagram-legend-library/index.html:8、reports/llm-compute/diagram-legend-library/logic-catalog-source.js:246 |
| atlas-950-explorer | patterns/atlas-950-explorer.md | 入口需追溯实际源码 |
| inference-layer-stack | patterns/inference-layer-stack/index.html | 入口及同目录样式未检出，需追溯依赖 |
| pangu-layer-atlas-2 | patterns/pangu-layer-atlas-2.md | 入口需追溯实际源码 |
| pangu-layer-atlas | patterns/pangu-layer-atlas.md | 入口需追溯实际源码 |
| training-visualization-integrated-v2 | patterns/npu-memory-atlas/variants/index_training.html | patterns/npu-memory-atlas/variants/index_training.html:2、patterns/npu-memory-atlas/variants/atlas-controls.css:11、patterns/npu-memory-atlas/variants/atlas-controls.js:14 |
| npu-memory-atlas-training | patterns/npu-memory-atlas/variants/index_comm.html | patterns/npu-memory-atlas/variants/index_comm.html:2、patterns/npu-memory-atlas/variants/atlas-controls.css:11、patterns/npu-memory-atlas/variants/atlas-controls.js:14 |
| unpack-case3-inspector | patterns/unpack-case3-inspector/index.html | patterns/unpack-case3-inspector/index.html:2 |
| scale-broadcast-inspector | patterns/scale-broadcast-inspector/index.html | patterns/scale-broadcast-inspector/index.html:3 |
| rsfa-performance-comparison | patterns/rsfa-performance-comparison/index.html | patterns/rsfa-performance-comparison/index.html:8、patterns/rsfa-performance-comparison/system-controls.css:3、patterns/rsfa-performance-comparison/style.css:1、patterns/rsfa-performance-comparison/app.js:25 |
| rmsnorm-residency-reuse | patterns/rmsnorm-residency-reuse/index.html | patterns/rmsnorm-residency-reuse/index.html:1717 |

## 审核发现

- Training Graph 的一般 OP 选中为近白填充和深色文字，Expert 选中使用灰底白字。需结合角色和操作路径审查，不能以搜索命中直接认定合规。
- NPU Memory Atlas 的深浅主题 Tab 和控件使用不同选择表面，须按最终级联结果检查。
- Lingqu 设备选择沿用共享硬件体系的选中表面，须核查宿主覆盖与不同主题。
- Grid 的选中与关联按项目约束使用高亮填充及黑字。各页面需在实际交互中确认，源码命中不足以证明最终效果。

## 待验证

逐页验证默认、hover、选择、关联、取消、键盘焦点和适用的深浅主题。对生成页先追溯维护源。对独立数据色标、异常色、硬件结构和控件分别核对。保留不一致项及整改结果，完成后再宣称全量统一。

## Pattern HTML 候选入口

以下为排除 vendor 和 reviews 后的源码文件清单，包含辅助页与变体，实际维护入口仍需逐项核实。

- `patterns/critical-path-swimlane/index.html`
- `patterns/critical-path-swimlane/pattern.html`
- `patterns/csa-pass-field/docs/callable-explorer-rules.html`
- `patterns/csa-pass-field/docs/cross-callable-validation.html`
- `patterns/csa-pass-field/index.html`
- `patterns/csa-swimlane/index.html`
- `patterns/expand-broadcast-inspector/index.html`
- `patterns/inference-layer-stack/index.html`
- `patterns/liquid-glass-controls/demo.html`
- `patterns/memory-inspector/demo.html`
- `patterns/memory-inspector/index.html`
- `patterns/model-architecture-qwen3-14b/index.html`
- `patterns/model-architecture-v4/index.html`
- `patterns/model-architecture-v41/index.html`
- `patterns/npu-memory-atlas/index.html`
- `patterns/npu-memory-atlas/variants/index_comm.html`
- `patterns/npu-memory-atlas/variants/index_communication.html`
- `patterns/npu-memory-atlas/variants/index_training.html`
- `patterns/npu-memory-atlas/variants/liquid-glass.html`
- `patterns/op-icons/index.html`
- `patterns/paged-attention-graph/Design/Toolkit Studio/graph-style-preview.html`
- `patterns/paged-attention-graph/index.html`
- `patterns/pass-error-cases/index.html`
- `patterns/reduction-memory-inspector/index.html`
- `patterns/rmsnorm-residency-reuse/fused-add.html`
- `patterns/rmsnorm-residency-reuse/index.html`
- `patterns/rmsnorm-residency-reuse/layer-norm-v4.html`
- `patterns/rsfa-performance-comparison/index.html`
- `patterns/scale-broadcast-inspector/index.html`
- `patterns/sequence-navigation/index.html`
- `patterns/training-graph/glyph-gallery.html`
- `patterns/training-graph/glyph-gallery.template.html`
- `patterns/training-graph/index.html`
- `patterns/training-graph/training-demo.html`
- `patterns/unpack-case3-inspector/index.html`
- `patterns/unpack-layout-inspector/index.html`
