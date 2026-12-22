// EI AVIFF Guidelines 2nd Edition (2008), Section T2.9.2, printed page 69 (PDF page 77): the table of typical
// liquid pressure recovery factors FL under Flowchart T2-9. EI calls these "typical values"; a valve datasheet
// FL, entered by the user, takes precedence. Source copy: reallakshman19/Common at 1b31aeb9,
// "EI - AVIFF Guidelines 2nd Edition.pdf".

export const T29_FL_SOURCE = 'EI AVIFF 2nd Ed. T2.9.2, typical FL table, printed p. 69';
export const T29_VALVE_TYPES = Object.freeze(['BALL', 'BUTTERFLY', 'GLOBE', 'GATE', 'OTHER']);

const EI_TYPICAL_FL = Object.freeze({ BALL: 0.6, BUTTERFLY: 0.62, GLOBE: 0.9, GATE: 0.6 });

// Returns the EI typical FL for a listed valve type, or null for OTHER and anything not in the EI table.
export function eiTypicalFl(valveType) {
  const key = String(valveType ?? '').trim().toUpperCase();
  return Object.hasOwn(EI_TYPICAL_FL, key) ? EI_TYPICAL_FL[key] : null;
}
