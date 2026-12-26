// ASME B31.3-2022 basic allowable stress S in tension, Table A-1M (MPa, °C), for the six
// materials of the B31.3 material picker. S only: the Code's E (Table A-1A/A-1B), W (302.3.5)
// and Y (Table 304.1.1) are not part of this data. Values are the printed columns only:
// nothing is interpolated and nothing is offered above the material's maximum use temperature.
// The first column covers the minimum temperature up to 40 °C. Notes are written in our own
// words; read the Code's own notes before relying on a value.

export const B313_2022_STRESS_EDITION = 'ASME B31.3-2022';
export const B313_2022_STRESS_TABLE = 'Table A-1M';
export const B313_2022_STRESS_SOURCE = 'ASME B31.3-2022 Table A-1M, basic allowable stress S in tension (MPa)';

// Column basis (Code note 2b): T = governed by tensile strength (printed in italics),
// Y = governed by yield strength (normal type), C = time-dependent, creep range (bold).
export const B313_2022_COLUMN_BASIS = Object.freeze({
  T: 'set by tensile strength',
  Y: 'set by yield strength',
  C: 'time-dependent (creep range)',
});

const NOTE_TEXT = Object.freeze({
  3: 'These austenitic stainless values may not apply if the material has had a final heat treatment other than the one required. The extract on file cuts this note off, so read the rest in the Code.',
  25: 'Duplex grades can lose toughness after long service at about 316 °C and above.',
  26: 'Unstabilized austenitic grades become more prone to carbide precipitation at grain boundaries as carbon rises above 0.03 %.',
  28: 'Above 538 °C these values hold only when the carbon content is 0.04 % or more.',
  57: 'Carbon steel can graphitize after long exposure above 427 °C.',
});

// Each row: [temperature °C, S MPa, basis]. 40 stands for "minimum temperature to 40 °C".
const row = (temperatureC, sMPa, basis) => Object.freeze({ temperatureC, sMPa, basis });
const rows = (list) => Object.freeze(list.map(([t, s, b]) => row(t, s, b)));

const CS_A106_A333 = [
  [40, 138, 'T'], [65, 138, 'T'], [100, 138, 'T'], [150, 138, 'T'], [200, 138, 'T'],
  [250, 132, 'Y'], [300, 126, 'Y'], [325, 122, 'Y'], [350, 118, 'Y'], [375, 113, 'C'],
  [400, 95.1, 'C'], [425, 79.5, 'C'], [450, 62.6, 'C'], [475, 45.0, 'C'], [500, 31.7, 'C'],
  [525, 21.4, 'C'], [550, 14.2, 'C'], [575, 9.40, 'C'],
];

const TP316 = [
  [40, 138, 'Y'], [65, 138, 'Y'], [100, 138, 'Y'], [125, 138, 'Y'], [150, 138, 'Y'],
  [175, 138, 'Y'], [200, 134, 'Y'], [225, 129, 'Y'], [250, 125, 'Y'], [275, 122, 'Y'],
  [300, 119, 'Y'], [325, 116, 'Y'], [350, 114, 'Y'], [375, 112, 'Y'], [400, 111, 'Y'],
  [425, 110, 'Y'], [450, 109, 'Y'], [475, 108, 'Y'], [500, 107, 'Y'], [525, 106, 'Y'],
  [550, 105, 'Y'], [575, 97.8, 'C'], [600, 80.8, 'C'], [625, 65.0, 'C'], [650, 50.4, 'C'],
  [675, 38.6, 'C'], [700, 29.6, 'C'], [725, 23.0, 'C'], [750, 17.4, 'C'], [775, 13.3, 'C'],
  [800, 10.4, 'C'],
];

const TP304 = [
  [40, 138, 'Y'], [65, 138, 'Y'], [100, 138, 'Y'], [125, 138, 'Y'], [150, 138, 'Y'],
  [175, 134, 'Y'], [200, 129, 'Y'], [225, 125, 'Y'], [250, 122, 'Y'], [275, 119, 'Y'],
  [300, 116, 'Y'], [325, 113, 'Y'], [350, 111, 'Y'], [375, 109, 'Y'], [400, 107, 'Y'],
  [425, 105, 'Y'], [450, 103, 'Y'], [475, 101, 'Y'], [500, 99.1, 'Y'], [525, 97.3, 'Y'],
  [550, 95.5, 'Y'], [575, 78.9, 'C'], [600, 63.8, 'C'], [625, 51.6, 'C'], [650, 41.6, 'C'],
  [675, 32.9, 'C'], [700, 26.5, 'C'], [725, 21.3, 'C'], [750, 17.2, 'C'], [775, 14.1, 'C'],
  [800, 11.2, 'C'],
];

const S31803 = [
  [40, 207, 'T'], [65, 207, 'T'], [100, 207, 'T'], [125, 204, 'T'], [150, 199, 'T'],
  [175, 196, 'T'], [200, 193, 'T'], [225, 190, 'T'], [250, 188, 'T'], [275, 187, 'T'],
  [300, 186, 'T'],
];

const S32760 = [
  [40, 250, 'T'], [65, 250, 'T'], [100, 248, 'T'], [125, 243, 'T'], [150, 238, 'T'],
  [175, 236, 'T'], [200, 234, 'T'], [225, 233, 'T'], [250, 233, 'T'], [275, 233, 'T'],
  [300, 233, 'T'],
];

const material = (spec) => Object.freeze({ ...spec, notes: Object.freeze(spec.notes), columns: rows(spec.columns) });

export const B313_2022_ALLOWABLE_STRESS = Object.freeze([
  material({ materialId: 'CS-A106-B', label: 'ASTM A106 B', uns: 'K03006', minTemperature: 'curve B of Fig. 323.2.2A', maxTemperatureC: 593, tensileMPa: 414, yieldMPa: 241, notes: [57], columns: CS_A106_A333 }),
  material({ materialId: 'LTCS-A333-6', label: 'ASTM A333 6', uns: 'K03006', minTemperature: '-46 °C', maxTemperatureC: 593, tensileMPa: 414, yieldMPa: 241, notes: [57], columns: CS_A106_A333 }),
  material({ materialId: 'SS-A312-TP304', label: 'ASTM A312 TP304', uns: 'S30400', minTemperature: '-254 °C', maxTemperatureC: 816, tensileMPa: 517, yieldMPa: 207, notes: [3, 26, 28], columns: TP304 }),
  material({ materialId: 'SS-A312-TP316', label: 'ASTM A312 TP316', uns: 'S31600', minTemperature: '-254 °C', maxTemperatureC: 816, tensileMPa: 517, yieldMPa: 207, notes: [3, 26, 28], columns: TP316 }),
  material({ materialId: 'DSS-A790-S31803', label: 'ASTM A790 S31803', uns: 'S31803', minTemperature: '-51 °C', maxTemperatureC: 316, tensileMPa: 621, yieldMPa: 448, notes: [25], columns: S31803 }),
  material({ materialId: 'SDSS-A790-S32760', label: 'ASTM A790 S32760', uns: 'S32760', minTemperature: '-51 °C', maxTemperatureC: 316, tensileMPa: 750, yieldMPa: 550, notes: [25], columns: S32760 }),
]);

export function columnLabel(temperatureC) {
  return temperatureC === 40 ? 'min. to 40 °C' : `${temperatureC} °C`;
}

export function noteText(noteNumber) {
  return NOTE_TEXT[noteNumber] ?? null;
}

export function findB3132022Material(materialId) {
  return B313_2022_ALLOWABLE_STRESS.find((m) => m.materialId === materialId) ?? null;
}

export function listB3132022StressMaterials() {
  return B313_2022_ALLOWABLE_STRESS.map((m) => ({
    materialId: m.materialId,
    label: m.label,
    maxTemperatureC: m.maxTemperatureC,
    temperaturesC: m.columns.map((c) => c.temperatureC),
  }));
}

// Exact printed column only. Anything else is refused with the reason, never estimated.
export function lookupB3132022AllowableStress(materialId, temperatureC) {
  const mat = findB3132022Material(materialId);
  if (!mat) return { ok: false, code: 'B313_2022_MATERIAL_NOT_IN_TABLE', message: `${materialId} is not one of the six materials in the built-in ${B313_2022_STRESS_EDITION} table.` };
  const t = Number(temperatureC);
  if (!Number.isFinite(t)) return { ok: false, code: 'B313_2022_TEMPERATURE_MISSING', message: 'Pick a temperature column.' };
  if (t > mat.maxTemperatureC) return { ok: false, code: 'B313_2022_ABOVE_MAX_TEMPERATURE', message: `${mat.label} has no ${B313_2022_STRESS_TABLE} value above its maximum use temperature of ${mat.maxTemperatureC} °C.` };
  const col = mat.columns.find((c) => c.temperatureC === t);
  if (!col) return { ok: false, code: 'B313_2022_NOT_A_PRINTED_COLUMN', message: `${t} °C is not a printed ${B313_2022_STRESS_TABLE} column for ${mat.label}; pick a printed column. Values are not interpolated here.` };
  return {
    ok: true,
    materialId: mat.materialId,
    label: mat.label,
    temperatureC: t,
    columnLabel: columnLabel(t),
    allowableStressMPa: col.sMPa,
    basis: B313_2022_COLUMN_BASIS[col.basis],
    minTemperature: mat.minTemperature,
    maxTemperatureC: mat.maxTemperatureC,
    notes: mat.notes.map(noteText),
    source: `${B313_2022_STRESS_SOURCE}, ${mat.label} (UNS ${mat.uns}), column ${columnLabel(t)}`,
  };
}
