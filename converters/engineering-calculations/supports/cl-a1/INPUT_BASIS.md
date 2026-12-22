# CL-A1 "Fill from R50" — input basis

Every value that **All inputs → Fill from R50** sets beyond the R50 data, with its source.
Code: `fea-master-sourced.mjs` (values) and `fea-master-r50.mjs` (where they are applied).
Owner decisions are dated. The owner's project files are cited by document number, sheet and cell,
not by link, because this repository is public.

## Sourced values

| Input | Value | Units | Source | Kind |
|---|---|---|---|---|
| Pipe wall (pipe inner radius = Rₒ − wall) | STD wall by outside diameter, 2.77 to 9.525 | mm | Torque calc workbook STD-00-000000-CX-1206-00001-0014 (A2), sheet `Pipe Sch`, column M (STD), rows 12–47 ("Tabulated Piping Wall Thicknesses", ANSI B36.10M-2004 / B36.19M-1985). Schedule chosen by the owner, 19 Dec 2026 | Direct reading |
| Pipe wall, NPS 42 and 48 | 9.525 (0.375 in) | mm | ASME B36.10M standard weight (STD). Not in the workbook. Public table: [ASME B36.10 pipe dimensions (projectmaterials)](https://blog.projectmaterials.com/pipes/pipe-dimensions-asme-36-10-19/); official values are in ASME B36.10M itself | Published standard value |
| Shoe web strip free length; joint plate length | 100 | mm | Shoe height E = 100 mm for every size: workbook `Clamped Shoe p1&2`!J14 and row 14; Clamp.pdf (CAL-STD-2-3417-11) p.6; torque calc PDF (CX-1206-00001-0014) pp.7–8 | Direct reading, applied as the free length |
| Shoe web depth (unchanged R50 value) | 250 / 300 / 400 | mm | Equals "MINI. SHOE LENGTH 200°" in drawing STD-00-000000-MP-4337-00001-0022 Rev 01 (2–3": 250, 4–12": 300, 14–24": 400) | Confirms R50 |
| Normal contact (penalty) stiffness kₙ | 3,000 | N/mm³ | Measured steel-on-steel joint stiffness at CL-A1's pressures (below). Chosen by the owner, 19 Dec 2026 | Published test data |

### Contact stiffness basis

CL-A1 enters kₙ in N/mm³ (contact pressure per mm of closure). 1 MPa/µm = 1,000 N/mm³.

- **Measured, 45 steel joint surfaces:** 2.11 to 8.8 MPa/µm (2,110 to 8,800 N/mm³) at 1.91 to 6.3 MPa,
  roughness Sa 1.6 to 5.8 µm; stiffer for smoother surfaces and higher pressure. Example: Sa 3.2 µm at
  1.91 MPa, 2.96 MPa/µm. [An Analytical Model for the Normal Contact Stiffness of Mechanical Joint Surfaces
  Based on Parabolic Cylindrical Asperities (Materials, 2023, PMC10004469)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10004469/).
- **Power law, dry steel-on-steel, Ra 0.8 µm:** kₙ = 3.26254 MPa/µm × (p / 1 MPa)^0.604 (Huang et al., 1993,
  as given in [Wu et al., Frontiers in Mechanical Engineering, 2026](https://www.frontiersin.org/journals/mechanical-engineering/articles/10.3389/fmech.2026.2051029/full)).
  At CL-A1's historical pressures: 0.75 MPa → 2,740 N/mm³; 1.5 MPa → 4,170 N/mm³; 3 MPa (installation) → 6,340 N/mm³.
- **Chosen value:** 3,000 N/mm³, inside both ranges at 1 to 3 MPa for as-rolled surfaces.
- **Numerical check:** `../cl-a1-studies/contact-stiffness-study.mjs` solves the 52 "Fill from R50" slip cases at
  kₙ = 100 to 100,000 N/mm³. From 3,000 to 10,000 N/mm³ the key result changes by a median of 0.12 %
  (bolt seating) and 0.04 % (twist); the one shift-and-twist case that converges at both changes by 1.5 %.
  At 3,000 N/mm³, 34 of the 52 cases converge (23 at the R50 trial value of 100).
- FE software defaults are numerical, not physical, and are not used as the basis:
  [Abaqus/Standard](https://docs.software.vt.edu/abaqusv2024/English/SIMACAEITNRefMap/simaitn-c-contactconstraints.htm)
  defaults to 10 × the underlying element stiffness;
  [ANSYS Mechanical](https://ansyshelp.ansys.com/public/views/secured/corp/v261/en/wb_sim/ds_Contact_Advanced.html)
  derives it from the underlying elements and suggests a factor of 0.01 to 0.1 when bending dominates.

## Assumptions still in the fill

- **Gusset tip depth = web depth** (rectangular shoe web). No supplied file shows the gusset shape; drawing
  -0022 note 7 refers to CL-S1/CL-S2, which were not supplied, and no public standard covers them.
  The torque calc's "Gussett plate width" B (0–271 mm, `Clamped Shoe p1&2` row 16 = shoe drawing
  BA1200DX1051 value − 20) is a width, not a tip depth, and is not used.
- **Contact stiffness is for bare steel on steel.** It does not cover the 0.6–0.8 mm stainless foil that drawing
  -0022 calls for on SS/DSS lines.
- Still R50 trial values, not measured: tangential penalty kₜ = 100 N/mm³, split clearance 3 mm, prescribed
  closure 1 mm, split springs 1×10⁵ N/mm, Young's modulus 210,000 MPa, Poisson ratio 0.3, twist history and meshes.
- Ear fill (owner's choice, 22 Dec 2026): choosing **Strip and joint → Ear (drawing -0022)** before **Fill from R50**
  fills the ear root strip and the perforated-ear joint from clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02,
  clamp table (NPS 2 to 48 are the same in Rev 01): strip length = lever = C/2 − OD/2 − B, strip depth = ear
  thickness B (the ear bends through its thickness), strip width = ear root width A; perforated plate length =
  lever + D, plate width = A, plate thickness = B, hole radius = G/2 at the lever from the root, centred on the
  width as drawn in detail 1. Code: `fea-master-ear.mjs`.
- The bolt force per ear is in no supplied file, so the ear strip and joint loads and the hole bearing pressure
  stay blank and are listed as the gap.
