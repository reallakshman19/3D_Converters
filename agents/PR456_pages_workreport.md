# PR456 — Pages deployment incident

## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Restore reliable Pages deployment |
| Source | https://github.com/reallakshman19/3D_Converters/actions/runs/49338843300 |
| PR | 456 (draft) |
| Branch | fix/pages-artifact-discovery |
| Base | 8a4207aa2a02eca79b338548432a60238e2952f3 |
| Current HEAD | This implementation commit; exact SHA is in PR metadata |
| Current stage | 3 — source validation |
| Last completed stage | 2 — implementation |
| Engineering status | Both failure mechanisms confirmed; 7/7 source falsifiers passed; production deployment unverified |
| Next action | Await owner approval; verify the new main deployment and published page |

### Handover in 60 seconds
Attempt 1 uploaded artifact 16783330088 (93,065,674 bytes), but immediate deploy lookup found zero; subsequent REST read found it. Attempt 2 rerun uploaded artifact 16783979139, then deployment found two same-name artifacts and failed. Both artifacts are nonexpired and belong to the same run. Unique per-run/attempt artifact names plus bounded exact-ID discovery polling fix these two observed failure mechanisms. The original run uses the old workflow; rerunning it again is not a fix. No merge or direct main change.

## 1. Mission and Engineering Intent
Preserve the existing app/archive and official Pages deployment. Add no app-specific gate or false success. Workflow polls only its own run/name with exact returned ID; after bounded uncertainty it warns and attempts deployment. Preserve main push and manual dispatch triggers, existing deployment environment, concurrency and real deploy errors. No application changes. U-bolt and clamp engineering remain independent and outside this PR.

## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| RCA | P0 | VALIDATED | 1 | Both attempt logs and artifact REST metadata |
| Retry original run | P0 | DONE | 1 | Attempt 2 exposed duplicate-name error |
| Unique names and bounded retry | P0 | VALIDATED | 3 | 7/7 source checks; no runner execution yet |
| Production deployment | P0 | NOT_STARTED | 3 | New workflow not on main |

## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| ISS-001 | Defect | P0 | IMPLEMENTED | Discovery lag after successful upload | Yes |
| ISS-002 | Defect | P0 | IMPLEMENTED | Same-name artifacts across attempts | Yes |
| DEC-001 | Decision | P0 | ACCEPTED | Exact-ID polling plus attempt-specific names; no blind delay | Yes |
| RISK-001 | Risk | P1 | ACCEPTED | Provider outage may outlast retries; actual deploy failure remains visible | Yes |

## 4. Validation plan
CF1 verify attempt-1 upload and zero discovery; CF2 verify later API visibility; CF3 verify attempt-2 two same-name artifacts; CF4 confirm official action input/output contracts; CF5 confirm unique name passed to both upload and deployment and exact-ID polling. GF1 preserve branch triggers, environment, concurrency and app archive; GF2 ensure bounded retries and authentic deployment outcome. Separate source checks from live deployment validation. Next: exact candidate source replay; inspect CI; production deployment only after approval; verify published page; retain incident record.

## Report custody
Existing agents/PR456_workreport.md on base is an unrelated AIV report; preserved byte-for-byte. This distinct incident report uses a Pages suffix to avoid overwriting it.

## 5. Source validation result
Verified candidate bb56847acdd8ff634d33d519e2487afbbb9f4be5: CF1 original exact-run artifact visible; CF2 two same-name artifacts after rerun; CF3 attempt-specific name; CF4 shared upload/deploy name and artifact ID; CF5 exact run/name/ID and expiry filter; GF1 original triggers, archive, environment and concurrency unchanged, only three scoped files in compare; GF2 bounded polling and no continue-on-error. 7/7 source-level checks passed, not live production validation. Original AIV work report restored byte-for-byte. Production deploy must be performed with approved new main workflow; old run cannot benefit from a changed workflow. No merge.
