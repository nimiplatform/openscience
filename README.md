# OpenScience (Nimi App Adaptation)

Local-first Scientific Research & Experimental Workbench adapted for Nimi (`managed-web` + `web`, `app_id: io.github.nimiplatform.openscience`).

## Upstream Attribution

- **Upstream repository**: [synthetic-sciences/openscience](https://github.com/synthetic-sciences/openscience)
- **Baseline commit**: `7980b33` (`test(desktop): avoid a secret-scanner false positive in web-policy (#1202)`)
- **License**: Apache License 2.0 (see `LICENSE` and `NOTICE`)

## Architecture & Features

- **Experiments & Hypotheses Registry**: Multi-project research workspace with falsifiable hypotheses, independent/dependent/control variables, lifecycle status (`Planned | Running | Analyzed | Published`), interactive protocol checklists, and observations & findings persisted locally in `localStorage`.
- **Data Table & Statistical Analysis Studio (`src/science/stats.ts`)**: Interactive editable dataset table with RFC-4180 CSV import/export, exact descriptive statistics (Mean, Median, Sample SD, SEM, quartiles), Pearson `r`, `R²`, OLS linear regression (slope, intercept, SE), and Welch's two-sample `t`-test (Welch-Satterthwaite `df`, exact regularized incomplete-beta two-tailed `p`-value, Cohen's `d`).
- **Interactive SVG Scientific Plotter**: Live Scatter + OLS Regression Fit, Grouped Bar Chart with ±SEM/±SD error bars, and Distribution Histogram with `.svg` export.
- **Literature & BibTeX Library (`src/science/bibtex.ts`)**: Reference manager with authentic `.bib` import/export, APA copy, tagging, and experiment linking.
- **On-Demand AI Lab Scientist (`lab_scientist`)**: Non-intrusive Nimi v2 drawer with `<nimi-model-pill slot-id="lab_scientist">` mounted exclusively inside the drawer for **Research Question → Structured Experiment** generation and **Statistical Findings & Methods Review**.
- **Cross-App Integration (`io.github.nimiplatform.openscience.experiments.v1`)**: Read-only `integration.provide` provider exposing `experiments.list` and `experiments.get_summary`.

## Local Development

```bash
pnpm install
pnpm run dev:web-renderer   # http://127.0.0.1:4478
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```
