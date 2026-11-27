# Lingqu 视图的硬件来源与运行证据核查

日期：2026-11-25。范围：当前 inference-layer-stack.html 的 Lingqu 面板、共享硬件 renderer、来源记录、本次 Serving Trace，以及公开厂商资料。只做调查，没有修改页面。

**结论：当前图是复用本地 Pattern 的配置化硬件架构示意，包含有公开架构依据的概念和人为配置的部署/接线假设；不是本次设备拓扑自动采集，也不是官方某一具体机型接线图的逐项复刻。当前连线高亮是选中槽位的关联边，不是实测通信数据流，也没有完成端到端可达路径验证。**

## 1. 可追踪的来源链

```text
本地 hpc-topology-viewer / lingqu-tour / lingqu-rank-map 预览快照
  → training-graph/deployment-pattern/lingqu-physical.js
  → hardware-system.js 组合、选择适配
  → sync-hardware-glyphs.cjs 打包
  → layer_stack/lingqu-hardware.js / CSS / manifest
  → inference-layer-stack.html 内嵌副本
  → renderLingquPanel() 配置 2 个八槽模板并叠加派发状态
```

以下路径前缀统一为 `/Users/yin/AI_Infra/`：

| 内容 | 文件与行号 | 实际说明 |
|---|---|---|
| 原始renderer来源 | `ai-infra-research/patterns/training-graph/deployment-pattern/provenance.json:2–5,32–44` | 指向本地预览快照及SHA；明确配置映射，不是driver发现，也不是实测traffic |
| 硬件图标来源 | 同目录 `user-icons/provenance.json` | CPU/NPU/DPU/NIC/SW均为user supplied SVG；说明图形资产来源，不证明设备型号或内部连线 |
| 原始架构假设 | 同目录 `lingqu-physical.js:7–11` | `PHYS={board:8,pod:64,group:128,sp:1024}`；`board=floor(rank/8)`、`slot=rank%8` |
| 组合与高亮 | 同目录 `hardware-system.js:23–32` | 构造board模板；按focusSlot选择CPU/NIC及关联边，无采集拓扑输入 |
| 构建链路 | `layer_stack/scripts/sync-hardware-glyphs.cjs:3–26` | 合并固定JS/CSS、计算SHA并内嵌；只是来源一致性，不是物理正确性验证 |
| 当前部署适配 | `layer_stack/inference-layer-stack.html:2466–2502` | DeepSeek固定2板；槽位/Rank标签按编号生成；派发dot与层序进度另叠加 |

`HARDWARE-SYSTEM.md:3`的authoritative source表示**本项目共享图元的权威代码入口**，不能解释为华为官方硬件架构认证。该文档`:10,16`也明确：选中关系不证明实测路径，宿主不能把template placement解释成measured deployment。

原renderer注释提及“直播”“POD形态图”，但provenance没有附可逐条核对的官方文档版本、页码、图号或直播时间戳。现在检索到的资料只能独立佐证部分概念，不能倒推原作者当时使用了哪份原始资料。

## 2. 官方资料能支持到哪一层

核查两份不同层级资料，不能混成同一个设备实物：

1. 昇腾CANN发布的[《CANN NEXT系列干货：面向950的架构详解》](https://cann.csdn.net/69d8a96e54b52172bc684f2e.html)：其“支持多种硬件拓扑”分别列出POD、AI server、标卡形态；POD/AI server有8设备Full Mesh及相应UB接口架构描述。**支持该类950参考架构，不证明本次Trace的机型、布线或Rank落点。**
2. 华为云[《Atlas 950 SuperPoD的组网拓扑》](https://support.huaweicloud.com/resmgmt-modelarts/resmgmt-a5_0003.html)，页面更新2026-11-11：给出1024模组、16计算柜、8超平面的具体组网示例及PIC端口连接规则。该例每平面连接两台灵衢互联设备；图中实现则硬编码每平面4个SW2，两者不可直接当作同一款型/版本。

**有Full Mesh/Clos概念依据，不等于当前整图的每条线有依据；有官方组网示例，也不等于本次实际安装符合该示例。**尤其“板”“server/OS节点”“计算柜”“NPU模组”“芯片/Die”是不同对象，当前模板统一叫板，未绑定实物粒度。

## 3. 16 Rank 的8+8分组是否真实

**目前没有真实部署证据。这个分组来自前端规则。**

- `inference-layer-stack.html:2470`：`const boards=isQwen()?1:2`，DeepSeek固定为2。
- `:2473`：`floor(selectedRank/8)`选板，`selectedRank%8`选槽。
- `lingqu-physical.js:7–11,155,216–218`：每板8槽，`base=boardIndex*8`，Rank=base+slot。
- 原Pattern的 `provenance.json:13–14`只定义了原始八Rank案例映射，未提供本次16Rank物理清单。推理适配把它扩为两板。

本次Trace确认worker_id 0–15；没有device_id/host_id/board_id或Rank→device表。无法排除“单台设备箱暴露16逻辑执行端”“两台八设备服务器”“其他设备/Die组织”等情况，也无法确认编号0–7一定共板。

前端的“2板×8NPU·每NPU1Rank”是**配置陈述，不是本次采集结论**。当前模型选择器亦未绑定设备硬件型号，不能从DeepSeek模型名决定用950拓扑。

## 4. NPU Mesh 是否真实直连

**在模板中是两两直连假设；在本次设备上未验证。**

`lingqu-physical.js:216–225`遍历8个槽位的所有i<j组合，生成28条无向`b-mesh`边；不查询驱动、链路状态或配置文件。`hardware-system.js:11`另画“Full Mesh · 7×4”聚合区。

公开950架构资料为某些形态的Full Mesh提供概念依据。但当前图不知道本次设备是何型号、端口是否启用、链路是否降级或中断，不能将28条绘制边称为本次已经实测的直连边。图中也没有链路ID、端口号、健康状态或速率字段。

## 5. P1–P8、L1/L2 Clos 端口映射

**P1–P8在当前实现中是平面编号，不是本次采集到的物理端口号。具体端口映射没有接入。**

代码：

- `lingqu-physical.js:204–205`循环生成8个L1节点，标签P1–P8。
- `:228–231`将每个NPU槽位连到全部8个L1平面，产生64条`b-fan`边。
- `:234–243`每平面固定4个SW2并生成32条L1→L2线。
- `:246–260`又构造两组框内交换板、每组两颗SW，端点统一称“框内其他板”，没有目标设备身份。
- `hardware-system.js:7–18`将它们组合成Host/Compute/Switch/Expansion/Board-to-Board层级。

缺失的不是文字说明，而是实物端口表：设备序列号/地址、plane ID、PIC/port ID、远端端口、线缆、交换设备型号、链路状态，以及这些字段的版本与采集时间。

当前两个board子图还各自重复绘制完整L1/L2上下文，**没有把共享交换设备合并成具有全局ID的同一节点**。不能按两张子图的线条视觉位置拼出跨板端到端路径。

## 6. Rank0 → Rank8–15 实际经过什么硬件

**目前无法确认；当前页面没有求解这条实际硬件路径。**

确认路径至少需要：

```text
Rank → 进程/逻辑设备 → 物理NPU/Die → Host/板/槽
     → 本次通信使用的transport与endpoint
     → 端口/交换设备/链路/路由
     → 目标NPU → 目标Rank
```

现有Trace没有src_rank/dst_rank、link_id、NIC、端口、字节数、带宽、物理设备ID或路由信息。只记录某个worker的派发，不能确定它给谁发送了什么。

`renderLingquPanel()`只是并排放置两个独立board SVG；没有Rank0到第二个SVG的全局路由对象，也没有在多个平面/交换机之间选择实际路径的算法。

若真实部署确是两组八设备且通过UB交换结构互联，可以建立“NPU→UB fabric→目标NPU”的**候选抽象**；究竟经过哪一级交换、是否使用RoCE/UBoE、是否跨Host，必须由实物和运行证据确定。不能自动断言经过CPU、NIC、DPU或图中任意P平面；CPU参与启动/调度也不意味着数据payload经CPU中转。

## 7. 当前高亮表示什么

| 当前视觉 | 实际计算方式 | 能说明什么 | 不能说明什么 |
|---|---|---|---|
| Mesh、fan、H2D、NIC连线变亮 | `hardware-system.js:32`解析每条线的`data-n/data-m`，只判断是否含focusSlot | 被选槽位的模板邻接/关联关系 | 不证明路径真实可达、不是选定通信peer，也不是观测流量 |
| CPU/NIC变亮 | `hardware-system.js:31`；CPU=floor(slot/4)，NIC=floor(slot/2) | 人工模板中的槽位归属 | 不是Host线程/PCIe亲和性或NIC实际使用记录 |
| NPU派发dot | `inference-layer-stack.html:2491–2494`按stage时间区间筛选`dsProfile.workers[id].dispatches` | 指定逻辑worker在该阶段有派发 | 不是该NPU端口收发；物理位置映射本身仍是假设 |
| L层号和进度条 | `:2495–2499`，所有槽位使用相同全局`selected`层游标 | 模型播放进度 | 不是逐NPU逐层实测时间/利用率 |
| 铜质路径效果 | `ep-copper.js:1–24`；复制已有line/path并改材质 | 选中关系的视觉材质 | 不增加路由、端口或流量证据；当前Lingqu board路径本身不调用applyCopper |

尤其：点击Rank0时会同时点亮它与7个同板槽位的Mesh边、8个平面上联以及关联Host/NIC边。这是**关联边集合**，不是“Rank0的一次消息经过了所有这些硬件”。连可达路径也需要确定目标端、真实连接图和路径连续性验证后才能称呼。

## 8. 核查与后续处理建议

本轮直接执行原renderer（无浏览器改动）：board0生成Rank0–7，board1生成Rank8–15；每个模板28条Mesh、64条NPU→plane、32条L1→L2边，`b-flow`容器为空。共享bundle的 `--check`通过，证明当前页面确实内嵌该源码；不证明拓扑真实性。

建议后续按三类数据隔离：

1. **架构参考**：注明明确产品/形态/文档版本，仅画可核对的结构。
2. **部署映射**：导入真实Rank→device→Host/板/槽位；未提供时不默认把16执行端等同两板。
3. **通信观测**：有src/dst/时间/字节/链路证据才播放数据流；只有选择关系时保留关联高亮，避免表达成真实路径。

当前不应把此图称为“本次设备物理拓扑”或“实测通信路径”。本轮只记录调查结论，未擅自更换用户要求复用的图元、布局或发布页面。
