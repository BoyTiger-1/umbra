# Idea selection — GenHacks

> **Update, 24 December 2026.** This is the original idea note. Its Austin figures come from the first data build and are out of date. The product now covers the whole job, from finding a street to checking that its trees lived. See [README.md](README.md) and [docs/PRODUCT.md](docs/PRODUCT.md) for current numbers.

Owner bar: really unique, technically deep, genuinely world-impacting, not a hackathon trope,
must work end to end. Track chosen: **Healthcare & Environmental** (has its own prize, and the
build is also defensibly "Dev/AI/data" if judges reslot it).

## Candidates brainstormed

1. **Browser taint-analyzer for prompt-injection in AI-agent code.**
   Rejected: the space is already crowded — `agentic-guard`, `llmsafe`, `llmpromptdefender` all
   ship on PyPI and do exactly source→sink analysis of agent tools. Not unique anymore.

2. **GitHub Actions workflow injection scanner (branch-name / `pull_request_target` taint).**
   Rejected: zizmor, octoscan, sisakulint, CodeQL already own this; a 2026 arXiv paper benchmarks
   9 such scanners. Would be a reskin.

3. **npm expired-maintainer-domain / typosquat supply-chain scanner.**
   Rejected: MapOver, JFrog OSS, Depi, Socket all do this; well-trodden since 2022.

4. **Async/concurrency correctness linter for JS/TS (stale-state-across-await, floating promises).**
   Technically fun, client-side, but impact is "fewer bugs," not world-changing; and the flagship
   stale-state analysis is false-positive-prone at hackathon scope. Kept as backup.

5. **Complexity-regression detector (flag superlinear anti-patterns introduced in a diff).**
   Honest and useful, but hard to make correct without heavy false positives; impact is modest.

6. ⭐ **Umbra — equity-first urban tree-canopy investment optimizer** (CHOSEN).
   Cities get finite tree-planting budgets and historically spend them where it's easy, not where
   heat kills people. Umbra takes real block-group data (heat anomaly, canopy gap, population,
   vulnerability, historical redlining grade) and computes, under a fixed planting budget, **where to
   plant for the largest reduction in population-weighted, equity-weighted heat exposure** — using a
   concave canopy→cooling response that makes the objective submodular, so greedy allocation carries a
   provable (1 − 1/e) optimality guarantee. It quantifies the win over naive baselines (spread-evenly,
   hottest-first) and surfaces the redlining→heat injustice directly from the data.

## Existence check (web search, Dec 2026)

- No Devpost project found doing budget-constrained, equity-weighted canopy allocation. Closest prior
  art is **academic**: a NeurIPS 2023 paper (climate-sensitive tree placement via iterated local
  search), a UPenn street-tree shade-coverage study, a 2017 max-coverage shade model. These validate
  the problem as real and serious but are papers, not tools, and operate on LiDAR/raster shade, not an
  interactive equity-budget planner. No client-side, no equity lens, no redlining overlay.
- American Forests' **Tree Equity Score** publishes the underlying *scores and a map*, but it is a
  reporting dashboard — it does **not** optimize a budget or allocate limited plantings. Umbra consumes
  that same respected open data and adds the decision layer on top.

## Who benefits, concretely

- **Primary:** residents of hot, low-canopy, high-vulnerability neighborhoods. Extreme heat is the
  deadliest weather hazard in the US (more deaths than floods/hurricanes/tornadoes combined). In Austin
  alone the data covers **1.03M people across 644 block groups**, 156 of them EJ-disadvantaged and 56
  on historically redlined (HOLC grade D) land that runs measurably hotter today.
- **Decision-makers:** city urban-forestry offices and nonprofits with a fixed annual planting budget,
  who currently lack a tool that says "spend here, in this order, to protect the most vulnerable people
  per dollar." Umbra outputs exactly that ranked plan with marginal-benefit curves.

## Why judges haven't seen it

It is a real optimization engine (submodular greedy with a documented cooling model and quantified
baselines), running fully client-side on real municipal open data, framed around environmental justice
— not a chatbot, tracker, or classifier. Deep, specific, impactful, and demo-able end to end.

## Data source

American Forests **Tree Equity Score**, Austin TX block-group layer (public ArcGIS FeatureServer,
644 features, WGS84). Fields used: population, tree canopy %, canopy goal/gap, surface-temperature
anomaly (`temp_diff`), poverty / people-of-color / children / seniors / dependency-ratio, EJ-disadvantage
flag, HOLC redlining grade, Tree Equity Score. Attribution kept in-app and in README. Data is read-only
reference input; Umbra redistributes a derived/compacted slice with clear credit.

## Update, Dec 22: from one city to a national pipeline

The first build used American Forests' Tree Equity Score export for Austin. Its terms are "All Rights Reserved", so v2 rebuilds every input from free national sources (Census TIGER and ACS, Landsat C2 L2 via Planetary Computer, ESA WorldCover, Mapping Inequality, OpenStreetMap) and uses Tree Equity Score only as an independent check: canopy r = 0.94, heat r = 0.91 across 598 Austin block groups. Five cities ship precomputed (6.9 million people) and the same script runs for any US city. Cooling is now shown as a range between the model curve and each city's own canopy-heat slope, so the tool never presents a modelled number as a measurement.
