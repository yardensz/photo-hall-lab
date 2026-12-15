// Run: node --test tests/
// Expected values are independent model calculations from PROJECT_SPEC.md, NOT experimental data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Q, REFERENCE, defaultParams, computeState, sweepInjection, reversalThreshold, carrierDensities,
  conductivity, hallCoefficient, hallVoltage_mV, hallNumerators, weakFieldParameter, clampToWeakField,
  deltaFromG, generationFromDelta, stepDelta, validateParams, mobilityToSI, RH_cm3C_to_SI, mA_to_A,
  um_to_m, V_to_mV, us_to_s, hallMobility, relativeDrift, hallStatus, NEAR_ZERO_MV,
} from '../physics.mjs';

const REL = 1e-5;
const near = (actual, expected, msg = '') => {
  const err = Math.abs(actual - expected) / Math.abs(expected);
  assert.ok(err <= REL, `${msg} actual=${actual} expected=${expected} rel.err=${err}`);
};
const base = (over = {}) => ({ ...defaultParams(), ...over });

const TABLE = [
  { r: 0, n: 0, p: 4.6e14, sigma: 0.02417364105, RH: 13568.49799, VH: 54.27399195 },
  { r: 0.02, n: 9.2e12, p: 4.692e14, sigma: 0.0269683498, RH: 6137.17199, VH: 24.54868795 },
  { r: 0.1, n: 4.6e13, p: 5.06e14, sigma: 0.03814718478, RH: -6458.3495, VH: -25.83339798 },
  { r: 0.2, n: 9.2e13, p: 5.52e14, sigma: 0.05212072852, RH: -9837.93196, VH: -39.35172785 },
];

test('acceptance table (n0=0, p0=4.6e14, mu_n=1568, mu_p=328, I=1 mA, B=0.6 T, t=150 um)', () => {
  for (const row of TABLE) {
    const s = computeState(base({ r: row.r }));
    if (row.n === 0) assert.equal(s.n, 0);
    else near(s.n, row.n, `n r=${row.r}`);
    near(s.p, row.p, `p r=${row.r}`);
    near(s.sigma, row.sigma, `sigma r=${row.r}`);
    near(s.RH, row.RH, `RH r=${row.r}`);
    near(s.VH_mV, row.VH, `VH r=${row.r}`);
  }
});

test('analytic threshold and crossing row', () => {
  const th = reversalThreshold(REFERENCE);
  assert.ok(th.exists && th.inRange);
  near(th.rStar, 0.04576017422077038);
  near(th.pOverN, 22.853063652587743);
  near(th.deltaStar, 2.1049680141554e13);
  const s = computeState(base({ r: th.rStar }));
  near(s.n, 2.1049680141554e13);
  near(s.p, 4.8104968014155e14);
  near(s.sigma, 0.03056795901);
  assert.ok(Math.abs(s.VH_mV) < 1e-7, `V_H at crossing = ${s.VH_mV} mV`);
  near(1 / (Q * 4.6e14), 13568.49799);
});

test('G values at the threshold and at r=0.2 for tau=0.15 us', () => {
  const th = reversalThreshold(REFERENCE);
  near(generationFromDelta(th.deltaStar, us_to_s(0.15)), 1.403312e20);
  near(computeState(base({ r: 0.2 })).G, 6.1333e20, 'G at r=0.2');
  assert.equal(computeState(base({ r: 0 })).G, 0);
});

test('holes outnumber electrons 11:1 at r=10%; p and n both rise by delta; p-n constant', () => {
  const s = computeState(base({ r: 0.1 }));
  near(s.pOverN, 11);
  assert.ok(s.holesMajority);
  const d = carrierDensities({ p0: 4.6e14, n0: 1e10, delta: 3e13 });
  assert.equal(d.p - 4.6e14, d.n - 1e10);
  for (const r of [0, 0.03, 0.2]) {
    const x = computeState(base({ n0: 1e10, r }));
    near(x.pMinusN, 4.6e14 - 1e10);
    assert.ok(Math.abs(x.p - 4.6e14 - x.delta) <= 1e-9 * x.p, 'p rises by delta');
    assert.ok(Math.abs(x.n - 1e10 - x.delta) <= 1e-9 * x.p, 'n rises by delta');
  }
});

test('holes remain majority across the full permitted sweep, including after reversal', () => {
  for (const row of sweepInjection(base())) assert.ok(row.p > row.n);
});

test('conductivity is positive and strictly increasing with r (hence with G)', () => {
  let prev = 0;
  let prevG = -1;
  for (const row of sweepInjection(base())) {
    assert.ok(row.sigma > prev);
    assert.ok(row.G > prevG);
    prev = row.sigma;
    prevG = row.G;
  }
});

test('Hall sign flips across the threshold', () => {
  const th = reversalThreshold(REFERENCE).rStar;
  const a = computeState(base({ r: th * 0.99 }));
  const b = computeState(base({ r: th * 1.01 }));
  assert.ok(a.VH_mV > 0 && a.RH > 0);
  assert.ok(b.VH_mV < 0 && b.RH < 0);
});

test('B=0 or I=0 gives V_H = 0 while R_H is unchanged', () => {
  const ref = computeState(base({ r: 0.02 }));
  const b0 = computeState(base({ r: 0.02, B_T: 0 }));
  const i0 = computeState(base({ r: 0.02, I_mA: 0 }));
  assert.equal(Math.abs(b0.VH_mV), 0);
  assert.equal(Math.abs(i0.VH_mV), 0);
  assert.equal(b0.RH, ref.RH);
  assert.equal(i0.RH, ref.RH);
  assert.ok(b0.threshold.exists, 'R_H threshold still defined at B=0');
});

test('V_H scales linearly with B and I, inversely with thickness', () => {
  for (const r of [0, 0.02, 0.1]) {
    const a = computeState(base({ r, B_T: 0.3 })).VH_mV;
    const b = computeState(base({ r, B_T: 0.6 })).VH_mV;
    near(b, 2 * a, `double B r=${r}`);
    near(computeState(base({ r, B_T: 0.15 })).VH_mV, a / 2, `half B r=${r}`);
    near(computeState(base({ r, thickness_um: 300 })).VH_mV, b / 2, `double t r=${r}`);
    near(computeState(base({ r, thickness_um: 75 })).VH_mV, 2 * b, `half t r=${r}`);
    near(computeState(base({ r, I_mA: 2 })).VH_mV, 2 * b, `double I r=${r}`);
  }
});

test('B polarity reverses V_H but not R_H', () => {
  const pos = computeState(base({ r: 0.02, B_T: 0.4 }));
  const neg = computeState(base({ r: 0.02, B_T: -0.4 }));
  near(neg.VH_mV, -pos.VH_mV);
  assert.equal(neg.RH, pos.RH);
});

test('equal mobilities and mu_n < mu_p: no reversal', () => {
  const eq = reversalThreshold({ p0: 4.6e14, n0: 0, muN: 400, muP: 400 });
  assert.equal(eq.exists, false);
  assert.ok(eq.reason.length > 0);
  const lo = reversalThreshold({ p0: 4.6e14, n0: 0, muN: 300, muP: 500 });
  assert.equal(lo.exists, false);
  for (const row of sweepInjection(base({ muN: 400, muP: 400 }))) assert.ok(row.RH > 0);
  for (const row of sweepInjection(base({ muN: 300, muP: 500 }))) assert.ok(row.RH > 0);
});

test('threshold with nonzero n0 matches the generalized formula and zeroes the numerator', () => {
  const par = { p0: 4.6e14, n0: 1e10, muN: 1568, muP: 328 };
  const th = reversalThreshold(par);
  near(th.deltaStar, (par.p0 * 328 ** 2 - par.n0 * 1568 ** 2) / (1568 ** 2 - 328 ** 2));
  const s = computeState(base({ ...par, r: th.deltaStar / par.p0 }));
  assert.ok(Math.abs(s.numerators.net) / s.numerators.hole < 1e-12);
});

test('threshold beyond the allowed injection range is flagged', () => {
  const th = reversalThreshold({ p0: 4.6e14, n0: 0, muN: 500, muP: 400 });
  assert.ok(th.exists);
  assert.equal(th.inRange, false);
});

test('Hall numerators: hole term positive, electron term negative, net zero at crossing', () => {
  const t = hallNumerators(2.1049680141554e13, 4.8104968014155e14, 1568, 328);
  assert.ok(t.hole > 0 && t.electron < 0);
  assert.ok(Math.abs(t.net) / t.hole < 1e-9);
});

test('signed Hall mobility mu_H = sigma R_H', () => {
  const s = computeState(base({ r: 0.1 }));
  near(s.muH, hallMobility(s.sigma, s.RH));
  assert.ok(s.muH < 0);
  near(computeState(base()).muH, 328, 'dark mu_H equals mu_p');
});

test('weak-field parameter and clamping', () => {
  near(weakFieldParameter(1568, 328, 0.6), 0.09408);
  assert.equal(clampToWeakField(0.6, 1568, 328).clamped, false);
  const c = clampToWeakField(0.6, 5000, 328);
  assert.equal(c.clamped, true);
  near(c.B_T, 0.2);
  near(clampToWeakField(-0.6, 5000, 328).B_T, -0.2);
});

test('unit conversions', () => {
  assert.equal(mobilityToSI(1568), 0.1568);
  assert.equal(RH_cm3C_to_SI(1e6), 1);
  assert.equal(mA_to_A(1), 1e-3);
  assert.equal(um_to_m(150), 150e-6);
  assert.equal(V_to_mV(0.05), 50);
  assert.equal(us_to_s(0.15), 0.15e-6);
  // R_H = 1e6 cm^3/C = 1 m^3/C, I = 1 A, B = 1 T, t = 1 m -> 1 V = 1000 mV
  near(hallVoltage_mV(1e6, 1000, 1, 1e6), 1000);
});

test('steady state and exact time-domain step agree', () => {
  const tau = 0.15e-6;
  const G = 1e20;
  near(deltaFromG(G, tau), G * tau);
  near(stepDelta(0, G, tau, 50 * tau), G * tau);
  near(stepDelta(0, G, tau, tau), G * tau * (1 - Math.exp(-1)));
  near(stepDelta(stepDelta(0, G, tau, tau), G, tau, tau), stepDelta(0, G, tau, 2 * tau));
});

test('invalid inputs are rejected', () => {
  const bad = [
    { p0: 0 }, { p0: -1 }, { p0: NaN }, { n0: -1 }, { muN: 0 }, { muP: -5 }, { muN: NaN },
    { tauUs: 0 }, { tauUs: -0.1 }, { thickness_um: 0 }, { thickness_um: -1 }, { r: -0.1 }, { r: NaN },
    { B_T: Infinity }, { I_mA: NaN },
  ];
  for (const b of bad) {
    assert.equal(validateParams(base(b)).ok, false, JSON.stringify(b));
    assert.throws(() => computeState(base(b)), RangeError, JSON.stringify(b));
  }
  assert.throws(() => hallCoefficient(0, 0, 1568, 328), RangeError);
  assert.throws(() => conductivity(-1, 1, 1568, 328), RangeError);
  assert.throws(() => hallVoltage_mV(1, 1, 1, 0), RangeError);
  assert.throws(() => deltaFromG(1, 0), RangeError);
  assert.equal(validateParams(base()).ok, true);
});

test('relative drift speeds scale with mobility (4.78x at reference) and vanish at I = 0', () => {
  const d = relativeDrift({ muN: 1568, muP: 328, I_mA: 1 });
  near(d.electron / d.hole, 1568 / 328);
  near(d.ratio, 4.78049, 'electron/hole speed ratio');
  assert.ok(d.flowing);
  const z = relativeDrift({ muN: 1568, muP: 328, I_mA: 0 });
  assert.equal(z.hole, 0);
  assert.equal(z.electron, 0);
  assert.equal(z.flowing, false);
  assert.throws(() => relativeDrift({ muN: 0, muP: 328, I_mA: 1 }), RangeError);
});

test('a true R_H crossing is distinguished from a small V_H caused by small B or I', () => {
  const rStar = reversalThreshold(REFERENCE).rStar;
  const cross = computeState(base({ r: rStar }));
  assert.equal(cross.atCrossing, true);
  const small = computeState(base({ r: 0.02, B_T: 1e-9 })); // |V_H| far below the display tolerance, R_H not zero
  assert.ok(Math.abs(small.VH_mV) < NEAR_ZERO_MV && small.VH_mV !== 0);
  assert.equal(small.atCrossing, false);
  near(small.RH, 6137.17199);
  const smallI = computeState(base({ r: 0.02, I_mA: 1e-9 }));
  assert.equal(smallI.atCrossing, false);
  for (const r of [0, 0.02, 0.04, 0.05, 0.1, 0.2]) assert.equal(computeState(base({ r })).atCrossing, false, `r=${r}`);
  const st = (s, over = {}) => hallStatus({ VH_mV: s.VH_mV, atCrossing: s.atCrossing, B_T: 0.6, I_mA: 1, RH: s.RH, darkRH: computeState(base()).RH, ...over });
  assert.equal(st(cross), 'crossing');
  assert.equal(st(small, { B_T: 1e-9 }), 'small-voltage');
  assert.equal(st(smallI, { I_mA: 1e-9 }), 'small-voltage');
  assert.equal(st(computeState(base({ r: 0.02 }))), 'normal');
  assert.equal(st(computeState(base({ r: 0.1 }))), 'reversed');
  assert.equal(st(computeState(base({ r: 0.1, B_T: 0 })), { B_T: 0 }), 'zero-B');
  assert.equal(st(computeState(base({ r: 0.1, I_mA: 0 })), { I_mA: 0 }), 'zero-I');
  // B = 0 never claims a crossing by itself
  assert.equal(computeState(base({ r: 0.02, B_T: 0 })).atCrossing, false);
});

test('reset returns exact reference defaults', () => {
  const p = defaultParams();
  p.r = 0.1;
  p.B_T = 0.1;
  const fresh = defaultParams();
  assert.deepEqual(fresh, { ...REFERENCE });
  assert.equal(fresh.r, 0);
  assert.equal(fresh.B_T, 0.6);
});

test('all outputs finite and valid across the permitted ranges, including darkness', () => {
  const dark = computeState(base());
  assert.equal(dark.n, 0);
  assert.equal(dark.pOverN, Infinity);
  for (const p0 of [1e14, 4.6e14, 1e16])
    for (const muN of [300, 1568, 1600])
      for (const muP of [200, 328, 600])
        for (const tauUs of [0.05, 0.15, 1])
          for (const thickness_um of [50, 150, 500])
            for (const I_mA of [0.1, 1, 2])
              for (const B_T of [0, 0.3, 0.6])
                for (const r of [0, 0.001, 0.05, 0.2]) {
                  const s = computeState({ p0, n0: 0, muN, muP, tauUs, thickness_um, I_mA, B_T, r });
                  for (const k of ['n', 'p', 'sigma', 'RH', 'VH_mV', 'muH', 'G', 'weakField']) {
                    assert.ok(Number.isFinite(s[k]), `${k} not finite`);
                  }
                  assert.ok(s.sigma > 0);
                }
});

test('|V_H| is not monotonic in injection: it passes through zero at the crossing', () => {
  const rows = sweepInjection(base());
  const min = rows.reduce((a, b) => (Math.abs(b.VH_mV) < Math.abs(a.VH_mV) ? b : a));
  assert.ok(Math.abs(min.r - 0.04576) < 0.001);
  assert.ok(Math.abs(rows[rows.length - 1].VH_mV) < Math.abs(rows[0].VH_mV));
});
