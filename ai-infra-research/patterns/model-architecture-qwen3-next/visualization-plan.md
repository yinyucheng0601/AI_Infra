# Qwen3-Next 80B A3B · Decode 状态架构图

整网 → L2 Gated DeltaNet → 相邻两次缓存 Decode → 选定 Conv 或 Recurrent 状态 → 定位对端与源码 → 关闭返回图 → 对照相邻 L3 Full Attention 的独立 KV Cache。

采用 DeepSeek V4.1 整网架构工作台及正式 OP、Tensor、残差和 KV Cache 图元。Conv 和 recurrent 使用普通 state Tensor 图元，Full Attention 的 K/V 使用 kv-cache；形状、更新算子及独立端点在数据中绑定。沿用现有实心高亮和深色文字及键盘焦点反馈。使用模板已有层选择、范围选择、无限画布、Info、源码 Inspector、主题和适配视角。新增范围标签和数据声明从当前值沿真实跨 token 边找到另一端。浏览器路径要求能保留当前 token、连续状态选择、展开和相机，关闭 Inspector 后回到同一画布。

配置建立 48 层的真实实例。L2 展开缓存已初始化的单 token Decode，显示 t 和 t+1 的状态读取、操作和产出。卷积滑窗与 recurrent matrix 两条交接边独立，L3 可核查独立 K/V 路径。其它层保留计算模块与来源摘要。保存官方两份上游固定版本及本地 Inspector 源码。图展示源码可证的逻辑依赖、适用条件及形状。
