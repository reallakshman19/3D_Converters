// Group the existing views without moving the engineering state or solvers.
export const workspaceAreas = [
 {id:'design',label:'Design',home:'design',tabs:['design'],description:'Set up the band, installation, loads and shoe.'},
 {id:'results',label:'Results',home:'results',tabs:['results'],description:'Read the last calculation for the working design.'},
 {id:'fea',label:'FEA Checks',home:'fea-master',tabs:['fea-master','fea','fea-split','fea-contact','fea-friction','fea-vector','fea-local','fea-joint','fea-guide'],
  description:'Enter every input once under All inputs. Each result tab shows one failure check.'},
 {id:'reference',label:'Reference & Data',home:'database',tabs:['database','benchmark','empirical-fea','method'],
  description:'Manage catalogues or replay historical evidence separately from your working design.'}
];
export const feaQuestions = {
 'fea-master':'What inputs do all the checks share?',
 'fea':'Will the pipe ring deform under pressure or a local load?',
 'fea-split':'What reactions follow from known split loads?',
 'fea-contact':'Does tightening seat the clamp against the pipe?',
 'fea-friction':'Does twisting alone start sliding?',
 'fea-vector':'What changes when the pipe shifts and twists?',
 'fea-local':'How much does an ear or web bend?',
 'fea-joint':'What does the bolt hole, gusset or weld geometry change?',
 'fea-guide':'Which FEA check should I use?'
};
// Short sub-tab names: one input tab, then one result tab per failure check.
export const feaTabLabels = {
 'fea-master':'All inputs','fea':'Pipe wall','fea-split':'Clamp ring','fea-contact':'Bolt seating','fea-friction':'Twist slip',
 'fea-vector':'Shift and twist','fea-local':'Ear, web or weld','fea-joint':'Hole, gusset or fillet','fea-guide':'Which check?'
};
export const areaFor=tab=>workspaceAreas.find(a=>a.tabs.includes(tab));
const make=(doc,tag,label)=>{const e=doc.createElement(tag);if(label!==undefined)e.textContent=label;return e;};

function buildAreaNav(doc,old,select,last){
 const nav=make(doc,'nav');nav.className='cl-a1-areas';nav.setAttribute('aria-label','CL-A1 workspace areas');
 const buttons=new Map();
 for(const group of workspaceAreas){
  const b=make(doc,'button',group.label);b.type='button';b.dataset.area=group.id;
  b.onclick=()=>select(last.get(group.id)??group.home,true);buttons.set(group.id,b);nav.append(b);
 }
 old.before(nav);return buttons;
}
function buildFeaTabs(doc,old,select){
 const wrap=make(doc,'nav');wrap.className='cl-a1-fea-subtabs';wrap.setAttribute('aria-label','FEA inputs and results');
 const buttons=new Map();
 for(const [id,text] of Object.entries(feaTabLabels)){
  const b=make(doc,'button',text);b.type='button';b.dataset.feaSubtab=id;b.title=feaQuestions[id];
  b.onclick=()=>select(id,false);buttons.set(id,b);wrap.append(b);
 }
 old.after(wrap);return {wrap,buttons};
}
export function mountWorkspaceNavigation(doc,select){
 const old=doc.querySelector('.workspace-tabs');
 if(!old)return ()=>{};
 const last=new Map(),buttons=buildAreaNav(doc,old,select,last);
 const description=make(doc,'p');description.className='cl-a1-area-description';old.before(description);
 const {wrap,buttons:feaButtons}=buildFeaTabs(doc,old,select);
 const authority=make(doc,'div');authority.id='reference-case-authority';old.after(authority);
 const tabs=[...old.querySelectorAll('[data-workspace-tab]')];
 const labels={database:'Source database',benchmark:'Workbook replay','empirical-fea':'FEA evidence replay',method:'Methodology'};
 for(const t of tabs){
  const id=t.dataset.workspaceTab;if(labels[id])t.textContent=labels[id];
 }
 return tab=>{
  const group=areaFor(tab);if(!group)return;last.set(group.id,tab);
  for(const [key,b] of buttons)b.setAttribute('aria-pressed',String(key===group.id));
  description.textContent=group.description;
  old.hidden=group.id!=='reference';
  for(const t of tabs)t.hidden=!group.tabs.includes(t.dataset.workspaceTab);
  wrap.hidden=group.id!=='fea';authority.hidden=group.id!=='reference';
  for(const [id,b] of feaButtons)b.setAttribute('aria-pressed',String(id===tab));
 };
}
