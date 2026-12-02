# Prefix Cache 恢复证据调查

开发者在合并前检查，团队能否用指定 revision 的验证记录证明 HBM 回收之后实际发生了 DDR 恢复，以及跨 owner 取消后存活请求能否继续。

## 按当前问题调用视图

| 调查动作 | 对象与证据 | 用户可作的判断 |
|---|---|---|
| 核查自然回收后的 LOAD | PR #319、revision 294edc3、ordinary DP4×TP4 与异构 P/D 两组设备记录 | PR 报告两组均实际执行了自然 HBM 回收后的 DDR LOAD。异构组中 P、D 分别访问自己的池。 |
| 切换到后续设备重跑 | revision 257f84c、普通 Serving 45 个完成响应、异构 P/D 47 个完成响应 | PR 报告观察到 STORE/LRU，并记录本轮无 LOAD。该轮的通过意味着对应检查通过，历史恢复记录留在其原始 revision。 |
| 检查取消与所有权 | 294edc3、四个 TP owner、共享 LOAD、取消请求和存活请求 | 已报告取消落在 native copy 区间内且存活请求完成。公开 PR 没有 owner 级时间戳或逐页事件，时间泳道与 page 映射等待原始记录。 |
| 请求发布资格或性能验证 | 合并 commit、环境、负载、DDR 开关、相同采样口径 | 需要在目标 revision 重做自然回收后的 LOAD 与取消路径。如要判断性能，另做受控 DDR OFF/ON 对照并核查实际 LOAD。 |

角色为维护者或验证工程师，作业由公开 PR、Review 和测试摘要重建。页面调用基于「发起核查 → 判定目标资格 → 切换 revision → 选择验证场景 → 请求补证据 → 回写待验证状态」。

## 身份与更新

Run 抽象使用 PR、候选 revision、场景及配置标识。实例、缓存组、owner、checkpoint、page generation 和 load job 的逐对象关联需从采集产物取得。原型仅显示已报告的 revision、拓扑配置和验证事件类别。每条关系保留报告状态与原始链接。

对比轴按报告的 revision 组织，事件类别用有／无／未公开的离散状态。在选择普通或异构 P/D 场景后，将场景 ID、revision 和所选检查写入 Action ID 对应的上下文。回写区分当前证据、历史参考和产物请求。切换上下文时，已开始的核查继续归档到原实例。

完整分析可调用推理请求泳道或物理部署 Pattern。请求、owner 时间戳及实际部署映射齐备后才挂载。公开摘要阶段交付结构对照，精度案例原型继续验证选择与回写协议。

- [DDR PR #319](https://github.com/hw-native-sys/pypto-serving/pull/319)
- [DDR／SSD Issue #328](https://github.com/hw-native-sys/pypto-serving/issues/328)
- [SSD PR #327](https://github.com/hw-native-sys/pypto-serving/pull/327)

## 合并版本的可采字段

PR #319 合并 commit 为 `3cf667d7c751e3cf925e7d25a34046962d6ed485`。在该版本，`PYPTO_SERVING_KV_OFFLOAD_TRACE_DIR` 启用每进程 offload JSONL。每条记录含 schema、session、pid、event 和 monotonic ts_ns。state 记录提供 capacity_bytes、used_bytes、restore_requests、restore_pages、store_inflight、quarantined 和 dropped_events 等。结束记录包含 complete 与 dropped_events。跨进程对时与逐页、owner 的可关联性需再核对具体事件的发射位置和实采字段。

Agent 读取时先按进程和 session 分段，并核对是否存在 end 记录、complete 与 dropped_events。队列满会丢事件，因此缺少 LOAD 事件时需同时检查捕获完整性和计数。设备验收仍需绑定目标 revision 及其运行产物。源码与测试摘录见 cache-merge-sources.json。
