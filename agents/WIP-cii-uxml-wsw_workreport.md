# WSW CII and WT01 UXML exchange

Engineering-critical work on local branch `codex/cii-uxml-roundtrip` from main `e8d7b8587a6f46d6ff4a0b2c2328790f4046eb69`. The owner asked to fix the WSW import issues in 3D Model Converters and verify the supplied WT01 baseline in both directions. The real WSW input and generated model files are local. The supplied WT01 file matches the pinned fixture by SHA-256.

## Conversion changes

- `cii-to-uxml.js` projects qualified source restraints into explicit signed UXML clearances. CAESAR II defines LIM as double-acting, so the stated 10 mm clearance is 10 mm on each side. The supporting one-way REST carries μ = 0.3. [CAESAR II restraint types](https://docs.hexagonali.com/r/en-US/CAESAR-II-Users-Guide/Version-13/335364)
- The bend projection keeps the neutral corner coordinates and nominal radius and records the minimum local fit tolerance used by the PipeTools importer. At the short WSW bend, a 114.3 mm takeout fits the two 114 mm legs in PipeTools with 0.3 mm of local tolerance. The exchange retains the nominal takeout. The two sharp turns in the neutral source remain review items.
- `uxml-to-psi-xml.js` validates clearance roles and axes, rejects unequal two-way gaps that a single native scalar cannot represent, and preserves supported source translational stiffness. With the existing N/mm storage and N/cm native writer, 500 N/mm returns as 5,000 N/cm.
- The existing contracted-direction CII writer uses exact reducer inlet and outlet nodes and preserves inline SIF types at their numbered nodes. Inline SIFs preserve their straight pipe joints when these would otherwise be implicit. Source formats lacking exchange metadata keep the established parser paths. The Pages copies match the source modules.

## Validation

| Check | Status | Evidence |
| --- | --- | --- |
| Converter regressions | PASS | All 69 tests passed, including WT01, RMS-BLOW-1 and BM2. The WT01 intermediate XML matches the original checksum after excluding its one new reducer-inlet tag. |
| WSW native round trip | PASS | Source and regenerated files both have 104 elements. The independent neutral file was compared by span and location for element inputs, all five bends, both reducers, 59 rigid weights and seven inline SIFs. All 21 unique restraint slots match. One repeated rigid REST slot at source node 380 was consolidated, as reported in the audit. |
| WSW PipeTools import | PASS | The prior file reproduced 12 blockers. The regenerated file has zero blockers and five fitted elbows in `34a731665694f2ad65e76d5f5f9c44cc9ff20071`. N44 and N45 remain 45° source corners. |
| WT01 native round trip | PASS | 25 native elements and four bends. RED1 returns on its own span. The existing opt-in is required to omit the spring at S-06. |
| Packaged conversion worker | PASS | The Pages registry, worker and bundled Pyodide ran both supplied files with local transport in the verification harness. |
| Short-span contraction regression | PASS | The standalone Python short-span tests passed. |
| Separate PSI116 topology regression | FAIL, inherited | The two-radius assertion in `test_branch_head_alias_and_coincident_elbows_preserve_topology` fails on both the pristine starting script and the candidate. |
| Browser controls | NOT_RUN | Edge exited during launch and the installed headless Chromium timed out during launch. |

The source contains material number 1 and native pressure and temperature slots. A specific material grade, design allowable and operating case definitions need independent source data. The converter reports unmapped ancillary fields. Local evidence includes `../verified/WSW-comparison.json`, `../verified/WSW-PipeTools-audit.json`, `../converter-final-tests.log` and `../pages-worker.log`. No hosted release or separate review has occurred.

## Fluid density follow-up

The supplied WSW neutral file states 100 kg/m³ on all 104 elements. The exact WT01 baseline uses 1,000 kg/m³. A separate defect was reproducible by editing one WSW pipe to 1,000 kg/m³. The old reverse converter copied 100 kg/m³ from the first pipe in that branch.

The reverse route retains the branch density as a default and writes explicit member overrides on numbered outlet rows. It preserves boundaries where density changes. The contracted-direction writer applies each override to its incoming native CII element. The converter stops with a diagnostic when merging a short span would lose a density change.

The private WSW replay gives 103 elements at 100 kg/m³ and exactly one edited element at 1,000 kg/m³, with zero mismatched spans. The original WSW and exact WT01 baselines retain their densities. All 73 converter tests passed. The Pages worker also opened both baseline files. Evidence is in `../verified/WSW-density-verification.json` and `../density-final-gates.log`.

## UXML ↔ CII v14 and PSI 2014 input

The supplied neutral file declares `4.0 / 4.5` and uses the compact AVEVA PSI profile. Direct v11 import rejected the version, and the standalone v11/v14 adapter also rejected it. The production dropdown now offers **UXML ↔ CII v14**. It uses the existing standalone CAESAR version worker for actual v14 input and output and the current UXML exchange stages for geometry and engineering values. Removing v14-only fields requires the explicit import option. Any failed export emits an audit and withholds the intermediate neutral file.

The compact reader qualifies the widths, pointers, units and auxiliary records before conversion. It joins only exact zero-length plain links. A global restraint carried by such a link remains at the same location. The audit retains the original node pairs and names. A coincident link with a fitting, direction-dependent restraint or other unsupported data blocks with a specific diagnostic. Populated compact fields without a qualified mapping also block.

The supplied benchmark has 125 elements, including 22 coincident links. The UXML contains 77 pipes, 10 elbows, three tees, 26 rigids and 22 supports. The native v14 output reopens in the browser worker. Converting it back through the native version adapter for independent span comparison produced 70 spans covering the 103 physical source spans, with agreement on compared member inputs, all 10 bends, all 26 rigid placements and all 22 restraints. The version audit reports a 0.05 mm coordinate-formatting delta. Placeholder wall values, unnamed rigid types, lost non-support node labels and unused type-zero SIF markers are disclosed in the exchange audits. The compact sample supplied no pressure or density values.

| Check | Status | Evidence |
| --- | --- | --- |
| Direct and bidirectional converter tests | PASS | `../cii14-converter-gates.log` records 77 passing tests, including unsupported compact-record fixtures and a strict failure that withholds CII. |
| Chrome with the packaged registry and both actual Pyodide workers | PASS | `../cii14-chrome-workers-final.log`; private outputs and comparison under `../verified/browser-v14/`. The CAESAR adapter and independent coordinate/field comparison validate the generated result. |
| Original WSW, mixed-density WSW and WT01 Pages regressions | PASS | `../cii14-v11-pages-regression.log`. |
| Full tab in the local browser | BLOCKED | The host cannot resolve the existing Three.js CDN. The browser worker harness and checked dropdown registration cover the new route. |
| Standalone adapter legacy tests | FAIL, inherited | The unchanged adapter files reproduce the same MISCEL formatting and ALLOWBLS diagnostic assertions on `1a78baed3`. The older dropdown static test pins an earlier shell query key than that base contains. |

The candidate remains local on `codex/cii-uxml-roundtrip`. The version adapter and PSI writer code are reused as-is. Remote ref refresh was unavailable because GitHub could not resolve on this host. Hosted release and native CAESAR application acceptance are pending.

## Double-acting Z restraints in PipeTools

The benchmark's 17 flagged supports all use CAESAR type 4 with zero gap, source-default normal stiffness, and friction μ = 0.3. The other five restraints are anchors. The existing converter retained the physical restraint fields, but only wrote signed clearance metadata for one-way rests. The PipeTools importer could apply friction only on such a rest. CAESAR lists stiffness, gap and friction as properties of a double-acting translational restraint. [CAESAR II restraint types](https://docs.hexagonali.com/r/en-US/CAESAR-II-Users-Guide/Version-13/335364)

Conversion now writes both Z sides for the double-acting source row. PipeTools also reconstructs the same sides for a standalone, explicitly stated two-way Z restraint from the previous export. With zero clearance, the isolated solver uses one signed normal reaction and bases friction on its magnitude. With clearance, it keeps a contact on each side. Normal stiffness is carried when stated. Conflicting clearances and unsupported restraint combinations continue to require review.

- **PASS** on the delivered Chrome converter workers and native v14 adapter. The previous UXML, regenerated UXML, and UXML reopened from the native v14 round trip each apply all 22 restraints with zero support mapping blockers. Private results are in `../verified/hold-down-exchange/pipe-tools-import.json`.
- **PASS** in the packaged PipeTools tab. Chrome shows 17 Hold down symbols and an enabled Solve control without the mapping warning. The solver fixture independently checks both directions of the normal reaction, friction on and off, and the zero-normal-load case.
- **PASS** on 78 exchange tests and the cumulative PipeTools phase-13 gate. The matching PipeTools commit is `9194f18a` on `codex/iso-solver-convergence` in `../../iso-solver-convergence/candidate`. The two candidates and regenerated files remain local.

EXACT_NEXT_ACTION

```powershell
node --test tests/uxml-to-cii-converter.test.mjs tests/cii-to-uxml-converter.test.mjs tests/uxml-cii-v14.test.mjs
```
