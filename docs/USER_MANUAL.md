# BlockLab 2.2 user manual

## Construction library

Choose **Construction library** in the top bar or the book icon. Browse 24 different constructions, search names/tags and filter sizes or categories. Each detail provides isometric, front and side views, Project JSON, Parts CSV and printable Assembly HTML. The ten new designs include small, tall, wide and tiered studies. All files work offline.

**Open in workspace** checks current stock and geometry, preserves inventory/settings/reservations, and loads a draft in Advanced. Use **Validate build** before treating it as locally accepted. Its source proof remains recorded history. Downloads remain available when current stock cannot build the selected design. See [CONSTRUCTION_LIBRARY.md](CONSTRUCTION_LIBRARY.md) for the full collection and reproduction instructions.

## Quick create

Choose **pieces per build** and **different builds**, then click **Create different builds**. The app randomly chooses from the enabled physical stock and evolves different arrangements. Results are independent alternatives. In shared inventory mode existing reservations reduce the available stock.

Shape preferences are optional. Raise a weight to favor that quality; weights are relative and do not need to add to 100. Presets provide a starting point and every weight remains editable. Search options choose effort and optionally lock a seed for reproducible runs. Larger builds and more effort can take several minutes. Pause or cancel keeps completed checks; a numerical check may finish before the job stops.

The gallery counts different geometries separately from paint alternatives. Every accepted result must use the exact requested count and pass the same required inventory, physical and assembly checks. Results are the best verified designs found within the chosen search budget. See [EVOLUTION.md](EVOLUTION.md) for details and measured configuration comparisons. The **Advanced** tab keeps all previous generator rules, calibration, inventory, color workflows and exports.

## Inventory

Piece library opens the9×4 matrix. Each cell shows a3D preview, physical total, enabled search quantity, use, reservations and remaining stock. Totals are calculated. Enabled counts cannot exceed physical stock. Disable geometries/colors without deleting physical stock, restore the original set, save profiles, import/export stock or explicitly add sets. Customized and combined stock is labeled.

The physical register lists IDs such as P01-RED-001, shared geometry references, dimensions, mass, material assumptions, availability and project assignment. Identical pieces remain interchangeable in search. A physical ID cannot serve two simultaneous projects. Unsupported per-instance/per-color measured physical overrides remain unproven rather than silently reused.

Dimensions & masses opens the established geometry editor; quantity derives from the matrix. New custom types start with zero stock; supply exact color counts separately. Caliper dimensions, measured mass, arch radius and calibration remain editable. Color requirements never resize pieces.

## Workspace and physical validation

Open Pieces and choose a geometry-color button. Counts show remaining enabled stock. Add, duplicate and recolor enforce stock. Select a piece for coordinates, rotation, color and physical ID; Lock this color constrains the solver. Gizmos snap1mm/15°. Left-drag orbits, right-drag pans, wheel zooms. Standard camera views, frame, wireframe, grid, exploded display and COM/gravity overlays aid inspection. Undo/redo preserves placement history.

Play/Pause/Step runs Rapier for inspection; Reset restores the authored design. Only Validate build can accept inventory, geometry, support, static equilibrium, dynamics, sampled robustness, assembly and reproducibility. Live motion is not a certificate.

## Geometry generation

Set exact count or a min/max range, permitted geometries, geometry minima/maxima/exact counts and spatial limits. Use all enabled pieces requests the actual remaining pool. Requirements are never relaxed silently. Procedural search uses seeded contact placements. Optimize ranks accepted results within budget. Finite enumeration covers only its described upright ground-grid domain. Pause/cancel/checkpoints preserve accurate completion status.

Ranking objectives include stability, height, overall width, inventory use, unused pieces, focused color/geometry use, color balance/diversity/symmetry. They are best-found scores, not global optimum proofs. Specialized houses/animals/vehicles and arbitrary clear-span optimization are outside the current geometry generator.

## Color assignment

Color rules & patterns offers geometry-first (default), constrained, monochrome, multicolor and pattern modes. Set allowed colors, global min/max/exact counts, geometry-color min/max/exact/mandatory/prohibited cells, ratios and preferences. All rules intersect actual enabled stock.

Ratio weights normalize to the piece count. Largest-remainder rounding breaks ties red,green,yellow,blue; five pieces at50%red/50%blue means3red/2blue. Rounded counts are exact constraints. Conflicting explicit exact counts fail instead of changing automatically.

Patterns include alternating, horizontal/vertical bands, gradient, repeating sequence, checkerboard, mirror, rotational, contrast and functional roles. See COLOR_SOLVER.md for coordinate and adjacency definitions. Locks and per-position color domains constrain the current layout. Aggregate preflight cannot certify spatial patterns before positions exist.

Validate once, then Recolor applies one feasible assignment. All feasible variations enumerates a page without regenerating geometry; Next page resumes the assignment checkpoint. Completion is claimed only when the finite domain is exhausted. Optimize colors ranks found assignments under budget and does not claim global optimality. Stock, geometry, lock or hard-rule changes invalidate checkpoints.

Every paint variation receives a new exact inventory check. Physics evidence can be reused only with an unchanged physical fingerprint and trusted actual evidence. Changed pose, dimensions, mass, material or physical validation settings requires revalidation.

## Gallery and simultaneous builds

Accepted records and saved/inventory-invalid drafts are separate. Expand geometry families for color/sequence records; exchanging identical physical IDs does not create a variation. Filters include count, geometry, used/dominant color, distinct-color count, pattern and reservation compatibility. Color enumeration completeness is shown per family.

Independent alternatives may each use all enabled stock. Shared inventory reserves selected validated builds and allocates unique serials. Combined use must fit every geometry-color cell. Additional generation uses unallocated stock. Simultaneous group search validates members sequentially and reserves them before searching for the next. Failure to find a later member preserves earlier valid members and reports an incomplete group, not impossibility. Compatible-group recommendation is greedy, not maximum-cardinality certification.

## Assembly, save and export

Assembly slider/arrows/animation highlights the current piece and downward insertion. Steps identify geometry, actual color, placement, orientation, physical ID and remaining category stock. Every certified forward prefix was independently released in simulation.

Project JSON preserves catalog, active/saved builds, evidence, profiles, reservations, checkpoints, calibration and migration history. Color BOM CSV lists required/available/remaining geometry-color quantities. Printable HTML uses swatches and R/G/Y/B text for black-and-white printing; use browser Print → PDF. PNG, bounding-envelope SVG, OBJ and STL remain available; mesh units are millimeters. Diagrams are not manufacturing/clearance drawings.

Save persists local state and downloads JSON. Open project preserves imported history but requires actual local validation for acceptance. Automatic migration leaves the v1 key and backup intact. Malformed records remain recoverable. Export JSON before moving browsers or changing ports; see MIGRATION.md.
