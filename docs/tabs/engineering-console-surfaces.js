const SURFACE_SPECS = Object.freeze({
  'VIB.AIV.ACOUSTIC': { selector: '[data-aiv-qualification-host]', path: './vibration-aiv-qualification-tab.js?v=20260820-aiv-facility-scenario-1', fn: 'renderAivQualificationWorkspace', label: 'Acoustic-Induced Vibration qualification' },
  'VIB.SBC.SMALL_BORE': { selector: '[data-sbc-workspace-host]', path: './vibration-sbc-console-host.js?v=20260819-sbc-connection-authoring-1', fn: 'renderSbcConsoleWorkspace', label: 'Small-Bore Connections workspace' },
  'VIB.CAVITATION.FLASHING': { selector: '[data-cavitation-workspace-host]', path: './vibration-cavitation-workspace.js?v=20261220-cavitation-t29-1', fn: 'renderCavitationWorkspace', label: 'Cavitation & Flashing workspace' },
  'VIB.SURGE.MOMENTUM': { selector: '[data-surge-workspace-host]', path: './vibration-surge-workspace.js?v=20261220-surge-t28-1', fn: 'renderSurgeWorkspace', label: 'Surge & Momentum workspace' },
  'VIB.SLUG.TIME_HISTORY': { selector: '[data-slug-workspace-host]', path: './vibration-slug-workspace.js?v=20261220-slug-tha-1', fn: 'renderSlugWorkspace', label: 'Slug Load THA workspace' },
  'HAZARD.BLAST.SCREENING': { selector: '[data-blast-workspace-host]', path: './hazard-blast-workspace.js?v=20261220-blast-screening-1', fn: 'renderHazardBlastWorkspace', label: 'Blast Screening workspace' },
});

function aivSurfaceOptions(state) {
  return {
    facilityScenarioHandoff: state.facilityScenarioHandoff,
    facilityScenarioHandoffStatus: state.facilityScenarioHandoffStatus,
    facilityScenarioHandoffErrorCode: state.facilityScenarioHandoffErrorCode,
  };
}

export async function mountSecondaryProductSurface(container, definition, state, guardStillCurrent) {
  const spec = SURFACE_SPECS[definition.id];
  if (!spec) return null;
  const host = container.querySelector(spec.selector);
  if (!host) return null;
  const module = await import(spec.path);
  if (!guardStillCurrent()) return null;
  host.innerHTML = '';
  const options = definition.id === 'VIB.AIV.ACOUSTIC' ? aivSurfaceOptions(state) : undefined;
  const destroy = options ? module[spec.fn](host, options) : module[spec.fn](host);
  return typeof destroy === 'function' ? destroy : null;
}

export function renderProductSurfaceError(container, definition, error) {
  const spec = SURFACE_SPECS[definition.id];
  const host = spec ? container.querySelector(spec.selector) : container.querySelector('[data-fit-workspace-host]');
  if (!host) return;
  const name = spec?.label ?? 'Flow-Induced Vibration Screening';
  host.innerHTML = `<div class="tab-error"><h3>Could not load ${name}</h3><pre>${String(error?.message || error)}</pre></div>`;
}
