---
name: operator-mapping-investigation
description: 核查算子源码中的多维索引、线性地址、分块、搬运后布局与计算集合，建立可独立验证的映射模型及源码证据。用于具体布局与边界假设调查；不负责页面样式，不从任意源码自动诊断瓶颈。
---

# 算子映射调查

读取[建模与验证流程](references/mapping-workflow.md)。从固定 revision 的 Host / Kernel 生效分支与当前配置出发，独立核对普通和边界对象。命中固定 Compact FP16 Unpack 时使用该参考的专用路径。

交付可独立验证的算子映射模型，记录稳定 ID、配置与成立条件、逻辑输入、实际搬运、目标槽、参与计算和写回，以及对应源码文件、行号、版本和未确认项。以代表对象和适用的边界案例验证映射。需要交互页面时，由总 Workflow 消费这份模型。在统一 workflow 或 checkout 中按同组 ai-infra-visualization 的 `references/task-contract.md` 交接；独立安装包内从本 Skill 的 `references/task-contract.md` 读取同版契约；仅需分析时在此交付。

为[总 Skill 的模板判断](../ai-infra-visualization/references/pattern-routing.md#模板查找与调用)交接可映射的对象、关系及配置边界，指出候选入口尚不能表达的关系。使用已有算子 Pattern 时，关联算子源码指纹、catalog 入口和已通过的交互用例。交互通过仅覆盖界面行为，映射正确性仍由独立索引模型与源码证据确认。

按[算子映射与缓冲区路由](../ai-infra-visualization/references/pattern-routing.md#算子映射与缓冲区)先区分索引拆分、广播、归约请求和归一化生命周期。已有 Pattern ID 时用解析器的 `--asset` 查确切入口，例如 `unpack-case3-inspector` 或 `scale-broadcast-inspector`。交接绑定用的修订、配置、对象 ID、对照输入和独立预期。用户要查的是分块缓冲时，给出真实步骤及区间，继续复用归一化模板的源码定位。

代表案例见[建模与验证流程](references/mapping-workflow.md#最小调用示例)中的 LogSumExp Case 5。资产 checkout 内的 `prototypes/logsumexp-case5/model.js` 是映射模型，`verify.cjs` 用于复核，`index.html` 是交互示例。
