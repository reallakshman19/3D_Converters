import {coarseThreadPitch,historicalStrengthReference,refreshBoltLimit} from './bolt-strength-reference.mjs';
import {installationTrial} from './design-trials.mjs';
import {catalogueOptions,applyCatalogueGeometry,applyPressureTrial} from './catalogue-selection.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const get=(b,path)=>path.split('.').reduce((v,k)=>v?.[k],b);
const set=(b,path,value)=>{const keys=path.split('.'),key=keys.pop();let q=b;for(const k of keys){q[k]??={};q=q[k]}q[key]=value??null};
export const cataloguePaths=['geometry.radius','geometry.width','geometry.bandThickness','actualFit.holeDiameter','actualFit.boltDiameter','actualFit.boltLength','actualFit.holeSpacing'];
export const pressurePaths=['mu','empirical.pmin','empirical.pmax','empirical.pinstall'];
export const splitKeys=['count','d','pitch','areaMode','area','K','prev','allow','allowBasis','torqueTrial'];
const validPaths=new Set([...cataloguePaths,...pressurePaths,'actualFit.clampID','actualFit.bandMaterial','actualFit.fastenerMaterial','actualFit.bendRadius','actualFit.weldLeg',...['0','1'].flatMap(i=>['d','pitch','area','count','K','prev','allow'].map(k=>'empirical.groups.'+i+'.'+k))]);
export function initializeLinks(b){
 b.geometry??={};if(!object(b.actualFit))b.actualFit={};if(!object(b.empirical))b.empirical={};const e=b.empirical;
 if(!Array.isArray(e.groups)||e.groups.length!==2||e.groups.some(q=>!object(q)))e.groups=[{},{}];
 if(!object(b.linkedInputs)||b.linkedInputs.schema!=='CL-A1.linked-inputs.v1'){
  const d=b.drawingReference,o=b.odReference;
  b.linkedInputs={schema:'CL-A1.linked-inputs.v1',nps:d?.nps??o?.nps??null,series:o?.series??null,drawingId:d?.id??null,scheduleId:o?.id??null,arrangement:d?.arrangement??null,seriesBasis:o?'manual':'material',pressureMode:e.referenceId?'selected':'manual',profileId:e.referenceId??null,fitTrial:false,materialTrial:false,linkSplit2:false,manual:{},expected:{}};
  const l=b.linkedInputs;const prior={'geometry.radius':o?.od==null?null:o.od/2,'geometry.width':d?.appliedWidth,'geometry.bandThickness':d?.appliedThickness};
  for(const path of validPaths){const v=get(b,path);if(v!=null&&v!==''){if(prior[path]!=null&&Object.is(v,prior[path]))l.expected[path]=v;else l.manual[path]=true;}}
 }
 const l=b.linkedInputs;if(!object(l.manual))l.manual={};if(!object(l.expected))l.expected={};return l;
}
// A saved physical dimension without a source stamp is user data, not a pending lookup.
export function restoreSavedCatalogueOverrides(b){
 const l=initializeLinks(b);
 for(const path of cataloguePaths){
  if(!Object.hasOwn(l.expected,path)&&finite(get(b,path)))l.manual[path]=true;
 }
}

function linked(b,path,value){const l=b.linkedInputs;if(!validPaths.has(path)||l.manual[path])return;set(b,path,value);l.expected[path]=value??null;}
export function markManual(b,path,value){const l=initializeLinks(b);if(validPaths.has(path))l.manual[path]=true;if(path.endsWith('.allow')){const q=get(b,path.slice(0,-6));if(q)delete q.allowBasis;}set(b,path,value)}
export function resetLinked(b,path,db){const l=initializeLinks(b);if(validPaths.has(path)){delete l.manual[path];delete l.expected[path];if(path.endsWith('.allow')){set(b,path,null);const q=get(b,path.slice(0,-6));if(q)delete q.allowBasis;}refreshLinkedBand(b,db)}}
export function metricStressArea(d,p){return positive(d)&&positive(p)&&p<d?Math.PI/4*(d-.9382*p)**2:null}
export function materialSeries(family){return ['CS','LTCS','SS','DSS'].includes(family)?'metallic-b36':family==='CuNi'?'cuni-90-10':null}
export function followMaterialSeries(b,db,family,force=false){const l=initializeLinks(b);if(force)l.seriesBasis='material';if(l.seriesBasis!=='manual'){const series=materialSeries(family);if(l.series!==series){l.series=series;l.scheduleId=null;}}return refreshLinkedBand(b,db)}
export function resetLinkedGroup(b,paths,db){const l=initializeLinks(b);for(const p of paths)if(validPaths.has(p)){delete l.manual[p];delete l.expected[p]}return refreshLinkedBand(b,db)}
export function fitDerived(b,db,source){const d=db?.drawing.find(r=>r.id===b.drawingReference?.id),a=d?db.applicability:null,f=b.actualFit??{},g=b.geometry??{},od=positive(g.radius)?2*g.radius:null,t=a?.clampIdToleranceMm;
 const liner=source?.foilMaterial==='none'?0:['SS','other'].includes(source?.foilMaterial)&&positive(source.foilThicknessMm)?source.foilThicknessMm:null;
 return {od,linedOD:od!=null&&liner!=null?od+2*liner:null,linedClearance:positive(f.clampID)&&od!=null&&liner!=null?f.clampID-od-2*liner:null,clampMin:od!=null&&finite(t?.lower)?od+t.lower:null,clampMax:od!=null&&finite(t?.upper)?od+t.upper:null,bendMin:a?.minimumBendRadiusBasis==='1.5 × E'&&positive(d.E)?1.5*d.E:null,weldReference:a?.weldLegBasis==='clamp thickness or 6 mm, whichever less unless noted'&&positive(g.bandThickness)?Math.min(g.bandThickness,6):null,holeClearance:positive(f.holeDiameter)&&positive(f.boltDiameter)?f.holeDiameter-f.boltDiameter:null,bareClearance:positive(f.clampID)&&od!=null?f.clampID-od:null,bandMaterial:a?.bandMaterial??null,fastenerMaterial:a?.fastener??null,torque:d?.torque??null};
}
export function pressureDifferences(b,h,lookup){const d=[];const g=b.geometry??{},f=b.actualFit??{};for(const [label,a,v] of [['Pipe OD (mm)',positive(g.radius)?2*g.radius:null,h.od],['Band width (mm)',g.width,h.width],['Bolt diameter (mm; the drawing bolt is used, the workbook\'s own bolt is shown for comparison only)',f.boltDiameter,h.bolt]]){if(!finite(a)||!finite(v))d.push(label+': comparison unavailable');else if(Math.abs(a-v)>1e-8*Math.max(1,Math.abs(a),Math.abs(v)))d.push(`${label}: current ${a}, historical ${v}`);}if(lookup?.series&&b.odReference?.series&&lookup.series!==b.odReference.series)d.push(`OD series: ${b.odReference.series} vs ${lookup.series}`);return d;}
export function refreshLinkedBand(b,db){
 const l=initializeLinks(b),warnings=[];
 // Catch edits made outside the linked form (old-mode UI, JSON edits). Never overwrite them.
 for(const [p,v] of Object.entries(l.expected))if(validPaths.has(p)&&!Object.is(get(b,p)??null,v??null)){l.manual[p]=true;if(p.endsWith('.allow')){const q=get(b,p.slice(0,-6));if(q)delete q.allowBasis;}}
 if(db){
  const a=catalogueOptions(db,l.nps);const d=a.drawings.find(r=>r.id===l.drawingId)??(a.drawings.length===1?a.drawings[0]:null);
  let o=a.od.find(r=>r.id===l.scheduleId&&r.series===l.series)??a.od.find(r=>r.series===l.series);if(!o&&a.od.length===1&&!l.series)o=a.od[0];
  l.drawingId=d?.id??null;l.scheduleId=o?.id??null;if(o)l.series=o.series;
  if(d&&!d.arrangements?.includes(l.arrangement))l.arrangement=null;
  // No unrelated old drawing/OD may remain as active reference after a size change.
  if(d||o){const next=applyCatalogueGeometry(b,db,{nps:l.nps,drawingId:d?.id,scheduleId:o?.id,arrangement:l.arrangement});if(d)b.drawingReference=next.drawingReference;if(o)b.odReference=next.odReference;}
  if(!d)delete b.drawingReference;if(!o)delete b.odReference;
  for(const [p,v] of [['geometry.radius',o?o.od/2:null],['geometry.width',d?.width],['geometry.bandThickness',d?.thickness],['actualFit.holeDiameter',d?.hole],['actualFit.boltDiameter',d?.bolt],['actualFit.boltLength',d?.length],['actualFit.holeSpacing',d?.F]])linked(b,p,v);
  if(l.nps!=null&&!o)warnings.push('Select an applicable OD series. Linked radius cleared until resolved; overrides retained.');if(l.nps!=null&&!d)warnings.push('No standard drawing for selected size. Enter actual band and hardware geometry.');
  const derived=fitDerived(b,db);if(['minimum','midpoint','maximum'].includes(l.clampIdBasis))linked(b,'actualFit.clampID',l.clampIdBasis==='minimum'?derived.clampMin:l.clampIdBasis==='maximum'?derived.clampMax:finite(derived.clampMin)&&finite(derived.clampMax)?(derived.clampMin+derived.clampMax)/2:null);for(const [p,v] of [['actualFit.bendRadius',l.fitTrial?derived.bendMin:null],['actualFit.weldLeg',l.fitTrial?derived.weldReference:null],['actualFit.bandMaterial',l.materialTrial?derived.bandMaterial:null],['actualFit.fastenerMaterial',l.materialTrial?derived.fastenerMaterial:null]])linked(b,p,v);
  if(l.pressureMode==='selected'){
   const h=a.profiles.find(v=>v.record.id===l.profileId)??(a.profiles.length===1?a.profiles[0]:null);l.profileId=h?.record.id??null;
   if(h){try{const next=applyPressureTrial(b,db,h.record.id);for(const p of pressurePaths)linked(b,p,get(next,p));b.empirical.referenceId=h.record.id;b.empiricalReferenceId=h.record.id;const differences=pressureDifferences(b,h.record,h.lookup);if(differences.length)warnings.push('Historical pressure trial — '+differences.join('; ')+'. Pressure/friction only; current geometry retained. Not validated service pressure.');}catch(e){warnings.push(e.message);for(const p of pressurePaths)linked(b,p,null);delete b.empirical.referenceId;delete b.empiricalReferenceId;}}
   else {for(const p of pressurePaths)linked(b,p,null);delete b.empirical.referenceId;delete b.empiricalReferenceId;if(pressurePaths.some(p=>get(b,p)==null))warnings.push('No historical pressure profile for current size. Enter actual pressure and friction.');}
  }else {for(const p of pressurePaths)if(Object.hasOwn(l.expected,p)){// freeze current values as manual when leaving trial mode; clear old reference
    l.manual[p]=true;delete l.expected[p];}delete b.empirical.referenceId;delete b.empiricalReferenceId;}
 }else warnings.push('Source library unavailable. Retained catalogue values are unverified; source refresh not applied.');
 const g=b.empirical.groups;
 const screen=l.historicalStrengthScreen?historicalStrengthReference(db):null;if(screen)l.historicalStrengthReference=screen;else delete l.historicalStrengthReference;
 const trial=l.installTrial&&db?installationTrial(b,db):null;
 if(trial){l.installTrialSource=trial.source;warnings.push(trial.warning);}
 for(let i=0;i<2;i++){
  if(i===1&&l.linkSplit2){for(const k of splitKeys){g[1][k]=g[0][k]??null;const p=`empirical.groups.1.${k}`;if(validPaths.has(p)&&!l.manual[p])l.expected[p]=g[1][k];}continue;}
  const q=g[i];refreshBoltLimit(q,l,`empirical.groups.${i}.allow`,screen);linked(b,`empirical.groups.${i}.d`,b.actualFit.boltDiameter);
  if(trial){for(const k of ['count','K','prev'])linked(b,`empirical.groups.${i}.${k}`,trial[k]);}
  else if(!l.installTrial){for(const k of ['count','K','prev']){const p=`empirical.groups.${i}.${k}`;if(Object.hasOwn(l.expected,p)){l.manual[p]=true;delete l.expected[p];}}}
  const pitchPath=`empirical.groups.${i}.pitch`,path=`empirical.groups.${i}.area`;
  if(q.areaMode==='coarse'){const ref=coarseThreadPitch(q.d);linked(b,pitchPath,ref);if(!positive(q.pitch))warnings.push('Split '+(i+1)+': no coarse-thread pitch reference for selected diameter. Enter actual pitch.');else if(l.manual[pitchPath]&&q.pitch!==ref)warnings.push('Split '+(i+1)+': manual thread pitch retained; differs from the coarse-thread reference. Confirm actual hardware.');}
  else if(Object.hasOwn(l.expected,pitchPath)){l.manual[pitchPath]=true;delete l.expected[pitchPath];}
  if(['metric','coarse'].includes(q.areaMode)){linked(b,path,metricStressArea(q.d,q.pitch));if(!positive(q.area))warnings.push('Split '+(i+1)+': enter metric thread diameter and pitch.');}
  else if(Object.hasOwn(l.expected,path)&&!l.manual[path]){set(b,path,null);delete l.expected[path];}
 }
 return {warnings,derived:fitDerived(b,db)};
}
// Source stamps protect exact replay only. Once a source selection changes, release unchanged source values; retain explicit owner edits.
export function releaseBenchmarkInputs(b,key){const l=initializeLinks(b),cleared=[],retained=[];const pressureOnly=['pressureMode','profileId'].includes(key);for(const [p,stamp] of Object.entries(b.benchmarkInputs??{})){if(!validPaths.has(p)||pressureOnly&&!pressurePaths.includes(p))continue;if(Object.is(get(b,p),stamp.value)){set(b,p,null);delete l.manual[p];delete l.expected[p];cleared.push(p)}else retained.push(p);delete b.benchmarkInputs[p]}if(cleared.length||retained.length){b.benchmarkDerivation={changedSelection:key,cleared:[...new Set([...(b.benchmarkDerivation?.cleared??[]),...cleared])],retained:[...new Set([...(b.benchmarkDerivation?.retained??[]),...retained])]};if(!Object.keys(b.benchmarkInputs??{}).length)delete b.benchmarkInputs;}return {cleared,retained};}
export function changeSelection(b,db,key,value){const l=initializeLinks(b);if(!['nps','series','scheduleId','drawingId','arrangement','pressureMode','profileId','fitTrial','materialTrial','linkSplit2','clampIdBasis','installTrial','historicalStrengthScreen'].includes(key))throw Error('Unknown linked selection.');
 if(key==='installTrial'&&value===true){for(const i of [0,1])for(const k of ['count','K','prev']){const p=`empirical.groups.${i}.${k}`;if(get(b,p)==null)delete l.manual[p];}}
 if(key==='clampIdBasis'){if(!['manual','minimum','midpoint','maximum'].includes(value))throw Error('Invalid free ID basis.');if(value==='manual'){l.manual['actualFit.clampID']=true;delete l.expected['actualFit.clampID'];}else{delete l.manual['actualFit.clampID'];delete l.expected['actualFit.clampID'];}}
 if(['nps','series','scheduleId','drawingId','arrangement','pressureMode','profileId'].includes(key)&&!Object.is(l[key],value)&&b.benchmarkInputs)releaseBenchmarkInputs(b,key);
 if(key==='nps'&&l.nps!==value){l.drawingId=null;l.scheduleId=null;l.profileId=null;}
 if(key==='series'&&l.series!==value)l.scheduleId=null;if(key==='series'||key==='scheduleId')l.seriesBasis='manual';
 if(key==='pressureMode'&&value==='selected'&&l.pressureMode!=='selected'){for(const p of pressurePaths)if(get(b,p)==null)delete l.manual[p];}
 if(key==='linkSplit2'&&l.linkSplit2&&!value){delete l.expected['empirical.groups.1.allow'];delete l.manual['empirical.groups.1.allow'];for(const k of ['d','pitch','area','count','K','prev']){const p='empirical.groups.1.'+k;l.manual[p]=true;delete l.expected[p];}}
 l[key]=value;return refreshLinkedBand(b,db);
}
export function fieldOrigin(b,p){const l=b.linkedInputs,stamp=b.benchmarkInputs?.[p];if(stamp&&Object.is(get(b,p),stamp.value))return stamp.origin;if(p.endsWith('.allow')&&get(b,p.slice(0,-6))?.allowBasis==='historical-workbook')return 'Historical workbook screen; not grade allowable';if(l?.manual?.[p])return 'Manual override';if(Object.hasOwn(l?.expected??{},p)&&get(b,p)!=null)return pressurePaths.includes(p)?'Historical trial':['actualFit.bendRadius','actualFit.weldLeg'].includes(p)?'Derived drawing trial':['actualFit.bandMaterial','actualFit.fastenerMaterial'].includes(p)?'Drawing material trial':p.endsWith('.pitch')?'Coarse metric thread trial':p.endsWith('.area')?'Derived from metric thread':p.endsWith('.d')?'Linked to bolt diameter':/\.(count|K|prev)$/.test(p)?'Installation trial linked':p==='geometry.radius'?'Linked to OD / 2':p==='actualFit.clampID'?'Drawing tolerance trial':p.startsWith('actualFit.')?'Nominal drawing linked':'Catalogue linked';return 'User input / unknown';}
export {get as linkedValue};
