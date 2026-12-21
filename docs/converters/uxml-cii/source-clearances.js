const ATTRIBUTE = 'PIPETOOLS-SUPPORT-CLEARANCES';
const AXES = ['X', 'Y', 'Z'];
const EQUAL_MM = 1e-8;
const RELATIVE = Object.freeze({ GUIDE: ['guide', 'LATERAL'], LINESTOP: ['stop', 'AXIAL'] });

function straightAxis(a, b) {
  if (!a || !b) return null;
  const vector = ['x', 'y', 'z'].map((key) => b[key] - a[key]);
  const axes = AXES.filter((_, index) => Math.abs(vector[index]) > 0.01);
  return axes.length === 1 ? axes[0] : null;
}

function relativeAxis(frameAxis, kind) {
  if (kind === 'LINESTOP') return frameAxis;
  if (frameAxis === 'X') return 'Y';
  if (frameAxis === 'Y') return 'X';
  return null;
}

/** Explicit CAESAR vertical restraint and double-acting GUIDE/LIM clearances in stored UXML axes. */
export function sourceClearanceAttributes(restraints, hostEnds, carrierEnds) {
  const [rest, ...sides] = restraints;
  if (rest?.kind !== 'REST' || rest.frame !== 'GLOBAL' || rest.direction !== 'Z' || typeof rest.unilateral !== 'boolean') return {};
  const gap = rest.gap ?? 0;
  const clearances = [{ role: 'rest', axis: 'Z', neg: gap, pos: rest.unilateral ? 'free' : gap }];
  if (sides.length) {
    const axis = straightAxis(...hostEnds);
    if (!axis || axis === 'Z' || !carrierEnds || straightAxis(...carrierEnds) !== axis) return {};
    for (const kind of ['GUIDE', 'LINESTOP']) {
      const matching = sides.filter((row) => row.kind === kind);
      if (!matching.length) continue;
      const [row] = matching, [role, direction] = RELATIVE[kind];
      if (matching.length !== 1 || row.frame !== 'PIPE' || row.direction !== direction || row.unilateral !== false ||
          row.stiffness != null || row.frictionCoefficient > 0) return {};
      const restrainedAxis = relativeAxis(axis, kind);
      const gap = row.gap ?? 0;
      clearances.push({ role, axis: restrainedAxis, neg: gap, pos: gap });
    }
  }
  if (clearances.length !== restraints.length) return {};
  return { [ATTRIBUTE]: JSON.stringify({ clearances, mappedRest: true }) };
}

/** A single CII GUIDE/LIM slot can only carry equal clearances on both sides. */
export function readSourceClearances(component, restraints, hostEnds) {
  const raw = component?.rawAttributes?.[ATTRIBUTE];
  if (raw == null || raw === '') return {};
  let value;
  try { value = JSON.parse(raw); } catch { return { error: 'The support clearance data is invalid.' }; }
  if (!value || typeof value !== 'object') return { error: 'The support clearance data is invalid.' };
  if (value.unconfirmedGaps != null && (!Array.isArray(value.unconfirmedGaps) || value.unconfirmedGaps.length)) {
    return { error: 'Confirm the clearance on each named side before converting.' };
  }
  if (!Array.isArray(value.clearances) || !value.clearances.length) return { error: 'The support clearance data is incomplete.' };
  const valid = (number) => Number.isFinite(number) && number >= 0;
  const explicitGaps = new Map();
  for (const restraint of restraints) {
    const kind = String(restraint.kind ?? '').toUpperCase();
    const role = kind === 'REST' ? 'rest' : RELATIVE[kind]?.[0];
    const rows = value.clearances.filter((row) => row?.role === role);
    if (!role || rows.length !== 1) return { error: 'The clearance roles must match the declared restraints.' };
    const [row] = rows;
    const axis = role === 'rest' ? 'Z' : relativeAxis(straightAxis(...hostEnds), kind);
    if (!axis || row.axis !== axis || !valid(row.neg)) {
      return { error: 'A clearance is unset or its axis does not match the restraint and host pipe.' };
    }
    if (role === 'rest' && restraint.unilateral !== false) {
      if (row.pos !== 'free') return { error: 'A one-way rest must allow lift-off on +Z.' };
    } else if (restraint.unilateral === true || !valid(row.pos) || Math.abs(row.neg - row.pos) > EQUAL_MM) {
      return { error: 'The current CII restraint writer needs equal clearances on both sides of this two-way restraint.' };
    }
    if (restraint.gap != null && (!valid(restraint.gap) || Math.abs(restraint.gap - row.neg) > EQUAL_MM)) {
      return { error: 'The side clearance conflicts with the restraint gap.' };
    }
    explicitGaps.set(restraint, row.neg);
  }
  if (explicitGaps.size !== value.clearances.length) return { error: 'Extra clearance rows have no matching restraint.' };
  return { explicitGaps };
}
