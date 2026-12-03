# Executed verification record

Final BlockLab 2.4.0 verification executed at **2026-12-03T22:24:58.643Z**, using **v22.23.2** on this Windows workspace: **313 tests passed, 0 failed and 0 skipped**. This run includes Competitive shared-stock matches, responsive camera fitting, Quick create, weighted evolutionary search, worker routing, exact inventory, provenance guards, distinct-geometry results, persistent preferences and lossless storage. Production build, original ten-example distribution and the 24-entry construction library verification passed. The library retains 72 views and source proofs for 488 assembly prefixes. Exact records are in check-summary.json, test-results.tap, build-results.txt and distribution-check.json; actual HTTP checks are in http-smoke.json. Competitive browser checks are in COMPETITIVE_BROWSER_QA.md. Phone browser checks are in PHONE_BROWSER_QA.md; the server-stop offline launch, library and generator checks are recorded in OFFLINE_BROWSER_QA.md. Evolutionary planning comparisons and separate full physical runs are recorded in EVOLUTION.md and its linked benchmark files.

The tests execute Node modules and Rapier WebAssembly. They include:

| Area | Executed coverage |
|---|---|
| Geometry | Nine shapes, dimension edits, mass overrides, COM/inertia, hollow arch, independently integrated mesh volume/centroid, winding and collider-volume agreement. |
| Physics/assembly | Free fall, stable stacks, overhang, floating/intersecting bodies, actual arch opening, triangle statics, unproven slopes, rolling, collapse, friction incline, time-step refinement, COM energy, blocked insertion and forward prefixes. |
| Inventory | All 36 cells and derived totals, boundary requests, enabled pools, specimen IDs, duplicate allocation, profiles, disabled specimens, extra sets, reservations and restoration. |
| Color solver | Independent brute-force comparison, global/cell/type bounds, locks, ratios, every documented pattern, symmetry parity, adjacency odd cycles, exhaustive equivalence classes, JSON checkpoints, node limits, pause and cancellation. |
| Search/worker | Seeds, finite-domain completion versus limits, uniqueness levels, physical reuse, exact post-settling stock, worker concurrency and simultaneous shared-stock groups. |
| Migration/storage | Additive v1 raw backups, unchanged layouts/evidence, invalid colors retained with unapplied proposals, quarantine, imported acceptance rejected after save/reload, trusted unchanged reuse, current checkpoints and storage denial/quota recovery. |
| Exports | All 36 BOM categories, stock/reservations, current-color steps independent of old strings, insertion direction, black-and-white labels, HTML escaping, CSV safety, rotated schematics and trusted evidence for certified print text. |

A focused color/store/export run independently passed **39 tests, 0 failed**: 23 color/uniqueness, nine project-store and seven color-export tests. Persistence/export fixtures came from an actual released Rapier validation rather than an invented certificate.

## Three 25-piece constructions

[The full 25-piece evidence](../examples/large-25.json) contains three accepted independent alternatives from scripts/create-large-25.mjs. The script completed successfully: three accepted, zero rejected. An independent readback verified exact counts, all eight gates, central geometry-color stock, 25 unique physical IDs per design, nominal duration, robustness count and every assembly-prefix duration.

| Construction | Pieces | Nominal release | Uncertainty trials passed | Released prefixes | Maximum nominal displacement | Minimum initial tipping margin |
|---|---:|---:|---:|---:|---:|---:|
| Four-bay viaduct | 25 | 10 s | 3 / 3 | 25, each 10 s | 0.2394 mm | 7.5 mm |
| Stepped ziggurat | 25 | 10 s | 3 / 3 | 25, each 10 s | 0.2409 mm | 5.0 mm |
| Arcaded civic wall | 25 | 10 s | 3 / 3 | 25, each 10 s | 0.1710 mm | 7.5 mm |

These are independent alternatives, not a claim that all three can use the same stock simultaneously. Settled poses, colors, physical IDs, gate decisions, traces, sampled trials and ordered prefix evidence travel with the JSON. No anchors, hidden supports, changed dimensions or relaxed physical settings were used to make them pass.

The isometric, front and right-side exporter checks current inventory and reusable physical evidence before rendering final solid mesh profiles with depth ordering. Drawing generation and visual inspection are distinct from physical validation; a screenshot does not establish stability.

## Reference examples and release checks

examples/validated-examples.json records executed 2-, 3-, 6- and 12-piece constructions, finite color variations and a simultaneous group. Accepted references use the default 10-second nominal release, three uncertainty trials and a 10-second release of every prefix. [The separate 50-piece evidence](../examples/large-50.json) records three additional accepted independent designs. Each of those three passed all eight gates, a 10-second nominal release, 3 / 3 uncertainty trials and all 50 forward prefixes released for 10 seconds each. Their own records certify those layouts; the 25-piece checks are not substituted for them.

[The complete ten-example collection](../examples/all-examples.json) retains full physical reports and traces. public/examples.json, copied into dist/examples.json during the build, is the compact runtime collection: lengthy traces are reduced for browser loading while the full reports remain in examples/all-examples.json and the separate 25-/50-piece evidence files. Compacting runtime data does not constitute another simulation or change the accepted geometry. The actual source records and all requested view exports belong to their corresponding constructions.

The production verifier checks compiled HTML and local assets, the worker, exact inventory and accepted reference data. scripts/check.mjs executes the full suite, production build and distribution verifier, recording Node version, timestamp, filenames and byte totals. HTTP smoke results are separate. A large bundle warning is expected from offline Rapier WASM; it does not itself establish test success or failure. Rapier's compatibility initialization warning is retained rather than used to skip tests or hide instability.

Historical Phase I browser QA exercised actual validation, hollow-arch editing, accepted/draft separation, edited generation requirements, pause/resume and assembly playback. Phase II browser QA and the final release check need their current records; historical observations do not substitute for them. Local HTTP is required for module workers; direct file-URL operation is not claimed.

## Scope of confidence

An additional real procedural search is recorded in `examples/generated-search-25.json`: seed 42, explore, exact 25 pieces, budget 12, target one. It accepted one 25-piece construction after nine attempts and eight physical evaluations in 35.4 seconds. All eight gates passed, including a 10-second nominal release, three 10-second uncertainty trials and all 25 prefixes released for 10 seconds each. No physical settings were relaxed. This demonstrates the live candidate pipeline, separately from the six larger reference constructions.

These are computational checks, not real-world experiments or proofs for every construction. Three Monte Carlo trials do not exhaust manufacturing uncertainty. Tests do not exhaust continuous geometry, all 100-piece arrangements, all browsers or human assembly motions. Upright planar supports, conservative downward insertion and the other LIMITATIONS.md restrictions still apply. No real-world construction experiment was performed by this workflow.
