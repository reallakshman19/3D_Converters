import {createHandoff,handoffReply,handoffRequest,saveHandoff} from '../converters/engineering-calculations/fea-benchmarks/clamp-handoff.mjs';

export function mountClA1HandoffHost(content){
  const win=content.ownerDocument.defaultView;
  const path=new URL('../converters/engineering-calculations/supports/cl-a1/index.html',import.meta.url).pathname;
  const handler=e=>{
    if(e.origin!==win.location.origin||e.data?.type!==handoffRequest)return;
    const frame=content.querySelector('[data-cl-a1-workspace] iframe');
    if(!frame||frame.contentWindow!==e.source)return;
    try{if(frame.contentWindow.location.pathname!==path)return;}catch{return;}
    const reply={type:handoffReply,requestId:e.data.requestId};
    try{
      const record=createHandoff(win.crypto.randomUUID(),e.data.snapshot);
      saveHandoff(win.localStorage,record);
      const url=new URL(win.location.pathname,win.location.origin);url.searchParams.set('feaDraft',record.id);
      const host=frame.closest('[data-cl-a1-workspace]');
      let link=host.querySelector('[data-workbench-copy-link]');
      if(!link){
        link=content.ownerDocument.createElement('a');
        link.dataset.workbenchCopyLink='';
        link.className='engineering-console-btn';
        link.target='_blank';link.rel='noopener';
        (host.querySelector('.engineering-console-actions')??host).prepend(link);
      }
      link.href=url.href;
      link.textContent='Open Band '+(record.source.band+1)+' copy in FEA Workbench';
      link.scrollIntoView({block:'nearest'});
      reply.id=record.id;
    }catch(error){reply.error=error.message;}
    e.source.postMessage(reply,e.origin);
  };
  win.addEventListener('message',handler);
  return ()=>win.removeEventListener('message',handler);
}
