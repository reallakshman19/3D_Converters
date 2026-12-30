// Stable source identities for reviewed native transactions; never infer a
// physical match from geometry or reuse a mutable native element ordinal as a UID.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pointerEntries=e=>Object.entries(e.pointers||{}).sort(([a],[b])=>a.localeCompare(b));
function elementEqual(a,b){
  return !!a&&!!b&&a.from===b.from&&a.to===b.to&&same(pointerEntries(a),pointerEntries(b));
}
function verifyRecords(elements){
  if(!Array.isArray(elements)||!elements.length||elements.some((e,i)=>e.record!==i+1||
    !Number.isSafeInteger(e.from)||!Number.isSafeInteger(e.to)||e.from<=0||e.to<=0||e.from===e.to))
    throw Error('Invalid native lineage record ordering or endpoints');
}
function verifyLineage(lineage,elements){
  verifyRecords(elements);
  if(lineage.records.length!==elements.length||new Set(lineage.records.map(r=>r.uid)).size!==elements.length)
    throw Error('Invalid native record lineage cardinality');
  for(const [i,e] of elements.entries()){
    const r=lineage.records[i];
    if(r.record!==e.record||r.from!==e.from||r.to!==e.to||!r.uid)throw Error('Native record lineage witness differs '+e.record);
  }
  const nodes=new Map(lineage.nodes.map(n=>[n.node,n.uid]));
  const physical=new Set(elements.flatMap(e=>[e.from,e.to]));
  if(nodes.size!==physical.size||lineage.nodes.length!==nodes.size||new Set(nodes.values()).size!==nodes.size||
    [...physical].some(n=>!nodes.get(n)))throw Error('Invalid native node lineage');
}
function make(project,revision,elements,entry,oldNodes=[],formerNodes=[]){
  verifyRecords(elements);
  const previous=new Map(oldNodes.map(n=>[n.node,n.uid])),ever=new Set(formerNodes);
  const stationIds=[...new Set(elements.flatMap(e=>[e.from,e.to]))].sort((a,b)=>a-b);
  const nodes=stationIds.map(node=>({node,uid:previous.get(node)||project+':N'+node+'@'+revision}));
  const byNode=new Map(nodes.map(n=>[n.node,n.uid]));
  const records=elements.map((e,i)=>({record:e.record,uid:entry[i].uid,parents:entry[i].parents||[],
    from:e.from,to:e.to,fromUid:byNode.get(e.from),toUid:byNode.get(e.to)}));
  const result={schema:'cii-native-physical-lineage/v1',project,revision,records,nodes,
    everNodeNumbers:[...new Set([...ever,...stationIds])].sort((a,b)=>a-b)};
  verifyLineage(result,elements);return result;
}
export function initialNativeLineage(project,elements){
  if(!/^[0-9a-f]{64}$/i.test(project))throw Error('Invalid native project digest');
  return make(project,'R0',elements,elements.map(e=>({uid:project+':E'+e.record+'@R0'})));
}
function assertElement(actual,expected,message){
  if(!elementEqual(actual,expected))throw Error('Native lineage '+message);
}
function unionPointers(a,b){
  const entries=[...pointerEntries(a),...pointerEntries(b)];
  if(new Set(entries.map(([k])=>k)).size!==entries.length)throw Error('Ambiguous native pointer lineage');
  return Object.fromEntries(entries);
}
export function nextNativeLineage(prior,before,after,revision,report,{ancestor=null,ancestorElements=null}={}){
  verifyLineage(prior,before);verifyRecords(after);
  if(!/^R\d+$/.test(revision)||Number(revision.slice(1))!==Number(prior.revision.slice(1))+1)
    throw Error('Invalid native lineage revision order');
  const changes=report.changes||[],split=changes.find(c=>c.kind==='split'),merge=changes.find(c=>c.kind==='merge');
  const removed=new Set(changes.filter(c=>c.kind==='remove').map(c=>c.record));
  const entry=[],expected=[];
  if(merge){
    if(!ancestor||!ancestorElements||split||removed.size)throw Error('Verified inverse split needs ancestor lineage');
    verifyLineage(ancestor,ancestorElements);
    if(after.length!==ancestorElements.length||after.some((e,i)=>!elementEqual(e,ancestorElements[i])))
      throw Error('Merged native records differ from verified ancestor');
    const result=make(prior.project,revision,after,ancestor.records,ancestor.nodes,prior.everNodeNumbers);
    return {...result,restoredFromRevision:ancestor.revision};
  }
  if(split&&removed.size)throw Error('Mixed split/removal lineage not qualified');
  for(const [i,old] of before.entries()){
    const r=prior.records[i];
    if(removed.has(old.record))continue;
    if(split&&split.record===old.record){
      const left=after[expected.length],right=after[expected.length+1];
      if(!left||!right||left.from!==old.from||left.to!==split.newNode||right.from!==split.newNode||right.to!==old.to||
        !same(pointerEntries({pointers:unionPointers(left,right)}),pointerEntries(old)))
        throw Error('Split native child ownership differs');
      expected.push(left,right);
      entry.push({uid:r.uid+'/'+revision+'L',parents:[r.uid]},{uid:r.uid+'/'+revision+'R',parents:[r.uid]});
    }else if(report.join?.record===old.record){
      const next=before[i+1],other=prior.records[i+1],choice=report.join;
      if(!next||!removed.has(next.record)||choice.node!==old.to||next.from!==old.to||choice.from!==old.from||choice.to!==next.to)
        throw Error('Join native parent ownership differs');
      expected.push({...old,to:next.to,pointers:unionPointers(old,next)});
      entry.push({uid:prior.project+':JOIN'+old.record+'@'+revision,parents:[r.uid,other.uid]});
    }else {expected.push(old);entry.push(r);}
  }
  if(expected.length!==after.length)throw Error('Native lineage record count differs');
  for(const [i,e] of expected.entries())assertElement(after[i],e,'endpoint/pointer identity differs at record '+(i+1));
  const result=make(prior.project,revision,after,entry,prior.nodes,prior.everNodeNumbers);
  const retained=new Set(result.records.map(r=>r.uid));
  return {...result,tombstones:prior.records.filter(r=>!retained.has(r.uid)).map(r=>r.uid)};
}

// Rebuild the lineage from every checksum-validated native revision, including
// legacy histories without a lineage file. Never guess arbitrary ordinal shifts.
const jsonFile=(files,path)=>{
  const bytes=files.get(path);
  if(!bytes)throw Error('Native lineage archive missing '+path);
  return JSON.parse(new TextDecoder().decode(bytes));
};
export function loadNativeLineage(files,project,revision){
  if(!/^R\d+$/.test(revision))throw Error('Invalid lineage archive revision');
  const target=Number(revision.slice(1)),cache=new Map();
  for(let i=0;i<=target;i++){
    const rev='R'+i,elements=jsonFile(files,rev+'/elements.json').elements;
    let lineage;
    if(i===0)lineage=initialNativeLineage(project,elements);
    else{
      const entry=jsonFile(files,rev+'/revision.json'),parent=cache.get(entry.parent);
      if(entry.rev!==rev||entry.parent!=='R'+(i-1)||!parent)throw Error('Native lineage archive parent mismatch');
      const merge=entry.report?.changes?.some(c=>c.kind==='merge');
      const ancestor=merge&&cache.get(jsonFile(files,entry.parent+'/revision.json').parent);
      lineage=nextNativeLineage(parent.lineage,parent.elements,elements,rev,entry.report||{},
        {ancestor:ancestor?.lineage,ancestorElements:ancestor?.elements});
    }
    if(files.has(rev+'/native-lineage.json')&&!same(lineage,jsonFile(files,rev+'/native-lineage.json')))
      throw Error('Archived native lineage differs from verified revision '+rev);
    cache.set(rev,{lineage,elements});
  }
  return {current:cache.get(revision),cache};
}
