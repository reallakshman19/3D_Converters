# Work report: optional API 610 Annex F check and API 610 text corrections (R10.16)

## Assignment
Roadmap plan item "optional API 610 Annex F check", plus the coordinator's four text corrections from the owner's
API 610 review (Dec 26). The owner's API 610 extracts (11th and 12th editions) are used only to check the equations and values.
They are not committed, linked or quoted here.

## Changes
- New kernel `equipment/api610-annex-f.js` (161 lines):
  - F.1.2 for horizontal pumps: a) 2 × Table 5 components; b) F.1/F.2 nozzle interaction; c) F.3 to F.5 at the pump centre.
  - F.2 for vertical in-line pumps supported only by piping: principal stress ≤ 41 MPa, using the Schedule 40 section from the repo pipe table.
- Adapter `equipment-api610.js`:
  - New optional input `annexFCheck`. Empty or NOT_CHECKED gives exactly the old result.
  - New outputs annexFResult, annexFGoverningUtilization and annexFGoverningCheck.
  - Annex F checks are added to the check list.
  - New warning that loads above Table 5 need the purchaser's approval and can give up to 50 % more misalignment.
  - Without Annex F the outputs and assessment are exactly as before. With Annex F chosen and a multiplier above 1, a failed Annex F check makes the result FAIL (disposition API610_ANNEX_F_CHECK_FAILED, allChecksPass false; relabelled to say what it covers). At a multiplier of 1.0 a Table 5 pass stands and Annex F is shown beside it (coordinator review, Dec 26). No status promotion (still BENCHMARK_ONLY).
- Text corrections (coordinator, from the owner's review):
  1. Table 5 SI values are now stated as checked against the 12th edition (2021), with the 11th (2010) the same. The reason PRIMARY_STANDARD_TEXT_NOT_IN_CONTROLLED_PACKAGE stays.
  2. INLINE_AXIS_ASSIGNMENT_ASSUMED and its limitation are removed; the description cites Figure 21 for the in-line axes.
  3. For a vertical in-line pump with a multiplier above 1, the warning now cites clause 6.5 (twice the side-nozzle values only when the supports are not anchored). Horizontal pumps keep the Annex F wording.
  4. New limitation: Table 5 is for steel and alloy-steel casings; the vendor gives limits for other materials.
- FR and MR stay root-sum-square, with no calc change.
- API610_BASIS.md and the kernel header comment are updated. docs/ mirrors are updated.

## Tests
- New tests/api610-annex-f.test.mjs (9 tests), all PASS:
  - F.1.2 hand case written out with the API terms (F.5.1.1 to F.5.1.3, SI constant 1000) against the kernel's M + r × F.
  - The same values in a Y-up model.
  - F.2 SI form against the USC form within 0.5 %.
  - Tension sign along the outward nozzle and the 41 MPa limit.
  - The registry runs Annex F only when chosen and leaves the Table 5 outputs alone; wrong arrangement and missing roles are refused.
  - The corrected registry text is present.
  - Review cases: multiplier 2 with F.1.2 failing at 1.276 gives FAIL; scaled-down loads give PASS; multiplier 1 with Table 5 passing and Annex F failing stays PASS; multiplier 2 with F.2 over 41 MPa gives FAIL.
- tests/equipment-api610-registry.test.mjs: the in-line test now expects no axis warning and the clause 6.5 wording; the docs mirror list adds the new kernel. PASS.
- Engineering set (417 files, 2,667 tests): the only failures are the 7 environment-only files that fail the same way on main. PASS for this change.
