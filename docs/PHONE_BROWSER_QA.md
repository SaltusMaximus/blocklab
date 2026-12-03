# Phone browser verification

BlockLab 2.2.1 was checked on 2026-12-02 using a temporary 390 by 844 browser viewport. These are browser viewport checks, not a claim of testing on a physical iPhone. Temporary viewport overrides were cleared and test tabs closed afterward.

- Create opened the controls drawer, its explicit Close action returned to the workspace, and Menu exposed Advanced, Pieces, inventory, calibration, import, save, export and help. Desktop controls remained present after restoring the normal viewport.
- Quick create generated an exact five-piece alternative that passed all required gates. The final production build repeated this check under `/blocklab/`, verifying the bundled worker and physics runtime with a relative URL prefix. No browser console errors were captured.
- Library loaded all 24 designs. The 50-piece filter returned four designs. Search uses the full width, with size and category selectors sharing the next row. The detail view used prefixed local image, project, parts and assembly links.
- The fifty-piece courtyard opened as a historical draft, retained fifty pieces, and did not become accepted from imported evidence. Its Isometric, Front and Side views fit the phone canvas. The final framing reserves measured toolbar and caption strips so the tall Side view remains visible between them.
- Camera projection tests independently checked actual fifty-piece mesh vertices in phone and desktop dimensions, including rotation, view changes, Frame, resize and asymmetric overlay strips. Reset regression coverage keeps Quick noneditable after live physics and restores editing in Advanced.

The final full suite passed 238 tests with no failures. Production build and distribution verification passed, including 24 distinct library geometries, 72 views and the preserved source proofs for 488 assembly prefixes. See check-summary.json and test-results.tap.

The private host's live HTTPS route requires its administrator to activate Tailscale Serve. Final remote HTTPS and phone connectivity checks are separate from this local browser record. The app stores projects separately in each browser; no cross-device synchronization was introduced.
