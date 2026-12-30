# Atlas 950 Anatomy · V2

Follow R16 from the 1,024-card product configuration into slot N05. Pulling the blade reveals four cold plates above two rows of chips. Five groups lift along the vertical axis to expose NPU 05, then the camera looks inside its 950DT package. The sixth step enters AI Die 1 with AI Core 29 selected by default. The seventh step lifts the 15 functional units over their corresponding sites. The positions follow the 36-Cube logical layout in V2 silicon.js.

The white-on-white drawing uses the original 48° azimuth and 30° elevation, with four side shades, thin outlines, recessed top edges and round alignment marks. The package, die and core share that projection throughout the zoom. Only the magnification and framing change. The single-core drawing scales all vertical thicknesses to 42% of the logical layout heights. The exploded pose lifts units 295 drawing units and increases centre spacing by 30%. Each annotation follows the same translation as its unit. These display transforms do not represent hardware dimensions.

## Sources and boundaries

- The 8926 root served the same file as ../atlas-950-explorer-v2/index.html on 2026-12-30. Build against its src/data/specifications.mjs, layout.mjs and boards.mjs. Use the product configuration (16 compute + 4 fabric), separate from the A5 16+2 configuration and the 4+1 reference.
- Follow src/models/fleet.js (two rows, switches in the middle), rack.js (OU positions, management and blanks), mechanics.js (face, rail and termination), blades.js (four paired blocks), explosion.js and package.js. Drawings show selected surfaces. The rear toggle exposes four L1 faces using the port order of optical.js. CPU blade interiors are outside this cutaway.
- Coordinates in mm for rack and board. Fleet spacing, screw positions and copper traces are illustration details from the reference scene. The package uses a separate inspection scale. Die patterns and ball positions have no specification or core-count meaning. Do not multiply the silicon memory ceiling into the product configuration.

## Lingqu branch

The rear view and orthogonal cutaway share the rear-facing x convention. Board positions and contacts come from layout.mjs and boards.mjs. Each of the 18 horizontal trays mates with all four vertical boards. The selected N05 contact shows access to the blade. It does not bind N05 to a specific optical uplink.

The build uses createFabric from Explorer V2 src/data/optical.mjs in product mode and checks all 128 R16 pairs against the reverse index. Each L1 exposes two columns of 16 sockets numbered bottom to top. The extracted L1 grid keeps the blade’s front-face projection and scales both axes uniformly. Both 128-port L2 panels use column-major numbering from the top. The default view follows one fiber. The optional PIC view shows four fibers. The selected endpoints track the panels into their owning cabinets and then follow the cabinet roofs to the overview. The final view aggregates R16 links into four routes to U01–U04. Cabinet counts follow the product configuration. The port rate is the A5 model parameter and the pairing and curves are a reference mapping, not a site wiring survey.

## Parts before geometry

- Fleet: 16 compute cabinets and 4 fabric cabinets shown with solid plinths, backed recessed rows and plain roofs. The detailed enclosure has 4 feet per cabinet, lower beam, recessed face, two upright strips with 44 mounting positions each, three side panels, vent screens, roof, four roof vents, badge.
- Rack: 8 CPU blades with four drive faces each, 8 NPU blades with two handles each, 2 I/O blades with 8 connectors each, a management unit, 7 filler plates, three shelves with 6 power modules and controller each.
- Blade: tray, two guides, PCB, four orthogonal connector banks, two power plugs, board traces, 22 edge capacitors, two braces, 16 short fin banks, four front fin banks, eight bases and eight lids.
- Cooling: four copper seats, four dual cold plates, eight windows, 24 fasteners. Pipe runs and all associated fittings are omitted in every pose.
- Package: BGA, substrate with a raised shoulder, interposer, passive banks, two AI dies, two I/O dies, four HiZQ 2.0 stacks, chamfered retaining frame.
- Die and core: 18 AI Core sites, 2 CPU sites, cache and peripheral banks, bus interface, three scalars, two vectors and register banks, two UBs, L1, L0A/B/C, and the central Cube.
