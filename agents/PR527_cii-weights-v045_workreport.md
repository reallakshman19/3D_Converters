# PR 527: v0.45 CII writes every component weight, or no CII

- PR 527 (was WIP `cii-weights-v045`), branch `claude/eager-dijkstra-c8bpbt`, base `main` aee0519. Plan approved by the Owner on 22 Dec 2026 ("Merge 524, then build"; both parts in one PR).
- Criticality: ENGINEERING_CRITICAL (CII geometry, restraints and rigid weights of the live Run page).
- Merge: Owner only, not given.
- Exact next action: the Owner decides on the merge.

## Why

Finding 2 of PR 524: v0.45 gives a CII without some source weights. Two causes, both described in `agents/PR524_weight-match-v045-tests_workreport.md`.

## Change

1. **Branch start.** A branch that starts on a node without a number had no element up to its first numbered node. That node now gets a number (highest + 10, in steps of 10) when it is more than 6 mm away, or takes the number of the node it starts on (within 6 mm; not when two are equally near; Mode B: same source only). `v045/converters/scripts/xml_to_cii2019.py`.
2. **Refusal.** `CII_WEIGHT_NOT_WRITTEN`: no CII when a weight was removed in step 10, has no element, or the source gives it only at the component's start node. The message names every branch, node and kg. The Enriched XML can still be downloaded. New `cii2019_weight_custody.py` and `xml-cii-weight-custody.js`.
3. **Flange rules of 17 Nov** as in `converters/scripts/xml_cii_weight_output_custody.py`: a blind flange's weight goes on the flange before it; a flange weight at both ends is written once. Each use is in the Run log.
4. Gasket weights dropped by the setting are listed in the Run log, not refused.
5. The source-lineage evidence (`v045/roundtrip_foundation/lineage.py`) follows a branch start. Without this, 110 of 605 EF-05 elements lost their link to the source.

Weights the app adds itself (weight master, review) are for the element ending at their node, so rule 2's start-node case does not apply to them. Doubtful ones count as the source's.

## Checks

42 XMLs from `Benchmarks` and `agents/evidence`, prepared as step 10 does (in Node), the CII made from the XML and from the UXML, new code against main. One more, `Receiver_XML_EnrichedXML_CII`, cannot be prepared, as on main; the c02 witness gives no CII, as on main.

- PASS: 47 CIIs byte-identical, and the two combined Mode B models (from XML only).
- PASS: 19 CIIs changed, only by new first elements and their supports:

| Model | Elements | Restraints |
|---|---|---|
| EF-05 enriched, 4 more files with the same content | 599 to 605 | 185 to 191 |
| LAUNCHERTOPO | 167 to 172 | 51 to 41 (false open-end anchors gone) |
| `enriched` | 195 to 198 | 59 to 55 |
| ExpectedXML | 88 to 89 | 36 to 37 |
| output-custody ui-run | 139 to 140 | 44 to 45 |
| SYS-0010 | 49 to 50 | 14 |
| PL-BM1 | 546 to 547 | 314 |

- PASS: no weight in a CII of main is missing from the new one; weights are only added.
- PASS: 6 refused (3 models): FirstpassXML and EnrichedSjsonbasedXML (31 weights, 1469.8 kg), golden_30 (6 weights, 142 kg).
- PASS: weights read from the source by `scripts/xml229-v045-weight-source.mjs` (no app code): 0 missing in every CII made.
- PASS: new `tests/xml-cii-v045-weight-custody.test.py` (HAND cases) and `.test.mjs`. The Python test fails on main's code, and on main's `lineage.py`.
- PASS: `tests/xml-cii-uxml-*`, E6 line numbers, transfer protection, active-restraint, coincident-node, island-join and PS4131 suites.
- Same failures as main: x3 T12, x4 R1.5, x5a T6, `xml-cii-runtime-custody-static`, and 7 files in `v045/converters/scripts/test_*.py` (missing fixtures and old expectations).
- PASS in Chromium: `p263` and `bundled-weight` scripts. EF-05 with the app's own weights gives the same CII as main. WSW-2-RE-AFC: same CII as main. ExpectedXML and LAUNCHERTOPO: all 17 and 51 source weights in the downloaded CII. FirstpassXML: refused, Enriched XML downloaded.
- FAIL in Chromium, on purpose: `four-real-masters`, now on PR 524's findings 1, 3 and 4 only.
- NOT_RUN: opening a CII in CAESAR II. Mode B in a browser.

## Found while testing, fixed before this PR

- The start-node rule first refused EF-05 with weights the app itself had added (found by `p263`).
- A weight written `0kg` stopped the check (found by the PS4131 test). A real weight with a unit is now refused; the writer reads it as 0.

## Not covered (needs the Owner)

- Weights on parts without the Rigid 2 mark are still not written, by either app copy: 2 olets (381.8 kg) and 9 blind flanges (128.7 kg) in EF-05 enriched; 4 parts (288.7 kg) in LAUNCHERTOPO; 2 (418.7 kg) in `enriched`; 1 olet (61.1 kg) in XMLwithseveralOrigins.
- A weight the source has at both ends of a part is in the CII twice when the piece before the part is longer than 6 mm: 18 in EF-05 enriched (17 of 13 kg, one of 8.9 kg), 6 in `enriched`, 5 in LAUNCHERTOPO, 2 in ExpectedXML, 1 in XMLwithseveralOrigins. Same on main.
- `enriched`: a branch that **ends** on an unnumbered node (12.9 mm after node 1269) has no last element. Same on main.
- FirstpassXML-type files need an Owner rule for moving start-node weights to the component.
- InputXML sources, and findings 1, 3 and 4 of PR 524.
