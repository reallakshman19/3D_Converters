// Bolt force on one clamp ear, worked from what the user types on the Design tab. No project value is built in:
// the installation pressure, the bolt stress limit, the nut factor and the largest service pressure are all typed.
// A uniform pressure p on the pipe outside diameter D over the band width b pulls on the two splits together with
// D x b x p, so each split, and the ear on each side of it, carries half (H = p R b, the Design tab's own formula).
// The bolt is the one on clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02 (BOLTS DIA x Lg column), which
// matches the drawing's hole G.
// Bolt limit: where that force would stress the drawing's bolt above the typed limit, the force in each bolt is
// capped at limit x thread minor area. The strip stress the clamp then has, force / (D x b), is worked back and must
// be at least the largest service pressure typed. The torque is K F d per bolt with the typed nut factor K.
// A check whose typed value is missing is reported as not run; it never shows a pass.
import {coarseThreadPitch} from './bolt-strength-reference.mjs';

const DRAWING='Clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table, BOLTS DIA x Lg';
const MINOR='ISO 724 minor diameter d3 = d - 1.22687 P, coarse pitch';
const TAB='Design tab, Installation';
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
// Drawing -0022 bolts [NPS, M, length mm, table row]; NPS 28 and 32 are not on the drawing.
const DRAWING_BOLTS=[
 [0.5,12,45,1],[0.75,12,45,2],[1,12,45,3],[1.5,12,45,4],[2,12,45,5],[3,12,45,6],[4,12,45,7],[6,12,45,8],[8,12,45,9],
 [10,12,45,10],[12,12,45,11],[14,20,120,12],[16,20,120,13],[18,20,120,14],[20,20,120,15],[24,24,145,16],
 [30,24,145,17],[36,24,145,18],[42,30,145,19],[48,30,145,20]
];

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

/** The typed values the ear force needs, read from one Design tab band (split 1 for the bolt inputs). */
export function earBoltInputs(band){
 const q=band?.empirical?.groups?.[0]??{},radius=band?.geometry?.radius;
 return {od:pos(radius)?2*radius:null,width:band?.geometry?.width??null,installPressure:band?.empirical?.pinstall??null,
  servicePressure:band?.empirical?.pmax??null,count:q.count??null,limit:q.allow??null,nutFactor:q.K??null};
}

function boltStress(perBolt,size){
 const area=boltMinorArea(size);
 if(area==null)return null;
 return {value:Number((perBolt/area).toFixed(1)),area:Number(area.toFixed(2)),source:`Drawing bolt M${size}: ${perBolt.toFixed(0)} N / ${area.toFixed(2)} mm² (${MINOR})`};
}

/** Bolt force capped at the typed limit, the strip stress it gives and the matching torque per bolt. */
export function boltLimit(x,bolt){
 const area=boltMinorArea(bolt.size),target=x.od*x.width*x.installPressure/2/x.count;
 const allowPerBolt=pos(x.limit)&&area!=null?x.limit*area:null,limited=allowPerBolt!==null&&target>allowPerBolt;
 const perBolt=limited?allowPerBolt:target,strip=Number((2*perBolt*x.count/(x.od*x.width)).toFixed(3));
 const known=allowPerBolt!==null&&pos(x.servicePressure);
 return {limited,limit:allowPerBolt===null?null:x.limit,allowPerBolt:allowPerBolt===null?null:Number(allowPerBolt.toFixed(1)),
  perBolt:Number(perBolt.toFixed(1)),stripStress:strip,required:pos(x.servicePressure)?x.servicePressure:null,
  status:!known?'NOT_RUN':strip>=x.servicePressure?'PASS':'FAIL',
  capacityFraction:known?Number(Math.min(1,strip/x.servicePressure).toFixed(3)):null,
  torque:pos(x.nutFactor)?Number((x.nutFactor*perBolt*bolt.size/1000).toFixed(1)):null};
}

function boltNotes(nps,x,bolt,holeDiameter,lim){
 const notes=[];
 if(Number.isFinite(holeDiameter)&&!(holeDiameter>bolt.size))notes.push(['boltFit',`The drawing bolt M${bolt.size} for NPS ${nps} does not pass the ${holeDiameter} mm hole; check drawing -0022`]);
 if(lim.limited)notes.push(['boltLimited',`NPS ${nps}: the bolt force is capped at your ${lim.limit} MPa limit in the drawing M${bolt.size} (${lim.perBolt} N per bolt${lim.torque===null?'':`, torque ${lim.torque} N·m`})`]);
 if(lim.limit===null)notes.push(['boltLimit',`Bolt stress check not run: type the bolt stress limit (${TAB}, Bolt stress limit)`]);
 if(lim.status==='FAIL')notes.push(['stripStress',`NPS ${nps} FAILS: the clamp strip stress is ${lim.stripStress} MPa${lim.limited?' at the bolt limit':''}, below the ${lim.required} MPa largest service pressure you typed; the clamp carries ${Math.round(lim.capacityFraction*100)} % of the friction load that pressure needs`]);
 if(lim.required===null)notes.push(['stripStress','Clamp strip check not run: type the maximum prescribed service pressure (Design tab, Loads & grip)']);
 return notes;
}

function forceSource(x,lim){
 const base=`D × b × p = ${x.od} × ${x.width} × ${x.installPressure} MPa on both splits, ${x.count} bolt(s) in each (${TAB}, your entries)`;
 if(!lim.limited)return `Force on one ear = half of ${base}`;
 return `Force on one ear = ${x.count} × ${lim.perBolt} N, capped at your ${lim.limit} MPa bolt stress limit; uncapped it is half of ${base}`;
}

/** Names of the typed values still missing for the ear force, in the words of the Design tab. */
export function missingEarInputs(x){
 return [['installPressure','installation pressure target'],['count','fasteners in split 1'],['width','band width'],['od','pipe outer radius']].filter(([k])=>!pos(x?.[k])).map(([,label])=>label);
}

/**
 * Force on one ear and in one bolt from the typed values, with the drawing bolt's stress against the typed limit.
 * holeDiameter is the drawing -0022 hole G in mm. Returns null when the drawing has no bolt for the size or a value
 * the force needs has not been typed.
 */
export function earBoltForce(nps,holeDiameter,x){
 const bolt=drawingBolt(nps);
 if(!bolt||missingEarInputs(x).length)return null;
 const lim=boltLimit(x,bolt),notes=boltNotes(Number(nps),x,bolt,holeDiameter,lim);
 return {force:{value:Number((lim.perBolt*x.count).toFixed(1)),source:forceSource(x,lim)},perBolt:{value:lim.perBolt},bolt,
  stress:boltStress(lim.perBolt,bolt.size),limit:lim,fitsHole:Number.isFinite(holeDiameter)?holeDiameter>bolt.size:null,notes,warning:notes[0]?.[1]??null};
}
