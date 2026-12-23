# Work report: PR 539, R6.4 thermowell frequency and stress checks (PIPE.THERMOWELL.STRESS)

Assignment: the owner asked on 23 Dec 2026 to research and fix the thermowell stress checks. The coordinator relayed
the choice to build them with the standard's factors as required inputs, benchmarked on ASME's published example.

## Source
ASME's own example problem "Proper Design of a Thermowell in Power Piping" (to PTC 19.3 TW-2010), on asme.org. It
prints every input, the equation numbers and every intermediate result. The relationships it states are used as written:
fs = Ns V / B; Re = rho V B / mu; fa = (1.875^2 / 2 pi) sqrt(E I / (m L^4)) with Da = (A + B) / 2; fn = Hf Ha,f Ha,s fa;
fc = Hc fn; V_IR = B fc / (2 Ns); FM = 1 / (1 - r^2), F'M = 1 / (1 - r'^2); pressure stresses Sr, St, Sa; SD = GSP C_D q;
S'd = GSP F'M C_d q; Sl = GSP FM C_l q; So = Kt sqrt(S'd^2 + Sl^2); von Mises against 1.5 S; FT = E / E_ref; limit FT FE Sf;
frequency limit fs < 0.4 fc. At in-line resonance F'M = 1 / (2 zeta), which reproduces the example's F'M = 1000 at zeta 0.0005.

## Not in the app (user inputs, no defaults)
Hf, Ha,f, Ha,s, Hc, GSP, Kt, Sf (fatigue table), shank and tip pressure ratings, Strouhal number, C_D, C_d, C_l, damping.
Above fs / fc = 0.4 the frequency check is INDETERMINATE (the standard's Scruton-number bands are not public).

## Change
- `converters/vibration/thermowell/stress-ptc193.js` (new, 150 lines): the checks, SI inputs.
- `converters/engineering-calculations/adapters/pipe-thermowell-stress.js` (new): calc PIPE.THERMOWELL.STRESS, family PIPE,
  screening, designAuthority false.
- `validation/suites/pipe-thermowell-stress.js` (new): 1 PUBLISHED case (every printed value, 0.3 %), 5 HAND, 3 REFUSAL.
- `validation/thermowell-analyzers.js` (new): scope and stress step breakdowns, moved out of `analysis-formatter.js`
  to keep it under 300 lines.
- Schematic: the stress calc draws its well with the scope figure.
- Records: `ValidationRecords/EngineeringCalculations/PIPE.THERMOWELL.STRESS` (9/9).

## Results
| Check | Result |
| --- | --- |
| ASME example, all 19 printed values within 0.3 % | PASS (largest gap 0.02 %, the resonance stress) |
| tests/pipe-thermowell-stress.test.mjs | PASS 4/4 |
| tests/engineering-calculation-validation-reports.test.mjs | PASS |
| engineering, vibration, pipe, schematic and module tests | same failures as main, none new |
| Browser | NOT_RUN |
