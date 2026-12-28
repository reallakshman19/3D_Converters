// Rotatable projection of the baseline axes. Coincident stations stay distinct.
export function inspect(container,graph){
  const points=new Map(graph.anchors.map(a=>[a.id,a.point]));
  const axes=graph.segments.filter(s=>s.type!=='SUPPORT_ASSOCIATION')
    .map(s=>[s.componentId,points.get(s.startAnchorId),points.get(s.endAnchorId)]).filter(([,a,b])=>a&&b);
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=1200;canvas.height=360;
  canvas.style.cssText='display:block;width:100%;cursor:grab;touch-action:none;background:#081320;border-radius:8px';
  const caption=document.createElement('div');
  caption.style.cssText='font-size:13px;color:#abd6fe;margin:6px 0';
  container.append(canvas,caption);
  let yaw=.62,pitch=.48,id='',zoom=1;
  function project({x,y,z}){
    const forward=x*Math.sin(yaw)+y*Math.cos(yaw);
    return [x*Math.cos(yaw)-y*Math.sin(yaw),forward*Math.sin(pitch)-z*Math.cos(pitch)];
  }
  function draw(){
    ctx.clearRect(0,0,1200,360);
    const projected=axes.map(([k,a,b])=>[k,project(a),project(b)]);
    const target=projected.find(([k])=>id===k);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const [,a,b] of projected)for(const [x,y] of [a,b]){
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    }
    const cx=target?(target[1][0]+target[2][0])/2:(x0+x1)/2;
    const cy=target?(target[1][1]+target[2][1])/2:(y0+y1)/2;
    const scale=zoom*Math.min(1080/Math.max(1,x1-x0),300/Math.max(1,y1-y0));
    for(const [k,a,b] of [...projected,...(target?[target]:[])]){
      ctx.strokeStyle=k===id?'#ffb345':'#7dc6ea';ctx.lineWidth=k===id?7:2;
      ctx.beginPath();ctx.moveTo(600+(a[0]-cx)*scale,180+(a[1]-cy)*scale);
      ctx.lineTo(600+(b[0]-cx)*scale,180+(b[1]-cy)*scale);ctx.stroke();
    }
    if(target){ctx.beginPath();ctx.arc(600,180,18,0,Math.PI*2);ctx.stroke();}
    caption.textContent=(target?'Baseline · '+id:'Baseline axes')+' · drag to rotate · wheel to zoom · double-click to fit';
  }
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){yaw+=e.movementX*.01;pitch+=e.movementY*.01;draw();}};
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.25,Math.min(5000,zoom*Math.exp(-e.deltaY*.002)));draw();};
  canvas.ondblclick=()=>{id='';zoom=1;draw();};
  draw();
  return key=>{id=key;zoom=2;draw();};
}
