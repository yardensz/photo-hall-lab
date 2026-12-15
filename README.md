# Photo-Hall Laboratory

An interactive, English-language teaching site for an introductory semiconductor-devices course.

**Question:** *How can illuminating p-type silicon reverse the Hall voltage sign while holes remain the majority carriers?*

The page connects course physics (optical generation, recombination, mobility, drift, conductivity) to an extension beyond the course: the two-carrier Hall effect in a magnetic field.

**Live site:** https://yardensz.github.io/photo-hall-lab/ (GitHub Pages, `main` branch, root)

> Everything the page shows is a **calculated model result**, not a measurement. No experimental data are included (see [data/README.md](data/README.md)).

## Run locally

No build step and no dependencies. ES modules require an HTTP server (not `file://`):

```
python -m http.server 8000      # then open http://localhost:8000/
```

## Tests

Requires Node.js 20+ (built-in test runner, no packages):

```
node --test tests/
```

`tests/physics.test.mjs` checks the mandatory acceptance table (n0 = 0, p0 = 4.6e14 cm⁻³, μn = 1568, μp = 328 cm²/(V·s), I = 1 mA, B = 0.6 T, t = 150 µm; rel. tol. 1e-5, crossing |V_H| < 1e-7 mV), the analytic threshold r* = 0.04576017422077038, sign changes, B = 0 / I = 0, B and thickness scaling, B polarity, equal-mobility no-reversal, drift-speed ratio (μn/μp = 4.78) and zero drift at I = 0, invalid inputs, unit conversions, reset and finiteness over the permitted ranges. The expected values are independent model calculations, not experimental points.

Browser checks (`tools/browser-check.mjs`, 58 assertions) drive the real page with Playwright and Chrome. They are not required to run the site; install `playwright-core` outside the repo, serve the repo root, then:

```
PLAYWRIGHT_CORE=file:///path/to/node_modules/playwright-core/index.mjs node tools/browser-check.mjs http://127.0.0.1:8000/
```

Results are summarized in [TEST_REPORT.md](TEST_REPORT.md).

## Source-code submission file

```
node tools/make-submission.mjs
```

writes `submission/photo-hall-lab_source_code.txt` (index.html, styles.css, physics.mjs, app.mjs, tests, tool script; filenames marked). Regenerate it after any source change.

## Files

| File | Purpose |
|---|---|
| `physics.mjs` | Pure model (no DOM): carriers, σ, R_H, V_H, μ_H, reversal threshold, weak-field checks, unit conversions |
| `app.mjs` | UI, SVG plots, schematic, animation, modes |
| `index.html`, `styles.css` | Page and styling (relative paths; works under a GitHub Pages subpath) |
| `tests/physics.test.mjs` | Numerical acceptance and unit tests |
| `tools/browser-check.mjs` | Optional Playwright browser acceptance checks |
| `tools/make-submission.mjs` | Generates the single-text-file source submission |
| `data/README.md` | Data provenance and status of experimental comparison |
| `PROJECT_SPEC.md` | Authoritative specification |

## Model

Nondegenerate, uniform, isothermal, low-field, weak-B two-carrier drift model; Hall factors = 1; constant mobilities; no parasitic conduction; spatially averaged generation with a single effective lifetime, steady state Δ = G·τ; n = n₀ + Δ, p = p₀ + Δ.

- σ = q (n μn + p μp)
- R_H = (p μp² − n μn²) / (q (p μp + n μn)²)
- V_H = R_H · I · B / t, with V_H = V(−y) − V(+y) (positive for holes at +I, +B)
- Reversal when p μp² = n μn²: Δ* = (p0 μp² − n0 μn²)/(μn² − μp²); r* = μp²/(μn² − μp²) for n0 = 0

Literature values (Musiienko et al., *Nat. Commun.* 15, 2024, doi:10.1038/s41467-023-44418-1): p0 = 4.6×10¹⁴ cm⁻³, μn = 1568, μp = 328 cm²/(V·s), t = 150 µm, B = 0.6 T AC amplitude. **Assumed, illustrative** (not from the paper): τ = 0.15 µs, I = 1 mA, n0 = 0.

## Modes

- **Research-informed simulation** (default): literature material parameters locked; two sliders (relative injection r = Δ/p₀, 0–20 %; B, 0–0.6 T). Not an experimental replay.
- **Free simulation**: p0 (log), τ, I (0–2 mA), thickness, μn, μp (hypothetical) and B polarity. r is the independent illumination variable and stays fixed when τ or p0 change; G = Δ/τ is recomputed. B is limited to the weak-field condition max(μ)·B ≤ 0.1.
- **Presentation mode**: hides reference/advanced text and shows a key-result panel (Hall voltage with sign and dark reference, majority carrier, p : n ratio, and a status banner such as "V_H NEGATIVE — holes are STILL the majority"). Both sliders, the graphs and σ, p, n stay active.

Schematic (qualitative): drift speeds ∝ mobility (electrons ≈ 4.78× faster than holes at the reference values, opposite directions; slowed for display; none at I = 0); photons create electron–hole pairs (amber rings) that recombine; magnetic-force arrows scale with μ·|B| and flip with B polarity; field symbols brighten with |B|. The V_H readout is the signed voltage V(−y) − V(+y); R_H is shown separately and does not change with B polarity.

The "Go to reversal" button sets r to the exact analytic r* (slider thumb is rounded to the 0.1 % step; the readout shows the exact value).

## Limitations

- Teaching model only: not TCAD, not a reconstruction of the paper's AC/van der Pauw apparatus; no traps, surfaces, contacts or nonuniform absorption; free excess n and p are equal.
- Constant τ is an assumption; the paper reports injection-dependent lifetimes. The calculated G* is not a measured threshold.
- Optical power is not modelled (no W/m², lux or suns); the slider sets excess carrier density.
- Weak-field limit 0.1 is a conservative teaching range, not an exact error bound.
- Carrier dots in the schematic are a qualitative ensemble, not trajectories or counts; drift speeds ∝ μ assume a common field and are slowed for display.
- The figshare datasets cited by the paper are summary tables without Fig. 2 R_H(G) points and without a stated license; no comparison toggle is provided. The p-Si summary mobilities there (1560 / 250) differ from the specified 1568 / 328; the specified values are used (see [data/README.md](data/README.md)).
- The required ≤ 25 s narrated video is recorded and submitted separately by the student.

## Sources

- Musiienko et al., *Nat. Commun.* 15 (2024), https://doi.org/10.1038/s41467-023-44418-1
- Gunawan et al., *Nature* 575, 151–155 (2019), https://doi.org/10.1038/s41586-019-1632-2

No third-party code or libraries are used.
