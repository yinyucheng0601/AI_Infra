# WSE Atlas Design System

[在线目录](https://yinyucheng0601.github.io/AI_Infra/ai-infra-research/methods/wse-atlas-design-system/) · [使用指南](guide.html) · [设计变量](index.html#tokens/0) · [组件](index.html#library)

直接打开 index.html，在左侧按用途筛选。点击卡片右上角代码按钮复制当前示例。普通示例依赖本目录的 ui、templates.js 和 canvas-controls 文件。独立画布示例只依赖同级的 canvas-controls.css 和 canvas-controls.js。

本目录发布通用 UI 组件，使用独立示例数据。封装进度表示共享 API 的覆盖程度。业务数据、产品运行环境及历史验收记录由各项目维护。

## 接入

- 单选、筛选和二级页签用 SegmentedControl。全局视图与分屏用 ViewSwitcher，相机投影用 ProjectionDial，进度与倍速用 atlasTransport。
- 从 ui/design/tokens.css 与 neutral.css 选择语义变量。样式和脚本从 ui/ 目录引入，保留相对依赖。已有相同依赖时避免重复加载。
- 在宿主页接入数据、选择、相机与播放时钟。核对深浅色、键盘操作、交互状态与窄屏布局。
