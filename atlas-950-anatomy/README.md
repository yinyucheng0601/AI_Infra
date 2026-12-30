# Atlas 950 Anatomy

Open [index.html](index.html) or [index-dark.html](index-dark.html) directly. Each file contains the SVG, player and hardware snapshot. No runtime server, library or network connection is needed.

The 23-second sequence follows the 1,024-NPU product configuration through R16, N05 (OU 21), the blade's five assemblies and the 950DT at NPU 05. It pauses on AI Die 1 and continues to AI Core 29 by default, then stops with all 15 units lifted off the core layout. Select a step or drag the timeline to pause. Use Space for playback and the arrow keys to change steps when focus is on the page. With reduced motion enabled the page starts paused.

- Drag to pan and use the wheel or pinch to zoom around the pointer. Double-click the drawing to fit the current frame. The header and playback controls float above the full-window canvas.
- At the rack stop, 查看背面 reveals the four rear L1 blades. Switch back to see the front slots.
- At step 3, 展开刀片 and 合拢刀片 move between the five assemblies and the complete blade. Pause on the blade to inspect the four dual cold plates, eight contact areas and fin arrays. Hover over a component to identify it.
- At the package stop, 拆解封装 separates seven groups. 合拢封装 restores the package.
- At step 5, click a numbered site on AI Die 1 to open that core. Use ?part=ai-die to open the layout directly.
- At step 6, 合拢单核 seats the units. 拆解单核 separates them again. Open ?part=ai-core to go there directly. Append &core=18 through &core=35 to choose a site.
- Open ?part=cluster to pause on the cabinets. The existing ?part=compute-cabinet, ?part=compute-drawer and ?part=950dt-package links select steps 2, 3 and 4.

## 灵衢互联

Choose 灵衢互联 above the drawing. The 22-second network path goes directly from the fleet to the rear of R16. It follows the orthogonal connections, an L1 blade, its paired L2 optical sockets and the cross-cabinet links. Play, scrub, reset and step controls follow the chosen path. Select NPU 拆解 to return.

- Use ?route=lingqu for playback from the start. The stops ?part=lingqu, ?part=orthogonal, ?part=l1, ?part=optical and ?part=fabric open steps 2 through 6.
- Select the L1 blade and uplink below the drawing or click a port on the blade. At step 4 the selected uplink is marked on the blade. The 32 sockets expand into the L1 panel at step 5, where the selected fiber connects the two highlighted ports. Select 同组 4 路 to see the rest of the PIC. The two panels return to their cabinets, and that fiber joins the 32-link bundle at step 6. Click a U cabinet label at step 6 to follow another L1 blade.
- For example, ?part=optical&lane=4&port=32 opens R16 / L1.04 / P32 paired with U04 / S04 / P128 in Explorer V2’s 16 + 4 reference wiring.

## Rebuilding

From the repository root run `rtk node atlas-950-anatomy/build.mjs`. The build reads the installed Anatomy kit, Explorer V2 data modules and shared part bindings. It emits both themes. See [DESIGN.md](DESIGN.md) for source boundaries and [ANATOMY-LICENSE.txt](ANATOMY-LICENSE.txt) for the kit license.

Run `rtk node atlas-950-anatomy/check.cjs` with Playwright on the Node resolution path and Google Chrome installed. Set SHOTS to a scratch directory for desktop, mobile, intermediate and 4× inspection images. The historical shots and JSON records in this directory predate this revision.

在仓库根运行 `rtk node atlas-950-anatomy/check-design-system.cjs` 对照产品与目录。可用 `rtk env ATLAS_URL=http://127.0.0.1:8927/ SHOTS=wse-migration/design-system/part8 node atlas-950-anatomy/check-design-system.cjs` 验证本地服务加载了最新构建并保存截图。测试需使用能解析 Playwright 的 Node 环境。

### 主题与视角

右上角切换深浅色，浏览器允许时记住主题。普通入口默认浅色，深色入口默认深色，URL 的 `?theme=light` 或 `?theme=dark` 优先。可直接打开 [Top · AI Die](index.html?part=ai-die&view=top&theme=dark) 或 [Top · 光口配对](index.html?part=optical&view=top)。切换视角时重新适配画面，保留时间、路径、拆解状态、核与光口选择。

平面模式下，机柜使用 Front 正视图或 Back 背视图，刀片和芯片使用 Top 俯视图。单核默认合拢，可手动拆解查看各单元。组件和封装的各层按组平铺，L1 和 L2 的竖直端口面板展开到平面上以便读数。运行 `rtk node atlas-950-anatomy/build.mjs` 会把两种投影和 WSE 样式、组件一同内联到两个 HTML 文件。

[播放路径](../wse-migration/design-system/index.html#case/播放路径)用单选模式的 Liquid ViewSwitcher，[视角切换](../wse-migration/design-system/index.html#case/视角切换)用 ProjectionDial，[播放控制](../wse-migration/design-system/index.html#case/拆解播放)用 atlasTransport。播放条返回百分比，页面按当前路径时长换算成秒。步骤跳转由 mountOptionList 绑定。修改调用后在仓库根运行 `rtk node wse-migration/design-system/sync-docs.cjs` 更新目录引用。

### 在其他场景复用视角切换

按 [WSE 指南](../wse-migration/design-system/guide.html#choose) 加载 tokens.css、controls.css、projection-dial.css 和 projection-dial.js，再引入 [projection-switch.js](../wse-atlas-integration/design/projection-switch.js)。构建时从产品入口读取完整的 `#view-dial` 模板和 SVG，放入 `#workspace-stage`。每个画布传入自己的旋钮节点和相机回调。

```js
const control = AtlasUI.mountProjectionSwitch(document.querySelector('#view-dial'), {
  value: 'iso',
  onChange: mode => viewer.setProjection(mode)
});
// 外部操作改变相机时，同步选中态。update 不会再次调用 onChange。
control.update('top');
```
