import {dimension,dimensionCanvas,fmt,mm,path,positive,svg} from './dimension-canvas.mjs';
import {radialGap} from './clamp-case.mjs';

const cx=280,cy=205;
const signed=(v,unit)=>Number.isFinite(v)?fmt(v)+' '+unit:'Enter value';
const xy=(r,a)=>[cx+r*Math.cos(a),cy-r*Math.sin(a)];
const pair=a=>a.map(v=>v.toFixed(5)).join(' ');
function half(canvas,ri,ro,a,shift){
  const s=a+shift,e=Math.PI-a+shift;
  path(canvas,`M ${pair(xy(ro,s))} A ${ro} ${ro} 0 0 0 ${pair(xy(ro,e))}
             L ${pair(xy(ri,e))} A ${ri} ${ri} 0 0 1 ${pair(xy(ri,s))} Z`,'ring-material');
}
function geometry(canvas,x,contact,pipe){
  const hasBand=positive(x.ri)&&positive(x.ro)&&x.ro>x.ri;
  const extent=Math.max(hasBand?x.ro:0,pipe&&positive(x.pipeRo)?x.pipeRo:0)||1;
  const scale=r=>105*(r/extent);
  path(canvas,'M 148 205 H 412 M 280 84 V 326','ring-centerline');
  const clearance=contact&&positive(x.splitGap)&&x.splitGap/x.ri<2;
  if(hasBand&&(!contact||clearance)){
    const a=contact?Math.asin((x.splitGap/x.ri)/2):0;
    for(const s of [0,Math.PI])half(canvas,scale(x.ri),scale(x.ro),a,s);
  }else if(hasBand){
    for(const r of [x.ri,x.ro])svg(canvas,'circle',{cx,cy,r:scale(r),class:'ring-outline'});
  }
  if(pipe&&positive(x.pipeRo)){
    const complete=positive(x.pipeRi)&&x.pipeRi<x.pipeRo;
    svg(canvas,'circle',{cx,cy,r:scale(x.pipeRo),class:complete?'clamp-pipe':'ring-outline'});
    if(complete)svg(canvas,'circle',{cx,cy,r:scale(x.pipeRi),class:'ring-bore'});
  }
  return {hasBand,scale,clearance};
}
function drawClamp(canvas,c,activate){
  const x=c.input,contact=c.module==='normal',pipe=contact||x.pipeMode==='explicit-pipe';
  const {hasBand,scale,clearance}=geometry(canvas,x,contact,pipe);
  const d=(k,n,v,px,py,line=null)=>dimension(canvas,k,n,v,px,py,line,activate);
  const apex=r=>cy-scale(r), rim=r=>cx+scale(r);
  d('ri','Clamp inner R',mm(x.ri),108,31,hasBand?`M 108 57 L 230 83 L 280 ${apex(x.ri)}`:null);
  d('ro','Clamp outer R',hasBand||!positive(x.ro)||!positive(x.ri)?mm(x.ro):'Invalid',452,31,hasBand?`M 452 57 L 330 83 L 280 ${apex(x.ro)}`:null);
  if(pipe){
    d('pipeRo','Pipe outer R',mm(x.pipeRo),108,94,positive(x.pipeRo)?`M 108 120 L 141 139 L ${cx-scale(x.pipeRo)} 205`:null);
    d('pipeRi','Pipe inner R',positive(x.pipeRo)&&positive(x.pipeRi)&&x.pipeRi>=x.pipeRo?'Invalid':mm(x.pipeRi),452,94,positive(x.pipeRi)&&x.pipeRi<x.pipeRo?`M 452 120 L 422 139 L ${rim(x.pipeRi)} 205`:null);
  }
  if(contact){
    d('closeLeft','Left closure',signed(x.closeLeft,'mm'),108,282,hasBand&&clearance?`M 108 256 L 149 235 L ${cx-scale(x.ro)} 205`:null);
    d('closeRight','Right closure',signed(x.closeRight,'mm'),452,282,hasBand&&clearance?`M 452 256 L 411 235 L ${rim(x.ro)} 205`:null);
    d('splitGap','Free split',x.splitGap!=null&&positive(x.ri)&&x.splitGap>=2*x.ri?'Invalid':mm(x.splitGap),452,346,
      hasBand&&clearance?`M 355 346 L 341 320 L 341 245 L ${cx+Math.sqrt(Math.max(0,1-((x.splitGap/x.ri)/2)**2))*(scale(x.ri))} 205`:null);
  }else{
    d('fLeft','Left cut',signed(x.fLeft,'N'),108,282,hasBand?`M 108 256 L 149 235 L ${cx-scale(x.ro)} 205`:null);
    d('fRight','Right cut',signed(x.fRight,'N'),452,282,hasBand?`M 452 256 L 411 235 L ${rim(x.ro)} 205`:null);
  }
  if(pipe){
    const gap=radialGap(c);
    d('radial','Radial gap',gap==null?'Not derived':signed(gap,'mm'),108,346,hasBand&&gap!=null?`M 205 346 L 230 322 L 280 ${cy+scale(x.ri)} L 280 ${cy+scale(x.pipeRo)}`:null);
  }
  d('width','Band width',mm(x.width),280,410);
}
export function bindClampDrawing(host,activate){
  const {highlight,redraw}=dimensionCanvas(host,{viewBox:'0 0 560 442',label:'Interactive clamp dimensions',links:{radial:['ri','pipeRo']}});
  return {highlight,draw:c=>redraw(canvas=>drawClamp(canvas,c,activate))};
}
