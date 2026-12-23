# PR 543: v0.45 CII, plain pipe is pipe, with a switch on the Run page

- Branch `claude/eager-dijkstra-c8bpbt`, base `main` 094f25faa. Approved by the Owner on 23 Dec 2026: all such pieces become pipe, also those the source marks as rigid, with a toggle icon in the UI.
- Criticality: ENGINEERING_CRITICAL (changes which CII elements are rigid on the live Run page).
- Merge: Owner only, not given.
- Exact next action: follow CI on PR 543, then the Owner decides on the merge.

## Problem

The writer makes an element rigid when its end node is marked rigid, and when it runs from a rigid node to a flange. Some of these elements hold no component:

- A: pipe between two flanged joints. The source does not mark it rigid.
- B: pipe, elbows and supports up to the start of a tee, olet or other part, where the source marks that start as rigid.

The app then matched a weight to them by length and bore. EF-05: 16 pieces, 2739.0 kg of 9184.0 kg.

## Rule

With the switch on (default), a rigid element becomes pipe when all of this holds:

- it ends at a node with Endpoint 1, and its start is known and is another component;
- only PIPE, ATTA, BRAN, ELBO, BEND, REDU, TEE or OLET lies in it; a RIGID end counts as the kind of its part's other nodes. Any other kind, also an unknown one, keeps it rigid;
- it has 0 kg, or a weight the app itself matched. A weight from the source, or typed or picked by a person, keeps it rigid.

The 12 EF-05 pieces with a PCOM in them stay rigid. With the switch off the engine gets no list and the result is as before.

## Files

- `v045/converters/scripts/cii2019_plain_pipe.py`: the rule and the Run log lines; called last in `xml_to_cii2019_runtime_custody.py`; `engine.js` loads it in the browser.
- `v045/tabs/xml-cii-2019-standalone/xml-cii-plain-pipe.js`, `xml-cii-connection-weights.js` (`matchedByApp`, split from `matchedBesideBlinds`), `xml-cii-workflow-service.js`: name the app's own weights to the engine.
- `v045/converters/xml-cii2019-core/plain-pipe-option.js`; `xml-cii-workflow-ui-adapter.js` and `xml-cii-adapted-state.js` put the switch into the Run's and the review's config.
- `run-weight-ends.js` (`plain`), `weight-match-model.js`: no review row for such a piece, unless a weight was typed for it.
- `ui-adapted/xml-cii-adapted-plain-pipe-switch.js`, `xml-cii-adapted-output-run.js`: the switch.
- `scripts/xml229-v045-weight-source.mjs`: the browser checks' own list, read from the source without app code, follows the rule.
- Tests: `xml-cii-v045-plain-pipe.test.py`, `xml-cii-v045-plain-pipe-switch.test.mjs` (new); `xml-cii-run-weight-rows.test.mjs` runs its list and CII checks with the switch off, as before, and on.
- `.backups/log.json`: backup tool.

## Checks

- PASS: 35 models with the weight master and 35 without, against main 998983ff8. Off: CII and weight log the same for all 70. On: 21 of 35 change; every change is one of these pieces to pipe; geometry and other element data unchanged.
- PASS: HAND cases (`xml-cii-v045-plain-pipe.test.py`): A and B, a support, reducer or olet inside, seven kinds of component inside, typed or source weight, no weight, switch off, a component's own element.
- PASS: with every review row answered, the CII has each answer once and no other weight, switch off and on (EF-05 branches and the test header). A weight typed for such a piece stays in the CII.
- PASS in Chromium: EF-05 on/off: the CIIs differ in exactly 16 elements, 2739.0 kg. WSW on/off: 6 rigid entries less. Test header with the review on: 26 rows, 28 with the switch off. Mouse, Space and Enter; the state stays after a page change; no page errors.
- PASS: 121 related suites on this branch, 120 on main: the same 32 fail on both with the same errors, no new failure.
- NOT_RUN: opening a CII in CAESAR II; Mode B in a browser.

## Limits

- Wall thickness: without a piping class list, or a source that gives it, the CII has 0.01 mm for all pipe, as before. CAESAR II then has no real weight for these pieces either. In files with walls (golden-30, LAUNCHERTOPO, ExpectedXML, EF-05 enriched-3) these pieces have the real wall.
- The Enriched XML still has the app's weights on these nodes. Used as a new source, they count as source weights and the pieces stay rigid.
- The switch is kept while the page is open, not in the browser's storage: it is on again after a reload.
