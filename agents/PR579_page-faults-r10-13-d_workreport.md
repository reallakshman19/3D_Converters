# Work report: fourth page-fixes pass (R10.13), CL-A1 grip load point wording

Display changes only. No calculation, default, input value, status contract or exported field changes.

## Assignment
Owner picked "Draft the PR" on 27 Dec 2026 for four items found in the R10.2 live check:
1. CL-A1 service loads section: say where the loads go.
2. API 610 pictorial badge shown green on a failing case.
3. API 610 pictorial covering the nozzle table.
4. CL-A1 plate table shows "-0" for the overlap area.

## What changed
- CL-A1 index.html, section 02 Signed service loads: "Enter the loads at the pipe axis, the pipe load
  reference axis on clamp drawing STD-00-000000-MP-4337-00001-0022; the grip check uses Fx and Mx exactly
  as entered. Offset is from the shoe/weld section origin to that load point, so it is the height of the
  pipe axis above the shoe origin." Replaces "Enter loads at one common reference".
  Basis: empirical-design.mjs takes the grip demand from c.loads as entered, while the shoe, weld and
  section checks transfer the loads by the offset (mechanics.mjs transfer). The drawing's pipe load
  reference axis sketch puts V, L and C on the pipe centreline; the workbook load trial applies its loads
  at lever K16 above the shoe (M = F x h). The empirical envelope page already says "at the pipe axis".
  Built-in worked example and workbook trial already enter loads at the pipe axis, so no result changes.
  Size of the gap it closes: worked example loads entered at the shoe origin (100 mm below the axis)
  should give a grip demand of 1,864 N; the check would use 1,200 N (12.1 % vs 7.8 % at minimum pressure).
- tabs/engineering-schematics/equipment-schematic.js: nozzleStatusKind(outputs) gives the badge 'warn'
  (amber) when allChecksPass is false or a governing / combined utilization is above 1, the same
  convention as the AIV, B31.3, bolt and Chapter IX pictorials.
- tabs/engineering-calculations.css: where a full-width nozzle table follows the sticky preview, the
  preview is static, so it no longer slides over the table while scrolling.
- CL-A1 display-number.mjs (new, 8 lines): formatTableNumber shows a value that rounds to zero as 0, never
  "-0". workspace.mjs table formatter uses it. Stored values unchanged.
- docs/ mirrors updated byte for byte; import check: 0 missing, 0 mirror differences.

## Tests
- tests/engineering-api610-badge-status.test.mjs (3 tests): badge kind, rendered warn/ok class, CSS rule.
- tests/engineering-cl-a1-table-negative-zero.test.mjs (3 tests): -0 and -1e-13 show as 0, other numbers
  keep seven figures and grouping, the service loads text names the pipe axis.

| Check | Result |
| --- | --- |
| New tests (6) | PASS |
| Engineering test set (392 files, 2,594 tests, CI list) | PASS: 2,591 pass, 0 fail, 3 skipped |
| Engineering and equipment tests (36 files, 362 tests) | PASS |
| Browser check of the changed pages | NOT_RUN until merged and deployed |
