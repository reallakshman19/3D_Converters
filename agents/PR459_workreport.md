# PR459 — PU-A1 external experimental benchmarks

## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Quantify discrepancies against published physical evidence, without inventing a full pickup-support match |
| Source | Owner request: validate PU-A1 against published reports and wire a new tab |
| PR | 459 — draft, unmerged |
| Branch | feat/pu-a1-external-benchmarks-b1 |
| Base | 274eefccdd989c13789223a4324501a64777445a |
| Current HEAD | Resolve live branch; consolidated EXT-B2–B6 checkpoint follows beb0c34662ce50e95aea4bdd01ef9f355dbc2bb5 |
| Production blob | cb1f5022824968e6df16e3d0b6c55a45155a34bf |
| Production SHA256 | 8a964de04ab4ea80d42216737ea4564c85c30f7cda2a18d7190ac185961726cb |
| PR status | Draft; no merge/deployment without Approved |
| Current stage | Stage 3 — consolidated EXT-B2–B6 partial completion |
| Last completed stage | Stage 2 — EXT-B1 |
| Engineering status | 3 measured preload rows (6 interpretations), 4 analytical slip filings (2 configurations), 5 pressure-only FEA cases (3 configurations); 50/50 browser assertions; zero full-system physical validations |
| Exact next action | Retrieve source-matched physical elastic strain/deformation data and local shell/contact evidence; inspect scoped CI actual job/artifact |

### Handover in 60 seconds
New additive benchmark suite calls RG.preload, frictionReference and actual embedded RGSolver.carrierAudit in isolated worker. Source-based comparisons: six Sheffield torque interpretations, four filed C01 analytical moments exactly reconstructed using source effective lever and Du=1.13, five Autodesk pressure-only FEA results max 1.78747% difference. Ten source groups, 50/50 browser assertions, 14 critical and 12 general families. Source ambiguity and incompatible Iowa/liner/plate fixtures retained. Actual Iowa curve images inaccessible; no physical strain predictions invented; no local shell or nut-seat map match. Production PR458 prefix byte-identical, no solver changes. CI B1 job failed on unrelated apt repository HTTP403; scoped install chromium without apt invocation, fresh job not yet verified. No merge. Highest-risk item remains full physical assembly benchmark evidence. Next obtain comparable experiments with actual retained preload, dimensions, fixture and gauge coordinates.

## 1. Mission and Engineering Intent
Physical behavior, installation force, contact and service response must be compared with like-for-like boundary conditions and independently published measurements. Retain source identity, units, raw observations, alternate source readings, solver identity, numerical error and scope. No fake values, no new default engineering parameters, no changes to existing calculation engines or production main, no assertion of installed capacity or fracture validation. The tab is offline and additive, with original sources, explicit unassessed cases, JSON and CSV export. JSON/JS module is bundled into the standalone HTML with a reproducible byte-level checker; standalone usage is preserved.

## 2. Mission Status
| Work Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Ten-source register | High | VALIDATED | EXT-B2–B6 | Source locations, four filed calculations and two new source groups |
| Sheffield M12 torque-force comparison | Critical | VALIDATED | EXT-B1 | Actual production routine, three measured rows/six interpretations; conditional data conflict, not accuracy pass |
| External Benchmarks tab | High | VALIDATED | EXT-B2–B6 | Desktop/mobile, linked cases, 6 existing tabs, keyboard, JSON/CSV 15 rows |
| Offline bundle reproducibility | High | VALIDATED | EXT-B1 | Exact source suffix; untouched base prefix |
| Iowa fixture replay | Critical | INVESTIGATING | EXT-B2 partial | 4 ultimate outcomes and alternate, 3 strain/load figures text; images inaccessible, no valid equivalent elastic fixture replay |
| Rotational slip experiments | Critical | IN_PROGRESS | EXT-B3 partial | Four official filings, two configurations; exact analytical component replay; BSEE physical slip observations only |
| Carrier shell and joint contact | Critical | IN_PROGRESS | EXT-B4 partial | 5 published FEA inner-hoop cases, 3 configurations; local shell and washer interface not matched |
| Full-system experimental validation | Critical | INVESTIGATING | EXT-B5/B6 partial | 50 local assertions, no equivalent full physical test |

## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | ISS | High | INVESTIGATING | Sheffield table torque labels 30/40/50 conflict with §5.1 40/50/60 and printed theory 16.7/20.8/25 kN | Yes |
| ISS-002 | ISS | High | INVESTIGATING | Iowa Type-A horizontal narrative 36 kip vs Tables 3–4 38 kip | Yes |
| RISK-001 | RISK | High | ACCEPTED | Keep both source readings, no silently selected interpretation or fitted nut factor | Yes |
| RISK-002 | RISK | Critical | INVESTIGATING | Iowa steel saddle / angle and post-yield failure differ from pickup support elastic solver | Yes |
| RISK-003 | RISK | High | INVESTIGATING | Connecticut original page, archived HSE and Adelaide exact reports inaccessible in B1; no numerical claims | Yes |
| RISK-004 | RISK | High | ACCEPTED | Parker axial no-slip and SMiRT strap reference do not establish torsional U-bolt capacity | Yes |
| DEC-001 | DEC | High | ACCEPTED | Reuse RG.preload; no changes to core solver or default K | Yes |
| DEC-002 | DEC | High | ACCEPTED | Separate auditable source module with standalone bundle, no runtime network dependency | Yes |
| IMP-001 | IMP | High | IN_PROGRESS | Real source-matched independent fixture/load adapters and experimental curve comparison | Yes |

| IMP-002 | IMP | High | VALIDATED | Direct execution of original worker carrierAudit in dedicated benchmark worker; no solver duplication | Yes |
| DEC-003 | DEC | High | ACCEPTED | Source leg-width effective lever and design factor apply only to filed analytical comparison; not inferred pipe OD | Yes |
| ISS-003 | ISS | Medium | INVESTIGATING | AVE-17 table -133.11 vs narrative -133.12 psi retained; no silently corrected reading | Yes |
| ISS-004 | ISS | High | IMPLEMENTED | B1 Chromium installation apt HTTP403 from Microsoft package repository; download Chromium without unnecessary apt step; verify actual scoped CI receipt | Yes |

## 4. Validation
Actual desktop/mobile Chromium fallback (D: unavailable), twice replayed 27/27 assertions, zero page errors; 7 critical families (source cases, 6 independent hand arithmetic comparisons, conflict preservation, no full-system claim, provenance, Iowa conflict, no fabricated results) and 10 general families (navigation, export state, no mutation, JSON/CSV, six exits, Home/End, mobile layout, page errors). These validate integration and arithmetic, not experimental accuracy. Source bundle checksum equality; byte-exact original released solver prefix. Production HTML 1,298,950 bytes. No new engineering default parameters. Independent source-matched torque formula P=T/(Kd) in kN for T in Nm and d in mm. Measured 17.3/20.0/21.2 kN. Literal table 30/40/50 Nm: app 12.5/16.666667/20.833333 kN; errors -27.745665/-16.666667/-1.729560%. Prose alternative 40/50/60 Nm: 16.666667/20.833333/25 kN; errors -3.660886/+4.166667/+17.924528%. K=0.2 from published Eq. 5; M12. No retuning. Reported theoretical loads support prose alternative but original torque identity unresolved. Both interpretations exported. No comparable physical pressure field or whole-assembly validation. Iowa 36/38 kip conflict retained, 25/24 kip single/double-nut failure, 35 kip Type-B and crown strain observations; ultimate fracture not a solver target. SMiRT 68/68.1 kN are source analytical/FEA values, not PU-A1 results. Parker source page T7 inspected; three selected manufacturer test averages 8.2/9.3/29.4 kN, axial non-slip, not app prediction. Source PDFs other than Parker text retrieved but screenshot unavailable; no digitized curves. Source links and locators in JSON. All source measurements retained with applicability warnings. Actual PR459 scoped workflow added as evidence-only; result not yet inspected.
Evidence: https://drive.google.com/file/d/1VgcoqoFQ4ukBHIWK8kwlkFXppQpqsxRl/view ; archive SHA256 045d0d3d72566fd676a14be7f8097a400e4b2ad31a2fe9430b70c2f822388d76. Standalone https://drive.google.com/file/d/1jZfeONNubGlHkvv-BQ2iZtnXeeBVzEfQ/view.

## 5. Next five tasks
| Batch | Scope | Quantitative target |
|---|---|---|
| EXT-B7 | Experimental U-bolt elastic source match | 3 measured strain/deflection curves and >=3 matching points if actual dimensions/retained preload available |
| EXT-B8 | Physical rotational slip | >=4 distinct matched configurations or explicit incompatibility; no inferred OD or coefficient from holdout |
| EXT-B9 | Local shell/washer physics | 3 local shell cases and 3 contact profiles, same physical interface |
| EXT-B10 | Independent review | Three levels, >=5 critical and 2 general falsifier families; distinguish source, model, evidence |
| EXT-B11 | Candidate closure | Exact HEAD CI receipts, 10 source groups and exports, no merge without Approved |
Priority: obtain actual physical experimental equivalence rather than extend pressure formula verification or repeat the same CT geometry with more demand rows. No code tuning to measurements. 

## 6. Consolidated EXT-B2–B6 — 16 December 2026
Parent beb0c34662ce50e95aea4bdd01ef9f355dbc2bb5; HTML blob cb1f5022824968e6df16e3d0b6c55a45155a34bf; SHA256 8a964de04ab4ea80d42216737ea4564c85c30f7cda2a18d7190ac185961726cb; 1,310,426 bytes. https://drive.google.com/file/d/187-QmHJt6OnrFHRp1HtG5o1-DCaS5WMK/view; evidence https://drive.google.com/file/d/1cYMT2ci5ABkqlA3Uqb5I9vPGMFIIu-e6/view (1,300,354 bytes, SHA256 a6483b7dd0f5be43abe08f538fddcc8fc0f3459c814a218f1118c889eef285ee, CRC verified, Drive checksum identical). Original merged solver prefix exact byte equality. Source data/JS separate, reproducible bundle checked. 10 source groups; 15 numerical output rows: three measured Sheffield data points evaluated using two source torque alternatives (six outputs), four filed analytical comparisons (two distinct geometries) and five FEA stress comparisons (three distinct pressure/geometry combinations). Neither alternative Sheffield torque reading is settled. No physical full-assembly validation. 
EXT-B2: Iowa original text retrieved; 36 vs 38 kip narrative/table conflict, 25/24 kip vertical failure and 35 kip Type B, installation crown ranges retained, DS1 stroke truncates at 30 kip; requested graph screenshots inaccessible and exact geometry/retained force not established, no digitized or predicted strain curves. No elastic/postyield conflation. 
EXT-B3: Connecticut filed sheets Sharon 1088 lbf-ft demand/0.89 usage, Old Saybrook 1022.799/0.84, Old Lyme 1636/0.69, Wallingford 1728/0.73. First two one U-bolt d=.625 in, Wleg4.5 in, 50 lbf-ft, K=.2, mu=.3, Du=1.13; source 4800 lbf/leg, 1220.4 lbf-ft design resistance; next two two U-bolts d=.5in/Wleg3.5in and 6000 lbf/leg, 2373 lbf-ft. Actual RG.preload and frictionReference source-specific effective lever, no carrier OD inferred, no deadweight/payload contribution in pure-moment reference. Unfactored 1080/2100 lbf-ft; adapter-only source Du factor yields exact published values. Usage rounding checked. BSEE C15800R025 §9.3 actual test 2 approximate applied member slip onset 180/240kN; average stud pretensions135/129kN; three inferred global/local pairs .139/.088, .130/.083, .129/.082. Grouted torsional source 690kNm observed vs691.8 source prediction. Distinct lined/grouted clamp load path, not actual PU-A1 simulation or calibration. 
EXT-B4: Autodesk AVE-4/11/17/18/29 pressure-only (no contact) exact actual RGSolver.carrierAudit executed via dedicated worker reusing embedded source without kernel changes. Inner hoop psi app 1666.666667/29215.686275/-133.333333/-133.333333/29215.686275 vs published FEA1697/29254/-133.11/-132.24/29198, signed error -1.787468/-0.130969/-0.167781/-0.826780/+0.060574%; max abs1.78747%. Theory rounding matched; radial stress boundary and zero axial stress for open ends verified, local ring unassessed and external pressure buckling warning retained. Source AVE-17 narrative -133.12 retained as alternative. Sheffield measured interplate peak172/120MPa without/with washer and remote avg41MPa not the PU-A1 washer/nut footprint; no false contact match. Local carrier saddle stress not validated. 
EXT-B5/B6: actual Linux Chromium 50/50 (14 critical families,12 general), desktop and mobile exact result parity, 15 CSV rows, JSON identity, six tab exits, keyboard, source hyperlinks, no mutation, no page errors. Two early test-only variable shadowing defects corrected and final replay passed. No fresh independent reviewer, no full five-batch physical closure. D: unavailable. Source PDF text accessed, screenshots attempts failed; do not represent digitized graphs. Existing B1 scoped workflow 49699454902 overall success but job failure, installation step apt Microsoft noble 403; zero artifacts; no test executed. New scoped workflow removes --with-deps to avoid failing unrelated apt repository, browser installation and actual job receipt still require verification. No new defaults, no production solver edits, no merge or deployment. Exact tested candidate retained.
