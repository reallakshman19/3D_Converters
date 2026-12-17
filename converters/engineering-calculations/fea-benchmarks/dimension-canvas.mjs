const NS='http://www.w3.org/2000/svg';
export const fmt=v=>String(Number(v.toPrecision(7)));
export const positive=v=>Number.isFinite(v)&&v>0;
export const mm=v=>v==null?'Enter value':positive(v)?fmt(v)+' mm':'Invalid';
export function svg(parent,tag,attrs={},text){
  const n=parent.ownerDocument.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
  if(text!==undefined)n.textContent=text;
  parent.append(n);return n;
}
export function path(parent,d,css='ring-dim-line'){
  return svg(parent,'path',{d,class:css,fill:'none'});
}
export function dimension(parent,key,name,value,textX,textY,shape,activate){
  const title=name+' · '+value;
  if(shape){
    let layer=parent.querySelector('.ring-dim-guides');
    if(!layer){
      layer=svg(parent,'g',{class:'ring-dim-guides','aria-hidden':'true'});
      const first=parent.querySelector('.ring-dimension');if(first)parent.insertBefore(layer,first);
    }
    // Keep leaders below every label so a later callout cannot mask another control.
    const group=svg(layer,'g',{'data-dim-guide':key});
    path(group,shape,'ring-dim-hit').addEventListener('click',()=>activate(key));
    path(group,shape).setAttribute('pointer-events','none');
  }
  const g=svg(parent,'g',{class:'ring-dimension','data-dimension':key,tabindex:0,role:'button','aria-label':title});
  svg(g,'rect',{x:textX-97,y:textY-26,width:194,height:52,rx:8,class:'ring-callout'});
  svg(g,'text',{x:textX,y:textY,'text-anchor':'middle','dominant-baseline':'middle',style:'font-size:'+Math.min(19,330/title.length)+'px'},title);
  g.addEventListener('click',()=>activate(key));
  g.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(key);}
  });
}
export function dimensionCanvas(host,{viewBox,label,links={}}){
  const canvas=svg(host,'svg',{viewBox,role:'group','aria-label':label,class:'ring-drawing-svg'});
  let active='';
  const highlight=key=>{
    active=key;
    for(const n of canvas.querySelectorAll('[data-dimension],[data-dim-guide]')){
      const id=n.dataset.dimension??n.dataset.dimGuide;
      n.classList.toggle('is-linked',id===key||(links[key]??[]).includes(id));
    }
  };
  return {highlight,redraw(draw){
    canvas.replaceChildren();draw(canvas);highlight(active);
  }};
}
