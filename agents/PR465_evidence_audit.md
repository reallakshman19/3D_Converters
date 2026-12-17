# FEA Workbench: what the evidence supports

Audit date: 2026-12-16. Mechanics baseline: `f9fec560d65443ce3f3daa89dfbd177eecb4b038` (draft PR #465).
Scope: the seven editable Workbench checks, their two static installations, and reference data wired to those checks. This is not acceptance of PU-A1 or CL-A1 for field loading.

## Decision

**The only measured dataset replayed by the Workbench is cast-steel ring diameter spread, and the comparison is conditional. No reviewed editable check has matched experimental validation of a complete clamp/support or an output-level capacity rating.** The 35 catalog cases consist of 13 analytical checks, 16 controlled numerical checks and 6 conditional comparisons. No published-FEA comparison is wired into this catalog. The counts are reference replays, not test specimens or statistically independent observations. “Not established” is a finding about evidence reviewed and wired here, not a claim that no relevant experiment exists.

- **Analytical verification:** comparison to an independently derived equation for the same idealized load case and reported quantity.
- **Controlled numerical verification:** a sign, limit, equilibrium, continuity, convergence or cross-mode check. Passing it does not establish the measured magnitude.
- **Published FEA comparison:** another calculation, not a measurement. Some source material elsewhere in the repository includes published modelling, but none is a matched Workbench result in this catalog.
- **Conditional measured comparison:** actual measured readings were replayed, but geometry, material, boundary conditions or observable equivalence limit the inference.
- **Matched physical validation:** comparable specimen, input history/boundaries and output with calibration/uncertainty. None found in the reviewed editable scope.

## Seven-check coverage

| Editable check | What was actually checked | What remains unverified against a measurement |
|---|---|---|
| Pipe Ring | Uniform-pressure radial displacement and radial/hoop stress profiles vs Lamé; diametral loading vs inner and outer measured spread from two historical rings. | Pressure-test strain and displacement; platen footprint, Poisson ratio, thickness-direction restraint, unloading history, peak stress and transfer to an installed clamp. |
| Split Clamp | Signed guide force and moment with balanced and unequal prescribed cut loads; independent pipe-pressure trial is not assembled contact. | Measured guide reactions, displacements or strain for the same cut loads/restraints. Inputs are not predictions of bolt preload. |
| Normal Contact | Zero normal force at open points, symmetric spring forces at symmetric closure, signed closure and contact-law verification. | Retained left/right preload versus measured closure, seating footprint or contact pressure distribution and lift-off onset. |
| Rotational Slip | Prescribed twist reversal, zero friction, open contact, scalar Coulomb bound, and rebuilding the nodal installation. | Matched signed torque-angle curve and first irreversible slip; slip-node map and holding torque. |
| Combined Slip | One shared vector cap, pure-axis and zero-axial parity controls, signed motion and accepted prefix. Matched installation/rotation/combined run is a numerical contrast only. | Measured paired axial/twist and axial-force/torque histories on the same installation; onset and spatial slip. Separate uniaxial tests do not validate interaction. |
| Local Structure | Signed fixed-root reactions vs statics and mean ear/web tip motion vs elementary beam. Reversal, doubled width, zero load and displacement mesh refinement controls. | Gauge strain and tip motion on matched loaded strips. Peak integration-point stress and weld behavior are not measured. |
| Joint Geometry | Prescribed hole traction wrench vs statics; tapered gusset root actions and variable-section beam tip estimate; travel-driven pin separation, engagement and nonconvergence. | Matched hole strain or elastic pin force–travel/contact footprint, and matched gusset deflection and local strain. Prescribed pressure is not solved pin contact. |

Some analytical catalog references are for benchmark-only weld-strip and bonded-fillet paths, not editable Workbench functions. An unresolved run or a reference row with null target is not a pass. Geometry prefill and exact save/reopen show data fidelity, not physical accuracy.

## Replayed readings and ±10% target

Sources: [Ring A, printed p. 71](https://www.govinfo.gov/content/pkg/SERIALSET-06627_00_00-002-0404-0000/pdf/SERIALSET-06627_00_00-002-0404-0000.pdf#page=105), [Ring B, printed p. 72](https://www.govinfo.gov/content/pkg/SERIALSET-06627_00_00-002-0404-0000/pdf/SERIALSET-06627_00_00-002-0404-0000.pdf#page=106). Independently transcribed the published means, preserving their original rounding: reported spread is horizontal compression magnitude plus vertical extension. Multiply inches by 25.4; load is the increment above 1,000 lbf, converted at 4.4482216152605 N/lbf. Ring B at 75,000 lbf follows unloading and retains the published datum; no guessed reset or fit was applied. These are six load states on **two** specimens.

| Specimen and published load | Outer measured → calculated, mm | Error | Inner measured → calculated, mm | Error |
|---|---:|---:|---:|---:|
| A, 10,000 lbf | 0.11430 → 0.10031 | −12.24% | 0.08636 → 0.09690 | +12.20% |
| A, 20,000 lbf | 0.18542 → 0.21176 | +14.21% | 0.17780 → 0.20456 | +15.05% |
| A, 30,000 lbf | 0.30988 → 0.32322 | +4.30% | 0.28448 → 0.31223 | +9.75% |
| B, 25,000 lbf | 0.18542 → 0.13191 | −28.86% | 0.10414 → 0.12052 | +15.73% |
| B, 50,000 lbf | 0.36322 → 0.26932 | −25.85% | 0.22606 → 0.24606 | +8.85% |
| B, 75,000 lbf | 0.52070 → 0.40673 | −21.89% | 0.33274 → 0.37161 | +11.68% |

**3/12 readings** are within ±10% (1/6 outside-diameter readings and 2/6 inside-diameter readings). Only A at 30,000 lbf puts both readings inside the target. Removing the history-sensitive B 75,000 lbf row does not rescue the result: **3/10** remain within target. The largest error is **28.86%**. This does not establish “90% accurate,” provide a safe load, or justify a blanket adjustment. In this audit, a signed percent is (calculated − measured) / measured. Zero-target controls are reviewed by absolute residual, not percent error.

For comparison, the production plane-stress annulus at the controlled Lamé inputs matched predicted bore/outer radial displacement within 0.1%; the max relative difference across the 12 averaged hoop and radial stress bins was 0.042% and 4.10% respectively. Those bins are compared at their mean radii, not treated as measured stress or surface peak stress. The signed Local Structure ear example was −0.379915 mm vs −0.380952 mm by beam formula; the eccentric bolt-hole root moment was −28,089.465 N·mm, within 0.02 N·mm of integrated-load statics. These are analytical checks, not experiments.

## Screened evidence and next measurements

1. **Normal Contact first.** The [SMiRT-21 pipe-clamp experiments](https://repository.lib.ncsu.edu/server/api/core/bitstreams/f974b92c-7c52-4521-a81c-d7ffeb1a712a/content#page=3) instrumented the clamp and studs during preload. The reported procedure targeted stud preload via incremental tightening; do not compare a prescribed closure directly with tightening torque or assume the same geometry. Qualify the original dimensions and loads, actual closure or a documented compatible installation protocol, effective spring stiffness, gauge positions, and calibrated observations. Otherwise use an instrumented representative joint. Preserve signed left/right force against closure and pipe/clamp strain or measured contact footprint. This is first because both slip checks use the rebuilt installation.
2. **Then match twist, then paired motion.** [BSEE TAP 273, §9.4 and Fig. 9.17](https://www.bsee.gov/sites/bsee.gov/files/tap-technical-assessment-program/273aa.pdf#page=91) contains a reported moment/slip experiment on a stressed grouted T-joint; the bending-driven grout/stud load path is not the editable bare prescribed-twist model. Keep it as a source lead, not a numerical oracle. [HSE RR031](https://www.hse.gov.uk/research/rrhtm/1-100.htm) is an indexed neoprene-lined test report; original combined histories were not obtained in this audit. For a matched comparison preserve actual retained preload, liner/surface treatment and separately characterized friction. Record signed torque and axial force alongside both movement histories; do not tune friction to the data being scored.
3. **Separate stress/geometry validation.** [Tolbert and Hackett’s pin-loaded lug experiments](https://ej.aisc.org/index.php/engj/article/download/1289/1288#page=1) report clearance effects and elastic stress observations. Their tested constraints, measurement paths and pin loading must be mapped before comparing; ultimate capacity data and local measured shear do not validate the Workbench’s peak equivalent stress or travel-controlled pin. Measure like-for-like displacement and signed strain at defined positions for ear/web/gusset cases before claiming stress accuracy.

Use an independently measured load history with specimen ID, condition, loading direction, zero/datum, repeatability and instrument uncertainty. Compare the same observable at the same position and step; retain rejected and incomplete histories. The evidence view and audit do not block an engineering run or export.

## Reproducibility

Run `node --test tests/fea-benchmark-workbench.test.mjs`. The assertions independently bind the original spread totals and page locators, replay the production solver, check Lamé, and distinguish catalog kinds. The browser suite verifies the Evidence view at desktop and phone widths without treating layout or navigation tests as physics.

## Normal Contact source screen: bolt force versus closure

**Disposition (16 December 2026): no replayable two-split installation dataset found in the sources screened. Zero matched physical rows added.** This does not rule out unpublished records. The available test leads support different observables or configurations; no force or closure values were estimated to fill the gap.

| Primary source checked | What can be used | Why it does not qualify today |
|---|---|---|
| [Rezini, Mansour & Safer, SMiRT-21 paper 696, pp. 3–5, Figs. 3–6 and Table 1](https://repository.lib.ncsu.edu/server/api/core/bitstreams/f974b92c-7c52-4521-a81c-d7ffeb1a712a/content#page=3) | Closest geometry: two pipe-clamp halves. Opposed calibrated stud gauges, initial nominally equal gaps and shell-strain acquisition. The paper says digital data files were produced. | The paper does not publish synchronized left/right tightening closure and retained tension. Table 1 and Fig. 5 characterize separate stud tensile tests; they cannot establish assembled seating. Ask whether signed split movement or nut advance was recorded alongside the stud channels, not just whether the files can be shared. |
| [BSEE TAP 273, §9.3 and Figs. 9.8–9.13](https://www.bsee.gov/sites/bsee.gov/files/tap-technical-assessment-program/273aa.pdf#page=88) | Stud strain and clamp-half opening were instrumented, with separate axial slip displacement channels. | The published traces are for externally applied axial loading after pretensioning, not controlled installation closure. Lined multi-stud geometry and loading differ. |
| [Ali, V-band clamp thesis, §§4.2, 4.4.5, 5.3.2–5.3.3](https://pure.hud.ac.uk/files/70882152/FINAL_THESIS_Ali_Ahmed.pdf#page=118) | Load-washer screw force, axial flange loads and optical head motion during tightening are useful measurement precedents. | Single-screw wedged flange system. Fixed axial flange clearance and head marker motion are different quantities from independent left/right closure of a pipe clamp. Published results do not supply an equivalent paired trace. |
| [Shoghi, Rao & Barrans, flat-section band clamp](https://doi.org/10.1243/095440603767764462) | Experimental strain/displacement under incremental torque on a band clamp around a rigid cylinder. | Accessible abstract does not establish measured assembled force and compatible closure; single-band rigid-cylinder fixture is not the elastic two-split pipe model. |
| [T-type electrical clamp experiment, Figs. 7–10 and Eq. 19](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0349093) | Clamp displacement under tightening torque and conductor tension. | Preload is back-calculated from displacement; the measured direction/load path is not closure. Using it as an independent force would be circular. |
| [Aviation pipe repair clamp, §5](https://www.mdpi.com/2075-1702/14/10/1154) | Rotation-controlled nominal advance and measured pressure-decay/leakage performance. | No independent retained bolt-force record is reported for those steps. Leakage and simulated contact pressure are not bolt forces. |

The [official HSE RR031 index](https://www.hse.gov.uk/research/rrhtm/1-100.htm) was found, but the official archived report was not recovered for a channel-level audit in this pass. Its status remains a source lead, not a measured installation comparison.

### Intake contract for a usable record

**Do not map measured gap reduction to `closeLeft` or `closeRight`.** In the current solver, positive `close` is the imposed reduction of the spring's unloaded reference length; the signed change in projected cut-face separation is calculated independently. If `q` is that separation change with opening positive, the model uses `T = k × max(0, close + q)`. For the same datum and direction, a positive measured geometric gap reduction is `−q`, not `close`. Initial radial fit, initial inner split clearance, projected cut movement and effective spring shortening are separate. Neither torque nor the measured force being scored can be used to back-fit closure for a force-prediction validation.

- One specimen ID with free pipe OD/wall, clamp ID/section/width, side orientation, bolt grip and load-line locations, liner/surface condition, restraints, any pipe pressure and load history. Record the initial unloaded datum and how it was defined. Archive original dimensions and calibration separately.
- One synchronized, signed record per stabilized installation step: time/step, tightening side/order, independent effective nut advance or lock-off shortening and separately documented settlement if applicable, each projected split gap, and each retained bolt force measured independently. Keep per-bolt channels, not only averages. If reducing a bolt group to one spring per side, only combine data for an independently supported common shortening and known bolt-to-side mapping.
- Establish effective grip/spring stiffness independently of the hold-out force trace. Keep measurement locations, calibration, timing/dwell and uncertainty; document guide/restraint motion and any interface slip. A toe gap is not a proxy for the model's averaged vertical cut-face separation without a mapping.
- Recommended first dataset: one representative adjustable unlined clamp, initial state plus several observed elastic seating increments, a dwell reading and a repeat, at lab-approved conditions. Hold out a separately recorded setup/run before judging the ±10% target. If only retained forces are available, use them as prescribed inputs in an appropriate study and compare a separately measured response; do not count that as validation of force prediction.
- Keep blank readings blank; at zero use absolute error and sensor uncertainty. Report left/right force and gap separately before any downstream slip correlation. No new solver setting, validation label or rating is justified by this search.

**Next acquisition decision:** Prioritize the original SMiRT-21 channels or an already available representative split-clamp lab record. If no independent shortening and retained-force channels coexist, acquire them together in a controlled instrumented test rather than digitizing the wrong curves. No outreach or testing was initiated.
