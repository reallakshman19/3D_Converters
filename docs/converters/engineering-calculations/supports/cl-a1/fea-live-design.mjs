// A read-only, explicit transfer of current design inputs, not a solver coupling.
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const pos=v=>finite(v)&&v>0;
const nn=v=>finite(v)&&v>=0;
const nu=v=>finite(v)&&v>-1&&v<.5;
const paths={pmin:'Minimum service pressure',pmax:'Maximum service pressure',pinstall:'Installation pressure',measured:'Measured split forces'};
function splitInputs(b,j){
 const a=b.splits?.[j];if(!Array.isArray(a)||!a.length)return {};
 const k=a.every(x=>pos(x.k))?a.reduce((s,x)=>s+x.k,0):null;
 const measured=b.installation?.mode==='force'&&a.every(x=>nn(x.force))?a.reduce((s,x)=>s+x.force,0):null;
 // Parallel springs are equivalent only with a common effective shortening.
 const ds=a.map(x=>x.delta-x.loss),common=b.installation?.mode==='closure'&&!b.installation.tighteningOrder&&a.every(x=>finite(x.delta)&&nn(x.loss))&&ds.every(x=>x===ds[0])?ds[0]:null;
 return {k,measured,common};
}
export function liveDesignTransfer(design,kind,options={},current={}){
 const i=options.band;if(!Number.isInteger(i)||!design?.bands?.[i])throw Error('Select an available live design band.');
 const b=design.bands[i],g=b.geometry??{},fit=b.actualFit??{},p={},rows=[],warnings=[];
 const set=(key,v,source,ok=finite)=>{const value=ok(v)?v:null;const kept=value===null&&options.keepMissing&&current[key]!=null; if(!kept)p[key]=value;rows.push({field:key,value:kept?current[key]:value,source,status:kept?'retained independent entry':value===null?'missing / cleared':'copied'});};
 const base=`bands[${i}]`,r=pos(g.radius)?g.radius:null,wall=pos(g.pipeThickness)&&r!==null&&g.pipeThickness<r?r-g.pipeThickness:null;
 const cr=pos(fit.clampID)?fit.clampID/2:pos(r)&&finite(b.installation?.gap)&&r+b.installation.gap>0?r+b.installation.gap:null;
 const crSource=pos(fit.clampID)?`${base}.actualFit.clampID / 2`:`${base}.geometry.radius + installation.gap`;
 if(pos(fit.clampID)&&finite(b.installation?.gap)&&r!==null&&Math.abs(cr-r-b.installation.gap)>1e-8)warnings.push('Free clamp ID and radial installation gap disagree; explicit clamp ID used. Check the fit before solving.');
 const shared=b.feaShared??{};
 const pressure=options.pressure&&options.pressure!=='measured'?b.empirical?.[options.pressure]:null;
 if(kind==='fea'){
  set('ro',r,base+'.geometry.radius',pos);set('ri',wall,base+'.geometry.radius − pipeThickness',pos);set('E',g.pipeE,base+'.geometry.pipeE',pos);set('nu',g.pipeNu,base+'.geometry.pipeNu',nu);
  if(options.pressure)set('po',pressure,base+'.empirical.'+options.pressure+' (uniform external-pressure trial)',nn);
  set('pi',shared.pipePi,base+'.feaShared.pipePi (explicit bore pressure)',nn);
  warnings.push('No service pressure or installation pressure is treated as bore pressure.');
 }else if(['fea-split','fea-contact','fea-friction','fea-vector'].includes(kind)){
  set('ri',cr,crSource,pos);set('ro',cr!==null&&pos(g.bandThickness)?cr+g.bandThickness:null,crSource+' + geometry.bandThickness',pos);set('width',g.width,base+'.geometry.width',pos);set('E',g.bandE,base+'.geometry.bandE',pos);
  set('pipeRi',wall,base+'.geometry.radius − pipeThickness',pos);set('pipeRo',r,base+'.geometry.radius',pos);set('pipeE',g.pipeE,base+'.geometry.pipeE',pos);set('pipeNu',g.pipeNu,base+'.geometry.pipeNu',nu);
  set('nu',shared.bandNu,base+'.feaShared.bandNu',nu);set('pipePi',shared.pipePi,base+'.feaShared.pipePi (explicit bore pressure)',nn);
  if(kind==='fea-split'){
   if(options.pressure&&options.pressure!=='measured'){
    set('pi',pressure,base+'.empirical.'+options.pressure+' (prescribed clamp inner pressure)',nn);set('pipePo',pressure,base+'.empirical.'+options.pressure+' (independent pipe outer-pressure trial)',nn);
    const h=nn(pressure)&&pos(r)&&pos(g.width)?pressure*r*g.width:null;
    for(const key of ['fLeft','fRight'])set(key,h,'Ideal balanced cut-force trial H = p × pipe radius × band width',nn);
    warnings.push('Prescribed pressure and equal cut forces are an ideal membrane comparison, not installed compatibility. Outer clamp pressure and traction profile are independent.');
   }else if(options.pressure==='measured'){
    ['fLeft','fRight'].forEach((key,j)=>{const e=b.empirical?.groups?.[j];const empirical=design.serviceModel==='empirical'&&e?.actualBasis==='force'&&Number.isInteger(e.count)&&e.count>0&&nn(e.actualForce);const v=design.serviceModel==='empirical'?(empirical?e.count*e.actualForce:null):splitInputs(b,j).measured;set(key,v,empirical?base+`.empirical.groups[${j}].count × actualForce`:base+`.splits[${j}] sum of measured installed forces (force mode)`,nn);});
    warnings.push('Confirm that split 1 is left and split 2 is right; measured force does not establish pressure.');
   }
  }else{
   set('splitGap',shared.splitGap,base+'.feaShared.splitGap (explicit free split clearance)',pos);
   ['Left','Right'].forEach((side,j)=>{const q=design.serviceModel==='empirical'?{}:splitInputs(b,j),k='k'+side,d='close'+side;set(k,shared[k]??q.k,shared[k]!=null?base+'.feaShared.'+k:base+`.splits[${j}] parallel spring stiffness sum`,pos);set(d,shared[d]??q.common,shared[d]!=null?base+'.feaShared.'+d:base+`.splits[${j}] common locked shortening − settlement (simultaneous closure only)`);});
   warnings.push('Split 1 → left; split 2 → right (verify orientation). No torque-to-shortening conversion. Radial gap, toe gap and free split clearance are different quantities. Contact penalty stiffness remains independent; split clearance is transferred only when explicitly entered.');
  }
  if(['fea-friction','fea-vector'].includes(kind)){
   set('mu',b.mu,base+'.mu',nn);warnings.push('Signed displacement/rotation history and numerical tangential stiffness remain independent; assembly forces are not prescribed displacements.');
  }
 }else if(['fea-local','fea-joint'].includes(kind)){
  const local=kind==='fea-local',region=local?current.region:current.model;
  if(!region)throw Error('Select the local region / joint geometry first.');
  const j=options.split;if(region==='ear'||region==='hole'){
   if(j!==0&&j!==1)throw Error('Select split 1 or split 2 for the local ear.');
   const lug=b.lugs?.[j]??{},s=base+`.lugs[${j}]`;
   set('E',lug.earE,s+'.earE',pos);set('limit',lug.allow,s+'.allow (entered ear elastic criterion)',pos);
   if(local){set('length',lug.lever,s+'.lever (bolt line treated as strip end)',pos);set('depth',lug.thickness,s+'.thickness',pos);set('width',lug.rootWidth,s+'.rootWidth',pos);warnings.push('Local strip terminates at the bolt axis; not a full ear or toe-contact model.');}
   else{set('depth',lug.rootWidth,s+'.rootWidth (plate in-plane width)',pos);set('width',lug.thickness,s+'.thickness (out-of-plane)',pos);set('holeX',lug.lever,s+'.lever (root to bolt axis)',pos);const hd=pos(lug.holeDiameter)?lug.holeDiameter:fit.holeDiameter;set('holeRadius',pos(hd)?hd/2:null,pos(lug.holeDiameter)?s+'.holeDiameter / 2':base+'.actualFit.holeDiameter / 2',pos);warnings.push('Free edge length, hole transverse position and prescribed bearing traction require actual local geometry and boundary loading.');}
  }else if(region==='web'||region==='gusset'||region==='fillet'){
   const j=options.plate,plate=design.empiricalPlate?.plates?.[j];if(!Number.isInteger(j)||!plate)throw Error('Select an entered shoe-cut plate first.');
   const s=`empiricalPlate.plates[${j}]`;if(region==='fillet'){
    // Web thickness is in-plane depth of the bonded T-section; width is the extrusion along the weld.
    set('depth',plate.depth,s+'.depth (Y, web thickness)',pos);set('width',plate.width,s+'.width (X, extrusion along weld)',pos);
    if(options.equalLeg){const w=design.welds?.[options.weld];if(!w)throw Error('Select an actual weld segment for the equal-leg trial.');set('leg',pos(w.throat)?Math.SQRT2*w.throat:null,`welds[${options.weld}].throat × √2 (explicit equal-leg geometric trial)`,pos);}
    warnings.push('Base dimensions, weld elasticity and free web length remain independent. A weld shear resistance is not a von Mises limit.');
   }else{set('depth',plate.width,s+'.width (X, in-plane web depth)',pos);set('width',plate.depth,s+'.depth (Y, out-of-plane thickness)',pos);warnings.push('Web is modeled in the X–Z plane, with local length along the upright web. Free length and gusset tip depth are not inferred from section footprint.');}
   if(region!=='fillet')set('limit',design.empiricalPlate?.allow??design.section?.allow,'Entered shoe section elastic limit (not historical yield or weld shear resistance)',pos);else warnings.push('Joint-wide equivalent-stress criterion must be independently entered; section allowable is not transferred to weld material.');
  }else if(region==='weld'){
   const j=options.weld,w=design.welds?.[j];if(!Number.isInteger(j)||!w)throw Error('Select an entered weld segment first.');
   const len=[w.x1,w.y1,w.x2,w.y2].every(finite)?Math.hypot(w.x2-w.x1,w.y2-w.y1):null;
   set('depth',w.throat,`welds[${j}].throat (effective throat)`,pos);set('width',len,`welds[${j}] segment length`,pos);set('limit',design.weldAllow,'Entered weld equivalent stress limit (not weld shear resistance)',pos);warnings.push('Throat-strip free length and material properties remain independent. No weld-group force-sharing assumption.');
  }
  if(options.axes){const a=options.axes[0],d=options.axes[1],m=({XY:['Z',1],XZ:['Y',-1],YZ:['X',1]})[options.axes];if(!m)throw Error('Invalid local axes.');const l=design.loads??{};set('Fx',l['F'+a.toLowerCase()],`loads.F${a.toLowerCase()} (whole assembly at local tip trial)`);set('Fy',l['F'+d.toLowerCase()],`loads.F${d.toLowerCase()} (whole assembly at local tip trial)`);set('M',finite(l['M'+m[0].toLowerCase()])?l['M'+m[0].toLowerCase()]*m[1]:null,`loads.M${m[0].toLowerCase()} × ${m[1]} (right-hand local normal)`);warnings.push('Explicit whole-assembly end-wrench trial only: no force sharing, offset translation, or cut equilibrium inferred. Remaining global actions are not represented by this plane.');}
  warnings.push('Poisson ratio, local boundary conditions and missing material properties must be independently specified.');
 }else throw Error('Unknown FEA workspace.');
 return {patch:p,receipt:{schema:'CL-A1.FEA.live-design.v1',workspace:kind,band:i+1,designModel:design.serviceModel??null,benchmark:design.benchmarkOrigin?{kind:design.benchmarkOrigin.kind,nps:design.benchmarkOrigin.nps}:null,designSource:{drawing:design.source?.drawing??null,variant:design.source?.variant??null,pipeMaterial:design.source?.pipeMaterial??null,designTemperatureC:design.source?.designTemperatureC??null},options:{...options},rows,warnings}};
}
export function mountLiveDesignPull(doc,host,kind,getDesign,getCase,apply,{nested=false}={}){
 const add=(parent,t,txt)=>{const e=doc.createElement(t);if(txt!==undefined)e.textContent=txt;parent.append(e);return e;};
 const panel=doc.createElement('section');panel.className='catalogue-card fea-live-pull';panel.dataset.livePull=kind;
 const title=add(panel,'h3','Live design inputs');const hint=add(panel,'p',nested?'Uses the common combined-slip case. Pulling here refreshes that case and invalidates all four combined-slip results.':'Explicit snapshot of the current editable design, including loaded benchmark trials. No write-back.');
 const bar=add(panel,'div');bar.className='grid';const select=(label,values)=>{const s=add(add(bar,'label',label),'select');s.setAttribute('aria-label',label);for(const [v,t] of values)add(s,'option',t).value=v;return s;};
 const band=select('Live design band',[['','Select band']]);let scenario=null,split=null,plate=null,weld=null,axes=null,eq=null;
 if(['fea','fea-split'].includes(kind))scenario=select('Live design pressure / force trial',[['','Keep independent boundary inputs'],...Object.entries(paths).filter(([k])=>k!=='measured'||kind==='fea-split')]);
 if(['fea-local','fea-joint'].includes(kind)){
  split=select('Live design ear split',[['','Select split'],['0','Split 1'],['1','Split 2']]);plate=select('Live design shoe plate',[['','Select plate']]);weld=select('Live design weld segment',[['','Select weld']]);axes=select('Local end-wrench trial',[['','Keep independent end actions'],['XY','Whole assembly: local x=X, y=Y'],['XZ','Whole assembly: local x=X, y=Z'],['YZ','Whole assembly: local x=Y, y=Z']]);
  if(kind==='fea-joint'){const l=add(bar,'label','Assume equal-leg fillet from selected effective throat (geometric trial)');eq=add(l,'input');eq.type='checkbox';}
 }
 const keep=add(add(bar,'label','Retain independent entries when a mapped design value is missing'),'input');keep.type='checkbox';keep.checked=false;
 const btn=add(panel,'button','⤓ Pull from live design');btn.type='button';btn.className='primary';btn.setAttribute('aria-label','Pull from live design');
 const status=add(panel,'p','Select a band. Numerical controls and non-equivalent inputs remain independent.');status.setAttribute('role','status');const details=add(panel,'details');add(details,'summary','Last input transfer receipt');const table=add(details,'div');table.style.overflowX='auto';
 const reload=(s,items)=>{if(!s)return;const prev=s.value;s.replaceChildren();add(s,'option','Select').value='';for(const [i,t] of items)add(s,'option',t).value=String(i);if([...s.options].some(o=>o.value===prev))s.value=prev;else if(items.length===1)s.value=String(items[0][0]);};
 const refresh=()=>{const d=getDesign();reload(band,(d?.bands??[]).map((b,i)=>[i,`Band ${i+1}${b.linkedInputs?.nps!=null?' · NPS '+b.linkedInputs.nps:''}`]));reload(plate,(d?.empiricalPlate?.plates??[]).map((p,i)=>[i,`${i+1} · ${p.templateRole??'Plate'} (${p.width??'—'} × ${p.depth??'—'} mm)`]));reload(weld,(d?.welds??[]).map((w,i)=>[i,`${i+1} · throat ${w.throat??'—'} mm`]));};
 const pick=s=>s&&s.value!==''?Number(s.value):null;
 btn.onclick=()=>{refresh();try{const x=liveDesignTransfer(getDesign(),kind,{band:pick(band),pressure:scenario?.value??'',split:pick(split),plate:pick(plate),weld:pick(weld),axes:axes?.value??'',equalLeg:eq?.checked??false,keepMissing:keep.checked},getCase());apply(x);table.replaceChildren();const t=add(table,'table'),h=add(t,'tr');for(const v of ['FEA field','Value','Design source / transformation','Status'])add(h,'th',v);for(const row of x.receipt.rows){const tr=add(t,'tr');for(const v of [row.field,typeof row.value==='number'?Number(row.value.toPrecision(12)):row.value??'—',row.source,row.status])add(tr,'td',String(v));}for(const w of x.receipt.warnings)add(table,'p',w);status.textContent=`Band ${x.receipt.band}: ${x.receipt.rows.filter(r=>r.status==='copied').length} fields copied; ${x.receipt.rows.filter(r=>r.status==='missing / cleared').length} missing; ${x.receipt.rows.filter(r=>r.status==='retained independent entry').length} retained. FEA results invalidated. ${x.receipt.benchmark?'Loaded historical benchmark trial, not actual geometry.':''}`;details.open=true;}catch(e){status.textContent=e.message;}};
 if(nested)host.insertBefore(panel,host.children[1]??null);else {const h=host.querySelector('h2');if(h)h.parentNode.insertBefore(panel,h.nextSibling);else host.prepend(panel);}const tab=doc.querySelector(`[data-workspace-tab="${kind}"]`);tab?.addEventListener('click',refresh);refresh();return {refresh,clear:()=>{table.replaceChildren();details.open=false;status.textContent='Independent case opened or geometry copied; pull again to create a new receipt.';}};
}

export function liveReceiptForCase(receipt,c){return receipt?{...receipt,rows:receipt.rows.map(r=>({...r,currentValue:c[r.field]??null,editedAfterPull:(c[r.field]??null)!==r.value}))}:null;}
