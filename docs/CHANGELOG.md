# Change log

## 2.4 — Competitive mode

- Added opponents, exact pieces per player, Same build/Symmetry and Different builds/Non-symmetry controls in a separate tab.
- Jointly allocate every player's model from the original 100-piece shape/color stock with disjoint physical serials, current exclusions and reservations.
- Generate identical physical targets from a fresh validated prototype, or distinct geometries with equal exact counts from remaining stock.
- Require complete current proofs and joint stock validation before enabling a match. Keep cancellation, budget shortfalls and stale results explicitly incomplete.
- Added per-player parts lists, guarded workspace opening, match JSON export, local reload rechecking and untrusted-import preservation.

## 2.3 — offline phone installation

- Added an explicit offline download with verified progress and completion status, covering the app, physics worker and full bundled construction library.
- Added a Home Screen app manifest and icons, with phone installation and cold-launch instructions.
- Keep complete offline downloads available when a temporary hosting connection closes. Incomplete downloads are never reported as ready.
- Added guidance for a temporary public HTTPS download window and scoped shutdown verification, while keeping saved projects in the phone browser.

## 2.2.1 — phone access

- Added visible phone Create, Library and Menu controls, a closable controls drawer, compact library filters and larger touch targets.
- Fit orthographic construction views to the available viewport across phone sizes, preserving model geometry and proof records.
- Keep Quick create free of editing gizmos, including after resetting live physics; retain the advanced editor and existing desktop tools.
- Documented private HTTPS hosting through Tailscale Serve and browser-local project storage.

## 2.2 — bundled construction library

- Added 24 different reference constructions, including ten new fully verified designs from 5 to 20 pieces and the existing 25-/50-piece examples.
- Added visual cards, name/tag search, size/category filters, three view previews, exact stock availability and guarded opening in the workspace.
- Bundled 72 mesh-rendered PNG views and annotated SVG counterparts, 24 portable projects, parts lists and printable assembly documents, plus an offline catalog and overview image.
- Preserve current inventory, settings, reservations and saved work when opening a historical draft; full local validation remains required.
- Added independent library/proof/export checks and regression coverage for stock, evidence, filters and async opening.
- Added the Sharp authoring dependency and updated the Vite 6.4 patch release; the prebuilt app needs neither package installation nor internet.

## 2.1 — Quick create and weighted evolutionary search

- Added a separate Quick create tab with exact pieces per build and requested different builds as its primary inputs. Advanced retains the established generator and tools.
- Added relative weights for height, width, stacking, shape variety, symmetry, novelty and steadiness, plus presets, effort budgets and optional repeatable seeds.
- Added seeded populations with parent selection, crossover, mutation, elites and random immigrants. Geometry deduplication ignores paint and suppresses near-identical layouts.
- Added conservative static, motion-probe and settled-prefix insertion screening before selection. Every accepted construction still requires the complete existing physical and assembly pipeline.
- Retained completed results during pause/cancellation and report bounded-search shortfalls explicitly. Saved preferences remain separate from the Advanced brief.
- Added per-result preference scores and lineage, responsive bounded report previews, and byte-stable persistence of validated settled rotations.
- Added executed evolutionary benchmarks and full physical evidence; see EVOLUTION.md and TEST_RESULTS.md for measured configurations and limits.

## 2.0 — exact inventory and color-aware construction

- Added one authoritative100-piece,9-geometry,36-cell inventory JSON. Derived totals: red26,green25,yellow23,blue26. Dimensions/collision shapes remain unchanged.
- Added enabled pools, stable individual IDs, disabled specimen ordering, profiles, explicit extra-set combination, imports/exports and original-stock restoration.
- Added integer-flow preflight and bounded exact color search: global/cell bounds, monochrome, largest-remainder ratios, locks, position domains, adjacency, eleven coordinate patterns and scored preferences.
- Added paged color enumeration, cancellation, checkpoints and honest finite-domain completion reporting.
- Distinguished geometry/color/assembly uniqueness and grouped gallery variations by geometry.
- Added physical-signature reuse for ordinary paint changes, with fresh inventory gates and current color assembly labels.
- Added simultaneous reservations, unique physical allocation, remaining-stock generation and sequential group search.
- Added inventory/color ranking objectives, color-specific BOM and printable text/swatch labels.
- Added non-destructive migration and backups; imported reports remain historical until locally validated.
- Extended regression coverage for stock boundaries, independent brute-force solver comparisons, reuse, migration, worker protocol, allocation and exports. Actual final results are in TEST_RESULTS.md.

## 1.0

Original parametric geometry, hollow arch compound colliders, Rapier dynamics, conservative static and vertical assembly checks, geometric generation, workspace, calibration and offline distribution. Those artifacts remain available separately.
