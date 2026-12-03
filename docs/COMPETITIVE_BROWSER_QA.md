# Competitive browser verification

BlockLab 2.4.0 was checked on 2026-12-03 using the final production build under `/blocklab/`, on an isolated local origin. The user's existing workspace origin was preserved.

- The Competitive sidebar tab and trophy navigation button opened the mode. Quick create, Advanced and Pieces remained reachable in the four-tab layout. Phone Menu also exposed Competitive mode.
- One opponent displayed two total players. Fifty pieces each in Same build mode retained the exact request and disabled generation because the matching color-cell capacity is 37, despite 100 total pieces. Switching to Different builds retained 50 each, showed zero spare pieces and allowed a stock-feasible request.
- An actual browser worker run with one opponent, two pieces each, Different builds, Quick effort and seed 42 completed two fresh full physical proofs. The match became Ready for all players, assigned four pieces and left 96 available. The workspace was unchanged until a player was opened.
- Both targets opened separately. Their displayed heights differed (90 mm and 75 mm), both retained exactly two pieces, and all eight acceptance gates were visible as passed. The sidebar could reopen and switch targets without stuck disabled controls or loss of match readiness.
- Reloading the app retained the unchanged local match as ready after joint stock and physical fingerprint rechecking. It did not run a new generation to do so. Imported-match demotion is separately covered by project-boundary tests.
- A second actual browser run with two opponents, two pieces each and Same build mode produced three jointly allocated players. The display showed one fresh prototype proof, three completed players, six assigned pieces and 94 remaining. All three expanded parts lists were identical: one red P02 and one yellow P09 per player. The third player's model opened with all eight gates passed.
- A 390 by 844 viewport verified phone menu/drawer access, the four tabs, player cards, stock feedback and viewport framing. The temporary override was reset and the test tab closed afterward. No browser console errors were captured.

The full automated run passed 313 tests, production build, offline asset verification and the existing 24-entry library distribution checks. Engine tests additionally cover original serial caps, reservations, genuinely distinct geometry, fresh-only proofs, cancellation/partial results, pause/resume and weaker-setting rejection. Browser runs used ten-second nominal releases, three uncertainty trials and ten-second proofs for each assembly prefix.

No real wooden construction or physical phone multiplayer test is claimed. This is a physical shared-kit challenge planner, with local browser calculation rather than network player rooms.
