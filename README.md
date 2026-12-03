# BlockLab 2.4.0

Build, simulate and inspect geometric constructions using an exact physical inventory. Quick create generates different layouts with optional weighted shape preferences. Competitive creates player targets that share one physical kit. Advanced retains detailed generation rules, color assignment, shared reservations, editing and calibration. The phone interface and explicit offline download support using the generator and full reference library after hosting stops.

[Download the ready-to-run BlockLab 2.4.0 ZIP](https://github.com/SaltusMaximus/blocklab/releases/download/v2.4.0/BlockLab-Competition-2.4.0.zip) or [read the release notes](https://github.com/SaltusMaximus/blocklab/releases/tag/v2.4.0). Extract the complete archive and use **Start-BlockLab.cmd** on Windows with Node.js installed. This repository contains the editable 2.4.0 source, tests, examples and verification evidence. The [older 2.2.0 archive](https://github.com/SaltusMaximus/blocklab/releases/download/v2.2.0/BlockLab-Library.zip) remains available as release history.

![Quick create with a verified 25-piece construction](docs/quick-create-preview.jpg)

![Searchable construction library](docs/library-preview.jpg)

## Install and run the current source

Use Node.js 20.19+ or 22.12+ and a WebGL-capable browser. From the repository directory:

```sh
npm ci
npm run build
node scripts/serve.mjs
```

Open **http://127.0.0.1:5175**. On Windows, **Start-BlockLab.cmd** starts the same server after the build. Keep that server open for ordinary browser use; Ctrl+C stops it. Set `BLOCKLAB_PORT` if 5175 is occupied.

Installing dependencies requires internet access. The production `dist` directory bundles the app, physics WebAssembly and library, and can be served by an existing static HTTP server without Node.js on that host. Direct file-URL launch cannot run the workers. Projects and preferences belong to their browser and original origin/port.

## Phone and offline use

Phone navigation provides **Create**, **Library** and **Menu**, with touch orbit controls and views fitted around the toolbar and caption. See [private phone hosting](docs/PHONE_ACCESS.md) for generic HTTPS deployment instructions.

To retain the app after temporary hosting closes, use a production build over HTTPS. On iPhone, open it in Safari, choose **Share → Add to Home Screen**, then launch the new icon. In that Home Screen app, open **Menu → Save for offline use**. The desktop header offers the same save action. Wait for the complete file and byte verification; opening a page alone does not save the full app.

Before closing temporary access, enable Airplane Mode and turn off Wi-Fi, close and reopen the Home Screen app, then test the library and a small generated build. Confirm the successful test with the host. The saved copy runs locally, but browser storage can be cleared or evicted. Export important project JSON backups. See [the offline phone guide](docs/OFFLINE_PHONE.md) for installation, updates and storage limits.

## Use your physical set

**Construction library** includes 24 different builds, with ten new designs and sizes from 2 to 50 pieces. Search and filter the visual cards, inspect three views, download projects/parts/assembly instructions or open a draft with current inventory and settings preserved. See [the library guide](docs/CONSTRUCTION_LIBRARY.md).

**Quick create** asks for pieces per build and the number of different builds. It chooses legal parts and layouts automatically, evolves randomized candidates and keeps a diverse set of verified results. Optional weighted preferences favor height, width, stacked/cohesive forms, shape variety, symmetry, novelty and stability. New runs use fresh random seeds; Repeat seed reproduces a run. **Advanced** retains the original generator and detailed rules. See [the evolutionary search guide](docs/EVOLUTION.md) for the recommended configuration, measured limits and scoring.

**Competitive** asks for opponents and an exact piece count per player. One opponent means two players including you. Choose **Symmetry / Same build** for identical geometry and colors, or **Non-symmetry / Different builds** for distinct geometries with equal counts; these names compare player targets and do not require mirrored structures. All players share the original 100-piece kit simultaneously, with enabled stock and existing reservations applied. The preflight checks every shape/color cell and never shrinks a requested count.

Select **Create player builds**, then wait for **Ready for all players**. Every target must pass the physical and assembly checks, and the final match must have disjoint physical piece allocations. A partial search is labeled incomplete. Open each player's card in the workspace to inspect its target and parts list. On phones, Competitive is also available through **Menu**. See [the Competitive guide](docs/COMPETITIVE.md) for stock limits, seeds, saving and the scope of the challenge.

Piece library shows the 9×4 matrix: physical, enabled, used, reserved and remaining quantities. `src/inventory.json` is authoritative. Its 100 pieces total 26 red, 25 green, 23 yellow and 26 blue. P02 remains the 60×30×30 mm solid profile; P03 remains the 60×15×30 mm thin profile. Photo-derived dimensions remain estimates.

Color rules & patterns configures exact/min/max colors and geometry-color cells, monochrome, ratios and patterns. Deficits appear before simulation. Ordinary recoloring reuses completed physics only with an unchanged physical fingerprint. All feasible variations explores pages of a finite assignment domain, explicitly marking incomplete searches.

Shared inventory distinguishes independent alternatives from simultaneous builds, allocates unique physical IDs and generates additional members using unallocated enabled stock. Gallery alternatives do not permanently consume stock without reservations.

Phase I artifacts remain separate. The app keeps the old storage key and a backup, preserves layouts and evidence, and flags unavailable colors. Imported evidence remains historical until actual local validation.

## Development and checks

```sh
npm run dev
```

For a local preview of the production build, use `npm run preview`. Run tests and the full verification workflow with:

```sh
npm test
node scripts/check.mjs
```

The recorded 2.4.0 verification passed **313 tests, with 0 failures and 0 skipped**. The full check script also builds production assets and verifies the offline bundle, reference examples and construction library. Browser and server-stop offline checks are recorded separately in [executed checks](docs/TEST_RESULTS.md). Use the production build, rather than the development server, for offline installation.

Source, lockfile and tests are included; `node_modules` and the Node runtime are not. Regenerate the actual default-duration examples with `node scripts/validate-examples.mjs` after installing source dependencies.

- [User manual](docs/USER_MANUAL.md)
- [Construction library](docs/CONSTRUCTION_LIBRARY.md)
- [Competitive mode](docs/COMPETITIVE.md)
- [Phone access](docs/PHONE_ACCESS.md)
- [Offline phone installation](docs/OFFLINE_PHONE.md)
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

## Licensing

Dependency license texts are retained in [third-party notices](THIRD_PARTY_NOTICES.md). This repository does not currently declare a project-wide license for BlockLab itself.
