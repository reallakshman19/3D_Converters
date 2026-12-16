import {selectModernRecord} from './modern-structural-audit.mjs';
import {sourceReceipt} from './source-authority.mjs';
const finite=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>finite(v)&&v>0;
const keys=['Fx','Fy','Fz','Mx','My','Mz'];
function selectedDrawing(b,db){const ref=b?.drawingReference,row=db?.drawing?.find(r=>r.id===ref?.id);if(!row||row.nps!==b?.linkedInputs?.nps)return null;const receipt=sourceReceipt(db,row);return receipt.sha256&&receipt.sha256===ref.sha256?row:null;}
export function installationTrial(b,db){
 const d=selectedDrawing(b,db),K=db?.historicalBasis?.nutFactor;
 // Original detail 2 has one hole per split up to 14 in, two at 16 in.
 // Above 16 in the caption is ambiguous; F identifies the two-hole pattern, still a trial.
 const count=d&&d.boltsPerBand===2&&d.nps<=14&&d.F==null?1:d&&d.boltsPerBand===4&&d.nps>=16&&positive(d.F)?2:null;
 const source=d?sourceReceipt(db,d):null,nutSource=db?.sources?.find(s=>s.id===db.historicalBasis?.sourceId);
 return {count,K:positive(K)&&nutSource?.sha256?K:null,prev:0,source,nutSource:nutSource?{id:nutSource.id,sha256:nutSource.sha256}:null,warning:count==null?'No source-supported split count trial for this size. Enter actual fastener count.':d.nps>16?'Two fasteners per split inferred from the two-hole pattern and spacing F; detail caption does not establish larger-size assembly. Verify actual count.':'Drawing hole pattern interpreted as '+count+' fastener(s) per split; verify actual assembly. Historical group count is not used as a split count.'};
}
export function sourceLoadTrial(state,db,mode){
 const zero={Fx:0,Fy:0,Fz:0,Mx:0,My:0,Mz:0};
 if(mode==='zero')return {loads:zero,offset:[0,0,0],source:null,note:'Explicit zero-load and origin trial; not a service design case.'};
 const bands=state.bands??[],nps=bands[0]?.linkedInputs?.nps;
 if(!db||!positive(nps)||!bands.length||bands.some(b=>b.linkedInputs?.nps!==nps))return {note:'Select a common nominal size for the assembly; no load trial is inferred for mixed or missing sizes.'};
 if(mode==='workbook'){
  const x=db.modernAudit,s=db.sources?.find(s=>s.id===x?.sourceId),r=selectModernRecord(db,nps),o=db.historicalStructural?.find(o=>o.id===r?.id);
  const L=r?.loadRow,v=k=>r?.cells?.[k]?.cell===k?r.cells[k].value:null;
  if(x?.schema!=='CL-A1.modern-audit.v1'||!s||s.sha256!==x.sourceSha256||!r||r.sourceSha256!==s.sha256||o?.sourceId!==s.id||o.nps!==nps||!Number.isInteger(L)||v('C'+L)!==nps)return {note:'No verified matching modern workbook load row. Select a drawing vertical-only trial or enter loads.'};
  const vals=['F','H','J'].map(k=>v(k+L)),height=v('K16');if(!vals.every(q=>finite(q)&&q>=0)||!positive(height))return {note:'Original workbook force magnitudes or lever unavailable. Enter loads.'};
  return {loads:{...zero,Fx:1000*vals[1],Fy:1000*vals[2],Fz:-1000*vals[0]},offset:[0,0,height],source:{...sourceReceipt(db,o),cells:['F'+L,'H'+L,'J'+L,'K16']},note:'Workbook Final actual-load magnitudes (not factored): longitudinal +X, circumferential +Y, vertical −Z assumed for this trial. Applied moments zero; historical lever +Z is a trial reference height. Section moments transfer once. Verify actual signs, orientation, shoe height and loads.'};
 }
 if(mode==='drawing200'||mode==='drawing400'){
  const d=selectedDrawing(bands[0],db),v=d?.[mode==='drawing200'?'v200':'v400'];if(!d||!finite(v)||v<0)return {note:'Drawing vertical reference unavailable for selected size.'};
  return {loads:{...zero,Fz:-1000*v},offset:[0,0,0],source:sourceReceipt(db,d),note:`Drawing vertical reference at ${mode==='drawing200'?200:400}°C, used only as a downward vertical-only trial at the reference origin; not actual demand, combined capacity or interpolation.`};
 }
 return {note:'Enter actual signed loads and offset, or choose an explicitly labelled trial.'};
}
function get(state,k){return k.startsWith('offset.')?state.offset[Number(k.slice(7))]:state.loads[k]}
function put(state,k,v){if(k.startsWith('offset.'))state.offset[Number(k.slice(7))]=v;else state.loads[k]=v;}
const paths=[...keys,'offset.0','offset.1','offset.2'];
export function refreshLoadTrial(state,db,mode,reset=false){
 const l=state.serviceLoadTrial;if(mode==='manual'||!mode){if(l){delete state.serviceLoadTrial;}return sourceLoadTrial(state,db,'manual');}
 const t=sourceLoadTrial(state,db,mode);const previous=l?.expected??{},manual=reset?{}:{...l?.manual};
 for(const k of paths){const cur=get(state,k);if(!reset&&((Object.hasOwn(previous,k)&&!Object.is(cur??null,previous[k]??null))||(!Object.hasOwn(previous,k)&&cur!=null)))manual[k]=true;}
 const expected={};for(const k of paths){if(manual[k])continue;const v=t.loads?(k.startsWith('offset.')?t.offset[Number(k.slice(7))]:t.loads[k]):null;put(state,k,v);expected[k]=v;}
 state.serviceLoadTrial={mode,expected,manual,source:t.source??null,note:t.note};return t;
}
export function markLoadManual(state,k){if(state.serviceLoadTrial)state.serviceLoadTrial.manual[k]=true;}
