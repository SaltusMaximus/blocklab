# Quick create browser verification

Verified in the live local preview at `http://127.0.0.1:5176/` with the final Quick create implementation.

- The primary form shows exact pieces per build, requested different builds and a creation button. Shape preferences and search options are optional disclosures.
- Requesting 101 pieces from the enabled 100-piece set disables creation and explains the stock deficit. Restoring 25 enables it again.
- Changing Height to 80 synchronizes the number, slider and displayed value. The Balanced preference preset restores its documented relative weights.
- Clearing a weight leaves a visible validation message and disables creation. Reloading preserves the previous valid preferences, gallery and accepted 25-piece evidence without entering project recovery.
- A fresh browser run with 3 pieces, 2 requested builds, Quick effort and seed 42 completed three planning generations and returned 2/2 accepted constructions after two full proof attempts. The gallery showed separate geometries, individual preference scores and all required gate results.
- A previously completed 25-piece construction still showed all eight gates passed after reload and after selecting it from the gallery. Saved settled rotations retained their evidence signatures.
- The full engineering report opened and closed responsively. Its bounded preview clearly marks omitted traces; full JSON evidence remains available for download.
- Switching to Advanced restored the original brief, geometry and color rules, search parameters, physics settings, color workflows, manual editor controls and validation button.
- The final form was restored to 25 pieces, 3 requested builds, Quick effort, Balanced shape weights and a fresh random seed on the next run. The preview shows a verified 25-piece construction in isometric view.

The earlier live 25-piece browser run also exercised Pause/Resume and editing next-run preferences while work continued. Its progress retained the original request rather than using newly edited fields. Bounded partial searches keep completed results and state the shortfall explicitly.

The separate full-size prospective campaign is documented in EVOLUTION.md: the shipped default found three distinct 25-piece constructions in five fresh full proofs. The smaller browser run checks UI/worker integration; it does not stand in for that full-size evidence. No real-world physical trial was recorded by these checks.

The delivery preview is `outputs/BlockLab-Evolution-preview.jpg` in the parent workspace. Detailed regression and release evidence are in TEST_RESULTS.md and check-summary.json.
