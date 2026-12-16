# PR_PENDING — PU-A1 external experimental benchmarks

## 0. PR Mission Control
| Item | State |
|---|---|
| Mission | Published evidence comparison without false capacity claims |
| Source | Owner request: validate PU-A1 against published reports and wire new tab |
| PR | PENDING |
| Branch | feat/pu-a1-external-benchmarks-b1 |
| Base | 274eefccdd989c13789223a4324501a64777445a |
| Current HEAD | Resolve live branch |
| PR status | Draft planned, no merge |
| Current stage | Stage 1 — initialization |
| Last completed stage | Source review |
| Engineering status | Source compatibility investigation |
| Exact next action | Create draft PR then implement scoped benchmark tab |

### Handover in 60 seconds
Preserve production solver and separate experimental evidence from incompatible geometry. Highest risk: published torque conflict and extrapolation of elastic model to fracture. Reuse current PU-A1 preload implementation.

## 1. Mission and Engineering Intent
Evaluate measured external behavior and numerical discrepancies with explicit provenance. Do not manufacture fixture dimensions or fit parameters to held-out results. No full-assembly qualification unless compatible experiment exists. No change to released main or solver behavior.

## 2. Mission Status
| Work Item | Priority | Status | Stage | Evidence |
|---|---|---|---|---|
| External source review | Critical | INVESTIGATING | 1 | Eight leads |
| Live app comparison | Critical | NOT_STARTED | 1 | Existing preload routine |
| Benchmark tab | High | NOT_STARTED | 1 | Standalone offline compatibility |

## 3. Engineering Item Register
| ID | Type | Severity | Status | Summary | Current PR? |
|---|---|---|---|---|---|
| RISK-001 | RISK | High | INVESTIGATING | Source torque labels differ; preserve both | Yes |
| RISK-002 | RISK | Critical | INVESTIGATING | Different experimental fixture and post-yield fracture | Yes |
| DEC-001 | DEC | High | ACCEPTED | No solver change or invented missing values | Yes |

## 4. Validation
At least five critical and two general falsifiers, actual desktop/mobile and exported evidence.

## 5. Next tasks
Source-matched replay; C01 friction; carrier shell; joint pressure; integrated experimental review.
