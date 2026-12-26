import { isEngineeringCalculationExecutable } from './engineering-calculation-console-model.js';
import { esc } from './engineering-calculation-console-sections.js';
import { catalogNote } from './engineering-console-plain-labels.js';
import { plainLimitations } from './engineering-console-plain-limits.js';

const FIT_ID = 'VIB.FIV.FLOW_TURBULENCE';
const AIV_ID = 'VIB.AIV.ACOUSTIC';
const FIT_PRODUCT_SURFACE = 'VIBRATION_INTEGRITY_TABLE_WORKSPACE';
const AIV_QUALIFICATION_SURFACE = 'VIBRATION_AIV_QUALIFICATION_WORKSPACE';
// R10.15: status pills, authority labels and the authority banner are not shown on this landing.

function mechanismAction(definition) {
  const executable = isEngineeringCalculationExecutable(definition);
  const fitWorkspace = definition.id === FIT_ID
    && executable
    && definition.ui?.productSurface === FIT_PRODUCT_SURFACE;
  const aivQualification = definition.id === AIV_ID
    && definition.ui?.productSurface === AIV_QUALIFICATION_SURFACE;
  const label = fitWorkspace
    ? 'Open FIT workspace'
    : aivQualification
      ? 'Open AIV workspace'
      : executable
        ? 'Open calculation'
        : 'View basis';
  return `<button type="button" class="engineering-console-btn ${fitWorkspace ? 'primary' : ''}" data-calc-id="${esc(definition.id)}">${label}</button>`;
}

function mechanismCard(definition) {
  const limitations = plainLimitations(definition.applicability?.limitations);
  return `<article class="engineering-vibration-card" data-vibration-mechanism="${esc(definition.id)}">
    <div class="engineering-vibration-card-head">
      <div>
        <h3>${esc(definition.shortName || definition.name)}</h3>
        <div class="engineering-console-id">${esc(definition.id)}</div>
      </div>
      ${catalogNote(isEngineeringCalculationExecutable(definition)) ? `<div class="engineering-vibration-card-status"><small>${esc(catalogNote(false))}</small></div>` : ''}
    </div>
    <p>${esc(definition.purpose || '')}</p>
    ${limitations.length ? `<ul>${limitations.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
    <div class="engineering-console-actions">${mechanismAction(definition)}</div>
  </article>`;
}

export function renderVibrationFamilyLanding(definitions = []) {
  const rows = definitions.filter((definition) => definition.family === 'VIB');
  const blocked = rows.filter((definition) => !isEngineeringCalculationExecutable(definition)).length;
  return `<section class="engineering-vibration-landing">
    <header class="engineering-vibration-header">
      <div>
        <h2>Vibration &amp; Dynamic Screening</h2>
        <p>Pick a mechanism to open its calculation. No result here is a design approval or a complete vibration integrity assessment.</p>
      </div>
      <div class="engineering-vibration-count">${rows.length} mechanisms${blocked ? ` · ${blocked} not available here` : ''}</div>
    </header>
    <div class="engineering-vibration-boundary"><span>The values in each page's tables are what the calculation uses. The drawings only show those values; a position on a drawing never sets a distance or any other number.</span></div>
    <div class="engineering-vibration-grid">${rows.map(mechanismCard).join('')}</div>
  </section>`;
}

export { FIT_ID as VIBRATION_FIT_CALCULATION_ID, AIV_ID as VIBRATION_AIV_CALCULATION_ID };
