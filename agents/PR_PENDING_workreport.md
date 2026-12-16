# CL-A1 integration — work report
## 0. PR Mission Control
| Field | Value |
|---|---|
| Mission | Synchronize benchmark, design and FEA case identity; preserve source custody |
| Source | Owner RCA 2026-12-16 |
| PR | Pending |
| Branch | feat/cl-a1-integrated-case-authority |
| Base | 8a572fae1b91634bf54e0de81f0b87899fbf1c92 |
| Current HEAD | See branch |
| Stage | 1 — initialized |
| Engineering status | INVESTIGATING |
| Exact next action | Implement common case authority and explicit linked selection |
### Handover in 60 seconds
Separate imports and manual snapshots fragment the workflow. Preserve private source boundaries, exact historical replay and independent submodel semantics. Highest risk: silently associating stale results with a changed selection.
## 1. Mission and Engineering Intent
Reuse production solvers; bind selection to identity and provenance. No mock, no fabricated input or physical validation, no merge without approval.
## 2. Mission Status
| Work item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| INT-B1 case authority | 1 | INVESTIGATING | 1 | Source RCA |
| INT-B2 shared postprocessor | 2 | NOT_STARTED | 1 | Pending |
| INT-B3 physical evidence | 3 | NOT_STARTED | 1 | Pending |
| INT-B4 load paths | 4 | NOT_STARTED | 1 | Pending |
| INT-B5 independent review | 5 | NOT_STARTED | 1 | Pending |
