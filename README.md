# BlockLab 2.2

An offline construction laboratory with exact physical stock, geometric generation, simulation and assembly checks. Quick create adds randomized evolutionary search with optional weighted shape preferences; Advanced keeps the detailed generator, color assignment, shared reservations and calibration.

[Download the ready-to-run BlockLab 2.2 ZIP](https://github.com/SaltusMaximus/blocklab/releases/download/v2.2.0/BlockLab-Library.zip) or [browse the release notes](https://github.com/SaltusMaximus/blocklab/releases/tag/v2.2.0). The ZIP includes the prebuilt app, construction library and bundled physics runtime; this repository contains the editable source, tests, examples and verification evidence.

![Quick create with a verified 25-piece construction](docs/quick-create-preview.jpg)

![Searchable construction library](docs/library-preview.jpg)

## Run offline

1. Extract the complete ZIP.
2. Double-click **Start-BlockLab.cmd** in the extracted BlockLab folder.
3. Open **http://127.0.0.1:5175** in a WebGL-capable desktop browser.
4. Keep the local server open. Ctrl+C stops it.

The launcher uses an existing Node.js20.19+ or22.12+ installation. Dependencies and physics WASM are bundled in `dist`; no package installation or internet is required to run them. An existing static HTTP server can also serve `dist`. Direct file-URL launch cannot run the workers. Set `BLOCKLAB_PORT` if5175 is occupied; local data belongs to its original browser/origin/port.

## Use your physical set

**Construction library** includes 24 different builds, with ten new designs and sizes from 2 to 50 pieces. Search and filter the visual cards, inspect three views, download projects/parts/assembly instructions or open a draft with current inventory and settings preserved. See [the library guide](docs/CONSTRUCTION_LIBRARY.md).

**Quick create** asks for pieces per build and the number of different builds. It chooses legal parts and layouts automatically, evolves randomized candidates and keeps a diverse set of verified results. Optional weighted preferences favor height, width, stacked/cohesive forms, shape variety, symmetry, novelty and stability. New runs use fresh random seeds; Repeat seed reproduces a run. **Advanced** retains the original generator and detailed rules. See [the evolutionary search guide](docs/EVOLUTION.md) for the recommended configuration, measured limits and scoring.

Piece library shows the9×4 matrix: physical, enabled, used, reserved and remaining quantities. `src/inventory.json` is authoritative. Its100 pieces total26red,25green,23yellow,26blue. P02 remains the60×30×30 solid profile; P03 remains the60×15×30 thin profile. Photo-derived dimensions remain estimates.

Color rules & patterns configures exact/min/max colors and geometry-color cells, monochrome, ratios and patterns. Deficits appear before simulation. Ordinary recoloring reuses completed physics only with an unchanged physical fingerprint. All feasible variations explores pages of a finite assignment domain, explicitly marking incomplete searches.

Shared inventory distinguishes independent alternatives from simultaneous builds, allocates unique physical IDs and generates additional members using unallocated enabled stock. Gallery alternatives do not permanently consume stock without reservations.

Phase I artifacts remain separate. The app keeps the old storage key and a backup, preserves layouts and evidence, and flags unavailable colors. Imported evidence remains historical until actual local validation.

## Source and checks

```
npm ci
npm test
npm run build
npm run dev
node scripts/check.mjs
```

Source, lockfile and tests are included; `node_modules` and the Node runtime are not. Regenerate the actual default-duration examples with `node scripts/validate-examples.mjs` after installing source dependencies. Executed test/build results are included.

- [User manual](docs/USER_MANUAL.md)
- [Construction library](docs/CONSTRUCTION_LIBRARY.md)
- [Exact inventory](docs/INVENTORY_V2.md)
- [Color solver and patterns](docs/COLOR_SOLVER.md)
- [Migration](docs/MIGRATION.md)
- [Change log](docs/CHANGELOG.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Limits](docs/LIMITATIONS.md)
- [Executed checks](docs/TEST_RESULTS.md)
- [Photo analysis](docs/PHOTO_ANALYSIS.md)
- [Measurement checklist](docs/MEASUREMENT_CHECKLIST.md)

Physical acceptance retains conservative planar-bearing and downward-insertion limits. Monte Carlo trials are sampled evidence, not real-world tests or guarantees.

## Larger examples and drawings

The reference gallery includes three independent 25-piece alternatives and three independent 50-piece alternatives. Each has a complete report in `examples/large-25.json` or `examples/large-50.json`; `examples/all-examples.json` combines them with the four smaller references and retains full traces. Bundled references load as drafts and require local revalidation before the app treats them as accepted.

New-structure generation counts different geometries. Color variations keep the selected layout fixed and have a separate control. The 25-/50-piece brief buttons set an exact count; the search reports an incomplete budget when it cannot find enough accepted layouts, rather than substituting smaller builds. Large browser snapshots are compressed losslessly to reduce quota pressure; exported project JSON stays portable and uncompressed.

To regenerate after installing source dependencies, run `node scripts/create-large-25.mjs`, `node scripts/create-large-50.mjs`, then `node scripts/aggregate-examples.mjs`. These execute the default physical tests and every assembly prefix. `node scripts/render-construction-views.mjs --input examples/large-25.json --out drawings-25 --modules PATH_TO_NODE_MODULES` exports isometric, front and right-side PNG/SVG documents, project JSON, color BOM and printable assembly instructions. The authoring module directory must contain `sharp`. Use the 50-piece input and a separate output folder for those views. The web app itself does not require sharp.
