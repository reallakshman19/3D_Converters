/** Observations of the existing v0.6 pipeline; never writes engineering XML. */
import {inventoryRestraintAudit,restraintAuditConfig} from './xml-cii-restraint-audit.js';
import {inventoryActiveSourceSupports} from './xml-cii-active-restraint-coverage.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const elements=(node,tag)=>[...(node?.childNodes||[])].filter(n=>n.nodeType===1&&n.nodeName.replace(/^.*:/,'')===tag);
const value=(node,tag)=>elements(node,tag)[0]?.textContent?.trim()||'';
const fields=['Type','Stiffness','Gap','Friction','DirectionCosineX','DirectionCosineY','DirectionCosineZ'];
const sourceCache=new WeakMap();
const parse=text=>{
  const document=new DOMParser().parseFromString(text,'application/xml');
  if(document.getElementsByTagName('parsererror').length)throw Error('ACTIVE_AUDIT_XML_PARSE');
  return document;
};

export function activeAuditNode(node) {
  let branch=node.parentNode;
  while(branch&&branch.nodeName?.replace(/^.*:/,'')!=='Branch')branch=branch.parentNode;
  let root=node;
  while(root.parentNode)root=root.parentNode;
  const branches=[...(root.getElementsByTagName('Branch')||[])];
  return {target:{branch:value(branch,'Branchname'),branchOccurrenceIndex:branches.indexOf(branch),
    sourceNodeOrdinal:elements(branch,'Node').indexOf(node),nodeNumber:value(node,'NodeNumber'),
    nodeName:value(node,'NodeName'),componentRefNo:value(node,'ComponentRefNo'),position:value(node,'Position')},
    restraints:elements(node,'Restraint').map(r=>Object.fromEntries(fields.map(k=>[k,value(r,k)])))};
}

export function createActiveRestraintJournal(job) {
  return {schema:'XMLCII.ActiveRestraintJournal.v1',sourceText:job.sourceText,
    stagedJsonText:job.stagedJsonText||'',configJson:job.supportConfigJson||'{}',
    sourceCensus:inventoryActiveSourceSupports(job.stagedJsonText),
    original:inventoryRestraintAudit(parse(job.sourceText)),stages:[],events:[]};
}

export function recordActiveRestraintStage(journal,name,xmlText,details={}) {
  const context=details.config?{...details,config:{...restraintAuditConfig(details.config),
    ...(details.config.defaultXmlSupportType?{defaultXmlSupportType:details.config.defaultXmlSupportType}:{})}}:details;
  if(journal)journal.stages.push({name,xmlText,nodes:inventoryRestraintAudit(parse(xmlText)),details:copy(context)});
}

export function recordActiveRestraintWrite(journal,before,node,details) {
  if(journal)journal.events.push(copy({...details,before,after:activeAuditNode(node)}));
}

export function activeAuditSource(journal,member,decision) {
  const path=member?.path||member?.sourcePath||'';
  if(!sourceCache.has(journal))sourceCache.set(journal,JSON.parse(journal.stagedJsonText||'null'));
  const tokens=String(path).match(/\$|\.[A-Za-z_][A-Za-z_0-9]*|\[\d+\]/g)||[];
  let original;
  if(tokens.join('')===path&&tokens.shift()==='$')original=tokens.reduce((object,key)=>
    object?.[key[0]==='.'?key.slice(1):Number(key.slice(1,-1))],sourceCache.get(journal));
  return {path,name:original?.attributes?.NAME||original?.name||member?.name||'',
    fields:copy(original?.attributes||{}),decision};
}

// E5c (Owner 1 Dec 2026): with the UXML route on, step 10's Enriched XML gives a joined node its "|" name history
// ("PS-171034.1|PS-171034.6"); the node's own name and reference are the first part, which is what earlier stages hold.
// Review of PR 449: only one side may carry the history; "A|B" and "A|C" are two nodes, as before.
const sameText=(a,b)=>{
  const x=String(a??''),y=String(b??'');
  if(x===y)return true;
  return x.includes('|')!==y.includes('|')&&x.split('|')[0]===y.split('|')[0];
};

function sameIdentity(a,b) {
  return a.branchOccurrenceIndex===b.branchOccurrenceIndex&&a.branch===b.branch&&a.position===b.position&&
    sameText(a.nodeName,b.nodeName)&&sameText(a.componentRefNo,b.componentRefNo);
}

function corresponding(rows,target) {
  const possible=rows.filter(row=>sameIdentity(row.target,target));
  const numbered=possible.filter(row=>row.target.nodeNumber===target.nodeNumber);
  if(numbered.length===1)return numbered[0];
  // Renumbering may preserve an exact original name/reference and position.
  return (target.nodeName||target.componentRefNo)&&possible.length===1?possible[0]:null;
}

function origin(journal,row,restraint,ordinal) {
  for(let i=journal.stages.length-1;i>=0;i--) {
    const stage=journal.stages[i],current=corresponding(stage.nodes,row.target);
    const prior=corresponding(i?journal.stages[i-1].nodes:journal.original,row.target);
    if(!current?.restraints.some(r=>equal(r,restraint)))continue;
    if(prior?.restraints.some(r=>equal(r,restraint)))continue;
    const event=[...journal.events].reverse().find(e=>e.stage===stage.name&&
      sameIdentity(e.after.target,row.target)&&e.after.target.nodeNumber===current.target.nodeNumber&&
      equal(e.after.restraints[ordinal],restraint));
    const contributor=event?.sources?.find(source=>source.outputOrdinals?.includes(ordinal));
    return {stage:stage.name,event,contributor,details:stage.details};
  }
  return null;
}

// Attribute an observed writer transfer only. Never infer a design direction
// from the default axis configuration or pair multiple possible sources.
export function existingAxisTransfer(original,selected,ordinal,after) {
  const event=selected?.event, entry=event?.entries?.[ordinal], prior=original?.restraints?.[ordinal];
  if (selected?.stage!=='parent-enrichment'||event?.method!=='unmatched'||ordinal!==0||
      original?.restraints?.length!==1||event.entries?.length!==1||
      !entry?.fromExistingRestraint||entry.directionMode!=='from-xml'||
      !equal(event.before?.restraints,[prior])||!equal(event.after?.restraints,[after])||
      !/^[XYZ]$/.test(prior.Type)||!/^[XYZ]$/.test(after.Type)||prior.Type===after.Type||
      entry.type!==after.Type) return false;
  return ['Gap','Friction','Stiffness'].every(k=>prior[k]===after[k]&&entry[k.toLowerCase()]===prior[k]) &&
    ['X','Y','Z'].every(k=>{
      const name='DirectionCosine'+k, expected=Number(k===after.Type);
      return !prior[name] && !!after[name] && Number(after[name])===expected &&
        entry.direction?.[k.toLowerCase()]===expected;
    });
}

function record(journal,row,original,after,ordinal,used) {
  let beforeOrdinal=original?.restraints.findIndex((r,i)=>!used.has(i)&&equal(r,after))??-1;
  const preserved=beforeOrdinal>=0;
  if(beforeOrdinal<0)beforeOrdinal=original?.restraints.findIndex((r,i)=>!used.has(i)&&r.Type===after.Type)??-1;
  if(beforeOrdinal>=0)used.add(beforeOrdinal);
  const before=original?.restraints[beforeOrdinal]||null;
  const selected=origin(journal,row,after,ordinal),member=selected?.contributor;
  const policy=selected?.event?.policy;
  // A parent pass may complete blank numeric fields without changing
  // a unique original restraint type. Keep each field's actual authority.
  const event=selected?.event;
  const inherited=!preserved && before?.Type && before.Type===after.Type &&
    selected?.stage==='parent-enrichment' && event?.method==='unmatched' &&
    event.entries?.[ordinal]?.fromExistingRestraint===true &&
    original.restraints.filter(r=>r.Type===before.Type).length===1 &&
    equal(event.before?.restraints?.[ordinal],before) &&
    fields.every(name=>!before[name] || before[name]===after[name]);
  const transfer=!before && existingAxisTransfer(original,selected,ordinal,after);
  const prior=transfer?original.restraints[ordinal]:before;
  const source=transfer?{kind:'original-xml-axis-transfer',restraintOrdinal:ordinal,originalType:prior.Type}:
    inherited?{kind:'original-xml-completed',restraintOrdinal:beforeOrdinal}:
    preserved?{kind:'original-xml',restraintOrdinal:beforeOrdinal}:
    policy?.authority==='component-default-rest'?{kind:'config-default',corroboratingMembers:selected.event.sources}:
    policy?.authority==='staged-json-rest'&&selected.event.sources.length?
      {kind:'staged-json-group',members:selected.event.sources}:
    member?{kind:'staged-json',member:{path:member.path,name:member.name,fields:member.fields}}:
    {kind:selected?.stage==='atta-default'?'config-default':'pipeline-stage'};
  const decision=transfer?{source:'original-xml',rule:{id:'existing-axis-transfer',from:prior.Type,to:after.Type}}:
    inherited?{source:'original-xml',rule:{id:'complete-existing-restraint-fields'}}:
    preserved?{source:'original-xml',rule:{id:'preserve-original-xml'}}:
    policy?{source:policy.authority,rule:{id:'decideMissingStagedRestRestraint',reason:policy.reason,
      observedSupportTypes:policy.supportTypes},inputs:selected.event.policyInputs}:
    member?.decision||{source:selected?.stage||'unresolved',rule:{id:selected?.stage||'unresolved'}};
  return {id:`${row.target.branchOccurrenceIndex}:${row.target.sourceNodeOrdinal}:${ordinal}`,
    target:row.target,originalTarget:original?.target||null,restraintOrdinal:ordinal,
    disposition:preserved?'PRESERVED':before?'REPLACED':'ADDED',source,decision,before,after,
    identity:original?'EXACT_ORIGINAL_IDENTITY':'NO_UNIQUE_ORIGINAL_IDENTITY',
    trace:selected?{stage:selected.stage,event:selected.event||null,details:selected.details}:null,
    fields:fields.map(name=>({name,before:before?.[name]??null,after:after[name],
      evidence:fieldEvidence(name,prior,preserved||(transfer&&['Stiffness','Gap','Friction'].includes(name))||(inherited&&!!before[name]),selected,decision,member,ordinal)}))};
}

function fieldEvidence(name,before,preserved,selected,decision,member,ordinal) {
  if(preserved)return {authority:'original-xml',raw:before[name]};
  // A JSON member can decide the semantic kind without authoring stiffness,
  // friction or direction. Record the writer's inputs without relabelling
  // generated profile/default numbers as source engineering intent.
  const authority={Type:'kind-to-XML-profile/config',Stiffness:'writer-stiffness-policy',
    Gap:'writer-gap-policy',Friction:'writer-friction-policy'}[name]||'writer-direction-policy';
  const entry=selected?.event?.entries?.[ordinal]||null;
  return {authority,...(name==='Type'?{semanticAuthority:decision.source||null}:{}),
    raw:name==='Type'?decision.rule?.matchEvidence?.value??decision.rule?.value??null:
      name==='Gap'?entry?.cmpSupGap||null:null,
    sourceValues:member?.fields||selected?.event?.sources||null,requestedEntry:entry,
    producerStage:selected?.stage||'unresolved',
    writerBefore:selected?.event?.before||null,configuration:selected?.details?.config||null};
}

// J plan (Owner 2 Dec 2026): with the UXML route on, the short drop moves a dropped node's supports to the node before,
// and the end join moves a loose end onto its partner; the route names, by support id, the source rows each row's
// supports came from (journal.carried: [{to, from: [target]}], the targets of rows before the drop and join). A support
// found there is the source's support, carried. A dropped node's support equal to one the node before already had is
// merged into it (the CII has one support there): it is recorded against that support, as today's route recorded both
// nodes against the one support the engine kept. Only a source support no row carries is removed. Without
// journal.carried (today's route) nothing changes.
// Review of PR 454 S1: each row named comes with its supports just before the drop and join (journal.carried:
// [{to, from: [{target, restraints, gone}]}]); a source support counts as carried only when that row still had it then
// (one the supports stage removed or replaced stays removed), and only a gone (dropped) row's support is merged.
function carriedOriginals(journal,row,original) {
  const out=new Map();
  for(const f of (journal.carried||[]).filter(c=>sameIdentity(c.to,row.target)&&c.to.nodeNumber===row.target.nodeNumber).flatMap(c=>c.from)) {
    const o=corresponding(journal.original,f.target);
    if(o&&o!==original&&!out.has(o))out.set(o,{reached:f.restraints||[],gone:f.gone===true});
  }
  return out;
}

export function activeRestraintRecords(journal) {
  const final=journal.stages.at(-1)?.nodes||journal.original,records=[],seen=new Set(),carried=new Map();
  for(const row of final) {
    const original=corresponding(journal.original,row.target),used=new Set();
    if(original)seen.add(original);
    const info=carriedOriginals(journal,row,original),extras=[...info.keys()],usedOf=new Map(extras.map(o=>[o,new Set()]));
    const reached=(o,r)=>info.get(o).reached.some(p=>equal(p,r));
    row.restraints.forEach((after,ordinal)=>{
      const own=original?.restraints.some((r,i)=>!used.has(i)&&equal(r,after));
      const extra=!own&&extras.find(o=>o.restraints.some((r,i)=>!usedOf.get(o).has(i)&&equal(r,after)&&reached(o,r)));
      if(!extra) {
        const direct=record(journal,row,original,after,ordinal,used);
        // A source profile may have been enriched before its support was moved.
        // Only follow an actual dropped-row transfer with a unique producer event.
        if(!own&&direct.disposition==='ADDED'&&direct.source.kind==='pipeline-stage') {
          const sources=extras.filter(o=>info.get(o).gone&&reached(o,after)&&
            o.restraints.some(r=>r.Type===after.Type)&&o.target.branchOccurrenceIndex===row.target.branchOccurrenceIndex);
          if(sources.length===1) {
            const from=sources[0], prior=info.get(from).reached;
            const index=prior.findIndex(r=>equal(r,after));
            if(prior.filter(r=>equal(r,after)).length===1&&origin(journal,from,after,index)?.event) {
              const moved=record(journal,from,from,after,index,usedOf.get(from));
              if(!carried.has(from))carried.set(from,new Set());
              for(const i of usedOf.get(from))carried.get(from).add(i);
              return records.push({...moved,id:direct.id,target:row.target,restraintOrdinal:ordinal,carriedFrom:from.target});
            }
          }
        }
        return records.push(direct);
      }
      const made=record(journal,row,extra,after,ordinal,usedOf.get(extra));
      if(!carried.has(extra))carried.set(extra,new Set());
      carried.get(extra).add(made.source.restraintOrdinal);
      records.push({...made,carriedFrom:extra.target});
    });
    for(const extra of extras.filter(o=>info.get(o).gone))extra.restraints.forEach((before,i)=>{
      if(usedOf.get(extra).has(i)||carried.get(extra)?.has(i)||!reached(extra,before))return;
      const ordinal=row.restraints.findIndex(after=>equal(after,before));
      if(ordinal<0)return;
      const made=record(journal,row,extra,row.restraints[ordinal],ordinal,usedOf.get(extra));
      if(!carried.has(extra))carried.set(extra,new Set());
      carried.get(extra).add(made.source.restraintOrdinal);
      const at=extra.target;
      records.push({...made,id:`${made.id}:merged:${at.branchOccurrenceIndex}:${at.sourceNodeOrdinal}:${made.source.restraintOrdinal}`,
        carriedFrom:at,merged:true});
    });
    original?.restraints.forEach((before,ordinal)=>{
      if(!used.has(ordinal))records.push(removed(original,before,ordinal,row.target));
    });
  }
  for(const row of journal.original)if(!seen.has(row))
    row.restraints.forEach((before,ordinal)=>{if(!carried.get(row)?.has(ordinal))records.push(removed(row,before,ordinal));});
  return records;
}

function removed(row,before,ordinal,target=row.target) {
  return {id:`${target.branchOccurrenceIndex}:${target.sourceNodeOrdinal}:removed:${ordinal}`,
    target,originalTarget:row.target,restraintOrdinal:ordinal,disposition:'REMOVED',
    source:{kind:'original-xml',restraintOrdinal:ordinal},decision:{source:'active-pipeline',rule:{id:'restraint-removed'}},
    before,after:null,fields:fields.map(name=>({name,before:before[name],after:null,
      evidence:{authority:'original-xml',raw:before[name]}}))};
}
