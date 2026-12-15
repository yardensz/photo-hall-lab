# Test report

Latest revision: UI/UX redesign (visual hierarchy, ⓘ popovers, collapsible secondary graphs/values, KaTeX typography, collision-aware graph annotations, contact-polarity indicators, presentation-mode layout). `physics.mjs` is **unchanged** (`git diff` against the previous commit is empty).

## Numerical and unit tests — `node --test tests/`

27 tests, **27 passed, 0 failed.**

- `tests/physics.test.mjs` (24): the mandatory acceptance table (r = 0, 0.02, r*, 0.10, 0.20), r* = 0.04576017422077038, p/n at r*, Δ*, G*, 11:1 at r = 10 %, equal Δ in n and p, constant p − n, σ > 0 and increasing, sign change at r*, B = 0 / I = 0, V_H ∝ B and I and ∝ 1/t, B polarity (V_H flips, R_H does not), no reversal for μn ≤ μp, nonzero-n0 threshold, weak-field parameter and clamping, unit conversions, exact time-domain step, invalid inputs, reset, finiteness over an 8748-point grid, drift-speed ratio 4.780 and zero drift at I = 0, and true R_H crossing vs small V_H from small B or I. Values are model calculations, not measurements.
- `tests/ui.test.mjs` (3): number formatting (real superscripts, true minus sign), math markup for HTML/SVG, and annotation placement: for V_H and R_H views, B ∈ {0, 0.1, 0.3, 0.45, 0.6, −0.6} T and r = 0…20 % in 0.1 % steps (≈ 2400 placements) the label never touches the curve, the threshold/band labels, the marker or the plot border.

## Browser tests — `tools/browser-check.mjs`

69 assertions, **69 passed, 0 failed** on the local server (see the deployed-site run, with full tables and screenshots, in [UI_VERIFICATION_REPORT.md](UI_VERIFICATION_REPORT.md)). They cover:

- The nine reference cases of the brief, read from the **displayed** page: V_H and p/n for r = 0 / 2 % / crossing / 10 % / 20 % at B = +0.60, +0.30, 0 and −0.60 T, plus the contact-polarity badges for each case; r* (displayed 3 decimals and popover 6 decimals), R_H at 10 % (and unchanged for B = 0 and B = −0.6 T), σ in the dark and at 10 % and 20 %, G at 20 %, drift-speed ratio 4.7805.
- Reset, Go to reversal, V_H/R_H graph switching, keyboard control of both sliders, free mode, I = 0 (drift, forces and V_H stop; contacts equal), presentation mode (enter/exit, sliders usable, extras collapsed, calculated-badge visible).
- "Additional graphs" collapsed by default, expand/collapse, dynamic updates; every ⓘ popover (13) opens, stays inside the viewport, renders math without errors, has an accessible name and closes with Escape; hover, keyboard (Enter/Escape with focus return) and outside-click behaviour.
- KaTeX renders locally (fonts loaded, no `.katex-error`); no console errors, no failed or missing requests.
- Geometry: marker annotation swept over r = 0…20 % (step 0.5) at B = 0, 0.1, 0.3, 0.45, 0.6 T for both graph views, and with reversed B — no curve crossing, no text overlap, no marker coverage, always inside the plot; no text overlap in the main graph at four states; no scrolling or horizontal overflow at 1920×1080 and 1366×768 in normal and presentation mode; required elements inside the viewport in presentation mode; no clipped text; mobile 390×844 without horizontal overflow.

## Not tested

Firefox and Safari; screen readers (ARIA labels, live region and `aria-valuetext` are present but were not exercised with assistive technology); real touch devices; animation smoothness as video; the ⓘ glyph on systems without a font containing U+24D8 (falls back to the default symbol font).
