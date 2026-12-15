// Photo-Hall Laboratory — UI state, schematic, readouts and wiring. All physics comes from physics.mjs.
import {
  R_MAX, WEAK_FIELD_LIMIT, NEAR_ZERO_MV, defaultParams, computeState, sweepInjection, relativeDrift, hallStatus,
  reversalThreshold, maxWeakFieldB, clampToWeakField, us_to_s,
} from './physics.mjs';
import { MINUS, htmlSci, htmlSignedSci, fmtVoltage, fmtTick, fmtRatio, mh, mt } from './format.mjs';
import { linePlot, barPlot, ticksFor, niceCeil, expFor } from './plots.mjs';
import { initInfo, renderMath } from './info.mjs';

const $ = (id) => document.getElementById(id);
const B_SLIDER_MAX = 0.6;

// SVG-markup scientific notation, e.g. "−6.458×10^{3}"
function mtSci(x, digits = 4) {
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  let s = m.toFixed(digits - 1);
  if (Math.abs(Number(s)) >= 10) { e += 1; s = (m / 10).toFixed(digits - 1); }
  return `${s.replace('-', MINUS)}×10^{${String(e).replace('-', MINUS)}}`;
}

// ---- state ------------------------------------------------------------------
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = {
  mode: 'research',
  view: 'VH',
  research: { ...defaultParams(), negB: false },
  free: { ...defaultParams(), negB: false },
  animate: !reducedMotion,
};
const cur = () => state[state.mode];
const effective = () => {
  const { negB, ...p } = cur();
  return { ...p, B_T: negB ? -p.B_T : p.B_T };
};
let lastCtx = null;
let info = null;

// ---- schematic --------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg';
const carriers = { holes: [], pairs: [] };
const PLATE = { x0: 98, x1: 382, y0: 98, y1: 200 };
const N_BASE_HOLES = 30; // illustrative stand-in for p0; photo-generated pairs scale as r = Δ/p0
const PAIR_PERIOD = 3.4; // s of display time per generation–recombination cycle (not the physical lifetime)
const SPEED_K = 12 / 328; // px/s per cm²/(V s): hole at the reference mobility drifts 12 px/s (slowed for display)
const motion = { vh: 0, ve: 0 };
const wrapX = (x) => PLATE.x0 + ((((x - PLATE.x0) % (PLATE.x1 - PLATE.x0)) + (PLATE.x1 - PLATE.x0)) % (PLATE.x1 - PLATE.x0));
let vhScaleMax = 1;

function seeded(seed) {
  let a = seed;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function makeDot(parent, cls, sym, x, y) {
  const g = document.createElementNS(NS, 'g');
  const c = document.createElementNS(NS, 'circle');
  c.setAttribute('r', 6.5);
  c.setAttribute('class', cls);
  const t = document.createElementNS(NS, 'text');
  t.setAttribute('class', 'csym');
  t.setAttribute('dy', '3.2');
  t.textContent = sym;
  g.append(c, t);
  parent.append(g);
  return { g, x, y };
}
function placeDot(d) {
  d.g.setAttribute('transform', `translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})`);
}

// A photo-generated pair is born at one point (flash), then electron and hole drift apart and later recombine (fade).
function spawnPair(pr, rnd) {
  pr.sx = PLATE.x0 + 24 + rnd() * (PLATE.x1 - PLATE.x0 - 48);
  pr.sy = PLATE.y0 + 14 + rnd() * (PLATE.y1 - PLATE.y0 - 28);
  pr.h.x = pr.sx + 8; pr.e.x = pr.sx - 8;
  pr.h.y = pr.sy; pr.e.y = pr.sy;
}
function drawPair(pr, animated) {
  const ph = animated ? (pr.t % PAIR_PERIOD) / PAIR_PERIOD : 0.5;
  const op = ph < 0.1 ? ph / 0.1 : ph > 0.88 ? (1 - ph) / 0.12 : 1;
  for (const d of [pr.h, pr.e]) { d.g.setAttribute('opacity', op.toFixed(2)); placeDot(d); }
  const f = ph < 0.2 ? ph / 0.2 : null;
  pr.ring.setAttribute('cx', pr.sx.toFixed(1));
  pr.ring.setAttribute('cy', pr.sy.toFixed(1));
  pr.ring.setAttribute('r', f === null ? 0 : (4 + 18 * f).toFixed(1));
  pr.ring.setAttribute('opacity', f === null || !animated ? 0 : (0.9 * (1 - f)).toFixed(2));
}
function buildCarriers(nPairs) {
  const root = $('carriers');
  if (carriers.pairs.length === nPairs && carriers.holes.length === N_BASE_HOLES) return;
  root.textContent = '';
  const rnd = seeded(7);
  carriers.holes = Array.from({ length: N_BASE_HOLES }, (_, i) =>
    makeDot(root, 'carrier-h', '+', PLATE.x0 + rnd() * (PLATE.x1 - PLATE.x0), PLATE.y0 + 10 + ((i + rnd() * 0.6) / N_BASE_HOLES) * (PLATE.y1 - PLATE.y0 - 24)));
  carriers.holes.forEach(placeDot);
  carriers.pairs = Array.from({ length: nPairs }, (_, i) => {
    const ring = document.createElementNS(NS, 'circle');
    ring.setAttribute('class', 'flash');
    root.append(ring);
    const pr = { ring, h: makeDot(root, 'carrier-h photo', '+', 0, 0), e: makeDot(root, 'carrier-e photo', '−', 0, 0), t: (i / nPairs) * PAIR_PERIOD + 0.6, cycle: 0 };
    spawnPair(pr, rnd);
    drawPair(pr, state.animate);
    return pr;
  });
}

let lastT = 0;
function tick(t) {
  const dt = Math.min((t - lastT) / 1000, 0.1);
  lastT = t;
  if (state.animate) {
    for (const d of carriers.holes) { d.x = wrapX(d.x + motion.vh * dt); placeDot(d); }
    for (const pr of carriers.pairs) {
      pr.t += dt;
      const cyc = Math.floor(pr.t / PAIR_PERIOD);
      if (cyc !== pr.cycle) { pr.cycle = cyc; spawnPair(pr, Math.random); }
      pr.h.x = wrapX(pr.h.x + motion.vh * dt);
      pr.e.x = wrapX(pr.e.x - motion.ve * dt);
      drawPair(pr, true);
    }
  }
  requestAnimationFrame(tick);
}

function setArrow(id, d) {
  $(id).setAttribute('d', d);
  $(id).style.display = d ? '' : 'none';
}

// Contact potentials follow the calculated V_H = V(−y) − V(+y); the meter wiring itself is fixed.
const BADGE = { hi: '+', lo: '−', eq: '=' };
const POT_TEXT = { hi: 'higher potential', lo: 'lower potential', eq: 'equal potential' };
function updateContacts(kind, s) {
  let top = 'eq';
  let bot = 'eq';
  if (kind === 'normal' || kind === 'reversed' || kind === 'small-voltage') {
    bot = s.VH_mV > 0 ? 'hi' : 'lo'; // V_H > 0 ⇔ V(−y) above V(+y)
    top = bot === 'hi' ? 'lo' : 'hi';
  }
  for (const [id, lid, pid, cls, name] of [['badge-top', 'lbl-top', 'pad-top', top, '+y contact'], ['badge-bot', 'lbl-bot', 'pad-bot', bot, '−y contact']]) {
    $(id).setAttribute('class', `cbadge ${cls}`);
    $(id).querySelector('text').textContent = BADGE[cls];
    $(lid).setAttribute('class', `lbl clbl ${cls}`);
    $(lid).textContent = `${name}: ${POT_TEXT[cls]}`;
    $(pid).setAttribute('class', `pad ${cls}`);
  }
  $('schematic').dataset.contactTop = top;
  $('schematic').dataset.contactBottom = bot;
  const sub = {
    'zero-B': '*B* = 0 ⇒ equal potential (*R*_H unchanged)',
    'zero-I': '*I* = 0 ⇒ equal potential (no drift)',
    crossing: '*R*_H = 0 crossing ⇒ equal potential',
  }[kind] ?? 'meter: + on −y lead (fixed)';
  $('meter-sub').innerHTML = mt(sub, 11.5);
  $('schematic').dataset.contactState = kind;
}

function updateSchematic(p, s, kind) {
  const nPairs = p.r > 0 ? Math.max(1, Math.round(N_BASE_HOLES * p.r)) : 0;
  buildCarriers(nPairs);
  if (!state.animate) carriers.pairs.forEach((pr) => drawPair(pr, false));
  $('light-glow').style.opacity = String(Math.min(0.55, (p.r / R_MAX) * 0.5));
  $('light-lbl').textContent = p.r > 0 ? 'hν → e⁻ + h⁺ pairs' : 'dark';

  const bsign = Math.sign(p.B_T);
  const absB = Math.abs(p.B_T);
  const drift = relativeDrift(p);
  const maxMu = Math.max(p.muN, p.muP);
  motion.vh = SPEED_K * drift.hole;
  motion.ve = SPEED_K * drift.electron;

  // Arrow lengths: velocity ∝ mobility; magnetic force q v B ∝ mobility × |B| (same |q| for both carriers).
  const Lv = (mu) => (drift.flowing ? (64 * mu) / maxMu : 0);
  const Lf = (mu) => (drift.flowing && bsign !== 0 ? (52 * mu * absB) / (maxMu * B_SLIDER_MAX) : 0);
  const lvh = Lv(p.muP), lve = Lv(p.muN), lfh = Lf(p.muP), lfe = Lf(p.muN);
  const dy = bsign > 0 ? 1 : -1; // B = +z deflects both carriers toward −y (screen down)
  setArrow('vh-arrow', lvh ? `M130 112H${(130 + lvh).toFixed(1)}` : '');
  setArrow('ve-arrow', lve ? `M370 150H${(370 - lve).toFixed(1)}` : '');
  setArrow('fh-arrow', lfh >= 1 ? `M130 112V${(112 + dy * lfh).toFixed(1)}` : '');
  setArrow('fe-arrow', lfe >= 1 ? `M370 150V${(150 + dy * lfe).toFixed(1)}` : '');
  const place = (id, x, y, on) => { $(id).setAttribute('x', x); $(id).setAttribute('y', y); $(id).style.display = on ? '' : 'none'; };
  place('vh-lbl', 104, 116, lvh > 0);
  place('ve-lbl', 376, 154, lve > 0);
  place('fh-lbl', 136, 112 + dy * lfh + (dy > 0 ? 12 : -4), lfh >= 1);
  place('fe-lbl', 376, 150 + (dy * lfe) / 2 + 4, lfe >= 1);
  const sch = $('schematic');
  Object.assign(sch.dataset, { speedHole: motion.vh.toFixed(3), speedElectron: motion.ve.toFixed(3), forceHole: lfh.toFixed(2), forceElectron: lfe.toFixed(2), bSign: String(bsign) });

  $('bfill').setAttribute('visibility', bsign < 0 ? 'hidden' : 'visible');
  $('bcross').setAttribute('visibility', bsign < 0 ? 'visible' : 'hidden');
  $('bt1').textContent = bsign === 0 ? 'B = 0' : bsign < 0 ? 'B, −z (into page)' : 'B, +z (out of page)';
  $('bt2').textContent = bsign === 0 ? 'no magnetic force' : `|B| = ${absB.toFixed(2)} T`;
  const bd = $('bdots');
  const sym = bsign < 0 ? '×' : '•';
  if (bd.dataset.sym !== sym) {
    bd.dataset.sym = sym;
    bd.textContent = '';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', 112 + i * 24);
      t.setAttribute('y', 118 + j * 25);
      t.setAttribute('fill', '#35d8c4');
      t.textContent = sym;
      bd.append(t);
    }
  }
  const frac = absB / B_SLIDER_MAX;
  bd.setAttribute('font-size', ((bsign < 0 ? 9 : 11) + 9 * frac).toFixed(1)); // field symbols grow and brighten with |B|
  bd.style.opacity = String(0.12 + 0.6 * frac);
  bd.style.display = bsign === 0 ? 'none' : '';

  // Net edge charge sits on the deflection side and has the sign of R_H.
  const nz = Math.abs(s.VH_mV) < NEAR_ZERO_MV;
  const edge = $('edge-charge');
  edge.textContent = '';
  if (bsign !== 0 && drift.flowing && !nz) {
    const count = Math.max(1, Math.min(7, Math.round((7 * Math.abs(s.VH_mV)) / (vhScaleMax || 1))));
    const pos = s.RH > 0;
    const y = bsign < 0 ? PLATE.y0 + 5 : PLATE.y1 - 5;
    for (let i = 0; i < count; i++) {
      const d = makeDot(edge, pos ? 'carrier-h' : 'carrier-e', pos ? '+' : '−', 120 + (i * 240) / 6, y);
      d.g.querySelector('circle').setAttribute('r', 5);
      placeDot(d);
    }
  }
  $('meter-val').innerHTML = nz ? mt('*V*_H ≈ 0 mV', 13) : mt(`*V*_H = ${fmtVoltage(s.VH_mV)} mV`, 13);
  updateContacts(kind, s);
}

// ---- render -----------------------------------------------------------------
function render() {
  const p = effective();
  const raw = cur();
  const s = computeState(p);
  const th = s.threshold;
  const dark = computeState({ ...p, r: 0 });
  const kind = hallStatus({ VH_mV: s.VH_mV, atCrossing: s.atCrossing, B_T: p.B_T, I_mA: p.I_mA, RH: s.RH, darkRH: dark.RH });
  lastCtx = { p, s, th, raw };
  const bMax = Math.min(B_SLIDER_MAX, Math.floor(maxWeakFieldB(p.muN, p.muP) * 100 + 1e-9) / 100);

  // controls
  $('r').value = (raw.r * 100).toFixed(1);
  const r100 = raw.r * 100;
  $('r-out').textContent = `${Math.abs(r100 * 10 - Math.round(r100 * 10)) > 1e-6 ? r100.toFixed(3) : r100.toFixed(1)} %`;
  $('b').max = String(bMax);
  $('b').value = String(raw.B_T);
  $('b-out').textContent = `${raw.negB && raw.B_T > 0 ? MINUS : ''}${raw.B_T.toFixed(2)} T`;
  $('r').setAttribute('aria-valuetext', `${$('r-out').textContent} relative injection`);
  $('b').setAttribute('aria-valuetext', $('b-out').textContent);

  const exact = th.exists && th.inRange;
  $('btn-reversal').disabled = !exact;
  $('reversal-note').textContent = !th.exists ? th.reason : !th.inRange ? `Analytic crossing r* = ${(th.rStar * 100).toFixed(2)} % lies beyond the ${R_MAX * 100} % core range.` : '';

  // primary readouts
  const nearZero = Math.abs(s.VH_mV) < NEAR_ZERO_MV;
  $('vh-v').textContent = nearZero ? (s.VH_mV === 0 ? '0' : '≈ 0') : fmtVoltage(s.VH_mV);
  const card = $('hero-vh-card');
  card.classList.toggle('pos', !nearZero && s.VH_mV > 0);
  card.classList.toggle('neg', !nearZero && s.VH_mV < 0);
  const vs = {
    'zero-B': '*B* = 0 ⇒ *V*_H ≡ 0',
    'zero-I': '*I* = 0 ⇒ *V*_H ≡ 0',
    crossing: '*R*_H = 0 at the crossing ⇒ *V*_H = 0',
    'small-voltage': `|*V*_H| < ${NEAR_ZERO_MV} mV: small *B* or *I* (*R*_H ≠ 0)`,
  }[kind] ?? `*V*(−*y*) ${s.VH_mV > 0 ? 'above' : 'below'} *V*(+*y*)${p.B_T < 0 ? ' · B reversed' : ''}`;
  $('vh-s').innerHTML = mh(vs);
  $('vh-dark').textContent = p.r === 0 ? 'dark reference' : `dark (r = 0): ${Math.abs(dark.VH_mV) < NEAR_ZERO_MV ? '0' : fmtVoltage(dark.VH_mV)} mV`;
  $('maj-v').textContent = s.holesMajority ? 'Holes (p-type)' : 'Electrons';
  $('ratio-v').innerHTML = s.n === 0 ? mh('*p*/*n* → ∞ (*n* ≈ 0)') : mh(`*p*/*n* = ${fmtRatio(s.pOverN)}`);
  $('bar-n').style.width = `${Math.max(s.n > 0 ? 2 : 0, (s.n / s.p) * 100)}%`;
  const ratioTxt = s.n === 0 ? '*n* ≈ 0 in the dark model' : `*p*/*n* = ${fmtRatio(s.pOverN)}`;
  const msgs = {
    'zero-B': ['zero', '*B* = 0: no Hall voltage (*R*_H is still defined and unchanged by *B*)'],
    'zero-I': ['zero', '*I* = 0: no Hall voltage (*R*_H is still defined)'],
    crossing: ['zero', `Hall-coefficient crossing: *R*_H = 0 ⇒ *V*_H = 0 — holes are still the majority (${ratioTxt})`],
    'small-voltage': ['zero', `*V*_H is below the ${NEAR_ZERO_MV} mV display tolerance because *B* or *I* is small — *R*_H = ${htmlSignedSci(s.RH).replace(/<sup>(.*?)<\/sup>/, '^{$1}')} cm³/C ≠ 0, not a crossing`],
    reversed: ['rev', `Hall sign reversed by light: *V*_H ${s.VH_mV < 0 ? 'NEGATIVE' : 'positive (B reversed)'} — holes are STILL the majority (${ratioTxt})`],
    normal: ['norm', `*V*_H ${s.VH_mV > 0 ? 'positive' : 'negative (B reversed)'}: hole-dominated Hall response, no reversal yet (${ratioTxt})`],
  };
  const [cls, msg] = msgs[kind];
  $('hero-status').innerHTML = `<span>${mh(msg)}</span>`;
  $('hero-status').className = `p-status ${cls}`;
  $('hero-status').dataset.kind = kind;

  // secondary values
  $('rh-v').innerHTML = s.atCrossing ? '≈ 0' : htmlSignedSci(s.RH);
  $('rh-s').textContent = s.atCrossing ? 'at the analytic crossing' : s.RH > 0 ? 'hole-dominated' : 'electron-dominated';
  $('sg-v').innerHTML = htmlSci(s.sigma, 4);
  $('p-v').innerHTML = htmlSci(s.p, 4);
  $('n-v').innerHTML = s.n === 0 ? 'negligible (model: 0)' : htmlSci(s.n, 4);
  $('g-v').innerHTML = s.G === 0 ? '0' : htmlSci(s.G, 4);
  $('wf-v').textContent = s.weakField.toFixed(3);
  $('wf-s').textContent = `limit ${WEAK_FIELD_LIMIT} ${s.weakField <= WEAK_FIELD_LIMIT + 1e-12 ? '✓' : '⚠ exceeded'}`;

  const badge = state.mode === 'research' ? 'Research-informed simulation' : 'Free simulation';
  $('mode-badge').textContent = `${badge} · calculated, not measured`;

  drawPlots(p, raw, s, th);
  updateSchematic(p, s, kind);
  info?.refresh();
  state.lastSummary = `Injection ${$('r-out').textContent}, field ${$('b-out').textContent}: Hall voltage ${nearZero ? 'near zero' : fmtVoltage(s.VH_mV) + ' millivolts'}; holes remain the majority carrier.`;
}

function drawPlots(p, raw, s, th) {
  const rows = sweepInjection({ ...p }, R_MAX, 200);
  const xs = rows.map((r) => r.r * 100);
  const bLimit = Math.min(B_SLIDER_MAX, maxWeakFieldB(p.muN, p.muP));
  const rhMax = Math.max(...rows.map((r) => Math.abs(r.RH)));
  const k = ((1e-6 * p.I_mA * 1e-3) / (p.thickness_um * 1e-6)) * 1e3; // mV per (cm³/C · T)
  const vhMax = niceCeil(Math.max(rhMax * k * bLimit, 1e-9) * 1.1);
  vhScaleMax = vhMax / 1.1;
  const xd = [0, R_MAX * 100];
  const rStarPct = th.exists && th.inRange ? th.rStar * 100 : null;
  const vlines = rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938', label: `*r*^{∗} = ${rStarPct.toFixed(3)} %` }];
  const gTicks = [];
  const gMaxVal = (R_MAX * p.p0) / us_to_s(p.tauUs);
  const gExp = Math.floor(Math.log10(gMaxVal));
  for (const g of ticksFor(0, gMaxVal, 3)) gTicks.push({ x: ((g * us_to_s(p.tauUs)) / p.p0) * 100, text: fmtTick(g / 10 ** gExp) });

  const isV = state.view === 'VH';
  $('main-title').innerHTML = mh(isV ? 'Hall voltage *V*_H vs optical injection' : 'Hall coefficient *R*_H vs optical injection');
  const ymax = isV ? vhMax : niceCeil(rhMax * 1.1);
  const yexp = isV ? 0 : expFor(ymax);
  const ys = rows.map((r) => (isV ? r.VH_mV : r.RH));
  linePlot($('plot-main'), {
    xd, yd: [-ymax, ymax], yexp,
    xlabel: 'Relative optical injection *r* = Δ/*p*_0 (%)',
    ylabel: isV ? '*V*_H (mV)' : `*R*_H (${yexp ? `×10^{${yexp}} ` : ''}cm^3/C)`,
    margins: { ml: 60, mr: 16, mt: 50, mb: 44 },
    topAxis: { ticks: gTicks, label: `Generation rate *G* = Δ/τ (×10^{${gExp}} cm^{−3} s^{−1})` },
    bands: [
      { y0: 0, y1: ymax, fill: 'rgba(255,125,151,0.07)', text: isV ? '*V*_H > 0' : '*R*_H > 0 (hole-dominated)', color: '#ffa3b6', pos: 'top' },
      { y0: -ymax, y1: 0, fill: 'rgba(109,179,255,0.07)', text: isV ? '*V*_H < 0' : '*R*_H < 0 (electron-dominated)', color: '#93c8ff', pos: 'bottom' },
    ],
    vlines,
    series: [{ x: xs, y: ys, color: '#eaf0ff' }],
    markers: [{ x: raw.r * 100, y: isV ? s.VH_mV : s.RH, color: '#35d8c4', label: isV ? (Math.abs(s.VH_mV) < NEAR_ZERO_MV ? (s.VH_mV === 0 ? '0 mV' : '≈ 0 mV') : `${fmtVoltage(s.VH_mV)} mV`) : `${mtSci(s.RH)} cm^3/C` }],
    notes: isV && p.B_T === 0 ? '*B* = 0: *V*_H ≡ 0 (*R*_H threshold still exists)' : '',
  });
  $('plot-main').setAttribute('aria-label', `${isV ? 'Hall voltage' : 'Hall coefficient'} versus injection; current value ${isV ? fmtVoltage(s.VH_mV) + ' millivolts' : mtSci(s.RH).replace('^{', ' e').replace('}', '')}.`);

  if ($('extra-graphs').hidden) return;
  const npMax = niceCeil(p.p0 * (1 + R_MAX) * 1.05);
  const npExp = Math.floor(Math.log10(npMax));
  linePlot($('plot-np'), {
    xd, yd: [0, npMax], yexp: npExp, margins: { ml: 54, mr: 10, mt: 8, mb: 36 },
    xlabel: '*r* = Δ/*p*_0 (%)', ylabel: `*n*, *p* (×10^{${npExp}}cm^{−3})`,
    series: [
      { x: xs, y: rows.map((r) => r.p), color: '#ff7d97', name: '*p*' },
      { x: xs, y: rows.map((r) => r.n), color: '#6db3ff', name: '*n*' },
    ],
    markers: [{ x: raw.r * 100, y: s.p, color: '#ff7d97' }, { x: raw.r * 100, y: s.n, color: '#6db3ff' }],
    vlines: rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938' }],
    footnote: `*p* − *n* = ${mtSci(s.pMinusN, 3)} cm^{−3} (constant)`, footnoteAt: 0.5,
  });
  const sgMax = niceCeil(rows[rows.length - 1].sigma * 1.05);
  const sgExp = expFor(sgMax);
  linePlot($('plot-sg'), {
    xd, yd: [0, sgMax], yexp: sgExp, margins: { ml: 54, mr: 10, mt: 8, mb: 36 },
    xlabel: '*r* = Δ/*p*_0 (%)', ylabel: `*σ* (${sgExp ? `×10^{${sgExp}} ` : ''}S/cm)`,
    series: [{ x: xs, y: rows.map((r) => r.sigma), color: '#ffb938' }],
    markers: [{ x: raw.r * 100, y: s.sigma, color: '#ffb938' }],
    vlines: rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938' }],
    footnote: '*σ* grows with *G*',
  });
  const numMax = niceCeil(Math.max(...rows.map((r) => Math.max(r.numerators.hole, -r.numerators.electron))) * 1.1);
  const numExp = Math.floor(Math.log10(numMax));
  barPlot($('plot-num'), [
    { v: s.numerators.hole, color: '#ff7d97' },
    { v: s.numerators.electron, color: '#6db3ff' },
    { v: s.numerators.net, color: '#eaf0ff' },
  ], numMax, numExp, ['+*p*μ_{p}^{2}', '−*n*μ_{n}^{2}', 'net'], `×10^{${numExp}}`, `×10^{${numExp}} cm^{−3}(cm^{2}/V·s)^{2}`);
}

// ---- events -----------------------------------------------------------------
function syncAdvanced() {
  const r = cur();
  $('p0').value = Math.log10(r.p0).toFixed(2);
  $('p0-out').innerHTML = `${htmlSci(r.p0, 2)} cm<sup>−3</sup>`;
  $('tau').value = r.tauUs;
  $('tau-out').textContent = `${r.tauUs.toFixed(2)} µs`;
  $('cur').value = r.I_mA;
  $('cur-out').textContent = `${r.I_mA.toFixed(1)} mA`;
  $('thick').value = r.thickness_um;
  $('thick-out').textContent = `${r.thickness_um} µm`;
  $('mun').value = r.muN;
  $('mun-out').textContent = `${r.muN} cm²/V·s`;
  $('mup').value = r.muP;
  $('mup-out').textContent = `${r.muP} cm²/V·s`;
  $('negb').checked = r.negB;
}

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  $('mode-research').setAttribute('aria-pressed', String(mode === 'research'));
  $('mode-free').setAttribute('aria-pressed', String(mode === 'free'));
  syncAdvanced();
  render();
  $('live').textContent = `${mode === 'research' ? 'Research-informed' : 'Free'} simulation selected.`;
}

function applyB(B) {
  const r = cur();
  const bMax = Math.min(B_SLIDER_MAX, maxWeakFieldB(r.muN, r.muP));
  r.B_T = Math.min(Math.max(B, 0), Math.floor(bMax * 100 + 1e-9) / 100);
}

function announce() { $('live').textContent = state.lastSummary; }

$('r').addEventListener('input', (e) => { cur().r = Number(e.target.value) / 100; render(); });
$('b').addEventListener('input', (e) => { applyB(Number(e.target.value)); render(); });
for (const id of ['r', 'b']) $(id).addEventListener('change', announce);

const advBindings = {
  p0: (v) => { cur().p0 = 10 ** Number(v); },
  tau: (v) => { cur().tauUs = Number(v); },
  cur: (v) => { cur().I_mA = Number(v); },
  thick: (v) => { cur().thickness_um = Number(v); },
  mun: (v) => { cur().muN = Number(v); },
  mup: (v) => { cur().muP = Number(v); },
};
for (const [id, fn] of Object.entries(advBindings)) {
  $(id).addEventListener('input', (e) => {
    fn(e.target.value);
    const r = cur();
    const c = clampToWeakField(r.B_T, r.muN, r.muP);
    if (c.clamped) r.B_T = Math.floor(c.bMax * 100) / 100; // never extrapolate beyond the weak-field limit
    syncAdvanced();
    render();
  });
}
$('negb').addEventListener('change', (e) => { cur().negB = e.target.checked; render(); });

$('btn-reversal').addEventListener('click', () => {
  const th = reversalThreshold(cur());
  if (th.exists && th.inRange) { cur().r = th.rStar; render(); announce(); }
});
$('btn-reset').addEventListener('click', () => {
  state[state.mode] = { ...defaultParams(), negB: false };
  syncAdvanced();
  render();
  $('live').textContent = 'Reset to default parameters.';
});
$('mode-research').addEventListener('click', () => setMode('research'));
$('mode-free').addEventListener('click', () => setMode('free'));

function setView(v) {
  state.view = v;
  $('view-vh').setAttribute('aria-pressed', String(v === 'VH'));
  $('view-rh').setAttribute('aria-pressed', String(v === 'RH'));
  render();
}
$('view-vh').addEventListener('click', () => setView('VH'));
$('view-rh').addEventListener('click', () => setView('RH'));

function setDisclosure(btnId, panelId, open) {
  $(btnId).setAttribute('aria-expanded', String(open));
  $(panelId).hidden = !open;
  requestAnimationFrame(render);
}
for (const [b, pnl] of [['tg-graphs', 'extra-graphs'], ['tg-values', 'more-values']]) {
  $(b).addEventListener('click', () => setDisclosure(b, pnl, $(b).getAttribute('aria-expanded') !== 'true'));
}

$('btn-present').addEventListener('click', () => {
  const on = document.body.dataset.present !== 'true';
  document.body.dataset.present = String(on);
  $('btn-present').setAttribute('aria-pressed', String(on));
  $('btn-present').textContent = on ? 'Exit presentation mode' : 'Presentation mode';
  info?.close();
  if (on) { // extras start collapsed in presentation mode
    $('tg-graphs').setAttribute('aria-expanded', 'false'); $('extra-graphs').hidden = true;
    $('tg-values').setAttribute('aria-expanded', 'false'); $('more-values').hidden = true;
  }
  requestAnimationFrame(render);
});
$('btn-physics').addEventListener('click', () => $('physics').showModal());
$('anim').checked = state.animate;
$('anim').disabled = reducedMotion;
$('anim').addEventListener('change', (e) => { state.animate = e.target.checked; });

// static math markup in labels and KaTeX equations
for (const el of document.querySelectorAll('[data-m]')) el.innerHTML = mh(el.dataset.m);
renderMath(document);

new ResizeObserver(() => render()).observe(document.querySelector('main'));
setMode('research');
info = initInfo(() => lastCtx);
requestAnimationFrame(tick);
