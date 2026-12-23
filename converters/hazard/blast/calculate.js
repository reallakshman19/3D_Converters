// Blast loads on piping as an equivalent wind load for CAESAR (owner workbook FPF1-HC-009 Rev C method).
// Equivalent pressure P = (drag [+ overpressure]) x FDLF; CAESAR wind shape factor Cw = Cd x P / reference wind
// pressure; line load w = Cd x P x OD. Overpressure counts only for pipes of OD 300 mm or more (DNV-RP-D101
// 3.11.2.5/3.11.2.6 as the workbook applies it). Every factor is an input: no FDLF, Cd or wind pressure is assumed.
import { interpolateDnvTable31DragBar } from './table-d101.js';

export const BLAST_REGIMES = Object.freeze(['DRAG_ONLY', 'OVERPRESSURE_AND_DRAG']);
export const BLAST_DRAG_BASES = Object.freeze(['ENTERED', 'DNV_RP_D101_TABLE_3_1', 'ONE_THIRD_OF_CRITICALITY_1_DRAG']);
export const BLAST_SMALL_OD_THRESHOLD_MM = 300;
const BAR_TO_KPA = 100;

const fail = (code, message) => Object.freeze({ ok: false, errors: [{ code, message }] });
const blank = (v) => v === undefined || v === null || v === '';
const num = (v) => (blank(v) ? null : Number(v));

function readFactors(input) {
  const f = { fdlf: num(input.fdlf), cd: num(input.dragCoefficient), windKpa: num(input.referenceWindPressureKpa), odMm: num(input.pipeOutsideDiameterMm) };
  const names = { fdlf: 'FDLF', cd: 'drag coefficient Cd', windKpa: 'reference wind pressure', odMm: 'pipe outside diameter' };
  for (const [key, value] of Object.entries(f)) {
    if (value === null) return { ok: false, error: fail('BLAST_FACTOR_REQUIRED', `Enter the ${names[key]}.`) };
    if (!(value > 0)) return { ok: false, error: fail('BLAST_FACTOR_INVALID', `The ${names[key]} must be positive.`) };
  }
  return { ok: true, ...f };
}

// The drag pressure comes from the basis the user picked; each basis needs its own input.
function resolveDrag(input, basis) {
  if (basis === 'ENTERED') {
    const d = num(input.dragPressureBar);
    if (d === null) return { ok: false, error: fail('BLAST_DRAG_REQUIRED', 'Enter the drag pressure.') };
    return d >= 0 ? { ok: true, dragBar: d } : { ok: false, error: fail('BLAST_NEGATIVE_PRESSURE', 'Drag pressure cannot be negative.') };
  }
  if (basis === 'DNV_RP_D101_TABLE_3_1') {
    const po = num(input.overpressureBar);
    if (po === null) return { ok: false, error: fail('BLAST_OVERPRESSURE_REQUIRED', 'Enter the overpressure to read Table 3-1.') };
    const look = interpolateDnvTable31DragBar(po);
    return look.ok ? { ok: true, dragBar: look.dragBar, table: look } : { ok: false, error: fail(look.code, look.message) };
  }
  const c1 = num(input.criticality1DragPressureBar);
  if (c1 === null) return { ok: false, error: fail('BLAST_CRIT1_DRAG_REQUIRED', 'Enter the criticality 1 drag pressure.') };
  return c1 >= 0 ? { ok: true, dragBar: c1 / 3 } : { ok: false, error: fail('BLAST_NEGATIVE_PRESSURE', 'Drag pressure cannot be negative.') };
}

function readOverpressure(input, regime) {
  if (regime === 'DRAG_ONLY') return { ok: true, overBar: 0 };
  const po = num(input.overpressureBar);
  if (po === null) return { ok: false, error: fail('BLAST_OVERPRESSURE_REQUIRED', 'Enter the overpressure.') };
  return po >= 0 ? { ok: true, overBar: po } : { ok: false, error: fail('BLAST_NEGATIVE_PRESSURE', 'Overpressure cannot be negative.') };
}

function loads(dragBar, overBar, f) {
  const pGe300 = (dragBar + overBar) * f.fdlf * BAR_TO_KPA;
  const pLt300 = dragBar * f.fdlf * BAR_TO_KPA;
  const small = f.odMm < BLAST_SMALL_OD_THRESHOLD_MM;
  const p = small ? pLt300 : pGe300;
  return {
    activeBranch: small ? 'OD_LT_300MM' : 'OD_GE_300MM',
    equivalentPressureKpa: p,
    windShapeFactorCw: (f.cd * p) / f.windKpa,
    lineLoadKnPerM: (f.cd * p * f.odMm) / 1000,
    pequivGe300Kpa: pGe300,
    pequivLt300Kpa: pLt300,
    cwGe300: (f.cd * pGe300) / f.windKpa,
    cwLt300: (f.cd * pLt300) / f.windKpa,
  };
}

export function calculateBlastLoad(input = {}) {
  const regime = String(input.regime ?? '').trim().toUpperCase();
  if (!BLAST_REGIMES.includes(regime)) return fail('BLAST_REGIME_REQUIRED', `Choose the regime: ${BLAST_REGIMES.join(' or ')}.`);
  const basis = String(input.dragBasis ?? '').trim().toUpperCase();
  if (!BLAST_DRAG_BASES.includes(basis)) return fail('BLAST_DRAG_BASIS_REQUIRED', `Choose the drag basis: ${BLAST_DRAG_BASES.join(', ')}.`);
  const f = readFactors(input);
  if (!f.ok) return f.error;
  const drag = resolveDrag(input, basis);
  if (!drag.ok) return drag.error;
  const over = readOverpressure(input, regime);
  if (!over.ok) return over.error;
  return Object.freeze({
    ok: true, regime, dragBasis: basis, dragBar: drag.dragBar, overpressureBar: over.overBar,
    tableInterval: drag.table ? [drag.table.lowerPoint, drag.table.upperPoint] : null,
    fdlf: f.fdlf, dragCoefficient: f.cd, referenceWindPressureKpa: f.windKpa, pipeOutsideDiameterMm: f.odMm,
    ...loads(drag.dragBar, over.overBar, f),
  });
}
