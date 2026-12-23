# PSI116 XML → UXML
Open **3D Model Converters > Converter > XML->UXML**, select a namespace-qualified PipeStressExport XML, then run.

- Qualified topology and stated positive physical dimensions: normal `model.uxml` plus JSON audit.
- Missing or zero source walls with otherwise usable geometry, or incomplete explicit carrier-layout routes with no unresolved geometric conflicts: separately named `model.geometry-review.uxml` plus audit and persistent warning. The strict conversion remains blocked. Header `analysisRelease: BLOCKED`, component analysis-hold notes, and zero/unavailable working walls are not a physical section. For partial carrier review, the known source sections are retained in `PSI116-REVIEW-SOURCE-SECTION` and the immutable source snapshot, but intentionally withheld from the working projection. No inferred STD/0.01 mm wall, no stress analysis release. Both consumer importers leave working walls unavailable/zero. Their complete UI/solver run is not qualified by this test.
- Conflicting coordinates, overlaps, unsafe close independent nodes, invalid units/section values, or other unsafe issues: audit only, no model.

## Source qualification
- Direct Pipe/Branch/Node inventory using the existing PSI116 structure reader. Standard inline 1/2, elbow 1/0/2, tee/olet 1/3/0/2. Source RIGID continuation markers at explicit branch ends and numbered same-station branch continuations preserve route identity. Mixed first RIGID port for tee/olet requires all matching refs and roles; an omitted zero-size olet header centre is admissible only with explicit coincident header ports and finite branch outlet. Zero-size, explicitly massless coincident gasket is retained as evidence, not a finite element.
- Explicit same-reference PIPE 1/2 pairs are finite carriers. Interior restraints split only a unique, exactly coincident carrier at the stated station; near-end or ambiguous attachments remain unassigned. No reverse pipe spans through attachment records. A CP-only carrier elbow can be reconstructed only if two adjacent same-source-branch carrier axes, inlet tangent and source radius prove the exact intersection, with derived corner provenance and unchanged source coordinates.
- For WSW review only, the two short/rounded non-90-degree bends have a measured circular display projection bounded to 0.01 mm, retaining original points, source radius, change ledger and warning. Strict engineering geometry is not modified. Actual source wall absence and all audit errors persist.
- Source OD, operating cases, corrosion/insulation, density, stated mass and supported restraint rows/host are carried. Material IDs and SIF codes are evidence, not assumed CAESAR grades or code allowables. Raw source retained; JSON Unicode-escaping of ampersand protects literal XML entity text during older readers' double decoding.
- No CII intermediate, inferred schedules, guessed missing fitting dimensions or proximity-only topology repair. Reverse UXML→PSI/CII writer refuses PSI-only sections without its independent catalogue/CII evidence.

## Local verification
```sh
node --test tests/xml-to-uxml.test.mjs
SIMPLIFIED_ANALYSIS_ROOT=/path/to/Simplified_Analysis PIPE_COMPONENT_DATA_ROOT=/path/to/PipeComponentData node --test tests/xml-to-uxml-consumers.test.mjs
python -m unittest discover -s tests -p psi116_topology_resolver_foundation.py
node --test tests/cii-to-uxml-converter.test.mjs tests/uxml-to-cii-converter.test.mjs
```

Actual consumer importer tests are available via the two checkout environment variables above. Both strict and review-only fixture cases are covered; large complete synthetic models exercise the same code paths. Review output is for geometry only and does not qualify the solver or replace missing engineering source data.

## UXML Repair (connection tolerance)
The browser converter opens **UXML Repair** after producing a structurally qualified UXML or a geometry-review projection. The popup reports physical route networks, free ends, and orphan projected components. Set **Connection tolerance (mm)** (default 5, range 0–500), scan nearby ends, select eligible rows, preview coordinate and length changes, and explicitly apply the preview. Export original and cancel are separate actions. The audit lists rejected pairs in the popup; incomplete source/section blockers are never cleared by the repair. A structurally rejected source still only emits its original audit.

Inspired by PipeComponentData `autoConnectIsoNodes`: different networks, unique mutual candidates, protected geometry, and one repair per network in each batch. This implementation explicitly permits source-backed straight pipe endpoint edits only under user approval; it additionally rejects non-facing/non-collinear runs, differing OD/wall/material evidence, attachment/fitting witnesses, unresolved source gap/fitting/support diagnostics and third-party geometry in the gap envelope. It never creates a missing fitting, deletes a pipe, or implicitly joins nearby parallel runs. Applying updates only the selected endpoint, matching port references and span length, checks the topology and UXML validation gates, and retains source coordinates, source text, original section data and the repair receipt. The repaired output is separately named `*.repaired.geometry-review.uxml`; working walls are withheld (0 mm) and analysis is blocked until engineering verification. Export original uses the prior conversion behavior.

`node --test tests/xml-to-uxml-repair.test.mjs` checks the actual conversion and repair engine, including benchmark exclusions, invalid/ambiguous selections, 20 simultaneous independent pairs and exact docs mirrors. Set both existing importer checkout variables for actual consumer checks. Optional actual browser gate: `RUN_UXML_REPAIR_BROWSER=1 UXML_CHROMIUM_PATH=/path/to/chromium node --test tests/xml-to-uxml-repair-browser.test.mjs` with Playwright installed. It uses the published docs runner, not a substitute UI.
