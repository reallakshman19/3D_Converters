// CII loops can have measured deltas inconsistent with a single closed drawing.
// Bind a residual to both original station IDs and a unique, unchanged PSI span.
const diff=(a,b)=>[b.x-a.x,b.z-a.z,a.y-b.y];
const near=(a,b,tol)=>Math.hypot(...a.map((v,i)=>v-b[i]))<=tol;
const valid=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function loopVectors(doc,branches){
  if(doc.header?.axes?.source?.up!=='+Y')return [];
  const links=[];
  for(const b of branches){
    const rows=b.rows.filter(r=>r.numbered);
    for(let i=1;i<rows.length;i++)links.push([rows[i-1],rows[i]]);
  }
  const plans=[];
  for(const d of doc.diagnostics||[]){
    if(d.code!=='CII_UXML_DISPLAY_RESIDUAL'||!valid(d.sourceDeltaMm)||!valid(d.displayDeltaMm)||
      !Number.isFinite(d.gapMm)||Math.abs(Math.hypot(...d.sourceDeltaMm.map((v,i)=>v-d.displayDeltaMm[i]))-d.gapMm)>.00001)continue;
    const owners=doc.components.filter(c=>c.rawAttributes?.['CII-ELEMENT']===d.element&&['PIPE','RIGID','REDUCER'].includes(c.rawAttributes?.['CII-ELEMENT-TYPE']));
    if(owners.length!==1)continue;
    const c=owners[0],raw=c.rawAttributes;
    if(raw['CII-FROM-NODE']!==d.affectedNodes?.[0]||raw['CII-TO-NODE']!==d.affectedNodes?.[1])continue;
    const [a,b]=c.anchorIds.map(k=>doc.anchors.find(x=>x.id===k)?.point);
    if(!a||!b||!near(diff(a,b),d.displayDeltaMm,.000005))continue;
    const same=(x,y)=>near(diff(x,y),[0,0,0],.000005);
    const matches=links.filter(([x,y])=>same(x.pos,a)&&same(y.pos,b)||same(x.pos,b)&&same(y.pos,a));
    if(matches.length!==1)continue;
    const [x,y]=matches[0],sign=same(x.pos,a)?1:-1;
    plans.push({id:c.id,from:x.number,to:y.number,display:d.displayDeltaMm.map(v=>sign*v),source:d.sourceDeltaMm.map(v=>sign*v)});
  }
  return plans;
}
export function applyLoopVectors(text,plans){
  const nl=text.includes('\r\n')?'\r\n':'\n',lines=text.split(nl);
  const start=lines.findIndex(l=>l.trim()==='#$ ELEMENTS')+1;
  const end=lines.findIndex(l=>l.trim()==='#$ AUX_DATA');
  const applied=[];
  if(!start||end<start||(end-start)%15)return {text,applied};
  for(const plan of plans){
    const hits=[];
    for(let i=start;i<end;i+=15){
      const row=lines[i].slice(2,67).match(/.{13}/g)?.map(Number);
      if(row?.[0]===plan.from&&row[1]===plan.to&&near(row.slice(2),plan.display,.002))hits.push(i);
    }
    if(hits.length!==1||!Math.hypot(...plan.source))continue;
    const fields=plan.source.map(x=>x.toExponential(6).replace(/e([+-])(\d+)$/,(_,s,n)=>'E'+s+n.padStart(2,'0')).padStart(13));
    if(fields.some((s,i)=>s.length!==13||+s!==plan.source[i]))continue;
    const i=hits[0];
    lines[i]=lines[i].slice(0,28)+fields.join('')+lines[i].slice(67);
    applied.push(plan);
  }
  return {text:lines.join(nl),applied};
}
