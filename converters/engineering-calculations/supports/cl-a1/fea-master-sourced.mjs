// Inputs R50 does not hold, each with its published standard, published test data or drawing.
// Pure data and lookups, no solver. Values marked as assumptions are not read from a drawing.
// Standard-weight (STD) wall per ASME B36.10M outside diameter; the inch walls converted at 25.4 mm where the
// metric table rounds them. The owner chose STD on 19 Dec 2026. Rows hold [OD mm, wall mm]. See INPUT_BASIS.md.
const STD_WALL=[
 [21.3,2.77],[26.7,2.87],[33.4,3.38],[42.2,3.56],[48.3,3.68],[60.3,3.91],[73,5.16],[88.9,5.49],
 [101.6,5.74],[114.3,6.0198],[141.3,6.5532],[168.3,7.112],[219.1,8.1788],[273.1,9.271],[323.9,9.525],
 [355.6,9.525],[406.4,9.525],[457,9.525],[508,9.525],[559,9.525],[610,9.525],[660,9.525],[711,9.525],
 [762,9.525],[813,9.525],[864,9.525],[914,9.525],[1066,9.525],[1219,9.525]
];
const near=(a,b)=>Math.abs(a-b)<.06;
/** STD wall for an actual outside diameter: {wall, source, assumed} or null when no row matches. */
export function stdWall(od){
 if(!(typeof od==='number'&&Number.isFinite(od)&&od>0))return null;
 const row=STD_WALL.find(([d])=>near(d,od));
 return row?{wall:row[1],source:`ASME B36.10M STD wall ${row[1]} mm for ${row[0]} mm OD (STD chosen by you; see INPUT_BASIS.md)`,assumed:false}:null;
}
// Height of shoe E = 100 mm for every size: the normal minimum in Table A of shoe drawings CL-S1 and CL-S2 Rev 01.
export const SHOE_HEIGHT={value:100,source:'Shoe height E = 100 mm (shoe drawings CL-S1 and CL-S2 Rev 01, Table A, normal minimum), taken as the free web length'};
// Normal contact (penalty) stiffness: measured steel-on-steel joint stiffness at CL-A1's pressures, chosen by you
// on 19 Dec 2026 (2,110-8,800 N/mm³ measured at 1.9-6.3 MPa; a published power law gives the same order). See INPUT_BASIS.md.
export const CONTACT_STIFFNESS={value:3000,source:'Steel-on-steel joint stiffness, about 3,000 N/mm³ from published tests (bare steel, not foil; see INPUT_BASIS.md)'};
// Shoe drawings CL-S1 and CL-S2 Rev 01 (18 Nov 2019, supplied 26 Dec 2026, not in this repo) draw the shoe
// stiffener plates as full-height rectangles between the shoe top and base plates, with no taper. See INPUT_BASIS.md.
export const RECTANGULAR_WEB='Shoe drawings CL-S1 and CL-S2 Rev 01: the shoe stiffener plates are full-height rectangles with no taper, so tip depth = root depth';
