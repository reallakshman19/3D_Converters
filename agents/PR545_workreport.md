# PR 545 | Preserve original components in standalone XML to CII

[Draft PR 545](https://github.com/reallakshman19/3D_Converters/pull/545) · codex/protect-original-rigid-spans · base bb18fef6 · 23 December 2026

## Status
Local Chromium and writer validation complete. No merge, Pages deployment or change to default switch or weight scale. The request to keep the draft unmerged leaves live acceptance pending.

## Decision
Keep #543's useful pipe classification. The original review pass records occupied intervals before short-node and gasket processing. The writer compares both boundaries on the source line before clearing a rigid pointer. The Run warning includes the component references. Evidence of a part does not assign its weight. Explicit assignments and staged recovery continue through #531.

A flat PSI document with no Pipe wrapper now receives one structural wrapper on its working copy. The original upload is unchanged. When a combined XML repeats a branch name, run verification uses occurrence and node identity. A wrong node still fails the comparison.

## Validation
- FirstpassXML without staging retains four rigid spans at 130–160, 640–670, 1900–1930 and 2070–2100. The remaining 11 candidates are pipe. The four unverified masses are not added. UXML preserves RIGID in the CII element type field without inventing a catalogue identity.
- With matching Sjson.json the CII remains byte-identical to the #543 staged control. 27 assignments total 1,418.2 kg. Four unresolved loads total 51.6 kg. Eleven staged elbows, PS-12171 REST and PS-12166 REST_STOP passed.
- EF-05 with the shipped weight master retains 6,445 kg and 195 rigids with the switch on. Off gives 9,184.032 kg and 211 rigids. All 16 converted pipes have the 0.01 mm placeholder wall in the absence of class data. The warning lists all 16. Review the class before using these loads.
- Off matched the #531 CII byte for byte in three comparable controls, including EF-05 with and without the master and unstaged FirstpassXML without manually loaded masters.
- 35 repository XML inputs including related exports and fixtures, two switch positions each. All 70 CII and 70 UXML downloads succeeded in Chromium. Across 8,451 element pairs the parsed geometry, non-rigid fields, retained rigid weights and auxiliary tables agreed. UXML aggregate rigid mass matched each CII. 155 changes to pipe, 110 low wall warnings by span and 14 original spans retained across all files. This is a software comparison, not independent physical validation.
- The first sweep exposed two extra failures. The 82-branch combined file and five-branch flat witness were rerun both ways after correction. Final UI replay checked both warning captions and downloaded element types.
- The #531 browser test passed ten recoverable scenarios and rejected truncated XML without a usable model. All three v0.45 Python scripts passed. A concurrent local test run encountered temporary XML interference. The final serialized Node run passed 130 of 130 tests, including the updated config contract.

## Appendix A | Reproduction
Run the following from the repository root with Python Playwright, CHROMIUM_PATH and Node available.

```sh
python tests/xml-cii-original-spans-browser.py
python tests/xml-cii-v045-download-browser.py
node --test-concurrency=1 --experimental-vm-modules --test tests/xml-cii-original-spans.test.mjs tests/xml-cii-v045-{weight-custody,connection-weights,plain-pipe-switch}.test.mjs tests/xml-cii-{iso-elbows,run-weight-rows,active-restraint-coverage,active-restraint-audit}.test.mjs tests/cii-to-uxml-converter.test.mjs
```

Native CAESAR II execution and live Pages replay are outside the completed validation. No independent reviewer was appointed.
