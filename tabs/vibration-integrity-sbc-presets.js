export const SBC_BENCHMARK_PRESETS = Object.freeze({
  D5: Object.freeze({
    id: 'D5',
    label: 'EI D.5 (Type 1 · 0.66)',
    scopeId: 'EI-D5-SBC-PRESSURE-TAPPING',
    sbcType: 'TYPE_1',
    fittingKey: 'WELDOLET',
    branchLengthMm: '500',
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '120',
    sbcMinDiameterIn: '1',
    locationKey: 'MID_SPAN',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'EI AVIFF D.2 Example (Stream 7)',
    mainLineLof: '1.0',
  }),
  EIT4: Object.freeze({
    id: 'EIT4',
    label: 'Veridian .eit Line 4 (0.66)',
    scopeId: 'Stream 7 (RID 4)',
    sbcType: 'TYPE_1',
    fittingKey: 'WELDOLET',
    branchLengthMm: '500',
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '80',
    sbcMinDiameterIn: '1',
    locationKey: 'MID_SPAN',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'Veridian .eit Line 4 · Example D5',
    mainLineLof: '1.00',
  }),
  D6: Object.freeze({
    id: 'D6',
    label: 'EI D.6 (Type 2 · 0.696)',
    scopeId: 'EI-D6-SBC-BYPASS-LOOP',
    sbcType: 'TYPE_2',
    fittingKey: 'WELDOLET',
    legALengthMm: '900',
    legBLengthMm: '1300',
    hasIntermediateSupport: false,
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '40',
    sbcMinDiameterIn: '2',
    locationKey: 'BEND',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'EI AVIFF D.6 Bypass',
    mainLineLof: '0.49',
  }),
  D7: Object.freeze({
    id: 'D7',
    label: 'EI D.7 (Type 3 · 0.70)',
    scopeId: 'EI-D7-SBC-CHEMICAL-INJECTION',
    sbcType: 'TYPE_3',
    fittingKey: 'WELDOLET',
    branchLengthMm: '700',
    firstSpanHasUnsupportedMass: 'true',
    firstSpanLengthMm: '900',
    subsequentMassSpanMm: '2300',
    subsequentNoMassSpanMm: '1400',
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '120',
    sbcMinDiameterIn: '1.5',
    locationKey: 'FIXED_SUPPORT',
    mainLineStatus: 'UNKNOWN_OR_STANDALONE_CONSERVATIVE',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'EI AVIFF T3.1 Unknown Main Line',
    mainLineLof: '1.0',
  }),
  D8: Object.freeze({
    id: 'D8',
    label: 'EI D.8 (Type 4 · 0.20)',
    scopeId: 'EI-D8-SBC-TWO-MAIN-LINES',
    sbcType: 'TYPE_4',
    fittingKey: 'WELDOLET',
    endIFittingKey: 'WELDOLET',
    legHLengthMm: '1800',
    legILengthMm: '1200',
    hasIntermediateSupport: false,
    valvePressureClass: '600',
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB',
    parentSchedule: '160',
    sbcMinDiameterIn: '2',
    locationKey: 'FIXED_SUPPORT',
    mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT',
    mainLineSourceRef: 'EI AVIFF D.8 Parent Lines',
    mainLineLof: '0.3',
  }),
});

export function renderSbcSvgSchematic(typeId, result) {
  const lof = Number.isFinite(result?.lof) ? result.lof : null;
  const markerX = lof === null ? null : Math.min(340, Math.max(40, 40 + (lof / 1.0) * 300));
  const title = {
    TYPE_1: 'Type 1 · Cantilever Branch',
    TYPE_2: 'Type 2 · Loop Same Main Line',
    TYPE_3: 'Type 3 · Intermediate Deck Supports',
    TYPE_4: 'Type 4 · Bridge Distinct Main Lines',
  }[typeId] ?? 'SBC Configuration';
  const branchShape = typeId === 'TYPE_1'
    ? '<line x1="60" y1="68" x2="290" y2="68" stroke="#1e293b" stroke-width="5"/><line x1="175" y1="68" x2="175" y2="30" stroke="#0f766e" stroke-width="4"/><circle cx="175" cy="30" r="6" fill="#0f766e"/>'
    : typeId === 'TYPE_2'
      ? '<line x1="50" y1="74" x2="320" y2="74" stroke="#1e293b" stroke-width="5"/><path d="M110 74 L110 30 L260 30 L260 74" fill="none" stroke="#0f766e" stroke-width="4"/><circle cx="185" cy="30" r="5" fill="#0f766e"/>'
      : typeId === 'TYPE_3'
        ? '<line x1="50" y1="74" x2="120" y2="74" stroke="#1e293b" stroke-width="5"/><polyline points="85,74 85,32 325,32" fill="none" stroke="#0f766e" stroke-width="4"/><polygon points="200,34 192,48 208,48" fill="#475569"/><polygon points="285,34 277,48 293,48" fill="#475569"/>'
        : '<line x1="50" y1="76" x2="115" y2="76" stroke="#1e293b" stroke-width="5"/><line x1="255" y1="76" x2="320" y2="76" stroke="#334155" stroke-width="5"/><path d="M82 76 L82 32 L288 32 L288 76" fill="none" stroke="#0f766e" stroke-width="4"/>';

  const bandSvg = `<rect x="40" y="106" width="120" height="12" fill="#bbf7d0"/><rect x="160" y="106" width="90" height="12" fill="#fef08a"/><rect x="250" y="106" width="90" height="12" fill="#fecaca"/>
    <text x="40" y="135" font-size="14" fill="#334155">0.0</text><text x="150" y="135" font-size="14" fill="#334155">0.4</text><text x="240" y="135" font-size="14" fill="#334155">0.7</text><text x="320" y="135" font-size="14" fill="#334155">1.0+</text>
    ${markerX === null ? '' : `<circle cx="${markerX.toFixed(1)}" cy="112" r="7" fill="#0f172a"/><text x="${Math.min(285, markerX + 10).toFixed(1)}" y="102" font-size="14" font-weight="700" fill="#0f172a">LOF ${lof.toFixed(3)}</text>`}`;

  return `<svg class="vi-sbc-svg" viewBox="0 0 380 148" width="380" height="148" role="img" aria-label="${title}" style="max-width:100%;height:auto;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
    <text x="14" y="20" font-size="14" font-weight="700" fill="#0f172a">${title}</text>
    ${branchShape}
    ${bandSvg}
  </svg>`;
}
