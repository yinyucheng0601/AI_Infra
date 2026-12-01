# Qwen3-14B 架构图交付计划

## 1 · 交付目标

以本目录的 `modeling_qwen3.py` 和官方 14B 配置为依据，交付可离线打开的 CausalLM 整网结构图。代表路径为从 Token IDs 沿主干读到 Logits，选择 L24，展开 Attention 和 FFN，核查 K RMSNorm、KV Cache 及 SwiGLU 的源码，然后返回原层与视角。L0 和 L39 用于检查重复层区间边界。

## 2 · 证据与呈现契约

复用现有规范图的稳定 ID、源快照和边。校验源码及配置指纹、40 层顺序、两处残差、GQA 40Q/8KV、SwiGLU 上下游和 LM Head 输出。当前配置指定 `Qwen3ForCausalLM`，序列分类、Token 分类和问答头在源码中独立定义。B、T、S 和输出位置数使用符号维度，注意力后端和物理 KV 布局留给实际运行证据。原页面继续提供 PyPTO 示例与 TP=1 采集入口。

## 3 · 模板与布局

绑定 `llm-model-architecture`，以 DeepSeek V4.1 为画布和控件参考，以 PanGu 为主干区间折叠参考。共享 `pattern.html` 读取 Qwen 图和源码包。总览显示完整主路径与分离的 Embedding、LM Head 权重，选层后前后范围与当前层保持真实连接。Inspector 使用同一节点 ID，关闭后保持展开状态与相机。

采用全视口画布、右上架构导航、右下缩放和右侧源码 Inspector。桌面以 1280×720 对照原参考，另检查窄屏入口及源码面板。沿用 Liquid Glass 实际组件与模板选中规则，胶囊用实心亮色配深色文字，键盘提示沿用模板单一 tooltip。

## 4 · 挂载与正式图元

Model Graphviz 绘制边和层级，`PtoArchitectureProjection` 按实际可见端点投影。正式图元沿用共享模板中的 `op-glyph.js` 与 `tensor-role-glyph.js`。计算节点使用 model-op，张量与两组权重使用 tensor，按层缓存使用 kv-cache，两处残差使用 add。使用 renderer 原始几何与等比缩放，保留 model-op 图标类别。按实际 SVG 检查 variant，并记录依赖指纹。

## 5 · 验收

从离线入口检查整网、选层、两类模块展开、源码定位、返回及主题切换。检查 40 层的投影端口、折叠边身份、正式图元与当前渲染。同时回归 DeepSeek V4.1 和 PanGu 原有路径。源码、脚本、浏览器与运行验证分别记录。
