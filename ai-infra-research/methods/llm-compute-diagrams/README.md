# 大模型计算图解

把模型与计算机制组织成逐步可理解的交互图解。适合解释训练、推理、并行通信和编译关系，让读者操作并理解结构。

## 效果示例

![渐进式计算图解示例：从 Dense FFN 到 MoE，联动查看计算与张量关系。](assets/readme-example.png)


## 适合用来做什么

- 解释 Transformer、Dense / MoE 或推理机制
- 梳理并行通信与编译流程
- 交付可挂载的机制画布 Pattern，或制作可离线阅读的完整交互报告

## 快速开始

[下载 v1.3.1 六 Skill 组合包](https://github.com/yinyucheng0601/AI_Infra/raw/refs/tags/ai-infra-skills-v1.3.1/ai-infra-research/methods/ai-infra-investigation-workflow.zip)

用 `$llm-compute-diagrams` 组织模型、编译、并行与推理图解。配合总入口可读取 PyPTO 事件及固定 DeepSeek 证据，按采集覆盖解释 Host 路径和时间。

将完整目录按所用 coding agent 的 Skill 机制配置；也可以直接让 agent 读取 checkout 内的 `SKILL.md`。保留 references、assets 和 scripts 等资源，不要只复制入口文件。

在已有任务会话中提供资料位置与具体问题，然后使用下面的 prompt。将方括号替换成你的任务。

```text
使用 llm-compute-diagrams 解释 [计算机制]。
依据 [源码 / 配置 / 资料]，组织从整体到局部的交互图解。
复用正式图元，关联来源，保留关键 shape 与关系。
交付 [主体画布 Pattern / 完整交互报告]。
```

## 输入与交付

| 项目 | 内容 |
| --- | --- |
| 输入 | 具体认知问题、可核查的模型源码/配置/论文或数据。 |
| 主体画布 Pattern | 画布、输入与挂载方式、必要交互、可运行示例和验收记录。 |
| 完整交互报告 | 跨步骤讲解、报告导航和总览，交付经校验的离线 HTML。 |

## 使用示例

解释 Dense FFN 与 MoE 时，用连续案例展示输入、路由、专家与合并关系，最后汇合完整图。讲解页可以逐步展开；若目标是定位某段源码的映射差异，应转入调查 workflow，而不是默认生成课程。

[查看渐进图解示例](assets/reference-guide.html)

## 能力边界

具体源码的索引与布局核查使用算子映射调查；需要完整证据工作台时使用总 workflow。

## 验证与反馈

目前的格式、引用、包完整性与页面脚本检查，不等于真实任务下的收益验证。反馈时请附任务、使用版本、输入类型、卡住的步骤和期望结果；公开反馈前去除私有代码、路径与数据。

## 相关入口

- [总 workflow](../ai-infra-visualization/README.md)
- [完整执行指令](SKILL.md)
- [仓库与维护关系](../README.md)

README 面向使用者，SKILL.md 面向执行任务的 agent。下载包是当前构建快照，不会自动更新。
