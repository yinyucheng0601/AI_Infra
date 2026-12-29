# Atlas 950 Explorer V2 · 第一轮依据

## 整机与芯片

| 资料 | 核对位置 | 数据范围 |
|---|---|---|
| [Atlas 950 SuperPoD 液冷超节点](https://www.hiascend.com/hardware/cluster) | 技术规格，形态、NPU、CPU、片上内存、互联、结构尺寸 | 16 个计算柜与 4 个灵衢互联柜，均为 44 OU、2250 × 600 × 1400 mm。最高 1024 颗 950DT，单颗 96 GB、最高 4 TB/s。单计算柜总互联带宽上限为 64 × 1.68 TB/s 双向。 |
| [华为云 A5 组网](https://support.huaweicloud.com/resmgmt-modelarts/resmgmt-a5_0003.html) | A5 超节点设备介绍、图 1–3、表 1、表 2、业务面网络 | 64 颗 NPU / 计算柜，8 个计算节点 / 柜。1024 卡示例为 16 个计算柜与 2 个互联柜。单柜独立部署无需接入 L2。 |
| [昇腾 950 NPU 架构白皮书](https://public-download.obs.cn-east-2.myhuaweicloud.com/ascend/%E6%98%87%E8%85%BE950%20NPU%E6%9E%B6%E6%9E%84%E7%99%BD%E7%9A%AE%E4%B9%A6.pdf#page=12) | 第 3 章、图 3-1、表 3-1 | 950DT 的 2 个 AI Die、2 个 IO Die 和 4 个高速片上内存模块。芯片最高 144 GB，整机表选用 96 GB 档。白皮书支持核数档位，不指定当前模型的具体档位。 |
| [Ascend Lab 3D 9fe3342](https://github.com/mengchengTang/ascend-lab-3d/blob/9fe3342755128ae4c2351a6e6c3294702347fe39/index.html#L12794) | 用户提供的 Ascend-Lab-3D-Data-and-Model-Sources.md 第 02、03、04、09 节 | 950-256 的 4 + 1、每柜 8 片、每片 8 颗、4 台逻辑 L2。用于配置推演。 |

## 可复算的数量

- 按整机表的单颗容量计算，64 × 96 GB = 6144 GB。使用十进制 GB，只统计 NPU 片上内存。
- 按华为云 A5 示例平均分配，64 ÷ 8 = 8 颗 / 计算节点。物理刀片与计算节点的对应关系单列为建模假设。
- 华为云多柜总线面每柜有 4 × 32 = 128 个 800G 上联端口，4 × 2 = 8 个平面。16 柜有 2048 个上联端口，对应 8 × 2 台 L2，每台 128 口。参数面 RoCE 另计。
- 256 卡参考配置的上联数按 4 × 128 = 512 计算，容量等于 4 × 128 口。容量相等只能检验端口总数，逐口配对和故障保护需另行验证。
- 16 + 4 产品页未列出逐口上联数量。界面保留“未列出”，不套用云端表格。

字段和计算见 [specifications.mjs](../src/data/specifications.mjs)。后续更新产品参数时，需一并复核来源、适用配置与测试。


## 计算柜和封装复核

- [《Atlas 950 SuperPoD 超节点技术白皮书》01 版，第三方转载](https://www.scribd.com/document/1094064499/Atlas-950-SuperPoD-%E8%B6%85%E8%8A%82%E7%82%B9-%E6%8A%80%E6%9C%AF%E7%99%BD%E7%9A%AE%E4%B9%A6-1-pdf)。表 4-6 给出前插槽位，第 4.4 节给出电源框和模块数量，表 7-12 与 8-8 给出 CPU 和 NPU 刀片尺寸，第 8 章说明双芯冷板。表 10-3 与 10-8 用于核对 L1 对接数量和外廓。
- [华为 WAIC 展示](https://www.huawei.com/cn/news/2026/7/atlas-950-superpod)和[机背实拍报道](https://finance.sina.com.cn/stock/t/2026-07-21/doc-iniiqkny9247346.shtml)用于辨识总体轮廓、光模块与束线形态。设备数量优先采用技术文档。
- [昇腾 950 NPU 架构白皮书图 3-1](https://public-download.obs.cn-east-2.myhuaweicloud.com/ascend/%E6%98%87%E8%85%BE950%20NPU%E6%9E%B6%E6%9E%84%E7%99%BD%E7%9A%AE%E4%B9%A6.pdf#page=12)与[华为 HiZQ 2.0 发布说明](https://www.huawei.com/cn/news/2025/9/hc-xu-keynote-speech)用于核对 950DT 组成与内存名称。外框、焊盘、焊球和堆叠几何仍缺少同型号实测资料。
