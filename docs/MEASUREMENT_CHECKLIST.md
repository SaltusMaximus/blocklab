# Physical verification checklist

Record instrument, date, operator, specimen identifier, color, repeated readings and units. Use millimeters for lengths and grams for masses. A tape photograph is approximate evidence; use calipers where possible. Keep raw measurements and changed parameter revisions.

- [ ] Count all100 pieces and reconcile the nine printed geometry totals. Count colors separately for every geometry; unknown color counts remain unset.
- [ ] P01: length, broad width and narrow thickness; repeat on at least3 pieces.
- [ ] P02: all three perpendicular dimensions, verify square end profile.
- [ ] P03: length, width and thickness; distinguish it physically from P02.
- [ ] P04: all three sides; check squareness and whether all20 cubes share dimensions.
- [ ] P05: both perpendicular triangle legs, extrusion depth, actual right angle, point truncation and edge rounding.
- [ ] P06: cylinder axial length; diameters in two perpendicular directions at both ends and midpoint; end-plane flatness.
- [ ] P07: diameter, radius/height from flat edge, extrusion depth; check whether the profile is a true semicircle.
- [ ] P08: outside width and height, extrusion depth, both leg widths, top web thickness, opening radius/shape and its center. Measure narrowest opening clearance.
- [ ] P09: both legs, angle and extrusion depth; confirm right-isosceles identity.
- [ ] Measure chamfers/rounding and note any warped or damaged contact faces. Sharp-edge simulation cannot reproduce unknown rounding.
- [ ] Test P07 versus P08 fit without force; measure clearance over the full insertion path. Record which individual pieces fit. Do not assume matching nominal radii imply clearance.
- [ ] Weigh each specimen or several per type with a digital scale. Enter per-type mean mass only if specimens are sufficiently consistent; preserve specimen variation.
- [ ] Test wood-to-table friction and wood-to-wood friction separately. Raise a clean inclined plane slowly; record the angle at initial sliding. Under quasi-static Coulomb assumptions, μs≈tanθ. Repeat with multiple faces and directions; do not confuse rolling or tipping with sliding.
- [ ] Dynamic friction is not measured by a static incline threshold. Perform a controlled slide experiment if a separate dynamic coefficient is required.
- [ ] Record surface roughness, dust, paint condition, table material, humidity and grain direction; these may affect friction.
- [ ] Build simple two-piece and low-height examples first, recording settling, sliding, tipping and assembly clearance. Enter a physical test record only after performing it.
- [ ] Compare simulations at different time steps and conservative material parameters. Revalidate stored builds after any geometry, mass, friction, solver or tolerance change.

The app's initial±1.5 mm (±2 mm for the two curved profiles) geometry uncertainty values are editable exploratory bounds. They are not measured tolerances, probability distributions or statistical confidence intervals. Replace them with measured variation. The initial wooden density and friction presets are estimates. No construction is “physically tested” until a user supplies an actual test record.
