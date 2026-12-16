// Independent absolute load combinations; no contact history or load allocation is inferred.
const keys=['Fx','Fy','Fz','Mx','My','Mz'];
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const numeric=v=>v==='unbounded'||finite(v)&&v>=0;
const magnitude=v=>v==='unbounded'?Infinity:v;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const wrench=v=>object(v)&&keys.every(k=>finite(v[k]));
const validOffset=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
function mechanisms(c,bands,q,basis){
 const rows=[];
 function add(id,label,value,note,partial=false){rows.push({id,label,utilization:numeric(value)?value:null,status:!numeric(value)?'UNKNOWN':partial?'PARTIAL':'EVALUATED',note});}
 const grip=q.grip?.combined;
 add('grip','Axial / rotational friction',grip?.[basis+'Utilization'],'Frozen prescribed pressure; input Fx/Mx at pipe axis. Transverse pressure redistribution not solved.'+(grip?.allocation?' Ideal coaxial free allocation; actual load sharing not solved.':''),!!grip&&keys.filter(k=>!['Fx','Mx'].includes(k)).some(k=>c.loads[k]!==0));
 for(const [i,b] of bands.entries()){
  const allow=c.bands[i]?.empirical?.bandStressAllow,stress=b.result?.[basis]?.bandStress;
  add('band:'+i,'Band '+(i+1)+' membrane',positive(allow)&&finite(stress)?stress/allow:null,'Uniform-pressure hoop stress only; explicit band limit, no local lug/bending check.');
 }
 add('plate','Actual plate normal stress',q.plate?.utilization,'Connected section normal stress only; not a combined shear/torsion check.',!!q.plate&&['Fx','Fy','Mz'].some(k=>q.plate.wrench[k]!==0));
 if(q.combined&&['Fx','Fy','Mz'].some(k=>q.plate.wrench[k]!==0)){
  add('plateLower','Combined plate equilibrium lower bound',q.combined.utilization,q.combined.warning,true);
  if(c.empiricalPlate?.combined!=null)add('plateRectangle','Filled rectangle same-point beam stress',q.combined.rectangle?.utilization,q.combined.rectangle?.warning??q.combined.warnings.join('; '),true);
 }
 add('weld','Weld group equivalent stress',q.weld?.utilization,'Elastic line weld, not code-specific resistance.'+(q.weld?.planeZ==null?' Explicit weld plane not established.':''),q.weld?.planeZ==null);
 // Legacy symmetric bound and web screens are alternatives, not added to exact plate stress.
 if(Object.values(c.section??{}).some(v=>v!=null))add('section','Entered section-property bound',q.section?.utilization,'Independent symmetric section-property bound; not added to other stress ratios.');
 if(Object.values(c.web??{}).some(v=>v!=null)){
  add('web','Rectangular web stress',q.web?.stressRatio,'Elastic rectangular screen excludes torsion Mz.',!!q.web&&q.reactions?.Mz!==0);
  add('webEuler','Rectangular web Euler',q.web?.bucklingRatio,'Ideal elastic column, not code reduction.');
 }
 const local=Array.isArray(c.empiricalStability?.local)?c.empiricalStability.local:[];
 if(!local.length)add('local','Local plate stability',null,'No explicit plate restraint checks entered.');
 else for(const [i] of local.entries())add('local:'+i,'Local plate stability '+(i+1),q.stability?.local.find(v=>v.index===i)?.utilization,'Elastic uniform-compression screen; not shear buckling.');
 add('column','Column stability',q.stability?.column?.utilization,'Ideal Euler screen; no combined column interaction or code reduction.');
 for(const [i,cut] of (Array.isArray(c.shoeCuts)?c.shoeCuts:[]).entries()){
  const v=q.cuts?.find(x=>x.index===i);
  add('cut:'+i,'Rectangular cut '+(i+1)+(cut?.name?' — '+cut.name:''),v?.requested?.utilization,v?.requested?.warning??v?.warning??'No resolved explicit whole-assembly cut; no invented load sharing.',!!v?.requested);
 }
 return rows;
}
function governing(rows){
 const known=rows.filter(r=>numeric(r.utilization));if(!known.length)return null;
 const max=Math.max(...known.map(r=>magnitude(r.utilization)));
 return {utilization:max===Infinity?'unbounded':max,ids:known.filter(r=>magnitude(r.utilization)===max).map(r=>r.id),labels:known.filter(r=>magnitude(r.utilization)===max).map(r=>r.label)};
}
export function buildEmpiricalEnvelope(c,bands,primary,evaluate){
 if(c.empiricalCases==null)return null;
 const warnings=[];const input=Array.isArray(c.empiricalCases)?c.empiricalCases:[];
 if(!Array.isArray(c.empiricalCases))warnings.push('Invalid load combination collection; base load retained.');
 const cases=[{name:'Base load',loads:c.loads,offset:c.offset},...input.map((v,i)=>({name:object(v)&&typeof v.name==='string'&&v.name.trim()?v.name.trim():'Combination '+(i+1),loads:object(v)?v.loads:null,offset:object(v)&&Object.hasOwn(v,'offset')?v.offset:c.offset}))];
 const results=cases.map((v,index)=>{
  const row={index,name:v.name,loads:v.loads??null,offset:v.offset??null,warnings:[],status:'UNKNOWN',min:null,max:null,details:null};
  const complete=wrench(v.loads)&&validOffset(v.offset);
  if(!complete)row.warnings.push('Enter all six signed loads and a complete load-reference offset. No zero or base-load substitution; independently evaluable screens retained.');
  if(!object(v.loads)||!keys.some(k=>finite(v.loads[k])))return row;
  const config={...c,loads:v.loads,offset:v.offset};const q=index===0?primary:evaluate(config);
  row.details=q;row.warnings.push(...q.warnings,...(q.stability?.warnings??[]),...(q.stability?.local??[]).flatMap(x=>x.warning?[x.warning]:[]));
  for(const basis of ['min','max']){const screens=mechanisms(config,bands,q,basis),g=governing(screens);row[basis]={screens,governing:g,unknown:screens.filter(x=>x.status==='UNKNOWN').map(x=>x.id),partial:screens.filter(x=>x.status==='PARTIAL').map(x=>x.id),exceeded:screens.filter(x=>numeric(x.utilization)&&magnitude(x.utilization)>1).map(x=>x.id)};}
  row.status=row.min.governing||row.max.governing?(complete?'SCREENED':'PARTIAL_INPUT'):'UNKNOWN';return row;
 });
 const summary={};for(const basis of ['min','max']){
  const eligible=results.filter(r=>r[basis]?.governing),max=eligible.length?Math.max(...eligible.map(r=>magnitude(r[basis].governing.utilization))):null;
  summary[basis]={governing:max==null?null:{utilization:max===Infinity?'unbounded':max,cases:eligible.filter(r=>magnitude(r[basis].governing.utilization)===max).map(r=>({index:r.index,name:r.name,...r[basis].governing}))},unknownCases:results.filter(r=>!r[basis]||r[basis].unknown.length).map(r=>r.index),partialCases:results.filter(r=>r[basis]?.partial.length).map(r=>r.index),exceededCases:results.filter(r=>r[basis]?.exceeded.length).map(r=>r.index)};
 }
 return {schema:'CL-A1.empirical-envelope.v1',cases:results,summary,warnings,authority:'Largest known utilization among independent elastic/prescribed-pressure screens, not an overall pass, field capacity, load-sharing solution or continuous load history. Min/max pressure scenarios are separate. Unknown and partial mechanisms retained. Installation bolt estimates remain separate from service demand.'};
}
