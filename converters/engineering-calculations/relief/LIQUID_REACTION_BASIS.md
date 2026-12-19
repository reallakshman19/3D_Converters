# Liquid relief valve reaction force: method basis

Calculation `RELIEF.LIQUID.REACTION_FORCE`, kernel `relief/liquid-reaction.js`. State: BENCHMARK_ONLY, not Code or design authority.

## Why a workbook method

API 520 Part II gives a reaction force equation for gas or vapour discharge only. It has no liquid equation
([SST CAEPIPE relief valve load analysis note](https://www.sstusa.com/docs/tech_manual/relief_valve_load_analysis.htm):
"There is no discussion in this section of API 520, Part II, about the reaction force developed during a liquid release").
The method here is the one both controlled workbooks use.

## Equations

| Step | Equation | Basis |
|---|---|---|
| Actual flow | G = Gr · A / Ar | Both workbooks (rated flow of the selected orifice) |
| Velocity | v = √(2 (Ps − PD) / ρ) | Incompressible Bernoulli, liquid at rest at the valve inlet, no losses ([NASA Glenn, Bernoulli's equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/bernoullis-equation/)). Rev A sheet "Theory" section states the same derivation. |
| Steady force | R = G · v (= ρ Aj v²) | Momentum: force = mass flow × change in velocity (Rev A sheet). Same momentum term as the thrust equation F = ṁ·Ve + (Pe − P0)·Ae ([NASA Glenn, rocket thrust summary](https://www.grc.nasa.gov/www/K-12/airplane/rktthsum.html)); the exit-pressure term is not used, as in both workbooks. |
| Dynamic force | R_dyn = DLF · R | Both workbooks use DLF = 2.0; user enters it. |
| Components | R·cos θ, R·sin θ | Both workbooks use θ = 45° (0.707). User enters θ. |

In workbook units, G/8.0498 · √(ΔP[bar]/ρ) N with G in kg/h is the same expression: 3600/√(2·10⁵) = 8.0498.

## Workbook differences (reproduced by inputs, not by code branches)

| Item | ITHACA Liquid Relief | AMEC Liquid Flow Rev A |
|---|---|---|
| ΔP | gauge (Ps − Pout) + 1 bar, i.e. outlet taken as 0 bara | Ps(abs) − PD(abs), PD = 0 in the worked case |
| DLF applied to | Rh only (Rv = 0.707 R steady) | R, so Rh = Rv = 0.707 · DLF · R |
| Constants | 8.05, 0.707 | 8.0498, 0.70710678 |

The kernel outputs steady and dynamic forces and both components of each, so either sheet's reported values can be read off.

## Not covered

Flashing or two-phase flow, water hammer or valve opening transients, friction losses in the inlet, and elbow or support loads
in the discharge piping.
