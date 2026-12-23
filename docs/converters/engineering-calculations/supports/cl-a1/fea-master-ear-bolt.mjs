// Bolt force per ear from the project torque calc, workbook STD-00-000000-CX-1206-00001-0014,
// sheet `Clamped Shoe p1&2`, read 23 Dec 2026. Per DN column: row 11 pipe OD, row 18 clamp width D,
// row 19 bolt size, row 20 number of bolts, row 36 clamp strip stress (3 MPa), row 38 bolt minor area
// (= one bolt's minor area × row 20), row 41 force (= row 11 × row 18 × row 36), row 42 bolt stress
// (= row 41 / row 38), row 46 rounded torque.
// Because row 38 multiplies one bolt's area by the number of bolts, row 41 is the force carried by all the
// clamp's bolts together. The clamp is split on two sides and each ear holds one side's bolts, so the force
// on one ear is row 41 / 2 and the force in one bolt is row 41 / row 20.
// The bolt itself is the one on clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02 (BOLTS DIA x Lg column),
// which matches the drawing's hole G; 0014's own bolt (row 19) is kept for comparison only.
import {coarseThreadPitch} from './bolt-strength-reference.mjs';

const SHEET='Torque calc workbook STD-00-000000-CX-1206-00001-0014, sheet Clamped Shoe p1&2';
const DRAWING='Clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table, BOLTS DIA x Lg';
const MINOR='ISO 724 minor diameter d3 = d - 1.22687 P, coarse pitch';
export const BOLT_STRESS_CRITERION=Object.freeze({value:225,source:`${SHEET}, G50 and note B52: bolt stress must be less than 225 MPa (75% of proof stress); a workbook screening criterion, not a code allowable`});
// [NPS, DN, column, sheet OD, clamp width D, bolt size M, bolts, force on all bolts N, rounded torque Nm]
const ROWS=[
 [1,25,'P',30,40,8,2,3600,10],[1.5,40,'Q',44.5,40,10,2,5340,15],[2,50,'R',57,40,12,2,6840,20],
 [3,80,'S',88.9,40,12,2,10668,30],[4,100,'T',108,40,16,2,12960,45],[6,150,'U',159,50,16,2,23850,80],
 [8,200,'V',219.1,50,16,2,32865,110],[10,250,'W',267,80,16,2,64080,210],[12,300,'X',323.9,80,16,2,77736,250],
 [14,350,'Y',368,100,20,2,110400,445],[16,400,'Z',419,110,20,4,138270,555],[18,450,'AA',457.2,110,20,4,150876,605],
 [20,500,'AB',508,110,20,4,167640,675],[24,600,'AC',610,110,24,4,201300,970],[28,700,'AF',711,110,24,4,234630,1130],
 [32,800,'AG',813,120,24,4,292680,1405],[42,1050,'AH',1066,120,24,4,383760,1845],[48,1200,'AI',1219,120,24,4,438840,2110]
];
// Drawing -0022 bolts [NPS, M, length mm, table row]; NPS 28 and 32 are not on the drawing.
const DRAWING_BOLTS=[
 [0.5,12,45,1],[0.75,12,45,2],[1,12,45,3],[1.5,12,45,4],[2,12,45,5],[3,12,45,6],[4,12,45,7],[6,12,45,8],[8,12,45,9],
 [10,12,45,10],[12,12,45,11],[14,20,120,12],[16,20,120,13],[18,20,120,14],[20,20,120,15],[24,24,145,16],
 [30,24,145,17],[36,24,145,18],[42,30,145,19],[48,30,145,20]
];

/** The sheet's row for a pipe size, or null when the workbook has no column for it. */
export function earBoltRow(nps){
 const r=ROWS.find(x=>x[0]===Number(nps));
 if(!r)return null;
 const [,dn,col,od,width,size,count,force,torque]=r;
 return {nps:Number(nps),dn,col,od,width,size,count,force,torque};
}

/** The drawing -0022 bolt for a pipe size, or null when the drawing has no row for it. */
export function drawingBolt(nps){
 const r=DRAWING_BOLTS.find(x=>x[0]===Number(nps));
 if(!r)return null;
 return {size:r[1],length:r[2],source:`M${r[1]} x ${r[2]}, ${DRAWING} row ${r[3]}`};
}

/** One bolt's thread minor area in mm² (ISO 724 d3, coarse pitch), or null for a size with no pitch. */
export function boltMinorArea(size){
 const p=coarseThreadPitch(size);
 if(p==null)return null;
 const d3=size-1.22687*p;
 return Math.PI/4*d3*d3;
}

function boltStress(perBolt,size,label){
 const area=boltMinorArea(size);
 if(area==null)return null;
 const value=Number((perBolt/area).toFixed(1));
 return {value,area:Number(area.toFixed(2)),source:`${label} M${size}: ${perBolt.toFixed(0)} N / ${area.toFixed(2)} mm² (${MINOR})`};
}

function boltNotes(r,bolt,holeDiameter,stress){
 const notes=[];
 if(Number.isFinite(holeDiameter)&&!(holeDiameter>bolt.size))notes.push(['boltFit',`The drawing bolt M${bolt.size} for NPS ${r.nps} does not pass the ${holeDiameter} mm hole; check drawing -0022`]);
 if(stress&&stress.value>BOLT_STRESS_CRITERION.value)notes.push(['boltStress',`Bolt stress ${stress.value} MPa in the drawing M${bolt.size} for NPS ${r.nps} is above the 225 MPa criterion of torque calc 0014 (0014 itself uses M${r.size}); confirm the bolt size or the clamp force with the drawing owner`]);
 return notes;
}

/**
 * Force on one ear and in one bolt, with cell references, and the drawing bolt's stress against 0014's criterion.
 * holeDiameter is the drawing -0022 hole G in mm. Returns null when 0014 or the drawing has no row for the size.
 */
export function earBoltForce(nps,holeDiameter){
 const r=earBoltRow(nps),bolt=drawingBolt(nps);
 if(!r||!bolt)return null;
 const cell=row=>`${r.col}${row}`;
 const ear=r.force/2,perBolt=r.force/r.count;
 const source=`Force on one ear = ${cell(41)} / 2 = ${r.od} × ${r.width} × 3 MPa / 2 = ${ear} N. ${cell(41)} = ${cell(11)} × ${cell(18)} × ${cell(36)} is carried by all ${r.count} bolts (${cell(38)} = one bolt's minor area × ${cell(20)}), DN ${r.dn}, and each ear holds one side's bolts (${SHEET})`;
 const stress=boltStress(perBolt,bolt.size,'Drawing bolt'),sheetStress=boltStress(perBolt,r.size,'0014 bolt');
 const fitsHole=Number.isFinite(holeDiameter)?holeDiameter>bolt.size:null;
 const notes=boltNotes(r,bolt,holeDiameter,stress);
 return {force:{value:ear,source},perBolt:{value:perBolt,source:`${cell(41)} / ${cell(20)} = ${r.force} / ${r.count}`},row:r,bolt,stress,sheetStress,criterion:BOLT_STRESS_CRITERION,fitsHole,notes,warning:notes[0]?.[1]??null};
}
