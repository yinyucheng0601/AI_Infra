# Atlas 950 硬件图元库

[进入图元库](index.html) · [3D 完整场景](dist/gl-base.html) · [Anatomy 完整场景](dist/svg-base.html) · [资产清单](dist/audit.json)

图元库收录 118 个条目，包含 116 项 3D、59 项 SVG，其中 57 项有两种格式。条目按对象和观察层级组织，不能相加作为硬件数量。

- 图元对照可检查同一对象的 3D 和 SVG 视图。仅有一种格式的对象会单独展示。
- LOD 对比从原始细节逐步简化到共享符号。顶视和轴测沿用同一布局。C05 整板使用共享硬件坐标与 Anatomy 绘图模块补绘，四个 SSD 在两侧 Riser 间居中。CPU 和 NPU 刀片预览隐藏液冷管路。
- 同屏预览重复使用一张缓存图，数量表示重复实例数。它不代表完整集群的通信、拾取或实时渲染能力。
- 瘦身对照提供原始与精简的独立页面下载。资产盘点记录文件大小、三角面、绘制调用和 SVG 节点。原版与精简版的逐像素检查仅覆盖清单所列的视图和浏览器环境。

## 来源与许可

[模型与素材来源](dist/NOTICE.md) · [Anatomy](dist/ANATOMY-LICENSE.txt) · [Three.js](dist/vendor-LICENSE-three.txt) · [Draco](dist/draco-LICENSE.txt)
