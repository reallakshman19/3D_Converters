import {liveDesignTransfer} from './fea-live-design.mjs';
import {designHash,handoffKey,handoffReply,handoffRequest,loadHandoff,resultContext} from '../../fea-benchmarks/clamp-handoff.mjs';

export function mountWorkbenchHandoff(doc,getDesign){
  const win=doc.defaultView,host=doc.getElementById('design-panel');
  if(!host)return;
  const add=(p,t,v)=>{const x=doc.createElement(t);if(v!==undefined)x.textContent=v;p.append(x);return x;};
  const panel=doc.createElement('section');panel.className='catalogue-card';panel.dataset.workbenchHandoff='';host.prepend(panel);
  add(panel,'h3','Open a band in FEA Workbench');
  if(win.parent===win||!win.crypto?.randomUUID||!win.crypto.subtle){add(panel,'p','From this standalone view, save your CL-A1 case, then use the design file importer in Workbench → Normal Contact.');return;}
  const select=add(add(panel,'label','Band for Workbench'),'select');select.setAttribute('aria-label','Band for Workbench');
  const btn=add(panel,'button','Prepare selected band');btn.type='button';
  const status=add(panel,'p');status.setAttribute('role','status');
  const card=add(panel,'p');card.dataset.linkedWorkbenchResult='';card.setAttribute('aria-live','polite');
  const sourceId=win.crypto.randomUUID();
  const drafts=new Set();let requestId=null,lastResult=null,revision=0;
  const band=()=>select.value===''?-1:Number(select.value);
  function options(){
    const bands=getDesign().bands??[],prev=select.value;
    if(select.options.length===bands.length+1)return;
    select.replaceChildren();add(select,'option','Choose a band').value='';
    bands.forEach((_,i)=>{add(select,'option','Band '+(i+1)).value=String(i);});
    select.value=[...select.options].some(o=>o.value===prev)?prev:'';
    btn.disabled=band()<0;
  }
  async function renderResult(){
    const token=++revision;
    if(!lastResult){card.textContent='';return;}
    const observed={sourceId,band:band(),sourceHash:await designHash(getDesign(),win.crypto)};
    if(token!==revision)return;
    const context=resultContext(observed,lastResult);
    if(!context){card.textContent='';return;}
    const {result:r,current}=context;
    card.textContent=(current?'Linked Combined Slip result':'Result from an earlier design or different band')+
      ' · Band '+(r.band+1)+' · '+r.accepted+' accepted steps · peak absolute torque '+Number(r.peakAbsTorqueNm.toPrecision(6))+
      ' N·m · peak absolute axial force '+Number(r.peakAbsAxialForceN.toPrecision(6))+' N'+(r.overrides.length?' · Workbench overrides: '+r.overrides.join(', '):'')+'. Numerical result, not a capacity rating.';
  }
  select.onfocus=options;select.onchange=()=>{btn.disabled=band()<0;void renderResult();};
  btn.onclick=async()=>{
    options();const selected=band();
    try{
      if(selected<0)throw Error('Select the band explicitly.');
      const state=getDesign();
      const mapped=liveDesignTransfer(state,'fea-contact',{band:selected});
      const snapshot={sourceId,band:selected,input:mapped.patch,rows:mapped.receipt.rows,mu:state.bands[selected].mu};
      snapshot.sourceHash=await designHash(state,win.crypto);
      requestId=win.crypto.randomUUID();
      status.textContent='Preparing a read-only snapshot of Band '+(selected+1)+'…';
      win.parent.postMessage({type:handoffRequest,requestId,snapshot},win.location.origin);
    }catch(error){status.textContent=error.message;}
  };
  win.addEventListener('message',e=>{
    if(e.origin!==win.location.origin||e.source!==win.parent||e.data?.type!==handoffReply||e.data.requestId!==requestId)return;
    if(e.data.error){status.textContent=e.data.error;return;}
    drafts.add(e.data.id);
    status.textContent='Copy ready. Open the Band copy link above this workspace. The original stays open.';
  });
  win.addEventListener('storage',e=>{
    for(const id of drafts)if(e.key===handoffKey(id)){
      const r=loadHandoff(win.localStorage,id);
      if(r?.result){lastResult=r;void renderResult();}break;
    }
  });
  host.addEventListener('input',()=>{options();void renderResult();});
  new win.MutationObserver(()=>{options();void renderResult();}).observe(doc.getElementById('bands')??host,{childList:true});
  options();
}
