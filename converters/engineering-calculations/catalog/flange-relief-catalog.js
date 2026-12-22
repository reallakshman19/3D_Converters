export const API_526_ORIFICES = Object.freeze([
  Object.freeze({ letter: 'D', areaIn2: 0.110, areaMm2: 71 }),
  Object.freeze({ letter: 'E', areaIn2: 0.196, areaMm2: 126 }),
  Object.freeze({ letter: 'F', areaIn2: 0.307, areaMm2: 198 }),
  Object.freeze({ letter: 'G', areaIn2: 0.503, areaMm2: 325 }),
  Object.freeze({ letter: 'H', areaIn2: 0.785, areaMm2: 506 }),
  Object.freeze({ letter: 'J', areaIn2: 1.287, areaMm2: 830 }),
  Object.freeze({ letter: 'K', areaIn2: 1.838, areaMm2: 1186 }),
  Object.freeze({ letter: 'L', areaIn2: 2.853, areaMm2: 1841 }),
  Object.freeze({ letter: 'M', areaIn2: 3.600, areaMm2: 2323 }),
  Object.freeze({ letter: 'N', areaIn2: 4.340, areaMm2: 2800 }),
  Object.freeze({ letter: 'P', areaIn2: 6.380, areaMm2: 4116 }),
  Object.freeze({ letter: 'Q', areaIn2: 11.050, areaMm2: 7129 }),
  Object.freeze({ letter: 'R', areaIn2: 16.000, areaMm2: 10323 }),
  Object.freeze({ letter: 'T', areaIn2: 26.000, areaMm2: 16774 }),
]);

export const RELIEF_GAS_PRESETS = Object.freeze([
  Object.freeze({ id: 'AIR_N2', label: 'Air / Nitrogen (k=1.40, MW=28.0)', k: 1.40, mw: 28.01, tempC: 25 }),
  Object.freeze({ id: 'HYDROCARBON_GAS', label: 'Light Hydrocarbon Gas (k=1.29, MW=18.0)', k: 1.29, mw: 18.0, tempC: 110 }),
  Object.freeze({ id: 'STEAM', label: 'Steam / Water Vapor (k=1.30, MW=18.02)', k: 1.30, mw: 18.02, tempC: 180 }),
  Object.freeze({ id: 'H2_RICH', label: 'Hydrogen-Rich Gas (k=1.36, MW=6.52)', k: 1.36, mw: 6.52, tempC: 168 }),
]);

export const RELIEF_LIQUID_PRESETS = Object.freeze([
  Object.freeze({ id: 'WATER_20C', label: 'Water (998 kg/m³)', densityKgM3: 998 }),
  Object.freeze({ id: 'HC_CRUDE', label: 'Crude / Gas Oil (850 kg/m³)', densityKgM3: 850 }),
  Object.freeze({ id: 'NAPHTHA', label: 'Light Naphtha (720 kg/m³)', densityKgM3: 720 }),
]);

// Derived directly from tests/fixtures/flange-ug44-workbook-rows.json (#150/#300/#600/#900)
const UG44_CLASS_PR_KPA = Object.freeze({ 150: 1380, 300: 4660, 600: 9320, 900: 13980 });
const UG44_BY_NPS = Object.freeze({
  2: [[77.9, 1.2], [77.9, 0.5], [77.9, 0.5], [72.3, 0.5]],
  3: [[111.15, 1.2], [111.15, 0.5], [111.15, 0.5], [108.0, 0.5]],
  4: [[138.2, 1.2], [138.2, 0.5], [135.05, 0.5], [135.05, 0.5]],
  6: [[196.1, 1.2], [196.1, 0.5], [192.2, 0.5], [192.2, 0.5]],
  8: [[248.55, 1.2], [248.55, 0.5], [244.65, 0.5], [239.8, 0.5]],
  10: [[302.4, 1.2], [302.4, 0.5], [296.05, 0.5], [293.8, 0.5]],
  12: [[357.3, 1.2], [357.3, 0.5], [350.95, 0.5], [346.1, 0.5]],
  14: [[389.0, 1.2], [389.0, 0.5], [384.2, 0.5], [377.85, 0.3]],
  16: [[443.0, 1.2], [443.0, 0.5], [438.2, 0.5], [435.0, 0.3]],
  18: [[500.9, 1.2], [500.9, 0.5], [498.5, 0.5], [492.15, 0.3]],
  20: [[551.7, 1.2], [551.7, 0.5], [549.3, 0.5], [546.1, 0.3]],
  24: [null, [657.25, 0.5], [657.25, 0.5], [654.1, 0.3]],
  26: [[689.0, 0.6], [711.2, 0.1], [711.2, 0.1], [711.2, 0.1]],
  28: [[739.8, 0.6], [762.0, 0.1], [762.0, 0.1], [762.0, 0.1]],
  30: [[790.6, 0.6], [819.2, 0.1], [819.2, 0.1], [819.2, 0.1]],
  32: [[843.05, 0.6], [876.3, 0.1], [876.3, 0.1], [876.3, 0.1]],
  34: [[893.85, 0.6], [927.1, 0.1], [927.1, 0.1], [927.1, 0.1]],
  36: [[947.8, 0.6], [981.2, 0.1], [981.2, 0.1], [984.3, 0.1]],
  38: [[998.6, 0.6], [996.95, 0.1], [1009.65, 0.1], [1060.5, 0.1]],
  40: [[1049.4, 0.6], [1046.25, 0.1], [1060.5, 0.1], [1124.0, 0.1]],
  48: [[1255.8, 0.6], [1260.6, 0.1], [1278.0, 0.1], [1346.2, 0.1]],
});
const UG44_CLASSES = [150, 300, 600, 900];

export const GRE_FLANGE_PRESETS = Object.freeze([
  Object.freeze({ id: 'GRE_G184', label: 'GRE DN 150 / G=184 mm (Workbook Row 17: 20 barg ×2, f=0.56)', meanGasketDiameter: 0.184, flangeRating: 20e5, qualifiedPressureMultiplier: 2, basePartFactor: 0.56, designCategoryMultiplier: 1.24, sustainedCategoryMultiplier: 1, hydrotestCategoryMultiplier: 1.33 }),
  Object.freeze({ id: 'GRE_G353', label: 'GRE DN 300 / G=353 mm (Workbook Row 18: 20 barg ×2, f=0.56)', meanGasketDiameter: 0.353, flangeRating: 20e5, qualifiedPressureMultiplier: 2, basePartFactor: 0.56, designCategoryMultiplier: 1.24, sustainedCategoryMultiplier: 1, hydrotestCategoryMultiplier: 1.33 }),
  Object.freeze({ id: 'GRE_G657', label: 'GRE DN 600 / G=657 mm (Workbook Row 15: 20 barg ×2, f=0.56)', meanGasketDiameter: 0.657, flangeRating: 20e5, qualifiedPressureMultiplier: 2, basePartFactor: 0.56, designCategoryMultiplier: 1.24, sustainedCategoryMultiplier: 1, hydrotestCategoryMultiplier: 1.33 }),
  Object.freeze({ id: 'GRE_G764', label: 'GRE DN 700 / G=764 mm (Workbook Row 13: 20 barg ×2, f=0.56)', meanGasketDiameter: 0.764, flangeRating: 20e5, qualifiedPressureMultiplier: 2, basePartFactor: 0.56, designCategoryMultiplier: 1.24, sustainedCategoryMultiplier: 1, hydrotestCategoryMultiplier: 1.33 }),
]);

export const NC3658_JOINT_PRESETS = Object.freeze([
  Object.freeze({ id: 'NC_NPS3_CL1500', label: 'NPS 3 Cl 1500 D15C (8 × 1-1/8" B7; verify Pr)', boltCircleDiameter: 203.2, boltCount: 8, boltRootArea: 447.09588, flangeYieldStrength: 242, boltingAllowableAt38C: 172.4, ratedPressure: 25.55 }),
  Object.freeze({ id: 'NC_NPS4_CL300', label: 'NPS 4 Cl 300 TRN-001 (8 × 3/4" B7)', boltCircleDiameter: 200, boltCount: 8, boltRootArea: 194.83832, flangeYieldStrength: 250, boltingAllowableAt38C: 172.4, ratedPressure: 5.11 }),
  Object.freeze({ id: 'NC_NPS6_CL300', label: 'NPS 6 Cl 300 B16.5 USC (12 × 3/4" B7)', boltCircleDiameter: 269.748, boltCount: 12, boltRootArea: 194.83832, flangeYieldStrength: 248.211, boltingAllowableAt38C: 172.369, ratedPressure: 4.378 }),
  Object.freeze({ id: 'NC_NPS12_CL2500', label: 'NPS 12 Cl 2500 S25B F53 (12 × 2-3/4" B7; verify Pr)', boltCircleDiameter: 619.1, boltCount: 12, boltRootArea: 2980.6392, flangeYieldStrength: 420, boltingAllowableAt38C: 172.4, ratedPressure: 42.55 }),
]);

export function lookupApi526Orifice(letter) {
  return API_526_ORIFICES.find((o) => o.letter === String(letter ?? '').toUpperCase()) ?? null;
}

export function listUg44Options() {
  return Object.entries(UG44_BY_NPS).flatMap(([nps, pairs]) => pairs.flatMap((pair, idx) => (
    pair ? [{ nps: Number(nps), pressureClass: UG44_CLASSES[idx], gasketMm: pair[0], fm: pair[1], ratedPressureKPa: UG44_CLASS_PR_KPA[UG44_CLASSES[idx]] }] : []
  )));
}

export function lookupUg44Flange(pressureClass, nps) {
  const clsIdx = UG44_CLASSES.indexOf(Number(pressureClass));
  const row = UG44_BY_NPS[Number(nps)];
  const pair = clsIdx >= 0 && row ? row[clsIdx] : null;
  if (!pair) return null;
  return {
    pressureClass: UG44_CLASSES[clsIdx],
    nps: Number(nps),
    ratedPressure: UG44_CLASS_PR_KPA[UG44_CLASSES[clsIdx]],
    gasketReactionDiameter: pair[0] / 1000,
    momentFactor: pair[1],
    units: { ratedPressure: 'kPa', gasketReactionDiameter: 'm' },
  };
}

export function lookupGrePreset(id) {
  return GRE_FLANGE_PRESETS.find((item) => item.id === id) ?? null;
}

export function lookupNc3658Preset(id) {
  return NC3658_JOINT_PRESETS.find((item) => item.id === id) ?? null;
}

export function lookupReliefGasPreset(id) {
  return RELIEF_GAS_PRESETS.find((item) => item.id === id) ?? null;
}

export function lookupReliefLiquidPreset(id) {
  return RELIEF_LIQUID_PRESETS.find((item) => item.id === id) ?? null;
}
