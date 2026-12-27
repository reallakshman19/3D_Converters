// R10.15 (owner, Dec 26: "when you can remove 'qualified', 'screen only' etc"): plain page text.
// The pages no longer show status pills or a run-mode choice. The registry keeps every
// qualificationState, codeCompliance flag and requiredQualificationMode, and exported packages and
// validation records still carry them; only what the page shows changes here.
import { getValidationSuite, hasValidationReport } from '../converters/engineering-calculations/validation/index.js';
import { HAZARD_BLAST_ALWAYS_REQUIRED_KEYS } from '../converters/engineering-calculations/adapters/hazard-blast.js';
import { B313_OWNER_SEWY_RIDER } from '../converters/b313-material-factors/owner-basis-rider.js';

// Page run modes for calcs that declare none. Owner, Dec 26 ("Yes, merge that way", answering whether the
// B31.3 material design page should use its built-in table): that page runs in screening, so a picked
// material calculates from the table. The registry entry and its strict refusal case are unchanged.
const PAGE_RUN_MODES = Object.freeze({ 'PIPE.B313.MATERIAL_DESIGN': 'screening' });

/** The run mode the console uses for a calculation: its declared mode, then its page mode, otherwise strict. */
export function effectiveQualificationMode(definition) {
  return definition?.ui?.requiredQualificationMode || PAGE_RUN_MODES[definition?.id] || 'strict';
}

// Limits that change how a result may be used, in plain words, shown above the inputs.
// Written from each adapter's own ui.warning; notes that only named the status or the source are
// left out (the source is on the Basis tab).
// R10.18 (owner, 27 Dec: "its ok use it, add rider"): the table stays in use with its rider.
const B313_FACTOR_NOTE = `S, E, W and Y from the B31.3 material picker come from this app's own table for six materials at 20, 80, 120, 300 and 420 °C. ${B313_OWNER_SEWY_RIDER} S was compared with ASME B31.3-2022 Table A-1 and is within 1.2 %; E, W and Y were not compared with a Code edition. The 0 °C entry for A106 B is a separate worked benchmark with its own source.`;

const LIMIT_NOTES = Object.freeze({
  'PIPE.THERMOWELL.SCOPE': 'This checks the PTC 19.3 TW geometry scope only. The frequency, stress and pressure checks are not run here.',
  'PIPE.THERMOWELL.STRESS': 'You enter the PTC 19.3 TW factors and limits yourself; none are filled in for you.',
  'VIB.SBC.SMALL_BORE': 'Covers small-bore connection Types 1 to 4 (EI AVIFF 2nd Ed. T3). A FIT likelihood of failure on its own is not accepted.',
  'VIB.AIV.ACOUSTIC': 'The line and case result is a candidate only, even when every welded discontinuity on the line is entered.',
  // R10.15 review: where the B31.3 factors come from, checked against the sources package (Table A-1/A-1M extract only).
  'PIPE.B313.MATERIAL_DESIGN': B313_FACTOR_NOTE,
  'PIPE.B313.THICKNESS': `${B313_FACTOR_NOTE} The separate 2022 picker fills S alone from ASME B31.3-2022 Table A-1M at a printed temperature and leaves E, W and Y as they are, so make sure those three suit the same material and temperature.`,
});

export function plainLimitNote(definition) {
  return LIMIT_NOTES[definition?.id] ?? '';
}

// R10.13.11: fields the calc always needs although the registry marks them optional (they depend on the
// regime for the form check, but the blast calc refuses without them). Shown as required, never "Optional".
const ALWAYS_NEEDED = Object.freeze({ 'HAZARD.BLAST.SCREENING': new Set(HAZARD_BLAST_ALWAYS_REQUIRED_KEYS) });

/** True when the page should show the field as required. */
export function fieldShownRequired(definition, field) {
  return field?.required === true || Boolean(ALWAYS_NEEDED[definition?.id]?.has(field?.key));
}

/** The quantity word for the field note; "dimensionless" is left off when the label already gives units. */
export function fieldQuantityNote(field) {
  if (!field?.quantity) return '';
  if (field.quantity === 'dimensionless' && /\([^()]*[A-Za-z][^()]*\)\)?\s*$/u.test(field.label || '')) return '';
  return field.quantity;
}

/** Short note under a calculation in the list; only blocked entries get one. */
export function catalogNote(executable) {
  return executable ? '' : 'Not available here';
}

const withoutStop = (text) => String(text ?? '').trim().replace(/[.;]+$/u, '');

/** One plain statement of what the result was checked against and what it doesn't cover. */
export function basisCheckSentence(definition) {
  const suite = getValidationSuite(definition?.id);
  if (!suite) {
    return hasValidationReport(definition?.id)
      ? 'Checked against the worked example in its validation report; the report lists what it does not cover.'
      : 'No benchmark cases are held here for this calculation yet, so its results have not been checked against a worked example.';
  }
  const notCovered = (suite.scope?.outOfScope ?? []).map(withoutStop).filter(Boolean);
  const checked = `Checked against: ${withoutStop(suite.summary)}.`;
  return notCovered.length ? `${checked} Not covered: ${notCovered.join('; ')}.` : checked;
}
