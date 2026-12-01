# Exact physical inventory, version2.0

`src/inventory.json` is the single authoritative9×4 stock table supplied in the PhaseII brief. `src/catalog.js` maps those IDs to the existing PhaseI geometry definitions and derives every physical row total from the cells. No dimensions, mass assumptions, shapes or physics parameters were changed to meet color requirements. P02 maps to the existing60×30×30 solid profile; P03 maps to the60×15×30 thin profile. The length90 long profile remainsP01.

The original physical inventory has100 pieces,9 geometries and36 nonzero geometry-color cells. Programmatically derived color totals are red26, green25, yellow23 and blue26. Initial stock is checked when `inventory.js` initializes, including catalog consistency. The original JSON is exported as a deeply frozen value and cannot be modified by an enabled-pool edit.

## Physical stock and the search pool

Each runtime catalog row has `quantity` (the physical row total), `colorInventory` (physical red/green/yellow/blue counts), and `colorEnabled` (enabled counts no larger than the corresponding physical cells). Disabling a geometry or color changes the search pool without erasing physical stock. `inventoryTotals(catalog)` reports physical totals; `{enabled:true}` reports the enabled pool. The `categories` field counts nonzero cells and `geometryTypes` counts nonempty geometries in the requested view.

`validateInventory` rejects inconsistent row totals, unknown colors, fractional/negative/nonfinite stock, enabled counts exceeding physical stock and duplicate type IDs. `inventoryCheck` enforces total, geometry, global color, geometry-color cell, logical-ID and physical-ID limits independently. Deficits carry scope, requested count, available count and shortage. Examples: two yellowP01 pieces fail because only one exists; six blue cubes fail because only five exist. Inventory validity says nothing about equilibrium or assembly feasibility.

All new/default rows require all four explicit cell counts. `{legacy:true}` is an intentional compatibility escape only for custom PhaseI catalogs with unknown cells; known cells and geometry limits remain hard constraints. It is not the default for the PhaseII inventory. Do not use a missing cell to imply unlimited stock in a new profile.

## Independent alternatives and simultaneous reservations

Independent alternatives do not reserve one another. Calling the allocator for two independent projects may therefore produce the same physical serials; they represent separate potential uses of the same set.

In simultaneous mode, pass every participating project to `allocationSummary(catalog,projects)`. A project has a unique `id` or `projectId` and an `instances` array. Logical instance IDs are scoped to their project, because independently generated records commonly reuse names such as `piece-1`. Physical identities are unique across the combined group. The result includes allocated projects, used totals and a remaining effective catalog. An oversubscribed group returns `passed:false` and `remainingCatalog:null`; it is never silently clamped or partly committed.

`effectiveCatalog(catalog,reservations)` returns a cloned pool whose `quantity`, `colorInventory` and `colorEnabled` are enabled-minus-reserved capacities. It throws if reservations conflict. Its physical metadata and allowed serial lists preserve identities in the remaining pool. Applying it again without additional reservations is idempotent; layers must not subtract the same reservation twice. The active physical catalog itself is never mutated. The effective catalog is suitable for the search/color engines, while the physical catalog is the source for the dashboard, full register and stock profile.

## Physical identities and the register

Serials use `geometry-COLOR-number`, such as `P01-RED-001` and `P04-BLUE-005`. They are software identities; the photographs do not show manufacturer serial labels. A user can mark pieces with these serials when tracking particular specimens. Serials are assigned deterministically in stock order and do not create search permutations for interchangeable pieces. Combining sets appends serials and preserves previously disabled specimens through an explicit availability ordering; profile export/import retains that ordering.

`allocatePhysicalIds(instances,catalog,reservations,projectId)` preserves each logical `id` and valid existing physical assignments. It reserves every explicitly supplied identity before allocating unspecified slots. It rejects reused, nonexistent, mismatched-type, mismatched-color or disabled identities. Recoloring should explicitly clear the previous physical ID before obtaining an identity from the new color cell; the allocator will not silently reinterpret an old red serial as blue. Count-based enabled pools initially use the firstN serials of each cell. Increasing a physical cell appends serials; reducing it invalidates serials outside the new range and must be checked against assignments.

`physicalPieceRegister(catalog,settings,allocations)` yields one record per actual physical slot—100 for the original set and200 after adding another full set. Records contain physical ID, geometry/type/color, geometry reference, dimensions, estimated/measured mass, material assumptions, availability, project assignment, logical instance ID and current pose. Unplaced poses and project assignments are null. Disabled slots remain in the register. Optional per-serial `physicalOverrides` are retained explicitly; they do not acquire physics validation merely by appearing in this register. Any unsupported per-piece physical differences must remain unproven in the validator.

## Profiles, restoration and additional sets

`exportInventory` returns a JSON-serializable version2.0 profile containing physical counts, enabled counts, derived totals and metadata. `importInventory` accepts that object or a JSON string. It validates every cell and declared total, requires existing geometry definitions, and preserves their dimensions/masses. A profile is a stock definition, not an instruction to change geometry. Missing profile rows become zero-stock rows rather than deleting geometry definitions. Unknown geometry IDs are rejected until a corresponding definition exists in the library.

`restoreOriginalInventory` restores exactly the authoritative100-piece stock, while preserving measurements for existing types and retaining custom geometry definitions at zero stock. If a standard geometry definition was previously removed from the library, restoration reinstates its PhaseI default definition. No saved construction is deleted by this helper; a construction using a now unavailable custom type must be flagged by the caller.

`addPhysicalSets(catalog,n)` addsn explicitly user-declared original sets, deriving all counts from the central table. `combineInventories` adds profile or catalog stocks. Catalogs with the same ID but differing shape/dimensions/measured mass cannot merge silently; use distinct geometry IDs for physically different pieces. Original-stock restoration remains available. Customized totals do not claim that additional pieces were present in the photographed box.

## Executable coverage

`tests/inventory.test.js` covers the supplied stock boundary cases, original totals, enabled subsets, malformed inputs, global shortages, unique identities, simultaneous conflicts, independent alternatives, deterministic allocation, effective-pool idempotence, complete physical records, measured override checks, profile round trips, restoration and extra sets. The overall test report records actual executed results separately. The color solver, uniqueness, migration and physical-reuse tests live in their respective suites.
