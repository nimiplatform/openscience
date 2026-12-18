# OpenScience

Local-first Scientific Research & Experimental Workbench in your browser—design falsifiable experiments, analyze numeric datasets with exact statistical tests, plot publication-grade SVG figures, and curate BibTeX references with zero account wall.

## What you can do today

- **Manage Experiments & Hypotheses**: Open immediately into three realistic starter projects (*Enzyme Kinetics Michaelis-Menten Assay*, *Perovskite Solar Cell Thermal Stability Sweep*, and *Sleep Restriction Reaction-Time Trial*) or create new studies with structured Hypotheses, Independent/Dependent Variables, Control Conditions, Lifecycle Status (`Planned`, `Running`, `Analyzed`, `Published`), interactive Protocol Checklists, and Observations & Findings notebooks.
- **Analyze Data & Plot Live Figures**: Edit numeric datasets inline or import/export CSV files in the **Data & Statistics** studio. Every cell update instantaneously recomputes Mean, Median, Sample SD, SEM, Pearson `r`, `R²`, Ordinary Least Squares regression (slope and intercept), and Welch's two-sample `t`-statistic, degrees of freedom, Cohen's `d`, and two-tailed `p`-value. Switch the live **SVG Scientific Plotter** between Scatter + Regression Fit, Grouped Bar Chart with ±SEM/±SD Error Bars, and Distribution Histogram, and export figures as `.svg`.
- **Curate Literature & BibTeX References**: Organize cited papers with Title, Authors, Journal, Year, DOI, Abstract, Key Notes, and Tags, link citations directly to experiments, copy formatted APA or BibTeX entries, and import or export authentic `.bib` files.
- **Use Nimi AI on demand**:
  - **AI Lab Scientist & Protocol Designer**: Open the on-demand drawer to turn a plain-language research question or pilot study idea into a structured falsifiable Experiment (hypothesis, variables, control condition, numbered protocol steps, and starter measurement columns) with 1-click creation into your live workbench, or run the **Statistical Findings & Methods Reviewer** against your active experiment's computed metrics to surface confounders, sample-size concerns, and a draft Results paragraph.
- **Provide Cross-App Experiment Access (`io.github.nimiplatform.openscience.experiments.v1`)**: When approved in Nimi Home Integrations, other local Nimi apps can list experiments (`experiments.list`) and read computed statistical summaries (`experiments.get_summary`) from your active workbench.

## Setup and sign-in

- No sign-in or Nimi PC connection is required to create or edit experiments, analyze CSV datasets, plot SVG charts, or import/export BibTeX references.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Lab Scientist & Protocol Designer** (`lab_scientist` text slot). Model selection is managed in Nimi Center, and cross-app integration permissions are managed under Nimi Home Integrations.

## Data and storage

- All experiments, numeric datasets, protocol checklists, observations, findings, and BibTeX citations are persisted locally in your browser's `localStorage` so your research stays private and works offline.
- No publisher cloud backend, telemetry, third-party accounts, or external API keys are required.
- When you use the AI Lab Scientist drawer, only the research question or the active experiment's compact protocol and computed statistics summary you submit is sent through your chosen Nimi Runtime model.

## Limits and help

- Client-side statistical analysis covers descriptive summaries, bivariate OLS linear regression, Pearson correlation, histogram binning, and two-sample Welch's `t`-tests; multi-factor ANOVA, nonlinear curve fitting, and Python/R cluster kernels are not bundled in this browser workbench.
- AI-generated experimental protocols and statistical reviews are research aids only—always verify methodology, biosafety/ethics requirements, statistical assumptions, and citations independently before executing wet-lab or human-subject studies.
- Adapted from the Apache-2.0 licensed [OpenScience](https://github.com/synthetic-sciences/openscience) project by Synthetic Sciences and contributors. Report Nimi adaptation issues at [nimiplatform/openscience](https://github.com/nimiplatform/openscience/issues).
