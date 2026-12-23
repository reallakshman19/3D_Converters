# PR 531 | Standalone XML → CII 2019 | Proceed with warnings

[Draft PR](https://github.com/reallakshman19/3D_Converters/pull/531) · codex/cii-warning-download · base e8d7338 after #529 and #530 · ENGINEERING_CRITICAL
Owner requested GitHub publication and an unmerged draft. No rollout. The existing PR531_workreport.md belongs to a different Chapter IX project and is preserved.

## Initial status
Implemented for the active v0.45 Run workflow. The primary change is in the engine and enrichment checks because a disabled button cannot restore missing CII bytes. Weight review is opt-in. The user can cancel a requested review. Omitted mass, zero or missing weights, process gaps, optional enrichment discrepancies, tag normalization and failed restraint audits are reported beside downloads. Detailed diagnostics remain available. The original upload is unchanged. Known PSI116 casing and declaration whitespace are recoverable. Unparseable XML, missing structural owners and invalid geometry remain errors. No solver, restraint design, topology or TopoFix defaults changed.

## Initial reproduction and evidence
- Live Pages on 23 Dec 2026 returned HTTP 200. FirstpassXML failed with CII_WEIGHT_NOT_WRITTEN for 31 entries totalling 1,469.8 kg. Both live LAUNCHERTOPO buttons produced the same 459,175 bytes as the candidate. No candidate deployment.
- Full local Chromium upload through Run and both downloads for five repository models. FirstpassXML produced 375,841 bytes, 141 elements, 22 rigid records and 0 kg in those records. The 31 unassigned contributions are omitted and named. This is an incomplete model. Restraint audit 49/50. ExpectedXML produced 89 elements. Three.js CDN requests failed in the local harness. No 3D viewer claim.
- Three independent CII reparses after reconciling #529. EF-05 enriched-3 has 605 elements and 2,508.650 rigid kg, enriched 198 and 5,780.683 kg, LAUNCHERTOPO 172 and 1,541.932 kg. All agree with #529. No out-of-range auxiliary pointers. Native CAESAR II import NOT_RUN because the application is unavailable.
- Mode A SYS-6-S8810010-01 and SYS-6-S8810011-01 gave 39 and 44 elements. Mode B has 83 with matching displacement vectors and disjoint node sets. Generated helper 10000 remains 10000 on two edges. The audit parser now reads six-digit endpoints ending in a decimal point. It verifies 74/78 records instead of 0/78. Individual results are 25/27 and 49/51. Investigate remaining missing restraint slots before analysis. The reader change does not edit the exported bytes.
- Five critical challenges passed in the Run-panel test (FirstpassXML, tag casing, absent weights, zero weights, absent process groups). General checks passed for leading whitespace and truncated XML. Six conversions produced 12 byte-identical downloads against the in-memory output. The truncated case offered no CII. Opt-in review cancellation offered no file.
- Tests run with Node 24 and Python 3.12. Both Python suites passed. The focused route, run record and weight suites passed 33/33 before adding a six-digit endpoint regression. Weight suite rerun 9/9 including that regression. Parser, line-number and native trace suites 23/23. Total distinct targeted Node tests 57.
- GitHub Actions on e845c7a reported 20 successful and 10 failed runs in the connector's 30-run response. Seven representative failing test files reproduced with matching failure lists on clean e8d7338 and the candidate (mirror, cache, Preview, engineering API). Two workflows restrict scope to old evidence-only work. CI remains unresolved. No workflow rules altered. No independent sign-off.
- Ledger covers v045 converter and workflow, mirrored CII audit reader, browser review helpers, tests and agents records. See PR Files changed for exact diff. No external Master Index edit.

## Recovery
Highest risk is using incomplete loads or unverified restraints in stress analysis. A valid download alone cannot establish model fidelity.
EXACT_NEXT_ACTION: node --test tests/xml-cii-v045-weight-custody.test.mjs
Then replay python tests/xml-cii-v045-unmarked-weights.test.py and CHROMIUM_PATH=/path/to/chromium python tests/xml-cii-v045-download-browser.py from the repository root with Playwright.

## 23 December 2026 follow-up | development validation only

**Status** — unmerged draft. Optional checklist steps show as optional. A failed staged JSON replacement can proceed from XML alone with a visible warning. Pending imports are distinct from failed imports. Malformed optional support config is skipped for that run, preserving the editor and warning about loaded masters and overrides. No topology, solver or weight defaults were changed.

1. **Restraints** — the PSI116 audit previously expected legacy code 19 for bidirectional Y. Nodes 290, 620, 100520 and 100680 use code 3. Field agreement is 27/27 and 51/51 individually and 78/78 combined. All three downloads were byte-identical before and after the reader change. Four combined provenance gaps remain. Equivalent replacement requires a unique matching added slot and physical owner. FirstpassXML separately recorded 49/50 (owner absent at 1350), or 52/57 with staged JSON (also duplicate slots at 2240 and 2350).
2. **Weights** — Download omitted weights (JSON) ties all 31 references to original nodes. With Sjson.json, four exact outgoing spans at 180, 590, 1700 and 2010 total 155.8 kg. Ten end positions differ, ten lack an outgoing element at that occurrence, and seven have type conflicts. All 1,469.8 kg remain omitted. A span match alone cannot establish rigidity or attachment. No mass was guessed. Failed replacement and XML-only downloads match SHA-256 75af166857bd3b0adaf821177cdf3288719acb0297570e1c85fb13c6a2229982. Valid staged input produced different bytes.
3. **Native imports** — 0/3 run. The Linux workspace lacks CAESAR II. Repeated Chromium exports and independent reparsing of the three reference models above found 975 elements and 312 rigid records with zero out-of-range pointers. Native import and engineering acceptance remain open.
4. **CI** — ebf30b6 had 28 successes and 24 failures across 52 runs. Of the failures, 3 require evidence-only scope, 5 require direct main, 9 concern mirrors or cache contracts, and 7 concern Python dependency, rating timeout, B31.3 Preview, stale regex refusal, index marker, Worker UI and Run expectations. Only seven representative failing test files were compared with clean main. Updated the Run witness to verify the omission ledger against source masses and require XML-only recovery from an invalid replacement. No workflow disabled.
5. **Pages** — after retrying interrupted module loads both existing LAUNCHERTOPO buttons gave the same 459,175 bytes as local. The deployed FirstpassXML workflow still declined export. No rollout performed.

**Regression evidence** — 59/59 focused Node tests, both Python writer suites and 16/16 Chromium Run-panel downloads. Challenges covered missing, zero and start-only mass, absent process fields, malformed config, failed JSON, casing, leading whitespace and truncated XML. Only the truncated XML yielded no file in this set. Independent review declined by owner. No Master Index edit.

**Tab integration** — a delayed Model Converters import failure could replace the active XML tab with an error screen. The diagnostic and fallback now check the active tab before writing to the shared container. The change is mirrored in docs. This protects access to Run when unrelated dependencies fail.

**Four-master Chromium replay** — passed with no open Run findings using the original line list XLSX, piping-class JSON, material TXT and embedded weight master. Checked invalid JSON replacement and EF-05 weight save, undo and retention. The local harness used the installed Chromium executable and network proxy for SheetJS. Four additional static tests for lifecycle and historical CII dropdown versions failed with identical version assertions on clean main and the draft.

## Status | staged mass recovery and restraint trace | 23 December 2026

Draft PR 531 remains unmerged. Development validation only. No deployment or change to solver units. This update supersedes the earlier 31-omission result **when the matching staged JSON is loaded**. Under Run Options, recovery is enabled for verified rigid spans and can be switched off. The original XML and staged JSON are unchanged.

### Reproduction

Load Benchmarks/1885Sjson/FirstpassXML in Source and Benchmarks/1885Sjson/Sjson.json in JSON Trace, wait for the import to commit, then Run. Inspect Download weight assignments (JSON) and Download omitted weights (JSON). Either Download CII button produces the same 376,189 bytes. With XML alone or recovery switched off, all 31 masses remain unassigned and the XML-only export still works. Recovery skips the committed TopoFix input path.

| Task | Evidence | Result |
| --- | --- | --- |
| Exact spans | Unique reference, branch, rigid start and two coordinates | 4 of 4, 155.8 kg |
| Gasket offsets | Match the adjacent gasket's owner and two ends in the same direction | 10 of 10, 363.1 kg |
| Missing spans and type aliases | 6 removed starts retained via unique directed edges plus 3 inline INST aliases confirmed by tag and description | 9 of 17, 720.3 kg |
| Restraints | Shared junction 1350 to 10 owns block 25. Distinct staged members with 0 and 10 mm gaps map one-to-one at nodes 2240 and 2350 | 3 locations resolved |
| CI and interoperability | Isolated Python dependency failure reproduced on clean main and corrected in both worker inventories. Eight tests pass. Reparsed 3 reference exports, native CAESAR II unavailable | Partial |

The staged CII contains 141 elements and 34 rigid records, including 23 positive weights. All 23 assignments were checked against the actual CII element, branch, node pair, unique rigid pointer and scaled first field. The reader previously inspected the reserved second field. At the selected factor of 10, the written sum is 12,392. The total assigned mass of 1,239.2 kg plus 230.6 kg omitted reconciles to 1,469.8 kg. This balance covers the 31 non-gasket source contributions only. It excludes gasket mass under the existing gasket removal policy.

The unresolved flanges at 470, 1010, 1120 and 1670 lack an isolated outgoing span (179 kg). The other four at 1930, 2120, 2200 and 2210 have coincident staged endpoints (51.6 kg). No location or mass is guessed. Converting a verified source rigid component to an explicit CII rigid element can change the analysis. Inspect these assignments before engineering use.

The PS-12244 source profile at 90 was transferred to 80. The journal now traces the recorded transfer instead of separately reporting deletion and addition. This explains the change from 57 to 56 staged records. Staged field agreement is 56/56 and XML-only agreement is 49/49. Staged coverage remains partial with 108 of 139 source occurrences accounted for, 31 without a qualified type and six provenance gaps. This is independent of the 31 mass entries. LAUNCHERTOPO and EF-05 retain one and two negative-node ownership warnings respectively. All three reference files retain the preceding byte hashes and no invalid auxiliary pointers.

### Validation and recovery

- 104 focused Node tests using --experimental-vm-modules, both weight writer suites, 8 Python substage tests, the four-master browser flow and 20 Run-panel downloads. Truncated XML still produced no output. The input with a failed staged replacement matched XML-only output.
- Tested duplicate references, wrong owners, altered staged coordinates, conflicting tags, ambiguous restraint slots, scale and pointer errors, disabled recovery and absent companion data. Changing direction, branch, pointer presence, uniqueness or written mass was detected for all 23 assignments. Slot mutations challenged both repeated Y restraints.
- GitHub had no workflow runs available for ee1927e at the time of the follow-up. The older CI register is historical. No workflow gates were removed. No external Master Index edit. No independent review or native import sign-off.

### Next five tasks

1. Trace the four absent isolated spans against original branch topology (30 min).
2. Determine verified point-load or blind-flange ownership for the four coincident components (25 min).
3. Classify 31 unresolved support sources and six history gaps (20 min).
4. Trace three negative-node restraint warnings on two reference models (15 min).
5. Reconcile current CI and perform three native imports when CAESAR II is available (10 min).

Trace the four missing spans first. They account for 179 kg and need explicit topology evidence to prevent placement on an adjacent pipe or reducer.

## Status • 23 December 2026 • verified flange boundaries

Owner scope remains development validation, unmerged draft, no independent review or rollout. Recover verified contributions from the remaining 230.6 kg. Preserve download access and warn about unresolved loads.

1. **Flanges complete for this benchmark.** FirstpassXML plus its original staged Sjson.json recovered another 179 kg. The Run option now explicitly describes restoring flange faces. Unique source and staged references, owner, coordinates and contact are required. Three terminal faces use the removed gasket start positions and numbers. For the reducer inlet, 480 is a free ID between 470 and 490. Its position comes from the staged flange exit and independently matching reducer inlet. The 450–480 edge spans 147 mm plus the adjacent 3.2 mm gasket. Reducer pointer 2 remains on 480–490 with displacement (140, −39.7, 0) mm in CII axes. The other edges are 970–1020, 1080–1130 and 1640–1680. Contributions are 38, 38, 38 and 65 kg. No gasket mass added. The change is confined to the writer model. The original, Enriched XML and TopoFix inputs remain unchanged. Disable recovery to retain the previous unaugmented geometry.
2. **Coincident components classified, loads unresolved.** The downloaded omission report identifies three same-owner endpoints at 1930 (32 kg), 2120 and 2200 (3.8 kg each). Gauge 2210 (12 kg) coincides with a different owner. No finite span or qualified point-load representation was established. Adding these to adjacent rigid spans would alter mass distribution. All four remain explicit warnings.
3. **Source history classified.** 108/139 support occurrences accounted for. Of the 31 lacking a qualified type, 25 coincide with groups and six have unique reference, owner and coordinate corroboration for pipeline locations. Location does not determine the governing rule. All six provenance gaps remain visible. Field agreement is 56/56.
4. **Negative nodes traced.** EF-05 enriched-3 now verifies 232/232 by following bend-end pointer 23 at 800 and incoming branch pointer 181 at shared node 4650. LAUNCHERTOPO remains 54/55. The unnumbered point lies 1000 mm after 1490 and 2600 mm before 1500. No adjacent support was substituted. Enriched remains 71/71. All three CII files and XML-only FirstpassXML are byte-identical to the prior draft.
5. **Development replay passed, native import pending.** Both staged CII buttons produced identical 384,268-byte files, 145 elements, 38 rigid records and 27/27 verified assignments. 1,418.2 of 1,469.8 non-gasket kg (96.49%) assigned. XML alone still warns about 31 masses. Structural reread preserved all 141 original displacement vectors (summed across the split) and non-rigid auxiliary pointers. No out-of-range pointers. CI exposed no runs for 16770c9. Native CAESAR II unavailable, 0/3 imports. Three.js CDN unavailable locally. No viewer or stress-analysis approval. Private Master Index was not updated.

### Challenge evidence

- 104 focused Node tests plus the new seven-change boundary test, both Python weight suites, eight Python substage tests, real four-master Chromium replay and 20 downloads across 10 recoverable cases. Truncated XML produced no model. Failed staged replacement retained XML-only bytes.
- Boundary tests perturbed contact, outlet, owner, type, gasket position, direction and missing endpoint. Reversed direction, incorrect branch, missing or duplicate pointer, altered mass and scale were caught on all 27 assignments. Both buttons agreed.
- Point review challenged verification, owner, coordinates, duplicate candidates, branch, absent endpoint and empty assignments. Pipeline evidence challenged owner, reference, position, duplicates, branch, missing position and blank reference. Both negative-node bindings rejected shifted location, wrong branch, missing pointer, changed node, duplicate edge, wrong ordinal and missing type.

### Next five

| Priority | Scope | Objective | Effort |
|---|---|---|---|
| 1 | Point loads | Check 4 components and 51.6 kg against source-qualified attachment and CII load records | 30% / 30 min |
| 2 | Interior restraint | Trace 1 point and both surrounding spans for a source-authorized split | 25% / 25 min |
| 3 | Support evidence | Trace 6 producing rules and 25 coincident members | 20% / 20 min |
| 4 | Recovery interoperability | Compare 4 restored faces in XML, UXML and CII diagnostics | 15% / 15 min |
| 5 | CI and import | Check 1 new head and attempt 3 native imports when available | 10% / 10 min |

Prioritize point-load evidence because these are the only remaining non-gasket masses. Spreading them over adjoining elements would change their load locations.

## Status • 23 December 2026 • 3D Iso Draw exchange

**Download UXML** is in the Standalone Run artifact controls. Generate CII with Run, then open the .uxml file through 3D Iso Draw in PipeComponentData. The button converts the finished CII so the model includes the restored faces. Internal UXML stage documents have a different format. Enriched-only runs do not create a CII model. The receiving repository is unchanged.

- The exchange uses uxml-topology-v1, piping-adapter/v1, explicit Z-up PSI116 mm coordinates and X,−Z,Y mapping. Rigid mass uses the run's recorded scale of 1 or 10. The UXML retains the original CII field and reports physical newtons for the receiving reader. Reading the scaled fields directly as newtons would have imported 1,446.16 kg instead of 1,418.2 kg.
- The Standalone review path retains available element axes when junction fittings are uncertain. Olet axes use existing centre and tap coordinates. Coincident bodies retain source data and warnings without zero-length drawable segments. The independent CII converter keeps its strict defaults. Review unresolved supports and fittings before using the imported geometry for analysis.
- Four point components still omit 51.6 kg. Original XML reports 32, 12, 3.8 and 3.8 kg. Staged CMPWEIGHTDRY, PSIWEIGHT and WEIGHT all report zero for those references. Three have same-owner endpoint candidates. The fourth crosses owners. A force record would not establish installed mass. Both UXML LossContract and omission JSON retain these values separately from applied loads.
- **Split straight pipe at verified interior ATTA stations** is optional and initially off. The LAUNCHERTOPO −2 restraint comes from configuration. With this setting on, the writer numbers the interior point 1495 only on a matching straight section with explicit prepared restraint data and verified length. The audit checks both emitted displacement vectors and the restraint pointer. The 1490–1500 span becomes 1000 and 2600 mm. 173 elements, 55/55 fields, unchanged 1,541.932 kg. Without the option the earlier 54/55 warning remains. No TopoFix change.
- All six prior FirstpassXML history gaps are traced to existing +Y XML restraints whose blanks were completed by the parent writer. Type and friction retain XML authority. Generated values remain writer fields. Of 139 staged support occurrences, 25 coincident members and six locations still lack a qualified staged type. These remain warnings. Mode B has 78/78 verified fields with four history gaps.

### Development evidence

PipeComponentData [importer](https://github.com/reallakshman19/PipeComponentData/blob/0c8286503a6556103a548d23ead3539733cdd904/src/iso3d/isoUxmlParser.js) and its dependencies ran in Chromium against the downloaded files. The receiving application UI and native CAESAR II were not launched. Import counts include fittings generated by Iso Draw.

| Download | Imported nodes | Segments | Rigid kg | Import warnings |
|---|---:|---:|---:|---:|
| FirstpassXML with Sjson.json | 127 | 145 | 1418.2 | 8 |
| FirstpassXML alone | 123 | 141 | 0 | 13 |
| LAUNCHERTOPO with split | 194 | 197 | 1541.932 | 8 |
| enriched | 227 | 227 | 5780.683 | 14 |
| EF-05 enriched-3 | 667 | 672 | 2508.65 | 5 |
| Combined B | 99 | 97 | 0 | 0 |

All six passed per-rigid mass checks and endpoint checks. The four restored faces differed by less than 0.005 mm. The staged import left three supports unapplied and five bends as corners. The full Run panel delivered 10 UXML and 20 CII downloads across 10 recoverable cases. Truncated input yielded no model. Three.js CDN was unavailable in the local source app. No viewer claim.

105 focused Node tests, 52 converter tests, both Python weight suites and 8 native substage diagnostics passed. Challenges covered wrong schema, axes, version and closing tag, weight scale, special characters, source immutability, duplicates and omitted loads. Interior split rejected displaced points, occupied intervals, weighted nodes, changed wall, bends, wrong station length, missing references and rigids. Replayed 28 point, location and negative-node mutations. Checked all seven field authorities. Six CII structural rereads found zero out-of-range pointers. Native import remains 0/3. No external Master Index edit, independent review, merge or deployment.

### Next five

| Priority | Task | Objective | Effort |
|---|---|---|---|
| 1 | Import restraint mapping | Resolve or explain all 3 unapplied supports with axis and gap evidence | 30% / 30 min |
| 2 | Bend representation | Check 5 retained corners against source tangent and radius data | 25% / 25 min |
| 3 | Installed masses | Reconcile 4 conflicting references and 51.6 kg with verified point-load records | 20% / 20 min |
| 4 | Source coverage | Reconcile 31 untyped staged occurrences and 4 combined history gaps | 15% / 15 min |
| 5 | Integration | Replay 6 files through the full receiving UI and 3 native CII imports when available | 10% / 10 min |

Prioritize restraint mapping because three unapplied constraints can change the load path. Keep exact geometry and explicit warnings until the receiving host and restraint directions agree.

## Status • 23 December 2026 • Full 3D Iso Draw UI replay

Draft, unmerged. Development validation only. Tested the actual PipeComponentData web app at 0c8286503a6556103a548d23ead3539733cdd904 served locally in Chromium. No receiver changes or rollout. In Run, leave **Use verified staged elbows in UXML** checked for the staged exchange or clear it to export the CII geometry. This choice leaves CII unchanged.

1. **Restraints.** PS-12243 now lands on the straight host after correction of the adjacent bend. Two unapplied supports remain among 40. PS-12171 and PS-12166 each carry two REST entries in one direction with 0 and 10 mm gaps. Preserve both, flag both and never choose a gap based on record order.
2. **Bends.** Reconstructed 11 staged right angles including the five former corners. Nine radii are 229 mm, one 305 and one 381. Verified 33 absolute tangent and corner coordinates within 0.005 mm. Reject projection on coordinate disagreement and retain CII geometry. At 1430 the projected station wall is 7.11 mm and the original start wall is 10.97 mm. Review before analysis. TopoFix runs bypass this projection.
3. **Mass.** 27 verified assignments total 1,418.2 kg. No additional verified mass. XML references ending 51485, 51463, 51476 and 51483 report 12, 32, 3.8 and 3.8 kg. In Sjson.json, EnrichedSjson and 1885_NC.json each has coincident ends and zero CMPWEIGHTDRY, PSIWEIGHT and WEIGHT. No verified load attachment. The four warnings totaling 51.6 kg survive re-export.
4. **History.** Combined B has 78/78 verified records with zero history gaps. Four original Z to Y writer transfers at 290, 620, 100520 and 100680 retain the original scalar evidence and writer direction evidence. This traces a transformation without establishing physical intent. Staged coverage remains 108/139. The 25 coincident members and six locations with existing restraints have no verified independent type.
5. **Integration.** Opened each file with the 3D Iso Draw file chooser, checked SVG content and used Export UXML in separate browser contexts. Each re-export retained components, anchors, ports, segments, supports, loss contract and diagnostics exactly. No page errors. Native CAESAR II unavailable here, 0/3 runs. Structural checks alone do not establish native acceptance.

| Case | Nodes | Rendered segments | Elbow arcs | Receiver warnings |
|---|---:|---:|---:|---:|
| FirstpassXML + staged | 128 | 141 | 11 | 2 |
| FirstpassXML alone | 123 | 141 | 0 | 13 |
| LAUNCHERTOPO optional station split | 194 | 197 | 21 | 8 |
| enriched | 227 | 227 | 27 | 14 |
| EF-05 | 667 | 672 | 76 | 5 |
| Combined B | 99 | 97 | 15 | 0 |

Validation included 105 focused Node tests, 52 exchange tests, 10 bend tests, both weight checks and eight Python substage tests. Ten recoverable cases produced 20 CII downloads and 10 UXML downloads plus a separate opt-out export. Truncated XML produced no model. Staged and B CII matched previous bytes. Checked duplicate references, owner mismatch, angle, position, departure, radius, type, missing staging and opt-out. Challenged each transferred record with changed gap, original type, direction, source flag, duplicate entries, method and missing after data. Replayed seven point-mass conflicts, seven identity conflicts and seven station conflicts per station. No inferred mass or added restraint.

### Next five

| Priority | Task | Target | Effort |
|---|---|---|---|
| 1 | Paired REST handling | Compare both gaps at 2 supports in 4 load directions or contact states | 30% / 30 min |
| 2 | Point load evidence | Match 4 refs to installed masses and attachment nodes, up to 51.6 kg | 25% / 25 min |
| 3 | Section transition | Reconcile 2 wall values at 1430 against source sections | 15% / 15 min |
| 4 | Support attribution | Resolve 25 peers and 6 existing locations against typed sources | 15% / 15 min |
| 5 | Native validation | Import 3 CII examples when CAESAR II is available | 15% / 15 min |

Prioritize the two unapplied contacts because choosing the smaller gap alone can alter the load path. Additional file-format checks cannot establish contact behavior.

## Status • 23 December 2026 • Paired contacts and component sections

Draft. Updated the UXML projection only. No changes to the receiver, CII writer, source files, solver defaults or committed TopoFix. Clearing **Use verified rigid first contact in UXML** retains the separate records and the original receiving limitation.

1. **Paired REST contacts.** At PS-12171 and PS-12166, verified datum and SH shoe have the same owner, position, vertical direction, rigid classification and friction 0.3. The simultaneous rigid bounds dz ≥ 0 and dz ≥ −10 mm reduce to dz ≥ 0. Export the datum with free lift-off and retain both native slots, names, references and gaps in XML-RIGID-CONTACT-SOURCES. At PS-12166 retain both ±10 mm X stop limits. The reduction applies to rigid admissible motion only. It does not predict force sharing after finite penetration. UXML warns about this distinction. Unverified pairs remain intact with warnings.
2. **Mass.** No verified additions. Searched the benchmark tree for all four references and instrument tags. The older Firstpass CII has a raw 32 on element 117 ending at instrument node 1930. That is a 60.2 mm rigid span, not a separate point load. The current element 118 already carries 7.5 kg for flange 51462 there. Older records also shift other component weights. No independent authority for adding 32, 12, 3.8 or 3.8 kg. All four omissions remain explicit. The 27 verified assignments still total 1,418.2 kg.
3. **Walls.** XML nodes 1400, 1410, 1420 and 1450 specify 7.11 mm, while 1430 specifies 10.97 mm. Confirmed with adjacent CII wall values, common OD and staged tangent geometry. Preserve the elbow-specific wall in UXML engineeringGeometry at 880, 940, 1200 and 1430. Retain adjacent pipe values and flag transitions. This verifies exchange fields only, without assuming the solver uses the fitting wall.
4. **Source attribution.** 18 of 25 coincident untyped rows now link to a uniquely identified DATUM and verified group records. Seven lack this exact link and six more have original pipeline evidence only. Group membership does not authorize independent restraints. All 31 remain reviewable.
5. **Integration.** Six full UI imports and re-exports in Chromium on PipeComponentData 0c82865. All seven compared collections survived on each file. Staged readback has 128 nodes, 141 segments, 11 arcs, four restored faces and zero receiver warnings. The exporter retains engineering warnings. Staged CII unchanged byte for byte. Structural readback succeeded. Native CAESAR II unavailable, 0/3 imports.

Reproduce with node tests/xml-cii-iso-contact-readback.mjs followed by the PipeComponentData checkout, staged CII, downloaded restraint audit JSON and re-exported UXML. Verified six vertical positions per pair and five axial positions. Eleven challenges per pair cover failed audit, direction, gap, stiffness, friction, owner, position, host, missing identity, shoe classification and duplicate. Seven section challenges and seven group identity challenges passed. Also passed 167 Node tests, ten Python checks and both CII downloads across ten recoverable variants, including UXML and opt-out checks. Truncated input still has no model to serialize.

### Next five

| Priority | Task | Objective | Effort |
|---|---|---|---|
| 1 | Receiver section use | Trace 4 elbow wall values through mesh and stiffness | 25% / 25 min |
| 2 | Contact response | Compare 2 supports across 6 vertical and 5 axial states using the receiver solver | 25% / 25 min |
| 3 | Installed load evidence | Obtain or reconcile 4 item-specific load and attachment records, 51.6 kg | 20% / 20 min |
| 4 | Support identity | Trace 7 unmatched groups and 6 original locations | 15% / 15 min |
| 5 | Native validation | Run 3 CAESAR II imports when available | 15% / 15 min |

Check receiver section use first because a preserved wall field alone cannot establish the stiffness used in analysis.

## Status • 23 December 2026 • Owner approved merge and validation

The owner superseded the draft hold and set a 95% stopping point. Integrated current main c5807c00 while preserving both connection-weight and staged-weight logic. The new main test for source-given or unresolved start weights now checks for CII plus the precise node and weight warning. All three connection tests passed. Both CII buttons and UXML worked with verified staging and invalid optional configuration.

The established recovery measure is assigned mass divided by eligible source mass. The staged baseline gives 1,418.2 / 1,469.8 kg (96.49%). The configured gasket removal excludes 22 gaskets (39.5 kg). Against all positive XML weights coverage is 93.96%. Four unassigned items remain warnings. Do not extrapolate mass recovery to solver accuracy or native import acceptance. Verify on the merged tree and stop optimization if the eligible metric holds.
