/**
 * Reads component weights straight from a PSI116 XML and a CII 2019 file, without any app module, so the browser
 * checks compare the v0.45 page and its CII with the source files and not with the app's own output.
 */
const field=(block,name)=>block.match(new RegExp('<'+name+'>([^<]*)</'+name+'>'))?.[1].trim()||'';

/** One row per Node: branch index, type, endpoint, rigid flag, weight in kg, component reference, position. */
export function readSourceNodes(xmlText){
  return [...String(xmlText).matchAll(/<Branch>([\s\S]*?)<\/Branch>/g)].flatMap((branch,index)=>
    [...branch[1].matchAll(/<Node>([\s\S]*?)<\/Node>/g)].map(([,node])=>({
      branch:index,number:Number(field(node,'NodeNumber')),
      type:field(node,'ComponentType').toUpperCase(),endpoint:field(node,'Endpoint'),
      rigid:field(node,'Rigid')==='2',kg:Number(field(node,'Weight')||0),ref:field(node,'ComponentRefNo'),
      position:field(node,'Position').split(/\s+/).map(Number),
    })));
}

/**
 * Rigids, flanges and valves without a source weight, by their end 2, each with the type and distance of the other
 * end. The type decides, not only the Rigid flag: in EF-05 the end 2 of twelve flanges has no Rigid flag.
 * elementKey: an end on an unnumbered node (-1) lies inside the element that ends at the next numbered node.
 */
export function weightlessParts(nodes){
  const types=['RIGID','FLAN','VALV'],key=node=>node.ref+'_'+node.endpoint;
  return nodes.flatMap((node,index)=>{
    if(!types.includes(node.type)||node.endpoint!=='2'||node.kg>0)return [];
    const other=nodes.find(item=>item!==node&&item.branch===node.branch&&item.ref===node.ref);
    const end=nodes.slice(index).find(item=>item.branch===node.branch&&item.number>0);
    return [{key:key(node),elementKey:end?key(end):'',otherType:other?.type||'',
      spanMm:other?Math.hypot(...node.position.map((value,axis)=>value-other.position[axis])):0}];
  });
}

/**
 * The part ends the Run gives a weight to and the source does not, in source order; the review must list exactly these.
 * From the source alone: an element runs from one node to the next. Gaskets are dropped, and so are ends without a
 * number, unless the app numbers them (rigid types, or the first of a branch), and elements of 6 mm or less.
 * An element that is only a blind flange with a source weight gets that weight (Owner 23 Dec 2026), so it is no such part.
 * Nor is an element that stops where a part starts and holds only pipe, fittings and supports: it is pipe in the CII
 * (Owner 23 Dec 2026), unless the Run page's switch is off (plainPipe false).
 */
export function partsWithoutWeight(nodes,{plainPipe=true}={}){
  const types=['RIGID','FLAN','VALV','INST'],found=[];
  const fittings=['PIPE','ATTA','BRAN','ELBO','BEND','REDU','TEE','OLET'];
  let from=null,blind=[],inside=[];
  // A RIGID end is a fitting's when the part's other nodes, wherever they are, are all fittings.
  const isPipe=node=>{
    const same=node.type==='RIGID'?nodes.filter(item=>node.ref&&item.branch===node.branch&&item.ref===node.ref&&item.type!=='RIGID'):[node];
    return same.length>0&&same.every(item=>fittings.includes(item.type));
  };
  const onlyPipe=node=>plainPipe&&from!==null&&node.endpoint==='1'&&(from.endpoint!=='1'||isPipe(from))&&
    [from,...inside].every(item=>!node.ref||item.ref!==node.ref)&&inside.every(isPipe);
  const apart=(a,b)=>Math.hypot(...a.position.map((value,axis)=>value-b.position[axis]));
  // One blind, from one end of the element to the other, with one weight that stands on a node without the Rigid flag.
  const isBlind=node=>{
    const heavy=blind.filter(item=>item.kg>0);
    return heavy.length>0&&heavy.every(item=>item.kg===heavy[0].kg&&!item.rigid)&&blind.every(item=>item.ref===blind[0].ref)&&
      (blind[0].endpoint==='2'||apart(blind[0],from)<=6)&&apart(blind[blind.length-1],node)<=6;
  };
  nodes.forEach((node,index)=>{
    const first=nodes[index-1]?.branch!==node.branch,typed=types.includes(node.type);
    if(first){from=null;blind=[];inside=[];}
    if(node.type==='FBLI'&&!(node.number>0))blind.push(node);
    if(node.type==='GASK')return;
    const mm=from?apart(node,from):0;
    if(!(node.number>0||typed||first)||from&&mm<=6){inside.push(node);return;}
    const blindOnly=from!==null&&(node.endpoint==='1'||node.type==='RIGID')&&isBlind(node);
    const pipe=onlyPipe(node);
    from=node;blind=[];inside=[];
    const rigid=node.rigid||typed&&(node.endpoint==='2'||node.number<0);
    if(mm>0&&rigid&&!(node.kg>0)&&!blindOnly&&!pipe)found.push(node.ref+'_'+node.endpoint);
  });
  return found;
}

/** Source weights that must reach the CII. GASK nodes are left out: the app drops them by a setting, on by default. */
export function sourceWeightsKg(nodes){
  return nodes.filter(node=>node.rigid&&node.kg>0&&node.type!=='GASK').map(node=>node.kg);
}

/** Weights of the CII RIGID section, first value of each line. */
export function ciiRigidWeights(ciiText){
  const lines=String(ciiText).split(/\r?\n/);
  const start=lines.findIndex(line=>line.startsWith('#$ RIGID'));
  if(start<0)return [];
  const end=lines.findIndex((line,index)=>index>start&&line.startsWith('#$'));
  return lines.slice(start+1,end<0?undefined:end).filter(line=>line.trim())
    .map(line=>Number(line.trim().split(/\s+/)[0]));
}

/** Source weights with no CII rigid of the same weight; each CII rigid can answer for one source weight only. */
export function weightsMissingFromCii(sourceKg,ciiWeights,ciiUnitsPerKg){
  const left=[...ciiWeights];
  return sourceKg.filter(kg=>{
    const hit=left.findIndex(value=>Math.abs(value-kg*ciiUnitsPerKg)<0.001*ciiUnitsPerKg);
    if(hit<0)return true;
    left.splice(hit,1);
    return false;
  });
}
