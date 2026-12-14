# 0. PR Mission Control
| Field | Current value |
|---|---|
| Mission | Add PU-A1 R10 to Engineering Calculations |
| Source | Owner request, 2026-12-14 |
| PR | Pending |
| Branch | feat/pu-a1-engineering-workspace-r10 |
| Base | a4de4d87d0920bb38939a28cc231f510e1c65951 |
| Current HEAD | See branch ref |
| PR status | Not opened |
| Current stage | 1: source inspection |
| Last completed stage | Source identification |
| Engineering status | IN_PROGRESS |
| Exact next action | Integrate exact R10 standalone workspace in existing catalogue |
### Handover in 60 seconds
Source R10 SHA256 40eb9a891ee9e6cdd5363293341370c08061c1d4f0b32d7e8201bb5cdf652129. Target existing SUPPORT family. Highest risk: iframe worker/download interoperability. Preserve all three original workspaces; no new solver or artificial gate. No merge without Approved.
# 1. Mission and Engineering Intent
Expose the existing PU-A1 support, grip and preload computation within the engineering console; no new physical assumptions, no false batch API, retain diagnostic warnings. Preserve both root and docs deployment layouts. Use revision-pinned local artifact.
# 2. Mission Status
| Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| Source custody | P0 | VALIDATED | 1 | R10 exact SHA |
| Catalogue and mount | P0 | IN_PROGRESS | 2 | Pending |
| Browser and regression | P0 | NOT_STARTED | 3 | Pending |
# 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| DEC-001 | Decision | P0 | ACCEPTED | Preserve standalone engine; dedicated UI workspace, no fake registry API | Yes |
| RISK-001 | Risk | P0 | INVESTIGATING | Worker/download support inside sandboxed iframe | Yes |
| RISK-002 | Risk | P1 | INVESTIGATING | root/docs static deployment parity | Yes |
