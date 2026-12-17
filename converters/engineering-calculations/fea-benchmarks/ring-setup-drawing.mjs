import {positive,mm,svg,path,dimension,dimensionCanvas} from './dimension-canvas.mjs';
function crossSection(canvas,x,activate){
  const od=positive(x.od),valid=od&&positive(x.wall)&&x.wall<x.od/2;
  const r=94, inner=valid?r*(1-2*(x.wall/x.od)):null;
  const cx=280,cy=162;
  path(canvas,'M 167 162 H 393 M 280 62 V 262','ring-centerline');
  if(od)svg(canvas,'circle',{cx,cy,r,class:valid?'ring-material':'ring-outline'});
  if(valid)svg(canvas,'circle',{cx,cy,r:inner,class:'ring-bore','data-bore-radius':inner});
  const rim=cx+r, inside=cx+(inner??r);
  dimension(canvas,'od','OD',mm(x.od),280,28,od?'M 186 61 V 85 M 374 61 V 85 M 186 65 H 374 M 193 61 L 186 65 L 193 69 M 367 61 L 374 65 L 367 69':null,activate);
  const wallValue=x.wall!=null&&od&&x.wall>=x.od/2?'Invalid':mm(x.wall);
  dimension(canvas,'wall','Wall',wallValue,450,98,valid?`M ${inside} 152 V 168 M ${rim} 152 V 168 M ${inside} 162 H ${rim} L 425 114`:null,activate);
  dimension(canvas,'id','ID',valid?mm(x.od-2*x.wall):'Not derived',280,289,valid?`M ${cx-inner} 162 V 269 M ${inside} 162 V 269 M ${cx-inner} 264 H ${inside}`:null,activate);
}
function sideView(canvas,x,activate){
  const valid=positive(x.od)&&positive(x.width)&&positive(x.wall)&&x.wall<x.od/2;
  if(valid){
    const scale=Math.max(x.width/290,x.od/146);
    const w=x.width/scale,h=x.od/scale,t=x.wall/scale;
    const l=280-w/2,r=280+w/2,y=177-h/2;
    svg(canvas,'rect',{x:l,y,width:w,height:h,class:'ring-material'});
    svg(canvas,'rect',{x:l,y:y+t,width:w,height:h-2*t,class:'ring-bore'});
    dimension(canvas,'width','Width',mm(x.width),280,32,`M ${l} 63 V ${y} M ${r} 63 V ${y} M ${l} 69 H ${r}`,activate);
  }else dimension(canvas,'width','Width',mm(x.width),280,32,null,activate);
}
export function bindRingDrawing(host,activate){
  const {highlight,redraw}=dimensionCanvas(host,{viewBox:'0 0 560 320',label:'Interactive pipe ring dimensions',links:{id:['od','wall']}});
  return {highlight,draw(input,side){redraw(canvas=>(side?sideView:crossSection)(canvas,input,activate));}};
}
