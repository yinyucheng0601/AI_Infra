# MLA Prolog · Cache 写回调查

直接打开 [index.html](index.html)。成品把界面、模型、资产和源码摘录嵌入一个 HTML。查看固定提交的 GitHub 链接时需要网络。

1. 在数据流中点选 KR Cache，或从 Cache 布局点选 token 2。
2. 对照 PA_BSND 和 PA_NZ。两者都写逻辑槽 32，位于第 1 页第 0 行。KR 的 PA_BSND 写入 64 个连续元素，PA_NZ 写 4 段，每段 16 个元素。
3. 打开当前选择，再查看源码。切到「Scatter 地址、步长与跳过条件」核对地址公式。关闭源码返回原选择。
4. 在核间交接中查看 workspace 和 Set／Wait。切到 token 4 核对负槽位的早退分支。

## 产物

- [呈现与资产绑定](visualization-plan.md)
- [来源模型](evidence-graph.json)与[版本指纹](manifest.json)
- [分阶段校验报告](validation.json)

## 复跑

```sh
rtk python3 build.py
rtk node verify.cjs
rtk node verify-browser.cjs
```

浏览器验证使用本机 Chrome 与 Playwright。Playwright 未安装到 Node 的默认查找路径时，通过 PLAYWRIGHT_MODULE 指向已安装模块。可用 MLA_SCREENSHOTS 保存浏览器画面，MLA_BROWSER_REPORT 保存机器读数。浏览器脚本从磁盘打开交付 HTML 和仓库内的 Compute Investigation 参考页。

离线构建读取已固定的源码摘录。运行 `rtk python3 build.py --source <目录>` 可刷新摘录。目录中应有从 manifest 对应提交获取的文件，以 aiinfra-mla- 加源码 basename 命名。
