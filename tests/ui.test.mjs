// Run: node --test tests/
// UI helper tests: number/markup formatting and collision-aware annotation placement (no DOM needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlSci, fmtVoltage, mh, mt, plainOf, MINUS } from '../format.mjs';
import { placeLabel, polySamples, rectHitsCurve } from '../plots.mjs';
import { defaultParams, sweepInjection, reversalThreshold, R_MAX } from '../physics.mjs';

test('scientific notation uses real superscripts and a true minus sign', () => {
  assert.equal(htmlSci(4.6e14, 3), '4.60×10<sup>14</sup>');
  assert.equal(htmlSci(2.417364e-2, 4), `2.417×10<sup>${MINUS}2</sup>`);
  assert.equal(htmlSci(-6458.349, 4), `${MINUS}6.458×10<sup>3</sup>`);
  assert.equal(htmlSci(9.9996e5, 3), '1.00×10<sup>6</sup>'); // mantissa rounding carries into the exponent
  assert.equal(fmtVoltage(-25.833), `${MINUS}25.83`);
  assert.equal(fmtVoltage(54.274), '+54.27');
});

test('math markup: italics, subscripts and superscripts in HTML and SVG', () => {
  assert.equal(mh('*V*_H'), '<i class="m">V</i><sub>H</sub>');
  assert.equal(mh('×10^{−3}'), '×10<sup>−3</sup>');
  assert.equal(plainOf('*r*^{∗} = 4.576 %'), 'r∗ = 4.576 %');
  const svg = mt('*V*_H = 5', 12);
  assert.match(svg, /class="mi"/);
  assert.match(svg, /dy="3\.36"/); // subscript drop
  assert.match(svg, /dy="-3\.36"/); // return to the baseline for the following text
  assert.doesNotMatch(mt('x^2', 12), /baseline-shift/);
});

test('annotation placement avoids the curve, obstacles and plot borders over the whole illumination range', () => {
  // Mirrors the main graph geometry: 800×460 viewport, margins as in app.mjs.
  const f = { l: 60, t: 50, pw: 724, ph: 366 };
  const bounds = { x0: f.l + 3, y0: f.t + 3, x1: f.l + f.pw - 3, y1: f.t + f.ph - 3 };
  let worst = 0;
  let count = 0;
  for (const view of ['VH', 'RH']) {
    for (const B of [0, 0.1, 0.3, 0.45, 0.6, -0.6]) {
      const rows = sweepInjection({ ...defaultParams(), B_T: B }, R_MAX, 200);
      const key = view === 'VH' ? 'VH_mV' : 'RH';
      const ymax = view === 'VH' ? 60 : 15000;
      const px = rows.map((r) => [f.l + (r.r / R_MAX) * f.pw, f.t + ((ymax - r[key]) / (2 * ymax)) * f.ph]);
      const samples = polySamples(px);
      const rStar = reversalThreshold(defaultParams()).rStar;
      const obstacles = [
        { x: f.l + (rStar / R_MAX) * f.pw + 6, y: f.t + 3, w: 100, h: 20 }, // threshold label
        { x: f.l + f.pw - 120, y: f.t + 3, w: 112, h: 18 }, // upper band label
        { x: f.l + f.pw - 120, y: f.t + f.ph - 22, w: 112, h: 18 }, // lower band label
      ];
      if (B === 0) obstacles.push({ x: f.l + f.pw / 2 - 150, y: f.t + f.ph * 0.3 - 16, w: 300, h: 22 });
      for (let r = 0; r <= 20.0001; r += 0.1) {
        const i = Math.round((r / 20) * 200);
        const [mx, my] = px[i];
        const pos = placeLabel({ mx, my, w: 92, h: 24, bounds, samples, obstacles });
        count++;
        if (pos.hits > 0 || rectHitsCurve(pos, samples, 2)) worst++;
        assert.ok(pos.x >= bounds.x0 - 1e-6 && pos.x + pos.w <= bounds.x1 + 1e-6 && pos.y >= bounds.y0 - 1e-6 && pos.y + pos.h <= bounds.y1 + 1e-6, 'inside plot');
      }
    }
  }
  assert.equal(worst, 0, `${worst}/${count} placements collided`);
});
