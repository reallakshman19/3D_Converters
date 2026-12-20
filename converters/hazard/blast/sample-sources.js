// Explicit non-project sample datasets for screening, benchmark verification, and exploration.
// Every sample dataset carries BENCHMARK_OR_SAMPLE_ONLY qualification and projectTruth: false.

const SAMPLE_FPF1_ZONES = Object.freeze([
  Object.freeze({ zoneId: 'PAR-01', areaName: 'Piperack Starboard', overpressureBar: 0.06, dragBar: 0.06, peakDragCrit1Bar: 0.487, aveDragCrit1Bar: 0.087, durationS: 0.12 }),
  Object.freeze({ zoneId: 'PAR-02', areaName: 'Piperack Aft', overpressureBar: 0.06, dragBar: 0.04, peakDragCrit1Bar: 0.359, aveDragCrit1Bar: 0.053, durationS: 0.12 }),
  Object.freeze({ zoneId: 'PAR-03', areaName: 'Piperack Forward', overpressureBar: 0.08, dragBar: 0.04, peakDragCrit1Bar: 0.329, aveDragCrit1Bar: 0.073, durationS: 0.12 }),
  Object.freeze({ zoneId: 'PAR-04', areaName: 'Piperack Forward (Aux)', overpressureBar: 0.08, dragBar: 0.04, peakDragCrit1Bar: 0.329, aveDragCrit1Bar: 0.073, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-01', areaName: 'Export Gas Compressors', overpressureBar: 0.16, dragBar: 0.04, peakDragCrit1Bar: 0.255, aveDragCrit1Bar: 0.0610567861021317, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-02', areaName: 'Export Gas Drums', overpressureBar: 0.09, dragBar: 0.05, peakDragCrit1Bar: 0.183, aveDragCrit1Bar: 0.04381722296741216, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-03', areaName: 'Starboard Crane Pedestal', overpressureBar: 0.07, dragBar: 0.05, peakDragCrit1Bar: 0.138, aveDragCrit1Bar: 0.03304249600821245, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-04', areaName: 'Flare KO Drums & TEG Contactor', overpressureBar: 0.11, dragBar: 0.07, peakDragCrit1Bar: 0.29, aveDragCrit1Bar: 0.06943712929262036, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-05', areaName: 'Off-Gas & Fuel Gas', overpressureBar: 0.16, dragBar: 0.06, peakDragCrit1Bar: 0.6700813284244361, aveDragCrit1Bar: 0.16044318564958063, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-06', areaName: 'Accommodation', overpressureBar: null, dragBar: null, peakDragCrit1Bar: 0.013825207390670982, aveDragCrit1Bar: 0.0033102852175286605, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-07', areaName: 'SDVs Area - Flowline', overpressureBar: 0.07, dragBar: 0.02, peakDragCrit1Bar: 0.22, aveDragCrit1Bar: 0.084, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Z-08', areaName: 'Separators', overpressureBar: 0.09, dragBar: 0.04, peakDragCrit1Bar: 0.276, aveDragCrit1Bar: 0.093, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Flare Base', areaName: 'Flare Stack Base', overpressureBar: null, dragBar: null, peakDragCrit1Bar: 0.325, aveDragCrit1Bar: 0.083, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Under Deck', areaName: 'Below EL +100000', overpressureBar: 0.06, dragBar: 0.02, peakDragCrit1Bar: 0.001, aveDragCrit1Bar: 0.0002394383768711047, durationS: 0.12 }),
  Object.freeze({ zoneId: 'Upper Deck', areaName: 'Roof & Upper Deck', overpressureBar: 0.07, dragBar: 0.02, peakDragCrit1Bar: 0.171, aveDragCrit1Bar: 0.13, durationS: 0.12 }),
]);

export const BLAST_SAMPLE_DATASETS = Object.freeze({
  SAMPLE_DNV_RPD101_STANDOFF_ZONES: Object.freeze({
    id: 'SAMPLE_DNV_RPD101_STANDOFF_ZONES',
    label: 'DNV-RP-D101 Table 3-1 Screening Envelope (Non-Project Sample)',
    dataQualification: 'BENCHMARK_OR_SAMPLE_ONLY',
    projectTruth: false,
    defaultRegime: 'OVERPRESSURE_AND_DRAG_CRIT2',
    citation: 'DNV-RP-D101 Section 3.11 Table 3-1 (side-on overpressure to dynamic drag pressure sweep)',
    zones: Object.freeze([
      Object.freeze({ zoneId: 'DNV-LOW', areaName: 'Far-field pipe rack sample (0.20 bar)', overpressureBar: 0.20, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.12 }),
      Object.freeze({ zoneId: 'DNV-MOD', areaName: 'Mid-field process deck sample (0.40 bar)', overpressureBar: 0.40, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.10 }),
      Object.freeze({ zoneId: 'DNV-HIGH', areaName: 'Congested module sample (0.80 bar)', overpressureBar: 0.80, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.08 }),
      Object.freeze({ zoneId: 'DNV-SEVERE', areaName: 'Near-source high congestion sample (1.20 bar)', overpressureBar: 1.20, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.06 }),
    ]),
  }),
  SAMPLE_TNO_MULTI_ENERGY_CURVE5: Object.freeze({
    id: 'SAMPLE_TNO_MULTI_ENERGY_CURVE5',
    label: 'TNO Multi-Energy Curve 5 VCE Sample (Non-Project Literature Example)',
    dataQualification: 'BENCHMARK_OR_SAMPLE_ONLY',
    projectTruth: false,
    defaultRegime: 'OVERPRESSURE_AND_DRAG_CRIT2',
    citation: 'TNO Yellow Book Multi-Energy Curve 5 (6.9 GJ / 150 kg propane-air congested rack example)',
    zones: Object.freeze([
      Object.freeze({ zoneId: 'TNO-R25m', areaName: '25 m standoff (Sachs ~0.61)', overpressureBar: 0.65, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.060 }),
      Object.freeze({ zoneId: 'TNO-R40m', areaName: '40 m standoff (Sachs ~0.98)', overpressureBar: 0.38, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.075 }),
      Object.freeze({ zoneId: 'TNO-R65m', areaName: '65 m standoff (Sachs ~1.59)', overpressureBar: 0.18, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.095 }),
      Object.freeze({ zoneId: 'TNO-R100m', areaName: '100 m standoff (Sachs ~2.45)', overpressureBar: 0.09, dragSourceMode: 'DNV_TABLE_3_1', durationS: 0.120 }),
    ]),
  }),
  SAMPLE_FPF1_HC009_BENCHMARK: Object.freeze({
    id: 'SAMPLE_FPF1_HC009_BENCHMARK',
    label: 'FPF1-HC-009 Rev C Greater Stella Benchmark (Non-Project Verification Sample)',
    dataQualification: 'BENCHMARK_OR_SAMPLE_ONLY',
    projectTruth: false,
    defaultRegime: 'OVERPRESSURE_AND_DRAG_CRIT2',
    citation: 'FPF1-HC-009 Rev C (ARC-358-027-R1 & FPF1-ST-G00001-X-TEN-0005)',
    zones: SAMPLE_FPF1_ZONES,
  }),
});

export function listBlastSampleDatasets() {
  return Object.values(BLAST_SAMPLE_DATASETS).map((entry) => Object.freeze({
    id: entry.id,
    label: entry.label,
    dataQualification: entry.dataQualification,
    projectTruth: entry.projectTruth,
    defaultRegime: entry.defaultRegime,
    citation: entry.citation,
    zoneCount: entry.zones.length,
  }));
}

export function getBlastSampleDataset(sampleDatasetId) {
  const key = String(sampleDatasetId || '').trim();
  return BLAST_SAMPLE_DATASETS[key] ?? null;
}
