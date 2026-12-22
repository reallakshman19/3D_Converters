// R9.3: elastic modulus picker by material and metal temperature, for surge and UG-28 external pressure.
import { formatC, listModulusGroups, lookupElasticModulus } from './elastic-modulus.js';

export const MODULUS_PICKER_ID = 'ELASTIC_MODULUS_TABLE';

const FIELDS = Object.freeze({ 'VIB.SURGE.MOMENTUM': 'youngsModulusPa', 'PIPE.EXTERNAL_PRESSURE.CHECK': 'elasticModulus' });
export const MODULUS_CALC_IDS = Object.freeze(Object.keys(FIELDS));

const BUILT_IN_NOTE = 'Measured or fitted values from a public report, not an ASME code table. For a code calculation, import the code table or type its value.';
const IMPORT_NOTE = 'Read from the table you imported. Check it against your copy of the standard.';

export function elasticModulusSelector() {
  return { key: 'elasticModulus', label: 'Elastic modulus by material and metal temperature', groups: listModulusGroups() };
}

export function resolveModulusPrefill(calculationId, { modulusMaterial, modulusTemperatureC } = {}) {
  const field = FIELDS[calculationId];
  if (!field) return { ok: false, message: `No elastic modulus prefill for ${calculationId}.` };
  const found = lookupElasticModulus(modulusMaterial, modulusTemperatureC);
  if (!found.ok) return { ok: false, message: found.message };
  const at = `${found.label} at ${formatC(found.temperatureC)} °C`;
  return {
    ok: true,
    values: { [field]: Math.round(found.modulusGPa * 1000) },
    inputUnits: { [field]: 'MPa' },
    fieldSources: { [field]: `${at}: ${found.source}` },
    clearKeys: [], pickerId: MODULUS_PICKER_ID, pickerKeys: [field],
    metadata: { source: `Elastic modulus, ${at}`, disclaimer: found.imported ? IMPORT_NOTE : BUILT_IN_NOTE },
  };
}
