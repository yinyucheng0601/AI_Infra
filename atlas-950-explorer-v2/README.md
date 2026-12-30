# Atlas 950 · 3D Explorer V2

## 代码单步、集群概览与复查

[八步入门](index.html?trace=guide&step=1) · [MoE 分发](index.html?trace=moe&mode=cross&step=8) · [回传](index.html?trace=moe&mode=cross&step=13) · [合并与归约](index.html?trace=moe&step=14&tab=流量) · [256 卡集群](index.html?cluster=950-256) · [Flex 上下抽屉](index.html?cluster=flex-4&detail=1&access=1) · [双机直连](index.html?cluster=650e-16&detail=1)

- 在「代码单步」选择 T0 和 E300。第 8 步查看分发，第 13 步查看回传。点击卡对格子循环查看匹配任务。编辑首列并移出焦点后重新计算，复原只撤销当前 token 的修改。「流量」分开列出四进程、模型宽度和归约的字节数。「ATen」保存的是上游 CPU 样例元数据。
- 「集群概览」切换 17 项配置。先选择机柜，再点选中柜或「节点拆解」查看内部。950 标准版可以进入原有精细机柜和刀片。选 4+1、16+2 或 16+4 的柜间上联可进入「光口配对」，使用「链路曲线」返回对应配置。机柜页的「视图选项」可手动调节拆解进度。
- 「硬件规格」的「机型」页列出柜数与卡数乘法，点击任一行进入场景。「950DT」页按精度、Cube 档位和方阵尺寸计算理论下限。「来源」页提供参考链接及复查步骤。
- 单文件入口可离线直接打开。HTTP 预览将状态写入查询参数。初次打开时也接受报告中的片段，如 `#950-256/trace/moe/cross/8` 和 `#950-1024-16+2/split/R16-L1.04-P17`。
- `rtk node tests/migration.mjs` 复算路由、通信量、机型、曲线和峰值。`rtk node tests/lab-preview.cjs` 检查桌面、窄屏、离线与拆分入口。建模范围见[依据和限制](docs/modeling-assumptions.md)。

## 计算算子与四卡 FFN

[MatMul 的第 2 格](index.html?op=MatMul&step=3&cell=2) · [Attention 的归一化](index.html?op=Attention&step=5) · [四卡 FFN](index.html?op=FFN&t=512&rank=2&tile=64) · [归约第 4 轮](index.html?op=FFN&t=512&rank=2&step=4&round=4)

从「计算算子」选择算子，点击 4 × 4 输出格检查输入和公式。下方播放区按硬件步骤点亮 AI Core，点击核内相应部件可定位到它参与的步骤。多次点击同一个部件可依次查看它参与的各步。

进入「四卡 FFN」，切换输入行数和 Rank，拖动 K 分块查看累加进度。进入四卡归约后选择轮次，分片表按实际的首项值求和。点击「查看第 … 轮通信」打开同节点 AllReduce，沿用当前数据量、轮次和发送卡。

用 `rtk node tests/operators.mjs` 复算文档第 07 节的样例，再用 `rtk node tests/operators-preview.cjs` 检查三维拾取、播放、分块、跨视图定位和窄屏布局。

## 四卡通信算子

[同节点 AllReduce](index.html?comm=AllReduce&mode=node) · [跨柜链路](index.html?comm=AllReduce&mode=cross&edge=3) · [点对点](index.html?comm=Send%2FRecv&root=3&peer=0)

从「通信算子」选择算子、放置方式、数据量与起始位置。点 Rank 或传输按钮查看路径，双击 Rank 进入对应的 950DT 封装。用播放和前后轮切换观察分片表中高亮的接收格。跨柜时点击下方两端的链路编号，分别核对同一交换设备上的光口。网络地址保留当前轮次和选择。窄屏用「分片」切换流量统计。

构建后运行 `rtk node tests/collectives.mjs` 核对事件与字节，`rtk node tests/communication-preview.cjs` 复验入口、联动和窄屏显示。

## 44 OU 计算柜与 950DT

[新版机柜与上一版对照](review/rack-audit/index.html) · [封装对照](review/rack-audit/index.html#package) · [资料与限制](docs/modeling-assumptions.md)

按物理槽号布置 16 片计算刀片与 2 片灵衢 I/O 转换刀片。柜顶 3 框共 18 个电源模块。背面每张 L1 展示 32 个上行光口，按每组一个代表口绘制跳线。点击光模块可打开对应光口。用 `rtk node tests/rack-preview.cjs` 检查装配数量与实点跳转。

## 刀片与部件

每片 NPU 刀片有四块双芯冷板。在 NPU 刀片上单击冷板可查看冷板，双击可直接进入下方的 950DT 封装。显示板级铜线时也可以双击露出的 NPU。封装内悬停可核对刀片和 NPU 编号。

「探索硬件」下的「计算机柜」可以展开「计算刀片」与「灵衢互联」。I/O 转换刀片、光口配对和正交对接示意位于「灵衢互联」下。「算子」单独列出通信算子、计算算子和代码单步。

「计算刀片」与「灵衢互联」直接打开整片模型。NPU 模组可逐层打开 950DT 封装、AI Die 和 AI Core。CPU 刀片可打开处理器。内存、硬盘、风扇、冷板和连接器可在模型上直接查看，点击面包屑中的刀片名称返回整片。机柜视图中点击刀片仍可观察抽出过程。

「爆炸视图」按当前刀片拆解。NPU 刀片分 6 组，CPU 刀片分 8 组，灵衢互联刀片分 6 组。点击标签或部件单独查看，再点一次返回。展开时显示全部装配件，收合恢复原有板面选项。950DT 封装有独立的拆分层级。可用 `rtk node tests/blades-preview.cjs` 检查。

## 单核查看

点击封装中央的两块计算裸片之一，选择有编号的 AI Core。也可直接打开 [AI Core 29](index.html?part=ai-core&core=29)。悬停查看单元功能，点击放大，再点同一块或「返回整核」复位。顶部切换裸片时保留片内序号。用 `rtk node tests/silicon-preview.cjs` 检查。

## 950DT 封装

打开 [950DT 封装](index.html?part=950dt-package)，在「导览模式」右侧切换「爆炸视图」。点击标注或三维部件单独查看该层，再点一次或点击空白恢复分层。表面标注 AI DIE 0–1、I/O DIE 01–02 和 HiZQ 2.0 MEMORY 01–04。爆炸视图共七组，计算裸片与两侧 I/O 裸片可分别选取，悬停可读各自的编号和用途。底部重置恢复装配。裸片表面的阵列纹理没有核数或负载含义。

[装配](review/silicon/package.png) · [展开](review/silicon/exploded.png) · [窄屏](review/silicon/exploded-mobile.png)

## 第四轮 · 光口配对

从「灵衢互联 → 光口配对」或三维刀片背面的上行光口进入。点左侧光口查看去向，点右侧任一接收口反查计算柜、L1 刀片与端口。上方切换组网、计算柜、刀片和光口，下方四个按钮切换当前 PIC 的子口。浏览器地址保留当前配对，复制后可直接回到该端口。

- [256 卡 · L257](index.html?link=R01-L1.01-P01) 对照 [L259](index.html?link=R01-L1.01-P03)。同组第 1 口和第 3 口分别接 S01 和 S02 的 P01。
- [1024 卡 · 跨柜 P17](index.html?mode=split&link=R16-L1.04-P17) 对照 [同柜 P17](index.html?mode=cloud&link=R16-L1.04-P17)。两者都在平面 8 的第 1 行、第 16 列，接收口都是 P121，所在设备不同。
- [模型说明](docs/modeling-assumptions.md)记录计算规则及适用边界。运行 `rtk node tests/optical.mjs` 校验端口，运行 `rtk node tests/optical-preview.cjs` 检查浏览器交互。测试与下方维护命令共用本地服务和浏览器环境。

[光口配对](review/round-04/01-pair.png) · [同组切换](review/round-04/02-pic.png) · [跨柜](review/round-04/04-split.png) · [旋转](review/round-04/05-rotate.png)

## 第三轮 · 板级铜线与器件定位

直接查看 [N06](index.html?board=N06)、[C03](index.html?board=C03) 或 [L1.03](index.html?board=L1.03)。在刀片近景打开「视图选项 → 查看板面走线」，可移开遮挡板面的部件，关闭开关恢复当前视图的装配状态。切换时保留相机与刀片编号。恢复默认视图会清除这个选项。

- 在 N06 上对照 NPU 05 与其冷板、进出液接头的行列。放大观察铜线折角、焊盘以及贴片和电容编号。水管仍在悬停时显色，其他部件保留原色并加亮 10%。
- 在 C03 对照处理器与两侧 DIMM 的归属。在 L1.03 对照上下八个模块与对接座的高度。
- 维护时从 [板上坐标](src/data/boards.mjs) 修改落点，[板面绘制](src/models/pcb.js) 和三维部件复用这些位置。坐标换算与资料边界见[模型说明](docs/modeling-assumptions.md)。

[板面近景](review/round-03/board-close.png) · [NPU 05](review/round-03/hover-board-chip.png) · [CPU 板](review/round-03/board-C03.png) · [L1 板](review/round-03/board-L1.03.png)

## 第二轮 · 机柜与刀片

[打开本地预览](http://127.0.0.1:8926/) 或直接打开 [离线入口](index.html)。第一轮的截图保留在 review/，第二轮位于 [review/round-02/](review/round-02/)。

1. 在正面点击 N06，检查抽出的刀片铭牌与顶部编号。再次点击同一刀片，或用左侧「计算刀片」打开近景。用右侧箭头逐层展开「计算刀片 → NPU 刀片 → NPU 模组 → 950DT 封装」。箭头只展开或收起目录，点名称查看对应对象。
2. 在「计算刀片」用顶部下拉菜单切换 C01–C08、N01–N08。两个分支可以同时展开。切换到另一类刀片时沿用编号，例如 N06 → CPU 刀片会选 C06。顶部可选全部槽位，跨类型切换时保留共有部件，专属部件则返回目标刀片。
3. 在「灵衢互联」选择 L1.01–04 查看互联板，再进「正交对接示意」核对横板和竖板交界。此处只保留横板的对接端。
4. 在「计算机柜」打开「爆炸视图」，点击「液冷系统」查看供回液与冷板，点击「供电系统」查看顶部电源与母排。点击面包屑「计算机柜」返回整柜。
5. Home 返回机柜，视图选项里的「恢复默认视图」同时恢复外壳和网格。

在任一视图中悬停可查看部件名称、所属设备和用途。可独立查看[液冷冷板](review/round-02/hover-plate.png)、[950DT](review/round-02/hover-npu.png)、[单条内存](review/round-02/hover-dimm.png)等部件。提示框中的 ↗ 表示保留了该设备的点击入口。编号用于定位模型中的对象。

**水管默认深灰，悬停时仅当前回路显色。** [供液管](review/round-02/pipe-supply.png)显示蓝色，[回液管](review/round-02/pipe-return.png)显示橙色。其余部件（包括接头）及界面控件只在原色上加亮 10%。移开后恢复原状。指示灯不显示实时状态。

[CPU 顶盖](review/round-02/cpu-brushed.png)与 NPU 使用同一拉丝贴图和金属材质参数，CPU 的基色及环境反射稍暗。[CPU 悬停效果](review/round-02/hover-cpu.png)保留了纹理。

第二轮历史截图　[整柜](review/round-02/01-explorer.png) · [抽出](review/round-02/02-extracted.png) · [NPU 刀片](review/round-02/03-inside.png) · [CPU 刀片](review/round-02/cpu.png) · [L1](review/round-02/04-interconnect.png) · [正交对接](review/round-02/05-orthogonal.png) · [液冷](review/round-02/06-cooling.png)

整柜与正交近景分别读取连接器几何，核对 72 组接触面中心。浏览器在 1440 × 900 下逐片切换 16 张计算刀片和 4 张互联刀片，检查 20 个导航入口、可见性、相机、动态复位、规格面板、拆分入口和离线加载。检查范围详见 [模型说明](docs/modeling-assumptions.md)。

## 第一轮验收记录

打开 [独立入口](index.html) 或 [本地预览](http://127.0.0.1:8926/)。右上角「硬件规格」提供计算柜、950DT、组网配置三页。进入 NPU 封装或灵衢互联后再打开，面板会切换到对应内容。关闭面板返回原视图。

[机柜](review/01-explorer.png) · [计算柜规格](review/02-rack.png) · [950DT 规格](review/03-chip.png) · [组网配置](review/04-network.png)

[资料依据](docs/hardware-sources.md) · [现有模型边界](docs/modeling-assumptions.md) · [素材授权](NOTICE.md)

第一轮基于原版独立 HTML 提取可维护源码。原版目录保持独立，副本未绑定原站点发布目标。规格切换只影响面板，场景保留原版机柜、抽屉、封装和正交互联的几何。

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
