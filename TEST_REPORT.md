# Test report

Tests were executed on 2026-12-15 (Windows, Node.js 26, Google Chrome via playwright-core, Python `http.server`) after the second revision (mobility-proportional drift, pair-generation visualization, G-axis fix, B-responsive force arrows, presentation key-result panel).

## Numerical tests — `node --test tests/`

24 tests, **24 passed, 0 failed.** They cover the mandatory acceptance table (r = 0, 0.02, r*, 0.10, 0.20), r* = 0.04576017422077038, p/n at r* = 22.853063652587743, Δ* = 2.1049680141554e13 cm⁻³, G* ≈ 1.403312e20 cm⁻³s⁻¹ (τ = 0.15 µs), p/n = 11 at r = 10 %, equal Δ in n and p, constant p − n, σ > 0 and strictly increasing, sign change on both sides of r*, B = 0 / I = 0 giving V_H = 0 with unchanged R_H, V_H ∝ B and I and ∝ 1/t, B-polarity (V_H flips, R_H does not), no reversal for μn = μp and μn < μp, nonzero-n0 threshold, weak-field parameter (0.09408) and clamping, unit conversions, exact time-domain step, invalid inputs, reset, finiteness over an 8748-point grid including darkness, and (new) the drift-speed ratio μn/μp = 4.780 with zero drift at I = 0, and (third revision) the separation of a true R_H crossing from a small V_H caused by small B or I. Values are model calculations, not measurements.

## Browser tests — `tools/browser-check.mjs`

58 assertions, **58 passed, 0 failed**, on a local server, under a `/photo-hall-lab/` subpath, and on the deployed site (https://yardensz.github.io/photo-hall-lab/, commit 0eca66c, fetched anonymously); 0 console errors, 0 failed/404 requests.

Original checks (unchanged): defaults (+54.27 mV); demo sequence (B = 0.3 T dark +27.14 mV → r = 2 % +12.27 mV → B = 0.6 T +24.55 mV → r = 10 % −25.83 mV, p/n = 11.0); "Go to reversal" (marker on the zero and threshold lines); Reset; B = 0; R_H view; keyboard control of both sliders; free-mode threshold for edited mobilities and no-reversal for μn < μp; separate per-mode parameters; physics dialog; reduced-motion; no page scroll at 1920×1080 and 1366×768.

New checks for this revision:
1. Electron/hole drift speed ratio = 4.780 at the reference (and follows edited mobilities, e.g. 1000/328); carriers visibly move when I > 0; at I = 0 speeds, velocity/force arrows and carrier motion stop and V_H = 0.
2. No photo-generated carriers in the dark; at r = 10 % equal numbers of amber-ringed electrons and holes (pairs) with a generation flash per pair; holes outnumber electrons; caption states the ensemble is illustrative.
3. Main-graph upper axis reads "Generation rate G = Δ/τ (×10²⁰ cm⁻³ s⁻¹)" with ticks 0, 2, 4, 6 (G at r = 20 % is 6.13×10²⁰ cm⁻³s⁻¹).
4. Force arrows scale with |B| (0.6 T → 0.3 T halves their length), disappear at B = 0 (V_H = 0, no edge charge, label "B = 0"), flip direction with B polarity; with reversed B the page shows V_H = +25.83 mV while R_H stays −6.458×10³ cm³/C and the edge-charge label moves to the +y edge; V_H and R_H sub-labels are separate.
5. Presentation mode: key-result panel visible; dark shows "HOLES" and the ratio "p/n → ∞" (not "∞ : 0"); at r = 10 % shows V_H −25.83 mV, "11.0 : 1", dark reference +54.27 mV and the banner "Hall sign reversed by light: V_H NEGATIVE — holes are STILL the majority (p/n = 11.0)"; both sliders remain visible and working; before reversal the banner is the "no reversal yet" state; no page scroll at 1366×768 and 1920×1080.
6. Crossing vs small voltage (third revision): the banner says "Hall-coefficient crossing: R_H = 0 ⇒ V_H = 0" only at the analytic crossing (numerator test, not a V_H threshold); at B = 0 it says "B = 0: no Hall voltage (R_H is still defined and unchanged by B)"; at r = 2 %, B = 0 it makes no crossing claim and R_H still reads 6.137×10³. A unit test also covers B or I → 1e-9 (|V_H| below the 1e-6 mV display tolerance but R_H ≠ 0 → classified `small-voltage`, `atCrossing = false`); that state cannot be reached with the UI sliders (B steps of 0.01 T, I ≥ 0.1 mA), so only the pure classification is tested.

Screenshots: [docs/screenshots/](docs/screenshots/).

## Not tested

Firefox and Safari; screen readers (ARIA labels, live region and `aria-valuetext` are present but were not exercised with assistive technology); real touch devices (only a 390-px emulated viewport was inspected); visual smoothness of the animation was reviewed in screenshots only, not as a video.
