// Ear sizes from the CL-A1 clamp drawing STD-00-000000-MP-4337-00001-0022, clamp table
// (Rev 02 for NPS 1/2 to 1-1/2; NPS 2 to 48 are the same in Rev 01 and Rev 02).
// Columns: B ear thickness, A ear root width, C bolt centres, D bolt to ear tip, G hole, all mm.
// The owner chose on 22 Dec 2026 to fill the ear strip and the perforated-ear joint from these.
const DRAWING='Clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table';
// [NPS, pipe OD, B, A, C, D, G, table row]
const ROWS=[
 [0.5,21.3,5,40,75,16,14,1],[0.75,26.7,5,40,85,16,14,2],[1,33.4,5,40,90,16,14,3],[1.5,48.3,5,40,105,16,14,4],
 [2,60.3,5,40,120,16,14,5],[3,88.9,8,40,160,16,14,6],[4,114.3,10,60,195,20,14,7],[6,168.3,12,65,265,22,14,8],
 [8,219.1,12,65,315,22,14,9],[10,273.1,15,80,390,29,14,10],[12,323.9,15,80,432,35,14,11],[14,355.6,15,100,470,35,22,12],
 [16,406.4,15,110,520,35,22,13],[18,457,15,110,596,35,22,14],[20,508,20,110,648,35,22,15],[24,610,20,110,774,35,26,16],
 [30,762,20,110,900,35,26,17],[36,914,20,120,1160,40,26,18],[42,1066,20,120,1270,40,33,19],[48,1219,20,120,1420,40,33,20]
];

/**
 * Ear strip and perforated-ear geometry for a pipe size, each value with its source.
 * Lever L = C/2 - OD/2 - B (bolt line to the ear root); plate length = L + D; hole centre at L from the root.
 * Returns null when the drawing has no row for the size.
 */
export function earGeometry(nps){
 const row=ROWS.find(r=>r[0]===Number(nps));
 if(!row)return null;
 const [,od,B,A,C,D,G,n]=row,src=`${DRAWING} row ${n}`;
 const lever=Number((C/2-od/2-B).toFixed(3));
 return {
  lever:{value:lever,source:`Derived: C/2 - OD/2 - B = ${C}/2 - ${od}/2 - ${B} (${src})`},
  thickness:{value:B,source:`Ear thickness B (${src})`},
  rootWidth:{value:A,source:`Ear root width A (${src})`},
  plateLength:{value:Number((lever+D).toFixed(3)),source:`Derived: lever + D = ${lever} + ${D} (${src})`},
  holeRadius:{value:G/2,source:`Hole G / 2 = ${G}/2 (${src})`},
  holeX:{value:lever,source:`Bolt line at the lever from the root (${src})`}
 };
}
export const earForceNote=missing=>missing.length?`Bolt force per ear (strip Fx, Fy, Mz): type the ${missing.join(', ')} on the Design tab and fill again, or type the force here`:'Bolt force per ear (strip Fx, Fy, Mz): the drawing has no bolt for this size, so type it here';
export const EAR_PLANE_NOTE='Perforated-ear loads and hole bearing: the bolt clamp force acts through the ear thickness, out of this planar model, and no supplied file gives loads in the ear plane, so enter them';
