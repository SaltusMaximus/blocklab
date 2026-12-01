# Assumptions and limits of BlockLab 2.0

Phase II adds the exact user-supplied geometry-color table, bounded color solving, physical-evidence reuse, profiles, reservations and migration. No new complete-set photographs were attached to the Phase II message, so its counts are authoritative user input rather than a new independent image count. Inventory constraints are exact; dimensions and material properties retain their Phase I uncertainty.

Color feasibility is not structural feasibility. Percentage rounding follows the documented largest-remainder policy. Spatial patterns and the adjacency graph use documented coordinate/bounding-envelope rules, not a claim of full curved contact analysis. Color enumeration is complete only for the specified finite domain after actual exhaustion; budgets/pages/cancellation remain partial.

Color optimization ranks discovered assignments and does not prove a global optimum. Compatible simultaneous groups are recommended greedily or searched sequentially; maximum group cardinality is not proved. Member coordinate frames are separate; place the resulting constructions in distinct clear table areas. Shared stock is enforced, not a global multi-project motion planner.

Per-instance and per-color physical differences not implemented by the engine are explicitly rejected/unproven; the app does not reuse a homogeneous-paint certificate for them. An appropriate physical model and renewed simulation would be required. Unique physical serials and disabled specimen order are supported; color alone does not establish measured mass or friction differences.

This is working software with actual physics, search and tests. It does not implement every open-ended research ambition of the master brief. Unsupported cases are rejected or marked unproven instead of silently certified.

## Measurement and physical evidence

- Packaging establishes geometry totals; the Phase II user table supplies exact color counts. Photo dimensions have1.5–2mm provisional uncertainty metadata, not statistical confidence intervals or measured manufacturing tolerances. Default Monte Carlo dimensional error is a separate editable value and does not exhaust that uncertainty envelope.
- Wood density650kg/m³, friction presets, restitution and uniform mass distribution are estimates. Measured mass overrides are supported. Paint, warping, elasticity, individual defects and edge rounding/chamfers are not modeled; ideal sharp edges are explicit assumptions.
- The semicircle/arch fit is unmeasured. Equal initial radii do not establish a real clearance fit.
- No real-world experiment was conducted. User-reported trials are recorded separately and are not independent experimental certification.

## Physics, static certification and robustness

- Rapier is a numerical rigid-body model, not an exact proof of physical behavior. One Coulomb friction coefficient is implemented per contact pair. Independent static/dynamic coefficients, explicit rolling resistance, compliance, contact stiffness calibration, surface texture and environmental vibration are not modeled.
- Static certification covers upright/yaw-rotated planar horizontal supports. It solves nonnegative vertical contact forces with per-body force/moment residual checks and loaded support margins. Arbitrary tilted, curved or friction-dependent contacts have no general3D friction-cone certificate and remain unproven.
- Dynamic validation10s by default, bounded motion and penetration monitoring, low numerical contact error, no artificial supports. Tests also exercise timestep refinement. Every new result is not automatically rerun under a second solver; users can revalidate changed settings.
- Default three Monte Carlo trials give limited sampled evidence. They perturb placement, rotation, dimensions, friction and mass within configured error values. There is no guarantee for every perturbation, cumulative user placement error, large disturbance or unspecified vibration. Tilt can be configured, but a nonhorizontal table is outside the flat-bearing static certificate.
- Force diagnostics are static vertical estimates, not full real-time contact-force arrows or a nonlinear friction-cone solve. Only displacement is plotted in live UI; energy/velocity traces are available in evidence JSON.

## Assembly

- Certifies conservative collision-free downward insertion using swept bounding volumes and physically simulated forward prefixes. Because envelopes are conservative, some routes through arch openings can be falsely rejected.
- No arbitrary6DOF path planner, reverse-assembly search, anatomical hand/gripper clearance, two-hand or temporary-support construction mode is implemented. Accessibility is geometric vertical access, not an ergonomic certification.
- Assembly playback shows released step poses, not a continuous hand animation. Printable diagrams are labeled envelope schematics; correct curved profiles/orientations are in3D.

## Generation and optimization

- Procedural contact placements plus seeded sampling and ranked optimization are implemented. This is not a complete evolutionary/beam/branch-and-bound/CAD-shape-matching suite. Categories are tower, wall, bridge and explore; animals/vehicles/letters etc. are not specialized generators.
- Optimize returns best found under budget, not a proved optimum. Width is overall bounding width, not clear bridge span or enclosed-space optimization. Multiple weighted objectives are not implemented.
- Exhaustive mode is only the documented finite upright ground-grid domain. It cannot enumerate unrestricted continuous3D arrangements. Candidate budgets, requested result limits or cancellation may terminate before domain completion.
- Deduplication recognizes global translation, quarter-turn yaw, interchangeable IDs and supported primitive symmetries. Geometry/color/assembly levels are distinct; mirror equivalence is optional. Arbitrary continuous global yaw is outside the finite equivalence policy.
- All100-piece constructions are permitted by configured counts, but finding and validating them can be expensive and is not guaranteed. Single-worker execution; no worker pool or broad performance claim.

## User interface and persistence

- Desktop browser is the primary environment. Numeric editing and one selected piece at a time are supported; group selection, arbitrary face alignment, drag-from-library onto surfaces, general surface snapping and collision/force overlays are not fully implemented.
- Lighting and shadows have fixed visual defaults. The frame view and standard camera views are supported; a separate lighting editor is absent.
- LocalStorage instead of IndexedDB, with browser quota limitations. Project JSON is the durable export. No backend, cloud account, collaboration or remote project store.
- PDF is via browser print of exported HTML; it is not a native PDF-generation engine. OBJ/STL are ideal render meshes in mm. A local HTTP server and existing Node/Python or equivalent runtime are required; the ZIP bundles application dependencies but not the operating runtime.

Read TEST_RESULTS.md for what was actually executed. No claim of complete engineering-grade or exhaustive physical certification is made beyond these explicit supported gates and settings.
