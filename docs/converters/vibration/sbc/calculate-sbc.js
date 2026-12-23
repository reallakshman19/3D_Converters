import { calculateSbcType1 } from './type1/calculate-type1.js';
import { calculateSbcType2 } from './type2/calculate-type2.js';
import { calculateSbcType3 } from './type3/calculate-type3.js';
import { calculateSbcType4 } from './type4/calculate-type4.js';

const TYPE_HANDLERS = Object.freeze({
  TYPE_1: calculateSbcType1,
  TYPE_2: calculateSbcType2,
  TYPE_3: calculateSbcType3,
  TYPE_4: calculateSbcType4,
});

export function calculateSbcScreening(input = {}) {
  const sbcType = String(input.sbcType ?? input.declaredSbcType ?? '').trim().toUpperCase();
  const handler = TYPE_HANDLERS[sbcType];
  if (!handler) {
    return Object.freeze({
      ok: false,
      status: 'INVALID_OR_INCOMPLETE_INPUT',
      sbcType: null,
      errors: Object.freeze([Object.freeze({
        code: 'SBC_EXPLICIT_TYPE_REQUIRED',
        message: 'Explicit sbcType (TYPE_1, TYPE_2, TYPE_3, or TYPE_4) is required; automatic type classification is forbidden.',
      })]),
    });
  }
  return handler({ ...input, sbcType });
}
