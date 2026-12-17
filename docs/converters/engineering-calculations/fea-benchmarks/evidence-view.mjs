import {evidenceCoverage} from './evidence-coverage.mjs';
import {action,el} from './ring-input-view.mjs';

function statusLine(host,tag,label,value){
  const p=el(host,tag);
  el(p,'strong',label+' ');
  p.append(value);
}
function evidencePath(host,path){
  const part=el(host,'section');part.className='fea-evidence-path';
  el(part,'h5',path.name);
  statusLine(part,'p','Evidence:',path.basis);
  statusLine(part,'p','Compared:',path.verified);
  statusLine(part,'p','Not established:',path.missing);
  if(path.sources){
    const sources=el(part,'ul');
    for(const [label,url] of path.sources){
      const a=el(el(sources,'li'),'a',label);a.href=url;a.target='_blank';a.rel='noopener';
    }
  }
}
export function renderEvidenceView(host,openCheck){
  const rows=evidenceCoverage();
  el(host,'h3','What the evidence supports');
  el(host,'p','The reviewed Workbench has one conditional measured comparison family and no matched full-assembly physical validation. That does not prevent running or exporting a check.');
  el(host,'p','Analytical checks compare with equations; controlled numerical checks test specific behaviors. Published FEA is another calculation, not a physical measurement.');
  const list=el(host,'div');list.className='fea-evidence-list';
  for(const row of rows){
    const d=el(list,'details');d.open=row.key==='ring';
    d.dataset.evidenceModule=row.key;
    el(d,'summary',row.title);
    el(d,'p',row.cases.length+' catalog replays for this module. Replays are not independent physical tests; some cover benchmark-only modes.');
    for(const path of row.paths)evidencePath(d,path);
    action(d,'Open '+row.title+' check',()=>openCheck(row.key));
  }
}
