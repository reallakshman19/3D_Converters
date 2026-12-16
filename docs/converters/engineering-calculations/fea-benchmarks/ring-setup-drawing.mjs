const NS='http://www.w3.org/2000/svg';
const fmt=v=>String(Number(v.toPrecision(7)));
const positive=v=>Number.isFinite(v)&&v>0;
const mm=v=>v==null?'Enter value':positive(v)?fmt(v)+' mm':'Invalid';
function svg(parent,tag,attrs={},text){
  const n=parent.ownerDocument.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
  if(text!==undefined)n.textContent=text;
  parent.append(n);return n;
}
function path(parent,d,css='ring-dim-line'){
  return svg(parent,'path',{d,class:css,fill:'none'});
}
function dimension(parent,key,name,value,textX,textY,shape,activate){
  const title=name+' · '+value;
  const g=svg(parent,'g',{class:'ring-dimension','data-dimension':key,tabindex:0,role:'button','aria-label':title});
  if(shape){
    path(g,shape,'ring-dim-hit');
    path(g,shape);
  }
  svg(g,'rect',{x:textX-97,y:textY-26,width:194,height:52,rx:8,class:'ring-callout'});
  svg(g,'text',{x:textX,y:textY,'text-anchor':'middle','dominant-baseline':'middle'},title);
  g.addEventListener('click',()=>activate(key));
  g.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(key);}
  });
}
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
  const canvas=svg(host,'svg',{viewBox:'0 0 560 320',role:'group','aria-label':'Interactive pipe ring dimensions',class:'ring-drawing-svg'});
  let active='';
  const highlight=key=>{
    active=key;
    for(const n of canvas.querySelectorAll('[data-dimension]')){
      n.classList.toggle('is-linked',n.dataset.dimension===key||(key==='id'&&['od','wall'].includes(n.dataset.dimension)));
    }
  };
  return {highlight,draw(input,side){
    canvas.replaceChildren();
    (side?sideView:crossSection)(canvas,input,activate);
    highlight(active);
  }};
}
