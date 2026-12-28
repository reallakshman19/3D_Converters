/** Browser fixture: real source/index/Weight Workers, production UI and guards.
 * Only the synthetic fixture input resolver replaces four workbook uploads.
 */
import {digestCanonical} from '../contracts/gc-pw-v1/contract.mjs';
import * as panel from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-p4-verified-weight-panel.js';
import * as intake from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-lfj-o1-intake.js';
import * as state from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-state.js';
import {commitXml229SelectedAppliedWeight} from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml229-p4-applied-weight-owner-selection.mjs';
import {inspectXml229NativeOwnerPreflight} from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml229-native-owner-preflight.mjs';
import {renderStandaloneOutputRunPanel} from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-output-run.js';
import {bindActionEvents} from '../docs/tabs/xml-cii-2019-standalone/ui-adapted/xml-cii-adapted-events.js';
let ref,fixture;

async function resolveFixtureInputs(){
 const raw=ref.current,text=raw.sourceText;
 const source=intake.resolveXml229CurrentPreviewBlob(ref,raw.xml229StagedSourceReceipt);
 const receipt=source.receipt;
 return {xmlText:text,sourceId:raw.modeASourceId,masters:fixture.masters,
  config:fixture.config,overrides:fixture.config.overrides||{},
  selection:[{sourceId:raw.modeASourceId,selectionRef:'all'}],
  originalStagedBlob:source.blob,originalStagedSourceReceipt:receipt,
  requestId:'instrument-'+receipt.generationId,
  inputLease:await digestCanonical({text,receipt,config:fixture.config}),
  isCurrent:()=>source.isCurrent()&&ref.current.sourceText===text};
}

export function setupInstrumentSourcePage(input){
 fixture=input;
 document.body.innerHTML='<main id="scope"><div><label>JSON <input type="file" data-field="staged-json-file"></label></div><div id="models"></div><div id="native"></div></main>';
 ref={current:{...state.createXmlCiiAdaptedWorkflowState(),sourceKind:'xml',
  xmlProcessingMode:'single',sourceText:input.xml,sourceFile:new File([input.xml],'original.xml'),
  modeASourceId:'CONTROL-INSTRUMENT-14',activePhaseId:'run',
  supportConfigJson:JSON.stringify(input.config),masterContext:input.context,
  options:{...state.createDefaultWorkflowOptions(),useRestraintTypeBasedOnJson:false}}};
 window.__instrumentActiveRef=ref;
 intake.installLfjO1SourceIntake(document.querySelector('#scope'),ref);
}

async function selectKg(session,value){
 const rows=(await session.readPage({offset:0,limit:25,filter:'all',query:''})).rows;
 for(const row of rows)await commitXml229SelectedAppliedWeight({session,row,value,
  origin:'manual',isCurrent:()=>panel.getXml229CurrentWorkerHeldReview(ref)===session});
 return rows.length;
}

export async function prepareOriginalModelReview(){
 const session=await panel.openXml229P4VerifiedSession(ref,{resolveInputs:resolveFixtureInputs});
 const before=await session.readCompletion();
 let backupRejected=false;
 if(fixture.previousBackup){
  try{await session.restoreReviewBackup({backup:fixture.previousBackup});}catch{backupRejected=true;}
 }
 const count=await selectKg(session,fixture.previousBackup?1.25:17);
 const backup=await session.exportReviewBackup();
 const packet=await session.readNativeFinalPacket();
 const report=inspectXml229NativeOwnerPreflight(packet);
 const promotions=packet.finalizedGeometry.rigidEdgePromotions;
 return {count,promotions,backup,backupRejected,priorFinal:before.counts.final,blocked:report.unsupportedOwners.length,sourceSha:report.sourceXmlSha256,
  generation:session.receipt.sourceGenerationId,basis:session.receipt.basisId};
}

// A real 1->2 instrument span now receives an automatic physical owner.
// Exercise a new source generation with the explicit endpoint classification too.
export async function activateExplicitInstrumentSource(){
 const source=ref.current.sourceText;
 const xml=new DOMParser().parseFromString(source,'application/xml');
 const endpoints=[...xml.querySelectorAll('Node')].filter(n=>n.querySelector('Endpoint')?.textContent==='2');
 for(const node of endpoints){
  const rigid=xml.createElement('Rigid');rigid.textContent='2';node.appendChild(rigid);
 }
 return {xml:new XMLSerializer().serializeToString(xml),count:endpoints.length};
}

export function renderInstrumentNativeRun(){
 const host=document.querySelector('#native');
 const paint=()=>{renderStandaloneOutputRunPanel(host,ref,paint);bindActionEvents(host,ref,paint);};
 paint();
}

export async function instrumentRunResult(){
 const result=ref.current.result,session=panel.getXml229CurrentWorkerHeldReview(ref);
 const packet=await session.readNativeFinalPacket();
 return {ok:result?.ok,error:result?.error,output:result?.xml229NativeOutput,
  actualCiiSha256:result?.xml229ActualCiiSha256,
  sourceSha:packet.sourceXmlSha256,values:packet.components.map(c=>c.effectiveKg),
  nativeAttempt:document.querySelector('[data-xml229-native-execution]')?.textContent,
  downloads:[...document.querySelectorAll('[data-action="download-cii"]')].map(b=>({disabled:b.disabled}))};
}

export async function changeInstrumentFinalAfterOutput(){
 const session=panel.getXml229CurrentWorkerHeldReview(ref);
 const row=(await session.readPage({offset:0,limit:25,filter:'all',query:''})).rows[0];
 await commitXml229SelectedAppliedWeight({session,row,value:2,origin:'manual',
  isCurrent:()=>panel.getXml229CurrentWorkerHeldReview(ref)===session});
}
