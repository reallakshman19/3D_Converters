# 0. PR Mission Control
| Field | Current value |
|---|---|
| Mission | Add PU-A1 R10 to Engineering Calculations |
| Source | Owner request 2026-12-14 |
| PR | [#455](https://github.com/reallakshman19/3D_Converters/pull/455) |
| Branch | feat/pu-a1-engineering-workspace-r10 |
| Base commit | a4de4d87d0920bb38939a28cc231f510e1c65951 |
| Implementation checkpoint | 5338079b4d7f8c5331129065c6c15675e27c8084 |
| Current HEAD | PR #455 live branch ref; this report is in the validation follow-up commit |
| PR status | OPEN draft; unmerged |
| Current stage | 3 — integration verification |
| Last completed stage | 2 — implementation, report renamed |
| Engineering status | IMPLEMENTED; isolated Chromium validated, deployed route not yet verified |
| Exact next action | Run repository test suite and preview route; inspect CI at exact HEAD |
### Handover in 60 seconds
PU-A1 R10 is accessible in Engineering Calculations > Calculations > Local Supports & Attachments > PU-A1 · Support / U-bolt. All three original workspaces execute unchanged; local full-page fallback provided. Source blob 817c8b94685616885f1a1b276258ecca777f9b25 matches local SHA-256 40eb9a891ee9e6cdd5363293341370c08061c1d4f0b32d7e8201bb5cdf652129. Highest remaining risk: full application route and CI verification. Do not merge without Approved.
# 1. Mission and Engineering Intent
Expose the existing support design, rotational grip and preload solver without introducing a second engineering kernel. Preserve the R10 force/strength warnings, geometry porting, installed-state replay and case exports. Dedicated catalogue workspace (not an invented batch solver). Both root and docs use exact same asset blob and matching UI modules. Cache-chain version updated to 20261214-pua1-r10-1. Generated standalone release exceeds normal source-module length; new hand-written module is small. No new calculation gate or field assumptions. Unsaved iframe state is discarded on navigation; save/open via calculator.
# 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Exact release asset | P0 | VALIDATED | 1 | SHA256 and Git blob equal |
| Catalogue selection and deep link resolution | P0 | IMPLEMENTED | 2 | Source readback |
| Root/docs parity | P0 | VALIDATED | 2 | Same blob SHA |
| Sandbox solver and export | P0 | VALIDATED | 3 | 9 Chromium checks on actual R10 in srcdoc iframe |
| Repository test file | P0 | IMPLEMENTED | 3 | tests/engineering-pua1-workspace.test.mjs |
| Full app/deployed route | P0 | INVESTIGATING | 3 | HTTP navigation blocked by environment; GitHub CI not asserted |
# 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| DEC-001 | Decision | P0 | ACCEPTED | Dedicated full-product catalogue surface; preserve registry and equations | Yes |
| DEC-002 | Decision | P1 | ACCEPTED | Isolated sandbox allow-scripts and allow-downloads, no same-origin; versioned local URL | Yes |
| RISK-001 | Risk | P0 | VALIDATED | Real worker, downloads, reopen, isolation tested in Chromium srcdoc | Yes |
| RISK-002 | Risk | P1 | VALIDATED | Root and docs same blob; versioned import chain | Yes |
| RISK-003 | Risk | P0 | INVESTIGATING | Browser environment blocks actual HTTP/Pages navigation; repo test execution pending | Yes |
| DEBT-001 | Debt | P1 | ACCEPTED | Versioned generated release asset rather than native batch API; source custody in PU-A1 R10 source package | Yes |
| DEBT-002 | Debt | P1 | ACCEPTED | R10 limitations: physical calibration, flexible flange/washer and asymmetric legacy service solver | No |
# 4. Falsifiers actually executed
Actual R10 in isolated Chromium iframe via srcdoc (same sandbox flags as implementation); test host harness only, not a live repo route. Local HTTP attempt failed ERR_BLOCKED_BY_ADMINISTRATOR.
1. Exact release bytes embedded; 2. Design, RG and Preload tabs present; 3. 30-degree zero-start force = 34950.42574803651 N; 4. Unknown-force diagnostic retained; 5. Actual sandboxed save download; 6. Case JSON reopened; 7. Real coupled Blob worker completes at [1944.3000000072336,1944.299999962222] N; 8. No JS page errors; 9. Parent cannot inspect child DOM. 9/9. Critical: 2–7; general: 1,8,9. Remote source readback confirms all paired changed files identical prior to cache update. New repository tests authored, not executed here.
# 5. Next tasks
1. Run 5 new Node integration tests and existing console/model suites.
2. Test full console navigation and both deployment layouts (2 routes, 3 calculator tabs each).
3. Verify live save/open, worker and export (5 workflow checks).
4. Compare 3 original solver outputs against R10 (unchanged artifact).
5. Review CI and owner merge decision. No auto-merge.
