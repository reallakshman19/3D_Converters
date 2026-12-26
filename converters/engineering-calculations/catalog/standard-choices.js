// R9.4: inputs with a small standard set. The page offers these as a dropdown; the calc still gets
// the same plain value, and "Other" keeps the typed field. Only sets that come from a named standard
// or from the method's own table belong here, each with its source.
import { B313_MATERIAL_FACTOR_MASTER } from '../../b313-material-factors/default-b313-material-factor-data.js';
import { MILL_TOLERANCE_SOURCE } from './basis-prefill.js';

const MASTER_SOURCE = 'the B31.3 material master (project file)';
const FAMILY_NAMES = Object.freeze({ CS: 'carbon steel', LTCS: 'low-temperature carbon steel', SS: 'austenitic stainless steel', DSS: 'duplex stainless steel', SDSS: 'super duplex stainless steel' });

const ROUTE_NAMES = Object.freeze({ SEAMLESS: 'Seamless', EFW_DOUBLE_BUTT: 'EFW, double butt weld', EFW_SINGLE_BUTT: 'EFW, single butt weld', EFW_100_PERCENT_RT: 'EFW, 100 % radiographed' });

const option = (value, label) => Object.freeze({ value, label });
const choices = (source, options, other) => Object.freeze({ source, other, options: Object.freeze(options) });
const { materials, families, factors } = B313_MATERIAL_FACTOR_MASTER;
const routes = [...new Set(factors.E.records.map((row) => row.manufacturingRoute).filter(Boolean))];

const MILL_TOLERANCE = choices(MILL_TOLERANCE_SOURCE, [option(Object.freeze({ basis: 'percent', value: 12.5 }), '12.5 % (ASTM A106, A53, A333)')], true);

const BLAST_CD_SOURCE = 'DNVGL-RP-D101 (July 2017) 3.11.2.5, which follows API RP 2FB';

const STANDARD_CHOICES = Object.freeze({
  'HAZARD.BLAST.SCREENING': Object.freeze({
    dragCoefficient: choices(BLAST_CD_SOURCE, [option(1, '1.0 for piping (DNVGL-RP-D101 3.11.2.5, API RP 2FB)')], true),
  }),
  'VIB.SLUG.TIME_HISTORY': Object.freeze({
    elbowAngleDeg: choices('ASME B16.9 factory-made 45 and 90 degree elbows and 180 degree returns', [option(45, '45 degrees'), option(90, '90 degrees'), option(180, '180 degrees (return)')], true),
  }),
  'PIPE.B313.THICKNESS': Object.freeze({ negativeMillTolerance: MILL_TOLERANCE }),
  'PIPE.B313.MATERIAL_DESIGN': Object.freeze({
    negativeMillTolerance: MILL_TOLERANCE,
    dimensionStandard: choices('the two pipe size standards in the project pipe master', [option('ASME B36.10M', 'ASME B36.10M (steel)'), option('ASME B36.19M', 'ASME B36.19M (stainless)')], false),
    materialId: choices(MASTER_SOURCE, materials.map((row) => option(row.materialId, `${row.spec} ${row.grade} (${row.family})`)), false),
    materialFamily: choices(MASTER_SOURCE, families.map((id) => option(id, `${id}, ${FAMILY_NAMES[id] ?? 'see the material master'}`)), false),
    manufacturingRoute: choices(MASTER_SOURCE, routes.map((id) => option(id, ROUTE_NAMES[id] ?? id)), false),
  }),
});

export function getStandardChoices(calculationId, fieldKey) {
  return STANDARD_CHOICES[calculationId]?.[fieldKey] ?? null;
}

export function listStandardChoiceFields() {
  return Object.entries(STANDARD_CHOICES).flatMap(([calculationId, fields]) => Object.keys(fields).map((fieldKey) => ({ calculationId, fieldKey })));
}
