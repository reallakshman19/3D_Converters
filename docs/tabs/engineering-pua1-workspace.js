// UI-only product workspace. The R10 document owns calculation and export APIs.
export const PU_A1_WORKSPACE_ID = 'SUPPORT.PU_A1.WORKSPACE';
export const PU_A1_WORKSPACE = Object.freeze({
  id: PU_A1_WORKSPACE_ID,
  family: 'SUPPORT',
  name: 'PU-A1 — Support Design, Rotational Grip & Preload',
  shortName: 'PU-A1 · Support / U-bolt',
  methodRevision: 'PU-A1-R17A9-R10',
  authority: Object.freeze({ calculationState: 'IMPLEMENTED', codeCompliance: false }),
  inputs: Object.freeze([]),
  outputs: Object.freeze([]),
  ui: Object.freeze({ productSurface: 'PU_A1_STANDALONE_WORKSPACE' }),
});
export function isPuA1Workspace(definition) {
  return definition?.id === PU_A1_WORKSPACE_ID;
}
export function includePuA1Workspace(definitions, families) {
  return {
    definitions: [...definitions, PU_A1_WORKSPACE].sort((a,b) => a.id.localeCompare(b.id)),
    families: families.map(family => family.id === PU_A1_WORKSPACE.family
      ? { ...family, count: family.count + 1 } : family),
  };
}
export const PU_A1_ASSET_URL = new URL('../converters/engineering-calculations/supports/pu-a1-r10.html', import.meta.url).href;
export function renderPuA1Workspace() {
  return `<section class="engineering-console-card engineering-console-product-card" data-pu-a1-workspace>
    <div class="engineering-console-actions"><a href="${PU_A1_ASSET_URL}" target="_blank" rel="noopener" class="engineering-console-btn">Open full workspace</a>
    <span>R10 · Design template, Rotational Grip FEA and Preload Calculator</span></div>
    <p>Independent conditional engineering study, not certified installed capacity. Save the current case using the calculator's own export controls before leaving this workspace.</p>
    <iframe title="PU-A1 support, rotational grip and preload calculator" src="${PU_A1_ASSET_URL}" sandbox="allow-scripts allow-downloads" loading="eager" style="display:block;width:100%;height:78vh;min-height:560px;border:1px solid #526579;border-radius:6px;background:white;"></iframe>
  </section>`;
}
