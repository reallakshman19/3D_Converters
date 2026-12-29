import {drawingFit,drawingSourceReconciliation} from './drawing-applicability.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const positive=v=>finite(v)&&v>0;
const text=v=>typeof v==='string'&&v.trim().length>0;
const isPublishedStandard=s=>s?.kind==='public standard'&&/^https:\/\//.test(s.url??'');
const arrays=['drawing','historical','legacy','schedule','historicalStructural','structuralErrors','classificationConflicts'];
function sourceRecord(row,kind,index){return {...row,id:row.id??`r01:${kind}:${index+1}`,sourceId:row.sourceId??null,revision:row.revision??null,locator:row.locator??null};}
function normalizeSource(data){
 if(!data||!['drawing','historical','legacy'].every(k=>Array.isArray(data[k])))throw Error('Drawing, historical and legacy arrays are required.');
 const legacySchema='CL-A1.source.legacy-r01',legacy=!data.schema||data.schema===legacySchema;
 if(!legacy&&data.schema!=='CL-A1.source.v1')throw Error('Unrecognized source library schema.');
 if(legacy&&(data.sources?.length||data.historicalBasis||data.schedule?.length||arrays.some(k=>(data[k]??[]).some(r=>r.sourceId||r.revision||r.locator||r.id&&!String(r.id).startsWith('r01:')))))throw Error('Source library with authoritative records requires explicit v1 schema; legacy R01 migration cannot grant authority.');
 const normalized={...data,schema:legacy?legacySchema:data.schema};for(const key of arrays)normalized[key]=(data[key]??[]).map((r,i)=>sourceRecord(r,key,i));
 normalized.sources=data.sources??[];
 const records=arrays.flatMap(k=>normalized[k]);
 if(records.some(r=>!text(r.id))||new Set(records.map(r=>r.id)).size!==records.length)throw Error('Source record IDs must be distinct. Nominal sizes may repeat.');
 if(normalized.drawing.some(r=>!positive(r.nps)||!positive(r.width)||!positive(r.thickness))||normalized.historical.some(r=>!positive(r.nps)||!positive(r.od)))throw Error('Invalid source drawing dimensions or historical OD.');
 if(normalized.schedule.some(r=>!positive(r.od)||!positive(r.dn)||!positive(r.nps)||!text(r.series)))throw Error('Invalid source OD schedule record.');
 if(!legacy){
  const sources=normalized.sources;
  // A published standard is identified by its title and a public page; every file source still needs its SHA-256.
  if(!Array.isArray(sources)||sources.some(s=>!text(s.id)||!text(s.revision)||!text(s.fileName)||!isPublishedStandard(s)&&(s.kind==='public standard'||!/^[a-f0-9]{64}$/i.test(s.sha256)))||new Set(sources.map(s=>s.id)).size!==sources.length)throw Error('Explicit source identities, revision and SHA-256 required for v1 library.');
  if(records.some(r=>!text(r.locator)||!sources.some(s=>s.id===r.sourceId&&s.revision===r.revision)))throw Error('Record source/revision/locator is unresolved.');
  // The built-in catalogue has no historical records; a private file that has them must carry its formula basis.
  if((normalized.historical.length||data.historicalBasis)&&(!positive(data.historicalBasis?.nutFactor)||!positive(data.historicalBasis?.stressCriterion)||!sources.some(s=>s.id===data.historicalBasis?.sourceId)))throw Error('Historical formula basis must be explicit in the source library.');
 }
 return normalized;
}
function sourceReceipt(data,row){
 const s=data?.sources?.find(v=>v.id===row.sourceId);
 return {id:row.id??null,sourceId:row.sourceId??null,revision:row.revision??null,locator:row.locator??null,sha256:s?.sha256??null,sourceFile:s?.fileName??null};
}
// The original worksheet formula selects a column of the Pipe Sch table.
function lookupLineage(data,row,lookup){
 const od=row.cells?.['11'],dn=row.cells?.['10'];
 const match=/^VLOOKUP\(([A-Z]+)10,'Pipe Sch'!\$A\$10:\$([CD])\$50,([34]),0\)$/i.exec(od?.formula??'');
 if(!match||match[1]!==row.column||od.cell!==row.column+'11'||dn?.cell!==row.column+'10'||dn.value!==row.dn||od.value!==row.od||Number(match[3])!==row.lookupColumn)return false;
 const [column,series]=match[3]==='4'?['D','cuni-90-10']:['C','metallic-b36'];
 if(column>match[2]||lookup.series!==series||row.lookupSeries!==series)return false;
 const locator=/^Pipe Sch!([CD])(\d+)$/.exec(lookup.locator??'');
 if(!locator||locator[1]!==column||Number(locator[2])<10||Number(locator[2])>50||lookup.id!==lookup.sourceId+':Pipe Sch:'+column+locator[2])return false;
 return !data.schedule.some(v=>{const p=/^Pipe Sch!([CD])(\d+)$/.exec(v.locator??'');return v.sourceId===lookup.sourceId&&v.revision===lookup.revision&&v.dn===row.dn&&p&&p[1]===column&&Number(p[2])>=10&&Number(p[2])<Number(locator[2]);});
}
function historicalIdentity(data,row){
 const schedule=data.schedule??[],lookup=schedule.find(s=>s.id===row.lookupScheduleId),seriesRows=schedule.filter(s=>s.dn===row.dn);
 const linked=lookup&&text(row.lookupSeries)&&lookup.series===row.lookupSeries&&lookup.sourceId===row.sourceId&&lookup.revision===row.revision&&lookup.dn===row.dn&&lookup.od===row.od&&data.schema==='CL-A1.source.v1'&&lookupLineage(data,row,lookup)?lookup:null;
 const flags=[];
 if(!linked)flags.push('Original OD lookup not verified; no authoritative schedule association.');
 if(linked&&linked.nps!==row.nps)flags.push('Nominal heading differs from schedule designation.');
 if(linked&&seriesRows.some(s=>s.series==='metallic-b36'&&s.od!==row.od))flags.push('Historical OD differs from metallic schedule OD.');
 if(linked)flags.push('Worksheet lookup series is not proof of installed pipe material.');
 return {lookup:linked??null,options:seriesRows,flags};
}
// Canonical full-record snapshot detects stale selected data; not authentication of original file bytes.
function canonical(value){if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';return JSON.stringify(value)??'null';}
function applyDrawingGeometry(band,row,library=null,arrangement=null){
 if(!row||!positive(row.width)||!positive(row.thickness))throw Error('Choose a valid drawing record.');
 return {...band,geometry:{...band.geometry,width:row.width,bandThickness:row.thickness},drawingReference:{...sourceReceipt(library,row),recordSnapshot:canonical(row),nps:row.nps,arrangement:arrangement||null,source:row.source??null,appliedWidth:row.width,appliedThickness:row.thickness,nominalBolt:row.bolt??null,nominalTorque:row.torque??null,torqueBasis:row.torqueBasis??'drawing-basis-unverified',inferredBoltsPerBand:row.boltsPerBand??null,shoeDimensions:{C:row.C??null,D:row.D??null,E:row.E??null,F:row.F??null},note:'Only width and thickness applied; actual shoe geometry, fastener count and installation torque not inferred.'}};
}
function applyScheduleGeometry(band,row,library=null){
 if(!row||!positive(row.od)||!text(row.series))throw Error('Choose the applicable OD series record.');
 return {...band,geometry:{...band.geometry,radius:row.od/2},odReference:{...sourceReceipt(library,row),recordSnapshot:canonical(row),od:row.od,nps:row.nps,dn:row.dn,series:row.series,note:'Explicit user-selected source OD; actual pipe specification and wall remain user inputs.'}};
}
function referenceMatches(library,ref,key){
 const row=library[key]?.find(r=>r.id===ref.id);if(!row)return false;const r=sourceReceipt(library,row);
 if(['sourceId','revision','locator','sha256'].some(k=>r[k]!==ref[k])||!ref.recordSnapshot||ref.recordSnapshot!==canonical(row))return false;
 if(key==='drawing')return row.nps===ref.nps&&row.width===ref.appliedWidth&&row.thickness===ref.appliedThickness&&(row.bolt??null)===ref.nominalBolt&&(row.torque??null)===ref.nominalTorque&&(row.torqueBasis??'drawing-basis-unverified')===ref.torqueBasis&&(row.boltsPerBand??null)===ref.inferredBoltsPerBand&&['C','D','E','F'].every(k=>(row[k]??null)===ref.shoeDimensions?.[k])&&(!Array.isArray(row.arrangements)||row.arrangements.includes(ref.arrangement));
 return row.od===ref.od&&row.series===ref.series&&row.nps===ref.nps&&row.dn===ref.dn;
}
function auditBandSource(band,library=null){
 const d=band.drawingReference,o=band.odReference,g=band.geometry??{},warnings=[];
 if(d){
  if(!library)warnings.push('Applied drawing source library unavailable; retained actual values used without source verification.');
  if(library&&!referenceMatches(library,d,'drawing'))warnings.push('Applied drawing reference is absent or changed in the loaded library; retained actual values used.');
  if(!d.sha256||!d.revision||!d.locator)warnings.push('Drawing provenance incomplete.');
  if(!d.arrangement)warnings.push('Normal/sloped arrangement not specified.');
  if(finite(d.appliedWidth)&&d.appliedWidth!==g.width||finite(d.appliedThickness)&&d.appliedThickness!==g.bandThickness)warnings.push('Actual band dimensions differ from selected source; manual values used.');
  if(!o)warnings.push('Actual pipe OD series not linked; entered geometry used.');
 }
 if(o){
  if(!library)warnings.push('Applied OD source library unavailable; retained actual values used without source verification.');
  if(library&&!referenceMatches(library,o,'schedule'))warnings.push('Applied OD reference is absent or changed in the loaded library; retained actual values used.');
  // A published standard has a title and a public page instead of a file SHA-256 (same rule as normalizeSource).
  const published=!!library?.sources?.some(s=>s.id===o.sourceId&&s.revision===o.revision&&isPublishedStandard(s));
  if(!o.sha256&&!published||!o.revision||!o.locator)warnings.push('OD schedule provenance incomplete.');
  if(!finite(g.radius)||Math.abs(2*g.radius-o.od)>1e-8)warnings.push('Actual pipe OD differs from selected source; manual radius used.');
  if(d&&d.nps!==o.nps)warnings.push('Drawing designation and selected OD schedule designation differ; not equivalent.');
 }
 return {drawing:d??null,od:o??null,actualOd:finite(g.radius)?2*g.radius:null,actualWidth:g.width??null,actualThickness:g.bandThickness??null,warnings};
}
function auditCaseSource(c){
 const warnings=[],app=c.sourceLibrary?.applicability,source=c.source??{};
 if(c.sourceLibrary?.schema==='CL-A1.source.legacy-r01')warnings.push('Legacy R01 source migrated for historical screening only; original provenance unverified.');
 if(app){
  if(finite(source.designTemperatureC)&&source.designTemperatureC>400)warnings.push('Entered design temperature exceeds the CL-A1 Rev 02 drawing overall 400 °C scope; conditional calculation proceeds.');
  if(['SS','DSS'].includes(source.pipeMaterial)&&(source.foilMaterial!=='SS'||!finite(source.foilThicknessMm)||source.foilThicknessMm<.6||source.foilThicknessMm>.8||source.foilProjectionLeftMm!==5||source.foilProjectionRightMm!==5))warnings.push('SS/DSS drawing note 4 requires 0.6–0.8 mm stainless foil projecting 5 mm on each side; actual interface absent or discrepant. Conditional calculation proceeds.');
  if(!source.pipeMaterial||!finite(source.designTemperatureC)||!source.interface)warnings.push('Actual material, design temperature or interface is unspecified; source applicability unresolved.');
  for(const r of app.temperatureRestrictions??[])if(source.pipeMaterial===r.material&&finite(source.designTemperatureC)&&source.designTemperatureC>r.maxC)warnings.push('Entered design temperature exceeds the selected drawing reference restriction for '+r.material+'; conditional calculation proceeds.');
  warnings.push('Drawing reference material/foil restrictions and shoe geometry are not constitutive material or friction calibration.');
 }
 const bands=(c.bands??[]).map(b=>{const q=auditBandSource(b,c.sourceLibrary??null),row=c.sourceLibrary?.drawing?.find(r=>r.id===b.drawingReference?.id);const fit=drawingFit(b,row,app,source,!!row&&referenceMatches(c.sourceLibrary,b.drawingReference,'drawing'));if(fit)q.drawingFit=fit;return q;});
 for(const b of bands)if(b.od&&((source.pipeMaterial==='CuNi'&&b.od.series==='metallic-b36')||(['CS','LTCS','SS','DSS'].includes(source.pipeMaterial)&&b.od.series==='cuni-90-10')))b.warnings.push('Selected OD series differs from entered pipe material family; verify actual OD.');
 return {bands,warnings,...(c.sourceLibrary?.geometryAudit?{geometryReconciliation:drawingSourceReconciliation(c.sourceLibrary,historicalIdentity)}:{}),actualMaterial:source.pipeMaterial??null,actualTemperatureC:source.designTemperatureC??null,actualInterface:source.interface??null};
}
export {normalizeSource,sourceReceipt,historicalIdentity,applyDrawingGeometry,applyScheduleGeometry,auditBandSource,auditCaseSource};
