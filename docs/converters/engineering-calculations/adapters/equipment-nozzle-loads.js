// Shared registry-adapter builder for NEMA SM 23 form nozzle load checks (NEMA SM 23, API 617).
import { ENGINEERING_CALCULATION_CONTRACT_VERSION } from '../contracts.js';
import { composeEngineeringQualification } from '../qualification.js';
import { calculateNozzleLoadsOnBasis } from '../equipment/nema-sm23.js';
import { nemaAxisMapper } from '../equipment/nema-axes.js';

const AUTHORITY = Object.freeze({
  calculationState: 'BENCHMARK_ONLY',
  qualificationState: 'BENCHMARK_ONLY',
  codeCompliance: false,
});

function inputs(config) {
  return Object.freeze([
    {
      key: 'nozzles',
      label: config.nozzlesLabel,
      type: 'array',
      required: true,
      placeholder: config.placeholder,
      help: config.nozzlesHelp,
    },
    { key: 'modelVerticalAxis', label: 'Piping model vertical axis', type: 'enum', values: ['Y', 'Z'], required: true },
    {
      key: 'equipmentCenterlineAxis',
      label: 'Equipment centerline (shaft) direction in model axes',
      type: 'enum',
      values: ['+X', '-X', '+Y', '-Y', '+Z', '-Z'],
      required: true,
      help: 'Must be horizontal: ±X or ±Z when Y is vertical, ±X or ±Y when Z is vertical.',
    },
    {
      key: config.factorKey,
      label: config.factorLabel,
      type: 'number',
      required: true,
      quantity: 'dimensionless',
      canonicalUnit: null,
      minExclusive: 0,
      help: config.factorHelp,
    },
  ]);
}

function outputs(config) {
  const ratio = (key, label) => ({ key, label, type: 'number', quantity: 'dimensionless', canonicalUnit: null });
  return Object.freeze([
    { key: 'allChecksPass', label: `All ${config.shortName} checks pass`, type: 'boolean' },
    ratio('governingUtilization', 'Governing utilization'),
    { key: 'governingIndividualNozzle', label: 'Governing nozzle (individual check)', type: 'string' },
    ratio('individualUtilization', `Highest individual utilization (${config.individualLabel})`),
    ratio('combinedResultantUtilization', `Combined utilization (${config.combinedLabel})`),
    ratio('combinedComponentUtilization', 'Highest combined component utilization'),
    ratio(config.dcOutputKey, `Combined equivalent diameter Dc (${config.diameterUnit})`),
  ]);
}

function axisError(index) {
  const error = new RangeError(`nozzles[${index}].positionMm must have three components.`);
  error.code = 'INPUT_INVALID';
  return error;
}

function toEquipmentAxes(input, sizeField) {
  const map = nemaAxisMapper({ verticalAxis: input.modelVerticalAxis, centerlineAxis: input.equipmentCenterlineAxis });
  return input.nozzles.map((nozzle, index) => {
    if (!Array.isArray(nozzle?.positionMm)) throw axisError(index);
    return {
      id: nozzle.id,
      [sizeField]: nozzle[sizeField],
      positionM: map(nozzle.positionMm.map((value) => Number(value) / 1000)),
      forceN: map(nozzle.forceN ?? []),
      momentNm: map(nozzle.momentNm ?? []),
    };
  });
}

function check(config, id, label, utilization, actual, allowable) {
  return {
    id,
    label,
    actual,
    allowable,
    comparator: '<=',
    utilization,
    status: utilization <= 1 ? 'PASS' : 'FAIL',
    authority: 'BENCHMARK_ONLY',
    basis: config.checkBasis,
    satisfied: utilization <= 1,
    designAuthority: false,
  };
}

function checks(config, result) {
  const prefix = config.checkPrefix;
  const individual = result.individual.map((item) => check(
    config, `${prefix}_INDIVIDUAL_${item.id}`, `Nozzle ${item.id}: ${config.individualLabel}`, item.utilization, item.demand, item.allowable,
  ));
  const combined = result.combined;
  const components = combined.components.map((item) => check(
    config, `${prefix}_COMBINED_${item.component.toUpperCase()}`, `Combined ${item.component}`, item.utilization, item.demand, item.allowable,
  ));
  return [
    ...individual,
    check(config, `${prefix}_COMBINED_RESULTANT`, `Combined: ${config.combinedLabel}`, combined.resultantUtilization, combined.resultantDemand, combined.resultantAllowable),
    ...components,
  ];
}

function resultOutputs(config, result) {
  const governing = result.individual.find((item) => item.id === result.governingIndividualId);
  return {
    allChecksPass: result.pass,
    governingUtilization: result.governingUtilization,
    governingIndividualNozzle: result.governingIndividualId,
    individualUtilization: governing.utilization,
    combinedResultantUtilization: result.combined.resultantUtilization,
    combinedComponentUtilization: result.combined.componentUtilization,
    [config.dcOutputKey]: result.combined.combinedEquivalentDiameter,
  };
}

function assessment(pass, config) {
  return {
    status: pass ? 'PASS' : 'FAIL',
    outcome: pass ? 'PASS' : 'FAIL',
    disposition: pass ? `WITHIN_${config.checkPrefix}_LIMITS` : `${config.checkPrefix}_LIMIT_EXCEEDED`,
    governingEligible: false,
    designAuthority: false,
    codeCompliance: false,
  };
}

function calculator(config) {
  return function calculate(input) {
    const result = calculateNozzleLoadsOnBasis({
      nozzles: toEquipmentAxes(input, config.basis.sizeField),
      allowableFactor: input[config.factorKey],
      basis: config.basis,
    });
    return {
      ok: true,
      outputs: resultOutputs(config, result),
      intermediates: { individual: result.individual, combined: result.combined },
      checks: checks(config, result),
      assessment: assessment(result.pass, config),
      qualification: composeEngineeringQualification({
        method: 'BENCHMARK_ONLY', data: 'BENCHMARK_ONLY', designAuthority: false, reasons: config.reasons,
      }),
      provenance: {
        domainApi: `equipment/nema-sm23:calculateNozzleLoadsOnBasis(${config.basisId})`,
        axisMapping: `${input.modelVerticalAxis}-vertical, centerline ${input.equipmentCenterlineAxis}`,
        validationBasis: config.checkBasis,
      },
      evidence: { domainResult: result, authorityBoundary: 'BENCHMARK_ONLY_NOT_CODE_OR_DESIGN_AUTHORITY' },
    };
  };
}

export function createNozzleLoadDefinition(config) {
  return {
    contractVersion: ENGINEERING_CALCULATION_CONTRACT_VERSION,
    id: config.id,
    family: 'EQUIP',
    name: config.name,
    shortName: config.shortName,
    methodRevision: config.methodRevision,
    purpose: config.purpose,
    authority: AUTHORITY,
    applicability: Object.freeze({ description: config.description, limitations: Object.freeze([...config.limitations]) }),
    inputs: inputs(config),
    outputs: outputs(config),
    calculate: calculator(config),
  };
}
