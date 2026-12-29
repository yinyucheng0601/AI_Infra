# Atlas 950 · 3D Explorer V2

## 第二轮 · 机柜与刀片

[打开 Atlas 950 Explorer V2](index.html) · [返回 Library](../ai-infra-research/patterns.html?q=Atlas%20950)

1. 在正面点击 N06，检查抽出的刀片铭牌与顶部编号。再次点击同一刀片，或用左侧「查看内部」打开近景。点「NPU 模组」移开冷板。
2. 在「计算刀片」或「内部结构」用顶部下拉菜单切换 C01–C08、N01–N08。同类部件视图只列出适用的刀片。切换到另一类专属部件时沿用编号，例如 N06 → CPU 会选 C06。
3. 在「灵衢互联」选择 L1.01–04 查看后部抽出，再进「正交对接示意」核对横板和竖板交界。此处只保留横板的对接端。
4. 在「视图选项」关闭机柜外壳，用左右视图检查分液管与母排。「液冷系统」单独展示供回液和冷板。「供电系统」及「配线面板」分别抽出底部电源和后部 I/O。
5. Home 返回机柜，视图选项里的「恢复默认视图」同时恢复外壳和网格。

在任一视图中悬停可查看部件名称、所属设备和用途。可独立查看液冷冷板、950DT、单条内存等部件。提示框中的 ↗ 表示保留了该设备的点击入口。编号用于定位模型中的对象。

**水管默认深灰，悬停时仅当前回路显色。** 供液管显示蓝色，回液管显示橙色。其余部件（包括接头）及界面控件只在原色上加亮 10%。移开后恢复原状。指示灯不显示实时状态。

CPU 顶盖与 NPU 使用同一拉丝贴图和金属材质参数，CPU 的基色及环境反射稍暗。CPU 悬停效果保留了纹理。

第二轮测试对整柜与正交近景分别读取连接器几何，核对 32 组接触面中心。浏览器在 1440 × 900 下逐片切换 16 张计算刀片和 4 张互联刀片，检查 20 个导航入口、可见性、相机、动态复位、规格面板、拆分入口和离线加载。检查范围详见 [模型说明](docs/modeling-assumptions.md)。

## 第一轮验收记录

右上角「硬件规格」提供计算柜、950DT、组网配置三页。进入 NPU 封装或灵衢互联后再打开，面板会切换到对应内容。关闭面板返回原视图。

[资料依据](docs/hardware-sources.md) · [现有模型边界](docs/modeling-assumptions.md) · [素材授权](NOTICE.md)

## 维护

- 柜体尺寸、槽位与抽出方向在 src/data/layout.mjs。src/models/ 下的 mechanics.js、blades.js、rack.js、inspection.js 分别负责机械件、刀片、柜体及交互，hover.js 提供部件索引、高亮和悬停说明。各模块由 build.mjs 合并进两个入口。
- 规格和配置在 src/data/specifications.mjs，面板在 src/specs.mjs 和 src/specs.css。
- 入口模板、原版样式、三维应用及离线启动代码位于 src/。模型、纹理、解码器和第三方库沿用 dist/ 下的本地资源，由 src/resources.json 列出。
- 在副本目录运行以下命令。根入口和 dist/ 下的 index.html、app.js、style.css 均由构建脚本生成。

```sh
rtk node build.mjs
rtk node build.mjs --check
rtk node tests/specifications.mjs
rtk python3 -m http.server 8926 --bind 127.0.0.1
```

在另一个终端执行浏览器检查。需要 Playwright 与可用的 Chromium，可用 CHROME_PATH 指定浏览器。规格测试从相邻目录读取原版，复核原文件哈希以及离线资源的一致性。

```sh
rtk node tests/preview.cjs
```

第一轮 Chrome 自检覆盖 1440 × 900 原版与副本机柜中心区域对比、20 个导航入口、方向按钮、视图选项、导览入口、Home 复位、规格上下文、拆分版和离线入口。390 × 844 检查了规格面板切换及横向溢出。未做真机核对或线上发布。

## 第四轮

通过视图选项查看板面走线。灵衢互联下可选择光口配对，点击 L1 查去向，点击 L2 反查来源。配对假设见 docs/modeling-assumptions.md。
