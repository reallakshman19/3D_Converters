import {liveDesignTransfer} from './fea-live-design.mjs';
import {createHandoff,designHash,handoffKey,loadHandoff,resultContext,saveHandoff} from '../../fea-benchmarks/clamp-handoff.mjs';

export function mountWorkbenchHandoff(doc,getDesign){
  const win=doc.defaultView,host=doc.getElementById('fea-guide-panel');
  if(!host)return;
  const add=(p,t,v)=>{const x=doc.createElement(t);if(v!==undefined)x.textContent=v;p.append(x);return x;};
  const panel=doc.createElement('details');panel.className='catalogue-card';panel.dataset.workbenchHandoff='';host.append(panel);
  add(panel,'summary','Send a band to FEA Workbench');
  add(panel,'p','Make a separate copy for detailed FEA. Your clamp design is not modified.');
  if(!win.crypto?.randomUUID||!win.crypto.subtle){add(panel,'p','From this standalone view, save your CL-A1 case, then use the design file importer in Workbench → Normal Contact.');return;}
  const select=add(add(panel,'label','Band for Workbench'),'select');select.setAttribute('aria-label','Band for Workbench');
  const btn=add(panel,'button','Prepare selected band');btn.type='button';
  const link=add(panel,'a');link.hidden=true;link.target='_blank';link.rel='noopener';link.dataset.workbenchCopyLink='';
  const status=add(panel,'p');status.setAttribute('role','status');
  const card=add(panel,'p');card.dataset.linkedWorkbenchResult='';card.setAttribute('aria-live','polite');
  const sourceId=win.crypto.randomUUID();
  const drafts=new Set();let lastResult=null,revision=0,copyRevision=0;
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
  select.onfocus=options;select.onchange=()=>{copyRevision++;btn.disabled=band()<0;link.hidden=true;status.textContent='';void renderResult();};
  btn.onclick=async()=>{
    options();const selected=band(),request=++copyRevision;link.hidden=true;btn.disabled=true;
    try{
      if(selected<0)throw Error('Select the band explicitly.');
      const state=getDesign();
      const mapped=liveDesignTransfer(state,'fea-contact',{band:selected});
      const snapshot={sourceId,band:selected,input:mapped.patch,rows:mapped.receipt.rows,mu:state.bands[selected].mu};
      snapshot.sourceHash=await designHash(state,win.crypto);
      if(request!==copyRevision||selected!==band())return;
      const record=createHandoff(win.crypto.randomUUID(),snapshot);
      saveHandoff(win.localStorage,record);drafts.add(record.id);
      const url=new URL('../../../../index.html',import.meta.url);url.searchParams.set('feaDraft',record.id);
      link.href=url.href;link.textContent='Open Band '+(selected+1)+' copy in FEA Workbench';link.hidden=false;
      status.textContent='Copy ready. Open the link to keep this design open.';
    }catch(error){status.textContent=error.message;}
    finally{btn.disabled=band()<0;}
  };
  win.addEventListener('storage',e=>{
    for(const id of drafts)if(e.key===handoffKey(id)){
      const r=loadHandoff(win.localStorage,id);
      if(r?.result){lastResult=r;void renderResult();}break;
    }
  });
  const design=doc.getElementById('design-panel');
  const invalidateCopy=()=>{copyRevision++;link.hidden=true;if(status.textContent.startsWith('Copy ready'))status.textContent='Design changed. Prepare a new copy to include edits.';options();void renderResult();};
  design?.addEventListener('input',invalidateCopy);
  new win.MutationObserver(invalidateCopy).observe(doc.getElementById('bands')??host,{childList:true});
  options();
}
