// ISO metric coarse pitch geometry reference only; not proof of installed thread or grade allowable.
// Published cross-check: https://www.roymech.co.uk/Useful_Tables/Screws/Thread_Calcs.html
// Exact drawing catalogue diameters, with common alternate metric sizes for manual hardware changes.
const pitch=new Map([[8,1.25],[10,1.5],[12,1.75],[16,2],[20,2.5],[24,3],[30,3.5]]);
export const coarseThreadPitch=d=>pitch.get(d)??null;
export function historicalStrengthReference(db){
 const b=db?.historicalBasis,s=db?.sources?.find(s=>s.id===b?.sourceId);
 // The exact reviewed original workbook carries G50/B52; other imports need an explicit manual limit.
 if(db?.schema!=='CL-A1.source.v1'||s?.id!=='torque-a2'||s.sha256!=='cdf39266c82afdc0977dba415282faff595c0d91558ff50d2028021c8de2b7f7'||b?.stressCriterion!==225||db.sources.filter(x=>x.id===s.id).length!==1)return null;
 return {limit:b.stressCriterion,sourceId:s.id,sha256:s.sha256,locator:'Clamped Shoe p1&2!G50; B52 (DN300 note)',basis:'Historical torque workbook screening criterion only; not grade allowable or design-code acceptance.'};
}

// Source-filled values are screening criteria, never actual material allowables.
export function enteredBoltLimit(q){return q?.allowBasis==null&&Number.isFinite(q?.allow)&&q.allow>0?q.allow:null;}
export function refreshBoltLimit(q,l,path,ref){
 const linked=q.allowBasis==='historical-workbook';
 if(q.allow!=null&&q.allow!==''&&!linked&&!Object.hasOwn(l.expected,path))l.manual[path]=true;
 if(l.manual[path])return;
 if(ref){q.allow=ref.limit;q.allowBasis='historical-workbook';l.expected[path]=ref.limit;}
 else if(linked||Object.hasOwn(l.expected,path)){q.allow=null;delete q.allowBasis;delete l.expected[path];}
}
