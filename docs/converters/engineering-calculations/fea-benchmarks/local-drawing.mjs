import {dimension,dimensionCanvas,fmt,mm,path,positive,svg} from './dimension-canvas.mjs';

const label=(c,x,y,t)=>svg(c,'text',{x,y,fill:'#c8d9eb','text-anchor':'middle','font-size':15},t);
function scaleStrip(x){
  if(!positive(x.length)||!positive(x.depth))return null;
  const s=Math.min(244/x.length,116/x.depth);
  return {end:130+x.length*s,top:146-x.depth*s/2,bottom:146+x.depth*s/2};
}
function elevation(c,x,p,go){
  const {end=374,top=102,bottom=190}=p??{};
  if(p)svg(c,'rect',{x:130,y:top,width:end-130,height:bottom-top,class:'ring-material','data-local-strip':''});
  else svg(c,'rect',{x:130,y:top,width:end-130,height:bottom-top,class:'ring-outline','stroke-dasharray':'5 4'});
  path(c,`M 130 ${top-8} V ${bottom+8}`,'ring-dim-line');
  for(let y=top;y<=bottom+2;y+=8)path(c,`M 123 ${y+5} L 130 ${y}`);
  label(c,71,151,'Fixed root');
  label(c,474,126,'Free end');
  label(c,474,151,'+X right');
  label(c,474,174,'+Y up');
  dimension(c,'length','Length',mm(x.length),250,33,p?`M 130 ${top} V 65 H ${end} V ${top}`:null,go);
  dimension(c,'depth','Depth',mm(x.depth),452,220,p?`M ${end} ${top} H ${end+12} V ${bottom} H ${end} M ${end+12} ${bottom} L 430 200`:null,go);
}
function endSection(c,x,activate){
  const valid=positive(x.depth)&&positive(x.width);
  let guide=null;
  if(valid){
    const scale=Math.min(138/x.width,56/x.depth),w=x.width*scale,h=x.depth*scale,l=174-w/2,r=174+w/2,y=285-h/2;
    svg(c,'rect',{x:l,y,width:w,height:h,class:'ring-material','data-local-end':''});
    guide=`M ${l} ${y} V 251 H ${r} V ${y} M ${r} 251 L 312 285`;
  }
  label(c,60,290,'End section');
  dimension(c,'width','Width',mm(x.width),411,294,guide,activate);
}
function loadTags(c,x,activate){
  for(const [i,[key,name,unit]] of [['Fx','Fx','N'],['Fy','Fy','N'],['M','Mz','N·mm']].entries()){
    const value=x[key]===null?'Enter value':fmt(x[key])+' '+unit;
    // Keep touch targets readable without overlapping adjacent load labels.
    if(i===0)dimension(c,key,name,value,150,368,null,activate);
    if(i===1)dimension(c,key,name,value,410,368,null,activate);
    if(i===2)dimension(c,key,name,value,280,433,null,activate);
  }
  label(c,280,331,'Signed tip actions · +Mz counterclockwise');
}
export function bindLocalDrawing(host,activate){
  const {highlight,redraw}=dimensionCanvas(host,{viewBox:'0 0 560 475',label:'Interactive local strip dimensions and loads'});
  return {highlight,draw(x){redraw(c=>{
    elevation(c,x,scaleStrip(x),activate);endSection(c,x,activate);loadTags(c,x,activate);
  });}};
}
