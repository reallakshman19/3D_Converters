const keys=['Fx','Fy','Fz','Mx','My','Mz'];
export function renderEmpiricalCases(host,state,ui){
 const {el,fields,grid,action,warning,textField}=ui,d=el('details');d.append(el('summary','Empirical combined load combinations'));host.append(d);
 if(state.empiricalCases==null){action(d,'Enable combined load combinations',()=>{state.empiricalCases=[]});return;}
 d.append(el('p','Base load is always included. Additional cases are independent absolute signed loads at the pipe axis; enter all six, including explicit zeros. Each uses the shared offset unless a separate actual load point is entered. No load history, superposition of capacities or inferred band load sharing.'));
 if(Array.isArray(state.empiricalCases)){
  for(const [i,v] of state.empiricalCases.entries()){
   const q=el('details');q.open=true;q.append(el('summary','Combination '+(i+1)));d.append(q);
   if(v&&typeof v==='object'&&!Array.isArray(v)){
    textField(grid(q),v,'name','Combination '+(i+1)+' name');if(v.loads&&typeof v.loads==='object'&&!Array.isArray(v.loads))fields(grid(q),v.loads,keys.map(k=>[k,'Combination '+(i+1)+' '+k+(k[0]==='F'?' (N)':' (N·mm)')]));else action(q,'Enter six signed loads',()=>{v.loads={}});
    if(Object.hasOwn(v,'offset')){if(Array.isArray(v.offset))fields(grid(q),v.offset,[0,1,2].map((k)=>[k,'Combination '+(i+1)+' load point '+['X','Y','Z'][k]+' (mm)']));else warning(q,'Invalid saved load point.');action(q,'Use shared load point',()=>{delete v.offset});}else action(q,'Enter separate load point',()=>{v.offset=[null,null,null]});
   }else warning(q,'Invalid saved combination; remove and re-enter.');
   action(q,'Remove combination '+(i+1),()=>state.empiricalCases.splice(i,1));
  }
  action(d,'Add signed load combination',()=>state.empiricalCases.push({loads:{}}));
 }else warning(d,'Invalid saved load combination list.');
 action(d,'Remove combined load combinations',()=>{delete state.empiricalCases});
}
export function showEmpiricalEnvelope(host,envelope,ui){
 if(!envelope)return;const {el,table,warning,fmt}=ui,d=el('details');d.open=true;d.append(el('summary','Combined empirical load envelope'));host.append(d);warning(d,envelope.authority);
 for(const basis of ['min','max']){const v=envelope.summary[basis],g=v.governing;table(d,[[basis+' pressure — largest known utilization',g?.utilization],[basis+' pressure — governing case / screen',g?.cases.map(c=>c.name+' / '+c.labels.join(', ')).join('; ')],[basis+' pressure — cases with unknown screens',v.unknownCases.length],[basis+' pressure — cases with partial screens',v.partialCases.length],[basis+' pressure — cases exceeding entered limits',v.exceededCases.length]]);}
 for(const r of envelope.cases){const q=el('details');q.append(el('summary',r.name+' — '+r.status));d.append(q);table(q,[...Object.entries(r.loads??{}).map(([k,v])=>['Requested '+k,v]),['Load point (mm)',Array.isArray(r.offset)?r.offset.map(fmt).join(' / '):'Unknown']]);
  for(const basis of ['min','max'])if(r[basis]){const a=r[basis];q.append(el('h3',basis+' pressure screens'));table(q,a.screens.map(s=>[s.label,`${fmt(s.utilization)} · ${s.status} · ${s.note}`]));}
  for(const w of r.warnings)warning(q,w);
 }
 for(const w of envelope.warnings)warning(d,w);
}
