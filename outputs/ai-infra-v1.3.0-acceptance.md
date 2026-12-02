# AI Infra v1.3.0 Skill 集成验收

验收日期 2026-11-27。六 Skill 组合包完成迁移，原始回归、解包调用和两个代表案例通过。上游 46 个文件已在[迁移对照表](ai-infra-v1.3.0-migration-table.md)销项。[机器验收记录](ai-infra-v1.3.0-acceptance.json)保留两组上游回归、安装态命令、退出码与证据引用。

## 基线与分发

- 上游使用 Downloads 中的 v1.3.0 ZIP。对照实际 ZIP 成员核对 45 条哈希与 manifest 自身；详细指纹、接收版本 `b18c325c0de036c824ffaec68696ef94b4f1b5f7` 和执行前未提交变更见[迁移清单](ai-infra-v1.3.0-migration-inventory.json)。
- 在 checkout 外解包 [AI Infra 六 Skill 组合包](../ai-infra-research/methods/ai-infra-investigation-workflow.zip)。六个原 Skill ID 通过 frontmatter 校验。分发文件、相对引用、独立包与维护源逐字节核对；工程清单验证 33 条文件哈希，旧组合包下载名由同一构建生成。目录验证通过 57 条资产，现有图元检查通过 41 个 SVG。
- 工程工具在 AI Infra 总入口中统一维护，领域入口按需引用。运行依赖使用 Python 3.12 及本机已缓存的 jsonschema 4.26.0 与传递依赖。依赖缺失提示包含可用的安装命令。安装和首次调用见[首次任务](../ai-infra-research/methods/ai-infra-investigation/references/first-task.md)。

## 回归与安装态

| 范围 | 结果 |
| --- | --- |
| 原始上游与解包新版 | 两边各通过结构、图语义、Python 语法、单元测试四组检查；29 项原始测试名称与结果逐项一致，覆盖 4,913 种关系端点组合。 |
| 图与离线示例 | 1.0 默认图、1.1 固定采集、1.2 关系图均通过。保留 VALID、候选、歧义及证据不足；非法图阻止生成。新版与基线生成的旧示例及 1.2 关系表逐字节一致。 |
| 七个工具命令 | 解包后从 checkout 外以绝对脚本入口实际运行包校验、回归、图校验、离线示例、Unpack、DeepSeek、PyPTO 盘点。四个 adapter 模块经工具或原始断言实际加载。 |
| 失败与兼容 | 缺依赖有安装提示；不支持的图版本和 axis、错误 Kernel/Trace 指纹、缺原始 Trace、文件代替扫描目录均拒绝。既有 Unpack builder 默认路径和显式安装态路径生成字节一致的页面。 |
| 现有仓库回归 | Unpack/Expand 原检查共 223,169 个映射元素；通过模型、视角、联动、复核回放、稳定选择及静态检查。DSpark Pattern 与 DeepSeek Pattern 原有脚本通过。 |

包结构由现有构建输出。工具允许将回归和 DeepSeek 产物写到任务目录，并保留原默认输出。固定 Capture 的 1.1 CLI JSON 保留原有摘要形态，确认关系直接读取证据图的 edges。PyPTO 盘点运行了单文件可复现用例；完整数据树扫描按原设计在实际任务提供目录时运行。

## 代表路径

**Unpack。** 固定 Kernel SHA256 为 `a73d36b372bfa5f2c6d29f391896becf7625311ba503d609df855c107a74f4d1`。基线与安装态的投影 JSON 相同。33×3 与 2065×5 重用现有工作台，2065×5 独立核对了 10,325 个元素及两个 Task 的分界。DOM 测试验证从 Task 到 L430 源码并返回当前 case，行 `[2064,2065)` 保留缺口、源码锚点和无适用候选的反馈。既有复核回放未跨配置绑定。结果来自静态源和模型，设备行为沿用待采集状态。

**DeepSeek。** 固定 Trace SHA256 为 `04acfb37b21f44f5225b48d2fc6c914cac95aa5cee093cd1dfdfa7bc713a19d2`。证据图、原始摘录、离线 Inspector 与基线逐字节一致。事件 1110 → 1112 由 run_id、dispatch_id 确认字段关联，1112 → 1269 由同 PID、TID、inv 和时间窗包含确认。原始源复查与 Inspector 的事件锚点通过。跨进程时钟、设备放置及芯片内部时间保持未知。

| 验证层 | 实际覆盖 |
| --- | --- |
| 独立 Agent 调查 | 按解包 Skill 的显式入口完成 DeepSeek 路由、运行和证据回查。根据该轮反馈修正独立包说明，并补充 1.1 摘要的读取方式。 |
| 宿主自动发现 | 未在用户客户端安装或触发自动发现。已执行六个安装目录的 frontmatter、链接和显式入口验证。 |
| 浏览器交互 | 已执行工作台 DOM 替身及离线文件检查。真实浏览器渲染与视觉验收未执行。 |
| 设备 | 未执行芯片侧运行、硬件归属采集或时钟校准。 |

源代码、安装包和两份代表输入之外的其他框架、Kernel 与设备范围，沿用随包适用条件。原始 Trace 与中间产物未随组合包分发。
