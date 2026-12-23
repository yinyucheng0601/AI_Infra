# WSE · SWA Attention

打开 index.html，选择分散窗口、填充窗口或空窗口。点击 Score、Core 或流水线条查看关联位置，检查器列出分片、缓冲地址和当前 Head 的参考值。F 复位，空格播放。

- WSE IDE examples/dsv41.json 的 l0_swa 部署清单 5331629ae 提供 96 个分片、120 个启动核、80 个工作核、16 个输出核和 1112 个 SWA 内存视图。核按逻辑号排列。
- 算子库 3dcca34ca 的 examples/dsv41/golden/generated_inputs.py 与 operators/swa/golden.py 定义固定种子用例。按 dense 参考公式复算缩放点积、含 sink 的概率与 BF16 输出前四个通道。Score 每格显示对应 PE 内所选行偏移在该分片的峰值，默认取各 PE 首行。放大 320% 可逐格查看。无效位置不参与计算。
- 两个版本独立。通信折线表示逻辑收发，九步流水线汇总源码阶段，宽度不表示设备耗时。未提供该次执行的 Trace。
- 控件使用 Liquid Glass v2，许可见 vendor/glass/LICENSE。
