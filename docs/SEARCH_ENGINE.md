# Search algorithms, color constraints and completeness

Phase II separates arrangement search from color assignment while enforcing exact stock throughout. It implements bounded integer multiset selection, seeded contact placements, a finite ground-grid enumerator, best-of-budget ranking, a dedicated color CSP and sequential shared-stock search. Failed or unevaluated mandatory physical gates never become accepted results.

## Preflight and candidate selection

The active pool is enabled inventory minus explicit reservations. Counts support exact totals, intervals and use-all, with per-geometry minimum, maximum, exact, mandatory and excluded rules. Permitted colors and geometry-color rules further restrict stock. The original set has 100 pieces. Geometric search currently limits requests to 300 pieces for larger configured pools; the validator/persisted workspace support up to 1,000 placements. These are implementation limits, not feasibility guarantees.

Before simulation, integer lower-bound circulation checks total, geometry, global color and individual cell bounds. Monochrome requests, prohibited cells and rounded ratios cannot borrow unavailable stock. V2 stock is exact. Missing custom/legacy color stock is not unlimited: only the explicit legacy compatibility option retains the Phase I unknown-color interpretation, still bounded by geometry totals.

Multiset selection backtracks over integer counts and verifies a legal temporary color assignment. Its state search is bounded; failure to select a combination is not an impossibility proof. Spatial locks, patterns and adjacency are evaluated against actual candidate positions rather than assumed by aggregate inventory preflight.

## Physical arrangement modes

Procedural mode samples upright yaw and contact placements on supported flat bearing surfaces or beside ground pieces. Bridge mode proposes equal-height supports and a crossing beam. Triangle and semicircle tops are not flat bearing candidates. Geometric symmetry reflects placement and orientation independently of color symmetry. A reflected triangle must still satisfy the allowed yaw domain. Bounds, orientations, symmetry and hard quantities are checked again after settling.

Optimization runs the same sampled domain through its attempt budget and ranks accepted results. Scores include height, overall width/span proxy, stability, inventory utilization, unused count, selected-color/type utilization, color balance, diversity and color symmetry. Components are retained. This is best found within the sampled budget, not a global optimum. Span remains overall width rather than clear bridge opening. Multiple weighted physical objectives and a complete evolutionary/beam/branch-and-bound suite are not implemented.

Exhaustive geometry mode has an explicit finite domain: a square ground grid, one upright piece per occupied cell, selected types/colors/yaw angles and an exact count or interval. It supports at most six pieces and eight cells per grid axis. Cell subsets are visited in increasing index, removing placement-order permutations while retaining applicable type/color/yaw assignments. Empty cells are permitted. Stacks, continuous positions, tilt and arbitrary insertion paths are outside this domain.

domainComplete becomes true only after iterator exhaustion. Budgets or cancellation can leave it incomplete. A complete domain without an accepted result means no accepted solution within that domain and configured validation model; it says nothing about unrestricted continuous space.

## Color assignment and variations

For fixed positions, colors.js intersects enabled cell stock, allowed colors, position domains, locks and deterministic patterns. Same-color symmetry/adjacency groups merge variables; different-color adjacency adds graph inequalities. Exact bounded DFS enforces all global/cell bounds and prunes unattainable minima. COLOR_SOLVER.md documents every coordinate pattern and the bounding-envelope adjacency graph.

Ratios use largest-remainder integer rounding, with ties in red, green, yellow, blue order. Rounded counts and explicit exact/min/max rules remain simultaneous hard constraints. Conflicts are reported without changing either request. A feasible inventory assignment is not proof of structural stability.

Default geometry mode deduplicates layouts independently of paint, then stores an available color assignment. Other modes retain the selected color uniqueness. A physical signature caches completed validation only for unchanged geometry, absolute pose, mass distribution, material model, engine and settings. Recoloring repeats inventory checks and refreshes assembly labels. Imported/incomplete evidence, changed parameters and unsupported per-instance or per-color physical differences cannot use this shortcut.

Color enumeration is a separate finite search over an existing fixed arrangement. It is asynchronous, lazy and paged, with a node budget and result limit per invocation. Checkpoints retain DFS cursors, a constraint fingerprint, counters and emitted canonical keys. Pause/cancel returns a resumable partial state. Only actual DFS exhaustion warrants complete:true; a full page may need a final empty page to establish exhaustion. A feasible witness resolves the decision problem without implying enumeration completeness. A bounded run with no witness is not an impossibility proof.

Color scores expose source changes, balance, diversity, mirror agreement and selected-color use. Value ordering prefers existing paint for minChanges, or the selected color for colorUse, followed by preferred colors. Other objectives score discovered alternatives. No score is labeled globally optimal. Exhaustive counts are reduced under the configured equivalence policy, not multiplied by permutations of physical serials.

## Uniqueness and shared stock

uniqueness.js supports geometry (ignores paint), color (includes paint), and assembly (also includes ordered geometric/color placements). Interchangeable logical/physical IDs do not create variants. Global translation, quarter-turn yaw and supported intrinsic shape symmetries are reduced. Mirrors are distinct unless enabled. Arbitrary continuous global yaw is outside this policy. Position quantization defaults to 0.1 mm for deduplication; it is not a manufacturing or penetration tolerance. Assembly keys can store different valid orders, but the planner does not enumerate all orders.

Independent alternatives each receive the full active pool. Simultaneous search reserves each accepted member before searching the remaining pool and allocates unique physical IDs across the group. Earlier members remain available if a later member fails. Sequential search does not prove maximum group size, optimal joint allocation or global impossibility. Members have separate coordinate frames and need distinct clear table areas.

## Worker control and checkpoints

The worker allows one active validation, geometry search, color search or simultaneous-group task; concurrent starts are rejected. Pause/resume/cancel is checked at yields and candidate boundaries, not midway through a numerical step. A validation already in progress may finish before cancellation is observed. UI revision guards prevent accepting results after the relevant geometry, inventory or settings changed.

Geometry checkpoints retain version/configuration and parameter signatures, RNG state, iterator cursor, seen keys, results, rejection records and counters. Resume requires matching inputs and continues the original budget. Color page size and node budget may change on resume, while geometry, stock and hard constraints must match. Trusted local v2 checkpoints can survive reload; old/imported checkpoints and imported physical reports remain historical.

No general 6D motion planner, full friction-cone solve, anatomical hand-clearance proof, animal/vehicle shape matcher or continuous-space completeness proof is claimed. These limits remain explicit.

New-structure search uses geometry uniqueness in every color mode, before and after physical settling. A change of paint alone cannot fill another requested structure slot. The dedicated fixed-layout color enumeration remains color-aware and can return many assignments for one structure. Search policy version 2.0.1 invalidates checkpoints created under the earlier duplicate policy. Exact 25-/50-piece briefs remain exact; distinct accepted results still depend on the candidate budget and all physical gates.
