# Callable 编译阶段与快照证据

用于进入 [CSA Pass Field](index.html) 的指定 callable 和 Pass，核查前后快照、编译对象变化、作用域和内存绑定。 [pass-evidence.json](pass-evidence.json) 由唯一源码的编译展示数据和原始 Pass dump 生成，包含两个已绑定到正式图的 callable。编译阶段使用顺序编号。

调用 `rtk node pass-binding.js <callable> <pass>`。输出含正式入口及其 hash 状态、来源 run、产物摘要、前后快照文件与摘要、当前对象和源码行。API 为 `bindPass(evidence,{callable,pass})`。编译 Pass 使用 1–51，P0 是首个变换的前置快照。ISA 是页面的独立结果阶段。绑定拒绝未收录 callable 和超出范围的 Pass。

| 实例 | 代表核查 |
| --- | --- |
| [qk_pv · P35](index.html#view=compile&callable=qk_pv&pass=35) | 对照 P34/P35 的 MemRef 和存储变化，沿 AIC/AIV 作用域核查受影响对象。 |
| [csa_merge_pack_publish · P35](index.html#view=compile&callable=csa_merge_pack_publish&pass=35) | 使用同一 Pass 入口与前后快照，查看 AIV 的归约、打包和发布对象，定位该 callable 的源码行。 |

新增 callable 先由唯一源码项目生成并接入其快照、图、证据、操作与选择器，再由收录构建生成 HTML 和 Pass 证据索引。历史的多 callable 审计提供候选发现和约束，正式模板只接入已打入产物的实例。源码变动和图的可见变化分别使用相应的证据。

验收运行来源项目的 `test:samples` 与 `test:callable`，再运行 `rtk node verify-binding.cjs`。从两条 P35 正式入口核查 callable、前后快照、对象、定位和返回。脚本覆盖、页面视觉和浏览器操作分别记录。
