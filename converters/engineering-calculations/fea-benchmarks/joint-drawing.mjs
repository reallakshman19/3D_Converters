import {dimension,dimensionCanvas,fmt,mm,path,positive,svg} from './dimension-canvas.mjs';

const signed=v=>Number.isFinite(v)?fmt(v)+' mm':'Enter value';
function sketch(c,x,activate){
  const ready=positive(x.length)&&positive(x.depth)&&(x.model!=='gusset'||positive(x.tipDepth));
  const endDepth=x.model==='gusset'&&positive(x.tipDepth)?x.tipDepth:x.depth;
  const s=ready?Math.min(260/x.length,154/Math.max(x.depth,endDepth)):0;
  const l=104,r=ready?l+x.length*s:364,mid=164,a=ready?s*x.depth/2:42,b=ready?s*endDepth/2:42;
  svg(c,'polygon',{points:`${l},${mid-a} ${r},${mid-b} ${r},${mid+b} ${l},${mid+a}`,class:ready?'ring-material':'ring-outline',
    'data-joint-outline':''});
  path(c,`M ${l} ${mid-a-8} V ${mid+a+8}`);
  for(let y=mid-a;y<=mid+a;y+=9)path(c,`M ${l-8} ${y+5} l 8 -5`);
  svg(c,'text',{x:14,y:mid+4,fill:'#c8d9eb','font-size':16},'Fixed root');
  dimension(c,'length','Length',mm(x.length),232,32,ready?`M ${l} ${mid-a} V 62 H ${r} V ${mid-b}`:null,activate);
  dimension(c,'depth','Root depth',mm(x.depth),124,276,ready?`M ${l} ${mid+a} L 124 251`:null,activate);
  dimension(c,'width','Thickness',mm(x.width),423,276,null,activate);
  return {l,r,mid,s,b};
}
function holeView(c,x,{l,mid,s},go){
  const coords=[x.holeX,x.holeY].every(Number.isFinite);
  if(s&&coords&&positive(x.holeRadius)&&x.holeX>x.holeRadius&&
    x.length-x.holeX>x.holeRadius&&x.depth/2-Math.abs(x.holeY)>x.holeRadius){
    const cx=l+x.holeX*s,cy=mid-x.holeY*s,r=x.holeRadius*s;
    svg(c,'circle',{cx,cy,r,class:'ring-bore','data-joint-hole':''});
    if(x.bearingIntegration==='elastic-pin'&&Number.isFinite(x.clearance)&&x.clearance>=0&&x.clearance<x.holeRadius)
      svg(c,'circle',{cx,cy,r:r-x.clearance*s,class:'ring-outline','stroke-dasharray':'3 3'});
    path(c,`M ${cx-6} ${cy} h 12 m -6 -6 v 12`);
  }
  dimension(c,'holeRadius','Radius',mm(x.holeRadius),115,349,null,go);
  dimension(c,'holeX','Center X',signed(x.holeX),371,349,null,go);
  dimension(c,'holeY','Center Y',signed(x.holeY),244,413,null,go);
}
export function bindJointDrawing(host,focus){
  const {highlight,redraw}=dimensionCanvas(host,{viewBox:'0 0 548 456',label:'Interactive joint geometry dimensions'});
  return {highlight,draw(x){redraw(c=>{
    const p=sketch(c,x,focus);
    if(x.model==='hole')holeView(c,x,p,focus);
    if(x.model==='gusset')dimension(c,'tipDepth','Tip depth',mm(x.tipDepth),416,349,p.s?`M ${p.r} ${p.mid+p.b} L 415 324`:null,focus);
    svg(c,'text',{x:18,y:445,fill:'#c8d9eb','font-size':14},'Local +X right · +Y up · not an assembly drawing');
  });}};
}
