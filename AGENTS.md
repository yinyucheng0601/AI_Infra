# Shared hardware visualization

- CPU, NPU, DPU, NIC and switches use the approved sources in `ai-infra-research/patterns/training-graph/deployment-pattern/`. Read `HARDWARE-SYSTEM.md` there before hardware integration.
- Reuse `hardware-system.js` for board hierarchy and `lingqu-physical.css` for selection, rather than copying only device SVGs or using old `hw-icons.js`. The old symbols are Before/reference assets.
- Inference embeds are generated with `rtk node layer_stack/scripts/sync-hardware-glyphs.cjs`; run its `--check` mode after source or consumer changes. Do not edit generated bundles or embeds directly.
- Keep host model data and selection callbacks independent of shared hardware geometry. Reuse 5% white selected surfaces and theme-specific approved SVGs.
- Prefix shell commands with `rtk`.

## 无限画布验收

- Model Architecture 与 Rank 在单屏、分屏中都必须支持连续缩放和平移。标题、图例、工具栏和内边距只影响初始适配，不能成为裁切边界。对象、连线、标签与点击区域跟随同一相机，仅在真实视口或分屏边界裁切，不能穿入另一侧。
- 修改画布后，在 2.5D、Front、Side 放大至 400%，拖过标题区与四侧留白，检查对象连续可见、可点、拖动跟手。改变分屏比例、切换横竖布局并复位，确认控件可用且无内部截断。只检查初始全景不算通过。
