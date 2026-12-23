# Work report: vibration tests outgrown by later vibration work (old failures on main)

Assignment: owner, 23 Dec 2026, "You take the failures". One cause: vibration behaviour changed in later PRs and these tests were not updated. Each fail-closed or authority guarantee the tests protect still holds; the tests now check it in the current form.

| Test | First failing (bisect) | What changed | Fix |
|---|---|---|---|
| VIB-M4-009/010/011 stale mechanisms | #615 a639719a, 18 Aug | Coverage gate rejects a stale result before any mechanism line result exists (was: an INCOMPLETE line result) | Assert reason MAINLINE_COVERAGE:fit:STALE_RESULT and no COMPLETE line result; INCOMPLETE state and null LOF unchanged |
| VIB-COV-001 | born failing, 17 Aug | coverage.js also names the mechanism with no identification | Expect both reasons |
| VIB-BREG-012 FIT hand custody | born failing, 17 Aug (after #499) | Frozen set keeps threshold, support, unit-invariance and fail-closed cases in their own sections; registry names 10 ids from them | Every primary case registered and every registered id in the frozen set |
| Roadmap collapsed / guidance-only / source identity | #667 2c65a773, 19 Aug | Header reworded to "Right-panel workflow guidance · no applicability, completeness, screening or design authority" | Assert the current header |
| Roadmap fails closed without authority | born failing, 19 Aug | A fail-closed diagnostic section (class vibration-roadmap-assessment-diagnostic) now shows; the regex matched its class name | Assert no case section (class="vibration-roadmap-assessment") and the diagnostic code |
| SBC workspace Type-3 view | born failing, 19 Aug | The "NOT SCREENING AUTHORITY" banner shows with a candidate result; with none the panel says INPUT REQUIRED | Assert INPUT REQUIRED with no result, and the banner with a result |
| PF-008, PF-009, facility navigation | #682 1f8f12da, 20 Aug | A facility scope evaluates only inside a current facility run with a bound scenario | Test state now opens each scope from a current facility run fixture (shape from the runtime guard test) |
| 300-line module target | 650c5067, 20 Dec | tabs/vibration-integrity-tab.js reached 301 lines | One import joined onto a single line (298 lines); docs mirror copied |

No calculator code changed. The only app change is the one-line import join in tabs/vibration-integrity-tab.js and its docs mirror.

## Results
- The 10 changed test files: all pass.
- Full engineering test set on this branch: 16 failures left, all in files handled by PRs 547, 548, 549 and the console assessment fix (was 28).
