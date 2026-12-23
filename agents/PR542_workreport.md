# PR 542 | Standalone Source | UXML and XML repair

[Draft](https://github.com/reallakshman19/3D_Converters/pull/542) · codex/standalone-source-uxml-repair · 094f25fa · 23 December 2026

## Status
Local validation complete. No merge or rollout. No changes to solver defaults or TopoFix. Owner drawings remain outside GitHub.

## Concept and decision
Reuse the existing UXML to PSI116 projection in Source and preserve the original File. This lets the current Run workflow keep a single source of geometry and exposes projection losses before download. Only lexically recoverable errors are repaired on the working copy. Structural ambiguity is never repaired by inventing geometry. A DTD disables lexical repair. UTF-8 and BOM-marked UTF-16 are supported.

The legacy projection converts kg back to force. Standalone reimport must preserve kg if the declared mass agrees with the weight and original field divided by its declared scale. The source-specific check leaves the legacy path unchanged elsewhere.

## Evidence
Local Chromium with real uploads. Each row produced Download CII and Download UXML and passed paired readback through PipeComponentData. Projection counts describe intermediate placement only.

| Source | Placement or repair | Result |
|---|---|---|
| Original XML | Bare ampersand at line 25 column 19 | Repaired file and 1,472,972 byte CII each matched the manual control exactly |
| Large UXML | 811/812, nine warnings | Off-route elbow omitted. Missing mass unresolved |
| WT01_C2 | 36/36, eight warnings | 179.4 kg at readback |
| Weighted UXML | 191/191, 18 warnings | 27 positive mass values retained, 1,418.2 kg |

81 targeted Node tests passed. The existing Chromium suite produced both downloads in ten recoverable cases including zero and missing weights, process gaps, configuration and staging errors. Unparseable geometry produced no stale result. A separate browser check verified malformed replacement clears the source, mixed XML and UXML intake and UTF-16 decoding. Named and numeric entities, comments, CDATA, processing instructions, DTDs, numeric fragments and repeat repairs have explicit tests.

## Appendix A
Run node --experimental-vm-modules --test tests/xml-cii-source-intake.test.mjs tests/xml-cii-v045-weight-custody.test.mjs tests/xml-cii-v045-connection-weights.test.mjs tests/cii-to-uxml-converter.test.mjs and python tests/xml-cii-v045-download-browser.py. Standalone UI and paired importer tested locally. Native CAESAR II, live Pages and remote preview rendering were not validated here. Follow up on the omitted elbow before claiming lossless exchange.
