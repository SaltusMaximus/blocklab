# Phase II browser observations

Executed in the actual local app browser on 30 November 2026, using the retained local preview at port 5176. Production HTTP checks at port 5175 are recorded separately in `http-smoke.json`.

- The inventory matrix displayed all 36 geometry/color cells and totals of 100 pieces: red 26, green 25, yellow 23, blue 26. P01 yellow and P06 red each showed one physical piece. An enabled count above its physical count disabled Apply. A request for two yellow P01 pieces showed requested 2, available 1, deficit 1 and disabled Apply.
- The five-piece starter completed every physical and assembly gate. Explicit color enumeration produced 20 assignments of its fixed geometry and a partial-domain label. These are color alternatives, not 20 different structures.
- Two independently validated five-piece gallery alternatives received a compatible shared allocation of ten pieces, leaving 90 enabled. Switching back to independent mode released the reservations. Reference imports remained drafts after the provenance fix; their reservation checkboxes required revalidation.
- The 50-piece brief set an exact count of 50. Reloading preserved that count after the lossless storage fix. The 25-piece preset restored an exact count of 25. Existing saved preferences and records were retained.
- A real browser worker search used exact count 25, category explore, seed 42, budget 12 and target one. It reached one accepted result after eight physical evaluations, showed `Explore study 1` automatically, and displayed 25 placed pieces, 25/100 used and all gates passed. The previous five-piece starter remained available in the gallery and Undo.
- The visible controls distinguish `Generate new structures` from `Color variations of this layout`, including a note that color actions keep the current piece count and positions fixed. Gallery counts distinguish unique structures from variant records.
- After this verification the brief was left at exact count 25, wanted results 3, category explore and budget 24; the accepted 25-piece construction remained on the canvas in isometric view. Requested result counts remain subject to the finite candidate budget and physical acceptance.

The nine views for each set of three 25-/50-piece reference examples were independently inspected for clipping, readability, projection consistency and depth-order artifacts. They passed visual review. These observations and numerical checks are computational evidence; no real-world construction trial was performed.
