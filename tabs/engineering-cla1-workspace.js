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
 <div class="engineering-console-actions"><a href="${CL_A1_ASSET_URL}" target="_blank" rel="noopener" class="engineering-console-btn">Open full workspace</a><span>R02 · Coupled membrane contact and structural screening</span></div>
 <p>Independent conditional clamp calculation. Save the case before leaving. No field-approved capacity or torque is claimed.</p>
 <iframe title="CL-A1 clamp shoe engineering" src="${CL_A1_ASSET_URL}" sandbox="allow-scripts allow-downloads allow-same-origin" loading="eager" style="display:block;width:100%;height:78vh;min-height:560px;border:1px solid #526579;border-radius:6px;"></iframe></section>`}
