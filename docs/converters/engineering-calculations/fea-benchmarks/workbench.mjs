import {mountHandoffWorkbench} from './handoff-workbench-view.mjs';
import {action,choice,el} from './ring-input-view.mjs';
import {renderRingAnalysis} from './ring-analysis-tab.mjs';
import {renderRotationAnalysis} from './rotation-analysis-tab.mjs';
import {renderJointAnalysis} from './joint-analysis-tab.mjs';
import {renderLocalAnalysis} from './local-analysis-tab.mjs';
import {renderClampAnalysis} from './clamp-analysis-tab.mjs';
import {renderEvidenceView} from './evidence-view.mjs';
import {renderOperatingComparison} from './operating-comparison-view.mjs';
import {renderFEABenchmarksTab} from './tab.mjs';

const purpose={
  joint:{
    question:'How does a bolt hole or tapered gusset change the local response?',
    input:'Enter local plate geometry, signed end actions and, for a bolt hole, either pressure or pin-core travel.',
    result:'See fixed-root reactions, tip movement and local elastic fields. Pin contact is solved only in the pin mode.',
    limit:'Not a full joint, weld-capacity, or hardware-rating model.',
  },
  local:{
    question:'How much does an ear or web bend under known local loads?',
    input:'Choose the region, enter a rectangular strip, material and signed forces or moment at its free end.',
    result:'See root reactions, tip movement, deformed shape and local elastic stress.',
    limit:'Fixed-root strip only. It does not find local loads from slip, model a bolt hole or weld, or rate the whole joint.',
  },
  ring:{
    question:'How does a pipe ring deform under pressure or a diametral load?',
    input:'Pipe dimensions, material and pressure or diametral load.',
    result:'Ring displacement and, for the pressure model, stress.',
    limit:'Does not calculate clamp seating or slip.',
  },
  split:{
    question:'What reactions do known pressures and split forces produce?',
    input:'Enter the pressure on the clamp and the left/right forces you already know.',
    result:'See the guide reactions and moment, and check the balance of those imposed loads.',
    limit:'Does not predict bolt preload, whether the clamp seats, or whether the pipe slips.',
  },
  combined:{
    question:'Does the pipe slip when it shifts along its axis and twists together?',
    input:'A resolved nodal installation, friction inputs and paired twist/axial movements.',
    result:'See the first tested pair with sliding, axial interface force, torque and where contact slips.',
    limit:'Both directions share one local friction limit; separate checks cannot establish the combined result. This is not a holding-load rating.',
  },
  rotation:{
    question:'At what tested twist does the pipe start to slip?',
    input:'A resolved nodal Normal Contact case, friction inputs and a signed rotation history.',
    result:'See the signed reaction torque, the first sampled sliding and where it occurs.',
    limit:'This tests prescribed twist. It does not predict axial sliding or certify a torque capacity.',
  },
  normal:{
    question:'Does tightening the bolts seat the clamp against the pipe?',
    input:'Enter the free fit, the left/right bolt closures and the bolt stiffnesses.',
    result:'See where contact develops, the contact pressure around the pipe, and each bolt’s calculated force.',
    limit:'Contact pressure is not slip resistance. This check does not tell you whether the pipe will slide or rotate.',
  },
};
function purposeView(parent){
  const panel=el(parent,'aside');panel.className='fea-analysis-purpose';
  panel.setAttribute('aria-label','What this analysis tells you');
  const question=el(panel,'h3'), answers=el(panel,'dl');
  el(answers,'dt','You enter');const input=el(answers,'dd');
  el(answers,'dt','You get');const result=el(answers,'dd');
  const limit=el(panel,'p');
  return key=>{
    const p=purpose[key];
    question.textContent=p.question;input.textContent=p.input;
    result.textContent=p.result;limit.textContent=p.limit;
  };
}

export function renderFEAWorkbenchTab(container,{context=null}={}){
  const root=el(container,'section');root.className='fea-benchmarks fea-workbench';
  const css=el(root,'link');css.rel='stylesheet';css.href=new URL('./tab.css',import.meta.url).href;
  el(root,'h2','FEA Workbench');
  el(root,'p','Run a check in Analysis, review the same joint in Compare checks, replay a reference in Benchmarks, or see its limits in Evidence.');
  const handoffHost=el(root,'div');let handoff=null;
  const tabs=el(root,'div');tabs.className='fea-benchmarks-actions';
  const analysis=el(root,'div');const benchmarks=el(root,'div');benchmarks.hidden=true;
  const compare=el(root,'div');compare.hidden=true;compare.dataset.operatingComparison='';
  const evidence=el(root,'div');evidence.hidden=true;evidence.dataset.workbenchEvidence='';
  const outcomes={};
  const redrawCompare=()=>renderOperatingComparison(compare,outcomes,key=>{module(key);show('analysis');},next=>{
    if(ensure('rotation').useTwist(next)){module('rotation');show('analysis');}
  });
  const track=key=>value=>{outcomes[key]=value;if(!compare.hidden)redrawCompare();};
  let closeBench=null,evidenceMounted=false;
  const show=mode=>{
    analysis.hidden=mode!=='analysis';benchmarks.hidden=mode!=='benchmark';
    live.setAttribute('aria-pressed',String(mode==='analysis'));
    bench.setAttribute('aria-pressed',String(mode==='benchmark'));
    compare.hidden=mode!=='compare';compareBtn.setAttribute('aria-pressed',String(!compare.hidden));
    if(!compare.hidden)redrawCompare();
    evidence.hidden=mode!=='evidence';evidenceBtn.setAttribute('aria-pressed',String(!evidence.hidden));
    if(!evidence.hidden&&!evidenceMounted){
      renderEvidenceView(evidence,key=>{module(key);show('analysis');selector.focus();});
      evidenceMounted=true;
    }
    if(!benchmarks.hidden&&!closeBench)closeBench=renderFEABenchmarksTab(benchmarks);
  };
  const live=action(tabs,'Analysis',()=>show('analysis'));
  const compareBtn=action(tabs,'Compare checks',()=>show('compare'));
  const bench=action(tabs,'Benchmarks',()=>show('benchmark'));
  const evidenceBtn=action(tabs,'Evidence',()=>show('evidence'));
  const panes=new Map();
  const controls=el(analysis,'div');controls.className='fea-analysis-chooser';
  const selector=choice(controls,'What do you want to check?',[['ring','Pipe Ring · deformation'],['split','Split Clamp · known loads'],['normal','Normal Contact · bolt tightening'],['rotation','Rotational Slip · pipe twist'],['combined','Combined Slip · axial movement + twist'],['local','Local Structure · ear or web bending'],['joint','Joint Geometry · bolt hole or gusset']],'ring',module);
  el(controls,'p','Know the loads? Choose Split Clamp. For bolt tightening choose Normal Contact; for twist alone choose Rotational Slip, and for twist plus axial movement choose Combined Slip. Use Local Structure for ear or web bending under known local loads.');
  const explain=purposeView(analysis);
  function ensure(key){
    if(!panes.has(key)){
      const pane=el(analysis,'div');pane.dataset.editableModule=key;pane.hidden=true;
      const controller=key==='rotation'||key==='combined'?renderRotationAnalysis(pane,()=>module('normal'),key==='combined',track(key)):
        key==='normal'||key==='split'?renderClampAnalysis(pane,key,(target,snapshot)=>{
          if(ensure(target).useInstallation(snapshot,target==='combined'?handoff?.mu??null:null))module(target);
        },key==='normal'?track(key):undefined):
        {close:key==='ring'?renderRingAnalysis(pane):key==='local'?renderLocalAnalysis(pane):renderJointAnalysis(pane)};
      panes.set(key,{pane,...controller});
    }
    return panes.get(key);
  }
  function module(key){
    ensure(key);selector.value=key;
    for(const [id,{pane}] of panes)pane.hidden=id!==key;
    explain(key);
  }
  module('ring');show('analysis');
  if(context?.draftId)handoff=mountHandoffWorkbench(handoffHost,context.draftId,ensure,outcomes,module);
  return ()=>{for(const {close} of panes.values())close();closeBench?.();root.remove();};
}
