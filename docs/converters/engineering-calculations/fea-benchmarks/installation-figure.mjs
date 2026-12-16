const NS='http://www.w3.org/2000/svg';
function element(doc,parent,name,attrs){
  const node=doc.createElementNS(NS,name);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  parent?.append(node);return node;
}
function surface(doc,input){
  const svg=element(doc,null,'svg',{viewBox:'0 0 280 170',role:'img','aria-label':'Pre-run clamp cross-section schematic'});
  const q=input.ri/input.ro;
  if(!(q>0&&q<1))return svg;
  for(const off of [-3,3]){
    const s=off<0?0:1,r=55,i=r*q,y=85+off;
    element(doc,svg,'path',{d:`M85 ${y} A55 55 0 0 ${s} 195 ${y} L${140+i} ${y} A${i} ${i} 0 0 ${1-s} ${140-i} ${y} Z`,fill:'#2b536e',stroke:'#9bcbef'});
  }
  if(input.pipeRo>0&&input.pipeRo<input.ro){
    element(doc,svg,'circle',{cx:140,cy:85,r:55*input.pipeRo/input.ro,fill:'none',stroke:'#f5c16c','stroke-dasharray':'2 2'});
  }
  return svg;
}
function meshFigure(doc,mesh,input){
  const svg=element(doc,null,'svg',{viewBox:'0 0 280 170',role:'img','aria-label':'Undeformed finite-element mesh from the solver'});
  const scale=65/Math.max(input.ro,input.pipeRo??0);
  const color=['#6dd6ff','#91edba','#f5c16c'];
  for(const m of mesh){
    const parts=m.elements.map(g=>g.map((id,i)=>{const [x,y]=m.nodes[id];return (i?'L':'M')+(140+x*scale).toFixed(2)+' '+(85-y*scale).toFixed(2);}).join(' ')+' Z');
    element(doc,svg,'path',{d:parts.join(' '),fill:'none',stroke:color[m.region%3],'stroke-width':.45});
  }
  return svg;
}
function pressureChart(doc,profile){
  const items=profile.map(p=>({...p,deg:((p.angle*180/Math.PI)%360+360)%360})).sort((a,b)=>a.deg-b.deg);
  const max=Math.max(0,...items.map(p=>p.pressure));
  const svg=element(doc,null,'svg',{viewBox:'0 0 280 132',role:'img','aria-label':'Interface pressure by angle, including zero pressure points'});
  element(doc,svg,'path',{d:'M35 15 V106 H260',stroke:'#9bcbef',fill:'none'});
  const title=element(doc,svg,'text',{x:7,y:13,fill:'#e4effe','font-size':10});title.textContent='MPa';
  const end=element(doc,svg,'text',{x:224,y:121,fill:'#e4effe','font-size':10});end.textContent='360°';
  const zero=element(doc,svg,'text',{x:32,y:121,fill:'#e4effe','font-size':10});zero.textContent='0°';
  const limit=element(doc,svg,'text',{x:4,y:29,fill:'#e4effe','font-size':9});limit.textContent=max.toPrecision(3);
  for(const p of items)element(doc,svg,'circle',{cx:35+225*p.deg/360,cy:106-(max?78*p.pressure/max:0),r:2,fill:p.pressure>0?'#f5c16c':'#6dd6ff'});
  return svg;
}
export function installationFigure(doc,input,result){
  const wrap=doc.createElement('div');
  wrap.append(result?.mesh?meshFigure(doc,result.mesh,input):surface(doc,input));
  if(result?.profile&&!result.warning){
    const name=doc.createElement('p');name.textContent='Contact pressure around the interface';
    wrap.append(name,pressureChart(doc,result.profile));
  }
  return wrap;
}
