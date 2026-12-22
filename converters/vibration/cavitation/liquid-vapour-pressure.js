// Vapour pressure Pv of a pure liquid at its upstream temperature, from the generated CoolProp table.
// EI AVIFF Appendix B.5: for oil, glycol and condensate EI lists no typical values; those take an entered Pv
// or, when it is not known, the EI B.5 rule (LOF 1).
import { LIQUID_PV_SOURCE, LIQUID_PV_TABLE } from './liquid-vapour-pressure-data.js';

const BY_KEY = new Map(LIQUID_PV_TABLE.map((row) => [row.key, row]));

export const PV_LIQUID_KEYS = Object.freeze(LIQUID_PV_TABLE.map((row) => row.key));

export function listPvLiquids() {
  return LIQUID_PV_TABLE.map(({ key, label, tMinC, tMaxC, eos }) => ({ key, label, tMinC, tMaxC, eos }));
}

function interpolate(row, temperatureC) {
  const offset = (temperatureC - row.tMinC) / LIQUID_PV_SOURCE.stepC;
  const i = Math.min(Math.floor(offset), row.pvKpa.length - 2);
  const t0 = row.tMinC + i * LIQUID_PV_SOURCE.stepC;
  const x0 = 1 / (t0 + 273.15);
  const x1 = 1 / (t0 + LIQUID_PV_SOURCE.stepC + 273.15);
  const x = 1 / (temperatureC + 273.15);
  const l0 = Math.log(row.pvKpa[i]);
  const l1 = Math.log(row.pvKpa[i + 1]);
  return Math.exp(l0 + (l1 - l0) * (x - x0) / (x1 - x0));
}

export function lookupLiquidVapourPressure(liquidKey, temperatureC) {
  const row = BY_KEY.get(String(liquidKey ?? '').trim().toUpperCase());
  if (!row) return { ok: false, code: 'T29_LIQUID_REQUIRED', message: `Choose the liquid from the list (${PV_LIQUID_KEYS.length} pure liquids), or enter Pv.`, field: 'liquid' };
  const t = Number(temperatureC);
  if (temperatureC === undefined || temperatureC === null || temperatureC === '' || !Number.isFinite(t)) {
    return { ok: false, code: 'T29_TEMPERATURE_REQUIRED', message: 'Upstream liquid temperature is required to read Pv.', field: 'upstreamTemperatureC' };
  }
  if (t < row.tMinC || t > row.tMaxC) {
    return { ok: false, code: 'T29_TEMPERATURE_OUT_OF_TABLE', message: `${row.label}: the Pv table covers ${row.tMinC} to ${row.tMaxC} degC; ${t} degC is outside it. Enter Pv instead.`, field: 'upstreamTemperatureC' };
  }
  const pvKpa = interpolate(row, t);
  return {
    ok: true,
    pvPa: pvKpa * 1000,
    source: `${LIQUID_PV_SOURCE.library} saturation pressure, ${row.label} (EOS ${row.eos}) at ${t} degC; doi:${LIQUID_PV_SOURCE.doi}`,
  };
}
