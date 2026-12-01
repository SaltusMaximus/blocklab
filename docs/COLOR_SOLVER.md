# Exact color assignment and uniqueness

The solver reads geometry-color stock from the central inventory module. All 36 default categories are exact. It honors `colorEnabled` and an already reduced `effectiveCatalog` without subtracting reservations twice. Independent designs receive independent assignments; physical ID allocation belongs to the inventory manager. A recolor proposal removes stale `physicalId` values, keeps logical IDs, positions, rotations and all geometry/physics properties, and never mutates the source. Applying a proposal is an explicit UI action.

## Feasibility and hard constraints

`analyzeColorFeasibility(countOrInstances, catalog, config)` first creates an integer lower-bound circulation: source → geometry → color → sink, with an exact total-flow edge. Geometry edges enforce enabled row capacity and optional `allowedTypes` / `typeRules` minima, maxima, exact, mandatory and excluded settings. Cell edges enforce physical geometry-color stock and cell minima/maxima/exact requirements. Color edges enforce global color bounds. A successful circulation is an integer inventory witness, not a physical construction certificate. Fixed instances make every geometry edge an exact selected count. Unknown custom/legacy color stock is rejected by default; `legacyUnknownColors:true` explicitly enables the Phase I unknown-color compatibility interpretation, bounded by the geometry total.

With actual positions, domains intersect stock, allowed/excluded colors, per-position restrictions, user locks and deterministic patterns. Same-color symmetry and adjacency groups are merged. Different-color adjacency becomes a graph inequality. Exact backtracking orders groups by domain size, group size and graph degree; stock upper bounds and attainable lower bounds prune branches. No hard constraint is relaxed. A finite exhausted domain proves color infeasibility. A node-budget limit reports unresolved feasibility. Count-only analysis cannot decide a spatial pattern before positions exist; it reports aggregate feasibility with `complete:false` when position constraints remain.

`assignColors` is synchronous and returns the first exact feasible witness within the node budget. Its `complete:true` means the feasibility decision was resolved (a witness exists, or the finite domain was exhausted). `stats.enumerationComplete` separately records whether all assignments were enumerated. On a budget limit it returns `passed:false, complete:false, reason:'budget-exhausted'`; this is not an impossibility proof. The analyzer returns `passed:true, complete:false` for an unresolved bounded check so the UI can continue without declaring a false contradiction.

Constraint conflict records include a code, message, and requested/available/deficit values where meaningful. Suggestions describe local changes and are never applied automatically. A deficit suggestion is not a claim that all coupled constraints can be repaired with that single change.

## Ratio rounding

Ratios are nonnegative relative weights, normalized by their sum. For an exact total N, compute N·weight/sum, take floors, then assign remaining units to the largest fractional remainders. Ties follow the authoritative color order: red, green, yellow, blue. Thus five pieces at 50% red / 50% blue become three red and two blue. All four rounded counts are displayed. Rounded ratios act as exact constraints alongside explicit exact/min/max rules. Contradictory exact quantities are reported, never overwritten.

## Coordinate pattern domain

Y is up. Deterministic position order is increasing Y, X, Z, geometry ID, then original input index for exact ties. Bands are the ranks of distinct center coordinates rounded to `symmetryToleranceMm` (default 0.1 mm); zero tolerance uses a 1e-8 mm numerical floor. Patterns constrain colors only and never move or rotate pieces.

| Pattern | Hard assignment rule |
|---|---|
| none | No additional spatial restriction. |
| alternating | First two distinct sequence entries repeat in position order; fewer than two distinct entries is a conflict. |
| sequence | The full sequence repeats in position order; repeated entries are preserved. |
| horizontal | Equal center-Y bands share a sequence color; bands increase with Y. |
| vertical | Equal center-X bands share a sequence color; bands increase with X. |
| gradient | The ordered positions are split into contiguous sequence-color groups by floor(rank × number of colors / N). |
| checkerboard | Sum of the X/Y/Z band ranks, modulo sequence length. Two entries give a usual parity checkerboard. |
| mirror | Reflect center X around the midpoint of minimum/maximum center X. Corresponding positions must share color. A missing partner is a conflict. |
| rotational | Rotate centers in XZ around their min/max center midpoint by 360/order degrees, default order four. All resulting orbits share color; missing partners conflict. |
| contrast | Long horizontal boxes (`x > 1.7y`) use sequence index zero, other supports index one, arches/triangles/semicircles index two, modulo sequence length. Explicit `instance.role` can override the role classification. |
| functional | Sort distinct explicit/inferred role labels alphabetically, then map each role to the corresponding repeating sequence entry. |

Color symmetry compares spatial positions, independently of geometric symmetry: corresponding positions may contain different geometries. `symmetryToleranceMm` controls partner matching. The underlying geometry still requires its own physical validation.

Default adjacency is **near external-bounding-box adjacency**: oriented piece bounding boxes are projected to world-axis extents; separation must be within `adjacencyToleranceMm` (default 0.5 mm), with at least one face interval within that tolerance. This is a documented pattern graph, not a claim of actual curved/concave collision contact. For a measured or physics-derived contact graph, supply `adjacencyEdges:[[instanceId,instanceId], ...]`. `same` merges connected vertices; `different` imposes pairwise inequalities. An odd cycle with two allowed colors is rejected by exact search.

## Enumeration, checkpoints and optimization scores

`enumerateColorAssignments` is async, lazy and paged. `limit` bounds returned unique results per invocation; `budget` bounds explored assignment branches per invocation. It yields to the event loop, supports pause/cancel callbacks, and returns a JSON-serializable checkpoint on any incomplete page. The checkpoint contains a configuration fingerprint, explicit DFS branch cursors, partial assignment, accumulated counters and canonical keys already emitted. A changed geometry, position, stock, lock, pattern or other hard constraint invalidates it. Page size and budget may change when resuming. Resume never restarts silently or re-emits an earlier key. Retaining all discovered keys can consume memory in very large enumerations; exhaustive domains can still grow exponentially.

`complete:true` from enumeration is used only after the DFS has exhausted its finite assignment domain, including pruned branches. A page limit, budget or cancellation returns `complete:false` with its precise reason. It does not claim all variations were found. A final empty page may be needed to establish completion after a full result page.

Scores expose changes from the source, distinct-color count, squared count imbalance, mirror agreement and selected-color utilization. First-solution value order prefers preserving existing colors for `minChanges`, and the selected color for `colorUse`, then preferred colors and authoritative palette order. Other objectives score discovered alternatives; they do not claim global optimality. `score.optimal` is always false. Consumers can rank the discovered finite collection, while all inventory/pattern restrictions remain hard constraints.

## Uniqueness

`canonicalHash` preserves the Phase I call signature. `constructionKey` adds geometry, color and assembly levels. Geometry ignores paint; color includes it; assembly also includes the ordered identities of geometric/color placements, resolved from step references to positions, not physical or logical ID strings. All levels ignore permutations of interchangeable IDs. Global translations and quarter-turn yaw are canonicalized; arbitrary continuous yaw is outside this finite equivalence policy. Mirrors are distinct by default and opt-in equivalent. Actual convex geometry vertices identify intrinsic box/arch/semicircle symmetries; cylinder orientation uses its unoriented axis. Individual physical overrides remain part of the key.

Small exhaustive cases are checked against an independent brute-force color-string reference in `tests/colors.test.js`. Tests also execute stock counterexamples, ratio conflicts, symmetry parity, adjacency graphs, all patterns, locks, pagination, JSON checkpoint recovery, cancellation and uniqueness levels.
