# CL-A1 "Fill from R50" — input basis

Every value that **All inputs → Fill from R50** sets beyond the R50 data, with its source, and the values you type.
Code: `fea-master-sourced.mjs` (values) and `fea-master-r50.mjs` (where they are applied).
Owner decisions are dated. The owner's project files are cited by document number, sheet and cell,
not by link, because this repository is public.

## Values you type

The page has no built-in value for these six (since 28 Dec 2026). Type them on the
**Design** tab from your own clamp calculation, or use **Load R50 data** with your own R50 file, which stays in your
browser and fills them for the sizes it covers.

| Input | Units | Where on the Design tab | Without it |
|---|---|---|---|
| Interface friction coefficient | none | Loads & grip | No grip result; twist slip and shift-and-twist slip wait |
| Minimum prescribed service pressure | MPa | Loads & grip | No grip result; pipe wall, clamp ring and slip checks wait |
| Maximum prescribed service pressure | MPa | Loads & grip | No band normal force range; the clamp strip check is reported as not run |
| Installation pressure target | MPa | Installation | No bolt force, torque or bolt stress; no force on the clamp ear |
| Nut factor | none | Installation, each split | No target torque; the drawing torque check is reported as not run |
| Bolt stress limit | MPa | Installation, each split | No bolt utilization; the bolt stress check is reported as not run |

A check that lacks one of these says so. It never shows a pass.

## Sourced values

| Input | Value | Units | Source | Kind |
|---|---|---|---|---|
| Pipe outside diameter, CS/LTCS/SS/DSS | NPS ½ to 48 | mm | ASME B36.10M. Public table: [ASME B36.10 pipe dimensions (projectmaterials)](https://blog.projectmaterials.com/pipes/pipe-dimensions-asme-36-10-19/). NPS 42 is held as 1066 (the standard's 1,066.8 without its decimal, as on the clamp drawing) | Published standard value |
| Pipe outside diameter, CuNi 90/10 | NPS ½ to 36 | mm | EEMUA 144. Public table: [Wieland offshore brochure](https://www.wieland.com/en/Media/Files/brochures/offshore.pdf). NPS 42 and 48 have no public source here, so type the radius | Published standard value |
| Pipe wall (pipe inner radius = Rₒ − wall) | STD wall by outside diameter, 2.77 to 9.525 | mm | ASME B36.10M standard weight (STD). Schedule chosen by the owner, 19 Dec 2026. Public table: [ASME B36.10 pipe dimensions (projectmaterials)](https://blog.projectmaterials.com/pipes/pipe-dimensions-asme-36-10-19/); official values are in ASME B36.10M itself | Published standard value |
| Shoe web strip free length; joint plate length | 100 | mm | Normal minimum shoe height, 100 mm: shoe drawings CL-S1 and CL-S2 Rev 01, Table A (below) | Direct reading, applied as the free length |
| Shoe web depth (unchanged R50 value) | 250 / 300 / 400 | mm | Equals "MINI. SHOE LENGTH 200°" in drawing STD-00-000000-MP-4337-00001-0022 Rev 01 (2–3": 250, 4–12": 300, 14–24": 400) | Confirms R50 |
| Normal contact (penalty) stiffness kₙ | 3,000 | N/mm³ | Measured steel-on-steel joint stiffness at 1 to 6 MPa (below). Chosen by the owner, 19 Dec 2026 | Published test data |

### Contact stiffness basis

CL-A1 enters kₙ in N/mm³ (contact pressure per mm of closure). 1 MPa/µm = 1,000 N/mm³.

- **Measured, 45 steel joint surfaces:** 2.11 to 8.8 MPa/µm (2,110 to 8,800 N/mm³) at 1.91 to 6.3 MPa,
  roughness Sa 1.6 to 5.8 µm; stiffer for smoother surfaces and higher pressure. Example: Sa 3.2 µm at
  1.91 MPa, 2.96 MPa/µm. [An Analytical Model for the Normal Contact Stiffness of Mechanical Joint Surfaces
  Based on Parabolic Cylindrical Asperities (Materials, 2023, PMC10004469)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10004469/).
- **Power law, dry steel-on-steel, Ra 0.8 µm:** kₙ = 3.26254 MPa/µm × (p / 1 MPa)^0.604 (Huang et al., 1993,
  as given in [Wu et al., Frontiers in Mechanical Engineering, 2026](https://www.frontiersin.org/journals/mechanical-engineering/articles/10.3389/fmech.2026.2051029/full)).
  For example 1 MPa → 3,260 N/mm³; 2 MPa → 4,960 N/mm³; 5 MPa → 8,620 N/mm³.
- **Chosen value:** 3,000 N/mm³, inside both ranges at 1 to 3 MPa for as-rolled surfaces.
- **Numerical check:** `../cl-a1-studies/contact-stiffness-study.mjs` solves the 60 "Fill from R50" slip cases at
  kₙ = 100 to 100,000 N/mm³. Pressures and friction are invented round numbers set in the study, because the page has
  none built in. From 3,000 to 10,000 N/mm³ the key result changes by a median of 0.12 % (bolt seating), 0.05 % (twist)
  and 1.5 % (shift and twist, 3 cases). NPS ½ and ¾ change by far more in one twist case and one shift-and-twist case,
  so check those two sizes at more than one kₙ. At 3,000 N/mm³, 36 of the 60 cases converge (24 at the R50 trial value of 100).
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
  NPS 4 to 48). The fill's 100 mm free web length is that minimum.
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
- Bolt force per ear (worked from typed values since 28 Dec 2026): the ear fill puts the force on one ear on the ear
  root strip as the end transverse force Fy, with Fx = 0 and Mz = 0 (the bolt line is the strip end).
  - Force on one ear = D × b × p / 2, with D the pipe outside diameter, b the clamp band width from drawing -0022 and p
    the installation pressure target you type. D × b × p is the pull on both splits together; each split, and so the ear on
    each side of it, carries half. Force in one bolt = that force / the fasteners in the split. This is the Design tab's
    own formula, so the two tabs agree.
  - Bolt size: drawing -0022 Rev 02, clamp table, column BOLTS DIA x Lg (M12 x 45 for NPS 1/2 to 12, M20 x 120 for 14 to
    20, M24 x 145 for 24 to 36, M30 x 145 for 42 and 48). Each passes the drawing's hole G (14, 22, 26, 33 mm, about 2 to
    3 mm clearance).
  - Bolt limit: stress in one bolt = force in one bolt / thread minor area (ISO 724, d3 = d − 1.22687 P, coarse pitch).
    Where that exceeds the bolt stress limit you type, the force in each bolt is capped at limit × minor area.
    Torque per bolt = K × F × d (Shigley eq. 8-16) with the nut factor K you type.
  - Clamp strip check: strip stress at the (capped) bolt force = force on both splits / (D × b). It must reach the maximum
    prescribed service pressure you type; if it does not, the check fails and the page gives the share of the friction
    load the clamp still carries. Without a typed limit or maximum pressure, the check is reported as not run.
  - Before 28 Dec 2026 the fill used another set of outside diameters and band widths, so at some sizes the force on the
    ear is different now, even with the same pressure typed.
  - Sizes with no drawing row (for example NPS 5, 28 and 32) get no force and show a message instead.
    Code: `fea-master-ear-bolt.mjs`.
- The perforated-ear joint is a planar model in the ear plane. The bolt clamp force acts through the ear
  thickness, out of that plane, so the joint loads and the hole bearing pressure stay blank and are listed as
  the gap.
