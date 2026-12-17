const NS='http://www.w3.org/2000/svg';
function svgNode(doc,parent,tag,attrs){
  const n=doc.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  parent?.append(n);return n;
}
function textNode(parent,tag,text){
  const n=parent.ownerDocument.createElement(tag);n.textContent=text;parent.append(n);return n;
}
function spanOf(nodes){
  const x=nodes.map(p=>p[0]),y=nodes.map(p=>p[1]);
  const minX=Math.min(...x),maxX=Math.max(...x),minY=Math.min(...y),maxY=Math.max(...y);
  return {dx:maxX-minX,dy:maxY-minY,minX,maxX,minY,maxY};
}
export function plotField(doc,shape,mode){
  const field=mode==='stress',moved=mode==='displacement',bounds=spanOf(shape.nodes);
  const amp=Math.max(...shape.nodes.map((p,i)=>Math.hypot(shape.u[2*i],shape.u[2*i+1])));
  const gain=amp>0?Math.min(1000,.1*Math.max(bounds.dx,bounds.dy)/amp):1;
  const points=shape.nodes.map(([x,y],i)=>moved?[x+gain*shape.u[2*i],y+gain*shape.u[2*i+1]]:[x,y]);
  const b=spanOf(points),s=Math.min(280/Math.max(b.dx,1e-9),126/Math.max(b.dy,1e-9));
  const corner=([x,y])=>[160+s*(x-(b.minX+b.maxX)/2),80-s*(y-(b.minY+b.maxY)/2)];
  const max=Math.max(0,...shape.stress),root=svgNode(doc,null,'svg',{viewBox:'0 0 320 160',role:'img',
    'aria-label':field?'Solved element-mean von Mises stress':moved?'Solved displacement shape with amplified display':'Undeformed solver mesh'});
  shape.elements.forEach((g,i)=>{
    const intensity=max>0?Math.min(1,Math.max(0,shape.stress[i]/max)):0;
    const fill=field?`hsl(${Math.round(218-210*intensity)} 77% ${Math.round(32+20*intensity)}%)`:'none';
    svgNode(doc,root,'polygon',{points:g.map(id=>corner(points[id]).map(x=>x.toFixed(2)).join(',')).join(' '),fill,stroke:field?'#233142':'#9bcbef','stroke-width':field?.18:.42});
  });
  const note=field?`Color scale: 0 to ${max.toPrecision(4)} MPa, element means. Peak integration-point stress is listed separately.`:
    moved?`Display displacement ×${gain.toPrecision(3)}. Maximum actual nodal movement: ${amp.toPrecision(4)} mm.`:'Undeformed model mesh. This is the calculated geometry, not a drawing repeat.';
  return {root,note};
}
export function structureFigure(doc,input,result){
  const wrap=doc.createElement('div');
  textNode(wrap,'p',`Prescribed end actions: Fx ${input.Fx??'—'} N · Fy ${input.Fy??'—'} N · Mz ${input.M??'—'} N·mm.`);
  if(input.model==='hole'&&input.bearingIntegration==='elastic-pin')textNode(wrap,'p','Prescribed pin-core travel; plate fields only. No pressure was prescribed.');
  else if(input.model==='hole')textNode(wrap,'p',`Prescribed hole bearing pressure: ${input.bearingPressure??'—'} MPa at ${input.bearingAngle??'—'}°. No pin contact.`);
  if(!result?.shape){textNode(wrap,'p',result?.warning?'No accepted field is available.':'Run to inspect the mesh, deformation or stress field.');return wrap;}
  const label=textNode(wrap,'label','Field view ');
  const selector=textNode(label,'select','');
  for(const [mode,name] of [['mesh','Mesh'],['displacement','Deformed shape'],['stress','von Mises stress']])textNode(selector,'option',name).value=mode;
  const content=textNode(wrap,'div','');
  const paint=()=>{const {root,note}=plotField(doc,result.shape,selector.value);content.replaceChildren(root);if(selector.value==='stress'){const bar=textNode(content,'div','');bar.className='fea-stress-legend';bar.setAttribute('aria-hidden','true');}textNode(content,'p',note);};
  selector.onchange=paint;paint();return wrap;
}
