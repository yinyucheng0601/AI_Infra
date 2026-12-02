# v1.3.1 Skill 增量迁移

工程增量以 v1.3.0 → v1.3.1 归档差异为准，直接更新六个已安装的 Skill 维护源。

| 工程包增量 | Skill 落点 | 证据 |
| --- | --- | --- |
| 资产登记 CLI、共享依赖扫描器 | `ai-infra-investigation/scripts/engineering/scripts/register_design_assets.py`、`adapters/library_dependencies.py` | 与 v1.3.1 工程包逐字节一致。安装态两入口登记成功，Unpack 严格模式通过。 |
| 浏览器用例、扫描器测试 | 同一工程目录的 `tests/design_assets_browser.cjs`、`tests/test_library_dependencies.py` | 与工程包逐字节一致。均从 Codex 安装路径通过。 |
| `AGENTS.md`、`README.md`、`workflows/agent-workflow.md` 的接入规则 | `ai-infra-investigation/SKILL.md` 与 `references/engineering-tools.md` | 记录唯一目录入口、工作区核验、显式跨仓映射、失败条件、引用授权和逐入口浏览器验证。 |
| Glyph、算子、证据、界面、图解的使用规则 | 其余五个 Skill 的 `SKILL.md` | 分别接收正式图元、算子与入口关联、证据范围、Token/组件/API、具体变体。 |
| `VERSION`、`manifest.json`、`validate_package.py` | 现有 Skill 工程运行目录与 `package_investigation.py` | 运行版本为 1.3.1，37 项包内哈希通过，182 个组合包成员与 Codex 安装文件一致。 |
| `scripts/build_package.py` | 独立工程包 | 该入口构建独立工程 ZIP。Skill 继续使用现有打包入口。 |

旧版 Unpack、DeepSeek 适配器与关系规则逐字节匹配 v1.3.0。工程四组回归、30 个测试和 4,913 个关系组合通过。真实 Chrome 通过两个指定入口的交互。DeepSeek V4.1 资产组仍有七条来源未映射，V4 入口的通过记录仅覆盖实际执行的用例。
