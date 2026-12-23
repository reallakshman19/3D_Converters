// Bolt force per ear from the project torque calc, workbook STD-00-000000-CX-1206-00001-0014,
// sheet `Clamped Shoe p1&2`, read 23 Dec 2026. Per DN column: row 11 pipe OD, row 18 clamp width D,
// row 19 bolt size, row 20 number of bolts, row 36 clamp strip stress (3 MPa), row 41 force in bolt
// (= row 11 × row 18 × row 36), row 46 rounded torque.
// Owner's choice, 23 Dec 2026: read row 41 as the force in each bolt (the sheet divides it by one bolt's
// minor area in row 42), so the ear's bolt carries the full listed force. This is the conservative reading.
const SHEET='Torque calc workbook STD-00-000000-CX-1206-00001-0014, sheet Clamped Shoe p1&2';
// [NPS, DN, column, sheet OD, clamp width D, bolt size M, bolts, force in bolt N, rounded torque Nm]
const ROWS=[
 [1,25,'P',30,40,8,2,3600,10],[1.5,40,'Q',44.5,40,10,2,5340,15],[2,50,'R',57,40,12,2,6840,20],
 [3,80,'S',88.9,40,12,2,10668,30],[4,100,'T',108,40,16,2,12960,45],[6,150,'U',159,50,16,2,23850,80],
 [8,200,'V',219.1,50,16,2,32865,110],[10,250,'W',267,80,16,2,64080,210],[12,300,'X',323.9,80,16,2,77736,250],
 [14,350,'Y',368,100,20,2,110400,445],[16,400,'Z',419,110,20,4,138270,555],[18,450,'AA',457.2,110,20,4,150876,605],
 [20,500,'AB',508,110,20,4,167640,675],[24,600,'AC',610,110,24,4,201300,970],[28,700,'AF',711,110,24,4,234630,1130],
 [32,800,'AG',813,120,24,4,292680,1405],[42,1050,'AH',1066,120,24,4,383760,1845],[48,1200,'AI',1219,120,24,4,438840,2110]
];

/** The sheet's row for a pipe size, or null when the workbook has no column for it. */
export function earBoltRow(nps){
 const r=ROWS.find(x=>x[0]===Number(nps));
 if(!r)return null;
 const [,dn,col,od,width,size,count,force,torque]=r;
 return {nps:Number(nps),dn,col,od,width,size,count,force,torque};
}

/**
 * Bolt force per ear with its cell references, and whether the 0014 bolt passes the drawing's hole.
 * holeDiameter is the drawing -0022 hole G in mm; fitsHole is null when no hole is given.
 */
export function earBoltForce(nps,holeDiameter){
 const r=earBoltRow(nps);
 if(!r)return null;
 const cell=row=>`${r.col}${row}`;
 const source=`Force in bolt ${cell(41)} = ${cell(11)} × ${cell(18)} × ${cell(36)} = ${r.od} × ${r.width} × 3 MPa, DN ${r.dn}, M${r.size}, ${r.count} bolts listed (${SHEET}); read as the force in each bolt, owner's choice 23 Dec 2026`;
 const fitsHole=Number.isFinite(holeDiameter)?holeDiameter>r.size:null;
 const warning=fitsHole===false?`The 0014 bolt M${r.size} for NPS ${r.nps} is larger than the ${holeDiameter} mm hole on drawing -0022; confirm the bolt size`:null;
 return {force:{value:r.force,source},row:r,fitsHole,warning};
}
