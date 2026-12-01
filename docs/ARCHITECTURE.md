# BlockLab 2.2 architecture

## Bundled construction library

`construction-library.js` validates the bounded manifest, exact type-color counts, asset paths and source project evidence. `construction-library-ui.js` lazily loads the local manifest and selected projects, keeps search/filter state and prevents stale async opens. The main opening handler allocates current unreserved physical IDs atomically, preserves the current catalog/settings and loads an unaccepted draft. Source catalog/settings stay in provenance rather than the legacy fields that replace workspace configuration.

`public/library` contains the manifest, 24 portable projects/parts/assembly documents and three mesh views per design. `build-construction-library.mjs` combines the archived reference campaigns and ten new accepted designs, checks physical proof signatures, and exports actual mesh images using the existing depth-buffered renderer. `verify-construction-library.mjs` independently checks all packaged records, views, stock, distinct geometry and historical opening semantics. Runtime browsing uses bundled static files; Sharp is required only for authoring them.

BlockLab is a static browser application built with Vite. Three.js renders geometry in millimeters; Rapier uses meters, kilograms and seconds. Geometry, physics, validation, inventory and search also run in Node tests. A Web Worker runs numerical validation and search. No backend, account, paid API or remote runtime dependency is required.

## Module boundaries

| Module | Responsibility |
|---|---|
| inventory.json | Authoritative version 2.0 table: 100 pieces, nine geometries and 36 geometry-color cells. |
| inventory.js | Derived totals, exact validation, enabled pools, profiles, reservations, remaining stock, specimen registers and unique physical IDs. |
| catalog.js | Editable geometry and measurements, material metadata and observations from the 23 Phase I photographs. Physical stock derives from the central JSON. |
| geometry.js | Watertight meshes, matching native/compound colliders, volume, center of mass, inertia and planar bearing footprints. |
| physics.js | Rapier initialization, SI conversion, material-pair friction, fixed stepping, released bodies and telemetry. |
| validation.js | Eight acceptance gates, shape collisions, planar supports, per-body force/moment balance, dynamics, uncertainty, assembly prefixes and physical signatures. |
| colors.js | Integer-flow preflight, bounded exact color assignment, ratios, locks, patterns, adjacency, paged enumeration and scores. |
| uniqueness.js | Geometry, color and assembly keys independent of interchangeable IDs; quarter-turn yaw and optional mirror equivalence. |
| search.js | Seeded multiset selection, contact placements, finite ground-grid enumeration, constraints, ranking, deduplication, physical caches and checkpoints. |
| groups.js | Sequential simultaneous-construction search, reserving accepted members before searching remaining stock. |
| search-worker.js | Single active task, progress, pause/resume/cancellation, recoloring and simultaneous-group messages. |
| viewport.js | Camera views, orbit/pan/zoom, transforms, shadows, wireframe, assembly display and available diagnostics. |
| main.js | Workspace orchestration, revision guards, live simulation, calibration, gallery actions and assembly playback. |
| phase2-ui.js | Inventory matrix, color rules, specimen register, shared allocation, display palette and grouped gallery. |
| migration.js | Non-destructive stock/schema migration, preserved evidence, unavailable-color flags and unapplied repair proposals. |
| project-store.js | Versioned local storage, additive Phase I backups, import trust, recovery records and trusted local reloads. |
| persistence.js | Input sanitation and common file, CSV, mesh and schematic export helpers. |
| color-exports.js | Exact color BOM, reservation balances, current-color assembly labels and printable HTML with a physical evidence check. |

## Inventory and specimen identity

The original table totals 26 red, 25 green, 23 yellow and 26 blue pieces. These values are calculated from inventory.json. Physical totals are distinct from enabled quantities. effectiveCatalog derives an enabled pool after explicit reservations, retains available specimen IDs and rejects over-reservation.

Logical instance IDs identify placements. Physical IDs such as P04-BLUE-001 identify individual blocks. Identical physical blocks remain interchangeable during search. Geometry/collision definitions are shared across paint variants. Color proposals clear stale physical IDs; applying or reserving them allocates valid serials through the inventory manager.

Independent gallery alternatives can each use the full active inventory. Simultaneous projects share reservations and cannot allocate a physical block twice. Their coordinate frames remain separate: this is not a table-space packing or multi-project assembly planner.

## Validation and evidence reuse

Manual and imported arrangements start as drafts. New physical acceptance requires inventory, geometry, structural support, static equilibrium, released dynamics, requested robustness, assembly feasibility and reproducibility gates. Actual convex/native shapes check collisions, including the arch cavity. Static checks solve nonnegative vertical contact reactions and two moment balances for every body in the supported upright planar domain. All blocks remain dynamic; only the table is fixed. Settled transforms are recorded and rechecked. A conservative clear downward insertion and independently stable released state are required for every assembly prefix.

Ordinary paint changes can reuse a completed trusted local physical record only when its physical fingerprint matches. The signature includes geometry, absolute transforms, mass/material assumptions, engine and validation settings; it excludes paint, stock quantities and interchangeable IDs. Reuse repeats exact inventory validation and refreshes assembly labels. Changed poses, geometry, settings or unsupported physical overrides cannot reuse certification.

Imported reports stay historical even if their JSON claims a pass. Trusted local evidence can survive reload when unchanged. Phase I migration does not move, delete or silently recolor constructions. Invalid color layouts remain available with deficits and optional repair proposals. User-reported real-world trials remain separate from computational acceptance.

## Geometry and physical scope

The origin is the external bounding-box center and Y points upward. X/Y form most extruded profiles; Z is depth. Cylinders extend along Y. Uniform-density integrals provide mass properties. Compound convex strips preserve the hollow arch. Curved boundaries share segmentation between render and collision models.

Exact color stock does not make dimensions, friction or manufacturing tolerances exact. General tilted/curved bearing certification, a full friction-cone solver and anatomical hand clearance remain outside this certificate. Unsupported cases are rejected or unproven.

## Execution, persistence and distribution

Inventory/geometric screening reduces unnecessary simulations. A single worker reports actual counters and finite-domain completion, not global completion percentages. Color variants reuse appropriate physics rather than repeating it for each paint arrangement. Synchronous color feasibility is bounded; asynchronous enumeration yields and checkpoints its DFS state.

LocalStorage is browser/origin-specific and quota-limited. The original blocklab-project-v1 key remains, with an additive raw backup before v2 saves. Malformed gallery entries are quarantined with their records; corrupt active data remains recoverable as raw text. Project JSON is the durable portable backup. Trusted local v2 checkpoints may resume after signature checks; old/imported checkpoints stay historical.

The offline dist bundles JavaScript, CSS, worker and embedded Rapier WASM without CDN/font requests. The loopback static server has no write API and requires an existing supported Node runtime or equivalent HTTP server. Source authoring/tests need dependencies; the runtime and node_modules are not bundled.

The large-example view exporter renders actual settled mesh geometry with depth ordering into PNG and self-contained SVG image documents with text annotations. These differ from the browser's explicitly labeled bounding-envelope schematics. View SVG documents contain an embedded rendered image; they are not vector CAD models. PNG authoring requires sharp; the web application does not.

`storage-codec.js` losslessly compresses larger local-storage snapshots using a versioned LZW16 envelope with UTF-8 lengths and an integrity checksum. This retains reports, traces and preferences while reducing quota pressure from many color alternatives. Existing plain JSON snapshots still load; portable project downloads remain ordinary JSON. The original Phase I keys and backup remain untouched. Quota and storage-denial failures still surface without deleting records.

## Quick create and evolutionary search

`evolution-ui.js` keeps a separate `quickConfig` preference snapshot from the existing advanced `config`. The default Quick create tab shows two primary count fields and optional weight/effort controls. Advanced retains the original rules and color workflows. Active jobs use a cloned configuration; changes to next-run preferences do not change a running search. Inventory and physical revisions invalidate incoming acceptance through the same parameter guards used by existing jobs.

The worker's `evolve` action calls `evolution.js`, emitting versioned progress, completed accepted results and a final summary through the single-job controller. Seeded genomes encode physical choices, are repaired against enabled stock, then decoded into upright placements. Populations use crossover, mutation, elites and random immigrants. Geometry uniqueness and a behavioral diversity filter suppress paint-only or tiny-offset clones. Static checks, a one-second release probe and conservative insertion checks on probe poses prune candidates before fitness selection. The existing mandatory physical pipeline determines acceptance; planning scores and short probes do not certify a candidate.

Accepted records retain their genome/lineage, exact seed, weighted feature scores and the unchanged physical evidence schema. `quickLastRun` retains the request, generation history and bounded-run outcome without duplicating all gallery proofs. Restored/imported summaries are labeled as history. Evolution v1 supports pause/cancel with completed results retained, but no resumable evolutionary checkpoints; existing advanced/color checkpoints keep their established behavior. See EVOLUTION.md for measured configuration choices and the explicit limits.

The runtime public/examples.json collection is compacted for browser loading. Full reports and traces remain in examples/all-examples.json, with the independently validated larger designs also preserved in examples/large-25.json and examples/large-50.json. Reducing runtime traces does not alter physical poses or create new validation evidence.
