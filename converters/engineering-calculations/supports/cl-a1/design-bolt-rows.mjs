// Design tab bolt rows (roadmap R10.14 and R10.13.5, browser check 26 Dec 2026).
// - Names the bolt and where it comes from (owner decision 26 Dec 2026: the clamp drawing's bolt governs).
// - Shows a historical screen, when the user has loaded a file that carries one, in words instead of an object.
// - Where the installation target over-stresses the bolt, points to the FEA tab, which caps the bolt at the typed
//   or loaded limit. The Design tab's own numbers are not changed.
// - Warns when the drawing's tightening torque, at the nut factor in use, would stress the drawing's bolt beyond
//   the bolt stress limit in use. Nothing here changes a value; the drawing torque stays a reference.
import {coarseThreadPitch} from './bolt-strength-reference.mjs';
import {metricStressArea} from './linked-inputs.mjs';
import {earBoltForce,earBoltInputs} from './fea-master-ear-bolt.mjs';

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
 return `${screen.criterion} MPa, from your loaded workbook (a workbook screen, not a grade allowable): ${ratio}`;
}

/** The FEA tab's capped result for the same size, when this bolt exceeds the screen and is the drawing bolt. */
export function feaCapNote(band,db,bolt){
 const row=drawingRow(band,db);
 if(!row||!(bolt?.historicalScreen?.ratio>1||bolt?.utilization>1)||band?.actualFit?.boltDiameter!==row.bolt)return null;
 const fea=earBoltForce(row.nps,row.hole,earBoltInputs(band));
 if(!fea?.limit?.limited)return null;
 const l=fea.limit,strip=l.status==='NOT_RUN'?'':`, which ${l.status==='PASS'?'reaches':'does not reach'} the ${l.required} MPa largest service pressure`;
 return `The FEA tab caps this M${row.bolt} bolt at ${l.limit} MPa on its thread minor area (${l.perBolt} N per bolt${l.torque===null?'':`, ${l.torque} N·m`}). At that force the clamp strip stress is ${l.stripStress} MPa${strip}. This tab keeps your installation pressure target and its stress on the tensile stress area, so the two tabs show the same bolt two ways.`;
}

/** Preload and stress the drawing's torque gives in the drawing's bolt, at the nut factor and limit in use on split 1. */
export function drawingTorqueCheck(band,db){
 const row=drawingRow(band,db),q=band?.empirical?.groups?.[0]??{},K=q.K,screen=q.allow;
 if(!row||!pos(row.torque)||!pos(row.bolt))return null;
 if(!pos(K)||!pos(screen))return {torque:row.torque,bolt:row.bolt,warning:null,needs:`Drawing torque check not run: type ${[!pos(K)&&'the nut factor',!pos(screen)&&'the bolt stress limit'].filter(Boolean).join(' and ')} for split 1 to compare the drawing's ${row.torque} N·m with what the M${row.bolt} bolt can take.`};
 const area=metricStressArea(row.bolt,coarseThreadPitch(row.bolt));
 if(!pos(area))return null;
 const preload=1000*row.torque/(K*row.bolt),stress=preload/area,ratio=stress/screen;
 const warning=ratio>1?`The drawing asks for ${row.torque} N·m on the M${row.bolt} bolt (${DRAWING} Rev ${row.revision}). At nut factor ${K} that is ${fmt(preload)} N of preload, ${fmt(stress)} MPa on the ${fmt(area)} mm² tensile stress area, ${fmt(ratio*100)} % of the ${screen} MPa limit in use. Check the torque with the drawing's owner. This page shows the drawing torque as a reference and in the torque sensitivity table only, never in a design result.`:null;
 return {torque:row.torque,bolt:row.bolt,K,area,preload,stress,screen,ratio,warning,needs:null};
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
