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

## Shoe and gusset shape (shoe drawings CL-S1 and CL-S2)

Source: PDO standard drawings STD-00-000000-MP-4337-00001-0023 (CL-S1, horizontal lines) and -0024 (CL-S2, sloped
lines), Rev 01, 18 Nov 2019, supplied by the owner on 26 Dec 2026. The drawings are not kept in this public
repository; the facts below are read from them and written in our own words.

- **Gusset tip depth = root depth.** Both drawings draw the shoe stiffener plates as full-height rectangles between
  the shoe top and base plates, with no taper, for NPS 6 to 24 and NPS 30 to 48. The fill's "rectangular web, tip
  depth = root depth" therefore follows the drawings and is no longer listed as a gap. Code:
  `fea-master-sourced.mjs` (`RECTANGULAR_WEB`).
- **Shoe height:** Table A gives a normal shoe height of 100 mm minimum (250 mm maximum for NPS 2 and 3, 300 mm for
  NPS 4 to 48). The fill's 100 mm free web length (torque calc 0014, `Clamped Shoe p1&2` row 14) is that minimum.
- **Member M:** cut IPE220 for NPS 2 to 6, cut HE220A for NPS 8 to 16, cut HE300A for NPS 18 to 24, and a built-up
  section of 16 mm and 20 mm plates for NPS 30 to 48 (width A 450, 500, 700 and 700 mm for NPS 30, 36, 42 and 48).
  These sections are recorded here only; the fill still takes the web depth and thickness from the R50 trial.
- **Stiffener thickness:** 16 mm for NPS 30 to 48 (section A-A). The drawings give no thickness for the NPS 6 to 24
  shoe stiffeners. The 10 mm dimension in CL-S1's NPS 6 to 24 view belongs to the stiffener plate on the secondary
  member under the shoe, which note 6 leaves to the project's structural engineer for NPS 10 and above. The NPS 6 to 24
  shoe stiffener thickness is still needed from the drawing owner.
- CL-S1 and CL-S2 carry the same Table A; CL-S2 differs only in the sloped-line arrangement.

## Assumptions still in the fill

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
- Bolt force per ear (owner's choice of source, 23 Dec 2026; reading corrected 23 Dec 2026, R7.3): the ear fill
  puts the force on one ear from torque calc workbook STD-00-000000-CX-1206-00001-0014, sheet `Clamped Shoe p1&2`,
  on the ear root strip as the end transverse force Fy, with Fx = 0 and Mz = 0 (the bolt line is the strip end).
  Row 41 = row 11 pipe OD × row 18 clamp width × row 36 clamp strip stress 3 MPa, per DN column P to AC and AF to AI.
  Row 38 is one bolt's minor area × row 20 (the number of bolts), for example U38 = 2 × 144.12 = 288.24 mm² for
  2 × M16, and row 42 = row 41 / row 38. So row 41 is the force carried by all the clamp's bolts together and
  row 42 is the stress in each bolt. The clamp is split on two sides and each ear holds one side's bolts, so the
  force on one ear = row 41 / 2 (DN150: 23,850 / 2 = 11,925 N) and the force in one bolt = row 41 / row 20.
  (PR 530 read row 38 as one bolt's area and put the whole of row 41 on one ear, twice the force; that reading
  is replaced here.) The value stays editable and its cell reference shows next to it.
  Code: `fea-master-ear-bolt.mjs`.
  - Bolt size: taken from drawing -0022 Rev 02, clamp table, column BOLTS DIA x Lg (M12 x 45 for NPS 1/2 to 12,
    M20 x 120 for 14 to 20, M24 x 145 for 24 to 36, M30 x 145 for 42 and 48). Each passes the drawing's hole G
    (14, 22, 26, 33 mm, about 2 to 3 mm clearance). 0014's own bolt (row 19: M16 for NPS 4 to 12, M24 for 42 and
    48, M8 and M10 for NPS 1 and 1-1/2) does not match the drawing and is kept for comparison only.
  - Bolt stress and bolt limit (R7.4, 23 Dec 2026): stress in one bolt = force in one bolt / one bolt's minor area
    (ISO 724 d3 = d - 1.22687 P, coarse pitch). Torque calc 0014's criterion is 225 MPa (cell G50, note B52: 75 % of
    proof stress; a screening criterion, not a code allowable). Where row 41 would stress the drawing bolt above
    225 MPa, the force in each bolt is capped at 225 MPa × the minor area. This is the method 0014 itself uses for
    DN300 (note B52: "the bolt torque is calculated based on maximum bolt stress = 225MPa ... Stress in clamp strip is
    back-calculated to ensure that it is greater than the maximum static stress required"). The force on one ear is
    then the capped force × the bolts per ear, and the matching torque per bolt is 0.2 × F × d (Shigley eq. 8-16, the
    formula 0014 cites in J47).
  - Clamp strip check: strip stress at the capped force = force on all bolts / (row 11 OD × row 18 clamp width). It
    must be at least 0014's maximum static stress, 1.5 MPa (row 21, J24), which is the stress 0014's allowable friction
    loads come from (rows 29 and 34). Below 1.5 MPa the clamp carries strip stress / 1.5 of those loads.

    | NPS | Drawing bolt | Force per bolt at 225 MPa | Torque per bolt | Strip stress | Result |
    | --- | --- | --- | --- | --- | --- |
    | 10 | M12 (76.25 mm²) | 17,156 N (row 41 / 2 = 32,040 N) | 41.2 N·m | 2 × 17,156 / (267 × 80) = 1.606 MPa | PASS |
    | 12 | M12 (76.25 mm²) | 17,156 N (row 41 / 2 = 38,868 N) | 41.2 N·m | 2 × 17,156 / (323.9 × 80) = 1.324 MPa | FAIL, 88 % of 0014's friction load |
    | 14 | M20 (225.19 mm²) | 50,668 N (row 41 / 2 = 55,200 N) | 202.7 N·m | 2 × 50,668 / (368 × 100) = 2.754 MPa | PASS |

    Every other size stays below 225 MPa with 0014's full 3 MPa strip stress. NPS 12 needs 255 MPa in an M12 (35 %
    of the A320 L7 105 ksi minimum yield) to reach 1.5 MPa, or a bigger bolt, which the 14 mm hole does not take.
    The drawing's own torque column (310 and 375 N·m at NPS 10 and 12) is far above the 41 N·m an M12 takes at 225 MPa
    and is not used.
  - NPS map: 1, 1-1/2, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 42 and 48 to DN 25 to 1200. Sizes with no
    column, or with no drawing row (for example NPS 1/2, 3/4, 5, 28, 30, 32 and 36), get no force and show a message instead.
  - The sheet's ODs are its own (DN150 = 159 mm, DN250 = 267 mm), not the B36.10M ODs CL-A1 uses elsewhere, so
    the listed force is used as written.
  - The superseded bolted-shoe calc 3427571 A (friction 0.5, strip stress 2.2 MPa) is not used.
- The perforated-ear joint is a planar model in the ear plane. The bolt clamp force acts through the ear
  thickness, out of that plane, so the joint loads and the hole bearing pressure stay blank and are listed as
  the gap.
