// Factor B without a Section II-D chart: ASME VIII Div 2 Annex 3-D stress-strain curve and the Div 2 4.4.3
// tangent-modulus rule. For a Fig. G strain A, find the stress σ with σ / Et(σ) = A (inelastic buckling stress),
// not more than yield, and take B = σ / 2 (B is half the hoop stress, as on the material charts).
// Self-contained: no imports. Stresses and modulus in MPa (any consistent unit works).
//
// Annex 3-D model (Table 3-D.1 parameters), with R = Sy/Su, εys = 0.002:
//   ε(σ) = σ/E + γ1 + γ2
//   γ1 = ½ (σ/A1)^(1/m1) (1 − tanh H),  γ2 = ½ (σ/A2)^(1/m2) (1 + tanh H)
//   m2 = c1 (c2 − R),  A2 = Su e^m2 / m2^m2
//   m1 = (ln R + (εp − εys)) / ln( ln(1+εp) / ln(1+εys) ),  A1 = Sy (1+εys) / ln(1+εys)^m1
//   H = 2 (σ − (Sy + K (Su − Sy))) / (K (Su − Sy)),  K = 1.5 R^1.5 − 0.5 R^2.5 − R^3.5
// Source: public-domain implementation thepvguy/calctoys (Div2Annex3_D.py, Div2Part4_4_general.py), see
// EXTERNAL_PRESSURE_UG28_BASIS.md. limitC: Table 3-D.1 temperature limit (900, 1000, 250, 150, 500 °F).

export const ANNEX_3D_MATERIAL_CLASSES = Object.freeze({
  FERRITIC_STEEL: Object.freeze({ c1: 0.6, c2: 1.0, epsP: 2e-5, limitC: 482 }),
  AUSTENITIC_STAINLESS_AND_NICKEL_ALLOYS: Object.freeze({ c1: 0.75, c2: 1.0, epsP: 2e-5, limitC: 482 }),
  DUPLEX_STAINLESS_STEEL: Object.freeze({ c1: 0.7, c2: 0.95, epsP: 2e-5, limitC: 482 }),
  PRECIPITATION_HARDENABLE_NICKEL_ALLOYS: Object.freeze({ c1: 1.9, c2: 0.93, epsP: 5e-6, limitC: 538 }),
  ALUMINUM: Object.freeze({ c1: 0.52, c2: 0.98, epsP: 5e-6, limitC: 121 }),
  COPPER: Object.freeze({ c1: 0.5, c2: 1.0, epsP: 5e-6, limitC: 66 }),
  TITANIUM_AND_ZIRCONIUM: Object.freeze({ c1: 0.5, c2: 0.98, epsP: 5e-6, limitC: 260 }),
});

const EPS_YS = 0.002;

function fail(field, message) {
  const error = new RangeError(message);
  error.code = 'INPUT_INVALID';
  error.field = field;
  throw error;
}

export function annex3dStressStrain({ elasticModulus, yieldStress, tensileStrength, materialClass }) {
  const p = ANNEX_3D_MATERIAL_CLASSES[materialClass];
  if (!p) fail('materialClass', `materialClass must be one of ${Object.keys(ANNEX_3D_MATERIAL_CLASSES).join(', ')}.`);
  const R = yieldStress / tensileStrength;
  const m2 = p.c1 * (p.c2 - R);
  if (!(R > 0 && R < 1) || !(m2 > 0)) fail('tensileStrength', 'Yield must be below tensile strength (and Sy/Su below the Table 3-D.1 limit for the material class).');
  const K = 1.5 * R ** 1.5 - 0.5 * R ** 2.5 - R ** 3.5;
  const A2 = (tensileStrength * Math.exp(m2)) / m2 ** m2;
  const m1 = (Math.log(R) + (p.epsP - EPS_YS)) / Math.log(Math.log(1 + p.epsP) / Math.log(1 + EPS_YS));
  const A1 = (yieldStress * (1 + EPS_YS)) / Math.log(1 + EPS_YS) ** m1;
  const span = K * (tensileStrength - yieldStress);
  const strain = (s) => {
    const h = Math.tanh((2 * (s - (yieldStress + span))) / span);
    return s / elasticModulus + 0.5 * (s / A1) ** (1 / m1) * (1 - h) + 0.5 * (s / A2) ** (1 / m2) * (1 + h);
  };
  const tangentModulus = (s) => {
    const d = s * 1e-6;
    return (2 * d) / (strain(s + d) - strain(s - d));
  };
  return { strain, tangentModulus, parameters: { R, K, m1, m2, A1, A2, limitC: p.limitC } };
}

// Smallest σ in (0, Sy] with σ / Et(σ) ≥ A; the ratio rises with σ, so bisection is enough.
export function annex3dFactorB(factorA, material) {
  const curve = annex3dStressStrain(material);
  const ratio = (s) => s / curve.tangentModulus(s);
  const sy = material.yieldStress;
  if (ratio(sy) <= factorA) return { factorB: sy / 2, bucklingStress: sy, yieldLimited: true, parameters: curve.parameters };
  let lo = 0;
  let hi = sy;
  for (let i = 0; i < 100; i += 1) {
    const mid = (lo + hi) / 2;
    if (ratio(mid) < factorA) lo = mid;
    else hi = mid;
  }
  const stress = (lo + hi) / 2;
  return { factorB: stress / 2, bucklingStress: stress, yieldLimited: false, parameters: curve.parameters };
}
