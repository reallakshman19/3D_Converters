import { sourceReceipt } from '../xml-cii-source-intake.js';
import { createElement } from './xml-cii-adapted-dom.js';

export function showSourceReceipt(host,state) {
  if(!['source','run'].includes(state.activePhaseId))return;
  const files=state.sourceBatch?.sources?.map(s=>s.sourceFile)??[state.sourceFile];
  for(const file of files) {
    const receipt=sourceReceipt(file);
    if(!receipt)continue;
    const {original,changes,summary,diagnostics,isUxml}=receipt;
    const panel=createElement('section');
    panel.style.cssText='margin:8px 0;padding:12px;border:1px solid #a17836;border-radius:8px;color:#fcd58a;background:#292116';
    panel.dataset.sourceReceipt=file.name;
    const caption=isUxml?'UXML → PSI116 · '+summary.placedComponents+'/'+summary.components+' components placed':'XML repaired';
    panel.append(createElement('strong',original.name+' · '+caption));
    const details=createElement('details');
    details.append(createElement('summary',changes.length+' repairs · '+diagnostics.length+' conversion warnings'));
    const log=createElement('pre');
    log.style.cssText='white-space:pre-wrap;max-height:220px;overflow:auto';
    log.textContent=[...changes.map(c=>'Line '+c.line+', column '+c.column+' — '+c.action),
      ...diagnostics.map(d=>d.code+' — '+d.message)].join('\n');
    details.append(log);
    panel.append(details);
    const save=createElement('button',isUxml?'Download PSI116 XML':'Download Repaired XML');
    save.type='button';
    save.dataset.action='download-working-xml';
    save.onclick=()=>{
      const link=document.createElement('a');
      link.download=file.name;
      link.href=URL.createObjectURL(file);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
    panel.append(save);
    host.prepend(panel);
  }
}
