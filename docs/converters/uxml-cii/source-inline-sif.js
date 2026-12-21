const SIF_FIELD = 'ciiInlineSifType';

export const hasInlineSif = (anchor) => Object.hasOwn(anchor?.meta ?? {}, SIF_FIELD);

/** An inline SIF record belongs to a CII node. A two-port occurrence remains a two-port occurrence. */
export function markInlineSif(anchor, type) {
  if (anchor && Number.isInteger(type) && type > 0) anchor.meta = { ...anchor.meta, [SIF_FIELD]: type };
}

export function projectInlineSifs(anchors, rows, pointOf, nodeInCii, distance, tolerance, diag) {
  for (const anchor of anchors) {
    if (!hasInlineSif(anchor)) continue;
    const type = anchor.meta[SIF_FIELD], point = pointOf(anchor);
    const matches = point ? rows.filter((row) => distance(row.pos, point) <= tolerance) : [];
    const numbers = new Set(matches.map((row) => nodeInCii(row.number)));
    if (!Number.isInteger(type) || type <= 0 || numbers.size !== 1) {
      diag('error', 'UXML_CII_INLINE_SIF_NOT_PLACED', `Inline SIF at ${anchor.id} needs one distinct node and a positive integer type.`);
      continue;
    }
    const number = numbers.values().next().value;
    const owner = rows.find((row) => row.number === number) ?? matches[0];
    if (owner.type === 'TEE' || owner.type === 'OLET') {
      diag('error', 'UXML_CII_INLINE_SIF_AT_BRANCH', `Node ${number} has become a branch fitting. Review its inline SIF before converting.`);
      continue;
    }
    if (owner.ciiInlineSif != null && owner.ciiInlineSif !== type) {
      diag('error', 'UXML_CII_INLINE_SIF_CONFLICT', `Node ${number} has two different inline SIF types.`);
      continue;
    }
    owner.ciiInlineSif = type;
  }
}
