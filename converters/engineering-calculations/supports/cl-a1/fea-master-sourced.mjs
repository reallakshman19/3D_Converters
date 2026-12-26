// Inputs R50 does not hold, read from the owner's source files, each with its exact cell or page.
// Pure data and lookups, no solver. Values marked as assumptions are not read from a drawing.
const WORKBOOK='STD-00-000000-CX-1206-00001-0014.xlsx (torque A2)';
// Standard-weight (STD) wall per ASME B36.10M outside diameter: 'Pipe Sch' sheet, column M (STD).
// The owner chose STD on 19 Dec 2026. Rows hold [OD mm, wall mm, sheet row].
const STD_WALL=[
 [21.3,2.77,12],[26.7,2.87,13],[33.4,3.38,15],[42.2,3.56,16],[48.3,3.68,17],[60.3,3.91,19],[73,5.16,20],[88.9,5.49,22],
 [101.6,5.74,23],[114.3,6.0198,24],[141.3,6.5532,26],[168.3,7.112,27],[219.1,8.1788,28],[273.1,9.271,30],[323.9,9.525,31],
 [355.6,9.525,33],[406.4,9.525,34],[457,9.525,35],[508,9.525,37],[559,9.525,38],[610,9.525,40],[660,9.525,41],[711,9.525,42],
 [762,9.525,44],[813,9.525,45],[864,9.525,46],[914,9.525,47]
];
// The workbook has no STD wall for NPS 42 and 48; ASME B36.10M gives STD = 0.375 in (9.525 mm). See INPUT_BASIS.md.
const STD_WALL_B3610=[[1066,9.525],[1219,9.525]];
const near=(a,b)=>Math.abs(a-b)<.06;
/** STD wall for an actual outside diameter: {wall, source, assumed} or null when no row matches. */
export function stdWall(od){
 if(!(typeof od==='number'&&Number.isFinite(od)&&od>0))return null;
 const row=STD_WALL.find(([d])=>near(d,od));
 if(row)return {wall:row[1],source:`${WORKBOOK} 'Pipe Sch'!M${row[2]}: STD wall (STD chosen by you)`,assumed:false};
 const b=STD_WALL_B3610.find(([d])=>near(d,od));
 return b?{wall:b[1],source:'ASME B36.10M STD wall 0.375 in (not in your workbook; see INPUT_BASIS.md)',assumed:false}:null;
}
// Height of shoe E = 100 mm for every size: workbook 'Clamped Shoe p1&2'!J14 and row 14; Clamp.pdf p.6; torque PDF pp.7-8.
export const SHOE_HEIGHT={value:100,source:`Shoe height E = 100 mm (${WORKBOOK} 'Clamped Shoe p1&2'!J14; Clamp.pdf p.6), taken as the free web length`};
// Normal contact (penalty) stiffness: measured steel-on-steel joint stiffness at CL-A1's pressures, chosen by you
// on 19 Dec 2026 (2,110-8,800 N/mm³ measured at 1.9-6.3 MPa; power law gives 2,740-6,340 at 0.75-3 MPa). See INPUT_BASIS.md.
export const CONTACT_STIFFNESS={value:3000,source:'Steel-on-steel joint stiffness, about 3,000 N/mm³ at 1-3 MPa from published tests (bare steel, not foil; see INPUT_BASIS.md)'};
// Shoe drawings CL-S1 and CL-S2 Rev 01 (18 Nov 2019, supplied 26 Dec 2026, not in this repo) draw the shoe
// stiffener plates as full-height rectangles between the shoe top and base plates, with no taper. See INPUT_BASIS.md.
export const RECTANGULAR_WEB='Shoe drawings CL-S1 and CL-S2 Rev 01: the shoe stiffener plates are full-height rectangles with no taper, so tip depth = root depth';
