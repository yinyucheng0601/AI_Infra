# CP-01 · ai-infra-visualization Skill 复跑

## 本次重跑规格

| 主图对象或关系 | 正式入口与处理 |
| --- | --- |
| `pre`、`scale0..3`、`x0..3`、`out`、`post`、`comb` | 抽象 Tensor / Tile 值用 `system-value/tensor`，直接调用正式 `PtoTensorRoleGlyph.render`。形状进入 metadata，原节点 ID、位置、尺寸、连接端口与选择保留。保持正式 SVG 的原始比例。 |
| 算子与 scope | 保留冻结宿主的绘制入口，未认证为现行正式图元。本轮修正 Tensor，不涉及算子与 scope 的视觉迁移。 |
| `allocation.*` | 保留宿主的 UB 分配节点。它是分配身份，不能按 Tensor 或单个 MemRef 替代。 |
| 数据边、值到 UB 的绑定边 | 保留原边 renderer、端口与语义。正式库的绑定条目只作为语义参照。 |

Tensor 常态按宿主现有角色色传入正式 renderer。选中采用白色填充、深色文字，无选中描边及光圈。Chrome 在深链接检查四路 Tensor 的真实 SVG，并重跑两个方案、证据抽屉和返回基线。

## 本次验收结果

- **Tensor 通过。** Chrome 1440×900 验证 12 个 Tensor / Tile 节点均输出正式 SVG、正确对象 ID、75% 角色色底板、12px 单元和深色标签。点击 `scale0` 后确认白色实心选中，计算样式无描边和阴影。正式 renderer 指纹为 `73d02cbe3ff79e664e3ca75310a994800e6d4cf5b99e0561b343f49da565b3c4`。
- **原代表操作通过。** Pass 36 深链接、`allocation.74304` 四路绑定、Issue 证据入口、两种方案结果及重新打开基线均通过。Pass 37 仍显示缺少案例快照且不可切换。浏览器未捕获脚本异常。
- **复跑。** 用 `rtk python3 -B outputs/pass-error-cases-skill-rerun/build.py` 重建副本。构建从已锁定指纹的正式 Pattern 派生，目标文件为本目录 `index.html`。

## 输入与规格

- 类型为既有交互调查 Demo 的独立副本。以用户指定的 [CP-01 深链接](../../ai-infra-research/patterns/pass-error-cases/index.html#case=CP-01&state=before&pass=36&node=allocation.74304) 为基线。
- 复用 catalog 的 `pass-error-cases` 实例以及 `compiler-diagnostic-proposal-comparison` 契约。实际 renderer、画布、参考 Pass 导航、方案控件和检查器均来自冻结的内联 HTML。原 SHA256 为 `088db958199061fe31781c68a5c15905e1d88272a9e101399b5d8433466dcdf3`。
- 代表对象为 `allocation.74304` 和四路 scale，关系为现有图中的数据边与 UB 绑定边。沿用原快照内的图元几何、关系 renderer、选中和焦点样式。图元的当前正式库出处与规范符合性单独记录。
- 代表操作为深链接定位、使用原控件切换 Pass、打开证据、应用两种方案并回到融合基线。地址和正确性来自同一冻结快照的历史 Issue 记录。参考 Pass 切换应保留地址证据，首次改变地址的 Pass、live range 和设备复验均缺证据。

## 预期数据

| 状态 | 四路 UB 起始地址 | 报告结果 |
| --- | --- | --- |
| 融合基线 | 74304、74304、74304、74304 | FAIL |
| 拆分 mix_x scope | 32768、32832、32896、32960 | PASS |
| 仅分离 buffer | 512、576、640、704 | 仍 FAIL |

## 首次原样复制的复跑记录

- **宿主与入口通过。** 原 HTML 和副本 SHA256 一致。Chrome 在 1440×900 分别以本地文件打开两者，均定位到 Pass 36（AllocateMemoryAddr）和 `allocation.74304`。自动 Fit 后，目标节点的类别、视口位置及尺寸一致。两次操作均未捕获页面脚本异常。
- **证据回查通过。** 打开原「案例详情」，看到地址 74304、四路 `pre_0` 至 `pre_3`，展开「生命周期与来源」并核对 Issue #1723 链接。原绑定脚本独立核对了三组地址与报告结果。
- **方案操作通过。** 用原「处理告警」控件应用两种方案。「仅分离 buffer」显示四个独立地址且仍失败，「拆分 mix_x scope」显示 PASS 且出现拆分后的地址节点。重新载入深链接恢复融合基线。
- **Pass 切换受证据范围约束。** 两版的 Pass 37 都禁用并标明缺少案例快照，仍保留 Pass 36 与当前节点。未能验收逐 Pass 图或证据切换。
- **范围。** 本轮核对了原 renderer 的复用与代表交互。正式图元逐项重认证、全部主题与焦点状态、设备端正确性均未复验。
