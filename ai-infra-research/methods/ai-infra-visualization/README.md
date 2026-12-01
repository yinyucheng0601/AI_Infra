# AI Infra 可视化交付

用 `$ai-infra-visualization` 从源码、配置、Trace 或现有 Demo 生成可追溯的架构图、机制图解、实验对照或调查页面。


## 适合用来做什么

- 模型或计算关系难以用文字讲清
- 需要核对索引、布局、编译或部署关系
- 已有运行数据，需要联动查看事件与来源

## 快速开始

完整 workflow 包含六个同级 Skill 目录，分别提供总入口、两个领域能力、计算图元、呈现设计与 Systems UI。

[当前六 Skill 组合包](../ai-infra-visualization-workflow.zip) · [历史 v1.3.1](https://github.com/yinyucheng0601/AI_Infra/raw/refs/tags/ai-infra-skills-v1.3.1/ai-infra-research/methods/ai-infra-investigation-workflow.zip)

从 `$ai-infra-visualization` 发起任务，提供源码、配置或 Trace。内置工具支持固定 Unpack 源码投影、DeepSeek 原始 Trace 复核、PyPTO 事件规范化与证据图校验。根据任务直接答复或交给呈现与界面阶段。

将完整目录按所用 coding agent 的 Skill 机制配置；也可以直接让 agent 读取 checkout 内的 `SKILL.md`。保留 references、assets 和 scripts 等资源，不要只复制入口文件。

在已有任务会话中提供资料位置与具体问题，然后使用下面的 prompt。将方括号替换成你的任务。

```text
用计算可视化 Skill，把 [模型源码路径] 画成架构图。
按现行工作流核对配置、匹配实际模板，并从成品入口完成代表任务验收。
```

## 输入与交付

| 项目 | 内容 |
| --- | --- |
| 输入 | 代码仓库、配置或 trace，以及你想理解或核对的问题。 |
| 交付 | 直接答复、结构呈现／对照或交互调查，附适用的来源、证据边界和验证记录。 |

## 工作方式

| 阶段 | 交接结果 |
| --- | --- |
| 1. 明确输入与交付目标 | 成品类别、真实输入、代表任务和通过条件 |
| 2. 核对表达依据 | 按领域路由查源码、配置或 Trace，记录对象、关系、版本和未知项 |
| 3. 锁定规格与选型 | 定义呈现契约，打开候选实例验证关系与操作，依次判断绑定资产、扩展模板变体或新建 Pattern |
| 4. 实现可运行成品 | 接入模板、当前数据、正式图元和证据，先走通代表任务 |
| 5. 对照成品并验收 | 同尺寸对照参考，从交付入口操作并记录通过、失败和未验证项 |

模板约定可替换的数据、必须保留的关系与操作，以及实际入口和验收方法。可从 [Pattern 路由](references/pattern-routing.md) 找到资产，再用[呈现契约](references/presentation-semantics.md)锁定读图目标。技术问答可在核对依据后直接答复。

## Qwen3-14B 架构图

输入是 `modeling_qwen3.py`，同目录配置确认了 40 层 CausalLM 主干。现有模板覆盖整网、选层、子层展开和源码 Inspector，因此直接绑定 Qwen 数据与本地源码，沿用 DeepSeek V4.1 和 OpenPanGu V2 的运行入口。

从总览沿 Token IDs 到 Logits，选 L24，展开 Attention 和 SwiGLU，检查 K RMSNorm 的源码，再关闭 Inspector 回到同一层和视角。Chrome 桌面走通代表路径，窄屏检查 L39 的源码面板，40 层的三个档位通过投影校验。

[打开 Qwen3-14B 架构图](../../patterns/model-architecture-qwen3-14b/architecture.html) · [查看模型架构卡片](../../patterns.html?q=Qwen3-14B) · [模板契约](../../patterns/model-architecture-v41/template.md) · [交付与验收](../../patterns/model-architecture-qwen3-14b/model_architecture_validation.md)

## 一个实际例子：LogSumExp Case05

开发者要核查非末轴归约的输入与搬运关系。agent 先固定源码版本，再区分数学归约集合、源码请求槽和参与计算范围，生成可选择的矩阵与布局视图。用户选择一个输出或搬运组，打开对应源码，填写问题并复制证据，回到原会话继续核查 API。

[打开归约访存检查样例](../../patterns/reduction-memory-inspector/index.html)

这个样例固定于 Case05，没有运行 NPU。它证明了一条可操作的调查链，不证明所有算子都已有适配，也不把额外请求直接判定为错误。

## 运行证据示例

![Swimlane View 使用共享时间轴查看多核任务、执行区间和依赖关系。](assets/readme-example.png)

## 能力边界

这是 workflow 调度入口，不是自动诊断引擎。不同框架与 API 仍需要领域适配。完整包包含六个 Skill。总入口独立包提供工作流与工程工具；配套领域、呈现与资产能力见组合包。[安装后首次任务](references/first-task.md)提供调用方式。

没有 trace 时不画实测时长，没有 API 依据时保留未知；源码模型、CPU 数值检查、真实渲染与设备运行分别报告。全流程是任务路由范围，不表示已具备所有框架的自动解析器。

## 验证与反馈

按每个成品记录源码或 Trace 证据、脚本与渲染检查、真实界面操作及设备验证。反馈时附任务、输入类型、使用版本、卡住的步骤和期望结果。

## 相关入口

- [完整执行指令](SKILL.md)
- [仓库与维护关系](../README.md)

README 面向使用者，SKILL.md 面向执行任务的 agent。下载包是当前构建快照，不会自动更新。
