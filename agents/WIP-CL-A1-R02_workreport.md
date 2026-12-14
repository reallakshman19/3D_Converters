# CL-A1 R02 — mission control
Stage 1 | ENGINEERING_CRITICAL | Base 8a4207aa2a02eca79b338548432a60238e2952f3 | feat/cl-a1-coupled-mechanics-r02
Mission: independent clamp contact compatibility and shoe load transfer; no PU-A1 changes, no merge. Source: owner-approved independent plan audit 14 Dec 2026.
Handover: R01 Drive source conditional; main has PU-A1-only catalog. Implement independent CL-A1 reduced mechanics with explicit limitations, six-component load transformation and reproducible benchmarks. Private source data stays in owner Drive; generic calculator accepts actual geometry. No publication of confidential drawing/workbook tables.
|Item|Priority|Status|Evidence|
|---|---|---|---|
|CL-01B|P0|IN_PROGRESS|Source audit; actual geometry input|
|CL-02B|P0|IN_PROGRESS|Coupled reduced ring|
|CL-03B|P0|IN_PROGRESS|Structural load path|
|CL-04/05|P1|NOT_STARTED|Nonlinear FEA/physical validation|
Risks: RISK-001 torque semantics, RISK-002 asymmetric contact, RISK-003 unsupported source geometry, RISK-004 independent physical validation absent. DEC-001 new workspace, no hidden defaults; numerical limitations advisory. Existing open PRs inspected; no clamp-specific PR found in first 30. Next: implement and execute falsifiers; independent numerical oracle, not cached workbook values.
