# Atlas 950 部件定位

同一部件 ID 可打开 SVG Anatomy 的相应步骤，或 3D Explorer 的相应视图。绑定只负责入口定位。Anatomy 使用原来的播放、拖动、选步和重置。Explorer 使用原来的 Inner、面包屑和相机操作。

| 部件 ID | Anatomy 步骤 | Explorer 路径 |
| --- | --- | --- |
| `compute-cabinet` | 计算机柜 | 计算机柜 |
| `compute-drawer` | 拉出抽屉 | 计算机柜 → 计算节点 |
| `950dt-package` | 950 封装 | 计算机柜 → 计算节点 → Inner → 950DT 封装 |

例如从 [机柜入口](./index.html?part=compute-cabinet) 看 Anatomy，或从 [950DT 封装入口](./explorer.html?part=950dt-package) 进入 Explorer。提供有效 `part` 时，Anatomy 停在对应步骤。缺失或未知 ID 时，两边沿用各自的默认行为。两套视图保留自己的内部状态和部件表，URL 仅定义初始位置。

## 规格与几何来源

- 华为 MWC 2026 发布资料列出单计算机柜 64 个 NPU。2026 WAIC 发布资料确认 1,024 卡真机集群。两条规格用于核实单柜与集群对象的尺度语义，页面入口仍聚焦代表性部件。 [MWC 发布资料](https://www.huawei.com/en/news/2026/3/mwc-superpod-ai) · [WAIC 真机发布](https://www.huawei.com/cn/news/2026/7/atlas-950-superpod)
- 华为 HUAWEI CONNECT 2025 发布资料以昇腾 950DT 说明 Atlas 950 产品组成，并列出最多 8,192 个芯片的规格。以该来源核对第二个部件锚点的型号与所属产品。 [HUAWEI CONNECT 发布资料](https://www.huawei.com/en/news/2025/9/hc-xu-keynote-speech)
- 几何沿用 [Anatomy 原始说明](../atlas-950-anatomy.md) 与 [Explorer 原始说明](../atlas-950-explorer.md) 的来源边界。公开规格支持部件身份和产品组成。尺寸、封装布局、机柜内位置、具体插槽数和部署数量没有绑定到页面模型。

## 验收

1. 在两个正式入口分别打开 `compute-cabinet` 和 `950dt-package`，核对对应步骤或视图和上级路径。补查 `compute-drawer`、无查询和未知值。
2. Anatomy 从封装切回计算机柜，观察选步和进度同步，重置回机柜群。Explorer 从封装通过 Inner 返回机柜。
3. 修改绑定后重建 Anatomy，并运行 `rtk node ai-infra-research/patterns/atlas-950-components/sync-explorer-binding.mjs` 同步 Explorer。相同命令加 `--check` 核查 Explorer 自包含版本。
