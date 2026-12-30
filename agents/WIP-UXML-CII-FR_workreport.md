# UXML CII native custody FR01–FR08 — developer candidate
Status: ENGINEERING_CRITICAL / draft only. Owner requested audit 30 Dec 2026, approved proceeding at 04:55 Asia/Muscat. Base eb9ae8d6b3f86b501eda963e08e9463e734a7e67, main. No merge/deploy or engineering-release claim.
## Mission and invariants
The legacy v14 source envelope only restored exact serialized UXML; an edited model could fall through to lossy PSI synthesis, even when the source had an analysis HOLD. Three private original native models reproduced loss of loads, restraints, hanger, allowables/equipment. Preserve the current converter and existing geometry synthesis for editor-authored/compact input, but prohibit automatic lossy regeneration of native-origin models, maintain source authority, and make external history optional for supported edits.

## Candidate scope / engineering authority
* FR01: both route entry points propagate explicit source holds, loss and diagnostic gates; invalid/stale/disabled history or incompatible dialect is blocked. Original source restoration is review-only, not analysis release. No silent fallback.
* FR02: typed numerical conflict detection between raw, derived and catalogue; normalized classification never silently becomes numeric authority. Native process baseline comes directly from immutable original fields, not rounded v14→v11 bridge projection. Preserve audit diagnostics and material loss records in UXML.
* FR03: versioned embedded compressed revision journal in Sources, with independent payload SHA and existing manifest hashing; includes original bytes, baseline, revision ancestry, dependency index. V11 and V14 read their exact own dialect, external history optional and conflicts held. Legacy v14 exact restoration retained on non-indexable native source. Project/history ZIP remains compatible optional backup. Integrity, not authorship.
* FR04: native CONTROL count and all 15 IEL pointer family ranges checked, source element/record provenance links, native section digest inventory, coordinate seed IDs and bend auxiliary IDs reserved. Unknown topology references trigger HOLD for movement/split/deletion/join. Full semantic interpretation of opaque native records and stable physical UID across arbitrary topology edits remain not qualified.
* FR05: reviewed exact fixed-width native wall and existing/missing nonzero T1–T9/P1–P9 change for supported native units. Preserve original CII zero/unset distinction, reject invalid/ambiguous/nonrepresentable values. Before/after native byte field mask checks and native readback; unsupported material IDs, allowances, load editing, nozzle, expansion joint, full fitting and topology edits remain HOLD. No material code or engineering value guessed. Historical support/edit mechanisms have not been fully independently qualified.
* FR06: route UI displays native custody and optional external history for both converter versions, provenance inspection through history review, real original-only export, blocked status, no automatic new geometry regeneration. Root and Pages mirrors updated. Full browser acceptance separately recorded.
* FR07: inherited 78 tests and four new tests in existing qualification suite; private input replay script takes authorized V14 inputs, converts to V11 to form separate dialect baseline and tests no-op, wall, T/P, exact revision restore and unsupported edit HOLD. User models not bundled with PR.
* FR08: cross-app interop is NOT_RUN until exact source extensions/revision lineage are proven across each exporter. Licensed CAESAR and Windows user trial NOT_RUN. Engineering release HOLD.

## Implementation ledger
- converters/uxml-cii/engineering-authority.js: conflict gate, no fallback to stale raw/derived.
- converters/uxml-cii/{uxml-to-psi-xml,cii-to-uxml}.js: source HOLD/loss and native custody import mode.
- tabs/model-converters/converters/{uxml-to-cii,uxml-to-cii14,cii14-source}.js: native and ordinary synthesis routes, exact snapshot fallback, dialect fence.
- tabs/model-converters/history/{embedded,run,compare,native-fields,native-custody,native}.js: native revision, typed source values, source pointers, section hashes, native scalar and readback invariants.
- tabs/model-converters/{converter-registry,legacy-adapter}.js: native-preserve UI; Pages mirrors identical.
- tests/uxml-cii-v14.test.mjs and tests/uxml-cii-native-owner-replay.mjs: automated coverage.

## Evidence and risks
Actual existing tests PASS (82/82 after four tests, execution via Node and native PSI Python where appropriate). Six private owner dialect benchmark replays PASS on no-op, wall (one native line), temperature+pressure (one or two native lines), full native CONTROL count parity and revision no-op, unsupported edit HOLD. Native v14 source BUD revealed bridge rounding (90.00855°C projected 90.0085°C); corrected by reading original native process field, not relaxing tolerance. Replayed actual route with corrupt external history and changed native source; both HOLD or verified native patch. Bend-aux node 129 split collision rejected by actual planner. No unlicensed commercial solving or engineering qualification. 
Highest risk: remaining opaque native node-reference families and cross-app export custody. New native fields must validate per-owner/units, and arbitrary topology edits cannot be released using only geometric plausibility. Native archive has 256MB uncompressed read budget; large-model and independent browser/Windows qualification are needed. 
## Durable queue
- [x] FR01 loss and fallback gates.
- [x] FR02 typed numeric conflicts; bridge rounding native baseline.
- [x] FR03 embedded native packet and exact supported edit.
- [x] FR04 bounded inventory, reservation and opaque-reference HOLD.
- [x] FR05 bounded native wall/process patch and readback.
- [x] FR06 native-preserve workflow UI and legacy snapshot support.
- [x] FR07 focused regression and six owner replays (V11/V14).
- [ ] FR04/FR05 extension: full typed loads/support/material/fitting references, exact arbitrary topology owner mapping and stable physical UIDs; independent validation required.
- [ ] FR08 both downstream app round-trip (source extension preservation, graph edit provenance); CII Workbench; browser production app, Windows and licensed CAESAR checks. 
EXACT_NEXT_ACTION: run `node --test tests/cii-to-uxml-converter.test.mjs tests/uxml-to-cii-converter.test.mjs tests/uxml-cii-v14.test.mjs`; with authorized original CII files, `node tests/uxml-cii-native-owner-replay.mjs <original-v14-1> <original-v14-2> <original-v14-3>`. Inspect returned noOpByteExact, wallLines, processLines, nativeCountsUnchanged, revisionRestoreByteExact, unsupportedHeld. Then cross-app review without editing other repositories unless separately authorized.
