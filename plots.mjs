// SVG plotting helpers and collision-aware marker annotations. No physics here.
import { fmtTick, mt, plainOf } from './format.mjs';

export function niceStep(range, count) {
  const raw = range / count;
  const e = Math.floor(Math.log10(raw));
  const f = raw / 10 ** e;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * 10 ** e;
}
export function ticksFor(min, max, count = 5) {
  const st = niceStep(max - min, count);
  const out = [];
  for (let i = Math.ceil(min / st - 1e-9); i * st <= max + st * 1e-9; i++) out.push(i * st);
  return out;
}
export function niceCeil(x) {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x));
  const f = x / 10 ** e;
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (f <= m * 1.0000001) return m * 10 ** e;
  return 10 ** (e + 1);
}
export const expFor = (ymax) => (ymax >= 1e4 || ymax < 0.01 ? Math.floor(Math.log10(ymax)) : 0);

let measureCtx = null;
export function textWidth(str, font = '600 13px system-ui, "Segoe UI", sans-serif') {
  if (typeof document !== 'undefined') {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    measureCtx.font = font;
    return measureCtx.measureText(str).width;
  }
  return str.length * 7;
}

// ---- collision-aware annotation placement (pure geometry) ---------------------
const inside = (r, x, y, pad) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;

// Dense samples along a polyline so thin segments cannot slip through a label rectangle.
export function polySamples(pts, step = 2) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]);
    if (i + 1 < pts.length) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step);
      for (let k = 1; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
  }
  return out;
}

export const rectHitsCurve = (rect, samples, pad = 3) => samples.some(([x, y]) => inside(rect, x, y, pad));

// Chooses a label rectangle near (mx,my) that avoids the curve, obstacles and the marker, staying inside bounds.
export function placeLabel({ mx, my, w, h, bounds, samples, obstacles = [], gap = 14 }) {
  const marker = { x: mx - 9, y: my - 9, w: 18, h: 18 };
  const clamp = (r) => ({
    ...r,
    x: Math.min(Math.max(r.x, bounds.x0), bounds.x1 - r.w),
    y: Math.min(Math.max(r.y, bounds.y0), bounds.y1 - r.h),
  });
  const cands = [];
  for (const d of [gap, gap * 2.4, gap * 4.2]) {
    const spots = [
      [mx + d, my - d - h], [mx + d, my + d], [mx - d - w, my - d - h], [mx - d - w, my + d],
      [mx + d, my - h / 2], [mx - d - w, my - h / 2], [mx - w / 2, my - d - h], [mx - w / 2, my + d],
    ];
    for (const [x, y] of spots) cands.push({ rect: clamp({ x, y, w, h }), far: d > gap });
  }
  let best = null;
  for (const c of cands) {
    let hits = 0;
    if (rectHitsCurve(c.rect, samples)) hits += 10;
    if (overlap(c.rect, marker, 2)) hits += 10;
    for (const o of obstacles) if (overlap(c.rect, o, 3)) hits += 5;
    if (!best || hits < best.hits) best = { ...c, hits };
    if (hits === 0) break;
  }
  const r = best.rect;
  let leader = null;
  if (best.far) {
    const lx = Math.min(Math.max(mx, r.x), r.x + r.w);
    const ly = Math.min(Math.max(my, r.y), r.y + r.h);
    leader = { x1: mx, y1: my, x2: lx, y2: ly };
  }
  return { ...r, leader, hits: best.hits };
}

// ---- SVG plots ----------------------------------------------------------------
function frame(svg, { ml = 52, mr = 14, mt: top = 10, mb = 40 } = {}) {
  const w = Math.max(svg.clientWidth, 120);
  const h = Math.max(svg.clientHeight, 90);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return { w, h, l: ml, t: top, pw: w - ml - mr, ph: h - top - mb };
}

function yAxis(f, yd, yexp, ylabel) {
  const sy = (y) => f.t + ((yd[1] - y) / (yd[1] - yd[0])) * f.ph;
  let s = '';
  for (const v of ticksFor(yd[0], yd[1], f.ph > 220 ? 6 : 4)) {
    const y = sy(v);
    s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${y}" y2="${y}" class="grid"/>`;
    s += `<text x="${f.l - 7}" y="${y + 4}" text-anchor="end" class="tick">${fmtTick(v / 10 ** yexp)}</text>`;
  }
  s += `<text transform="translate(14 ${f.t + f.ph / 2}) rotate(-90)" text-anchor="middle" class="axt">${mt(ylabel, 13)}</text>`;
  return { s, sy };
}

function xAxis(f, xd, xlabel) {
  const sx = (x) => f.l + ((x - xd[0]) / (xd[1] - xd[0])) * f.pw;
  let s = '';
  for (const v of ticksFor(xd[0], xd[1], f.pw > 300 ? 5 : 4)) {
    s += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${f.t + f.ph}" y2="${f.t + f.ph + 4}" class="tickline"/>`;
    s += `<text x="${sx(v)}" y="${f.t + f.ph + 18}" text-anchor="middle" class="tick">${fmtTick(v)}</text>`;
  }
  s += `<text x="${f.l + f.pw / 2}" y="${f.h - 5}" text-anchor="middle" class="axt">${mt(xlabel, 13)}</text>`;
  return { s, sx };
}

// cfg: {xd,yd,xlabel,ylabel,yexp,series,markers,vlines,bands,notes,topAxis,margins,footnote}
// Label strings use the mini markup of format.mjs.
export function linePlot(svg, cfg) {
  const f = frame(svg, cfg.margins);
  const ya = yAxis(f, cfg.yd, cfg.yexp ?? 0, cfg.ylabel);
  const xa = xAxis(f, cfg.xd, cfg.xlabel);
  const { sx } = xa;
  const { sy } = ya;
  const obstacles = [];
  let s = '';
  for (const b of cfg.bands ?? []) {
    s += `<rect x="${f.l}" y="${sy(b.y1)}" width="${f.pw}" height="${sy(b.y0) - sy(b.y1)}" fill="${b.fill}"/>`;
    const tw = textWidth(plainOf(b.text), '600 13px system-ui') + 4;
    const ty = b.pos === 'top' ? f.t + 17 : f.t + f.ph - 8;
    obstacles.push({ x: f.l + f.pw - 8 - tw, y: ty - 14, w: tw, h: 18 });
    s += `<text x="${f.l + f.pw - 8}" y="${ty}" text-anchor="end" fill="${b.color}" class="band">${mt(b.text, 13)}</text>`;
  }
  s += ya.s + xa.s;
  s += `<rect x="${f.l}" y="${f.t}" width="${f.pw}" height="${f.ph}" class="frame"/>`;
  if (cfg.yd[0] < 0 && cfg.yd[1] > 0) s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${sy(0)}" y2="${sy(0)}" class="zero"/>`;
  const curves = [];
  for (const se of cfg.series) {
    const px = se.x.map((x, i) => [sx(x), sy(se.y[i])]);
    curves.push(px);
    s += `<path d="${px.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')}" fill="none" stroke="${se.color}" stroke-width="2.6" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''} class="curve"/>`;
    if (se.name) {
      const i = se.x.length - 1;
      s += `<text x="${sx(se.x[i]) - 6}" y="${sy(se.y[i]) - 7}" text-anchor="end" fill="${se.color}" class="sername">${mt(se.name, 13)}</text>`;
    }
  }
  for (const v of cfg.vlines ?? []) {
    const x = sx(v.x);
    s += `<line x1="${x}" x2="${x}" y1="${f.t}" y2="${f.t + f.ph}" stroke="${v.color}" stroke-dasharray="6 4" stroke-width="1.6" class="vline"/>`;
    if (v.label) {
      const tw = textWidth(plainOf(v.label), '600 13px system-ui') + 8;
      const right = x + 8 + tw <= f.l + f.pw;
      const rx = right ? x + 6 : x - 6 - tw;
      obstacles.push({ x: rx, y: f.t + 3, w: tw, h: 20 });
      s += `<rect x="${rx}" y="${f.t + 3}" width="${tw}" height="20" rx="4" class="lblbg"/>`;
      s += `<text x="${rx + 4}" y="${f.t + 18}" fill="${v.color}" class="vlabel">${mt(v.label, 13)}</text>`;
    }
  }
  if (cfg.notes) {
    const tw = textWidth(plainOf(cfg.notes), '600 13px system-ui') + 8;
    const nx = f.l + f.pw / 2 - tw / 2;
    const ny = f.t + f.ph * 0.3;
    obstacles.push({ x: nx, y: ny - 16, w: tw, h: 22 });
    s += `<rect x="${nx}" y="${ny - 16}" width="${tw}" height="22" rx="4" class="lblbg"/>`;
    s += `<text x="${nx + 4}" y="${ny}" fill="#ffb938" class="vlabel">${mt(cfg.notes, 13)}</text>`;
  }
  if (cfg.footnote) {
    const tw = textWidth(plainOf(cfg.footnote), '500 12px system-ui') + 8;
    const fy = f.t + 3 + (cfg.footnoteAt ?? 0) * f.ph;
    obstacles.push({ x: f.l + 4, y: fy, w: tw, h: 20 });
    s += `<rect x="${f.l + 4}" y="${fy}" width="${tw}" height="20" rx="4" class="lblbg"/>`;
    s += `<text x="${f.l + 8}" y="${fy + 14}" class="foot">${mt(cfg.footnote, 12)}</text>`;
  }
  let hits = 0;
  const samples = curves.length ? polySamples(curves[0]) : [];
  const extraSamples = curves.slice(1).flatMap((c) => polySamples(c));
  const bounds = { x0: f.l + 3, y0: f.t + 3, x1: f.l + f.pw - 3, y1: f.t + f.ph - 3 };
  for (const m of cfg.markers ?? []) {
    const mx = sx(m.x);
    const my = sy(m.y);
    let lab = '';
    if (m.label) {
      const w = textWidth(plainOf(m.label), '700 14px system-ui') + 14;
      const pos = placeLabel({ mx, my, w, h: 24, bounds, samples: [...samples, ...extraSamples], obstacles });
      hits += pos.hits;
      if (pos.leader) lab += `<line x1="${pos.leader.x1}" y1="${pos.leader.y1}" x2="${pos.leader.x2}" y2="${pos.leader.y2}" stroke="${m.color}" stroke-width="1.5" class="leader"/>`;
      lab += `<rect x="${pos.x}" y="${pos.y}" width="${w}" height="24" rx="5" class="mk-bg" stroke="${m.color}"/>`;
      lab += `<text x="${pos.x + 7}" y="${pos.y + 17}" class="mk-txt">${mt(m.label, 14)}</text>`;
    }
    s += lab + `<circle cx="${mx}" cy="${my}" r="6.5" fill="${m.color}" class="marker"/>`;
  }
  if (cfg.topAxis) {
    for (const t of cfg.topAxis.ticks) {
      s += `<line x1="${sx(t.x)}" x2="${sx(t.x)}" y1="${f.t}" y2="${f.t - 5}" stroke="#ffb938"/>`;
      s += `<text x="${sx(t.x)}" y="${f.t - 8}" text-anchor="middle" class="tick amber">${t.text}</text>`;
    }
    s += `<text x="${f.l + f.pw / 2}" y="${f.t - 26}" text-anchor="middle" class="axt amber">${mt(cfg.topAxis.label, 13)}</text>`;
  }
  svg.innerHTML = s;
  svg.dataset.labelHits = String(hits);
  return { f, sx, sy };
}

export function barPlot(svg, vals, ymax, yexp, labels, ylabel, note) {
  const f = frame(svg, { ml: 54, mr: 10, mt: 8, mb: 36 });
  const ya = yAxis(f, [-ymax, ymax], yexp, ylabel);
  let s = ya.s + `<rect x="${f.l}" y="${f.t}" width="${f.pw}" height="${f.ph}" class="frame"/>`;
  const bw = f.pw / vals.length;
  vals.forEach((b, i) => {
    const x = f.l + i * bw + bw * 0.18;
    const y0 = ya.sy(0);
    const y1 = ya.sy(b.v);
    s += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${bw * 0.64}" height="${Math.max(Math.abs(y1 - y0), 1)}" fill="${b.color}"/>`;
    s += `<text x="${x + bw * 0.32}" y="${f.t + f.ph + 18}" text-anchor="middle" fill="${b.color}" class="sername">${mt(labels[i], 13)}</text>`;
  });
  s += `<line x1="${f.l}" x2="${f.l + f.pw}" y1="${ya.sy(0)}" y2="${ya.sy(0)}" class="zero"/>`;
  if (note) {
    const tw = textWidth(plainOf(note), '500 12px system-ui') + 8;
    s += `<rect x="${f.l + 4}" y="${f.t + 3}" width="${tw}" height="20" rx="4" class="lblbg"/><text x="${f.l + 8}" y="${f.t + 17}" class="foot">${mt(note, 12)}</text>`;
  }
  svg.innerHTML = s;
}
