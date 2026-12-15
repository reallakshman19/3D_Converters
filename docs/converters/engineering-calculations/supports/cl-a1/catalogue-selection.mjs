import {applyDrawingGeometry,applyScheduleGeometry,historicalIdentity} from './source-authority.mjs';
import {torqueReference} from './source-data.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function catalogueOptions(db,nps){
 return {sizes:[...new Set([...db.drawing,...db.schedule].map(r=>r.nps))].sort((a,b)=>a-b),drawings:db.drawing.filter(r=>r.nps===nps),od:db.schedule.filter(r=>r.nps===nps),profiles:db.historical.flatMap(r=>{const h=historicalIdentity(db,r);return h.lookup?.nps===nps?[{record:r,lookup:h.lookup,flags:h.flags}]:[]})};
}
export function applyCatalogueGeometry(band,db,selection){
 const d=db.drawing.find(r=>r.id===selection.drawingId),o=db.schedule.find(r=>r.id===selection.scheduleId);
 if(!d&&!o)throw Error('Select a drawing or actual OD record.');
 if(d&&d.nps!==selection.nps||o&&o.nps!==selection.nps)throw Error('Catalogue records must match selected nominal size; actual geometry remains unchanged.');
 if(d&&selection.arrangement&&!(d.arrangements??[]).includes(selection.arrangement))throw Error('Selected drawing does not list this arrangement.');
 let next=band;if(d)next=applyDrawingGeometry(next,d,db,selection.arrangement);if(o)next=applyScheduleGeometry(next,o,db);
 return next;
}
export function applyCatalogueFit(band,db,drawingId){
 const d=db.drawing.find(r=>r.id===drawingId);if(!d||band.drawingReference?.id!==d.id)throw Error('Apply the selected drawing geometry first, then explicitly adopt its nominal hardware dimensions.');
 const fit={...band.actualFit};for(const [key,k] of [['holeDiameter','hole'],['boltDiameter','bolt'],['boltLength','length']])if(finite(d[k]))fit[key]=d[k];
 return {...band,actualFit:fit};
}
export function applyPressureTrial(band,db,id){
 const h=db.historical.find(r=>r.id===id),identity=h&&historicalIdentity(db,h);
 if(!h||!identity.lookup||torqueReference(h,db.historicalBasis).status!=='HISTORICAL_REFERENCE'||![h.mu,h.pmin,h.pmax,h.pinstall].every(v=>finite(v)&&v>=0)||h.pmin>h.pmax)throw Error('Choose a valid historical pressure profile with verified OD lookup.');
 return {...band,mu:h.mu,empirical:{...band.empirical,pmin:h.pmin,pmax:h.pmax,pinstall:h.pinstall,referenceId:h.id},empiricalReferenceId:h.id};
}
export function renderCatalogue(host,band,db,ui){
 const {el,grid,warning,replaceBand,stale,render}=ui,p=el('section');p.className='catalogue-card';p.append(el('h3','Catalogue prefill'));host.append(p);
 p.append(el('p','Choose a nominal size and actual OD series. Adopt source dimensions explicitly; all design inputs remain editable.'));
 const g=grid(p),status=el('p'),preview=el('div');preview.className='catalogue-preview';const s={nps:band.drawingReference?.nps??band.odReference?.nps??null,drawingId:band.drawingReference?.id??'',scheduleId:band.odReference?.id??'',arrangement:band.drawingReference?.arrangement??'',profile:band.empirical?.referenceId??''};
 const select=(label,fn)=>{const l=el('label',label),i=el('select');i.setAttribute('aria-label',label);i.onchange=()=>fn(i.value);l.append(i);g.append(l);return i};
 const options=(i,rows,val,placeholder)=>{i.replaceChildren();for(const [v,t] of [['',placeholder],...rows]){const o=el('option',t);o.value=v;i.append(o)}i.value=val??''};
 const size=select('Catalogue nominal pipe size',v=>{s.nps=v?Number(v):null;s.drawingId='';s.scheduleId='';s.arrangement='';s.profile='';refresh()});
 const drawing=select('Catalogue drawing record',v=>{s.drawingId=v;refresh()});const od=select('Catalogue actual OD record',v=>{s.scheduleId=v;refresh()});const arrangement=select('Catalogue line arrangement',v=>{s.arrangement=v;refresh()});const profile=select('Catalogue historical pressure trial',v=>{s.profile=v;refresh()});
 p.append(preview,status);const bar=el('div');bar.className='bar';p.append(bar);
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=()=>{try{replaceBand(fn());stale();render()}catch(e){warning(p,e.message)}};bar.append(b);return b};
 const apply=button('Apply catalogue geometry',()=>applyCatalogueGeometry(band,db,s));apply.className='primary';
 const fit=button('Adopt nominal hardware dimensions',()=>applyCatalogueFit(band,db,s.drawingId));
 const trial=button('Apply historical pressure trial only',()=>applyPressureTrial(band,db,s.profile));
 function refresh(){
  const a=catalogueOptions(db,s.nps);options(size,a.sizes.map(v=>[v,'NPS '+v]),s.nps,'Select NPS');
  if(a.drawings.length===1&&!s.drawingId)s.drawingId=a.drawings[0].id;
  options(drawing,a.drawings.map(r=>[r.id,`Rev ${r.revision} · ${r.width} × ${r.thickness} mm`]),s.drawingId,'No drawing selected');
  options(od,a.od.map(r=>[r.id,`${r.series==='metallic-b36'?'Metallic B36':r.series==='cuni-90-10'?'CuNi 90/10':r.series} · OD ${r.od} mm · ${r.locator}`]),s.scheduleId,'Select actual OD series');
  const d=a.drawings.find(r=>r.id===s.drawingId),o=a.od.find(r=>r.id===s.scheduleId);options(arrangement,(d?.arrangements??[]).map(v=>[v,v]),s.arrangement,'Unspecified');
  options(profile,a.profiles.map(({record:r,lookup})=>[r.id,`Historical NPS ${r.nps} · ${lookup.series} OD ${r.od} · μ ${r.mu}`]),s.profile,'No pressure trial selected');
  const h=a.profiles.find(v=>v.record.id===s.profile)?.record;
  preview.replaceChildren();for(const [name,value] of [['Actual OD to adopt',o?o.od+' mm':'Not selected'],['Band width × thickness',d?`${d.width} × ${d.thickness} mm`:'No drawing'],['Drawing hardware (reference)',d?`M${d.bolt} × ${d.length} mm; hole ${d.hole} mm`:'Unknown'],['Drawing torque (reference only)',d?`${d.torque} N·m`:'Unknown'],['Historical pressure trial',h?`${h.pmin}–${h.pmax} MPa; installation ${h.pinstall} MPa; μ ${h.mu}`:'Not selected']]){const q=el('div');q.append(el('small',name),el('strong',value));preview.append(q)}
  status.textContent=h?'Trial source '+h.locator+'. '+(band.odReference?.id===h.lookupScheduleId&&band.geometry?.width===h.width&&band.geometry?.radius===h.od/2?'Current source geometry matches.':'Current geometry/series may differ; trial copies pressure and friction only, not geometry or torque.'):'Drawing hardware/torque are reference values. No actual bolt count, tightening setting, allowable stress, wall thickness or shoe topology is inferred.';
  apply.disabled=!d&&!o;fit.disabled=!d||band.drawingReference?.id!==d.id;trial.disabled=!h;
 }
 refresh();
}
