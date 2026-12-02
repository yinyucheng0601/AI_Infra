# 模型推理 Agent-native 可视化研究

当前产品原型为 [DeepSeek V4 · 首个 Token 分叉](mtp/index.html)。直接打开 HTML，点选生成位置或 Top‑4 候选，查看来源并复制复测上下文。数据与验证见 [原型说明](mtp/README.md)。

保持 precision.html、precision-data.js、precision.js 同目录，在浏览器中打开 precision.html。点击「发起门槛调查」，选择输出与修订，再使用「核查当前修订」或「继续验证」。案例使用已归档记录回放，原始链接需要联网。切换修订后返回可以恢复该范围的输出选择和结果。

precision-case.json 保存领域数据，precision-data.js 是其离线脚本包装。Issue 报告的旧 CI、历史审查版本与最终合并 diff 使用各自的来源。阈值结论来自旧计数的静态演算。

当前研究范围、查证缺口和恢复条件见 research-status.md。浏览器、设备和 Runtime 状态见 validation.json。

缓存调查可直接打开 cache.html，需与 cache-data.js 和 cache.js 同目录。选择普通 Serving 或异构 P/D，再选择 revision，使用「核查发布资格」查看所需产物。cache-replay.zip 包含离线入口及其呈现契约。
