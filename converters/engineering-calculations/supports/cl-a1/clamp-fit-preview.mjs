const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export function drawClampFit(host,b,d){
 host.replaceChildren();if(!pos(d.od))return;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),fit=b.actualFit??{},g=b.geometry??{};
 svg.setAttribute('role','img');svg.setAttribute('aria-label','Clamp fit and band dimension schematic');svg.setAttribute('viewBox','0 0 430 225');svg.style.width='min(100%,430px)';host.append(svg);
 const node=(tag,a,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,v);if(text!=null)n.textContent=text;svg.append(n);return n};
 const r=d.od/2,ri=pos(fit.clampID)?fit.clampID/2:null,ro=ri!=null&&pos(g.bandThickness)?ri+g.bandThickness:null,rl=pos(d.linedOD)?d.linedOD/2:null,scale=72/Math.max(r,ri??0,ro??0,rl??0),cx=112,cy=102;
 const circle=(rad,fill,stroke,width)=>node('circle',{cx,cy,r:rad*scale,fill,stroke,'stroke-width':width});
 if(ro!=null)circle(ro,'#91a6b5','#526a7c',1.5);if(ri!=null)circle(ri,'var(--panel)','#526a7c',1.2);if(rl!=null&&rl>r)circle(rl,'#d6ac6c','#a77527',1.2);circle(r,'#c8dce7','#276b91',1.5);
 node('line',{x1:cx-r*scale,y1:cy,x2:cx+r*scale,y2:cy,stroke:'#276b91','stroke-dasharray':'3 2'});
 const txt=(x,y,text,fill='currentColor')=>node('text',{x,y,'font-size':12,fill},text),fmt=v=>pos(v)?Number(v.toPrecision(7)):'Unknown';
 txt(15,20,'Free transverse fit (schematic)');txt(211,45,`Pipe OD: ${fmt(d.od)} mm`);txt(211,67,`Free clamp ID: ${fmt(fit.clampID)} mm`);txt(211,89,`Lined OD: ${fmt(d.linedOD)} mm`);txt(211,111,`Band thickness: ${fmt(g.bandThickness)} mm`);txt(211,133,`Axial band width: ${fmt(g.width)} mm`);
 txt(211,155,`Bolt diameter: ${fmt(fit.boltDiameter)} mm`);txt(211,177,`Split counts: ${b.empirical?.groups?.map(v=>v.count??'?').join(' / ')??'? / ?'}`);
 txt(15,202,'Concentric free-fit dimensions only; not an installed contact or lug model.');txt(15,218,'Split counts and clearances follow the selected input basis.');
}
