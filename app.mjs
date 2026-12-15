// Photo-Hall Laboratory — UI, plots and animation. All physics comes from physics.mjs.
import {
  R_MAX, WEAK_FIELD_LIMIT, NEAR_ZERO_MV, defaultParams, computeState, sweepInjection, relativeDrift, hallStatus,
  reversalThreshold, maxWeakFieldB, clampToWeakField, us_to_s,
} from './physics.mjs';

const $ = (id) => document.getElementById(id);
const B_SLIDER_MAX = 0.6;

// ---- formatting -------------------------------------------------------------
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => SUP[d]);
function fmtSci(x, digits = 3) {
  if (x === 0) return '0';
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  let s = m.toFixed(digits - 1);
  if (Math.abs(Number(s)) >= 10) {
    e += 1;
    s = (m / 10).toFixed(digits - 1);
  }
  return `${s}×10${sup(e)}`;
}
const signed = (s, x) => (x > 0 ? `+${s}` : s);
function fmtVoltage(v) {
  const a = Math.abs(v);
  const s = a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : a >= 0.01 ? v.toFixed(3) : v.toExponential(2);
  return signed(s, v);
}
const fmtRH = (v) => signed(fmtSci(v, 4), v);
const fmtTick = (v) => String(Number(v.toPrecision(3)));
const fmtRatio = (x) => (x >= 100 ? x.toFixed(0) : x.toFixed(1));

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

// ---- plotting ---------------------------------------------------------------
function niceStep(range, count) {
  const raw = range / count;
  const e = Math.floor(Math.log10(raw));
  const f = raw / 10 ** e;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * 10 ** e;
}
function ticksFor(min, max, count = 5) {
  const st = niceStep(max - min, count);
  const out = [];
  for (let i = Math.ceil(min / st - 1e-9); i * st <= max + st * 1e-9; i++) out.push(i * st);
  return out;
}
function niceCeil(x) {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x));
  const f = x / 10 ** e;
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (f <= m * 1.0000001) return m * 10 ** e;
  return 10 ** (e + 1);
}
const expFor = (ymax) => (ymax >= 1e4 || ymax < 0.01 ? Math.floor(Math.log10(ymax)) : 0);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function frame(svg, { ml = 50, mr = 12, mt = 10, mb = 34 } = {}) {
  const w = Math.max(svg.clientWidth, 120);
  const h = Math.max(svg.clientHeight, 90);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return { w, h, l: ml, t: mt, pw: w - ml - mr, ph: h - mt - mb, mb };
}

function yAxis(f, yd, yexp, ylabel) {
  const sy = (y) => f.t + ((yd[1] - y) / (yd[1] - yd[0])) * f.ph;
  let s = '';
  for (const v of ticksFor(yd[0], yd[1], f.ph > 160 ? 6 : 4)) {
    const y = sy(v);
    s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${y}" y2="${y}" stroke="#2a3a58" stroke-width="1"/>`;
    s += `<text x="${f.l - 6}" y="${y + 4}" text-anchor="end">${fmtTick(v / 10 ** yexp)}</text>`;
  }
  s += `<text transform="translate(12 ${f.t + f.ph / 2}) rotate(-90)" text-anchor="middle" class="tt">${esc(ylabel)}</text>`;
  return { s, sy };
}

function xAxis(f, xd, xlabel) {
  const sx = (x) => f.l + ((x - xd[0]) / (xd[1] - xd[0])) * f.pw;
  let s = '';
  for (const v of ticksFor(xd[0], xd[1], f.pw > 300 ? 5 : 4)) {
    s += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${f.t + f.ph}" y2="${f.t + f.ph + 4}" stroke="#a9b7d4"/>`;
    s += `<text x="${sx(v)}" y="${f.t + f.ph + 16}" text-anchor="middle">${fmtTick(v)}</text>`;
  }
  s += `<text x="${f.l + f.pw / 2}" y="${f.h - 4}" text-anchor="middle" class="tt">${esc(xlabel)}</text>`;
  return { s, sx };
}

function label(x, y, txt, color, f, extra = '') {
  const anchor = x > f.l + f.pw * 0.68 ? 'end' : 'start';
  const dx = anchor === 'end' ? -8 : 8;
  return `<text x="${x + dx}" y="${y}" fill="${color}" text-anchor="${anchor}" style="font-weight:600" ${extra}>${esc(txt)}</text>`;
}

// Generic line plot. cfg: {xd,yd,xlabel,ylabel,yexp,series,markers,vlines,bands,notes,topAxis,margins}
function linePlot(svg, cfg) {
  const f = frame(svg, cfg.margins);
  const ya = yAxis(f, cfg.yd, cfg.yexp ?? 0, cfg.ylabel);
  const xa = xAxis(f, cfg.xd, cfg.xlabel);
  const { sx } = xa;
  const { sy } = ya;
  let s = '';
  for (const b of cfg.bands ?? []) {
    s += `<rect x="${f.l}" y="${sy(b.y1)}" width="${f.pw}" height="${sy(b.y0) - sy(b.y1)}" fill="${b.fill}"/>`;
    s += `<text x="${f.l + f.pw - 6}" y="${b.pos === 'top' ? f.t + 14 : f.t + f.ph - 6}" text-anchor="end" fill="${b.color}">${esc(b.text)}</text>`;
  }
  s += ya.s + xa.s;
  s += `<rect x="${f.l}" y="${f.t}" width="${f.pw}" height="${f.ph}" fill="none" stroke="#6f86b3"/>`;
  if (cfg.yd[0] < 0 && cfg.yd[1] > 0) s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${sy(0)}" y2="${sy(0)}" stroke="#eaf0ff" stroke-width="1.5"/>`;
  for (const v of cfg.vlines ?? []) {
    s += `<line x1="${sx(v.x)}" x2="${sx(v.x)}" y1="${f.t}" y2="${f.t + f.ph}" stroke="${v.color}" stroke-dasharray="5 4" stroke-width="1.5"/>`;
    if (v.label) s += label(sx(v.x), f.t + 14, v.label, v.color, f);
  }
  for (const se of cfg.series) {
    const d = se.x.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(se.y[i]).toFixed(1)}`).join('');
    s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="2.4" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''}/>`;
    if (se.name) {
      const i = se.x.length - 1;
      s += `<text x="${sx(se.x[i]) - 6}" y="${sy(se.y[i]) - 6}" text-anchor="end" fill="${se.color}" style="font-weight:700">${esc(se.name)}</text>`;
    }
  }
  for (const m of cfg.markers ?? []) {
    s += `<circle cx="${sx(m.x)}" cy="${sy(m.y)}" r="6" fill="${m.color}" stroke="#fff" stroke-width="2"/>`;
    if (m.label) {
      const y = sy(m.y);
      s += label(sx(m.x), y > f.t + 34 ? y - 12 : y + 20, m.label, '#fff', f);
    }
  }
  if (cfg.topAxis) {
    for (const t of cfg.topAxis.ticks) {
      s += `<line x1="${sx(t.x)}" x2="${sx(t.x)}" y1="${f.t}" y2="${f.t - 4}" stroke="#ffb938"/>`;
      s += `<text x="${sx(t.x)}" y="${f.t - 7}" text-anchor="middle" fill="#ffb938">${t.text}</text>`;
    }
    s += `<text x="${f.l + f.pw}" y="${f.t - 21}" text-anchor="end" fill="#ffb938" style="font-weight:600">${esc(cfg.topAxis.label)}</text>`;
  }
  if (cfg.notes) s += `<text x="${f.l + f.pw / 2}" y="${f.t + f.ph * 0.35}" text-anchor="middle" fill="#ffb938" style="font-weight:600">${esc(cfg.notes)}</text>`;
  if (cfg.footnote) s += `<text x="${f.l + 6}" y="${f.t + 14}" fill="#a9b7d4" stroke="#111b2e" stroke-width="4" style="paint-order:stroke">${esc(cfg.footnote)}</text>`;
  svg.innerHTML = s;
}

function barPlot(svg, vals, ymax, yexp, labels) {
  const f = frame(svg, { ml: 46, mr: 8, mt: 10, mb: 36 });
  const yd = [-ymax, ymax];
  const ya = yAxis(f, yd, yexp, `×10${sup(yexp)} cm⁻³(cm²/Vs)²`);
  let s = ya.s + `<rect x="${f.l}" y="${f.t}" width="${f.pw}" height="${f.ph}" fill="none" stroke="#6f86b3"/>`;
  const bw = f.pw / vals.length;
  vals.forEach((b, i) => {
    const x = f.l + i * bw + bw * 0.18;
    const y0 = ya.sy(0);
    const y1 = ya.sy(b.v);
    s += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${bw * 0.64}" height="${Math.max(Math.abs(y1 - y0), 1)}" fill="${b.color}"/>`;
    s += `<text x="${x + bw * 0.32}" y="${f.t + f.ph + 14}" text-anchor="middle" fill="${b.color}" style="font-weight:700">${esc(labels[i])}</text>`;
  });
  s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${ya.sy(0)}" y2="${ya.sy(0)}" stroke="#eaf0ff" stroke-width="1.5"/>`;
  svg.innerHTML = s;
}

// ---- schematic --------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg';
const carriers = { holes: [], pairs: [] };
const PLATE = { x0: 98, x1: 382, y0: 98, y1: 200 };
const N_BASE_HOLES = 30; // illustrative stand-in for p0; photo-generated pairs scale as r = Δ/p0
const PAIR_PERIOD = 3.4; // s of display time per generation–recombination cycle (not the physical lifetime)
const SPEED_K = 12 / 328; // px/s per cm²/(V s): hole at the reference mobility drifts 12 px/s (slowed for display)
const motion = { vh: 0, ve: 0 };
const wrapX = (x) => PLATE.x0 + ((((x - PLATE.x0) % (PLATE.x1 - PLATE.x0)) + (PLATE.x1 - PLATE.x0)) % (PLATE.x1 - PLATE.x0));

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

function updateSchematic(p, s) {
  const nPairs = p.r > 0 ? Math.max(1, Math.round(N_BASE_HOLES * p.r)) : 0;
  buildCarriers(nPairs);
  if (!state.animate) carriers.pairs.forEach((pr) => drawPair(pr, false));
  $('light-glow').style.opacity = String(Math.min(0.55, (p.r / R_MAX) * 0.5));
  $('light-lbl').textContent = p.r > 0 ? 'hν: photon → e⁻ + h⁺ pair' : 'dark';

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
  $('speed-ratio').textContent = drift.ratio.toFixed(2);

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

  // Net edge charge sits on the deflection side and has the sign of R_H; V_H = V(−y) − V(+y) is read at the meter.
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
    $('edge-lbl').textContent = `net ${pos ? '+' : '−'} charge at the ${bsign < 0 ? '+y' : '−y'} edge (sign of R_H) ⇒ V_H ${s.VH_mV > 0 ? '> 0' : '< 0'}`;
  } else {
    $('edge-lbl').textContent = bsign === 0 ? 'B = 0: no deflection, V_H = 0' : !drift.flowing ? 'I = 0: no drift, V_H = 0' : s.atCrossing ? 'R_H = 0: no net edge charge, V_H = 0' : 'V_H below display tolerance (small B or I; R_H ≠ 0)';
  }
  $('meter-val').textContent = nz ? 'V_H ≈ 0 mV' : `V_H ${fmtVoltage(s.VH_mV)} mV`;
}

// ---- main render ------------------------------------------------------------
let vhScaleMax = 1;
let sweepCache = null;

function render() {
  const p = effective();
  const raw = cur();
  const s = computeState(p);
  const th = s.threshold;
  const bMax = Math.min(B_SLIDER_MAX, Math.floor(maxWeakFieldB(p.muN, p.muP) * 100 + 1e-9) / 100);

  // controls
  $('r').value = (raw.r * 100).toFixed(1);
  const r100 = raw.r * 100;
  $('r-out').textContent = `${Math.abs(r100 * 10 - Math.round(r100 * 10)) > 1e-6 ? r100.toFixed(3) : r100.toFixed(1)} %`;
  $('g-out').textContent = `G = Δ/τ = ${fmtSci(s.G)} cm⁻³s⁻¹ · Δ = ${fmtSci(s.delta)} cm⁻³`;
  $('b').max = String(bMax);
  $('b').value = String(raw.B_T);
  $('b-out').textContent = `${raw.negB && raw.B_T > 0 ? '−' : ''}${raw.B_T.toFixed(2)} T`;
  $('wf-out').textContent = `μmax·B = ${s.weakField.toFixed(3)} (weak-field limit ${WEAK_FIELD_LIMIT}) ${s.weakField <= WEAK_FIELD_LIMIT + 1e-12 ? '✓' : '⚠ exceeds'}`;
  $('r').setAttribute('aria-valuetext', `${$('r-out').textContent} relative injection`);
  $('b').setAttribute('aria-valuetext', `${$('b-out').textContent}`);

  // reversal button/note
  const exact = th.exists && th.inRange;
  $('btn-reversal').disabled = !exact;
  let note = '';
  if (!th.exists) note = th.reason;
  else if (!th.inRange) note = `Analytic crossing r* = ${(th.rStar * 100).toFixed(2)} % lies beyond the ${R_MAX * 100} % core range.`;
  else note = `Analytic R_H = 0 at r* = ${(th.rStar * 100).toFixed(3)} % (Δ* = ${fmtSci(th.deltaStar)} cm⁻³, G* ≈ ${fmtSci(th.deltaStar / us_to_s(raw.tauUs))} cm⁻³s⁻¹ for the assumed τ).`;
  if (p.B_T === 0) note += ' B = 0: V_H is identically zero, so the R_H sign change cannot be seen in the voltage.';
  $('reversal-note').textContent = note;

  // readouts
  const nearZero = Math.abs(s.VH_mV) < NEAR_ZERO_MV;
  const exactZero = s.VH_mV === 0;
  $('vh-v').textContent = nearZero ? (exactZero ? '0' : '≈ 0') : fmtVoltage(s.VH_mV);
  const tile = $('tile-vh');
  tile.classList.toggle('pos', !nearZero && s.VH_mV > 0);
  tile.classList.toggle('neg', !nearZero && s.VH_mV < 0);
  let vs = '';
  if (p.B_T === 0) vs = 'B = 0 ⇒ V_H ≡ 0';
  else if (p.I_mA === 0) vs = 'I = 0 ⇒ V_H ≡ 0';
  else if (s.atCrossing) vs = 'R_H = 0 at the crossing ⇒ V_H = 0';
  else if (nearZero) vs = `|V_H| < ${NEAR_ZERO_MV} mV: small B or I (R_H ≠ 0, no crossing)`;
  else vs = `V(−y) ${s.VH_mV > 0 ? 'above' : 'below'} V(+y)${p.B_T < 0 ? ' · B reversed: V_H flips, R_H does not' : ''}`;
  $('vh-s').textContent = vs;
  $('rh-v').textContent = s.atCrossing ? '≈ 0' : fmtRH(s.RH);
  $('rh-s').textContent = s.atCrossing ? 'at the analytic crossing' : s.RH > 0 ? 'positive: hole-dominated' : 'negative: electron-dominated';
  $('sg-v').textContent = fmtSci(s.sigma, 4);
  $('sg-s').textContent = `μ_H = ${fmtSci(s.muH, 3)} cm²/Vs`;
  $('p-v').textContent = fmtSci(s.p, 4);
  $('n-v').textContent = s.n === 0 ? 'negligible (model: 0)' : fmtSci(s.n, 4);
  $('n-v').style.fontSize = s.n === 0 ? '13px' : '';
  $('maj-v').textContent = s.holesMajority ? 'Holes (p-type)' : 'Electrons';
  $('maj-s').textContent = s.n === 0 ? 'p/n → ∞ (n₀ = 0 model)' : `p/n = ${fmtRatio(s.pOverN)}; p − n = const`;

  updateHero(p, s, nearZero, exactZero);
  drawPlots(p, raw, s, th);
  updateSchematic(p, s);
  state.lastSummary = `Injection ${$('r-out').textContent}, field ${$('b-out').textContent}: Hall voltage ${nearZero ? 'near zero' : fmtVoltage(s.VH_mV) + ' millivolts'}; holes remain the majority carrier.`;
}

// Presentation-mode key result: Hall-voltage sign, majority carrier, p:n ratio, and whether light reversed the Hall coefficient.
function updateHero(p, s, nearZero, exactZero) {
  const dark = computeState({ ...p, r: 0 });
  $('hero-vh').textContent = nearZero ? (exactZero ? '0' : '≈ 0') : fmtVoltage(s.VH_mV);
  const card = $('hero-vh-card');
  card.classList.toggle('pos', !nearZero && s.VH_mV > 0);
  card.classList.toggle('neg', !nearZero && s.VH_mV < 0);
  $('hero-dark').textContent = p.r === 0 ? 'dark reference' : `dark (r = 0): V_H = ${Math.abs(dark.VH_mV) < NEAR_ZERO_MV ? '0' : fmtVoltage(dark.VH_mV)} mV`;
  $('hero-maj').textContent = s.holesMajority ? 'HOLES' : 'ELECTRONS';
  $('hero-maj-s').textContent = s.holesMajority ? 'p-type: p > n at every injection' : 'electrons outnumber holes';
  $('hero-ratio').textContent = s.n === 0 ? 'p/n → ∞' : `${fmtRatio(s.pOverN)} : 1`;
  $('bar-p').style.width = '100%';
  $('bar-n').style.width = `${Math.max(s.n > 0 ? 2 : 0, (s.n / s.p) * 100)}%`;
  const ratioTxt = s.n === 0 ? 'n ≈ 0 in the dark model' : `p/n = ${fmtRatio(s.pOverN)}`;
  const kind = hallStatus({ VH_mV: s.VH_mV, atCrossing: s.atCrossing, B_T: p.B_T, I_mA: p.I_mA, RH: s.RH, darkRH: dark.RH });
  const msgs = {
    'zero-B': ['zero', 'B = 0: no Hall voltage (R_H is still defined and unchanged by B)'],
    'zero-I': ['zero', 'I = 0: no Hall voltage (R_H is still defined)'],
    crossing: ['zero', `Hall-coefficient crossing: R_H = 0 ⇒ V_H = 0 — holes are still the majority (${ratioTxt})`],
    'small-voltage': ['zero', `V_H is below the ${NEAR_ZERO_MV} mV display tolerance because B or I is small — R_H = ${fmtRH(s.RH)} cm³/C ≠ 0, not a crossing`],
    reversed: ['rev', `Hall sign reversed by light: V_H ${s.VH_mV < 0 ? 'NEGATIVE' : 'positive (B reversed)'} — holes are STILL the majority (${ratioTxt})`],
    normal: ['norm', `V_H ${s.VH_mV > 0 ? 'positive' : 'negative (B reversed)'}: hole-dominated Hall response, no reversal yet (${ratioTxt})`],
  };
  const [cls, msg] = msgs[kind];
  const st = $('hero-status');
  st.textContent = msg;
  st.className = `h-status ${cls}`;
}

function drawPlots(p, raw, s, th) {
  const N = 200;
  const rows = sweepInjection({ ...p }, R_MAX, N);
  const xs = rows.map((r) => r.r * 100);
  const bLimit = Math.min(B_SLIDER_MAX, maxWeakFieldB(p.muN, p.muP));
  const rhMax = Math.max(...rows.map((r) => Math.abs(r.RH)));
  const k = ((1e-6 * p.I_mA * 1e-3) / (p.thickness_um * 1e-6)) * 1e3; // mV per (cm³/C · T)
  const vhMax = niceCeil(Math.max(rhMax * k * bLimit, 1e-9) * 1.1);
  vhScaleMax = vhMax / 1.1;
  const xd = [0, R_MAX * 100];
  const rStarPct = th.exists && th.inRange ? th.rStar * 100 : null;
  const vlines = rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938', label: `r* = ${rStarPct.toFixed(3)} %` }];
  const gTicks = [];
  const gMaxVal = (R_MAX * p.p0) / us_to_s(p.tauUs);
  const gExp = Math.floor(Math.log10(gMaxVal));
  for (const g of ticksFor(0, gMaxVal, 3)) gTicks.push({ x: ((g * us_to_s(p.tauUs)) / p.p0) * 100, text: fmtTick(g / 10 ** gExp) });

  const isV = state.view === 'VH';
  $('main-title').textContent = isV ? 'Hall voltage V_H vs optical injection' : 'Hall coefficient R_H vs optical injection';
  const ymax = isV ? vhMax : niceCeil(rhMax * 1.1);
  const yexp = isV ? 0 : expFor(ymax);
  const ys = rows.map((r) => (isV ? r.VH_mV : r.RH));
  linePlot($('plot-main'), {
    xd, yd: [-ymax, ymax], yexp,
    xlabel: 'Relative optical injection r = Δ/p₀ (%)',
    ylabel: isV ? 'V_H (mV)' : `R_H (${yexp ? `×10${sup(yexp)} ` : ''}cm³/C)`,
    margins: { ml: 56, mr: 14, mt: 42, mb: 36 },
    topAxis: { ticks: gTicks, label: `Generation rate G = Δ/τ (×10${sup(gExp)} cm⁻³ s⁻¹)` },
    bands: [
      { y0: 0, y1: ymax, fill: 'rgba(255,125,151,0.07)', text: isV ? 'V_H > 0' : 'R_H > 0 (hole-dominated)', color: '#ff9bb0', pos: 'top' },
      { y0: -ymax, y1: 0, fill: 'rgba(109,179,255,0.07)', text: isV ? 'V_H < 0' : 'R_H < 0 (electron-dominated)', color: '#8ec4ff', pos: 'bottom' },
    ],
    vlines,
    series: [{ x: xs, y: ys, color: '#eaf0ff' }],
    markers: [{ x: raw.r * 100, y: isV ? s.VH_mV : s.RH, color: '#35d8c4', label: isV ? `${fmtVoltage(s.VH_mV)} mV` : `${fmtRH(s.RH)} cm³/C` }],
    notes: isV && p.B_T === 0 ? 'B = 0: V_H ≡ 0 (R_H threshold still exists)' : '',
    footnote: '',
  });
  $('plot-main').setAttribute('aria-label', `${isV ? 'Hall voltage' : 'Hall coefficient'} versus injection; current value ${isV ? fmtVoltage(s.VH_mV) + ' millivolts' : fmtRH(s.RH)}.`);

  // n, p
  const npMax = niceCeil((p.p0 * (1 + R_MAX) * 1.05));
  const npExp = Math.floor(Math.log10(npMax));
  linePlot($('plot-np'), {
    xd, yd: [0, npMax], yexp: npExp,
    xlabel: 'r = Δ/p₀ (%)', ylabel: `n, p (×10${sup(npExp)} cm⁻³)`,
    series: [
      { x: xs, y: rows.map((r) => r.p), color: '#ff7d97', name: 'p' },
      { x: xs, y: rows.map((r) => r.n), color: '#6db3ff', name: 'n' },
    ],
    markers: [{ x: raw.r * 100, y: s.p, color: '#ff7d97' }, { x: raw.r * 100, y: s.n, color: '#6db3ff' }],
    vlines: rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938' }],
    footnote: `p − n = ${fmtSci(s.pMinusN, 3)} cm⁻³ (constant)`,
  });

  // conductivity
  const sgMax = niceCeil(rows[rows.length - 1].sigma * 1.05);
  const sgExp = expFor(sgMax);
  linePlot($('plot-sg'), {
    xd, yd: [0, sgMax], yexp: sgExp,
    xlabel: 'r = Δ/p₀ (%)', ylabel: `σ (${sgExp ? `×10${sup(sgExp)} ` : ''}S/cm)`,
    series: [{ x: xs, y: rows.map((r) => r.sigma), color: '#ffb938' }],
    markers: [{ x: raw.r * 100, y: s.sigma, color: '#ffb938' }],
    vlines: rStarPct == null ? [] : [{ x: rStarPct, color: '#ffb938' }],
    footnote: 'σ grows with G; stays positive',
  });

  // Hall numerator terms
  const numMax = niceCeil(Math.max(...rows.map((r) => Math.max(r.numerators.hole, -r.numerators.electron))) * 1.1);
  const numExp = Math.floor(Math.log10(numMax));
  barPlot($('plot-num'), [
    { v: s.numerators.hole, color: '#ff7d97' },
    { v: s.numerators.electron, color: '#6db3ff' },
    { v: s.numerators.net, color: '#eaf0ff' },
  ], numMax, numExp, ['+p μₚ²', '−n μₙ²', 'net']);
}

// ---- events -----------------------------------------------------------------
function syncAdvanced() {
  const r = cur();
  $('p0').value = Math.log10(r.p0).toFixed(2);
  $('p0-out').textContent = `${fmtSci(r.p0, 2)} cm⁻³`;
  $('tau').value = r.tauUs;
  $('tau-out').textContent = `${r.tauUs.toFixed(2)} µs`;
  $('cur').value = r.I_mA;
  $('cur-out').textContent = `${r.I_mA.toFixed(1)} mA`;
  $('thick').value = r.thickness_um;
  $('thick-out').textContent = `${r.thickness_um} µm`;
  $('mun').value = r.muN;
  $('mun-out').textContent = `${r.muN} cm²/Vs`;
  $('mup').value = r.muP;
  $('mup-out').textContent = `${r.muP} cm²/Vs`;
  $('negb').checked = r.negB;
}

function setMode(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  $('mode-research').setAttribute('aria-pressed', String(mode === 'research'));
  $('mode-free').setAttribute('aria-pressed', String(mode === 'free'));
  $('mode-note').innerHTML = mode === 'research'
    ? '<b>Research-informed simulation</b> — simplified model, not an experimental replay. Literature values (Musiienko et al. 2024): p₀ = 4.6×10¹⁴ cm⁻³, μₙ = 1568, μₚ = 328 cm²/(V·s), t = 150 µm. Assumed, illustrative: τ = 0.15 µs, I = 1 mA, n₀ = 0. B is varied here although the experiment used a fixed 0.6 T AC amplitude.'
    : '<b>Free simulation</b> — hypothetical parameters within model bounds (not measured materials). Each mode keeps its own settings; Reset restores this mode\'s defaults. n₀ = 0, constant τ.';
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

$('btn-present').addEventListener('click', () => {
  const on = document.body.dataset.present !== 'true';
  document.body.dataset.present = String(on);
  $('btn-present').setAttribute('aria-pressed', String(on));
  $('btn-present').textContent = on ? 'Exit presentation mode' : 'Presentation mode';
  requestAnimationFrame(render);
});
$('btn-physics').addEventListener('click', () => $('physics').showModal());
$('anim').checked = state.animate;
$('anim').disabled = reducedMotion;
$('anim').addEventListener('change', (e) => { state.animate = e.target.checked; });

new ResizeObserver(() => render()).observe(document.querySelector('main'));
setMode('research');
requestAnimationFrame(tick);
