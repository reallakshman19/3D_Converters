import {applyDrawingGeometry,applyScheduleGeometry} from './source-authority.mjs';
import {sourceDiagnostics} from './source-data.mjs';
function group(host,el,title){const d=el('details');d.append(el('summary',title));host.append(d);return d;}
function rowLabel(r){return `NPS ${r.nps} · ${r.revision??'revision unknown'} · ${r.locator??r.id}`;}
function scheduleLabel(r){return `DN ${r.dn} / NPS ${r.nps} · ${r.series} · OD ${r.od} mm · ${r.locator}`;}
function renderSourceControls(host,band,library,ui){
 const {el,grid,field,replaceBand,stale,render,warning}=ui;
 const panel=group(host,el,'Source selection — actual geometry authority');panel.open=true;
 panel.append(el('p','Select source records explicitly. Nominal designation is only a search hint; drawing torque, hardware count, materials and stiffness are never applied automatically.'));
 const selected=band.sourceSelection??(band.sourceSelection={drawingId:band.drawingReference?.id??null,scheduleId:band.odReference?.id??null,arrangement:band.drawingReference?.arrangement??null});
 const g=grid(panel);
 field(g,selected,'drawingId','Drawing source record',[['','Select drawing record'],...library.drawing.map(r=>[r.id,rowLabel(r)])]);
 field(g,selected,'arrangement','Actual line arrangement',[['','Unspecified'],['normal-line','Normal line'],['sloped-line','Sloped line']]);
 field(g,selected,'scheduleId','Actual pipe OD series',[['','Select applicable OD record'],...library.schedule.map(r=>[r.id,scheduleLabel(r)])]);
 const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=()=>{try{replaceBand(fn());stale();render()}catch(e){warning(panel,e.message)}};panel.append(b)};
 btn('Apply selected drawing width and thickness',()=>applyDrawingGeometry(band,library.drawing.find(r=>r.id===selected.drawingId),library,selected.arrangement));
 btn('Use selected series OD as actual pipe radius',()=>applyScheduleGeometry(band,library.schedule.find(r=>r.id===selected.scheduleId),library));
 panel.append(el('p','Actual dimensions and installation values remain editable. Source discrepancies are warnings; calculation and export remain available.'));
}
function renderAppliedSource(host,band,ui){
 const {el,table}=ui,d=band.drawingReference,o=band.odReference;
 if(!d&&!o)return;
 const box=group(host,el,'Applied source provenance');
 if(d)table(box,[['Drawing identity',d.id],['Revision',d.revision],['Source locator',d.locator],['Original SHA-256',d.sha256],['Nominal designation',d.nps],['Arrangement',d.arrangement],['Applied width (mm)',d.appliedWidth],['Applied thickness (mm)',d.appliedThickness],['Drawing nominal bolt reference (mm)',d.nominalBolt],['Drawing torque reference (Nm; not applied)',d.nominalTorque],['Torque basis',d.torqueBasis],['Reference clamp dimensions C/D/E/F (not shoe section)',JSON.stringify(d.shoeDimensions??{})]]);
 if(o)table(box,[['OD record identity',o.id],['Source locator',o.locator],['Original SHA-256',o.sha256],['Series',o.series],['Selected OD (mm)',o.od]]);
}
function renderSourceReport(host,library,ui){
 const {el,table,warning}=ui;host.replaceChildren();if(!library)return;
 const d=sourceDiagnostics(library);table(host,Object.entries(d.counts));
 warning(host,'Source evidence only. All historical torques, stresses and capacities remain separate from actual design inputs. Invalid results are preserved, not replaced with zero.');
 const s=group(host,el,'Original source identities and applicability');
 for(const v of library.sources??[])table(s,[['Source',v.fileName],['Revision',v.revision],[v.url?'Published page':'SHA-256',v.url??v.sha256],['Evidence status',v.verification??v.kind]]);
 if(library.applicability){const a=library.applicability;table(s,[['Band reference material',a.bandMaterial],['Fastener reference',a.fastener],['Interface restriction',a.interface],['Marked temperature restrictions',JSON.stringify(a.temperatureRestrictions)],['Split inclination (reference only)',a.splitAngleDeg],['Clamp ID tolerance (mm)',JSON.stringify(a.clampIdToleranceMm??null)],['Minimum bend radius reference',a.minimumBendRadiusBasis],['Weld leg reference',a.weldLegBasis],['Geometry limitation',a.shoeGeometry],['Source status',a.status]]);}
 const drawings=group(host,el,'Drawing records and non-authoritative search candidates');
 for(const r of d.rows)drawings.append(el('p',rowLabel(r.drawing)+' · '+r.drawing.width+' × '+r.drawing.thickness+' mm · '+r.schedule.map(scheduleLabel).join('; ')+' · '+r.flags.join('; ')));
 const torques=group(host,el,'Historical torque and actual OD lookup reconciliation');
 if(!d.basis)torques.append(el('p','No historical torque records in this catalogue. Load your own R50 file to see them; it stays in this browser.'));
 else table(torques,[['Historical nut factor (source arithmetic only)',d.basis.nutFactor],['Historical criterion (MPa)',d.basis.stressCriterion],['Original formula',d.basis.formula],['Original OD lookup',d.basis.odLookup]]);
 for(const r of d.hist){const x=r.original,t=group(torques,el,`DN ${r.dn} · original NPS ${x.nps} · ${r.identity.flags.join(' ')}`);table(t,[['Original workbook OD (mm)',x.od],['Original lookup record',r.identity.lookup?scheduleLabel(r.identity.lookup):null],['Alternative source OD records',r.identity.options.map(scheduleLabel).join('; ')],['Group force (N)',r.force],['Group torque formula (Nm)',r.torque],['Historical rounded torque (Nm)',x.torqueRounded],['Equal-sharing individual equivalent (Nm)',r.equalShareTorque],['Historical rounded-torque stress (MPa)',r.roundedStress],['Historical criterion exceeded',r.status==='INVALID_SOURCE'?'Unknown':r.aboveHistoricalCriterion?'Yes':'No'],['Reference state',r.status],['Basis',r.torqueBasis],['Source locator',x.locator]]);}
 const structural=group(host,el,'Historical structural errors and legacy reconstruction');
 for(const r of d.structural)table(structural,[['Source row',r.locator],['Type',r.shoeType],['Status',r.status],['Original AQ / AR',Object.entries(r.results??{}).map(([k,v])=>`${k}: ${v.value??'missing'}`).join(' / ')]]);
 for(const c of library.classificationConflicts??[])warning(structural,'Unresolved classification '+c.locator+': '+JSON.stringify(c.original));
 const errors=group(structural,el,`${d.errors.length} retained original formula error cells`);table(errors,d.errors.map(v=>[v.cell??v.id,v.value??'Unknown error']));
 for(const r of d.legacy){const q=r.reference,t=group(structural,el,`DN ${r.dn} · ${q.status}`);table(t,[['Cached minimum (kN; unverified)',r.minimum],['Reconstructed historical minimum (kN)',q.minimum],['Reconstructed governing mode',q.governing?.join('/')],['Conditional same-point compression bound (MPa)',q.combinedStress],['Source comparisons',q.checks?`${q.checks.filter(v=>v.match).length}/${q.checks.length}`:'Not reconstructed']]);warning(t,q.warning);if(q.checks)table(t,q.checks.map(v=>[v.name,`${v.value} / original ${v.original} · ${v.match?'MATCH':'DIFFERENT'}`]));}
}
export {renderSourceControls,renderAppliedSource,renderSourceReport};
