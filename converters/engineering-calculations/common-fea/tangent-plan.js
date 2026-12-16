/* Bounded per-model finite-difference topology cache, no numerical stiffness reuse. */
/* COMMON-FEA:tangentPlan:BEGIN */
function tangentPlan(owner,L){
 // Only graph structure is cached. Numerical finite differences are always recomputed.
 // Exact DOF identity is needed; count alone does not distinguish active sets.
 const signature=JSON.stringify([L.count,L.ids,L.tx,L.ty,L.theta,L.draw,L.memberIds,L.ringIds,L.seatFlex]);
 if(owner.plan?.signature===signature)return owner.plan.groups;
 const n=L.count,N=L.ids.length,last=N-1,global=[L.tx,L.ty,L.theta,...L.draw,...L.memberIds.flat(),...L.ringIds,...(L.seatFlex||[])].filter(k=>k>=0),groups=[];
 for(let i=0;i<N;i++)for(let j=0;j<3;j++){let k=L.ids[i][j];if(k<0)continue;const rows=new Set();for(let a=Math.max(0,i-1);a<=Math.min(last,i+1);a++)for(let r of L.ids[a])if(r>=0)rows.add(r);if(i<=1||i>=last-1)for(let r of global)rows.add(r);for(let r of L.ringIds)rows.add(r);let gr=groups.find(g=>[...rows].every(r=>!g.used.has(r)));if(!gr){gr={used:new Set(),cols:[]};groups.push(gr);}for(let r of rows)gr.used.add(r);gr.cols.push({k,rows});}
 for(let k of global)groups.push({cols:[{k,rows:new Set(Array.from({length:n},(_,i)=>i))}]});
 owner.plan={signature,groups};return groups;
}
/* COMMON-FEA:tangentPlan:END */
if(typeof module!=='undefined'&&module.exports)module.exports={tangentPlan};
