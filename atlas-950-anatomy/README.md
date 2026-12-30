# Atlas 950 Anatomy

Open [index.html](index.html) or [index-dark.html](index-dark.html) directly. Each file contains the SVG, player and hardware snapshot. No runtime server, library or network connection is needed.

The 23-second sequence follows the 1,024-NPU product configuration through R16, N05 (OU 21), the blade's five assemblies and the 950DT at NPU 05. It pauses on AI Die 1 and continues to AI Core 29 by default, then stops with all 15 units lifted off the core layout. Select a step or drag the timeline to pause. Use Space for playback and the arrow keys to change steps when focus is on the page. With reduced motion enabled the page starts paused.

- Drag to pan and use the wheel or pinch to zoom around the pointer. Double-click the drawing to fit the current frame. The header and playback controls float above the full-window canvas.
- At the rack stop, 查看背面 reveals the four rear L1 blades. Switch back to see the front slots.
- Pause on the blade to inspect the four dual cold plates, eight contact areas and fin arrays. Hover over a component to identify it.
- At the package stop, 拆解封装 separates seven groups. 合拢封装 restores the package.
- At step 6, click a numbered site on AI Die 1 to open that core. Use ?part=ai-die to open the layout directly.
- At step 7, 合拢单核 seats the units. 拆解单核 separates them again. Open ?part=ai-core to go there directly. Append &core=18 through &core=35 to choose a site.
- Open ?part=cluster to pause on the cabinets. The existing ?part=compute-cabinet, ?part=compute-drawer and ?part=950dt-package links select steps 2, 3 and 5.

## 灵衢互联

Choose 灵衢互联 above the drawing. The 22-second network path goes directly from the fleet to the rear of R16. It follows the orthogonal connections, an L1 blade, its paired L2 optical sockets and the cross-cabinet links. Play, scrub, reset and step controls follow the chosen path. Select NPU 拆解 to return.

- Use ?route=lingqu for playback from the start. The stops ?part=lingqu, ?part=orthogonal, ?part=l1, ?part=optical and ?part=fabric open steps 2 through 6.
- Select the L1 blade and uplink below the drawing or click a port on the blade. At step 4 the selected uplink is marked on the blade. The 32 sockets expand into the L1 panel at step 5, where the selected fiber connects the two highlighted ports. Select 同组 4 路 to see the rest of the PIC. The two panels return to their cabinets, and that fiber joins the 32-link bundle at step 6. Click a U cabinet label at step 6 to follow another L1 blade.
- For example, ?part=optical&lane=4&port=32 opens R16 / L1.04 / P32 paired with U04 / S04 / P128 in Explorer V2’s 16 + 4 reference wiring.

## Rebuilding

From the repository root run `rtk node atlas-950-anatomy/build.mjs`. The build reads the installed Anatomy kit, Explorer V2 data modules and shared part bindings. It emits both themes. See [DESIGN.md](DESIGN.md) for source boundaries and [ANATOMY-LICENSE.txt](ANATOMY-LICENSE.txt) for the kit license.

Run `rtk node atlas-950-anatomy/check.cjs` with Playwright on the Node resolution path and Google Chrome installed. Set SHOTS to a scratch directory for desktop, mobile, intermediate and 4× inspection images. The historical shots and JSON records in this directory predate this revision.
