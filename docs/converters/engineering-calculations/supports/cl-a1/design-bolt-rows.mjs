// Design tab bolt rows (roadmap R10.14 and R10.13.5, browser check 26 Dec 2026).
// - Names the bolt and where it comes from, so the drawing bolt is not confused with torque calc 0014's own
//   bolt, which the historical pressure trial shows only for comparison (owner decision 26 Dec 2026: the
//   clamp drawing's bolt governs).
// - Shows the 225 MPa historical screen in words instead of an object.
// - Where the installation target over-stresses the bolt, points to the FEA tab, which caps the bolt at
//   225 MPa as 0014 does for its DN300 column (note B52). The Design tab's own numbers are not changed.
// - Warns when the drawing's tightening torque, at 0014's nut factor, would stress the drawing's bolt
//   beyond the same screen. Nothing here changes a value; the drawing torque stays a reference.
import {coarseThreadPitch} from './bolt-strength-reference.mjs';
import {metricStressArea} from './linked-inputs.mjs';
import {earBoltForce} from './fea-master-ear-bolt.mjs';

const finite=Number.isFinite,pos=v=>finite(v)&&v>0;
const DRAWING='clamp drawing STD-00-000000-MP-4337-00001-0022';
const fmt=v=>finite(v)?String(Math.round(v*10)/10):'—';

/** The drawing table row the band is linked to, or null. */
export function drawingRow(band,db){
 const id=band?.drawingReference?.id;
 return id?db?.drawing?.find(r=>r.id===id)??null:null;
}

/** The bolt in words, with its source: the linked drawing row, or the user's own entry. */
export function boltSource(band,db){
 const d=band?.actualFit?.boltDiameter,row=drawingRow(band,db);
 if(!pos(d))return 'Not entered';
 const manual=!!band?.linkedInputs?.manual?.['actualFit.boltDiameter'];
 if(row&&!manual&&row.bolt===d)return `M${d} × ${row.length} mm in a ${row.hole} mm hole, from ${DRAWING}, ${String(row.locator).split(';')[0]}`;
 return `M${d}, entered by you`;
}

/** The historical screen as readable text, or null when no screen applies. */
export function screenText(screen){
 if(!screen||!pos(screen.criterion))return null;
 const ratio=finite(screen.ratio)?`${Math.round(screen.ratio*1000)/10} % of it`:'ratio not calculated';
 return `${screen.criterion} MPa, torque calc 0014 G50 and note B52 (a workbook screen, not a grade allowable): ${ratio}`;
}

/** The FEA tab's capped result for the same size, when this bolt exceeds the screen and is the drawing bolt. */
export function feaCapNote(band,db,bolt){
 const row=drawingRow(band,db);
 if(!row||!(bolt?.historicalScreen?.ratio>1)||band?.actualFit?.boltDiameter!==row.bolt)return null;
 const fea=earBoltForce(row.nps,row.hole);
 if(!fea?.limit?.limited)return null;
 const l=fea.limit,pass=l.status==='PASS'?'passes':'fails';
 return `The FEA tab caps this M${row.bolt} bolt at 225 MPa on its thread minor area (${l.perBolt} N per bolt, ${l.torque} N·m), as torque calc 0014 does for its DN300 column (note B52). At that force the clamp strip stress is ${l.stripStress} MPa, which ${pass} 0014's 1.5 MPa. This tab keeps 0014's 3 MPa installation target and its stress on the tensile stress area, so the two tabs show the same bolt two ways.`;
}

/** Preload and stress the drawing's torque gives in the drawing's bolt, at 0014's nut factor. */
export function drawingTorqueCheck(band,db){
 const row=drawingRow(band,db),basis=db?.historicalBasis??{},K=basis.nutFactor,screen=basis.stressCriterion;
 if(!row||!pos(row.torque)||!pos(row.bolt)||!pos(K)||!pos(screen))return null;
 const area=metricStressArea(row.bolt,coarseThreadPitch(row.bolt));
 if(!pos(area))return null;
 const preload=1000*row.torque/(K*row.bolt),stress=preload/area,ratio=stress/screen;
 const warning=ratio>1?`The drawing asks for ${row.torque} N·m on the M${row.bolt} bolt (${DRAWING} Rev ${row.revision}). At 0014's nut factor ${K} that is ${fmt(preload)} N of preload, ${fmt(stress)} MPa on the ${fmt(area)} mm² tensile stress area, ${fmt(ratio*100)} % of the 225 MPa screen. Check the torque with the drawing's owner. This page shows the drawing torque as a reference and in the torque sensitivity table only, never in a design result.`:null;
 return {torque:row.torque,bolt:row.bolt,K,area,preload,stress,screen,ratio,warning};
}

/** Label and value rows for one split's bolt, replacing the raw object dump. */
export function boltRows(x,band,db){
 const rows=[['Split '+x.split+' bolt',boltSource(band,db)],['Split '+x.split+' bolts in this split',x.count],
  ['Split '+x.split+' target force per bolt (N)',x.force],['Split '+x.split+' target torque per bolt (N·m)',x.torque],
  ['Split '+x.split+' tensile stress (MPa)',x.stress]];
 if(finite(x.utilization))rows.push(['Split '+x.split+' utilization of your entered limit',x.utilization]);
 if(finite(x.allow))rows.push(['Split '+x.split+' your entered limit (MPa)',x.allow]);
 const screen=screenText(x.historicalScreen);
 if(screen)rows.push(['Split '+x.split+' historical screen',screen]);
 return rows;
}
