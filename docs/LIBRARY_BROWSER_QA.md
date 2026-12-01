# Construction library browser verification

The final library was checked in the local app at its actual 874 × 773 browser viewport.

- The header and book icon both opened the library. The complete manifest displayed 24 of 24 designs, while searching the New library tag displayed the ten new designs.
- Searching viaduct with the 25-piece filter returned the expected single design. Searching Pocket with the 1–12-piece filter returned Pocket constellation. Back restored the search and selected size filter.
- The detail preview switched between isometric, front and side views, with matching image labels and bundled download paths. Part counts, dimensions, recorded source evidence and local-validation requirements were visible.
- Project, image, parts and assembly anchors pointed to the expected local assets. Disk-level release checks verify every file, and the HTTP smoke check covers the manifest, catalog, overview and a project/CSV/assembly/PNG/SVG sample. The in-app browser did not return a native download-event handle after clicking a Project JSON link; file receipt was not inferred from that event.
- Open in workspace loaded the real five-piece Pocket constellation project as an UNVALIDATED draft, selected Advanced, exposed Validate build and showed the imported-evidence label in the draft gallery.
- Current stock remained 100 pieces, the existing release duration and robustness settings were unchanged, and all twelve previously accepted structures remained available. Reload retained the library draft without converting its historical evidence into local acceptance.
- The previously active Evolved 50-piece construction 1 was selected again and retained its original 195 mm height and all-gates-passed evidence.
- Visual inspection of small, 25-piece and 50-piece PNGs found no clipping or missing curved geometry. Final previews are 1200 × 800 PNGs with a consistent opaque background. The list introduction was shortened so that more of the first cards fit the laptop viewport.

The screenshot in library-preview.jpg shows the final interface. Temporary preview servers used for verification are separate from the distributable program.
