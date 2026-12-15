// Photo-Hall Laboratory — physics model (no DOM, no rendering).
// Two-carrier, nondegenerate, uniform, isothermal, low-field, weak-B drift model.
// Hall scattering factors = 1, constant mobilities, no parasitic conduction.
// Internal semiconductor units: cm^-3, cm^2/(V s), S/cm, cm^3/C. Conversions are explicit.

export const Q = 1.602176634e-19; // C, positive elementary charge

// Literature values from Musiienko et al., Nat. Commun. 15 (2024), doi:10.1038/s41467-023-44418-1.
// tauUs, I_mA and n0 are illustrative teaching-model choices, NOT values reported in the paper.
export const REFERENCE = Object.freeze({
  p0: 4.6e14, // cm^-3 (literature)
  n0: 0, // cm^-3 (documented negligible-dark-electron approximation)
  muN: 1568, // cm^2/(V s) (literature)
  muP: 328, // cm^2/(V s) (literature)
  thickness_um: 150, // um (literature)
  tauUs: 0.15, // us (assumed, illustrative)
  I_mA: 1, // mA (assumed, illustrative)
  B_T: 0.6, // T (literature AC amplitude, used here as a static value)
  r: 0, // delta/p0, dark
});

// Fresh mutable copy of the reference parameters; used by Reset.
export const defaultParams = () => ({ ...REFERENCE });

export const WEAK_FIELD_LIMIT = 0.1; // max(mu)*B in SI (dimensionless), conservative teaching limit
export const R_MAX = 0.2; // largest relative injection of the core demonstration
export const NEAR_ZERO_MV = 1e-6; // |V_H| below this is reported as "near zero"

const isFiniteNumber = (x) => typeof x === 'number' && Number.isFinite(x);

function requireFinite(name, x) {
  if (!isFiniteNumber(x)) throw new RangeError(`${name} must be a finite number`);
}
function requirePositive(name, x) {
  requireFinite(name, x);
  if (!(x > 0)) throw new RangeError(`${name} must be > 0`);
}
function requireNonNegative(name, x) {
  requireFinite(name, x);
  if (x < 0) throw new RangeError(`${name} must be >= 0`);
}

// ---- Unit conversions -------------------------------------------------------
export const mobilityToSI = (mu_cm2Vs) => mu_cm2Vs * 1e-4; // m^2/(V s)
export const RH_cm3C_to_SI = (RH) => RH * 1e-6; // m^3/C
export const mA_to_A = (I_mA) => I_mA * 1e-3;
export const um_to_m = (t_um) => t_um * 1e-6;
export const V_to_mV = (V) => V * 1e3;
export const us_to_s = (t_us) => t_us * 1e-6;

// ---- Carrier densities (steady state) --------------------------------------
// Uniform generation G and first-order recombination: d(delta)/dt = G - delta/tau.
export const deltaFromG = (G_cm3s, tau_s) => {
  requireNonNegative('G', G_cm3s);
  requirePositive('tau', tau_s);
  return G_cm3s * tau_s;
};
export const generationFromDelta = (delta_cm3, tau_s) => {
  requireNonNegative('delta', delta_cm3);
  requirePositive('tau', tau_s);
  return delta_cm3 / tau_s;
};

// Exact update of d(delta)/dt = G - delta/tau over a physical time step dt.
export function stepDelta(delta, G, tau_s, dt_s) {
  requireNonNegative('delta', delta);
  requireNonNegative('G', G);
  requirePositive('tau', tau_s);
  requireNonNegative('dt', dt_s);
  const ss = G * tau_s;
  return ss + (delta - ss) * Math.exp(-dt_s / tau_s);
}

export function carrierDensities({ p0, n0, delta }) {
  requirePositive('p0', p0);
  requireNonNegative('n0', n0);
  requireNonNegative('delta', delta);
  return { n: n0 + delta, p: p0 + delta };
}

// ---- Transport --------------------------------------------------------------
function checkTransport(n, p, muN, muP) {
  requireNonNegative('n', n);
  requireNonNegative('p', p);
  requirePositive('muN', muN);
  requirePositive('muP', muP);
  if (n + p <= 0) throw new RangeError('n + p must be > 0');
}

// sigma = q (n mu_n + p mu_p)  [S/cm]
export function conductivity(n, p, muN, muP) {
  checkTransport(n, p, muN, muP);
  return Q * (n * muN + p * muP);
}

// Signed Hall-numerator contributions [cm^-3 (cm^2/(V s))^2]: hole +p mu_p^2, electron -n mu_n^2.
export function hallNumerators(n, p, muN, muP) {
  checkTransport(n, p, muN, muP);
  const hole = p * muP * muP;
  const electron = -n * muN * muN;
  return { hole, electron, net: hole + electron };
}

// R_H = (p mu_p^2 - n mu_n^2) / (q (p mu_p + n mu_n)^2)  [cm^3/C]
export function hallCoefficient(n, p, muN, muP) {
  checkTransport(n, p, muN, muP);
  const d = p * muP + n * muN;
  return (p * muP * muP - n * muN * muN) / (Q * d * d);
}

// V_H = R_H(SI) I B / t, with V_H = V(-y) - V(+y). Result in mV.
export function hallVoltage_mV(RH_cm3C, I_mA, B_T, thickness_um) {
  requireFinite('R_H', RH_cm3C);
  requireFinite('I', I_mA);
  requireFinite('B', B_T);
  requirePositive('thickness', thickness_um);
  return V_to_mV((RH_cm3C_to_SI(RH_cm3C) * mA_to_A(I_mA) * B_T) / um_to_m(thickness_um));
}

// Signed Hall mobility mu_H = sigma R_H [cm^2/(V s)].
export const hallMobility = (sigma, RH) => sigma * RH;

// ---- Reversal threshold -----------------------------------------------------
// Net Hall numerator: p0 mu_p^2 - n0 mu_n^2 + delta (mu_p^2 - mu_n^2) = 0
//   => delta* = (p0 mu_p^2 - n0 mu_n^2) / (mu_n^2 - mu_p^2).
// For n0 = 0 and mu_n > mu_p this gives r* = mu_p^2 / (mu_n^2 - mu_p^2).
export function reversalThreshold({ p0, n0, muN, muP, rMax = R_MAX }) {
  requirePositive('p0', p0);
  requireNonNegative('n0', n0);
  requirePositive('muN', muN);
  requirePositive('muP', muP);
  const den = muN * muN - muP * muP;
  const num = p0 * muP * muP - n0 * muN * muN;
  const none = (reason) => ({ exists: false, reason, deltaStar: NaN, rStar: NaN, pOverN: NaN, inRange: false });
  if (den === 0) return none('Equal mobilities: the Hall numerator does not depend on injection.');
  const deltaStar = num / den;
  if (!(deltaStar > 0)) {
    return none(
      den < 0
        ? 'mu_n < mu_p: illumination cannot reverse a hole-dominated Hall sign.'
        : 'No positive injection reaches R_H = 0 for these parameters.',
    );
  }
  const rStar = deltaStar / p0;
  return {
    exists: true,
    reason: '',
    deltaStar,
    rStar,
    pOverN: (p0 + deltaStar) / (n0 + deltaStar),
    inRange: rStar <= rMax,
  };
}

// ---- Hall-coefficient crossing vs small voltage -----------------------------
// A true crossing is R_H = 0, i.e. the net Hall numerator vanishes. A small V_H can also come from small B or I
// while R_H is far from zero, so the crossing is judged from the numerator, never from |V_H|.
export const CROSSING_REL_TOL = 1e-9;
export const atHallCrossing = ({ hole, electron }) =>
  Math.abs(hole + electron) <= CROSSING_REL_TOL * Math.max(hole, -electron);

// Classifies the displayed Hall state: 'zero-B' | 'zero-I' | 'crossing' | 'small-voltage' | 'reversed' | 'normal'.
// 'reversed' means light changed the sign of R_H relative to the dark sample.
export function hallStatus({ VH_mV, atCrossing, B_T, I_mA, RH, darkRH }) {
  if (B_T === 0) return 'zero-B';
  if (I_mA === 0) return 'zero-I';
  if (atCrossing) return 'crossing';
  if (Math.abs(VH_mV) < NEAR_ZERO_MV) return 'small-voltage';
  return RH < 0 && darkRH > 0 ? 'reversed' : 'normal';
}

// ---- Validity checks --------------------------------------------------------
// Relative drift speeds at a common field: v = mu E, so speeds scale with mobility.
// No drift when the current is zero. Used only for the qualitative animation.
export function relativeDrift({ muN, muP, I_mA }) {
  requirePositive('muN', muN);
  requirePositive('muP', muP);
  requireFinite('I', I_mA);
  const flowing = I_mA !== 0;
  return { hole: flowing ? muP : 0, electron: flowing ? muN : 0, ratio: muN / muP, flowing };
}

// Weak-field parameter max(mu) * B in SI units (dimensionless).
export function weakFieldParameter(muN, muP, B_T) {
  requirePositive('muN', muN);
  requirePositive('muP', muP);
  requireFinite('B', B_T);
  return mobilityToSI(Math.max(muN, muP)) * Math.abs(B_T);
}

// Largest |B| [T] allowed by the conservative weak-field limit.
export const maxWeakFieldB = (muN, muP, limit = WEAK_FIELD_LIMIT) => limit / mobilityToSI(Math.max(muN, muP));

// Returns B limited to the weak-field domain, flagging when it was clamped (no silent extrapolation).
export function clampToWeakField(B_T, muN, muP, limit = WEAK_FIELD_LIMIT) {
  requireFinite('B', B_T);
  const bMax = maxWeakFieldB(muN, muP, limit);
  if (Math.abs(B_T) <= bMax) return { B_T, clamped: false, bMax };
  return { B_T: Math.sign(B_T) * bMax, clamped: true, bMax };
}

export function validateParams(p) {
  const errors = [];
  const chk = (name, ok, msg) => {
    if (!ok) errors.push(`${name}: ${msg}`);
  };
  chk('p0', isFiniteNumber(p.p0) && p.p0 > 0, 'must be a finite number > 0');
  chk('n0', isFiniteNumber(p.n0) && p.n0 >= 0, 'must be a finite number >= 0');
  chk('muN', isFiniteNumber(p.muN) && p.muN > 0, 'must be a finite number > 0');
  chk('muP', isFiniteNumber(p.muP) && p.muP > 0, 'must be a finite number > 0');
  chk('tau', isFiniteNumber(p.tauUs) && p.tauUs > 0, 'must be a finite number > 0');
  chk('thickness', isFiniteNumber(p.thickness_um) && p.thickness_um > 0, 'must be a finite number > 0');
  chk('I', isFiniteNumber(p.I_mA), 'must be finite');
  chk('B', isFiniteNumber(p.B_T), 'must be finite');
  chk('r', isFiniteNumber(p.r) && p.r >= 0, 'must be a finite number >= 0');
  return { ok: errors.length === 0, errors };
}

// ---- Full model state -------------------------------------------------------
// Input: {p0, n0, muN, muP, tauUs, I_mA, B_T, thickness_um, r}; r = delta/p0.
export function computeState(params) {
  const v = validateParams(params);
  if (!v.ok) throw new RangeError(v.errors.join('; '));
  const { p0, n0, muN, muP, tauUs, I_mA, B_T, thickness_um, r } = params;
  const delta = r * p0;
  const { n, p } = carrierDensities({ p0, n0, delta });
  const sigma = conductivity(n, p, muN, muP);
  const RH = hallCoefficient(n, p, muN, muP);
  const VH_mV = hallVoltage_mV(RH, I_mA, B_T, thickness_um);
  const tau_s = us_to_s(tauUs);
  const numerators = hallNumerators(n, p, muN, muP);
  return {
    delta,
    n,
    p,
    G: generationFromDelta(delta, tau_s),
    sigma,
    RH,
    VH_mV,
    muH: hallMobility(sigma, RH),
    numerators,
    atCrossing: atHallCrossing(numerators),
    pMinusN: p - n,
    pOverN: n > 0 ? p / n : Infinity,
    holesMajority: p > n,
    weakField: weakFieldParameter(muN, muP, B_T),
    threshold: reversalThreshold({ p0, n0, muN, muP }),
  };
}

// Sample the model over r in [0, rMax] with N+1 points.
export function sweepInjection(params, rMax = R_MAX, N = 400) {
  const rows = [];
  for (let i = 0; i <= N; i++) {
    const r = (rMax * i) / N;
    rows.push({ r, ...computeState({ ...params, r }) });
  }
  return rows;
}
