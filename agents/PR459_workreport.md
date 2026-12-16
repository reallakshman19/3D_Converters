# PR459 — PU-A1 external experimental benchmarks

## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Quantify discrepancies against published physical evidence, without inventing a full pickup-support match |
| Source | Owner request: validate PU-A1 against published reports and wire a new tab |
| PR | 459 — draft, unmerged |
| Branch | feat/pu-a1-external-benchmarks-b1 |
| Base | 274eefccdd989c13789223a4324501a64777445a |
| Current HEAD | Resolve live branch; EXT-B1 commit follows 9b59eafb01141c9602cc55f8f73496d437d24f6d |
| Production blob | 4665cc540b18cd4fa668410e164299600450b5c6 |
| Production SHA256 | 58852d6213c2ee7d71e2564531034f455305cf0ade47ae6cc8894662c78d8bc8 |
| PR status | Draft; no merge/deployment without Approved |
| Current stage | Stage 2 — EXT-B1 implementation and measured component replay |
| Last completed stage | Stage 1 — mission and source investigation |
| Engineering status | 3 measured component rows, 6 alternative comparisons; 0 full-system validations; 27/27 browser assertions passed |
| Exact next action | EXT-B2: source-match Iowa experimental geometry, load path and strain readings; no fabricated missing inputs |

### Handover in 60 seconds
The deployed PR458 solver prefix is byte-identical. New External Benchmarks tab uses production RG.preload, not a duplicated equation; 8 sources, 3 Sheffield measured joint-force rows, both torque-label interpretations, explicit error and applicability. The actual measured discrepancies are not accepted as an accuracy pass. Highest risk is equating incompatible laboratory fixtures or conditional preload to PU-A1 service capacity. Original Iowa geometry and curves not digitized; source narrative 36 kip versus 38 kip table remains a conflict. Next source-match the elastic strain/deflection paths in an independent fixture adapter if sufficient data exist; otherwise show unassessed. No tuning K against held-out measurements.

## 1. Mission and Engineering Intent
Physical behavior, installation force, contact and service response must be compared with like-for-like boundary conditions and independently published measurements. Retain source identity, units, raw observations, alternate source readings, solver identity, numerical error and scope. No fake values, no new default engineering parameters, no changes to existing calculation engines or production main, no assertion of installed capacity or fracture validation. The tab is offline and additive, with original sources, explicit unassessed cases, JSON and CSV export. JSON/JS module is bundled into the standalone HTML with a reproducible byte-level checker; standalone usage is preserved.

## 2. Mission Status
| Work Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Eight-source register | High | IMPLEMENTED | EXT-B1 | Source locations and scope in offline JSON |
| Sheffield M12 torque-force comparison | Critical | VALIDATED | EXT-B1 | Actual production routine, three measured rows/six interpretations; conditional data conflict, not accuracy pass |
| External Benchmarks tab | High | VALIDATED | EXT-B1 | Desktop/mobile, 6 existing tabs, keyboard, JSON/CSV |
| Offline bundle reproducibility | High | VALIDATED | EXT-B1 | Exact source suffix; untouched base prefix |
| Iowa fixture replay | Critical | INVESTIGATING | EXT-B2 | Four ultimate outcomes, alternate 38 kip, measured crown strains; elastic match not established |
| Rotational slip experiments | Critical | NOT_STARTED | EXT-B3 | Connecticut/HSE exact reports not accessible in B1 |
| Carrier shell and joint contact | Critical | INVESTIGATING | EXT-B4 | DOE abstract, Adelaide inaccessible, Sheffield pressure maps not digitized |
| Full-system experimental validation | Critical | NOT_STARTED | EXT-B5 | No exact PU-A1 full-assembly test found |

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

## 4. Validation
Actual desktop/mobile Chromium fallback (D: unavailable), twice replayed 27/27 assertions, zero page errors; 7 critical families (source cases, 6 independent hand arithmetic comparisons, conflict preservation, no full-system claim, provenance, Iowa conflict, no fabricated results) and 10 general families (navigation, export state, no mutation, JSON/CSV, six exits, Home/End, mobile layout, page errors). These validate integration and arithmetic, not experimental accuracy. Source bundle checksum equality; byte-exact original released solver prefix. Production HTML 1,298,950 bytes. No new engineering default parameters. Independent source-matched torque formula P=T/(Kd) in kN for T in Nm and d in mm. Measured 17.3/20.0/21.2 kN. Literal table 30/40/50 Nm: app 12.5/16.666667/20.833333 kN; errors -27.745665/-16.666667/-1.729560%. Prose alternative 40/50/60 Nm: 16.666667/20.833333/25 kN; errors -3.660886/+4.166667/+17.924528%. K=0.2 from published Eq. 5; M12. No retuning. Reported theoretical loads support prose alternative but original torque identity unresolved. Both interpretations exported. No comparable physical pressure field or whole-assembly validation. Iowa 36/38 kip conflict retained, 25/24 kip single/double-nut failure, 35 kip Type-B and crown strain observations; ultimate fracture not a solver target. SMiRT 68/68.1 kN are source analytical/FEA values, not PU-A1 results. Parker source page T7 inspected; three selected manufacturer test averages 8.2/9.3/29.4 kN, axial non-slip, not app prediction. Source PDFs other than Parker text retrieved but screenshot unavailable; no digitized curves. Source links and locators in JSON. All source measurements retained with applicability warnings. Actual PR459 scoped workflow added as evidence-only; result not yet inspected.
Evidence: https://drive.google.com/file/d/1VgcoqoFQ4ukBHIWK8kwlkFXppQpqsxRl/view ; archive SHA256 045d0d3d72566fd676a14be7f8097a400e4b2ad31a2fe9430b70c2f822388d76. Standalone https://drive.google.com/file/d/1jZfeONNubGlHkvv-BQ2iZtnXeeBVzEfQ/view.

## 5. Next five tasks
| Batch | Scope | Quantitative target |
|---|---|---|
| EXT-B2 | Iowa fixture source extraction and elastic comparison | 4 ultimate outcomes recorded, 3 strain/displacement curves, >=3 matched elastic points if data permit |
| EXT-B3 | Rotational friction and slip | >=4 configurations, explicitly matched restraint/friction/preload; distinguish analytical, FEA and experiment |
| EXT-B4 | Carrier local shell and seating | >=3 shell cases and 3 pressure distributions, verified units and geometry |
| EXT-B5 | Integrated independent validation | >=5 critical + 2 general falsifiers, 3-level review of UI/data/mechanics; quantify error without fitting holdouts |
| EXT-B6 | Candidate closure | Exact source hash, 8-source register reconciliation, desktop/mobile and export replay, owner disposition; no merge without Approved |
Priority justification: source-matched Iowa elastic comparison is more valuable than tuning K to three ambiguous Sheffield measurements or comparing incompatible ultimate loads. Preserve missing source fields as unknown; do not expand the full solver until a physical discrepancy and a justified improvement are demonstrated.
