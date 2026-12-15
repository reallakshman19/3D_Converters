// View-only readiness model. No native form constraints, solver state mutation or inferred values.
const has=v=>v!==null&&v!==undefined&&v!=='';
const list=v=>Array.isArray(v)?v:[];
const any=o=>Object.values(o??{}).some(has);
const explicitPath=c=>c?.loadPath!=null&&c.loadPath!=='';
const six=['Fx','Fy','Fz','Mx','My','Mz'];
const all=(keys,kind='calculation')=>Object.fromEntries(keys.map(k=>[k,kind]));
export const inputBindings=new WeakMap();
export function bindEngineeringInput(input,object,key){inputBindings.set(input,{object,key:String(key)});return input;}
export function bindBandPath(input,band,path){const keys=path.split('.'),key=keys.pop(),object=keys.reduce((v,k)=>v?.[k],band);return bindEngineeringInput(input,object,key);}
export function readinessIndex(s){
 const map=new WeakMap();
 const add=(o,scope,prefix,requirements={})=>{if(o&&typeof o==='object')map.set(o,{scope,prefix,requirements});};
 const empirical=s.serviceModel==='empirical',coupled=s.serviceModel==='coupled';
 add(s,'structure','',s.welds?.length?{weldAllow:'assessment',...(empirical?{weldPlaneZ:'assessment'}:{})}:{});
 add(s.structuralCriterion,'structure','criterion.', ['historical','project'].includes(s.structuralCriterion?.basis)?all(['fy','gammaM0','fu','betaW','gammaM2'],'assessment'):{});
 add(s.source,'geometry','source.', ['SS','other'].includes(s.source?.foilMaterial)?{foilThicknessMm:'assessment'}:{});
 add(s.loads,'service','loads.',coupled&&explicitPath(s.coupled)?{}:all(six));add(s.offset,'service','offset.',all(['0','1','2']));
 for(const [i,b] of list(s.bands).entries()){
  const scope='band:'+i,local=b.contactModel==='local';
  add(b,scope,'',{mu:'calculation'});
  add(b.geometry,scope,'geometry.',all(empirical?['radius','width']:local?['radius','width','bandThickness','bandE',...(coupled||b.local?.pipeWallModel==='modal'?['pipeThickness','pipeE']:[]),...(b.local?.pipeWallModel==='modal'?['pipeNu']:[])]:['radius','width','bandThickness','bandE','pipeThickness','pipeE','pipeNu','lugCompliance']));
  add(b.actualFit,scope,'actualFit.');add(b.linkedInputs,scope,'linkedInputs.');
  if(empirical){const e=b.empirical??{};add(b.geometry,scope,'geometry.',{radius:'calculation',width:'calculation',...(has(e.bandStressAllow)?{bandThickness:'assessment'}:{})});add(e,scope,'empirical.',{...all(['pmin','pmax','pinstall']),...(list(e.groups).some(q=>['force','torque'].includes(q?.actualBasis))?{splitBalanceTolerance:'assessment'}:{})});
   for(const [j,q] of list(e.groups).entries())add(q,scope,`empirical.groups.${j}.`,{...all(['count','d','K','prev','area']),...(['metric','coarse'].includes(q?.areaMode)&&!has(q.area)?{pitch:'calculation'}:{}),allow:'assessment',...(q?.actualBasis==='torque'?{actualTorque:'calculation'}:q?.actualBasis==='force'?{actualForce:'calculation'}:{})});
  }else{
   add(b.installation,scope,'installation.',{...all(['gap','serviceGapChange',...(!local?['tolerance']:[])]),...(local&&b.local?.earModel==='opposed'&&b.installation?.mode!=='closure'?{tighteningOrder:'calculation'}:{})});
   if(local){const l=b.local??{};add(l,scope,'local.',all(['segmentsPerHalf','splitAngleDeg','shoeAngleDeg','shoeHalfWidthDeg','foundationStiffness','forceTolerance','maxIterations',...(coupled?['stationX','tangentStiffness']:['serviceY','serviceZ']),...(l.pipeWallModel==='modal'?['shellWidth','shellModes']:[])]));
    if(l.earModel==='opposed')for(const [j,p] of list(l.earPairs).entries()){add(p,scope,`ear.${j}.`,all(['toeLever','toeGap','toeStiffness']));for(const side of ['upper','lower'])add(p?.[side],scope,`ear.${j}.${side}.`,all(['width','thickness','E']));}
   }
   for(const [j,split] of list(b.splits).entries())for(const [k,q] of list(split).entries())add(q,scope,`split.${j}.${k}.`,all(['k','area','loss',...(local?['eccentricity']:[]),...(b.installation?.mode==='closure'?['delta']:b.installation?.mode==='force'?['force']:['torque','prev','d','K'])]));
   for(const [j,q] of list(b.lugs).entries())add(q,scope,`lug.${j}.`,any(q)?{...all(['rootWidth','thickness','lever']),...all(['allow','boltAllow'],'assessment')}:{});
  }
 }
 if(coupled){const c=s.coupled??{};add(c,'service','coupled.',all(['referenceX','pipeG','maxNewton','maxOuter','forceTolerance','relaxation',...(!explicitPath(c)?['steps']:[]),...(c.wallContinuity==='continuous'?['leftExtension','rightExtension','shellElements','shellLeftEnd','shellRightEnd']:[])]));for(const [j,l] of list(c.loadPath).entries())add(l,'service',`leg.${j}.`,all([...six,'steps']));}
 const p=s.empiricalPlate,t=s.shoeTemplate;
 add(p,'structure','plate.',list(p?.plates).length?{z:'calculation',allow:'assessment'}:{});
 for(const [i,v] of list(p?.plates).entries())add(v,'structure',`plate.${i}.`,all(['x','y','width','depth']));
 add(p?.combined,'structure','plate.combined.',all(['samples','terms']));
 add(t,'structure','template.',t?.type?{...all(['x','y','width','depth',...(['twin','i','box'].includes(t.type)?['web']:[]),...(['i','box'].includes(t.type)?['flange']:[]),...(['all','x'].includes(t.weldMode)?['throat','weldZ']:[])])}:{});
 for(const [i,w] of list(s.welds).entries())add(w,'structure',`weld.${i}.`,all(['x1','y1','x2','y2','throat']));
 add(s.section,'structure','section.',any(s.section)||!empirical?{...all(['A','Zx','Zy','Avx','Avy','Zt']),allow:'assessment'}:{});
 add(s.web,'structure','web.',any(s.web)?{...all(['height','width','thickness']),allow:'assessment',...(['E','unsupportedLength','effectiveLengthFactor'].some(k=>has(s.web[k]))?all(['E','unsupportedLength','effectiveLengthFactor']):{})}:{});
 for(const [i,c] of list(s.shoeCuts).entries())add(c,'structure',`cut.${i}.`,{...all(['scope','width','depth','x','y','z','samples','terms']),allow:'assessment'});
 for(const [i,c] of list(s.empiricalStability?.local).entries())add(c,'structure',`stability.${i}.`,all(['plate','widthAxis','clearWidth','E','nu','k']));add(s.empiricalStability?.column,'structure','column.',all(['E','effectiveLength']));
 add(s.empiricalLegacy?.inputs,'service','legacy.',s.empiricalLegacy?all(['A','B','D','T','height','weldLeg','vertical','axial','lateral','allow','od','bandWidth','pmin','mu']):{});
 for(const [i,c] of list(s.empiricalCases).entries()){add(c?.loads,'service',`case.${i}.loads.`,all(six));add(c?.offset,'service',`case.${i}.offset.`,all(['0','1','2']));}
 if(!empirical){const n=s.shoeNetwork;
 for(const [i,o] of list(n?.nodes).entries())add(o,'structure',`network.node.${i}.`,all(['id','x','y','z','restraint']));
 for(const [i,o] of list(n?.members).entries())add(o,'structure',`network.member.${i}.`,{...all(['from','to','width','depth','E','G','axisX','axisY','axisZ','samples','terms']),allow:'assessment'});
 for(const [i,o] of list(n?.ports).entries())add(o,'structure',`network.port.${i}.`,all(['node','scope']));
 for(const [i,o] of list(n?.welds).entries()){add(o,'structure',`network.weld.${i}.`,{node:'calculation',allow:'assessment'});for(const [j,w] of list(o?.segments).entries())add(w,'structure',`network.weld.${i}.${j}.`,all(['x1','y1','x2','y2','throat']));}
 }
 return map;
}
export function inputDescriptor(input,index){const b=inputBindings.get(input);if(!b)return null;const item=index.get(b.object);if(!item)return null;return {scope:item.scope,key:item.prefix+b.key,kind:item.requirements[b.key]??null};}
