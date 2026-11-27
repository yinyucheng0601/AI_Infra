# DeepSeek 场景验收记录

日期：2026-11-24。范围：本地页面，未发布。浏览器：已安装的Chrome，由Playwright驱动；canonical viewport 1600×1000，窄屏800×900。

## 数据
`extract-deepseek-profile.py`实际执行断言通过：16个唯一请求，Prompt均8192；26个dispatch（3 Prefill/23 Decode）；16个worker，各32次派发；512个chip.run。Prefill为1/8/8，17次参与含重复请求。保留来源SHA256。端到端trace未给出Decode请求归属、token文本/ID、逐层耗时、显存字节或物理Rank映射。

## 自动浏览器操作链
`verify-deepseek-browser.cjs`运行通过：
1. 选择DeepSeek，27个轴阶段、16请求、8192位置。
2. 点击R15，联动其参与的Prefill；点击8100，SWA查询范围7973–8100。
3. Decode播放推进层，暂停；输入位置保持未知，不捏造8192以后的位置。
4. 点击立方体展开16Worker，选择Worker15，返回；画布viewBox保持。
5. 打开L19 Front，点击HCA压缩节点，底部cacheFocus联动；关闭，键盘调整面板高度。
6. 切浅色；面板水平fit、纵向可滚动、滚动条隐藏。
7. 回Qwen，Token/Task/Block三Tab及Task7计算图正常。
8. 800×900切回DeepSeek，没有页面横向溢出。
9. 最终运行没有pageerror。期间发现并修复多个Worker共用view-transition-name的快照冲突。

截图人工检查：`/private/tmp/ds-main.png`、`ds-workers.png`、`ds-front.png`，最终浅色 `/private/tmp/deepseek-accepted-light.png`。检查发现的阶段换行遮挡与Worker顶部裁切已修复；现有主画布、Front和Rank图元样式保持。Worker网格纵向滚动查看全部16项；Prompt历史位置在原面板内滚动，不改变主体相机。

## 新增内容消融
| 候选 | 去除后影响 | 最终处理 |
|---|---|---|
| 第二条调度播放轴 | 单轴已可定位全部dispatch | 不添加，复用原轴 |
| 额外请求详情面板 | R按钮tooltip已有ID/Prompt/maxTokens | 不添加 |
| 16个Worker各43个层按钮 | 产生688个重复入口，原层栈已可选层 | 不添加；全局所选层作用于当前Worker |
| 每个Worker卡下重复派发统计 | 选择后底部现有output和heading tooltip仍可查看 | 移除卡下统计，仅保留现有output与tooltip |
| DS的Task/Block标签 | 采集没有相应算子Task映射，复用会制造错误语义 | 保持隐藏，不套用Qwen任务 |
| 常驻来源免责声明 | 不参与选择与观察 | 事实边界收进既有Info/tooltip及内部数据文档 |
| R0–R15选择行 | 去掉后无法定位具体请求的Prefill | 保留，复用profile-token-sequence |
| 固定132/133/EOS故事与TensorRT预算 | 与当前采集冲突 | 移除当前渲染路径及旧Info预算 |

## 回归与边界
PA执行模型、17节点Task语义、模拟DOM多Batch转场测试均通过；diff whitespace检查通过。渲染和测试不证明实际设备性能、显存容量或完整模型的逐层时长。vLLM LFS数据未解析，此轮不提供跨实现性能对比。没有新增控件类型，没有改动共享图元renderer、主题token或控制栏。

## 17:33 反馈修正
展开视图每Worker只保留卡片标题，取消立方体内重复身份和TP/DP标注。共享调度骨干连到折行的副本支路，统一标注DP16×TP1及完整L0–L42/独立KV；折行不表示子组或物理拓扑。复用原立方体与选择控件，Qwen不变。浏览器完整操作链重新通过，无pageerror；实际截图检查标题去重和分发骨干。

## 2026-11-25 配置边界修正
TP1/DP16仅来自采集文件命名；16Worker可由trace确认。配套config.py:270–272默认TP4/DP4/EP16，moe.py:20–34以--ep覆盖，独立测试默认EP2。不能将源码默认当作本次运行参数，也不能将DP16解释成16份完整专家权重。之前完整副本说明撤回，EP等待启动脚本/运行配置确认。Token/Task默认关闭，按钮aria-expanded=false；用户仍可手动打开，缓存节点显式检查仍可打开面板。

## 2026-11-25 Worker/Rank 源码复核
直接检查原trace：仅一个上层serving进程(pid1532371，名称serving-worker-0,1,...,15)，其下16个Simpler chip child。worker_id0–15属于node.dispatch，不是16个独立serving进程；之前将其简称16Worker容易混淆。args没有rank_id/device_id/EP字段。3次Prefill的requests_per_group均长16。
源仓库PyPTO3的repo/pypto-serving锁定提交9e16e45098cc324e9aa48f904906ca5fcc58b810可访问。该提交npu_runner.py:2715–2733创建一个persistent DistributedWorker；:685–711规定EP=ranks、partitions=ranks/TP且设备列表长度等于ranks；npu_executor.py:538–545将tp=layout.tp_size、ep=layout.ranks、dp=layout.partitions传给模型。当前main也保持EP为总rank数的合同。但锁定版本只支持TP4，和此trace文件名TP1不一致；它能解释框架机制，不能证明采集版本的完整参数。
因此最强直接事实是一上层serving进程+16chip执行端；TP1/DP16有文件名和16缓存组的证据。按DSpark的EP=ranks机制，EP16是强源码推断，尚无同次运行参数直接记录。不能将16个chip端当成16份完整独立MoE副本，不能给worker_id直接赋物理设备编号。
源码链接：https://github.com/hw-native-sys/pypto-serving/blob/9e16e45098cc324e9aa48f904906ca5fcc58b810/pypto_serving/model/deepseek_dspark/npu_runner.py

## 并行关系视图接入
内嵌复用training-graph/rank-pattern/planner.js的enumerateRanks/buildGroups；用ep=16,edp=1,tp=1建立同16rank的EP组，Attention DP坐标按同一rank投影，未把DP与EP相乘。UI复用training-graph/rank-view.js的组背景、固定Rank身份与单Rank选择；外层单EP组、内层16个TP单组。EP骨干虚线表示结构成员关系，不播放或标记实测token路由；专家ID与物理设备号未推造。EP=ranks的源码推断说明保留Info。浏览器操作链通过，截图复查；Token/Task默认收起。

## 2026-11-25 Rank空间视图修正
移除DS卡片网格主视图，空间坐标采用npu-memory-atlas/variants/index_comm.html的轴测/正投影公式。保留原罗盘并接入独立Rank相机2.5D/Top/Front/Side；支持拖动/滚轮和原缩放栏。Attention/MoE复用原view-actions按钮切换：独立请求/KV和共享专家组分别显示，身份保持。Top内嵌training-demo同款deployment-pattern/lingqu-physical.js、对应CSS及hw-icons.js；保留几何与LOD，用两板16槽作为配置布局，Info说明不是实测放置。
播放时按相机/关系/选择/theme签名复用Rank SVG；selected层推进不清空节点或连线。verify-rank-scene.cjs实测播放500ms原SVG仍connected，四视角、关系切换、16Rank、无pageerror通过。截图检查发现Top缺少source CSS/硬件defs导致透明hit rect无可见封装，已补完整依赖与Rank标签。另发现面板打开时遮挡底排Rank，已修正画布避让token-clearance。

最后浏览器整体回归通过：Rank点击与画布拖动分离（移动阈值4px后才捕获指针），Qwen三Tab/Task下钻不回归，面板默认收起及手动展开正常。空间/Top截图已检查，Top节点与硬件defs可见。未发布。

## 原版Rank renderer及全窗口修正
撤回上一版“复用原绘制”的表述：之前的local/poly/4×4折行是另写的图元，已删除。现sourceRankRenderer内P至rankWallLabel整段及rankPosition逐字取自指定index_comm.html；自动断言原段在交付HTML中完整存在，指纹记录于rank-pattern-provenance.json。仅适配推理类别与宿主选择回调；不显示训练参考字节、梯度或优化器数值。
Rank画布inset=0，SVG覆盖100vw×100dvh，控件浮在上方；相机留白用于避开控件，不以缩小DOM画布替代无限画布。浏览器验证16个原版rank-outline、SVG边界与窗口相等，播放不重建及4视角通过。

## Rank预览点击修复
自动播放每层更新会移除预览图形节点，导致pointerdown/up目标不一致。现保留rank-overview按钮与SVG根，只更新图形内容；内部SVG pointer-events:none，由整个按钮统一命中。verify-rank-live-click.cjs在播放中按下350ms跨过多次层更新后释放，DeepSeek/Qwen均可进入Rank主视图并返回。不能用暂停状态下click通过替代此测试。


## 2026-11-25 Rank mapping and playback correction
- Top reuses two LingquHardware board renderers simultaneously: configured board 0 slots 0–7 map to ranks 0–7; board 1 slots 0–7 map to ranks 8–15. This is a host mapping configuration, not physical placement recovered from the trace.
- Clicking an NPU or spatial Rank opens the same selected Rank content detail. Common weights, local routed experts, request-owned KV and workspace/communication buffers have separate labels.
- Source Rank geometry stays 3:3:4. Band heights are logical layout units, not measured allocation percentages.
- Persistent SVG runtime overlays follow selected layer and query position without rebuilding the scene or restarting communication lines. SWA ranges are derived from the window configuration. Dispatch counts come from the captured stage interval; per-layer execution progress remains presentation-level.
- Browser smoke test: 16 spatial ranks, two Top boards and 16 NPU mapping labels, selected Rank content, layer 9 overlay and runtime text, all four viewpoints, stable SVG during playback, no page errors.


## Independent Lingqu observation drawer
- Lingqu is a sibling drawer to Token / Task; opening either hides the other without changing the main camera. Separate resize height and open state persist across reload.
- Rank Top now uses the source memory projection; it no longer contains hardware boards.
- The hardware drawer reuses LingquHardware.board and shared generated CSS through two host selectors. It retains board geometry/links between playback stages and updates dispatch indicators from captured worker dispatches within the stage interval. These are stage participation signals, not per-layer measured activity.
- Rank selection in the hardware drawer updates the same selectedRank used by the memory view. Qwen uses two assigned slots; DeepSeek uses the configured 16-slot layout.
- Rank role fills use the formal parameter color #BCA0F3, existing KV color #3187EC and neutral workspace #D0D0D0. Front/Side band names are horizontal and use actual projected band centers.
- Browser checked: sibling toggle/close, 16 mappings, stable SVG across stage changes, selected Rank, reload restoration, source Top projection, horizontal labels and semantic face fills. Bundle source/hash check passed.
