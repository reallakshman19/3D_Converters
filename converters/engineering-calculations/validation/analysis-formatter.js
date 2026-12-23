import { pipeBoltWeightAnalyzers } from './pipe-bolt-weight-analyzers.js';

function fmtVal(v) {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return String(v);
    if (v === 0) return '0';
    const abs = Math.abs(v);
    if (abs >= 1e5 || abs < 1e-3) return Number(v.toPrecision(6)).toString();
    return Number(v.toFixed(6)).toString();
  }
  return JSON.stringify(v);
}

function summarizeArray(arr) {
  return `${arr.length} items: ${arr.slice(0, 3).map((item) => (
    item?.id || (item?.node ? `#${item.node}` : null) || (item?.bendAngleDeg ? `bend ${item.bendNo ?? '?'} (${item.bendAngleDeg} deg)` : null) || `NPS ${item?.nominalSizeIn ?? item?.nps ?? item?.nominalDiameterMm ?? '?'}`
  )).join(', ')}${arr.length > 3 ? ', …' : ''}`;
}

export function summarizeInputEntries(request = {}, resolvedInputs = {}) {
  const inputs = request?.inputs ?? {};
  const inputUnits = request?.inputUnits ?? {};
  return Object.entries(inputs).map(([key, raw]) => {
    const resolved = resolvedInputs?.[key];
    const nativeValue = Array.isArray(raw) ? summarizeArray(raw) : fmtVal(raw);
    const nativeUnit = inputUnits[key] ?? resolved?.unit ?? '—';
    const canonicalValue = resolved && !Array.isArray(raw) ? fmtVal(resolved.canonicalValue) : nativeValue;
    const canonicalUnit = resolved?.canonicalUnit ?? nativeUnit;
    return { key, nativeValue, nativeUnit, canonicalValue, canonicalUnit };
  });
}

function step(label, formula, value, unit = '') {
  return { label, formula, value: value === undefined ? '—' : fmtVal(value), unit };
}

function branchAnalysis(o = {}, i = {}) {
  return [
    step('Pressure design thickness th / tb', 't = P·D / (2·(S·E·W + P·Y))', `${fmtVal(o.headerPressureDesignThickness)} / ${fmtVal(o.branchPressureDesignThickness)}`, 'mm'),
    step('Reinforcement zone d1 / d2 / L4', 'd2 = min(Dh, max(d1, (Tb-cb)+(Th-ch)+d1/2))', `${fmtVal(o.openingLength)} / ${fmtVal(o.zoneHalfWidth)} / ${fmtVal(o.zoneHeight)}`, 'mm'),
    step('Required vs Available Area (A1 vs A2+A3+A4)', 'A1 = th·d1·(2−sinβ)', `${fmtVal(o.requiredArea)} vs ${fmtVal(o.availableArea)}`, 'mm²'),
    step('Area components (A2 / A3 / A4)', 'Excess run + branch + pad/welds', `${fmtVal(o.runExcessArea)} / ${fmtVal(o.branchExcessArea)} / ${fmtVal(o.otherArea)}`, 'mm²'),
    step('Pad & weld intermediates', 'X1 / X2 / X3', `${fmtVal(i.padArea)} / ${fmtVal(i.branchWeldArea)} / ${fmtVal(i.padWeldArea)}`, 'mm²'),
  ];
}

function externalPressureAnalysis(o = {}, i = {}) {
  const pa12 = i.pa1 != null ? `${fmtVal(i.pa1)} / ${fmtVal(i.pa2)}` : `N/A (${i.pressureBranch || 'Do/t ≥ 10'})`;
  return [
    step('Slenderness ratios Do/t & L/Do', 't = min wall less c; Do/t, L/Do capped at [0.05, 50]', `${fmtVal(o.diameterRatio)} / ${fmtVal(o.lengthRatio)}`, '—'),
    step('Factor A / Factor B', 'Windenburg-Trilling A & Annex 3-D / chart B', `${fmtVal(o.factorA)} / ${fmtVal(o.factorB)}`, '— / MPa'),
    step('Allowable external pressure Pa', 'Do/t≥10: 4B/(3 Do/t); <10: min(Pa1, Pa2)', `${fmtVal(o.allowableExternalPressure)} (util ${fmtVal(o.utilization)})`, 'MPa'),
    step('Pa1 / Pa2 intermediates', 'UG-28(c) thick-wall branches (Do/t < 10)', pa12, 'MPa'),
  ];
}

function gasReliefAnalysis(o = {}) {
  return [
    step('Momentum thrust F1', 'API 520: (W/366)·√(kT/((k+1)M))', o.momentumForce, 'N'),
    step('Exit pressure P2 & area force F2', 'P2 = W/(366·A)·√(T/(k(k+1)M))', `${fmtVal(o.exitPressure)} Pa → F2=${fmtVal(o.pressureForce)}`, 'N'),
    step('Open / Closed / Dynamic Pop', 'Open=F1+F2; Closed=W²RT/(Ps·A); Dyn=DLF·F1', `${fmtVal(o.openSystemForce)} / ${fmtVal(o.closedSystemForce)} / ${fmtVal(o.dynamicForce)}`, 'N'),
  ];
}

function liquidReliefAnalysis(o = {}) {
  return [
    step('Rated actual mass flow G', 'G = Gr · (selectedArea / requiredArea)', o.actualMassFlowRate, 'kg/s'),
    step('Bernoulli velocity v', 'v = √(2·(Ps − PD)/ρ)', o.dischargeVelocity, 'm/s'),
    step('Steady / Dynamic / Rh / Rv', 'R = G·v; R_dyn = DLF·R; cosθ/sinθ', `${fmtVal(o.steadyForce)} / ${fmtVal(o.dynamicForce)} / ${fmtVal(o.dynamicHorizontalForce)}`, 'N'),
  ];
}

function flangeAnalysis(id, o = {}, i = {}) {
  if (id === 'FLANGE.RATED_LOAD.UG44B') {
    return [
      step('Equivalent pressures Pbend / Paxial', '16M/(πG³), 4F/(πG²)', `${fmtVal(o.bendingEquivalentPressure)} / ${fmtVal(o.axialEquivalentPressure)}`, 'Pa'),
      step('Demand vs Available pressure', '(PD + Peq) vs PR·(1 + FM)', `${fmtVal(o.demandPressure)} vs ${fmtVal(o.availablePressure)}`, 'Pa'),
      step('Max allowable Pmax (uncapped)', 'min(PR, PR(1+FM) − Peq)', `${fmtVal(o.maximumPressure)} (${fmtVal(i.uncappedMaximumPressure)})`, 'Pa'),
    ];
  }
  if (id === 'FLANGE.GRE.CHECK') {
    return [
      step('Qualified pressure Pq', 'Pq = PR × qualifiedMultiplier', o.qualifiedPressure, 'Pa'),
      step('Design Peq vs Allowable', 'P + 16M/(πG³) + 4|F|/(πG²)', `${fmtVal(o.designEquivalentPressure)} vs ${fmtVal(o.designAllowablePressure)}`, 'Pa'),
      step('Sustained / Hydrotest Peq', 'Envelope governing utilization', `${fmtVal(o.sustainedEquivalentPressure)} / ${fmtVal(o.hydrotestEquivalentPressure)} (u=${fmtVal(o.governingUtilization)})`, 'Pa'),
    ];
  }
  return [
    step('Allowable moment M_allow', 'K·min(Sy/Sref, 1)·C·Ab', o.allowableMoment, 'N·m'),
    step('Governing moment (Mb vs Mt)', `Component: ${o.governingComponent ?? '—'}`, o.governingMoment, 'N·m'),
    step('Equivalent stress vs allowable', 'S = Sref·M/(K·C·Ab) ≤ factor·min(Sy, Sref)', `${fmtVal(o.equivalentStress)} vs ${fmtVal(o.allowableEquivalentStress)}`, 'MPa'),
  ];
}

function equipAnalysis(id, o = {}, i = {}, d = {}) {
  if (id === 'EQUIP.API610.NOZZLE_LOADS') {
    const count = i?.nozzles?.length ?? d?.nozzles?.length ?? '—';
    return [
      step('Pump orientation & governing nozzle', `Max utilization across ${count} nozzles`, `${o.governingNozzle ?? '—'} (${o.governingComponent ?? '—'})`, `u=${fmtVal(o.governingUtilization)}`),
      step('Resultant forces / moments checked', '8 criteria/nozzle: FX, FY, FZ, FR, MX, MY, MZ, MR', o.allChecksPass === true ? 'All within Table 5 × mult' : 'Exceeded Table 5 limit', 'N / N·m'),
    ];
  }
  const comb = i?.combined ?? {};
  const indPct = o.individualUtilization !== undefined ? o.individualUtilization * 100 : undefined;
  const combPct = o.combinedResultantUtilization !== undefined ? o.combinedResultantUtilization * 100 : undefined;
  return [
    step('Individual vs Combined utilization', 'De / Dc limit equations (NEMA SM 23 / API 617)', `Ind=${fmtVal(indPct)}% / Comb=${fmtVal(combPct)}%`, '%'),
    step('Governing combined components', 'Fc / Mc translated to machine centerline', `${fmtVal(comb.resultantForce)} N / ${fmtVal(comb.resultantMoment)} N·m`, 'N / N·m'),
  ];
}

// FIT (EI AVIFF T2.6): hydraulics, excitation rho v^2, support category, the Fv correlation and the LOF.
function fitAnalysis(o = {}, i = {}) {
  const h = i.hydraulics ?? {}; const x = i.excitation ?? {}; const sup = i.support ?? {}; const c = i.standardCorrelation ?? {};
  return [
    step('Inside diameter / flow area', 'ID = OD - 2 WT; A = pi ID^2 / 4', `${fmtVal(h.insideDiameterM)} / ${fmtVal(h.flowAreaM2)}`, 'm / m2'),
    step('Flow velocity v', 'v = (mass flow / density) / A', h.velocityMS, 'm/s'),
    step('Excitation rho v^2', 'rho v^2 with the stated density', x.rhoV2, 'kg/(m s2)'),
    step('Support category from span', `span against stiff / medium-stiff / medium limits ${fmtVal(sup.boundaries?.stiffMaxM)} / ${fmtVal(sup.boundaries?.mediumStiffMaxM)} / ${fmtVal(sup.boundaries?.mediumMaxM)} m`, sup.category, ''),
    step('Flow-induced vibration factor Fv', `${c.form === 'EXPONENTIAL' ? 'Fv = exp(a (D/t)^b)' : 'Fv = a (D/t)^b'}, D and t in mm; a = ${fmtVal(c.a)}, b = ${fmtVal(c.b)} (${c.correlationId ?? 'correlation'})`, c.fv, ''),
    step('Likelihood of failure', 'LOF = FVF x rho v^2 / Fv', `${fmtVal(o.standardLof)} (FVF ${fmtVal(i.standard?.fluidViscosityFactor)})`, ''),
  ];
}

// Surge (EI AVIFF T2.8): which flowchart branch ran and the values that decide it.
function surgeAnalysis(o = {}, i = {}) {
  const steps = [step('Flowchart branch', `EI T2.8, ${o.operationCase ?? ''}`, o.branch, '')];
  if (o.speedOfSoundMS != null) {
    steps.push(step('Speed of sound c', 'c = 1 / sqrt(rho (1/K + Dext/(T Eml)))', o.speedOfSoundMS, 'm/s'));
    steps.push(step('Joukowsky Pmax / initial Fmax', 'Pmax = rho c v; Fmax = Pmax pi Dint^2 / 4e9', `${fmtVal(i.initialPressureSurgePa)} / ${fmtVal(i.initialForceKn)}`, 'Pa / kN'));
  }
  if (i.phi != null) steps.push(step('Valve factor phi / Omega', 'phi = a / Tclose + b; Omega = rho v Lup phi / P1', `${fmtVal(i.phi)} / ${fmtVal(i.omega)}`, ''));
  if (o.closureAdjustedSurgePa != null) steps.push(step('Closure surge Psurge', 'P1 (Omega^2/2 + Omega^2 sqrt(1/4 + 1/Omega^2)), capped at Pmax', o.closureAdjustedSurgePa, 'Pa'));
  if (i.psi != null) steps.push(step('Wall ratio psi / support factor theta', 'psi = T / T_sch40; theta from EI T2-1', `${fmtVal(i.psi)} / ${fmtVal(i.theta)}`, ''));
  steps.push(step('Fmax / Flim / LOF', 'Flim = (16.8 psi^3 - 1.81 psi^2 + 525 psi + 25.3) Dext theta pi Dint^2 / 4e9; LOF = Fmax / Flim', `${fmtVal(o.peakForceKn)} / ${fmtVal(o.limitForceKn)} / ${fmtVal(o.lof)}`, 'kN / kN / -'));
  return steps;
}

function sbcGeometryStep(label, geom) {
  return step(label, 'Flowchart T3-3: mean of fitting, length, valves, schedule and diameter scores', geom.lofGeom, `scores ${geom.scores.join(', ')}`);
}

const SBC_BAND_TEXT = Object.freeze({
  LOF_GE_0_7: 'action band 0.7 or more',
  LOF_0_4_TO_LT_0_7: 'action band 0.4 to under 0.7',
  LOF_LT_0_4: 'action band under 0.4',
});

function sbcAnalysis(o = {}, i = {}) {
  const steps = [];
  if (i.geometry) steps.push(sbcGeometryStep('Geometry LOFGEOM', i.geometry));
  if (i.legA) steps.push(sbcGeometryStep('Leg A LOFGEOM(A)', i.legA), sbcGeometryStep('Leg B LOFGEOM(B)', i.legB));
  if (i.h) {
    steps.push(sbcGeometryStep('End H LOFGEOM(H)', i.h), sbcGeometryStep('End I LOFGEOM(I)', i.i));
    steps.push(step('Span LOFGEOM(J) / (K)', 'J: Figure T3-1 at span / FSF; K: Table T3-3 at span x FSF', `${fmtVal(i.j.lof)} / ${fmtVal(i.k.lof)}`, ''));
  }
  if (i.firstSpan) {
    const f = i.firstSpan;
    steps.push(step('First span C / D / E', 'C: T3-3 (0 if no mass); D: Fig T3-1 or T3-2 at span / FSF; E: Table T3-2 at span x FSF', `${fmtVal(f.c)} / ${fmtVal(f.d)} / ${fmtVal(f.e)}`, ''));
    steps.push(step('Later spans F / G', 'F: Figure T3-3; G: Figure T3-4 (0 if none)', `${fmtVal(i.subsequentSpans.f)} / ${fmtVal(i.subsequentSpans.g)}`, ''));
  }
  steps.push(step('LOFGEOM / LOFLOC / modifier', 'Flowchart T3-9 for LOFLOC; modifier = min(LOFGEOM, LOFLOC)', `${fmtVal(o.governingGeometryLof)} / ${fmtVal(o.governingLocationLof)} / ${fmtVal(o.sbcModifier)}`, ''));
  steps.push(step('SBC LOF', 'min(1.42 x main line LOF, modifier)', `min(${fmtVal(o.adjustedMainLineLof)}, ${fmtVal(o.sbcModifier)}) = ${fmtVal(o.sbcLof)} (${SBC_BAND_TEXT[o.actionBand] || o.actionBand})`));
  return steps;
}

function slugAnalysis(o = {}, i = {}) {
  if (o.mode === 'SINGLE_ELBOW_MOMENTUM') {
    return [
      step('Ka / Kp', 'Ka = 2 DLF sin^2(theta/2); Kp = 2 DLF sin(theta/2) cos(theta/2)', `${fmtVal(i.ka)} / ${fmtVal(i.kp)}`, ''),
      step('Fx / Fy / resultant', 'F = rho A v^2 K, A = pi d^2 / 4', `${fmtVal(o.fxKn)} / ${fmtVal(o.fyKn)} / ${fmtVal(o.maxTotalForceKn)}`, 'kN'),
    ];
  }
  const b = i.bends?.[0] ?? {};
  const env = i.sdofEnvelope;
  return [
    step('Bend force W (bend 1)', 'W = 2 rho A v^2 sin(theta/2); v and L follow continuity at each size', b.totalForceN, 'N'),
    step('Ramp / full-load time (bend 1)', 'ramp = arc / v; full = L / v - ramp (0 if negative)', `${fmtVal(b.rampTimeMs)} / ${fmtVal(b.fullLoadTimeMs)}`, 'ms'),
    step('Largest bend force / load train length', `${fmtVal(o.bendCount)} bends; next bend starts after the straight between tangents / v`, `${fmtVal(o.maxTotalForceKn)} kN / ${fmtVal(o.totalDurationMs)} ms`, ''),
    step('Dynamic load factor', env ? `SDOF response to the trapezoid, governing bend ${env.bendNo}` : 'Not run (no natural frequency)', env ? `${fmtVal(env.dlfMax)} (td/Tn ${fmtVal(env.ratioTdToTn)})` : '—', ''),
  ];
}

function blastAnalysis(o = {}, i = {}) {
  return [
    step('Drag pressure', i.tableInterval ? `Table 3-1 between ${i.tableInterval[0].overpressureBar} and ${i.tableInterval[1].overpressureBar} bar` : 'From the basis you chose', o.dragPressureBar, 'bar'),
    step('P (OD 300 mm or more) / P (OD under 300 mm)', '(overpressure + drag) x FDLF / drag x FDLF, bar to kPa x 100', `${fmtVal(i.pequivGe300Kpa)} / ${fmtVal(i.pequivLt300Kpa)}`, 'kPa'),
    step('Wind shape factor Cw / line load', `Cw = Cd P / reference wind pressure; w = Cd P OD (${o.activeBranch === 'OD_LT_300MM' ? 'OD under 300 mm' : 'OD 300 mm or more'})`, `${fmtVal(o.windShapeFactorCw)} / ${fmtVal(o.lineLoadKnPerM)} kN/m`, ''),
  ];
}

function cavitationAnalysis(o = {}, i = {}) {
  if (o.regime === 'PV_NOT_KNOWN_EI_B5') return [step('EI Appendix B.5', 'Pv not known (oil, glycol, condensate): LOF 1.0', o.lof, '')];
  return [
    step('Vapour pressure Pv', i.pvSource ?? '', o.vapourPressurePa, 'Pa'),
    step('Critical drop delta', `${i.deltaRule ?? ''}${o.flUsed != null ? `, FL ${o.flUsed} (${i.flSource})` : ''}`, o.deltaPa, 'Pa'),
    step('Drop ratio', '(P1 - P2) / delta', `${fmtVal(i.pressureDropPa)} Pa / ${fmtVal(o.deltaPa)} Pa = ${fmtVal(o.pressureDropRatio)}`, ''),
    step('Flowchart T2-9', i.flowchartPath ?? '', o.lof, 'LOF'),
  ];
}

function mechanicalAnalysis(o = {}, i = {}) {
  return [
    step('Extent of excitation', i.extentOfExcitation ?? '', i.distanceM === null ? '—' : `${fmtVal(i.distanceM)} m from the machine, skid ${fmtVal(i.skidMaxLengthM)} m`, ''),
    ...(i.items ?? []).map((item, k) => step(`Source ${k + 1}: ${item.source}`, item.reduced ? `Table T2-3 gives ${fmtVal(item.tableLof)}; dynamic analysis found no coincidence (T2.3.2)` : 'Table T2-3', item.lof, 'LOF')),
    step('Mechanical excitation LOF', `Highest of the sources: ${o.governingSource}`, o.lof, 'LOF'),
  ];
}

const STROUHAL_FORMULAS = Object.freeze({
  S1: 'S = S1 = 0.420 (d/D)^0.316 (v/c)^-0.083 (Re/1e6)^-0.065',
  EQUAL_BORES_2_S1: 'd/D = 1: S = 2 S1, S1 = 0.420 (v/c)^-0.083 (Re/1e6)^-0.065',
  RE_ABOVE_1_6E7: 'Re above 1.6e7: S = 0.467 (d/D)^0.316',
});

function deadlegAnalysis(o = {}, i = {}) {
  const gate = step('Critical sidebranch diameter', `1000 (400 / (pi rho v2))^0.5, rho v2 = ${fmtVal(o.rhoV2Pa)} Pa`, o.criticalBranchDiameterMm, 'mm');
  if (!i.diameterGatePassed) return [gate, step('Flowchart T2-4', 'Sidebranch bore below the critical diameter', o.lof, 'LOF')];
  return [
    gate,
    step('Reynolds number', 'rho v D / mu, D = main line bore', o.reynolds, ''),
    step('Sound speed', i.soundSpeedSource ?? '', o.speedOfSoundMs, 'm/s'),
    step('Strouhal number', STROUHAL_FORMULAS[i.strouhalRule] ?? '', o.strouhal, ''),
    step('Fv / Fs', 'Fv = 1000 S v / d; Fs = 0.206 c / L', `${fmtVal(o.excitationHz)} Hz / ${fmtVal(o.naturalHz)} Hz = ${fmtVal(o.frequencyRatio)}`, ''),
    step('Flowchart T2-4', 'Fv / Fs of 1 or more: LOF 1.0, otherwise 0.29', o.lof, 'LOF'),
  ];
}

function thermowellAnalysis(o = {}, i = {}) {
  const verdict = i.inScope ? 'inside the PTC 19.3 TW-2016 scope' : `${o.outsideScopeCount ?? 0} limit(s) outside the scope`;
  return [
    step('Minimum wall', '(B - d) / 2, at least 3 mm', o.wallMm, 'mm'),
    step('Aspect ratio', 'L / B, at least 2', o.aspectRatio, ''),
    step(i.shankType === 'STEPPED' ? 'Step ratio' : 'Taper ratio', i.shankType === 'STEPPED' ? 'B / A: 0.5 to 0.8 at B 12.7, 0.583 to 0.875 at B 22.2' : 'B / A, 0.58 to 1', o.taperRatio, ''),
    step('Bore ratio', 'd / B (tapered and straight: 0.16 to 0.71)', o.boreRatio, ''),
    ...(i.shankType === 'STEPPED' ? [step('Step length ratio', 'Ls / L, 0 to 0.6', o.stepLengthRatio, '')] : []),
    step('Scope', 'WIKA IN 00.15 p. 8 (PTC 19.3 TW-2016 Tables 4-1-1, 4-2-1); stress and frequency checks not run', verdict, ''),
  ];
}

function thermowellStressAnalysis(o = {}, i = {}) {
  return [
    step('Approximate natural frequency', 'fa = (1.875^2 / 2 pi) sqrt(E I / (m L^4)), Da = (A + B) / 2', o.naturalFrequencyApproxHz, 'Hz'),
    step('Mounted natural frequency', 'fc = Hc x Hf x Ha,f x Ha,s x fa (factors entered)', o.naturalFrequencyMountedHz, 'Hz'),
    step('Shedding frequency', 'fs = Ns V / B', o.sheddingFrequencyHz, 'Hz'),
    step('Frequency ratio', 'fs / fc, below 0.4 to pass', o.frequencyRatio, ''),
    step('Steady stress', 'Von Mises of pressure stresses and SD = GSP C_D q, against 1.5 S', `${fmtVal(o.vonMisesStressMPa)} / ${fmtVal(o.steadyStressLimitMPa)}`, 'MPa'),
    step('Peak oscillating stress', 'Kt sqrt(S\'d^2 + Sl^2), against FT FE Sf', `${fmtVal(o.peakOscillatingStressMPa)} / ${fmtVal(o.fatigueStressLimitMPa)}`, 'MPa'),
    step('Verdict', 'Frequency, steady, dynamic and pressure checks', i.verdict ?? '', ''),
  ];
}

const ANALYZERS = Object.freeze({
  'PIPE.BRANCH.REINFORCEMENT': (o, i) => branchAnalysis(o, i),
  'PIPE.EXTERNAL_PRESSURE.CHECK': (o, i) => externalPressureAnalysis(o, i),
  'RELIEF.GAS.REACTION_FORCE': (o) => gasReliefAnalysis(o),
  'RELIEF.LIQUID.REACTION_FORCE': (o) => liquidReliefAnalysis(o),
  'FLANGE.RATED_LOAD.UG44B': (o, i) => flangeAnalysis('FLANGE.RATED_LOAD.UG44B', o, i),
  'FLANGE.GRE.CHECK': (o, i) => flangeAnalysis('FLANGE.GRE.CHECK', o, i),
  'FLANGE.LEAKAGE.CHECK': (o, i) => flangeAnalysis('FLANGE.LEAKAGE.CHECK', o, i),
  'EQUIP.API610.NOZZLE_LOADS': (o, i, d) => equipAnalysis('EQUIP.API610.NOZZLE_LOADS', o, i, d),
  'EQUIP.API617.LOAD_CHECK': (o, i, d) => equipAnalysis('EQUIP.API617.LOAD_CHECK', o, i, d),
  'EQUIP.NEMA_SM23.LOAD_CHECK': (o, i, d) => equipAnalysis('EQUIP.NEMA_SM23.LOAD_CHECK', o, i, d),
  'VIB.FIV.FLOW_TURBULENCE': (o, i) => fitAnalysis(o, i),
  'VIB.SURGE.MOMENTUM': (o, i) => surgeAnalysis(o, i),
  'VIB.SBC.SMALL_BORE': (o, i) => sbcAnalysis(o, i),
  'VIB.SLUG.TIME_HISTORY': (o, i) => slugAnalysis(o, i),
  'HAZARD.BLAST.SCREENING': (o, i) => blastAnalysis(o, i),
  'VIB.CAVITATION.FLASHING': (o, i) => cavitationAnalysis(o, i),
  'VIB.MECHANICAL.EXCITATION': (o, i) => mechanicalAnalysis(o, i),
  'VIB.DEADLEG.PULSATION': (o, i) => deadlegAnalysis(o, i),
  'PIPE.THERMOWELL.SCOPE': (o, i) => thermowellAnalysis(o, i),
  'PIPE.THERMOWELL.STRESS': (o, i) => thermowellStressAnalysis(o, i),
  ...pipeBoltWeightAnalyzers({ step, fmtVal }),
});

export function buildCaseLedgerDetails(calculationId, testCase, result) {
  const analyzer = ANALYZERS[calculationId];
  const isFailure = Boolean(testCase?.expectFailure);
  const analysisSteps = isFailure
    ? [step('Expected refusal', 'Fail-closed guard', result?.errors?.[0]?.code ?? testCase.expectFailure.code, 'error code')]
    : result?.ok && analyzer
      ? analyzer(result.outputs ?? {}, result.intermediates ?? {}, result.evidence?.domainResult ?? {})
      : result?.ok
        ? [step('Engine status', 'Calculation ran; no step breakdown is registered for this calc', 'Ran', '')]
        : [step('Engine status', 'Execution check', result?.errors?.[0]?.message ?? 'Failed', '')];
  return {
    nativeInputs: summarizeInputEntries(testCase?.request, result?.resolvedInputs),
    workbookRaw: testCase?.workbookRaw ?? null,
    analysisSteps,
    loadable: !isFailure && Boolean(testCase?.request?.inputs),
    request: !isFailure && testCase?.request?.inputs
      ? structuredClone({ inputs: testCase.request.inputs, inputUnits: testCase.request.inputUnits ?? {} })
      : null,
  };
}
