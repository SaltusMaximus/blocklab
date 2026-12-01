# Phase I to Phase II migration

This is an upgrade of the existing application. The original Phase I distribution remains separate and is not overwritten by the Phase II package. Dimensions and the rigid-body model are unchanged by ordinary inventory and paint updates.

The application reads `blocklab-project-v2` first, then `blocklab-project-v1`. Before v1 migration it writes an additive `blocklab-phase1-backup` containing the exact original JSON. The v1 key is never overwritten or removed. If quota prevents another backup, the original v1 key remains available. New saves use the v2 key.

Browser storage belongs to its browser and origin, including the localhost port. Use the original port5175 to find earlier work automatically, or export the old JSON and use Open project. Failed loads retain recovery text. Malformed gallery entries are quarantined with their raw records while valid siblings remain usable; nothing is silently deleted.

Known P01–P09 definitions retain dimensions, measured masses, positions, orientations, colors, physics metrics, assembly sequences and physical test history. Former unknown color stock receives the authoritative matrix unless explicitly marked custom. Unknown/custom legacy geometry with incomplete color counts retains its original stock as historical inventory and is disabled until exact stock is supplied. No color distribution is invented.

Every construction gets inventory version2.0 and a fresh geometry-color check. Unavailable layouts remain unchanged and become inventory-invalid. A repair proposal may be recorded, but recoloring requires an explicit user action.

Actual local physical evidence can be reused only if its physical and assembly gates passed, the engine/settings match, and its physical fingerprint is unchanged. This includes geometry, absolute placement, orientation, mass/material assumptions and validation settings; ordinary paint, stock and interchangeable IDs are excluded. Inventory is always rechecked and assembly text regenerated for actual colors.

Changed physical properties require revalidation. Unsupported per-instance or per-color physical overrides remain unproven. Imported reports are retained as history and never trusted as simulations until actual local validation, even if the JSON claims otherwise. Old/imported search checkpoints remain historical; trusted local v2 checkpoints may resume after signature verification.

Export project JSON before moving browser profiles or changing ports. It includes migration reports, preserved history and quarantined records.
