import {el} from './ring-input-view.mjs';
import {fmt} from './dimension-canvas.mjs';
import {slipFigure} from './slip-figure.mjs';
import {slipSummary} from './rotation-case.mjs';

function comparison(host,verification){
  const table=el(host,'table');const head=el(el(table,'thead'),'tr');
  for(const label of ['Installation check','Normal Contact (N)','Rebuilt before rotation (N)'])el(head,'th',label).scope='col';
  for(const [key,name] of [['normal','Total normal contact'],['left','Left bolt'],['right','Right bolt']]){
    const row=el(table,'tr');el(row,'td',name);
    for(const [label,n] of [['Normal Contact (N)',verification.expected[key]],['Rebuilt (N)',verification.actual[key]]]){
      const cell=el(row,'td'),heading=el(cell,'span',label);
      heading.className='fea-mobile-value-label';heading.setAttribute('aria-hidden','true');
      el(cell,'span',Number.isFinite(n)?fmt(n):'Unavailable');
    }
  }
}
function onsetText({firstSliding,stopped,accepted},input){
  if(input.mu===0)return 'Friction is off (μ = 0). This is a zero-resistance check, not a prediction of slip onset.';
  if(firstSliding){
    const {index,step}=firstSliding;
    const range=index>0?' Previous accepted step: '+fmt(accepted[index-1].rotation)+' rad.':' No earlier point was checked.';
    return 'First sampled sliding: step '+(index+1)+' at '+fmt(step.rotation)+' rad ('+fmt(step.rotation*180/Math.PI)+'°), with '+fmt(step.torque/1000)+' N·m interface torque.'+range;
  }
  if(!accepted.length)return 'No rotation increment was accepted. There is no slip result.';
  return stopped?'No sliding was seen in the accepted steps. The remaining steps are unresolved.':
    'No sliding was seen at the tested rotation steps. This is not a torque capacity.';
}
export function renderRotationOutput(host,run,{stale=false}={}){
  host.replaceChildren();
  if(!run){el(host,'p','No result yet. Start with a resolved installation and enter a rotation history.');return;}
  const {data,input,verification}=run;
  if(stale)el(host,'p','Out of date: below is the previous run.').className='ring-stale';
  comparison(host,verification);
  if(!verification.matched){
    el(host,'p','The rebuilt installation did not match. Rotation results are withheld; rerun Normal Contact and transfer again.').className='ring-stale';
    return;
  }
  el(host,'p','The rebuilt installation matches the three reference forces above.');
  const summary=slipSummary(data);
  el(host,'h4','Did the pipe start to turn against friction?');
  el(host,'p',onsetText(summary,input));
  el(host,'p','Accepted rotation steps: '+summary.accepted.length+' of '+input.history.length+'.');
  if(summary.stopped)el(host,'p','Incomplete history. '+(data.warning??'Only the accepted prefix is shown.')).className='ring-stale';
  host.append(slipFigure(host.ownerDocument,{...data,history:summary.accepted},false,{torqueInNm:true,initialStep:input.mu>0?summary.firstSliding?.index:undefined}));
  if(data.diagnostics.scope)el(host,'p',data.diagnostics.scope);
}
