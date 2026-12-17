// Independent historical/project resistance comparison. Does not replace the existing equivalent-stress screen.
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export const historicalStructuralBasis=Object.freeze({basis:'historical',fy:245,gammaM0:1,fu:400,betaW:.85,gammaM2:1.25,source:'CAL-STD-2-3416A/B-11 A1, Clamped Shoe.pdf, design parameters and fillet weld resistance (12-Nov-2019)'});
export function structuralCriteria(state,result){
 const c=state.structuralCriterion;if(!c||!['historical','project'].includes(c.basis))return null;
 const sectionLimit=pos(c.fy)&&pos(c.gammaM0)?c.fy/c.gammaM0:null;
 const weldResistance=pos(c.fu)&&pos(c.betaW)&&pos(c.gammaM2)?c.fu/(Math.sqrt(3)*c.betaW*c.gammaM2):null;
 const plate=result?.empiricalDesign?.plate,normal=plate?.peak??result?.section?.normal??null,combined=result?.empiricalDesign?.combined?.lowerBound??result?.section?.equivalent??null;
 const points=result?.weld?.points;let weld=null;
 if(Array.isArray(points)&&points.length&&points.every(p=>[p.normal,p.tx,p.ty].every(Number.isFinite))){const peak=points.map(p=>({...p,resultant:Math.hypot(p.normal,p.tx,p.ty)})).reduce((a,b)=>a.resultant>=b.resultant?a:b);weld={peak,utilization:weldResistance?peak.resultant/weldResistance:null};}
 const source=c.basis==='historical'?'Historical S275 JR comparison; not actual project allowable. Editable historical parameters; changes are a sensitivity trial.':'User-entered project parameters; confirm material, weld and design method applicability.';
 return {basis:c.basis,source,reference:c.basis==='historical'?historicalStructuralBasis.source:null,sectionLimit,normal,normalUtilization:sectionLimit&&Number.isFinite(normal)?normal/sectionLimit:null,combinedLowerBound:combined,combinedUtilization:sectionLimit&&Number.isFinite(combined)?combined/sectionLimit:null,weldResistance,weld,warning:'Simplified resultant force per effective throat area comparison (EN 1993-1-8:2005 §4.5.3.3). Not a directional throat stress check or connection design approval. Section combined lower bound below limit does not establish strength.'};
}
export function renderStructuralCriteria(host,state,{el,grid,field,textField,action,stale,render}){
 const panel=el('section');panel.id='structural-source-criteria';panel.className='catalogue-card';host.append(panel);panel.append(el('h3','Source-linked section and fillet weld criteria'),el('p','Select the historical calculation basis to populate the editable source parameters. Project values remain separate from the historical comparison and existing manual equivalent stress limits.'));
 const c=state.structuralCriterion??{basis:''};const prior=c.basis;
 const mode=field(grid(panel),c,'basis','Structural criterion basis',[['','Not selected'],['historical','Historical S275 JR / EC3 comparison'],['project','Project-entered material and factors']]);
 mode.addEventListener('change',()=>{const next=mode.value,keys=['fy','gammaM0','fu','betaW','gammaM2','source'];if(['historical','project'].includes(prior)){state.structuralCriterionProfiles??={};state.structuralCriterionProfiles[prior]=Object.fromEntries(keys.filter(k=>Object.hasOwn(c,k)).map(k=>[k,c[k]]));}for(const k of keys)delete c[k];if(next==='historical')Object.assign(c,state.structuralCriterionProfiles?.historical??historicalStructuralBasis);else if(next==='project')Object.assign(c,state.structuralCriterionProfiles?.project??{});c.basis=next;if(next)state.structuralCriterion=c;else delete state.structuralCriterion;stale();render()});
 if(!['historical','project'].includes(c.basis))return;
 const g=grid(panel);for(const [key,name] of [['fy','Section yield strength fy (MPa)'],['gammaM0','Section material factor γM0'],['fu','Weld governing ultimate strength fu (MPa)'],['betaW','Weld correlation factor βw'],['gammaM2','Weld material factor γM2']])field(g,c,key,name);
 if(c.basis==='project')textField(g,c,'source','Project criterion reference');else action(panel,'Restore historical structural source values',()=>Object.assign(c,historicalStructuralBasis));
 const p=el('p');p.id='structural-derived-criteria';panel.append(p);
 const update=()=>{const r=structuralCriteria(state,null);if(r)p.textContent=`Section reference limit: ${r.sectionLimit?.toFixed(3)??'—'} MPa · Weld resultant resistance: ${r.weldResistance?.toFixed(3)??'—'} MPa. ${r.source}`};panel.addEventListener('input',update);update();
}
