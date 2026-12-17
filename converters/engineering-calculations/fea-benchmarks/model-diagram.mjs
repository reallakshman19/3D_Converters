const SVG='http://www.w3.org/2000/svg';
export function diagram(doc, kind, input) {
  const append=(parent,name,attrs)=>{const n=doc.createElementNS(SVG,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
  const svg=doc.createElementNS(SVG,'svg');svg.setAttribute('viewBox','0 0 280 170');svg.setAttribute('role','img');
  const platen=kind==='pu-platen';
  svg.setAttribute('aria-label',platen?'Ring cross-section and opposed horizontal platen loads':'Ring cross-section and uniform external pressure');
  const ratio=input.ri/input.ro;
  if(!Number.isFinite(ratio)||ratio<=0||ratio>=1)return svg;
  append(svg,'circle',{cx:140,cy:85,r:55,fill:'#2b536e',stroke:'#9bcbef','stroke-width':2});
  append(svg,'circle',{cx:140,cy:85,r:55*ratio,fill:'#142436',stroke:'#9bcbef','stroke-width':2});
  const angles=[0,45,90,135,180,225,270,315];
  const arrows=platen?(input.P>0?[0,180]:[]):(input.po>0?angles:[]);
  if((platen?input.pressure:input.pi)>0)for(const a of angles){
    const g=append(svg,'g',{transform:`translate(140 85) rotate(${a})`});
    const r=55*ratio;
    append(g,'path',{d:`M ${.62*r} 0 H ${.93*r} M ${.8*r} -3 L ${.93*r} 0 L ${.8*r} 3`,fill:'none',stroke:'#75d5ff','stroke-width':1.5});
  }
  if(platen){
    const a=Number(input.patch_deg)*Math.PI/180;
    for(const sign of [-1,1])if(Number.isFinite(a)&&a>0&&a<=Math.PI/2){
      const x=140+sign*55*Math.cos(a), yy=55*Math.sin(a);
      append(svg,'path',{d:`M ${x} ${85-yy} A 55 55 0 0 ${sign>0?1:0} ${x} ${85+yy}`,fill:'none',stroke:'#facc75','stroke-width':4});
    }
  }
  for(const a of arrows) {
    const g=append(svg,'g',{transform:`translate(140 85) rotate(${a})`});
    append(g,'path',{d:'M 80 0 H 59 M 65 -5 L 59 0 L 65 5',fill:'none',stroke:'#facc75','stroke-width':2});
  }
  return svg;
}
