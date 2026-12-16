export const CL_A1_WORKSPACE_ID='SUPPORT.CL_A1.WORKSPACE';
export const CL_A1_WORKSPACE=Object.freeze({
 id:CL_A1_WORKSPACE_ID,family:'SUPPORT',name:'CL-A1 — Clamp Shoe Engineering',shortName:'CL-A1 · Clamp shoe',
 methodRevision:'CL-A1-R02',authority:Object.freeze({calculationState:'IMPLEMENTED',codeCompliance:false}),
 inputs:Object.freeze([]),outputs:Object.freeze([]),ui:Object.freeze({productSurface:'CL_A1_STANDALONE_WORKSPACE'})
});
export function isClA1Workspace(definition){return definition?.id===CL_A1_WORKSPACE_ID}
export function includeClA1Workspace(definitions,families){return {
 definitions:[...definitions,CL_A1_WORKSPACE].sort((a,b)=>a.id.localeCompare(b.id)),
 families:families.map(f=>f.id==='SUPPORT'?{...f,count:f.count+1}:f)
}}
export const CL_A1_ASSET_URL=new URL('../converters/engineering-calculations/supports/cl-a1/index.html',import.meta.url).href;
export function renderClA1Workspace(){return `<section class="engineering-console-card engineering-console-product-card" data-cl-a1-workspace>
 <h2>CL-A1 Clamp Shoe</h2>
 <p>Open the full clamp workspace in a separate tab. Your current engineering workspace stays open.</p>
 <div class="engineering-console-actions"><a href="${CL_A1_ASSET_URL}" target="_blank" rel="noopener" class="engineering-console-btn">Open CL-A1 workspace</a></div>
 </section>`}
