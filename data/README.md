# Data provenance and status

**No measured data are included in this repository, and the website contains no "Compare with measured data" toggle.**
Every curve and number shown by the website is a *calculated model result*.

## Candidate datasets that were inspected (2026-12-15)

Both datasets were retrieved from the figshare API (`https://api.figshare.com/v2/articles/<id>`) and their spreadsheets were opened for inspection only. They were **not** copied into this repository.

| Dataset | DOI | File | Content actually found |
|---|---|---|---|
| Mobility by CLIMAT (A. Musiienko, 2023) | 10.6084/m9.figshare.24548587.v1 | `Mobility.xlsx` | One summary table: columns `electron, cm2/Vs`, `hole, cm2/Vs`; one row per material. Row `p-Silicon`: electron 1560, hole 250 cm²/(V·s). |
| Lifetime by CLIMAT (A. Musiienko, 2023) | 10.6084/m9.figshare.24548584.v1 | `Lifetime.xlsx` | One summary table: columns `electron, µs`, `hole, µs`; one row per material. Row `p-Silicon`: 0.1 µs for both. |

Findings:

1. Neither file contains the generation-rate-resolved **R_H(G)** or **σ(G)** points of Fig. 2, so they cannot be used for a data-versus-model comparison of the Hall-coefficient reversal.
2. The figshare records list **no license** (`license: null`), so redistribution terms are unknown.
3. The p-silicon summary values (1560 / 250 cm²/(V·s)) differ from the values specified for this project (1568 / 328 cm²/(V·s), taken from the paper's Fig. 2 / Methods per `PROJECT_SPEC.md`). The sample identity and extraction method behind the summary table are not documented in the files. The website keeps the values in `PROJECT_SPEC.md`; this discrepancy is recorded here and should be checked against the paper before drawing quantitative conclusions.
4. Sample identity, measurement conditions and fitting model of the summary rows are not stated in the files.

## What would be needed to activate a comparison

Genuine Fig. 2 data (G, R_H, σ) with documented units, sample identity and license, e.g. from the paper's Source Data. Digitizing the figure is possible only if clearly labeled as digitized with an uncertainty estimate. Until then the page shows "Experimental comparison unavailable" with a link to Fig. 2 of the paper.

## Citation

Musiienko, A. et al. Resolving electron and hole transport properties in semiconductor materials by constant light-induced magneto transport. *Nat. Commun.* **15** (2024). https://doi.org/10.1038/s41467-023-44418-1
