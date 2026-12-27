// R10.18 (owner, 27 Dec 2026: "its ok use it, add rider"): the built-in S, E, W and Y table stays in use,
// with a visible rider on its basis. The table is screening basis OWNER-B313-SEWY-2026-08-11 in the B31.3
// material master; its own editionBasis says it is the owner's 2016/2018 basis, not checked against the
// 2024 edition. Values from any other record (the A106 B benchmark records, the 2022 S picker) keep their
// own source and get no rider.

export const B313_OWNER_SEWY_BASIS_ID = 'OWNER-B313-SEWY-2026-08-11';
export const B313_OWNER_SEWY_SOURCE_AUTHORITY = 'USER_SUPPLIED_ENGINEERING_SCREENING_BASIS';

/** The rider, in plain words, for a page, a banner or an exported result. */
export const B313_OWNER_SEWY_RIDER = 'Rider: these S, E, W and Y values are the owner\u2019s B31.3 2016/2018 basis, supplied on 11 Aug 2026. They have not been checked against B31.3-2024.';

/** The same rider, short enough for a line under a field or a table cell. */
export const B313_OWNER_SEWY_RIDER_SHORT = 'owner\u2019s B31.3 2016/2018 basis, not checked against B31.3-2024';

/** Token for pipe-separated source references, such as the XML to CII preview fallback seed. */
export const B313_OWNER_SEWY_REFERENCE_TOKEN = 'BASIS=OWNER_B313_2016_2018_NOT_CHECKED_AGAINST_2024';

/** True when one factor record (or its evidence copy) comes from the owner's 2016/2018 table. */
export function isOwnerSewyRecord(record) {
  if (!record || typeof record !== 'object') return false;
  return record.basisId === B313_OWNER_SEWY_BASIS_ID || record.sourceAuthority === B313_OWNER_SEWY_SOURCE_AUTHORITY;
}

/** True when any of S, E, W or Y in a factorSources map comes from the owner's 2016/2018 table. */
export function usesOwnerSewyBasis(factorSources) {
  if (!factorSources || typeof factorSources !== 'object') return false;
  return Object.values(factorSources).some(isOwnerSewyRecord);
}

/** The rider when the factor sources use the owner's table, otherwise an empty string. */
export function ownerSewyRiderFor(factorSources) {
  return usesOwnerSewyBasis(factorSources) ? B313_OWNER_SEWY_RIDER : '';
}
