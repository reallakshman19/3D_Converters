const NS='http://www.w3.org/2000/svg';
function svg(doc,title){
  const root=doc.createElementNS(NS,'svg');root.setAttribute('viewBox','0 0 320 160');root.setAttribute('role','img');root.setAttribute('aria-label',title);return root;
}
function e(doc,parent,tag,attrs,value){
  const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(value!==undefined)n.textContent=value;parent.append(n);return n;
}
const num=v=>Number(v.toPrecision(4)).toString();
function plot(doc,steps,{x,y,title,axis}){
  const root=svg(doc,title), extent=(k)=>Math.max(1e-12,...steps.map(s=>Math.abs(s[k])));
  const ex=extent(x),ey=extent(y), xy=s=>[170+125*s[x]/ex,73-49*s[y]/ey];
  e(doc,root,'path',{d:'M45 73H295 M170 22V124',stroke:'#728ba2',fill:'none'});
  e(doc,root,'text',{x:10,y:16,fill:'#e4effe','font-size':10},title);
  e(doc,root,'text',{x:4,y:29,fill:'#e4effe','font-size':9},'+'+num(ey));
  e(doc,root,'text',{x:4,y:122,fill:'#e4effe','font-size':9},'−'+num(ey));
  e(doc,root,'text',{x:44,y:143,fill:'#e4effe','font-size':9},'−'+num(ex));
  e(doc,root,'text',{x:210,y:143,fill:'#e4effe','font-size':9},'+'+num(ex)+' '+axis);
  e(doc,root,'polyline',{points:steps.map(s=>xy(s).join(',')).join(' '),stroke:'#facc75','stroke-width':2,fill:'none'});
  steps.forEach((s,i)=>{const [cx,cy]=xy(s);const p=e(doc,root,'circle',{cx,cy,r:3,fill:'#facc75'});e(doc,p,'title',{},'Increment '+(i+1)+': '+num(s[x])+' / '+num(s[y]));});
  return root;
}
function contactMap(doc,row){
  const root=svg(doc,'Open, sticking and sliding points at accepted increment');
  e(doc,root,'circle',{cx:160,cy:69,r:48,fill:'#142436',stroke:'#7490a8'});
  for(const p of row.traction){
    const a=p.angle,s=Array.isArray(p.slipIncrement)?Math.hypot(...p.slipIncrement):Math.abs(p.slipIncrement);
    const label=p.gap>=0||p.normal===0?'Open':s>1e-10?'Sliding':'No slip increment';
    const fill=label==='Open'?'#98a2b3':label==='Sliding'?'#ff9f66':'#75e0b3';
    const n=e(doc,root,'circle',{cx:160+48*Math.cos(a),cy:69-48*Math.sin(a),r:3.5,fill});
    e(doc,n,'title',{},label+' · '+num(a*180/Math.PI)+'° · normal '+num(p.normal)+' N');
  }
  [['#98a2b3','Open'],['#75e0b3','No slip increment'],['#ff9f66','Sliding']].forEach(([fill,name],i)=>{const x=[30,92,236][i];e(doc,root,'circle',{cx:x,cy:136,r:3.7,fill});e(doc,root,'text',{x:x+7,y:140,fill:'#e4effe','font-size':10},name);});
  return root;
}
export function slipFigure(doc,result,vector,{torqueInNm=false,initialStep}={}){
  const wrap=doc.createElement('div');
  const rows=result?.history?.filter(r=>r.accepted)??[];
  if(!rows.length){wrap.textContent=result?.warning?'No service increment was accepted.':'Run the selected case to see its signed response history.';return wrap;}
  const torqueRows=torqueInNm?rows.map(s=>({...s,torque:s.torque/1000})):rows;
  wrap.append(plot(doc,torqueRows,{x:'rotation',y:'torque',title:'Torque ('+(torqueInNm?'N·m':'N·mm')+') vs signed rotation',axis:'rad'}));
  if(vector)wrap.append(plot(doc,rows,{x:'axial',y:'axialForce',title:'Axial force (N) vs displacement',axis:'mm'}));
  const label=doc.createElement('label');label.textContent='Inspect accepted increment ';
  const select=doc.createElement('select');label.append(select);wrap.append(label);
  rows.forEach((r,i)=>{const option=doc.createElement('option');option.value=i;option.textContent=`${i+1}: ${num(r.rotation)} rad`+(vector?' · '+num(r.axial)+' mm':'');select.append(option);});
  const contact=doc.createElement('div');wrap.append(contact);
  select.value=Number.isInteger(initialStep)&&initialStep>=0&&initialStep<rows.length?initialStep:rows.length-1;
  const draw=()=>contact.replaceChildren(contactMap(doc,rows[Number(select.value)]));
  select.onchange=draw;draw();return wrap;
}
