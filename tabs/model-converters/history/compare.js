import {processEdits,scalarPipeEligible,isPipeProperty} from './native-fields.js';
import {engineeringConflicts} from '../../../converters/uxml-cii/engineering-authority.js';
import {showDependencies} from './dependencies.js';
import {inspect} from './inspect.js';
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function byId(items){
  const m=new Map(items.map(x=>[x.id,x]));
  if(m.size!==items.length)throw Error('Ambiguous duplicate IDs');
  return m;
}
export function compare(base,current,index){
  const before=byId(base.components),after=byId(current.components);
  const changes=[],unsupported=[],missing=new Set();
  const elements=new Map(index.elements.map(e=>[e.id,e]));
  for(const [id,c] of before){
    const e=elements.get(id),next=after.get(id);
    if(!next){
      missing.add(id);
      changes.push({kind:'missing',id,type:c.type,record:e?.record,from:e?.from,to:e?.to,
        removable:e?.type==='PIPE'&&!Object.keys(e.pointers).length});
      continue;
    }
    if(same(c,next))continue;
    const conflicts=engineeringConflicts(next);
    if(conflicts.length){unsupported.push({id,reason:'Conflicting engineering authority',conflicts});continue;}
    const geometry=c.derived?.engineeringGeometry;
    const value=next.derived?.engineeringGeometry?.wallThicknessMm;
    const clone=structuredClone(next);
    const omitted=[];
    for(const [source,target] of [[c.rawAttributes,clone.rawAttributes],[geometry,clone.derived?.engineeringGeometry]]){
      if(!source||!target)continue;
      for(const [key,original] of Object.entries(source)){
        if(Object.hasOwn(target,key)||key.startsWith('CII-')&&key!=='CII-MATERIAL-NUMBER')continue;
        omitted.push(key);
        target[key]=original;
      }
    }
    if(omitted.length&&same(c,clone)){
      changes.push({id,record:e?.record,kind:'missing fields',fields:omitted});
      continue;
    }
    if(e&&!omitted.length){
      const fields=processEdits(c.rawAttributes,next.rawAttributes);
      if(fields?.length){
        if(fields.some(f=>isPipeProperty(f.key))&&!scalarPipeEligible(e)){
          unsupported.push({id,reason:'Native property edit requires a non-fitting pipe record'});continue;
        }
        const restored=structuredClone(next);
        for(const change of fields){
          if(change.before===null)delete restored.rawAttributes[change.key];
          else restored.rawAttributes[change.key]=change.before;
        }
        if(same(c,restored)){changes.push({id,record:e.record,kind:'process',fields});continue;}
      }
    }
    if(scalarPipeEligible(e)&&geometry?.wallThicknessMm>0&&clone.derived?.engineeringGeometry){
      clone.derived.engineeringGeometry.wallThicknessMm=geometry.wallThicknessMm;
      if(same(c,clone)){
        const item={id,record:e.record,before:geometry.wallThicknessMm};
        if(omitted.length)changes.push({id,record:e.record,kind:'missing fields',fields:omitted});
        if(Number.isFinite(value)&&value>0&&2*value<geometry.odMm){
          changes.push({...item,kind:'wall',value});continue;
        }
      }
    }
    unsupported.push({id,reason:'Changed component or explicit clear outside native patch scope'});
  }
  for(const id of after.keys())if(!before.has(id))unsupported.push({id,reason:'Added or reidentified component'});
  for(const key of ['anchors','segments','ports','supports','pipelines','topologyHints','mappings','rayEvidence','lossContract']){
    if(same(base[key],current[key]))continue;
    const now=byId(current[key]),old=byId(base[key]);
    for(const [id,row] of old){
      if(!now.has(id)&&missing.has(row.componentId))continue;
      if(!same(row,now.get(id)))unsupported.push({id,reason:key+' changed or missing'});
    }
    for(const id of now.keys())if(!old.has(id))unsupported.push({id,reason:key+' added'});
  }
  for(const key of ['units','header','adapter','schemaVersion','profile','sources','diagnostics']){
    if(!same(base[key],current[key]))unsupported.push({reason:key+' changed'});
  }
  return {changes,unsupported};
}

export async function review(report,revision,options,base,info){
  if(typeof document==='undefined')return options.historyDecisions||{};
  const dialog=document.createElement('dialog');
  dialog.id='cii-history-review';
  dialog.style.cssText='margin:auto;position:fixed;inset:0;line-height:1.6;font:15px/1.6 system-ui;background:#101d30;color:white;border:1px solid #5185a8;border-radius:12px;width:min(740px,90vw);max-height:80vh;padding:22px';
  function add(tag,text,parent=dialog){
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  add('h2','CII history · '+revision);
  add('p',report.elements+' elements · '+report.changes.length+' changes · '+report.unsupported.length+' outside native patch scope');
  add('p','Unchanged records retain their original node numbers, loads and auxiliary data. Verify the result before analysis.');
  const highlight=inspect(dialog,base);
  showDependencies(add,info,highlight,base);
  if(report.projection)add('p',report.projection.message+' '+report.projection.ignored.length+' excluded positions.');
  if(report.projection){
    const {ignored,supports,tangents}=report.projection;
    for(const r of supports.filter(r=>r.unequal))add('p','Station '+r.node+' · '+r.status);
    const list=add('details','');
    add('summary',supports.length+' source supports · '+tangents.length+' verified bend tangents · '+ignored.length+' excluded positions',list);
    for(const r of supports)add('p',r.id+' · '+r.node+' · '+r.status,list);
    for(const a of tangents)add('p','Station '+a.station+' · '+a.id+' · retained corner',list);
    for(const a of ignored)add('p','Station '+a.station+' · '+(a.reason||'excluded XYZ '+a.point.join(', ')),list);
  }
  let nodeInput,join;
  if(info.joins?.length){
    const label=add('label','Join compatible pipes · removes the middle node ',dialog);
    join=add('select','',label);
    join.setAttribute('aria-label','Join pipes');
    join.add(new Option('Keep all stations',''));
    for(const c of info.joins)join.add(new Option(c.from+' → '+c.node+' → '+c.to,c.node));
  }
  const selections=[];
  const style='margin:5px;padding:8px;background:#183758;color:white;border:1px solid #44749c;border-radius:6px;cursor:pointer';
  for(const c of report.changes){
    const row=add('p',c.id+'  '+(c.from?c.from+' → '+c.to:'')+' · '+c.kind+' ');
    if(c.fields)add('strong',['process','support-property'].includes(c.kind)?c.fields.map(f=>f.key+(c.kind==='support-property'&&f.key==='stiffness'?' (native N/cm)':'')+': '+(f.before??'not set')+' → '+f.value).join(', '):c.fields.join(', ')+' ',row);
    row.style.cssText='border-bottom:1px solid #324961;padding:7px 0';
    if(c.record){
      const locate=add('button','Locate',row);
      locate.style.cssText=style;
      locate.onclick=()=>highlight(['support','support-property'].includes(c.kind)
        ?base.supports.find(s=>s.componentId===c.id)?.hostCandidates?.[0]?.componentId||c.id:c.id);
    }
    if(c.kind==='support'){
      add('strong','Node '+c.node+' · '+c.before+' gap '+c.oldGap+' → '+(c.side?c.side+' ±'+c.axis:'+Y rest')+' gap '+c.gap+' mm · μ '+c.friction+(c.retainedAxes?' · retained '+c.retainedAxes.join(' and '):''),row);
      const select=add('select','',row);
      select.style.cssText=style;
      select.setAttribute('aria-label',(c.side||'Rest')+' at '+c.node);
      select.add(new Option(c.side?'Apply '+c.side+' gap':'Apply rest edit','apply'));
      select.add(new Option('Retain native restraint','retain'));
      selections.push([c.decision||c.id,select]);continue;
    }
    if(c.kind==='move'){if(c.bends?.length)add('strong','Review adjacent bends '+c.bends.join(', ')+' · ',row);add('strong','Station '+c.node+' · Δ XYZ '+c.delta.join(', ')+' mm',row);continue;}
    if(c.kind==='merge'){add('strong','Rejoin split at '+c.newNode+' using verified parent',row);continue;}
    if(c.kind==='split'){
      const lengths=[c.offset,c.offset*(1-c.ratio)/c.ratio];
      add('strong','Child spans ≈ '+lengths.map(n=>n.toFixed(3)).join(' + ')+' mm. ',row);
      if(Math.min(...lengths)<=6)add('strong','Short span may combine during standalone regeneration. ',row);
      add('strong','New CII node ',row);
      nodeInput=add('input','',row);nodeInput.type='number';nodeInput.min=1;nodeInput.value=c.newNode;
      nodeInput.setAttribute('aria-label','New CII node');continue;
    }
    if(c.kind==='wall'){add('strong',c.before+' → '+c.value+' mm',row);continue;}
    if(c.kind==='process'||c.kind==='support-property')continue;
    if(report.unsupported.length)continue;
    const select=add('select','',row);
    select.style.cssText=style;
    select.add(new Option('Review separately','pending'));
    select.add(new Option('Recover original','recover'));
    if(c.removable)select.add(new Option('Keep deleted · check connectivity','remove'));
    select.value=options.recoverMissing?'recover':'pending';
    selections.push([c.id,select]);
  }
  for(const u of report.unsupported.slice(0,30))add('p',(u.id||'')+' '+u.reason);
  if(report.unsupported.length)add('p','Unsupported changes hold native export. Download the audit or original revision; no geometry fallback.');
  const all=add('button','Recover all missing');
  all.style.cssText=style;
  all.hidden=!selections.some(([,s])=>s.querySelector('[value=recover]'));
  all.onclick=()=>selections.forEach(([,s])=>{if(s.querySelector('[value=recover]'))s.value='recover';});
  const actions=[['Export audit only','audit'],['Download original revision','original'],
    [report.unsupported.length?'Download blocked audit':'Apply and export','apply']];
  for(const [label,action] of actions){
    const button=add('button',label);
    button.style.cssText='margin:6px;padding:9px;background:#146ab3;color:white;border:0;border-radius:6px;cursor:pointer';
    button.onclick=()=>dialog.close(action);
  }
  const apply=dialog.lastElementChild;
  function update(){
    const pending=selections.some(([,s])=>s.value==='pending');
    if(!report.unsupported.length)apply.textContent=pending?'Download unresolved audit':'Apply and export';
  }
  all.addEventListener('click',update);
  dialog.onchange=update;
  update();
  document.body.append(dialog);
  dialog.showModal();
  const action=await new Promise(resolve=>dialog.onclose=()=>resolve(dialog.returnValue||'audit'));
  dialog.remove();
  return {action,joinNode:join?.value,newNode:nodeInput?.value,...Object.fromEntries(selections.map(([id,s])=>[id,s.value]))};
}
