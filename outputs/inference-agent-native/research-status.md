# 推理调查研究台账

| 工作 | 状态与证据 | 恢复或验收条件 |
|---|---|---|
| 组织范围 | 原始 gh 调用枚举 11 个公开仓库。pypto、.github、simpler、PTOAS、pto-isa、pypto-lib、pypto_top_level_documents、pypto-serving、pypto-tools、hw-native-sys.github.io、pypto-skills | 保存原始组织分页及逐仓默认分支 SHA |
| 全量社区采集 | 进程 12095 已退出，退出码 1，首个组织 API 调用即失败。随后 gh API 单仓和限额请求均报告连接失败 | 建立可连接的 REST 分页路径或等价逐仓存档，逐仓核对分页终点和缺口 |
| 社区案例发现 | discovery-0.json 至 discovery-6.json 保存七组组织内查询及正文，属于候选发现 | 用 Repo + Issue ID 去重，核对实际讨论、关联 PR 和验证 |
| 既有成果 | 已定位 inference-knowledge-map.md、pypto-series-audit 及 MLA Prolog investigation 等本地材料。附件所述十条候选原始台账尚未定位 | 核对来源、版本和复用入口 |
| 原型与验收 | 精度 Gate 调查具备明确的对象、操作和结果证据入口，已进入案例核查 | 读取关联 PR、设计契约与实际 Pattern，验证浏览器完整任务路径 |

## 候选证据

| 开发作业 | 来源和可核查事实 | 关键判断与证据缺口 |
|---|---|---|
| 审查 DeepSeek V4.1 Decode 的精度门槛 | pypto-lib #1680 报告 rank 1 的 attention_output、attention_hidden 原有组合参考不通过。#1678 使用设备中间值作为下游参考的 A5 CI 通过。已读取 Issue 正文及评论接口，接口返回空列表 | 比较 PASS 时必须核对参考输入血缘、active rows、容差与允许的异常比例。CI 原日志、关联改动及后续独立 Gate 状态待核对。 |
| 归因 DP 放置对性能的影响 | pypto-serving #325 提出用 admission、dispatch、逻辑 DP group 和 execution slot 关联放置、执行负载和设备时序 | 单次汇总结果支持发起调查。需要实际身份映射和时钟对齐证据才能归因；当前记录属于观测需求。 |
| 定位 MTP 首个 token 分叉 | pypto-serving #161 报告窗口记账修补使首次分叉从 21 移至 48，在相同 committed prefix 上记录 AR token 3831、MTP token 95 | 继续定位要保留配置、committed prefix 与比较索引，分别核查窗口发布和目标 logits；待核对关闭原因及关联修复。 |
| 判断 Prefix Cache 恢复是否完整 | pypto-serving #328 描述 HBM、DDR 和 SSD 混合恢复及合法边界，列出草稿实现和 Host regression 状态 | 视觉检查聚焦内容身份、所需成员、所有者和完成条件。设备资格确认及最终实现状态待核对。 |

精度 Gate 案例优先核查。开发者从两个输出定位到参考输入变化，选择一个输出请求追溯比较器，再核对原 CI 的失败判据和新 Gate 的覆盖范围。该作业可用原始记录回放，数值保留在各自实验条件下。

### 精度案例更新

已保存 PR #1678 最终 metadata、单文件 diff 和 Review 查询结果。Issue 引用历史 head，合并 head 已不同。最终合并 diff 仅调整两个异常比例预算。此前台账中的参考输入变化对应历史 head 报告。详见 precision-presentation-contract.md。后续需要核查历史 head 源码、CI 原日志、合并版本实际运行结果，以及完整 Pattern 的适配入口。

### Pattern 与原型数据

已重新读取完整 Catalog，核对 57 项登记和 23 个 Pattern 入口。pattern-audit.json 记录实际哈希、目录登记指纹及匹配状态。visualization-plan.md 给出精度调查的三层约束和新增 Pattern 的适用范围。precision-case.json 抽取旧运行计数、两套预算和明确的源码修订，静态检查确认旧计数均落在旧阈值和合并阈值之间。设备资格和当前浏览器状态待验。

### 离线回放入口

precision.html、precision-data.js 和 precision.js 实现首个任务入口。核查动作绑定发起时的输出、revision、运行 ID 与 Action ID，结果按发起范围保存。离线文件已做 JS 语法检查。Chrome 回环调试被拒绝，pipe 未返回断言，dump-dom 退出 signal 6，浏览器验收仍待完成。

### 证据图与台账核验

evidence-ledger.json 按原始 Issue URL 去重，保留 63 条记录及各自查询入口。evidence-graph.json 绑定报告的计数、合并版本的比较器预算与静态演算。Skill 原生验证器通过 1.0 Schema 和关系语义检查，共 9 个对象、8 条边。再次启动 gh 索引仍报连接失败。应用内浏览器打开本地入口时超时，交互验收继续待验。

### 领域、任务与产品

GitHub 连接器返回 10 个仓库 README 摘录，pypto_top_level_documents 默认 README 路径返回 404。repository-readmes.json 保留来源 URL 和文件 SHA，默认分支 commit 与全量社区记录仍待收集。product-plan.md 已形成四条作业路径、跨层身份契约、工具能力与十项机会的初步取舍。实际频率、操作成本及未公开的数据、接口需要进一步验证。

### 仓库快照

research-manifest.json 已核对 11 个公开仓库的默认分支和 commit。pinned-repository-readmes.json 保存固定 revision 读取的 10 份摘录，文档仓的 README.md 与 README.zh.md 均未定位。repository-dependency-sources.json 保存子模块与 Toolkit 安装文档，已核实 Serving → pypto-lib、PyPTO → simpler 的子模块关系。默认分支快照可用于固定源码引用，社区分页和目录树清单仍待补齐。

### 文档仓入口补齐

从 GitHub 默认分支根目录定位实际文档路径，再用连接器在固定 commit 读取 7 份摘录。文档仓职责已补入 research-manifest.json。Serving 设计目标、概念层级及异步设计用于产品领域地图的参考关系，接入当前执行链仍须核对部署、产物和 Trace。Git CLI 无法解析 github.com，固定 commit 的递归目录与全仓社区分页继续待核对。

### 采集恢复与浏览器验证

只读网络权限下 GitHub API 已恢复。采集会话 63515 启动，逐仓写入固定 revision 树和社区记录。index-community.py 在捕获终点后审计分页、排除重复 PR 入口并固定创建时间范围。Chrome 1440×900 的本地回放冒烟检查通过首个输出聚焦、迟到结果隔离、回到发起范围时恢复选择与结果，以及阈值演算后显示设备证据缺口。已确认两个历史 A5 job 的失败与成功状态和各自 head。当前合并 revision 的设备验证和原始日志仍待核对。

### 原型下载包与视觉修正

桌面回写状态的真实截图发现刻度位置和数据坐标偏移，键盘轮廓也不符合项目的焦点与选择规则。精度入口已改用同轴刻度及下划线焦点，并允许长 revision 换行。窄窗口交互测试及无横向溢出检查通过，实际 innerWidth 尚未记录。precision-replay.zip 已完成 ZIP 完整性检查。

### 分页检查点与案例复核

capture-checkpoint.json 对已落盘的 9 仓树、Issue 和 PR 分页确认编号唯一性。快照含 2652 个 Issue 与 8939 个 PR，此处尚未按全仓捕获起点裁剪。representative-case-sources.json 保留四个代表案例的公开讨论及相关 PR 原始记录，并带源文件页号和行号。MTP 的后续复测与早期重复性描述有变化，DDR PR 已合并且报告了自然回收后实际加载，SSD PR 仍开放。这两项已更新产品作业路径及验收条件。

### 全仓 Issue／PR 入口索引

community-index.json 已核对 11 仓分页与固定 revision 树，裁剪创建时间并去除 Issue 端点中 8,965 条 PR 别名。共 11,621 条独立记录，其中 Issue 2,656 条，PR 8,965 条。收录态为采集期间的观察状态。逐仓评论采集仍在运行，内容相关性及深度证据覆盖待审。representative-case-reviews.json 额外归档四个代表 PR 的 Review 查询，共 19 条 Review 对象，含 DDR 初始化故障、PD ABI 文档和 batch 上限的人工复核。Review 提出的问题与后续是否通过设备验证分别记录。

### 正文筛查与缓存对照契约

screen-community.py 对全部 11,621 个索引条目的标题、正文与原始定位执行首轮术语筛查。11,357 条有正文，5,573 条候选中有 3,759 条只在正文命中，6,048 条需上下文复核。每条保存判定理由，匹配项带字段和字符范围。未命中项保留为未判定。cache-presentation-contract.md 明确 DDR 调查的两种验证口径：294edc3 报告自然回收后的实际 LOAD，257f84c 复测报告 STORE/LRU 且无 LOAD。逐页和 owner 时序仍需要原始产物。采集会话仍可查询，已落盘 10 份逐仓完成状态。

### 缓存调查回放

cache.html 实现两组拓扑下的 DDR 恢复验证对照，保留每个范围的 revision 和 Action ID。Chrome 在实际 1440 像素宽度通过数据切换、结果隔离与返回恢复冒烟检查。可下载 cache-replay.zip。逐页和 owner 时序仍待真实产物；全仓评论采集会话仍在运行。

### 评论采集完成与 DDR 采集入口

会话 63515 正常退出，11 仓逐仓 capture 无 API 缺口。discussion-index.json 将 22,872 条顶层评论与 40,694 条 PR inline comments 关联到 9,627 条索引记录，另有 11 条评论的父记录在索引范围外。已核对批次大小、评论 ID 唯一和 PR 关联类型。正式 Review 提交与深读覆盖继续单独记录。DDR 合并版本的用户指南、Trace recorder 与后端单元测试已归档，确认生产日志按进程和 session 输出，丢失计数和结束状态可用于首轮完整性判断。

### DPLB 深读

placement-case-sources.json 将 Issue #325 与四个开放 PR 绑定到分页索引。placement-timing-source.json 核实 #359 固定 head 的时序 adapter 与一条 Review。placement-presentation-contract.md 指定跨请求、运行实例、slot/generation 与 rank-local sidecar 的关联前提。原始八 rank capture 待取证后才能装载泳道并核查主线实现。
