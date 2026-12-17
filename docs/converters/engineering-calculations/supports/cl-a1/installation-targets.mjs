// Independent installation screen: do not require service pressure or bolt strength to estimate torque.
import {enteredBoltLimit} from './bolt-strength-reference.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),pos=v=>finite(v)&&v>0,nonneg=v=>finite(v)&&v>=0;
export function installationTargets(b){
 const g=b.geometry??{},e=b.empirical??{},warnings=[];
 if(![g.radius,g.width].every(pos)||!nonneg(e.pinstall))return {installation:null,warnings:['Enter positive pipe radius and band width, and nonnegative installation pressure.']};
 const h=e.pinstall*g.radius*g.width;
 if(!finite(h)||!finite(2*h))return {installation:null,warnings:['Installation force exceeds numerical range.']};
 const screen=b.linkedInputs?.historicalStrengthScreen===true?b.linkedInputs.historicalStrengthReference:null;
 const criterion=pos(screen?.limit)&&screen?.sourceId&&screen?.sha256?screen.limit:null;
 const installation={pressure:e.pinstall,hoopPerSplit:h,totalTwoSplitForce:2*h,bolts:[]};
 for(let j=0;j<2;j++){
  const q=e.groups?.[j],count=q?.count;if(!Number.isInteger(count)||count<1){warnings.push(`Split ${j+1}: enter equal-sharing fastener count.`);continue;}
  const force=h/count,stress=pos(q.area)?force/q.area:null,torque=[q.d,q.K].every(pos)&&nonneg(q.prev)?q.K*force*q.d/1000+q.prev:null;
  const allow=enteredBoltLimit(q),utilization=stress!==null&&allow!==null?stress/allow:null;
  installation.bolts.push({split:j+1,count,force,stress,torque:finite(torque)?torque:null,utilization,allow});
  if(criterion!==null){const row=installation.bolts.at(-1);row.historicalScreen={criterion,ratio:stress===null?null:stress/criterion,sourceId:screen.sourceId,sha256:screen.sha256};if(stress!==null&&stress>criterion)warnings.push(`Split ${j+1}: tensile stress exceeds historical workbook screening criterion (${criterion} MPa); this is not an actual grade allowable.`);}
  if(torque===null||!finite(torque))warnings.push(`Split ${j+1}: torque needs nominal diameter, nut factor and prevailing torque.`);
  if(stress===null)warnings.push(`Split ${j+1}: stress needs individual bolt stress area; force/torque retained.`);
  if(allow===null&&criterion===null)warnings.push(`Split ${j+1}: stress limit not entered; no utilization verdict.`);
  else if(allow!==null&&stress!==null&&stress>allow)warnings.push(`Split ${j+1}: estimated bolt stress exceeds entered limit.`);
 }
 if(e.groups?.some(q=>q.areaMode==='coarse'))warnings.push('Coarse metric thread geometry is a preliminary trial. Confirm actual thread pitch and tensile area.');
 if(criterion!==null&&e.groups?.some(q=>enteredBoltLimit(q)===null))warnings.push('Historical screening only; actual design allowable not entered. No actual bolt utilization verdict.');
 return {installation,warnings};
}
