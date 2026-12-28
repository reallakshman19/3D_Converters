const GUIDANCE = Object.freeze({
  'VIB.SLUG.TIME_HISTORY': Object.freeze({
    bends: Object.freeze({
      help: 'One entry per bend in flow order: outsideDiameterMm, wallThicknessMm, bendRadiusMm, bendAngleDeg, and from the second bend on tanToTanMm (tangent-to-tangent length from the previous bend). Optional bendNo and nodeNo label the CAESAR export.',
      example: Object.freeze([
        Object.freeze({ bendNo: 1, nodeNo: '120', outsideDiameterMm: 219.1, wallThicknessMm: 8.18, bendRadiusMm: 305, bendAngleDeg: 90 }),
        Object.freeze({ bendNo: 2, nodeNo: '140', outsideDiameterMm: 219.1, wallThicknessMm: 8.18, bendRadiusMm: 305, bendAngleDeg: 90, tanToTanMm: 4255 }),
      ]),
    }),
  }),
  'EQUIP.API610.NOZZLE_LOADS': Object.freeze({
    nozzles: Object.freeze({
      help: 'One entry per pump nozzle, in the piping model axes: id, nominalSizeIn (NPS 2, 3, 4, 6, 8, 10, 12, 14 or 16), centerlineAxis (X, Y or Z), forceN [Fx, Fy, Fz] and momentNm [Mx, My, Mz] acting on the flange.',
      example: Object.freeze([
        Object.freeze({ id: 'Suction', nominalSizeIn: 6, centerlineAxis: 'X', forceN: [1000, -2000, 500], momentNm: [800, -300, 900] }),
        Object.freeze({ id: 'Discharge', nominalSizeIn: 4, centerlineAxis: 'Y', forceN: [100, 1500, -900], momentNm: [200, 900, -400] }),
      ]),
    }),
  }),
  'EQUIP.API617.LOAD_CHECK': Object.freeze({
    nozzles: Object.freeze({
      help: 'One entry per connected nozzle, in the piping model axes: id, nominalDiameterMm (DN, e.g. 200 for 8 in), positionMm [x, y, z] from the resolution point, forceN [Fx, Fy, Fz] and momentNm [Mx, My, Mz] acting on the nozzle.',
      example: Object.freeze([
        Object.freeze({ id: 'Suction', nominalDiameterMm: 200, positionMm: [0, 0, 0], forceN: [216, -7293, -2491], momentNm: [-404, -6841, -3676] }),
        Object.freeze({ id: 'Discharge', nominalDiameterMm: 150, positionMm: [-433, 0, 284], forceN: [3460, -6734, -95], momentNm: [-488, 11224, 920] }),
      ]),
    }),
  }),
  'EQUIP.NEMA_SM23.LOAD_CHECK': Object.freeze({
    nozzles: Object.freeze({
      help: 'One entry per connected nozzle, in the piping model axes: id, nominalSizeIn (NPS, inches), positionMm [x, y, z] from the resolution point, forceN [Fx, Fy, Fz] and momentNm [Mx, My, Mz] acting on the nozzle.',
      example: Object.freeze([
        Object.freeze({ id: 'Exhaust', nominalSizeIn: 24, positionMm: [0, 0, 0], forceN: [1949, 4337, -5038], momentNm: [-13315, -15188, 920] }),
        Object.freeze({ id: 'Inlet', nominalSizeIn: 20, positionMm: [-500, 0, -650], forceN: [14480, -12169, -6954], momentNm: [-8256, 6271, -8114] }),
      ]),
    }),
  }),
  'PIPE.B313.MATERIAL_DESIGN': Object.freeze({
    material: Object.freeze({
      help: 'Optional material identity object. Prefer the separate Material ID or Material family fields when they are sufficient.',
      example: Object.freeze({ family: 'DSS' }),
    }),
    factorOverrides: Object.freeze({
      help: 'Older JSON form of the typed S, E, W and Y fields, kept so saved requests still open. Use the typed fields instead; a factor given in both places is refused.',
      example: Object.freeze({ S: 170, E: 1, W: 1, Y: 0.4 }),
    }),
  }),
  'PIPE.B313.CH9.RESOLVE_BASIS': Object.freeze({
    basisPackage: Object.freeze({
      help: 'Governed Chapter IX basis-package shape. Replace the empty master arrays with governed rows carrying the required source and qualification custody; this shape alone is not design authority.',
      example: Object.freeze({
        packageVersion: 'b313-ch9-basis-package/v1',
        query: Object.freeze({
          materialId: 'TEST-MAT',
          b313Edition: '2024',
          materialTemperatureC: 150,
          productId: 'TEST-PROD-NPS4',
        }),
        masters: Object.freeze({
          materialAllowable: Object.freeze([]),
          pipeProduct: Object.freeze([]),
          pipeDimension: Object.freeze([]),
          manufacturingTolerance: Object.freeze([]),
          sources: Object.freeze([]),
        }),
      }),
    }),
  }),
  'PIPE.B313.CH9.STRAIGHT_PRESSURE_FROM_BASIS': Object.freeze({
    basisPackage: Object.freeze({
      help: 'Governed Chapter IX basis-package shape. Replace the empty master arrays with governed rows carrying the required source and qualification custody; this shape alone is not design authority.',
      example: Object.freeze({
        packageVersion: 'b313-ch9-basis-package/v1',
        query: Object.freeze({
          materialId: 'TEST-MAT',
          b313Edition: '2024',
          materialTemperatureC: 150,
          productId: 'TEST-PROD-NPS4',
        }),
        masters: Object.freeze({
          materialAllowable: Object.freeze([]),
          pipeProduct: Object.freeze([]),
          pipeDimension: Object.freeze([]),
          manufacturingTolerance: Object.freeze([]),
          sources: Object.freeze([]),
        }),
      }),
    }),
  }),
  'PIPE.B313.CH9.FATIGUE_USER_REVIEW': Object.freeze({
    spectrum: Object.freeze({
      help: 'Transient-spectrum header used by the Chapter IX engineering-review fatigue intake.',
      example: Object.freeze({ spectrumId: 'S1', designLifeYears: 20 }),
    }),
    states: Object.freeze({
      help: 'JSON array of operating-state rows. State IDs referenced by transitions must exist in this array.',
      example: Object.freeze([
        Object.freeze({ spectrumId: 'S1', stateId: 'LOW', pressureMpa: 5, materialTemperatureC: 40, structuralTemperatureC: 40 }),
        Object.freeze({ spectrumId: 'S1', stateId: 'HIGH', pressureMpa: 30, materialTemperatureC: 40, structuralTemperatureC: 40 }),
      ]),
    }),
    transitions: Object.freeze({
      help: 'JSON array of pressure-cycle transitions linking declared operating states.',
      example: Object.freeze([
        Object.freeze({ spectrumId: 'S1', cycleId: 'C1', fromStateId: 'LOW', toStateId: 'HIGH', totalCycles: 10000, category: 'PROCESS_CYCLE' }),
      ]),
    }),
    externalResults: Object.freeze({
      help: 'Engineering-review Seq/N rows. Provenance/checker custody may be advisory in this review route, but numerical inputs still fail closed when invalid.',
      example: Object.freeze([
        Object.freeze({
          cycleId: 'C1',
          locationId: 'BORE_INNER_SURFACE',
          fromStateId: 'LOW',
          toStateId: 'HIGH',
          userAlternatingStressIntensityMpa: 87.91596640349115,
          equivalentAlternatingStressMpa: 95,
          permissibleCycles: 20000,
        }),
      ]),
    }),
  }),
  'PIPE.B313.CH9.FATIGUE_USER_CALCULATED': Object.freeze({
    spectrum: Object.freeze({
      help: 'Governed transient-spectrum header for the formal USER_CALCULATED_KD3 intake.',
      example: Object.freeze({ spectrumId: 'S1', designLifeYears: 20 }),
    }),
    states: Object.freeze({
      help: 'JSON array of governed operating-state rows. State IDs referenced by transitions must exist in this array.',
      example: Object.freeze([
        Object.freeze({ spectrumId: 'S1', stateId: 'LOW', pressureMpa: 5, materialTemperatureC: 40, structuralTemperatureC: 40 }),
        Object.freeze({ spectrumId: 'S1', stateId: 'HIGH', pressureMpa: 30, materialTemperatureC: 40, structuralTemperatureC: 40 }),
      ]),
    }),
    transitions: Object.freeze({
      help: 'JSON array of governed pressure-cycle transitions linking declared operating states.',
      example: Object.freeze([
        Object.freeze({ spectrumId: 'S1', cycleId: 'C1', fromStateId: 'LOW', toStateId: 'HIGH', totalCycles: 10000, category: 'PROCESS_CYCLE' }),
      ]),
    }),
    externalResults: Object.freeze({
      help: 'Formal external KD-3 Seq/N rows. Each row requires controlled calculation-basis evidence with distinct calculatedBy and checkedBy identities.',
      example: Object.freeze([
        Object.freeze({
          cycleId: 'C1',
          locationId: 'BORE_INNER_SURFACE',
          fromStateId: 'LOW',
          toStateId: 'HIGH',
          userAlternatingStressIntensityMpa: 87.91596640349115,
          equivalentAlternatingStressMpa: 95,
          permissibleCycles: 20000,
          calculationBasis: Object.freeze({
            code: 'ASME BPVC VIII-3',
            edition: '2025',
            methodRef: 'KD-3 external calculation',
            calculationRef: 'HP-FAT-EXT-001',
            calculatedBy: 'ENGINEER_A',
            checkedBy: 'ENGINEER_B',
            checkedAt: '2026-08-16T04:30:00Z',
          }),
        }),
      ]),
    }),
  }),
});

export function isEngineeringConsoleAggregateField(field) {
  return ['object', 'array', 'table'].includes(field?.type);
}

export function usesGenericEngineeringConsoleInputSurface(definition) {
  const surface = definition?.ui?.productSurface;
  return !surface || surface === 'ENGINEERING_CALCULATIONS';
}

export function getEngineeringConsoleJsonGuidance(definition, field) {
  if (!definition?.id || !field?.key) return null;
  return GUIDANCE[definition.id]?.[field.key] ?? null;
}

export function engineeringConsoleJsonExampleText(definition, field) {
  const guidance = getEngineeringConsoleJsonGuidance(definition, field);
  if (!guidance || guidance.example === undefined) return '';
  try {
    return JSON.stringify(guidance.example, null, 2);
  } catch {
    return '';
  }
}
