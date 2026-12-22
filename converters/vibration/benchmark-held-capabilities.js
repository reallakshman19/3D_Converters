// VIB calcs that run on their own page but are held out of the EI main-line total, because a benchmark family the
// total needs does not exist yet. A held calc is known to the registry, so it does not block the other mechanisms.
// Its mechanism stays NOT_EXECUTABLE: a line that needs it reports BENCHMARK_NOT_READY and gets no total.
// To release a calc, delete its row here and give the mechanism its B1 and B2 families in benchmark-registry.js.

export const HELD_BENCHMARK_CAPABILITIES = Object.freeze([
  Object.freeze({
    capabilityId: 'VIB.CAVITATION.FLASHING', mechanismId: 'cavitationFlashing',
    reason: 'B1_CONTROLLED_FAMILY_MISSING',
    detail: 'No published EI T2.9 worked example found; only hand cases (tests/fixtures/cavitation-t29-benchmark-cases.json).',
  }),
]);

// The hold counts only while the mechanism itself is not executable, so it can never excuse a missing family there.
export function heldActiveCapabilityIds(activeCapabilityIds, mechanisms) {
  const notExecutable = new Set(mechanisms.filter((item) => item.executionRequirement !== 'EXECUTABLE').map((item) => item.mechanismId));
  const held = new Set(HELD_BENCHMARK_CAPABILITIES.filter((row) => notExecutable.has(row.mechanismId)).map((row) => row.capabilityId));
  return activeCapabilityIds.filter((id) => held.has(id));
}
