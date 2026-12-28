// Reuse a generated number only at an unambiguous CII station. Two anchors
// may share XYZ and remain separate, for example across a restraint CNode.
export function keepStationIdentity(doc,branches,trace,diag){
  const positions=new Map();
  const key=p=>[p.x,p.y,p.z].join('|');
  for(const a of doc.anchors){
    const station=Number(a.meta?.ciiStationId);
    if(!Number.isSafeInteger(station)||station<=0||!a.point)continue;
    const pos=key(a.point);
    if(!positions.has(pos))positions.set(pos,new Set());
    positions.get(pos).add(station);
  }
  const rows=branches.flatMap(b=>b.rows).filter(r=>r.numbered);
  const groups=new Map(),ambiguous=new Set();
  for(const r of rows){
    const pos=key(r.pos),stations=positions.get(pos);
    if(stations?.size!==1){ambiguous.add(r.number);continue;}
    if(!groups.has(pos))groups.set(pos,[]);
    groups.get(pos).push(r);
  }
  const remap=new Map();
  for(const [pos,group] of groups){
    const ids=new Set(group.map(r=>r.number));
    if(ids.size<2||[...ids].some(id=>ambiguous.has(id)))continue;
    if(rows.some(r=>ids.has(r.number)&&key(r.pos)!==pos))continue;
    const target=group[0].number;
    for(const id of ids)if(id!==target)remap.set(id,target);
    diag('info','CII_STATION_REUSED','Source station '+[...positions.get(pos)][0]+
      ' uses generated node '+target+' across '+ids.size+' branch endpoints.');
  }
  for(const r of rows)r.number=remap.get(r.number)??r.number;
  for(const entry of trace){
    if(typeof entry.node==='number')entry.node=remap.get(entry.node)??entry.node;
    else if(typeof entry.node==='string')entry.node=entry.node.split('/').map(n=>remap.get(+n)??n).join('/');
  }
}
