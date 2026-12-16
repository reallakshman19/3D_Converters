# PU-A1 physical fixture validation — concept and execution plan

## Scope and engineering intent
Owner geometry: larger carrier pipe supports smaller pipe; small pipe contributes vertical payload to member M1; upper/load-bearing nut and locknut below M1 on each carrier U-bolt leg. Do not attribute additional support capacity to a jam nut without evidence. Preserve actual assembly configuration and source-independent inputs. This plan is a proposed experimental design, not completed tests or authorization to perform load testing. Physical tests must be designed and supervised by competent personnel using suitable rated equipment, guarding and an approved loading envelope.

## Why new measurements are needed
The 42 archived app comparisons are reproducible, but there are zero equivalent full pickup assembly experiments. The six new cast-steel domain comparisons are outside the thin-ring range, so they demonstrate applicability limits, not capacity. Field leaf-spring U-bolt data do not supply retained force and nut-seat film studies use the wrong interface. No fitted modulus or friction parameter from the target response will be used for validation.

## Proposed measurement program
| Work package | Independent specimens/configurations | Observables | Necessary inputs |
|---|---:|---|---|
| C03 installed U-bolt | 3 distinct assemblies, 3 repeats each | Incremental signed inner/outer crown and opposed shank strains, left/right retained tension, rotation, permanent set | Actual rod and thread geometry, gauge positions/orientations, tensile coupon E, yield, measured leg force before and after dwell |
| C01 rotational slip | 4 configurations, 3 repeats each | Carrier-relative angle, torque vs angle, first irreversible slip on unload, individual leg force and local contact | Actual bare interface condition, independent coupon friction at representative contact pressure, measured effective contact distribution, no assumed equality of leg forces |
| Carrier shell | 3 configurations spanning measured thickness/mean radius and axial contact width | Diametral displacement, signed inner/outer hoop and axial strain, local indentation, contact footprint | Measured OD/wall map, independent E and Poisson ratio, pressure/end restraints, contact resultant and footprint |
| Nut-seat | 3 controlled tilt conditions, 3 repeats each | Same-interface pressure map, transmitted force/moment, relative tilt and contact area | Actual bore and bearing radius, calibrated sensor, independent stiffness from separate small perturbation |
| M1 / system | Record with each C01/C03 assembly | M1 bending and torsion, local flange strain, external payload, seat opening, force/torque balance | Actual channel section, bolt holes, support locations, load position, nut seating and carrier boundary conditions |

Select actual sizes and test loads from the owner's documented design case and laboratory-approved envelope; no invented loads, dimensions, design allowables or apparatus settings.

## Measurement and reconciliation
- Record raw time series, independent force/torque sensor calibration, zero and baseline, loading/unloading direction, uncertainty, and specimen IDs. Measure retained force independently before and after service steps. Opposed gauges separate axial/bending strain only where their local orientations and section mechanics justify it. Do not compare peak von Mises envelope directly with a signed gauge reading.
- Distinguish reversible elastic response, onset of residual rotation/set, first yield evidence and ultimate failure; ultimate tests are a separate supervised campaign. Do not extrapolate elastic results to fracture.
- At each state, compare actual measured external load and displacement to production outputs with the same boundary conditions. Report signed error, absolute error, uncertainty and observed failure mechanism. Preserve data and reference values before calculating.
- For seat, integrate pressure map to force and moment independently; for shell, distinguish outer vs inner diameter, gauge strain vs displacement, axial boundary and actual footprint. For rotation, distinguish net vector reaction (may be zero) from integrated scalar normal force.
- Save numerical data as versioned JSON/CSV with raw values and units, calibration IDs, source page/figure, specimen geometry, analysis method hash and original artifacts. Load and check in desktop benchmark inspector once independently reviewed, without mutating earlier snapshots.

## Five critical falsifiers and two general falsifiers
1. Gauge sign/location and output quantity agree; compare opposing gauge pairs without substituting an absolute stress envelope.
2. Measured retained preload and independently measured friction are inputs, never back-calculated from the target response.
3. External force/moment equilibrium and contact/resultant conventions close within measured instrument uncertainty.
4. Predicted vs measured mode transitions and deformation are compared with repeatability and uncertainty; thick-ring approximation is explicitly separated.
5. Nut-seat pressure integrates to measured force and moment; zero-pressure lift-off never transmits tensile contact.
6. General: record identity, raw source provenance, units and calibration traceable end to end.
7. General: exact input replay, source snapshot immutability, desktop JSON/CSV consistency and unchanged design workspace.

## Independent reviewer
Read-only review of three levels: desktop record load/check and diagrams; input/output/measurement provenance; independent technical calculation and uncertainty. Report discrepancies and alternative models before recommending any production changes. No merge authorization.
