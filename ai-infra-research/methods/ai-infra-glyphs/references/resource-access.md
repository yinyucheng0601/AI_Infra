# 资源入口与来源

## 有 AI_Infra checkout

先确认当前 checkout 的 `ai-infra-research/reports/llm-compute/diagram-legend-library/` 可读，使用该目录的当前文件。下表路径均相对此目录。renderer、图例预览和索引来自同一版本。

| 用途 | 读取文件 |
|---|---|
| 选择条目和变体、视觉对照 | `index.html` |
| 查询 item、variant、renderer 与来源指纹 | `inventory.json` |
| 对象语义及已有构造规则 | `OBJECT-SYSTEM.md`，同时核对具体 variant 与实际 renderer |
| 追溯未登记的生成入口 | `build.cjs`、`system-catalog.cjs`及条目来源 |
| 共享 SVG 构造 | `visual-system.js` |
| 实色数据对象 | `tensor-role-glyph.js`、`filled-tensor-preview.html` |
| 层内计算与残差 | `op-icons.js`、`op-glyph.js` |

仓库根目录下运行 `rtk node ai-infra-research/reports/llm-compute/diagram-legend-library/validate.cjs` 核对图例。该检查覆盖范围以脚本输出为准，消费页面另行验证。

## 离线安装包

checkout 不可用时使用下面的随包链接，先核对[来源清单](../assets/source-manifest.json)内的文件、来源路径和 SHA-256。

- 选择与视觉核对使用[图例快照](../assets/legend-library.html)、[索引快照](../assets/inventory.json)及[对象规则](../assets/OBJECT-SYSTEM.md)。
- 共享构造使用 [visual-system.js](../assets/visual-system.js)。
- 具体 renderer 与预览从[接入说明](glyph-integration.md)打开，读取实际导出和参数后调用。

随包不包含正式库全部构建源。遇到未登记 renderer 的条目，检查图例快照中嵌入的 SVG 和随包现有实现；无法满足所需参数或行为时记录缺口。来源清单用于版本追溯，不提供自动加载能力。

## 更新快照

在仓库根目录运行 `rtk python3 ai-infra-research/scripts/package_investigation.py`。快照由正式源生成，不单独维护。更新后用 `rtk python3 ai-infra-research/scripts/validate_investigation.py` 检查来源、链接和包内一致性。

[正式库的仓库页面](https://github.com/yinyucheng0601/AI_Infra/tree/main/ai-infra-research/reports/llm-compute/diagram-legend-library)用于来源追溯。本地 checkout 可能包含尚未发布的版本，接入时以当前选定来源及其指纹为准。
