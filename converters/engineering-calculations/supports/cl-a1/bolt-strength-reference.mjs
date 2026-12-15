// ISO metric coarse pitch geometry reference only; not proof of installed thread or grade allowable.
// Published cross-check: https://www.roymech.co.uk/Useful_Tables/Screws/Thread_Calcs.html
// Exact drawing catalogue diameters, with common alternate metric sizes for manual hardware changes.
const pitch=new Map([[8,1.25],[10,1.5],[12,1.75],[16,2],[20,2.5],[24,3],[30,3.5]]);
export const coarseThreadPitch=d=>pitch.get(d)??null;
export function historicalStrengthReference(db){
 const b=db?.historicalBasis,s=db?.sources?.find(s=>s.id===b?.sourceId);
 if(!s?.sha256||typeof b?.stressCriterion!=='number'||!Number.isFinite(b.stressCriterion)||b.stressCriterion<=0)return null;
 return {limit:b.stressCriterion,sourceId:s.id,sha256:s.sha256,basis:'Historical torque workbook screening criterion only; not grade allowable or design-code acceptance.'};
}
