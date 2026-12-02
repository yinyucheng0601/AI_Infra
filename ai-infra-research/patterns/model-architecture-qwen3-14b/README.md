# Qwen3-14B 模型架构 Pattern

打开[整网架构图](architecture.html)。该入口支持离线使用，复用 DeepSeek V4.1 / OpenPanGu 的画布、层导航和源码 Inspector。

[原有证据视图](index.html)提供单层结构、动态 Paged Attention 示例与 TP=1 采集调用入口。

model_architecture.json 是事实层；model_architecture_graph.json 保存层级；adapter.js 负责投影布局，preview.js 复用已有查看器交互。sources/ 保存配置及逐行可查看的源码。vendor/ 为已确认图元和主题依赖。

已按用户确认收录至 Library 的「大模型架构图」卡片，与 DeepSeek 和 OpenPanGu 共用入口组。

## 复跑

在本目录运行 `rtk python3 build-offline.py` 生成离线包，加 `--check` 核对包与输入一致。按[共享模板](../model-architecture-v41/template.md)运行本机 Chrome 回归。见[交付计划](visualization-plan.md)和[源码验证记录](model_architecture_validation.md)。
