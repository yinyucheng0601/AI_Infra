# Serving 地址来源与投影范围

两个 Pattern 分别使用 pattern.js 导出的数据模型与渲染入口。宿主传入实际 SVG 父组与图形/焦点控件适配器，并负责配置、证据和画布定位。样式入口为 pattern.css。

| Pattern | 输入与接口 | 在 Layer Atlas 的调用 |
| --- | --- | --- |
| 滑窗地址来源 | windowModel / drawWindow。输入段起点和长度、窗口宽度、逻辑页宽度、有效起点、选中的 Query。两个相邻 Query 位于同一段内。选中有效逻辑位置返回存储角色、读者、逻辑页内槽或 scratch 相对偏移，以及 ring 恢复目标是否适用。物理页 ID 由宿主另行核证。 | Serving → 计算图的 SWA Cache → 滑窗地址。点跨边界位置 128，读出 scratch 对应两个 Query。切短窗检查 -1 补齐。切段尾，对比临近但不同的恢复范围。 |
| 验证头行范围 | projectionModel / drawProjection。输入本地有效行、同 TP 组其他 Rank 的有效行、固定容量和对齐粒度。容量以行计，且为对齐粒度的整数倍。返回实际投影范围、本地采样范围和本地填充。 | Serving → LM Head 的 DSpark 验证头。TP1 使用 0–3 个本地请求，TP2 功能用例切换本地 0/18 行并保持 32 行投影范围。 |

[原 Layer Atlas](../../../layer_stack/inference-layer-stack.html) · [#355 地址路径](https://github.com/hw-native-sys/pypto-serving/pull/355/files) · [#1916 验证头](https://github.com/hw-native-sys/pypto-lib/pull/1916/files)

窗口、地址、投影和采样为源码约束下的推导。TTFT / TPOT 由宿主按实验和负载绑定。两组图都用相同位置或尺度协调对照。选中使用白底深字，两行共享范围用同轴填充，投影填充用纹理。
