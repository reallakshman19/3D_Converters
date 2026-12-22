# Work report: R4.3 empirical weight dropdowns

Assignment: roadmap R4.3 for ESTIMATION.WEIGHT.EMPIRICAL, under the owner's quality bar of 22 Dec (inputs from dropdowns backed by a database). The component type was a typed string and the rating and size were typed numbers.

## Change
- `catalog/weight-component-prefill.js` (new): the picker lists come from `listEmpiricalWeightSandboxOptions` (frozen empirical model plus the built-in weight master, docs/Masters/wtValveweights.json). A pick fills target, component type, rating and, where the master has sizes, nominal size; each field names the model commit and master.
- `catalog/selector-hub.js`: routes the weight calc to the picker and passes the saved picks so the lists follow them.
- `tabs/engineering-console-weight-control.js` (new): four dependent dropdowns; changing target, component or rating redraws the later lists.
- Datasheet bar and actions wired; docs/ mirrors updated.
- Approach and extrapolation stay as they were (the user's choice).

## Rules kept
- A component, class or size the model and master do not cover is refused with a message, not guessed.
- Where the master has no sizes for a pick, the size stays typed and the page says so.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-weight-prefill.test.mjs (new) | PASS 4/4, including an EXACT run that matches the master weight |
| 384 prefill, console, empirical weight tests | Same 6 failures before and after |
| Full engineering subset | eng-calc-test-set workflow on the PR |
| Browser | NOT_RUN (browser download refused by network settings) |
