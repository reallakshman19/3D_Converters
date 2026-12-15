// Diagnostic only: same signed program, three circumferential meshes.
// No presumed convergence or adjustment of physical inputs.
import {writeFileSync} from 'node:fs';
import {solveCoupled} from '../converters/engineering-calculations/supports/cl-a1/coupled-contact.mjs';
import {settings,dep,bands,z,paths} from './cl-a1-b3-fixtures.mjs';
const receipts=[];for(const [name,opposed,loadPath] of paths){
 const runs=[];for(const n of [6,12,18]){
  const r=solveCoupled(bands(n,opposed),z,{...settings,loadPath},dep),last=r.path.at(-1);
  runs.push({n,status:r.status,completedLegs:r.completedLegs,normal:last?.normal.reduce((a,b)=>a+b,0),meanSlip:last?.meanSlidingDistance,work:last?.dissipation,peakPressure:r.stations?.reduce((a,b)=>Math.max(a,b.peakPressure),0),peakFrameStress:r.stations?.reduce((a,b)=>Math.max(a,...b.frameStress.map(v=>v.normalBound)),0),maxResidual:Math.max(0,...r.path.map(p=>p.residual)),failed:r.failed});
 }
 const metrics=['normal','meanSlip','work','peakPressure','peakFrameStress'],deltas=Object.fromEntries(metrics.map(k=>{const a=runs[1][k],b=runs[2][k],scale=Math.max(Math.abs(a),Math.abs(b));return [k,{absolute:Math.abs(a-b),relativePercent:scale>0?100*Math.abs(a-b)/scale:0}]}));
 receipts.push({name,runs,deltas});
}
const summary={total:receipts.flatMap(r=>r.runs).length,complete:receipts.flatMap(r=>r.runs).filter(r=>r.status==='conditional').length,comparison:'12 vs 18 half-band elements, final committed state; percent of max absolute result',max:Object.fromEntries(['normal','meanSlip','work','peakPressure','peakFrameStress'].map(k=>[k,Math.max(...receipts.map(r=>r.deltas[k].relativePercent))])),receipts};
writeFileSync(process.argv[2]??'b5-convergence.json',JSON.stringify(summary,null,2));console.log(JSON.stringify({...summary,receipts:undefined}));
