// Presentation only: the persisted mode values and production solvers are unchanged.
export const SERVICE_METHODS=[
 ['empirical','Known interface pressure (empirical)','Use when minimum and maximum interface pressures are specified. Screens axial and twisting grip from those pressures; does not calculate seating pressure or how loads redistribute.'],
 ['independent','Separate clamp bands (reference)','Use when each band has its own assigned load. Checks the bands separately; does not solve how the pipe shares load between bands.'],
 ['coupled','Two bands working together (advanced)','Use for a two-band model when the pipe shares load between stations. Solves pipe bending, band contact and friction together; needs both bands, pipe stiffness and actual boundary conditions.']
];
export function renderAssemblyMethod(host,state,{el,field,render,expanded}){
 const box=el('details');box.dataset.serviceMethod='';box.open=expanded;
 const active=SERVICE_METHODS.find(([id])=>id===state.serviceModel);
 box.append(el('summary','Calculation method: '+(active?.[1]??'Choose method')));
 const bar=el('div');bar.className='bar';box.append(bar);
 const select=field(bar,state,'serviceModel','Assembly service model',SERVICE_METHODS.map(([id,label])=>[id,label]));
 const help=el('button','Compare methods');help.type='button';help.setAttribute('aria-controls','cl-a1-method-help');help.setAttribute('aria-expanded','false');bar.append(help);
 const detail=el('div');detail.id='cl-a1-method-help';detail.hidden=true;detail.className='catalogue-card';
 for(const [,label,summary] of SERVICE_METHODS){detail.append(el('strong',label),el('p',summary));}
 box.append(detail);host.prepend(box);
 if(active){
  select.title=active[2];const desc=el('p',active[2]);desc.id='cl-a1-active-method';select.setAttribute('aria-describedby',desc.id);bar.after(desc);
 }
 help.onclick=()=>{detail.hidden=!detail.hidden;help.setAttribute('aria-expanded',String(!detail.hidden));};
 help.onkeydown=e=>{if(e.key==='Escape'){detail.hidden=true;help.setAttribute('aria-expanded','false');}};
 select.onchange=()=>{const current=docActive(select);render();if(current)host.querySelector('[data-service-method] select')?.focus({preventScroll:true});};
}
const docActive=node=>node.ownerDocument.activeElement===node;
