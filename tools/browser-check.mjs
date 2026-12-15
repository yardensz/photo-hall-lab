// Browser acceptance checks. Not part of the site; requires playwright-core and Chrome installed locally:
//   npm install playwright-core   (outside this repo, or globally)
//   python -m http.server 8000    (serve the repo root)
//   PLAYWRIGHT_CORE=file:///path/to/node_modules/playwright-core/index.mjs node tools/browser-check.mjs http://127.0.0.1:8000/
// Optional env: SHOT_DIR (save screenshots there), RESULTS_JSON (write machine-readable results there).
import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const url = process.argv[2] || 'http://127.0.0.1:8000/';
const shotDir = process.env.SHOT_DIR;
if (shotDir) mkdirSync(shotDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const R = { meta: { url, browser: `Chrome ${browser.version()} (Playwright chromium channel)`, date: new Date().toISOString(), viewports: ['1920x1080', '1366x768', '390x844 (mobile)'] }, numeric: [], polarity: [], functional: [], visual: [], errors: [] };
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('console', (m) => m.type() === 'error' && R.errors.push(`console: ${m.text()}`));
page.on('pageerror', (e) => R.errors.push(`pageerror: ${e}`));
page.on('requestfailed', (r) => R.errors.push(`requestfailed: ${r.url()}`));
page.on('response', (r) => r.status() >= 400 && R.errors.push(`${r.status()} ${r.url()}`));
await page.goto(url);
await page.waitForTimeout(400);

let pass = 0, fail = 0;
const fn = (name, c, detail = '') => { (c ? pass++ : fail++); R.functional.push({ name, pass: !!c, detail }); console.log(c ? 'PASS' : 'FAIL', name, detail); };
const vis = (name, c, detail = '') => { (c ? pass++ : fail++); R.visual.push({ name, pass: !!c, detail }); console.log(c ? 'PASS' : 'FAIL', '[visual]', name, detail); };
const txt = (s) => page.locator(s).evaluate((e) => e.textContent.trim().replace(/\s+/g, ' '));
const setSlider = (id, v) => page.locator('#' + id).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));
const ds = () => page.locator('#schematic').evaluate((e) => ({ ...e.dataset }));
const num = (s) => (s.includes('∞') ? Infinity : /^[≈]/.test(s) ? 0 : parseFloat(s.replace(/\u2212/g, '-').replace(/[^\d.+\-eE]/g, '')));
const sci = (s) => { const m = s.replace(/\u2212/g, '-').match(/(-?[\d.]+)\s*×\s*10\s*(-?\d+)/); return m ? parseFloat(m[1]) * 10 ** parseInt(m[2], 10) : NaN; };
const fits = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);
const shot = async (name, opts = {}) => { if (shotDir) await page.screenshot({ path: `${shotDir}/${name}.png`, ...opts }); };
const goFree = async () => { await page.click('#mode-free'); };
const setNegB = (v) => page.locator('#negb').evaluate((e, v) => { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);

// ---------- 1. numerical regression through the displayed page ----------
async function observe() {
  const ratioTxt = await txt('#ratio-v');
  const d = await ds();
  return {
    vh: num(await txt('#vh-v')),
    ratio: ratioTxt.includes('∞') ? Infinity : parseFloat(ratioTxt.replace(/.*=\s*/, '')),
    top: d.contactTop, bot: d.contactBottom,
    topSym: await txt('#badge-top text'), botSym: await txt('#badge-bot text'),
  };
}
const cases = [
  { id: 'dark, B=+0.60', r: 0, B: 0.6, vh: 54.27, ratio: Infinity, top: 'lo', bot: 'hi' },
  { id: 'dark, B=+0.30', r: 0, B: 0.3, vh: 27.14, ratio: Infinity, top: 'lo', bot: 'hi' },
  { id: 'r=2 %, B=+0.30', r: 2, B: 0.3, vh: 12.27, ratio: 51, top: 'lo', bot: 'hi' },
  { id: 'r=2 %, B=+0.60', r: 2, B: 0.6, vh: 24.55, ratio: 51, top: 'lo', bot: 'hi' },
  { id: 'analytic crossing, B=+0.60', cross: true, B: 0.6, vh: 0, ratio: 22.85, top: 'eq', bot: 'eq' },
  { id: 'r=10 %, B=+0.60', r: 10, B: 0.6, vh: -25.83, ratio: 11, top: 'hi', bot: 'lo' },
  { id: 'r=10 %, B=0', r: 10, B: 0, vh: 0, ratio: 11, top: 'eq', bot: 'eq' },
  { id: 'r=10 %, B=−0.60', r: 10, B: 0.6, negB: true, vh: 25.83, ratio: 11, top: 'lo', bot: 'hi' },
  { id: 'r=20 %, B=+0.60', r: 20, B: 0.6, vh: -39.35, ratio: 6, top: 'hi', bot: 'lo' },
];
await goFree();
for (const c of cases) {
  await setNegB(!!c.negB);
  await setSlider('b', c.B);
  if (c.cross) await page.click('#btn-reversal'); else await setSlider('r', c.r);
  const o = await observe();
  const dv = Math.abs(o.vh - c.vh);
  const dr = o.ratio === c.ratio ? 0 : Math.abs(o.ratio - c.ratio);
  const okV = dv <= 0.0051;
  const okR = dr <= 0.051;
  const okP = o.top === c.top && o.bot === c.bot;
  R.numeric.push({ id: c.id, quantity: 'V_H [mV]', expected: c.vh, observed: o.vh, diff: dv, pass: okV });
  R.numeric.push({ id: c.id, quantity: 'p/n', expected: c.ratio, observed: o.ratio, diff: dr, pass: okR });
  R.polarity.push({ id: c.id, expectedTop: c.top, observedTop: o.top, expectedBottom: c.bot, observedBottom: o.bot, symbols: `${o.topSym} / ${o.botSym}`, pass: okP });
  fn(`displayed ${c.id}: V_H=${o.vh}, p/n=${o.ratio}, contacts +y:${o.top} −y:${o.bot}`, okV && okR && okP);
}
await setNegB(false);
await page.click('#mode-research');

const numRow = (id, quantity, expected, observed, tol) => { const d = Math.abs(observed - expected); R.numeric.push({ id, quantity, expected, observed, diff: d, pass: d <= tol }); fn(`${id}: ${quantity} = ${observed}`, d <= tol); };
await page.click('#btn-reset');
await page.click('#tg-values');
await page.click('#btn-reversal');
numRow('analytic crossing', 'r* [%] (displayed)', 4.576017422077, parseFloat((await txt('#r-out')).replace('%', '')), 0.0005);
await page.locator('button.info[data-info="gen"]').click();
const texAttr = await page.locator('#popover .tex').evaluateAll((els) => els.map((e) => e.dataset.tex));
const rstarTex = texAttr.find((t) => /^r\^\{\*\}=\d/.test(t)) ?? '';
numRow('analytic crossing', 'r* [%] (popover, 6 decimals)', 4.576017422077, parseFloat(rstarTex.replace('r^{*}=', '')), 0.0000006);
await page.keyboard.press('Escape');
await setSlider('r', 10);
const rh10 = sci(await txt('#rh-v'));
numRow('r=10 %', 'R_H [cm³/C]', -6458.349, rh10, 0.6);
numRow('r=10 %', 'σ [S/cm]', 0.03814718, sci(await txt('#sg-v')), 6e-6);
await setSlider('b', 0);
fn('r=10 %, B=0: R_H unchanged', sci(await txt('#rh-v')) === rh10, `${await txt('#rh-v')}`);
await setSlider('b', 0.6);
await goFree(); await page.click('#btn-reset'); await setSlider('r', 10); await setNegB(true);
fn('r=10 %, B=−0.6 T: R_H unchanged', sci(await txt('#rh-v')) === rh10, `${await txt('#rh-v')}`);
await setNegB(false); await page.click('#mode-research');
await setSlider('r', 0);
numRow('dark', 'σ [S/cm]', 0.02417364, sci(await txt('#sg-v')), 6e-6);
await setSlider('r', 20);
numRow('r=20 %', 'σ [S/cm]', 0.05212073, sci(await txt('#sg-v')), 6e-6);
numRow('r=20 %', 'G [cm⁻³ s⁻¹]', 6.1333e20, sci(await txt('#g-v')), 0.0006e20);
const d0 = await ds();
numRow('reference', 'μn/μp (drift-speed ratio)', 4.78049, +d0.speedElectron / +d0.speedHole, 0.001);
await page.click('#tg-values');
await page.click('#btn-reset');

// ---------- 2. functional checks ----------
fn('Reset restores defaults', (await txt('#vh-v')) === '+54.27' && (await txt('#b-out')) === '0.60 T' && (await txt('#r-out')) === '0.0 %');
await page.click('#btn-reversal');
const vhz = await txt('#vh-v');
fn('Go to reversal reaches r* with V_H = 0', (await txt('#r-out')) === '4.576 %' && (vhz === '≈ 0' || vhz === '0'), vhz);
fn('At the crossing the status distinguishes R_H = 0 from B = 0 / I = 0', (await page.locator('#hero-status').getAttribute('data-kind')) === 'crossing' && (await txt('#meter-sub')).includes('crossing'));
await setSlider('b', 0);
fn('B = 0: status is zero-B, not a crossing claim', (await page.locator('#hero-status').getAttribute('data-kind')) === 'zero-B' && !(await txt('#meter-sub')).includes('crossing'));
await page.click('#btn-reset');
await page.click('#view-rh');
fn('R_H view switches the graph', (await txt('#main-title')).includes('Hall coefficient') && (await txt('#plot-main')).includes('cm3/C'));
await page.click('#view-vh');
fn('V_H view restored', (await txt('#main-title')).includes('Hall voltage'));
await page.locator('#r').focus();
for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
fn('Keyboard moves the injection slider', (await txt('#r-out')) === '0.5 %');
await page.locator('#b').focus();
await page.keyboard.press('ArrowLeft');
fn('Keyboard moves the B slider', (await txt('#b-out')) === '0.59 T');
await page.click('#btn-reset');

fn('Additional graphs are collapsed by default', (await page.locator('#tg-graphs').getAttribute('aria-expanded')) === 'false' && !(await page.locator('#extra-graphs').isVisible()));
const mainH0 = (await page.locator('#plot-main').boundingBox()).height;
await page.click('#tg-graphs');
await page.waitForTimeout(200);
const xBefore = await page.locator('#plot-np circle').first().getAttribute('cx');
await setSlider('r', 15);
await page.waitForTimeout(100);
const xAfter = await page.locator('#plot-np circle').first().getAttribute('cx');
fn('Additional graphs expand, contain curves/markers and update dynamically', (await page.locator('#extra-graphs').isVisible()) && (await page.locator('#plot-np path.curve').count()) === 2 && (await page.locator('#plot-sg path.curve').count()) === 1 && (await page.locator('#plot-num rect').count()) >= 4 && xBefore !== xAfter);
vis('Collapsed additional graphs leave more space for the main graph', (await page.locator('#plot-main').boundingBox()).height < mainH0, `collapsed height ${Math.round(mainH0)}px`);
await shot('normal-extra-graphs-1366x768');
await page.click('#tg-graphs');
fn('Additional graphs collapse again', !(await page.locator('#extra-graphs').isVisible()) && Math.abs((await page.locator('#plot-main').boundingBox()).height - mainH0) < 2);
await page.click('#btn-reset');

// information popovers (every visible ⓘ button, with both secondary panels open)
await page.click('#tg-graphs'); await page.click('#tg-values');
const allInfo = await page.locator('button.info:visible').evaluateAll((bs) => bs.map((b) => ({ key: b.dataset.info, label: b.getAttribute('aria-label') })));
let popOk = 0;
const popProblems = [];
const vp = page.viewportSize();
for (let i = 0; i < allInfo.length; i++) {
  const btn = page.locator('button.info:visible').nth(i);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(60);
  const st = await page.evaluate(() => { const p = document.getElementById('popover'); const r = p.getBoundingClientRect(); return { hidden: p.hidden, l: r.left, t: r.top, r: r.right, b: r.bottom, title: p.querySelector('.pop-title').textContent, errs: p.querySelectorAll('.katex-error').length, katex: p.querySelectorAll('.katex').length }; });
  const inside = !st.hidden && st.l >= 0 && st.t >= 0 && st.r <= vp.width && st.b <= vp.height;
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => document.getElementById('popover').hidden);
  const named = !!allInfo[i].label && allInfo[i].label.length > 12;
  if (inside && closed && named && st.errs === 0 && st.title && st.katex > 0) popOk++; else popProblems.push(`${allInfo[i].key}: ${JSON.stringify(st)} closed=${closed}`);
}
fn(`All ${allInfo.length} information popovers open, stay inside the viewport, render math without errors, have accessible names and close with Escape`, popOk === allInfo.length, popProblems.join(' | '));
await page.locator('button.info[data-info="vh"]').hover();
await page.waitForTimeout(120);
fn('Popover opens on hover', !(await page.evaluate(() => document.getElementById('popover').hidden)));
await page.mouse.move(5, 400); await page.waitForTimeout(450);
fn('Hover popover closes when the pointer leaves', await page.evaluate(() => document.getElementById('popover').hidden));
await page.locator('button.info[data-info="rh"]').focus();
await page.keyboard.press('Enter');
fn('Popover opens with the keyboard (Enter)', !(await page.evaluate(() => document.getElementById('popover').hidden)) && (await page.locator('button.info[data-info="rh"]').getAttribute('aria-expanded')) === 'true');
await page.keyboard.press('Escape');
fn('Escape closes it and returns focus to the button', (await page.evaluate(() => document.getElementById('popover').hidden)) && (await page.evaluate(() => document.activeElement?.dataset?.info)) === 'rh');
await page.locator('button.info[data-info="sigma"]').click();
await page.mouse.click(700, 330);
fn('Outside click closes the popover', await page.evaluate(() => document.getElementById('popover').hidden));
await page.click('#tg-graphs'); await page.click('#tg-values');

await page.click('#btn-physics');
const mathInfo = await page.evaluate(() => ({ katex: document.querySelectorAll('#physics .katex').length, errors: document.querySelectorAll('#physics .katex-error').length, fonts: document.fonts.check('16px KaTeX_Main') }));
fn('KaTeX renders the equations from the locally hosted copy (Physics & sources)', mathInfo.katex >= 12 && mathInfo.errors === 0 && mathInfo.fonts, JSON.stringify(mathInfo));
await page.keyboard.press('Escape');
fn('Physics dialog closes', !(await page.locator('#physics').isVisible()));

await goFree();
fn('Free mode shows the advanced-parameters section; opening it reveals the sliders', (await page.locator('#advanced').isVisible()) && !(await page.locator('#mun').isVisible()) && (await page.locator('#advanced summary').click(), await page.locator('#mun').isVisible()));
await page.locator('#advanced summary').click();
await setSlider('r', 10);
await setSlider('cur', 0);
const dI = await ds();
fn('I = 0: drift, forces and Hall voltage stop', +dI.speedHole === 0 && +dI.speedElectron === 0 && +dI.forceElectron === 0 && (await txt('#vh-v')) === '0' && (await page.evaluate(() => getComputedStyle(document.getElementById('ve-arrow')).display)) === 'none');
fn('I = 0: contacts show equal potential, with no R_H = 0 claim', dI.contactTop === 'eq' && dI.contactBottom === 'eq' && dI.contactState === 'zero-I' && !(await txt('#meter-sub')).includes('R_H = 0'));
await setSlider('cur', 1);
await setSlider('mun', 1000);
fn('Free mode edits mobilities: reversal stays reachable', (await page.evaluate(() => document.getElementById('btn-reversal').disabled)) === false);
await page.click('#btn-reset');
await page.click('#mode-research');
fn('Research mode keeps its own parameters', (await txt('#r-out')) === '0.0 %');

await page.click('#btn-present');
fn('Presentation mode hides advanced/reference controls and info buttons', !(await page.locator('#btn-physics').isVisible()) && (await page.locator('button.info:visible').count()) === 0 && !(await page.locator('#tg-values').isVisible()));
fn('Presentation: both sliders visible and working', (await page.locator('#r').isVisible()) && (await page.locator('#b').isVisible()));
await setSlider('r', 10);
fn('Presentation: slider changes the key result', (await txt('#vh-v')) === '−25.83' && (await txt('#hero-status')).includes('STILL the majority'));
fn('Presentation: extra graphs collapsed by default', !(await page.locator('#extra-graphs').isVisible()));
fn('Presentation: calculated-not-measured identification visible', (await txt('#mode-badge')).includes('calculated, not measured') && (await page.locator('.tag.calc').isVisible()));
await page.click('#tg-graphs');
fn('Presentation: extra graphs can still be opened', await page.locator('#extra-graphs').isVisible());
await page.click('#tg-graphs');
await page.click('#btn-present');
fn('Presentation mode exits', (await page.locator('#btn-physics').isVisible()) && !(await page.locator('#advanced').isVisible()));
await page.click('#btn-reset');

// ---------- 3. visual / geometry checks ----------
const sweep = async (view, Bs, negB) => page.evaluate(async ({ view, Bs, negB }) => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const vb = document.getElementById('view-' + view.toLowerCase());
  if (vb.getAttribute('aria-pressed') !== 'true') vb.click();
  const neg = document.getElementById('negb');
  if (neg.checked !== negB) { neg.checked = negB; neg.dispatchEvent(new Event('change', { bubbles: true })); }
  const problems = [];
  let n = 0;
  for (const B of Bs) {
    set('b', B);
    for (let r = 0; r <= 20.0001; r += 0.5) {
      set('r', r.toFixed(1));
      n++;
      const svg = document.getElementById('plot-main');
      const bg = svg.querySelector('.mk-bg');
      const frame = svg.querySelector('.frame').getBoundingClientRect();
      const lr = bg.getBoundingClientRect();
      const tag = `${view} B=${B}${negB ? '(neg)' : ''} r=${r}`;
      if (lr.left < frame.left - 0.5 || lr.right > frame.right + 0.5 || lr.top < frame.top - 0.5 || lr.bottom > frame.bottom + 0.5) problems.push(`${tag}: label outside graph`);
      const path = svg.querySelector('path.curve');
      const L = path.getTotalLength();
      const ctm = svg.getScreenCTM();
      for (let s = 0; s <= L; s += 2) {
        const pt = path.getPointAtLength(s);
        const x = pt.x * ctm.a + ctm.e;
        const y = pt.y * ctm.d + ctm.f;
        if (x > lr.left - 2 && x < lr.right + 2 && y > lr.top - 2 && y < lr.bottom + 2) { problems.push(`${tag}: curve crosses label`); break; }
      }
      for (const t of svg.querySelectorAll('text')) {
        if (t.classList.contains('mk-txt')) continue;
        const b = t.getBoundingClientRect();
        if (b.width === 0) continue;
        if (b.left < lr.right && b.right > lr.left && b.top < lr.bottom && b.bottom > lr.top) { problems.push(`${tag}: label overlaps text "${t.textContent.slice(0, 20)}"`); break; }
      }
      const ml = svg.querySelector('.marker').getBoundingClientRect();
      if (ml.left < lr.right && ml.right > lr.left && ml.top < lr.bottom && ml.bottom > lr.top) problems.push(`${tag}: label covers marker`);
      if (+svg.dataset.labelHits !== 0) problems.push(`${tag}: placement reported collisions`);
    }
  }
  return { n, problems };
}, { view, Bs, negB });
const bs = [0, 0.1, 0.3, 0.45, 0.6];
for (const view of ['VH', 'RH']) {
  const res = await sweep(view, bs, false);
  vis(`Marker annotation never touched by the curve or other text, ${view} view (${res.n} states: r=0…20 % step 0.5, B=${bs.join(', ')} T)`, res.problems.length === 0, res.problems.slice(0, 4).join(' | '));
}
await goFree();
const resNeg = await sweep('VH', [0.3, 0.6], true);
vis(`Marker annotation, reversed B, V_H view (${resNeg.n} states)`, resNeg.problems.length === 0, resNeg.problems.slice(0, 4).join(' | '));
await setNegB(false);
await page.click('#mode-research');
await page.click('#view-vh');
await page.click('#btn-reset');

for (const r of [0, 4.6, 10, 20]) {
  await setSlider('r', r);
  const o = await page.evaluate(() => {
    const svg = document.getElementById('plot-main');
    const ts = [...svg.querySelectorAll('text')].filter((t) => t.getBoundingClientRect().width > 0);
    const bad = [];
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i].getBoundingClientRect(), b = ts[j].getBoundingClientRect();
      if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) bad.push(`${ts[i].textContent.slice(0, 18)} × ${ts[j].textContent.slice(0, 18)}`);
    }
    return bad;
  });
  vis(`No text overlaps other text in the main graph (r=${r} %)`, o.length === 0, o.join(' | '));
}
await page.click('#btn-reset');

for (const [w, h] of [[1920, 1080], [1366, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(250);
  vis(`Normal mode fits ${w}x${h} without scrolling or horizontal overflow`, await fits());
  const boxes = await page.evaluate(() => ['schematic', 'plot-main'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, Math.round(r.width), Math.round(r.height)]; }));
  vis(`Schematic and main graph have usable size at ${w}x${h}`, boxes[0][1] >= 360 && boxes[0][2] >= 200 && boxes[1][1] >= 560 && boxes[1][2] >= 220, JSON.stringify(boxes));
  await page.click('#btn-present');
  await page.waitForTimeout(250);
  vis(`Presentation mode fits ${w}x${h} without scrolling`, await fits());
  const vp2 = await page.evaluate(() => ['r', 'b', 'vh-v', 'maj-v', 'ratio-v', 'hero-status', 'schematic', 'plot-main', 'badge-top', 'badge-bot', 'mode-badge'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, r.width > 0 && r.height > 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.left >= 0 && r.top >= 0]; }));
  vis(`Presentation (${w}x${h}): sliders, V_H, majority, ratio, status, schematic, polarity badges, graph and calculated-badge all inside the viewport`, vp2.every(([, ok]) => ok), JSON.stringify(vp2.filter(([, ok]) => !ok)));
  await page.click('#btn-present');
}
await page.setViewportSize({ width: 1366, height: 768 });
const clipped = await page.evaluate(() => [...document.querySelectorAll('.p-card, .p-status, .controls, .badge, button')].filter((e) => e.offsetParent && (e.scrollWidth > e.clientWidth + 2)).map((e) => e.id || e.className));
vis('No clipped text in cards, buttons and badges (scrollWidth ≤ clientWidth)', clipped.length === 0, clipped.join(','));

// ---------- 4. screenshots ----------
async function prep(r, B, opts = {}) {
  await page.click('#mode-research');
  await page.click('#btn-reset');
  if (opts.free) { await goFree(); await page.click('#btn-reset'); await setNegB(!!opts.negB); }
  await setSlider('b', B);
  if (opts.cross) await page.click('#btn-reversal'); else await setSlider('r', r);
  await page.waitForTimeout(500);
}
async function presShot(name, r, B, opts) {
  await prep(r, B, opts);
  await page.click('#btn-present');
  await page.waitForTimeout(700);
  await shot(name);
  await page.click('#btn-present');
}
if (shotDir) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(300);
  await prep(0, 0.6); await shot('normal-dark-1920x1080');
  await prep(10, 0.6); await shot('normal-r10-1920x1080');
  const clipBox = await page.evaluate(() => { const m = document.querySelector('#plot-main .marker').getBoundingClientRect(); return { x: Math.max(0, m.x - 260), y: Math.max(0, m.y - 120), width: 420, height: 220 }; });
  await shot('graph-marker-annotation-closeup', { clip: clipBox });
  await page.click('#tg-graphs'); await page.click('#tg-values'); await page.waitForTimeout(400); await shot('normal-extra-graphs-and-values-1920x1080');
  await page.click('#tg-graphs'); await page.click('#tg-values');
  await page.locator('button.info[data-info="gen"]').click(); await page.waitForTimeout(200); await shot('popover-open-1920x1080'); await page.keyboard.press('Escape');
  await presShot('presentation-dark-1920x1080', 0, 0.6);
  await presShot('presentation-analytic-crossing-1920x1080', 0, 0.6, { cross: true });
  await presShot('presentation-r10-positiveB-1920x1080', 10, 0.6);
  await presShot('presentation-r10-reversedB-1920x1080', 10, 0.6, { free: true, negB: true });
  await presShot('presentation-r10-B0-1920x1080', 10, 0);
  await page.setViewportSize({ width: 1366, height: 768 }); await page.waitForTimeout(300);
  await presShot('presentation-r10-1366x768', 10, 0.6);
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(url); await mobile.waitForTimeout(500);
  vis('Mobile 390x844: no horizontal overflow', await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.screenshot({ path: `${shotDir}/mobile-390x844.png`, fullPage: true });
  await mobile.close();
}

fn('No console errors, no failed or missing requests', R.errors.length === 0, R.errors.join(' | '));
console.log(`passed ${pass}, failed ${fail}`);
if (process.env.RESULTS_JSON) writeFileSync(process.env.RESULTS_JSON, JSON.stringify({ ...R, pass, fail }, null, 2));
await browser.close();
process.exit(fail ? 1 : 0);
