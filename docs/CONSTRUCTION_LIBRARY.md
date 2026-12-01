# Bundled construction library

BlockLab 2.2 includes 24 different constructions, with ten new designs added to the original reference collection and verified evolutionary studies. They are independent alternatives: build one at a time from the original physical set.

Open **Construction library** in the top bar or use the book icon on the left. Search names or tags, filter by piece count or category, then select a card. The detail view provides isometric, front and side images, dimensions, part counts and download links.

Each design includes:

- Three exact-mesh PNG views and corresponding annotated SVG documents.
- A portable Project JSON with the source catalog, settings, transforms and recorded proof.
- A parts CSV listing geometry, color, dimensions and quantities.
- Printable Assembly HTML with ordered placement instructions.

The SVG documents contain embedded rendered mesh images with scalable labels; they are not vector CAD models. PNG previews use a consistent 1200 × 800 canvas. All files are bundled locally, so browsing needs no account or internet connection.

| Pieces | Designs |
|---:|---:|
| 2 | 1 |
| 3 | 1 |
| 5 | 1 |
| 6 | 1 |
| 8 | 2 |
| 10 | 2 |
| 12 | 3 |
| 15 | 2 |
| 20 | 1 |
| 25 | 6 |
| 50 | 4 |

**Open in workspace** loads a draft and keeps current stock, calibration, physics settings and reservations. It checks exact geometry-color stock and used geometry dimensions before replacing the active model. The existing model is retained in Undo. The draft appears in Saved / inventory-invalid drafts; opening it does not reserve pieces or erase saved constructions. Advanced opens so that **Validate build** is available.

The source simulations passed all eight gates, ten-second nominal releases, three ten-second uncertainty trials and every ten-second assembly prefix. The ten new designs used ten fresh full proofs, with no prior-proof reuse, and passed 115 assembly prefixes. Their heights range from 75 to about 255 mm. Across the full collection, recorded proofs cover 488 prefixes. Source simulation evidence remains historical when imported; run local validation under the current configuration to accept an opened draft. No real-world experiment is claimed.

The stock badge uses exact type-color counts. If stock is disabled or reserved, the library explains the deficit and keeps downloads accessible. Same-ID custom geometries with different dimensions cannot silently replace the source pieces. The library refuses to open a model while a worker task is active.

For browsing outside the program, open `public/library/catalog.html` from the source checkout, or `library/catalog.html` in the app's bundled `dist` directory. A separate construction-library ZIP contains that catalog, overview image and all design files. No server is needed for the static catalog; importing projects and running the application still use the normal local server.

## Reproduce the library

After `npm ci`, run:

```
node scripts/create-library-new.mjs
node scripts/check-library-new.mjs
node scripts/build-construction-library.mjs
node scripts/verify-construction-library.mjs
node scripts/check.mjs
```

The generation script saves progress and reuses completed proof records when resumed. The builder verifies archived proof signatures before exporting. `sharp` is an authoring dependency for rendering fixed views; users of the prebuilt app do not need it installed. Inventory, geometry, physics tolerances and the acceptance engine are unchanged by adding the library.
