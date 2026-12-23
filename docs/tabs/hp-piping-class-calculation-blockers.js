const STAGE_LABELS = Object.freeze({
  basis: 'Basis',
  static: 'Static',
  wallState: 'Wall state',
  fatigue: 'Fatigue',
});

function text(value) {
  return String(value ?? '').trim();
}

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Engine calculations report failures in trace.errors[]; dependency-blocked steps carry a flat reason/state.
function traceCauses(trace) {
  const errors = Array.isArray(trace.errors) ? trace.errors.filter(Boolean) : [];
  if (!errors.length) {
    return [{ code: text(trace.code) || null, message: text(trace.message || trace.reason || trace.state) }];
  }
  return errors.map((error) => ({
    code: text(error.code) || null,
    message: text(error.message || error.code),
  }));
}

export function collectHpPipingClassCalculationBlockers(calculation = null) {
  const blockers = [];
  for (const product of calculation?.products ?? []) {
    if (product?.calculationOk) continue;
    for (const [stage, trace] of Object.entries(product?.calculations ?? {})) {
      if (trace?.ok !== false) continue;
      for (const cause of traceCauses(trace)) {
        blockers.push(Object.freeze({
          productId: product.productId,
          engineeringState: product.engineeringState,
          stage,
          code: cause.code,
          message: cause.message || 'No reason was returned by the calculation.',
        }));
      }
    }
  }
  return Object.freeze(blockers);
}

export function renderHpPipingClassCalculationBlockersHtml(calculation = null, limit = 12) {
  const blockers = collectHpPipingClassCalculationBlockers(calculation);
  if (!blockers.length) return '';
  const rows = blockers.slice(0, limit).map((row) => `<li>${row.code ? `<span class="hpwb-code">${esc(row.code)}</span> · ` : ''}${esc(row.productId || 'Unidentified product')} · ${esc(STAGE_LABELS[row.stage] ?? row.stage)}: ${esc(row.message)}</li>`);
  const hidden = blockers.length - rows.length;
  if (hidden > 0) rows.push(`<li>${hidden} more blocked calculation(s) not listed.</li>`);
  return `<ul data-hpwb-calculation-blockers="true">${rows.join('')}</ul>`;
}
