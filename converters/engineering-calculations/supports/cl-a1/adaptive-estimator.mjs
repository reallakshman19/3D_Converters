// Same force tolerance as legacy step doubling, with explicit error attribution.
// Regime labels describe endpoint traction saturation, not physical slip proof.
export function adaptiveErrorDetail(a,b,radius,settings,coneTol){
 const ratio=(x,y,scale=settings.absForce)=>Math.abs(x-y)/(scale+settings.relTol*Math.max(Math.abs(x),Math.abs(y)));
 const global={normal:ratio(a.normal,b.normal),axial:ratio(a.axialForce,b.axialForce),torque:ratio(a.torque/radius,b.torque/radius)};
 const regime=p=>p.cap<=coneTol?'low-cap':Math.hypot(...p.force)<p.cap-coneTol?'interior':'near-cone';
 if(a.traction.length!==b.traction.length||!a.traction.length)throw Error('Adaptive comparison requires same contact discretization');
 let maxLocal=0,worst=null,regimeChanges=0;
 for(let j=0;j<a.traction.length;j++){
  const p=a.traction[j],q=b.traction[j],x=p.force,y=q.force;
  if(p.angle!==q.angle||p.side!==q.side||p.area!==q.area)throw Error('Adaptive comparison contact identity changed');
  const deltaN=Math.hypot(x[0]-y[0],x[1]-y[1]),scaleN=settings.absForce/a.traction.length+settings.relTol*Math.max(Math.hypot(...x),Math.hypot(...y));
  const e=deltaN/scaleN,fullRegime=regime(p),fineRegime=regime(q);
  if(fullRegime!==fineRegime)regimeChanges++;
  if(worst===null||e>maxLocal){maxLocal=e;worst={point:j,side:p.side,angle:p.angle,area:p.area,ratio:e,deltaN,scaleN,fullForce:x.slice(),fineForce:y.slice(),fullCap:p.cap,fineCap:q.cap,fullRegime,fineRegime};}
 }
 const components={...global,local:maxLocal},dominant=Object.keys(components).reduce((m,k)=>components[k]>components[m]?k:m,'normal');
 return {error:components[dominant],dominant,components,regimeChanges,worst};
}
