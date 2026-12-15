const finite=v=>typeof v==='number'&&Number.isFinite(v);
const positive=v=>finite(v)&&v>0;
const text=v=>typeof v==='string'&&v.trim().length>0;
const arrays=['drawing','historical','legacy','schedule','historicalStructural','structuralErrors','classificationConflicts'];
function sourceRecord(row,kind,index){return {...row,id:row.id??`r01:${kind}:${index+1}`,sourceId:row.sourceId??null,revision:row.revision??null,locator:row.locator??null};}
function normalizeSource(data){
 if(!data||!['drawing','historical','legacy'].every(k=>Array.isArray(data[k])))throw Error('Drawing, historical and legacy arrays are required.');
 if(data.schema&&data.schema!=='CL-A1.source.v1')throw Error('Unrecognized source library schema.');
 const normalized={...data};for(const key of arrays)normalized[key]=(data[key]??[]).map((r,i)=>sourceRecord(r,key,i));
 normalized.sources=data.sources??[];
 const records=arrays.flatMap(k=>normalized[k]);
 if(records.some(r=>!text(r.id))||new Set(records.map(r=>r.id)).size!==records.length)throw Error('Source record IDs must be distinct. Nominal sizes may repeat.');
 if(normalized.drawing.some(r=>!positive(r.nps)||!positive(r.width)||!positive(r.thickness))||normalized.historical.some(r=>!positive(r.nps)||!positive(r.od)))throw Error('Invalid source drawing dimensions or historical OD.');
 if(normalized.schedule.some(r=>!positive(r.od)||!positive(r.dn)||!positive(r.nps)||!text(r.series)))throw Error('Invalid source OD schedule record.');
 if(data.schema){
  const sources=normalized.sources;
  if(!Array.isArray(sources)||sources.some(s=>!text(s.id)||!text(s.revision)||!text(s.fileName)||!/^[a-f0-9]{64}$/i.test(s.sha256))||new Set(sources.map(s=>s.id)).size!==sources.length)throw Error('Explicit source identities, revision and SHA-256 required for v1 library.');
  if(records.some(r=>!text(r.locator)||!sources.some(s=>s.id===r.sourceId&&s.revision===r.revision)))throw Error('Record source/revision/locator is unresolved.');
  if(!positive(data.historicalBasis?.nutFactor)||!positive(data.historicalBasis?.stressCriterion)||!sources.some(s=>s.id===data.historicalBasis?.sourceId))throw Error('Historical formula basis must be explicit in the source library.');
 }
 return normalized;
}
function sourceReceipt(data,row){
 const s=data?.sources?.find(v=>v.id===row.sourceId);
 return {id:row.id??null,sourceId:row.sourceId??null,revision:row.revision??null,locator:row.locator??null,sha256:s?.sha256??null,sourceFile:s?.fileName??null};
}
function historicalIdentity(data,row){
 const schedule=data.schedule??[],lookup=schedule.find(s=>s.id===row.lookupScheduleId),seriesRows=schedule.filter(s=>s.dn===row.dn);
 const linked=lookup&&text(row.lookupSeries)&&lookup.series===row.lookupSeries&&lookup.sourceId===row.sourceId&&lookup.revision===row.revision&&lookup.dn===row.dn&&lookup.od===row.od?lookup:null;
 const flags=[];
 if(!linked)flags.push('Original OD lookup not verified; no authoritative schedule association.');
 if(linked&&linked.nps!==row.nps)flags.push('Nominal heading differs from schedule designation.');
 if(linked&&seriesRows.some(s=>s.series==='metallic-b36'&&s.od!==row.od))flags.push('Historical OD differs from metallic schedule OD.');
 if(linked)flags.push('Worksheet lookup series is not proof of installed pipe material.');
 return {lookup:linked??null,options:seriesRows,flags};
}
function applyDrawingGeometry(band,row,library=null,arrangement=null){
 if(!row||!positive(row.width)||!positive(row.thickness))throw Error('Choose a valid drawing record.');
 return {...band,geometry:{...band.geometry,width:row.width,bandThickness:row.thickness},drawingReference:{...sourceReceipt(library,row),nps:row.nps,arrangement:arrangement||null,source:row.source??null,appliedWidth:row.width,appliedThickness:row.thickness,nominalBolt:row.bolt??null,nominalTorque:row.torque??null,torqueBasis:row.torqueBasis??'drawing-basis-unverified',inferredBoltsPerBand:row.boltsPerBand??null,shoeDimensions:{C:row.C??null,D:row.D??null,E:row.E??null,F:row.F??null},note:'Only width and thickness applied; actual shoe geometry, fastener count and installation torque not inferred.'}};
}
function applyScheduleGeometry(band,row,library=null){
 if(!row||!positive(row.od)||!text(row.series))throw Error('Choose the applicable OD series record.');
 return {...band,geometry:{...band.geometry,radius:row.od/2},odReference:{...sourceReceipt(library,row),od:row.od,nps:row.nps,dn:row.dn,series:row.series,note:'Explicit user-selected source OD; actual pipe specification and wall remain user inputs.'}};
}
function referenceMatches(library,ref,key){
 const row=library[key]?.find(r=>r.id===ref.id);if(!row)return false;const r=sourceReceipt(library,row);
 if(['sourceId','revision','locator','sha256'].some(k=>r[k]!==ref[k]))return false;
 return key==='drawing'?row.nps===ref.nps&&row.width===ref.appliedWidth&&row.thickness===ref.appliedThickness:row.od===ref.od&&row.series===ref.series&&row.nps===ref.nps;
}
function auditBandSource(band,library=null){
 const d=band.drawingReference,o=band.odReference,g=band.geometry??{},warnings=[];
 if(d){
  if(library&&!referenceMatches(library,d,'drawing'))warnings.push('Applied drawing reference is absent or changed in the loaded library; retained actual values used.');
  if(!d.sha256||!d.revision||!d.locator)warnings.push('Drawing provenance incomplete.');
  if(!d.arrangement)warnings.push('Normal/sloped arrangement not specified.');
  if(finite(d.appliedWidth)&&d.appliedWidth!==g.width||finite(d.appliedThickness)&&d.appliedThickness!==g.bandThickness)warnings.push('Actual band dimensions differ from selected source; manual values used.');
  if(!o)warnings.push('Actual pipe OD series not linked; entered geometry used.');
 }
 if(o){
  if(library&&!referenceMatches(library,o,'schedule'))warnings.push('Applied OD reference is absent or changed in the loaded library; retained actual values used.');
  if(!o.sha256||!o.revision||!o.locator)warnings.push('OD schedule provenance incomplete.');
  if(!finite(g.radius)||Math.abs(2*g.radius-o.od)>1e-8)warnings.push('Actual pipe OD differs from selected source; manual radius used.');
  if(d&&d.nps!==o.nps)warnings.push('Drawing designation and selected OD schedule designation differ; not equivalent.');
 }
 return {drawing:d??null,od:o??null,actualOd:finite(g.radius)?2*g.radius:null,actualWidth:g.width??null,actualThickness:g.bandThickness??null,warnings};
}
function auditCaseSource(c){
 const warnings=[],app=c.sourceLibrary?.applicability,source=c.source??{};
 if(app){
  if(!source.pipeMaterial||!finite(source.designTemperatureC)||!source.interface)warnings.push('Actual material, design temperature or interface is unspecified; source applicability unresolved.');
  for(const r of app.temperatureRestrictions??[])if(source.pipeMaterial===r.material&&finite(source.designTemperatureC)&&source.designTemperatureC>r.maxC)warnings.push('Entered design temperature exceeds the selected drawing reference restriction for '+r.material+'; conditional calculation proceeds.');
  warnings.push('Drawing reference material/foil restrictions and shoe geometry are not constitutive material or friction calibration.');
 }
 const bands=(c.bands??[]).map(b=>auditBandSource(b,c.sourceLibrary??null));
 for(const b of bands)if(b.od&&((source.pipeMaterial==='CuNi'&&b.od.series==='metallic-b36')||(['CS','LTCS','SS','DSS'].includes(source.pipeMaterial)&&b.od.series==='cuni-90-10')))b.warnings.push('Selected OD series differs from entered pipe material family; verify actual OD.');
 return {bands,warnings,actualMaterial:source.pipeMaterial??null,actualTemperatureC:source.designTemperatureC??null,actualInterface:source.interface??null};
}
export {normalizeSource,sourceReceipt,historicalIdentity,applyDrawingGeometry,applyScheduleGeometry,auditBandSource,auditCaseSource};
