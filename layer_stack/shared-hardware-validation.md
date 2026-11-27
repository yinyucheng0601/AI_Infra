# Shared hardware integration · 2026-11-25

Source contract: ../ai-infra-research/patterns/training-graph/deployment-pattern/HARDWARE-SYSTEM.md.

Inference removed the embedded old Lingqu renderer and old hw-* symbols. Both consumers use the same renderer, approved dark/light SVGs, five-layer composition and selection styles. Inference's board adapter keeps the existing 16-Rank model identity; selectedRank determines which eight-slot board is shown. Two board controls preserve access to all ranks. These are template placements, not measured physical placement.

Checks: source hashes and embedded bundle match; browser verifies 5 layers, 8 visible board devices, five approved symbols, 5% white selected fill, Rank 3 selection, switching to board 1 / Rank 8, 15 copper relations in MoE, dark/light device assets, and return to the 16-Rank 2.5D scene. Training browser smoke passed.

Regenerate: rtk node layer_stack/scripts/sync-hardware-glyphs.cjs
Check: rtk node layer_stack/scripts/sync-hardware-glyphs.cjs --check
Browser: rtk node layer_stack/scripts/verify-shared-hardware-browser.cjs

No push/deployment performed for this change.
