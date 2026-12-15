# Test report

Tests were executed on 2026-12-15 (Windows, Node.js 26, Google Chrome via playwright-core, Python `http.server`). The browser test scripts used a temporary Playwright installation outside this repository; the checks are listed below so they can be repeated manually.

## Numerical tests — `node --test tests/`

22 tests, **22 passed, 0 failed.** They cover the mandatory acceptance table (r = 0, 0.02, r*, 0.10, 0.20), r* = 0.04576017422077038, p/n at r* = 22.853063652587743, Δ* = 2.1049680141554e13 cm⁻³, G* ≈ 1.403312e20 cm⁻³s⁻¹ (τ = 0.15 µs), p/n = 11 at r = 10 %, equal Δ in n and p, constant p − n, σ > 0 and strictly increasing, sign change on both sides of r*, B = 0 / I = 0 giving V_H = 0 with unchanged R_H, V_H ∝ B and I and ∝ 1/t, B-polarity (V_H flips, R_H does not), no reversal for μn = μp and μn < μp, nonzero-n0 threshold, weak-field parameter (0.09408) and clamping, unit conversions, exact time-domain step, invalid inputs, reset, and finiteness of all outputs over a 8748-point grid (3⁷·4) of permitted parameters including darkness. Values are model calculations, not measurements.

## Browser tests (local static server, under a `/photo-hall-lab/` subpath, and the deployed site)

33 checks, **33 passed, 0 failed** on the root server, the subpath server and the deployed GitHub Pages site (https://yardensz.github.io/photo-hall-lab/, fetched anonymously: HTTP 200 for index.html, styles.css, physics.mjs, app.mjs); 0 console errors, 0 failed/404 requests.

- Defaults: V_H = +54.27 mV, r = 0, B = 0.60 T.
- Suggested demo sequence: B = 0.3 T dark → +27.14 mV; r = 2 % → +12.27 mV (n = 9.2×10¹², p = 4.692×10¹⁴); B = 0.6 T → +24.55 mV (voltage doubles); r = 10 % → −25.83 mV, holes still majority, p/n = 11.0.
- "Go to reversal" → r = 4.576 %, V_H reads 0; plotted marker coincides exactly with the zero line and the threshold line.
- Reset restores exact defaults; B = 0 gives V_H = 0 while R_H is still shown; R_H graph view works.
- Keyboard: arrow keys change both sliders.
- Presentation mode hides reference/advanced text, sliders remain functional, no page scroll at 1366×768; Physics & sources dialog opens and closes.
- Free mode: advanced controls appear; μn = 1000 gives r* = 12.055 % (matches μp²/(μn² − μp²)); μn < μp disables "Go to reversal" with an explanation; reversing B flips V_H (+25.83) but not R_H (−6.458×10³); modes keep separate parameters.
- Reduced-motion preference disables carrier animation.
- Layout: no page scroll at 1920×1080 and 1366×768 (research and presentation; free mode scrolls only inside the advanced-controls panel at 1366×768); mobile 390×844 stacks vertically with no horizontal overflow.

Screenshots: [docs/screenshots/](docs/screenshots/).

## Not tested

Safari and Firefox; screen readers (ARIA labels, live region and `aria-valuetext` were added but not exercised with assistive technology); touch devices beyond a 390-px emulated viewport.
