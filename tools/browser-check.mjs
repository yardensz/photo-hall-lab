// Browser acceptance checks. Not part of the site; requires playwright-core and Chrome installed locally:
//   npm install playwright-core   (outside this repo, or globally)
//   python -m http.server 8000    (serve the repo root)
//   PLAYWRIGHT_CORE=file:///path/to/node_modules/playwright-core/index.mjs node tests/browser-check.mjs http://127.0.0.1:8000/
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');
const url = process.argv[2] || 'http://127.0.0.1:8000/';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errs = [];
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
page.on('pageerror', (e) => errs.push(String(e)));
page.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()));
await page.goto(url);
await page.waitForTimeout(300);
let pass = 0, fail = 0;
const ok = (c, msg) => { (c ? pass++ : fail++); console.log(c ? 'PASS' : 'FAIL', msg); };
const txt = (s) => page.locator(s).evaluate((e) => e.textContent.trim().replace(/\s+/g, ' '));
const setSlider = (id, v) => page.locator('#' + id).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));
const ds = () => page.locator('#schematic').evaluate((e) => ({ ...e.dataset }));
const holeX = () => page.locator('#carriers g:not(:has(.photo)) ').first().evaluate((g) => g.getAttribute('transform'));
const fits = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);

// defaults and demo sequence
ok((await txt('#vh-v')) === '+54.27', 'default V_H = +54.27 mV');
await setSlider('b', 0.3);
ok((await txt('#vh-v')) === '+27.14', `B=0.3 dark: ${await txt('#vh-v')}`);
await setSlider('r', 2);
ok((await txt('#vh-v')) === '+12.27', `B=0.3 r=2%: ${await txt('#vh-v')}`);
ok((await txt('#p-v')).startsWith('4.692') && (await txt('#n-v')).startsWith('9.200×10¹²'), 'p = 4.692e14, n = 9.2e12');
await setSlider('b', 0.6);
ok((await txt('#vh-v')) === '+24.55', `B=0.6 r=2%: ${await txt('#vh-v')}`);
await setSlider('r', 10);
ok((await txt('#vh-v')) === '-25.83', `r=10%: ${await txt('#vh-v')}`);
ok((await txt('#maj-v')).includes('Holes') && (await txt('#maj-s')).includes('11.0'), 'holes majority, p/n = 11.0 after reversal');
ok((await txt('#vh-s')).includes('below') && (await txt('#rh-s')).includes('electron-dominated'), 'V_H and R_H sign labels are separate');

// (1) drift speed proportional to mobility
await page.click('#btn-reset');
let d = await ds();
ok(Math.abs(d.speedElectron / d.speedHole - 1568 / 328) < 0.01, `electron/hole drift speed = ${(d.speedElectron / d.speedHole).toFixed(3)} (expected 4.780)`);
ok((await txt('#speed-ratio')) === '4.78', 'caption states 4.78x');
const x1 = await holeX(); await page.waitForTimeout(700); const x2 = await holeX();
ok(x1 !== x2, 'carriers drift when I > 0');
// (2) pair generation
ok((await page.locator('.photo').count()) === 0, 'no photo-generated carriers in the dark');
await setSlider('r', 10);
const ne = await page.locator('.carrier-e.photo').count(), nh = await page.locator('.carrier-h.photo').count();
ok(ne > 0 && ne === nh, `photo-generated electrons (${ne}) and holes (${nh}) appear in pairs`);
const totalH = await page.locator('.carrier-h').count();
ok(totalH > ne, `holes (${totalH}) outnumber electrons (${ne})`);
ok((await page.locator('#schematic .flash').count()) === ne, 'generation flash per pair');
ok((await txt('.caption')).includes('not counts or trajectories'), 'caption says particle numbers are illustrative');
// (3) generation axis
await page.click('#btn-reset');
const axis = await page.locator('#plot-main').evaluate((s) => s.textContent);
ok(axis.includes('×10²⁰ cm⁻³ s⁻¹') && axis.includes('Generation rate'), 'G axis shows ×10²⁰ cm⁻³ s⁻¹');
// (4) magnetic force responds to |B|, zero B, polarity
d = await ds();
const f06 = +d.forceElectron;
await setSlider('b', 0.3);
d = await ds();
ok(Math.abs(+d.forceElectron - f06 / 2) < 0.05 && +d.forceHole > 0, `force arrows scale with B (${f06} -> ${d.forceElectron})`);
await setSlider('b', 0);
d = await ds();
ok(+d.forceElectron === 0 && +d.forceHole === 0 && (await page.locator('#fe-arrow').evaluate((e) => e.style.display)) === 'none', 'B = 0: no force arrows');
ok((await txt('#vh-v')) === '0' && (await txt('#edge-lbl')).includes('B = 0') && (await page.locator('#edge-charge g').count()) === 0, 'B = 0: V_H = 0, no edge charge');
ok((await txt('#rh-v')).includes('1.357'), 'R_H still shown at B = 0');
await page.click('#btn-reset');
await page.click('#mode-free');
await setSlider('r', 10);
const dPos = await page.locator('#fe-arrow').getAttribute('d');
await page.locator('#negb').check();
const dNeg = await page.locator('#fe-arrow').getAttribute('d');
const endY = (s) => +s.split('V')[1];
ok(endY(dPos) > 150 && endY(dNeg) < 150, 'force arrow flips direction with B polarity');
ok((await txt('#vh-v')) === '+25.83' && (await txt('#rh-v')).startsWith('-6.458'), `reversed B: V_H ${await txt('#vh-v')} positive, R_H ${await txt('#rh-v')} still negative`);
ok((await txt('#vh-s')).includes('B reversed') && (await txt('#bt1')).includes('into page'), 'labels flag reversed B');
ok((await txt('#edge-lbl')).includes('+y edge'), 'edge charge moves to +y edge: ' + (await txt('#edge-lbl')));
await page.locator('#negb').uncheck();
// I = 0
await setSlider('cur', 0);
d = await ds();
ok(+d.speedHole === 0 && +d.speedElectron === 0 && +d.forceElectron === 0, 'I = 0: drift and force stop');
ok((await txt('#vh-v')) === '0' && (await txt('#vh-s')).includes('I = 0'), 'I = 0: V_H = 0');
const y1 = await holeX(); await page.waitForTimeout(500); const y2 = await holeX();
ok(y1 === y2, 'I = 0: base carriers do not move');
await setSlider('cur', 1);
// free-mode checks
await setSlider('mun', 1000);
ok((await txt('#reversal-note')).includes('r* = 12.0'), 'muN = 1000: r* = 12.055 %');
d = await ds();
ok(Math.abs(d.speedElectron / d.speedHole - 1000 / 328) < 0.01, 'drift ratio follows edited mobilities');
await setSlider('mun', 400); await setSlider('mup', 600);
ok((await txt('#reversal-note')).includes('mu_n < mu_p') && (await page.locator('#btn-reversal').isDisabled()), 'mu_n < mu_p: no reversal');
await page.click('#mode-research');
ok((await txt('#r-out')) === '0.0 %', 'research mode keeps its own parameters');
await page.click('#mode-free'); await page.click('#mode-research');

// keyboard, reversal, reset
await page.locator('#r').focus();
for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
ok((await txt('#r-out')) === '0.5 %', 'keyboard on r slider');
await page.locator('#b').focus();
await page.keyboard.press('ArrowLeft');
ok((await txt('#b-out')) === '0.59 T', 'keyboard on B slider');
await page.click('#btn-reset');
await page.click('#btn-reversal');
const vhz = await txt('#vh-v');
ok((await txt('#r-out')) === '4.576 %' && (vhz === '≈ 0' || vhz === '0'), `go to reversal: ${vhz}`);
const geom = await page.evaluate(() => {
  const svg = document.getElementById('plot-main');
  const circ = svg.querySelector('circle');
  const zero = [...svg.querySelectorAll('line')].find((l) => l.getAttribute('stroke') === '#eaf0ff' && l.getAttribute('stroke-width') === '1.5');
  const vl = [...svg.querySelectorAll('line')].find((l) => l.getAttribute('stroke') === '#ffb938' && l.getAttribute('stroke-dasharray'));
  return { cy: +circ.getAttribute('cy'), zy: +zero.getAttribute('y1'), cx: +circ.getAttribute('cx'), vx: +vl.getAttribute('x1') };
});
ok(Math.abs(geom.cy - geom.zy) < 0.01 && Math.abs(geom.cx - geom.vx) < 0.01, 'marker on zero line and threshold line');
await page.click('#btn-reset');
ok((await txt('#vh-v')) === '+54.27' && (await txt('#b-out')) === '0.60 T' && (await txt('#r-out')) === '0.0 %', 'reset restores defaults');
await page.click('#view-rh');
ok((await txt('#main-title')).includes('R_H'), 'R_H view');
await page.click('#view-vh');

// (5) presentation mode
await page.click('#btn-present');
ok(!(await page.locator('#advanced').isVisible()) && !(await page.locator('#btn-physics').isVisible()) && !(await page.locator('.compare').isVisible()), 'presentation hides reference text');
ok(await page.locator('#hero').isVisible(), 'presentation shows key-result panel');
ok((await txt('#hero-maj')) === 'HOLES' && (await txt('#hero-ratio')) === 'p/n → ∞' && !(await txt('#hero-ratio')).includes('∞ : 0'), 'dark: HOLES, ratio shown as p/n → ∞');
await setSlider('r', 10);
ok((await txt('#hero-vh')) === '-25.83', 'hero V_H -25.83');
ok((await txt('#hero-ratio')) === '11.0 : 1' && (await txt('#hero-maj')) === 'HOLES', 'hero ratio 11.0 : 1, HOLES');
const st = await txt('#hero-status');
ok(st.includes('NEGATIVE') && st.includes('STILL the majority') && (await page.locator('#hero-status').getAttribute('class')).includes('rev'), 'hero: ' + st);
ok((await txt('#hero-dark')).includes('+54.27'), 'hero shows dark reference');
await page.click('#btn-reversal');
const cs = await txt('#hero-status');
ok(cs.includes('R_H = 0') && cs.includes('crossing') && cs.includes('still the majority'), 'hero at analytic crossing claims R_H = 0: ' + cs);
await setSlider('b', 0);
const cs0 = await txt('#hero-status');
ok(cs0.startsWith('B = 0') && !cs0.includes('R_H = 0'), 'B = 0 does not claim an R_H crossing: ' + cs0);
await setSlider('b', 0.6);
await setSlider('r', 2);
await setSlider('b', 0);
ok(!(await txt('#hero-status')).includes('R_H = 0') && (await txt('#rh-v')).includes('6.137'), 'r = 2 %, B = 0: R_H shown nonzero, no crossing claim');
await setSlider('b', 0.6);
await setSlider('r', 10);
ok((await page.locator('#r').isVisible()) && (await page.locator('#b').isVisible()), 'both sliders visible in presentation mode');
await setSlider('b', 0.3);
ok((await txt('#hero-vh')) === '-12.92', 'slider B works in presentation mode');
ok(await fits(), 'presentation fits 1366x768');
await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/presentation-1366x768.png' : 'presentation.png' });
await setSlider('r', 2);
ok((await page.locator('#hero-status').getAttribute('class')).includes('norm') && (await txt('#hero-vh')).startsWith('+'), 'hero before reversal: positive');
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(250);
ok(await fits(), 'presentation fits 1920x1080');
await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/presentation-1920x1080.png' : 'presentation1920.png' });
await page.setViewportSize({ width: 1366, height: 768 });
await page.click('#btn-present');
await page.click('#btn-physics');
ok(await page.locator('#physics').isVisible(), 'physics dialog opens');
await page.keyboard.press('Escape');
ok(await fits(), 'normal mode fits 1366x768');

// reduced motion, large screen
const ctx2 = await browser.newContext({ reducedMotion: 'reduce' });
const p2 = await ctx2.newPage();
await p2.goto(url);
ok(await p2.locator('#anim').isDisabled(), 'reduced motion disables animation');
await page.setViewportSize({ width: 1920, height: 1080 });
await page.waitForTimeout(250);
ok(await fits(), 'normal mode fits 1920x1080');
ok(errs.length === 0, 'no console errors / failed requests ' + JSON.stringify(errs));
console.log(`passed ${pass}, failed ${fail}`);
await browser.close();
process.exit(fail ? 1 : 0);
