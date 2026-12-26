// Plain on-screen wording for calculation limitation lines (R10.15, owner Dec 26:
// "remove qualified, screen only etc"). Display only: the registry text, exports and
// stored records keep their original wording. A line mapped to null is a status label
// with no limit in it, so it is left off the page. Real terms of art stay as written,
// such as the GRE "qualified pressure" and EI "advanced screening".

const DROP = null;

const LINES = Object.freeze({
  'No design authority.': DROP,
  'No Code/design authority.': DROP,
  'Design authority and Code compliance are not established.': DROP,
  'Screening only; designAuthority=false.': DROP,
  'Loads only; designAuthority=false.': DROP,
  'Bounded screening authority only; designAuthority=false.': DROP,
  'Production product with bounded screening authority only; designAuthority=false.': DROP,
  'Assessment-level screening authority only; no design authority.': DROP,
  'Engineering code-text review required before design authority.': 'Have the B31.3 code text reviewed before using the result for design.',
  'Qualification depends on exact factor/master status and method review.': 'Check the S, E, W and Y values and the method before design use.',
  'Production master authority is not established by this definition.': 'The material data used here is not a project master.',
  'Section II-D mechanical properties are not accepted as B31.3 allowable-stress authority.': 'Section II-D properties are not used as B31.3 allowable stresses.',
  'No fatigue or component qualification.': 'Does not check fatigue or components.',
  'Licensed B31.3 Chapter IX verification is required before design authority.': 'Check against the licensed B31.3 Chapter IX text before design use.',
  'No fatigue, component, routed-system, FEA, or vibration qualification.': 'Does not check fatigue, components, the routed system, FEA or vibration.',
  'No fatigue, component, routed-system, or FEA qualification.': 'Does not check fatigue, components, the routed system or FEA.',
  'Native CORE KD320 is not qualified.': "The app's own KD-320 calculation is not verified and is not used here.",
  'External Seq and N remain user/external calculation authority.': 'Seq and N come from your own external calculation.',
  'Caller-supplied external data are not automatically project-approved or governed master data.': 'External data you enter is not treated as approved project data.',
  'Governed manufacturing tolerance and corrosion/erosion inputs are required before design use.': 'Confirm the mill tolerance and corrosion and erosion values against the project specification before design use.',
  'Reference stress is caller-provided and is not qualified here as a Code/design allowable.': 'The reference stress is your entry; it is not checked as a Code allowable.',
  'Reference stress is not qualified here as a Code/design allowable.': 'The reference stress is not checked as a Code allowable.',
  'Real material, thread, lubricant and coating master-data authority remains unresolved.': 'Material, thread, lubricant and coating data have no project master yet; confirm them.',
  'NASA RP-1228 equation agreement is reference evidence, not ASME/PCC-1/VDI design authority.': 'Agreement with the NASA RP-1228 equations is a reference check only, not an ASME, PCC-1 or VDI check.',
  'Empirical estimate; not design authority.': 'Empirical estimate.',
  'Primary Code source qualification is pending; this result is not Code/design authority.': 'The Code text has not yet been checked against this calculation.',
  'Outside diameter 219.1 mm < Dext < 273 mm remains excluded and fail-closed.': 'Outside diameters between 219.1 mm and 273 mm are excluded; the calculation refuses them.',
  'Project application outside the qualified bounded envelope requires separate engineering review.': 'Outside the range this calculation covers, have the case reviewed separately.',
  'Line/case reduction rule is qualified for derivation.': 'The line and case summary is worked out from the assessment results and is a candidate only.',
  'Verified inventory completeness evidence does not itself promote line/case screening authority.': 'A complete welded-discontinuity inventory does not by itself make the line and case summary final.',
  'Project application outside the qualified input/model envelope remains the user’s responsibility to review.': 'Outside the inputs and model this calculation covers, the review is yours.',
});

const PHRASES = Object.freeze([
  [/^Benchmark-only:\s*/u, ''],
  [/,?\s*so this is not Code or design authority\.$/u, '.'],
  [/,\s*so this is a workbook method, not Code or design authority\.$/u, ', so this is a workbook method.'],
  [/;?\s*no governed master-data lookup is used/u, '; nothing is looked up from a master'],
  [/^Qualification gate:\s*/u, 'Open item: '],
]);

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** One limitation line in plain words, or null when the line only states a status. */
export function plainLimitation(text) {
  const line = String(text ?? '').trim();
  if (!line) return null;
  if (Object.prototype.hasOwnProperty.call(LINES, line)) return LINES[line];
  let out = line;
  for (const [pattern, replacement] of PHRASES) out = out.replace(pattern, replacement);
  return capitalise(out);
}

/** The limitation list as shown on the page: reworded, status-only lines left off. */
export function plainLimitations(list) {
  return (Array.isArray(list) ? list : []).map(plainLimitation).filter(Boolean);
}
