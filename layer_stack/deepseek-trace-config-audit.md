# 本次 DeepSeek Serving Trace 的配置生效链路核查

核查日期：2026-11-25。未修改 demo、模型源码或运行配置；未编译 Kernel、未执行 NPU 推理。

**结论：找到了可解释 TP1/DP16 的完整 Serving → Kernel 覆盖机制，但没有找到本次采集的启动日志、argv、环境变量、checkpoint 配置、运行源码 revision 或编译产物指纹。因此，不能把条件重建当成本次真实启动配置已经取证。**

本次直接确认：16 个请求缓存分组槽、16 个设备侧 worker_id、3 次 Prefill、23 次 Decode，Decode 全部 `one_l2=true`。静态 `config.py` 的 TP4/DP4/EP16 不是最终生效入口。较新版 Serving 在 Kernel 导入前显式覆写配置，并允许 Attention TP1；但本地父仓库锁定的旧 Serving 提交只允许 TP4。两版必须分开说明。

## 1. 证据范围与版本

| 标记 | 文件或仓库 | 固定版本 / 身份 | 能证明什么 |
|---|---|---|---|
| T | `/Users/yin/PyPTO3-main/Data/DeepseekV4/推理数据prof/trace_view_pto_tp1_dp16_8k_16b.json` | SHA256 `04acfb37b21f44f5225b48d2fc6c914cac95aa5cee093cd1dfdfa7bc713a19d2` | 本次事件及 args；不包含启动配置快照 |
| L-copy | `/Users/yin/PyPTO3-main/Data/DeepseekV4/deepseek_v4_flash_dspark/` | 父仓库 HEAD `aab8e232d86b661ef057d92e60631538f4f6b0fb`；`config.py` Git blob `a389fcfb89672c6382ec18d6215642c56c463d39` | 用户当前查看的源码副本；不是已确认的运行目录 |
| S-old | `hw-native-sys/pypto-serving` | `9e16e45098cc324e9aa48f904906ca5fcc58b810` | 父仓库 `repo/pypto-serving` gitlink 锁定版本；目录未初始化，已另行下载固定版本核查 |
| S-new | `hw-native-sys/pypto-serving` | `0764ed75a8e17d791204afaa89fe9b0cd89c0e4b`，提交时间 2026-11-24 11:56:01 UTC | 当前可核查的较新参考实现；**不证明它生成了 T** |
| L-new | `hw-native-sys/pypto-lib` | `182990263ee87ef29c835ead20a716e3f4aa3d19` | S-new 的 `pypto-lib` gitlink；与 S-new 配套分析，不与 L-copy 混为同一版本 |

Trace 目录在本地 checkout 中是 untracked；现有 Git 历史不能提供它的加入提交或采集构建 revision。L-copy 的 `config.py` 最近内容提交为 `0cc0d462b2d21cc17995e2edf5f5f11a768ba2f5`，2026-09-23。导入/复制时间不能当成上游模型源码 revision。

参考源码已按原始路径保存于 [审计快照目录](/Users/yin/AI_Infra/layer_stack/audits/deepseek-config-20261125/)，每个文件的仓库、revision、路径和 SHA256 见 [source-manifest.json](/Users/yin/AI_Infra/layer_stack/audits/deepseek-config-20261125/source-manifest.json)。下面 S-new / S-old 路径均从相应 Serving 仓库根起算，L-new 从 `models/deepseek_v4_flash_dspark/` 起算。

## 2. 本次运行直接观察值

原 Trace 是单行 JSON；行号均为 1，另给出 JSON Pointer 以精确定位事件。已导出带 Pointer 的可读 [trace-evidence.json](/Users/yin/AI_Infra/layer_stack/audits/deepseek-config-20261125/trace-evidence.json) 和 [observations.json](/Users/yin/AI_Infra/layer_stack/audits/deepseek-config-20261125/observations.json)。

| 对象 | 位置 / 字段 | 实际观察值 | 不应直接扩大为 |
|---|---|---|---|
| Prefill 分组 | T `/traceEvents/754/args/requests_per_group`，以及事件 769、798 的同名字段 | 三个数组长度都是 16；非零项合计分别 1、8、8 | 未绑定源码版本时，不能仅凭数组长度宣布 DP 参数已读取 |
| Prefill token 规模 | T `/traceEvents/754/args/actual_tokens` | 8192 | 不是静态 `PREFILL_SEQ=512`；在参考实现中该字段是组内累计 token 数的最大值，不是所有组之和 |
| Device Worker | T 全部 `node.dispatch.args.worker_id` | 0–15，16 个唯一值 | 不能当作物理 device_id 或 16 个上层 Serving 进程 |
| Decode 路径 | T `/traceEvents/784/args`，其余 22 个同名事件 | `actual_batch=1`（该事件），`one_l2=true`；总计 23 次 | `actual_batch` 不是静态编译容量；不能据此得出 TP/DP |
| 上层进程 | T `process_name` | 一个 Serving Worker 进程 pid 1532371，另有设备侧子进程 | 不能与设备侧 worker_id 混用 |
| 编译/初始化 | T 事件名全集与根字段 | 根只有 `traceEvents`、`displayTimeUnit`；没有本次模型初始化/编译配置快照 | 无法恢复启动 argv、加载路径、源码 SHA 或 Tensor Shape |
| 看似 EP 的字段 | `chip.run.proof.record/consume.args.ep` | 8–39；2048 条 record/consume 中均等于 `gen` 和 `disp` | **不是 Expert Parallel size**；形态符合执行代数/epoch，不能据此说 EP8 或 EP39 |

`one_l2=true`、`dspark_decode_one_l2.worker_submit`、`dspark_bootstrap_one_l2_batched` 与已核查 Serving 的推测解码融合路径吻合。**按这些版本的代码是 K7 分支证据**，但 Trace 没记录 `num_speculative_tokens` 的原始值，仍不能声称找到了本次 `--speculative-config` 原文。

## 3. 启动入口与 CLI：参数从哪里进入

以下为 **S-new 固定版本的已确认代码行为**。表中“TP1 条件值”仅表示假设本次沿此实现以 Attention TP1、world16 启动时应得到的值。

| 步骤 | 文件 / 行号 / 变量 | 静态默认 / 行为 | TP1 条件值 | 本次取证状态 |
|---|---|---|---|---|
| 解析 CLI | `pypto_serving/cli/main.py:75–104`；`args.data_parallel_size`、`tensor_parallel_size`、`expert_parallel_size`、`lm_head_tp` | 外部 CLI 默认 DP1/TP1/EP1；LM Head TP4 | `--dp 16 --tp 1 --ep 16`；Head 未传则4 | **真实命令未找到**；这些不是从 Trace 抽出的 argv |
| 选择模型实现 | `cli/main.py:582–626,782–791`；`model_variant`、`method` | `method='dspark'` 选择 DSpark Executor；K仅允许0或7 | DSpark，K待同次启动证据 | Trace名称与DSpark路径一致 |
| 拓扑校验 | `cli/main.py:875–901`；`ranks`、`layout.partitions` | `ranks=args.expert_parallel_size`；必须 `DP=ranks/TP`；device list长度必须等于ranks | ranks16，partitions16，device list16项 | 机制确认；具体物理ID/顺序未知 |
| checkpoint 配置 | `cli/main.py:497–524`；`config_data`、`compress_ratios`、`num_hidden_layers` | 从模型目录配置构造缓存组，`partitions=EP//TP` |16缓存分区 | 本次 checkpoint `config.json` 未提供，不能拿本地Python配置替代 |
| Executor 参数 | `cli/main.py:322–341`；`executor_kwargs` | 写入 `cache_ranks=EP`、`tp_size=TP`、`lm_head_tp_size=lm_head_tp` |16、1、4（Head默认条件下） | 本次 kwargs快照未记录 |
| 框架进程拓扑 | `cli/main.py:332–340`；`ParallelConfig` | DSpark将外层DP/TP设为1，EP保留；`placement_mode='overlapped'` | 外层DP1/TP1/EP16；**不是Attention DP1** | 不能把外层DP1当作内部模型DP |

S-new `config/parallel.py:101–126`：overlapped模式 `num_replicas=1`，`worker_group_size=max(DP,TP,EP)=16`，因此一个上层 Serving Worker拥有整个16设备组。内部请求分区由DSpark自己的layout管理。

`serving/engine/async_engine.py:1727–1732`按 `replica_device_groups`启动Worker；`serving/server/serving_worker.py:190–215`把 `device_ids` 与 `executor_kwargs`传给具体Executor；`:218–237`加载checkpoint并register。**Device Worker有16个，不等于外层Serving DP replica有16个。**

### 找到的启动脚本并非本次脚本

S-old `.agents/skills/profile-dsv4-dspark-singlebatch-strace/scripts/run_profile.py:185–218` 确有完整命令：`--dp 4 --ep 16 --tp 4`，`max-model-len=1024`、`max-num-seqs=8`、K7。它与本次8k/16请求场景不一致，不能作为本次启动证据。S-new部署文档 `docs/models/deepseek-v4/dspark.md:16–31`也只是TP4部署示例，不是本次run日志。未找到本次专属YAML/JSON部署文件、stdout或launch manifest。

## 4. Executor → Layout → Kernel 导入时覆盖

| 步骤 | S-new 文件 / 行号 | 变量与操作 | TP1/world16 的条件值 |
|---|---|---|---|
| Executor初始化 | `model/deepseek_dspark/npu_executor.py:208–243` | 接收cache_ranks/tp_size/lm_head_tp_size，构造 `_topology_layout=DSparkCacheLayout.for_ranks(...)` |16/1/4（Head默认条件下） |
| Layout工厂 | `model/deepseek_dspark/npu_runner.py:659–707` | ranks∈{8,16}；TP∈{1,2,4}；`partitions=ranks//tp_size`；`group_batch=16*tp_size` | partitions16；group batch16 |
| 模型注册 | `model/common/executor/pypto_executor.py:71–86` | `_compile_model`→`_create_runner`→`init_kv_cache`→`preflight` | 同一个compiled对象及layout给Runner |
| 编译前layout | `model/deepseek_dspark/npu_executor.py:349–373` | 只按runtime batch限制 `prefill_batch/prefill_requests`，随后validate；不重置TP/EP | TP1/EP16/partitions16仍保持；Prefill容量还受实际max_batch限制 |
| 定位真正Lib目录 | `npu_executor.py:112–131` | 优先 `$PYPTO_LIB_ROOT/models/deepseek_v4_flash_dspark`，否则向上找 `pypto-lib/models/...` | **具体路径本次未知**；不会自动读取`Data/DeepseekV4` |
| 设置导入环境 | `npu_executor.py:144–174` | 清理相关module cache、替换 `sys.argv`、插入Lib路径 | `--tp 1 --lm-head-tp 4 --ep 16 --dp 16 --weight-bank-size 43` |
| 覆盖静态配置 | `npu_executor.py:175–195` | 重新import config，赋值 `EP/TP/DP`；重新设置Decode和MoE容量 | `EP=16,TP=1,DP=16,B=16,S=8,DECODE_TOKENS=128,MOE_TOKENS=128,RECV_MAX=2048` |
| 冻结子模块 | `npu_executor.py:565–614` | 同一context中先import decode_fwd，再prefill_fwd；读取值并校验owner/head/drafter容量 | 子模块引用覆盖后的值；一旦import完成，改config不会自动重算已绑定的常量/签名 |
| 恢复Host导入环境 | `npu_executor.py:197–205` | 恢复sys.argv/sys.path/sys.modules | 编译对象仍保留已导入模块及已冻结签名，不是把Kernel恢复成默认配置 |

Runner本身不再解析一遍CLI：S-new `npu_executor.py:337–342`通过 `_create_runner`传入compiled；`npu_runner.py:1483–1492`的 `DSparkModelRunner.__init__`保存 `self._compiled=compiled`，并以 `compiled.layout`初始化缓存metadata builder。后续Prefill和Decode都从这个对象读取拓扑。

Python的 `MOE_TOKENS=...` 是赋值时求值，不是响应式公式。仅把 `config.TP=1` 改掉不会自动更新全部衍生Shape；Serving明确重设相关容量，随后子模块还有自己的解析/校验逻辑。

## 5. TP_SIZE、DP_SIZE、EP_SIZE 实际是哪些变量

下面 L-new 与 S-new配套。**当前 L-copy 与它不同，不能交叉引用同名变量当成同一次导入。**

| 变量 | 文件 / 行号 | 来源 / 覆盖 | TP1/world16 条件值 |
|---|---|---|---|
| 静态 `TP/DP/EP` | L-new `config.py:278–287` | 默认4/4/**8**；这已经和L-copy的4/4/16不同 | 被Serving改成1/16/16 |
| Attention `TP_SIZE` | L-new `decode_fwd.py:18–59` | `_parse_parallel_arg('tp',2)`；写 `config.TP`；重算 `config.MOE_TOKENS=DECODE_TOKENS//TP_SIZE` |1，MoE容量128 |
| `EP_SIZE` | L-new `decode_fwd.py:36–44` | `_parse_parallel_arg('ep',2)`，检查EP%TP=0 |16 |
| Prefill `TP_SIZE` | L-new `prefill_cp_token_allgather.py:17–32`、`prefill_fwd.py:90–93` | 同一个临时argv的`--tp`，非另一个Serving CLI |1 |
| MoE `EP/N_RANKS` | L-new `moe.py:25–55,82–95` | `--ep`→`config.EP`→`N_RANKS`；N_LOCAL=N_EXPERTS_GLOBAL/N_RANKS |16；若256专家则本地16 |
| LM Head `TP_SIZE` | L-new `lm_head.py:34–60` | 优先`--lm-head-tp`，缺省回退`--tp`；Serving显式传独立Head参数 |默认条件下4，**不是Attention TP1** |
| LM Head `DP_SIZE` | L-new `lm_head.py:50–52` | 解析`--dp`；`WORLD_SIZE`优先显式`--ep`，并非无条件TP_SIZE×DP_SIZE | DP_SIZE16，WORLD_SIZE16；不能算成4×16=64rank |
| `TP_GROUPS` | L-copy `decode_layer.py:69`（不同版本辅助证据） | `EP_SIZE//TP_SIZE`；不是一个被CLI独立赋值的DP_SIZE | TP1/EP16条件下16 |

**不存在一个可以跨所有模块直接套用的全局“TP_SIZE/DP_SIZE/EP_SIZE三元组”**。Attention、MoE、LM Head及外层进程placement各有命名和作用域。尤其不能把LM Head文件里的TP_SIZE读成Attention TP。

### 独立验证的布局算术（不是本次运行实测）

运行 [audit-deepseek-config.py](/Users/yin/AI_Infra/layer_stack/scripts/audit-deepseek-config.py)，从S-new AST提取原始Layout工厂，隔离torch/PyPTO/NPU依赖执行：

| world | Attention TP | partitions | Decode组B | S | 组token容量 | owner/MoE容量 | Prefill组token容量 | Prefill每rank容量 |
|---|---|---|---|---|---|---|---|---|
|16|1|16|16|8|128|128|8192|8192|
|16|2|8|32|8|256|128|8192|4096|
|16|4|4|64|8|512|128|8192|2048|

这些是固定编译/缓冲容量，不是每步真实token数量。与当前GPT分析中的64×8区别在于：TP1时Serving将组B改成16以维持owner容量128，而不是保留B64并把每rank容量扩大4倍。Prefill实际不足上限时仍按动态轴组织。

## 6. 编译、Tensor Shape、权重和通信

### 6.1 编译入口与设备世界

S-new `model/common/executor/utils.py:30–72`：`device_ids`进入 `RunConfig.distributed_config=DistributedConfig(device_ids=...,num_sub_workers=0,aicpu_thread_num=4,runtime='tensormap_and_ringbuffer')`。这里没有另一个TP/DP/EP字段替代Lib的shape参数。

S-new `model/common/compiler/compiler.py:95–131`：`KernelCompiler.compile`保留run config，以 `codegen_only=True`调用 `jit_fn.compile`；校验返回 `DistributedCompiledProgram`。S-new `npu_executor.py:440–465`编译Prefill与Decode，推测分支使用 `decode_fwd_dspark.l3_decode_fwd_dspark`。

S-new `npu_runner.py:2781–2820`将这些compiled callables交给一个持久 `DistributedWorker(...,persistent=True,reset_persistent_windows=False)`。**本次缺少编译产物的device_ids、comm-domain scope和rank映射快照**，不能根据参考代码证明某种HCCL/NIC/物理链路已经实际初始化。

### 6.2 Shape冻结

L-new `decode_fwd.py:1312–1351`分配：

- Attention信号窗口 `[TP_SIZE,1]`，条件值 `[1,1]`。
- MoE元数据窗口 `[N_RANKS,N_LOCAL]`，条件值 `[16,16]`。
- MoE接收payload `[N_LOCAL*RECV_MAX,D]`，条件值 `[32768,4096]` INT8。
- Routed输出 `[N_ROUTES,D]`，N_ROUTES=128×6=768，条件值 `[768,4096]` BF16。
- LM Head信号窗口 `[LM_HEAD_TP_SIZE,1]`，默认条件值 `[4,1]`。

L-new `decode_fwd_dspark.py:63,91,111–120`直接复用decode模块的EP、Attention TP、Head TP与prepare模块的B/localB，不再另外创造一套并行参数。其`:918–919`计算 `tp_rank=rank%TP_SIZE`、`group_base=rank-tp_rank`。

以上数值仅对已声明的TP1/EP16/256专家/owner容量128参考分支成立；Trace没有这些Tensor的Shape记录，所以不是本次设备Shape取证结果。

### 6.3 权重分片（不能把所有Attention参数都称为TP均分）

S-new `npu_runner.py:1812–1824`将 `layout.ranks`、`layout.tp_size`、checkpoint专家数传入 `load_stacked_layer_weights`。`weight_loader.py:193–204`同时指定普通权重policy和expert policy。

| 对象 | 源码依据 | 条件结果 |
|---|---|---|
| 多数公共权重 | `model/deepseek_dspark/weight_spec.py:165–202`；`_replicate` | 在world各Rank复制；不是所有Q/K/V投影都按TP切成1/TP |
| O投影 `wo_a/wo_b` | 同文件`:172–176,204–230`；`local_groups=8//tp_size`，rank%tp_size选择 | TP1每rank拿8组；TP4每rank拿2组，DP组之间重复 |
| Routed Expert | 同文件`:284–286`→`model/deepseek/weight_loader.py:500–514`；`local_count=n_routed_experts//ranks` |256专家/16rank时，Rank r拿 `[16r,16r+15]` |
| LM Head | `npu_runner.py:1792–1807`；`load_packed_global_weights(ranks=layout.lm_head_tp_size)` |默认HeadTP4时词表按4分片；物理world仍16，其余按Head组组织 |

本次checkpoint专家数、权重bankshape和设备分片hash均未采集，不能把默认256/每rank16宣布为本次权重文件已验实。

### 6.4 通信域与实际peer

Lib层表达的是相同world中的不同通信集合，不能把DP×EP再相乘：

- **Attention/CP集合**：L-new `prefill_fwd.py:418–419`、`decode_fwd_dspark.py:918–919`使用 `rank//TP_SIZE*TP_SIZE`和`rank%TP_SIZE`划组。TP1条件下每组仅自己；TP4条件下连续4rank为一组。
- **MoE集合**：L-new `moe.py:95,244–264,294–353`在N_RANKS范围内交换metadata/payload；`peer=dst`，专家编号由 `dst*N_LOCAL+loc_e`定位；使用window/remote_store/notify，不是额外申请16份Attention组。
- **LM Head集合**：L-new `prefill_fwd.py:1168`使用 `rank//LM_HEAD_TP_SIZE*LM_HEAD_TP_SIZE`划Head组；可以与Attention组不同。
- **运行时通信初始化**：设备列表及编译后的分布式程序进入上述DistributedWorker。没有本次PyPTO/Runtime revision、编译后domain metadata或启动日志，无法继续声称已确认本次comm-domain物理成员、设备顺序及通信后端实现。

`_jit_l3_decode_csa_20260903_010617/distributed_meta.json`是另一份独立CSA算子编译产物，参数首维为2，不是本次16执行端整网Trace的编译旁证；未用于证明本次通信域。

## 7. Prefill / Decode 是否同一配置

**S-new普通mixed Serving路径中相同**：二者在同一 `_dspark_import_context`中导入，使用同一个layout、设备列表、EP world和持久DistributedWorker；区别是token组织及计算分支，不是播放进入Decode就自动改TP/DP。

证据：`npu_executor.py:565–594`同context导入；`:440–465`从同一modules集合编译；`:505–540`封装同一compiled对象；`npu_runner.py:2781–2820`共用Worker。L-new Prefill/Decode的Attention TP来自同一个`--tp`；MoE world来自同一个`--ep`。

**例外**：S-new已有PD分离部署支持；`pypto_serving/pd/integration.py:198–215`可为不同执行role构造独立executor。不能把“mixed实例内部一致”扩大成所有Prefill服务和Decode服务永远同拓扑。本次Trace上下文和进程结构与mixed一致，但没有本次PD配置清单。

本次直接观察只证明Prefill/Decode事件都发生于同一个上层Serving Worker记录，不能仅凭此读取每个Kernel的编译TP/EP。已核查源码路径下保持相同是**条件确认**，而非同次二进制参数反解。

## 8. 版本排除与可达到的结论

### 可排除：未经修改的父仓库锁定 S-old 标准路径

S-old `npu_runner.py:80–81,685–704`固定AttentionTP4，ranks16时只能产生partitions4；`npu_executor.py:534–545`把该值传入Kernel import。其Prefill trace分组数组也是按layout.partitions生成。

因此，在源码不修改、事件字段语义不修改、layout无外部patch的前提下，**S-old标准路径不能生成长度16的requests_per_group**。这比只看文件名更强，但仍不能据此唯一定位本次实际新commit或排除私有patch。

### 不能认定：L-copy 就是本次有效 config.py

1. S-new实际从PYPTO_LIB_ROOT或Serving相对Lib目录导入，没有指向`Data/DeepseekV4`的规则。
2. L-copy不含`decode_fwd_dspark.py`、prefill bootstrap相关完整路径，而Trace包含one-L2 decode及bootstrap事件；因此该目录不能作为所核查Serving实现的完整直接运行源码树。
3. L-copy的静态EP16、`MOE_TOKENS=DECODE_TOKENS*DP//EP`、固定state池值，与配套L-new的EP8默认、按TP计算MoE容量、按request计算state池等明显不同。
4. **这不能单独证明其中某一份config.py从未在采集时使用**：部署可能是混合版本或单文件patch。缺少实际`config.__file__`、源码SHA和环境快照，无法回答“本次到底加载哪份config.py”。

### 不借助文件名的条件推导

若本次沿S-new相同的成员约定运行，16worker对应layout.ranks16；Prefill数组长度等于layout.partitions16；代码约束 `partitions=ranks/tp_size`，则 **Attention TP=1、内部DP=16、EP=16**。这依赖已经说明的版本/语义假设；LM Head TP仍不可由该关系确定。

本次最严谨结论是：**TP1/DP16有源码机制与运行事件的交叉支持，强于文件名猜测；但真实argv、EP启动值、Head TP与源码版本仍未完成同次证据绑定。不能输出“已确认真实启动命令”。**

## 9. 将条件链路补成同次实证所需的最小材料

只需补本次run目录里的以下材料即可继续闭环，不要求重新设计页面：

1. server stdout/stderr或launch manifest中的完整argv、`PYPTO_LIB_ROOT`及其他`PYPTO_DSPARK_*`环境。
2. Serving、Lib、PyPTO、Runtime的commit与dirty diff；实际`config.__file__`及SHA256。
3. checkpoint `config.json`以及Executor初始化后的 `executor_kwargs`、`DSparkCacheLayout`序列化值。
4. Prefill/Decode/one-L2各compiled program的 `distributed_meta.json`、device_ids、Tensor Shape与comm-domain metadata/产物hash。

这些记录应关联同一个run_id/trace SHA。运行结束后导出的当前默认配置、部署示例或另一次算子profile不能替代。

## 10. 本轮验证及产物

- 原Trace重新解析；16170事件、16worker_id、3个长度16分组数组、23个one-L2 Decode等断言通过。
- 固定S-new原始Layout工厂在CPU隔离执行，TP1/2/4三个配置的分区数和容量断言通过；**不是Kernel编译/设备验证**。
- 25份固定revision源码文件留存并记录SHA256；未将临时main缓存当作本次运行版本。
- 没有修改提取器已有的TP/DP赋值、demo拓扑或已发布页面；后续应依据补齐证据再决定页面配置。

复现命令：`rtk proxy python3 /Users/yin/AI_Infra/layer_stack/scripts/audit-deepseek-config.py`。

固定远端入口：[S-new CLI](https://github.com/hw-native-sys/pypto-serving/blob/0764ed75a8e17d791204afaa89fe9b0cd89c0e4b/pypto_serving/cli/main.py#L322)、[S-new覆盖入口](https://github.com/hw-native-sys/pypto-serving/blob/0764ed75a8e17d791204afaa89fe9b0cd89c0e4b/pypto_serving/model/deepseek_dspark/npu_executor.py#L144)、[S-old Layout](https://github.com/hw-native-sys/pypto-serving/blob/9e16e45098cc324e9aa48f904906ca5fcc58b810/pypto_serving/model/deepseek_dspark/npu_runner.py#L685)、[L-new Head参数解析](https://github.com/hw-native-sys/pypto-lib/blob/182990263ee87ef29c835ead20a716e3f4aa3d19/models/deepseek_v4_flash_dspark/lm_head.py#L49)。
