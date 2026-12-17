// Separate original Excel custody from conditional engineering reconstruction.
const finite=v=>typeof v==='number'&&Number.isFinite(v), positive=v=>finite(v)&&v>0;
export function reconcileWorkbookStructure(r){
 if(r.kind!=='structure')return null;
 const {loadRow:L,geometryRow:G,axialRow:A,combinedRow:C}=r;
 const v=k=>r.cells[k]?.value, src=k=>r.lineage?.[k]??r.cells[k]??null;
 const area=v('U'+G),fy=v('K12'),gamma=v('K23'),h=v('K16'),P=v('L'+L),Fx=v('N'+L),Fy=v('P'+L);
 if(![area,fy,gamma,h].every(positive)||![P,Fx,Fy].every(finite))throw Error('Missing structural source input.');
 const capacity=area*fy/gamma/1000,mx=Fx*h/1000,mz=Fy*h/1000;
 const resistance=[['Axial resistance','F'+A],['Combined axial denominator','G'+C]].map(([label,k])=>{
  const old=src(k),delta=capacity-old?.value;
  const changed=finite(old?.value)&&Math.abs(delta)>1e-8*Math.max(1,capacity);
  return {label,cell:k,original:old?.value??null,formula:old?.expandedFormula??old?.formula??null,corrected:capacity,correctedFormula:`U${G} × K12 / K23 / 1000`,status:!finite(old?.value)?'UNAVAILABLE':changed?'CORRECTED_REFERENCE':'MATCH'};
 });
 const moments=[['Longitudinal','R'+L,mx],['Circumferential','T'+L,mz]].map(([label,k,value])=>({label,cell:k,original:v(k),exact:value,rounded:Math.sign(value)*Math.round((Math.abs(value)+1e-12)*100)/100,status:Math.abs(value-v(k))<=1e-8?'MATCH':Math.abs(Math.sign(value)*Math.round((Math.abs(value)+1e-12)*100)/100-v(k))<=1e-8?'ROUNDING':'UNRESOLVED'}));
 const unavailable=[['AQ'+L,'Y'+A,['M'+A,'O'+A]],['AR'+L,'X'+C,['K'+C,'O'+C]]].map(([cell,linked,deps])=>({cell,original:src(cell)?.value??null,formula:src(cell)?.expandedFormula??null,downstream:src(linked),dependencies:deps.map(src),reason:'Original section-modulus path is invalid. Actual cut geometry, centroid and section moduli are not established.',corrected:null}));
 return {resistance,moments,unavailable,inputs:{area,fy,gamma,lever:h,vertical:P,mx,mz},axialScreen:{stressMPa:1000*Math.abs(P)/area,ratio:Math.abs(P)/capacity},classification:[v('E'+L),v('D'+G),v('E'+A),v('D'+C),v('E'+r.weldRow)],limitation:'Corrected gross-area screen and exact moment demands only. The original two combined results remain unavailable until section geometry or explicitly entered section moduli establish a separate conditional calculation.'};
}
// User-selected historical interaction equation, separate from the original error cells.
export function conditionalInteraction(rec,zx,zz){
 if(!rec||![zx,zz].every(positive))return null;
 const i=rec.inputs,lim=i.fy/i.gamma;
 const terms=[rec.axialScreen.ratio,Math.abs(i.mx)*1e6/(zx*lim),Math.abs(i.mz)*1e6/(zz*lim)];
 return {sectionModulusX:zx,sectionModulusZ:zz,stressLimit:lim,terms,ratio:terms.reduce((a,b)=>a+b,0),basis:'User-entered elastic section moduli; historical additive axial/biaxial bending interaction, not actual code resistance or a repaired original result.'};
}
