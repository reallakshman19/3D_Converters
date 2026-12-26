# Work report: plain pages, no status labels or run-mode switch (roadmap R10.15)

## Assignment
Owner, Dec 26: "when you can remove 'qualified', 'screen only' etc". Display change only: remove the status pills, repeated banners and the strict/screening run-mode choice from the calculation list, page headers, results and the AIV and CL-A1 pages; keep the limits that change how a result may be used, in plain words; keep every registry state, codeCompliance flag and the statuses in exports and validation records; no calculation result changes. Fault R10.13.10 (blast and the other screening calcs could not press Calculate in the default strict mode) is closed here.

## Change
- New `tabs/engineering-console-plain-labels.js`: the run mode each calculation uses (its declared `requiredQualificationMode`, otherwise strict), the plain limit notes, the "Not available here" note for blocked entries, and the Basis tab sentence built from each validation suite's own summary and out-of-scope list.
- Console (`engineering-calculation-console-view.js`, `-sections.js`, `engineering-calculations-tab.js`): no state pill in the list or the header, no workspace pills, no Qualification picker; results drop the Qualification, Design authority, Code compliance and Governing eligible cards (Execution and Execution ID stay); the Checks table drops the Authority column; the Basis tab drops Method state, Lifecycle and Qualification issue and gains "What the result was checked against"; the adapter's "SCREENING ONLY" banner is replaced by a plain limit note for four calcs and by nothing for the rest.
- Vibration landing: no status pills, authority labels or authority banner; one plain line that no result is a design approval or a complete vibration integrity assessment; the tables-over-drawings rule kept in plain words.
- AIV page: header and banners in plain words (likelihood of failure per discontinuity; line result is a candidate only; not linked to a facility); "Screening release QUALIFIED" and "Design authority false" removed from the historical benchmark summary.
- CL-A1 page: the top note in plain words ("These results are not a field rating").
- `engineering/workpacks/VIB-AIV.json`: the two display drift gates now require the new wording and forbid the workspace pill.
- No registry file changed: every qualificationState, screeningAuthority, codeCompliance and requiredQualificationMode is as before. Exports and validation records unchanged.

## Tests
- New `tests/plain-labels.test.mjs`: 8 pass (declared mode used; every runnable calc can press Calculate; blast Calculate enabled; no pills; blocked entries keep "Execution blocked" and the LAFEA link; limits kept; Basis sentence; no compliance cards; registry unchanged and nothing code compliant).
- Updated tests that asserted the old labels: assessment presentation (no change needed after keeping the Execution cards), FIT preflight, console static, SBC main line (the picker test is replaced by a no-picker test), AIV topology view, AIV workbench UI, AIV and FIT work-pack drift, SBC activation. Each now asserts the label is gone and, where the old test checked a registry state through the label, checks the registry value directly.
- Engineering test set: 2,666 tests, 2,656 pass, 7 fail, 3 skipped. The same 7 fail on main (six CL-A1 R04c-R09 files that need the drawing source in the environment, and the B31.3 preview wall audit controller).
- Browser check on the branch: NOT_RUN (no headless browser here).

## B31.3 material design run mode (owner's decision, Dec 26)
`PIPE.B313.MATERIAL_DESIGN` declares no mode. The owner chose the built-in table ("Yes, merge that way", Dec 26), so the page runs that calc in screening through a page run-mode entry in `tabs/engineering-console-plain-labels.js`; a picked material with no typed factors calculates from the table. The registry entry, its state and the REFUSE_STRICT validation case are unchanged, and strict still refuses. Test: `tests/plain-labels.test.mjs` runs the console request path with a picked A106 B material in the page mode (calculates, S from the table) and in strict (refused with B313_FACTOR_DATA_INCOMPLETE).

## Review fixes (coordinator, Dec 26)
- `tabs/vibration-aiv-qualification-tab.js` line 36 (and docs/ copy) had an unescaped apostrophe in a single-quoted string ("the facility's AIV check"), so the module did not parse and the AIV page would not open. Reworded to "do not cover the AIV check for the facility". `node --input-type=module --check` now exits 0 on both copies.
- New `tests/console-modules-syntax.test.mjs`: walks every module the calculations console can load (the AIV and FIT workspaces it imports on demand included) and syntax-checks each one in tabs/ and docs/. It fails on the old head with the two SyntaxError lines and passes now.
- The B31.3 thickness and material design pages get a plain note on where the picker factors come from: the app's own table for six materials (the owner's screening values); S compared with ASME B31.3-2022 Table A-1, within 1.2 %; the B31.3 extract on file (Table A-1/A-1M and para 302.3.2 only) has no E, W or Y tables, so those have not been checked against the Code. Consistent with the B31.3 suite's scope note. The mode for the material design page waits for the owner.
- Engineering test set after the fixes: 2,671 tests, 2,661 pass, the same 7 environment-only failures as main, 3 skipped.

## Highest risk
A page or test elsewhere that reads the removed labels. Searched tabs/ and tests/ for each removed string.
