import {el} from './ring-input-view.mjs';
import {fmt} from './dimension-canvas.mjs';
import {slipFigure} from './slip-figure.mjs';
import {slipSummary,combinedFrictionUse} from './rotation-case.mjs';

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
function onsetText({firstSliding,stopped,accepted},input,combined){
  if(input.mu===0)return 'Friction is off (μ = 0). This is a zero-resistance check, not a prediction of slip onset.';
  if(firstSliding){
    const {index,step}=firstSliding;
    const motion=s=>fmt(s.rotation)+' rad'+(combined?' twist and '+fmt(s.axial)+' mm axial movement':' ('+fmt(s.rotation*180/Math.PI)+'°)');
    const range=index>0?' Previous accepted step: '+motion(accepted[index-1])+'.':' No earlier point was checked.';
    const forces=fmt(step.torque/1000)+' N·m interface torque'+(combined?' and '+fmt(step.axialForce)+' N axial interface force':'');
    return 'First sampled sliding: step '+(index+1)+' at '+motion(step)+', with '+forces+'.'+range;
  }
  if(!accepted.length)return (combined?'No paired movement step was accepted. There is no slip result.':'No rotation increment was accepted. There is no slip result.');
  return stopped?'No sliding was seen in the accepted steps. The remaining steps are unresolved.':
    (combined?'No sliding was seen at the tested pairs. This is not a holding-load rating.':'No sliding was seen at the tested rotation steps. This is not a torque capacity.');
}
export function renderRotationOutput(host,run,{stale=false,combined=false}={}){
  host.replaceChildren();
  if(!run){el(host,'p','No result yet. Start with a resolved installation and enter '+(combined?'paired pipe motion.':'a rotation history.'));return;}
  const {data,input,verification}=run;
  if(stale)el(host,'p','Out of date: below is the previous run.').className='ring-stale';
  comparison(host,verification);
  if(!verification.matched){
    el(host,'p','The rebuilt installation did not match. Slip results are withheld; rerun Normal Contact and transfer again.').className='ring-stale';
    return;
  }
  el(host,'p','The rebuilt installation matches the three reference forces above.');
  const summary=slipSummary(data);
  el(host,'h4',combined?'When did the pipe start to slip under both motions?':'Did the pipe start to turn against friction?');
  el(host,'p',onsetText(summary,input,combined));
  const count=(combined?input.path:input.history).length;
  el(host,'p','Accepted '+(combined?'paired steps':'rotation steps')+': '+summary.accepted.length+' of '+count+'.');
  if(combined&&summary.accepted.length){
    const envelope=combinedFrictionUse(summary.accepted);
    el(host,'p',envelope.peak===null?'Shared friction limit not active at any accepted contact point.':
      'Peak local use of the shared friction limit: '+fmt(100*envelope.peak)+'%. This is not a safety factor.');
  }
  if(summary.stopped)el(host,'p','Incomplete history. '+(data.warning??'Only the accepted prefix is shown.')).className='ring-stale';
  host.append(slipFigure(host.ownerDocument,{...data,history:summary.accepted},combined,{torqueInNm:true,initialStep:input.mu>0?summary.firstSliding?.index:undefined}));
  if(data.diagnostics.scope)el(host,'p',data.diagnostics.scope);
}
