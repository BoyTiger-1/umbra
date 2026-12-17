# Umbra

Umbra decides where a city's tree-planting budget should go. You set how many trees the city can afford. Umbra picks which neighborhoods get them so the people who are hottest, and least able to deal with heat, get the most cooling per tree.

It runs on real data for all 641 populated block groups in Austin, Texas (1.03 million people). Everything runs in the browser. There's no server and no API key.

![The plan for 20,000 trees](docs/1-plan.png)

## Why this exists

Extreme heat kills more Americans than any other kind of weather. Shade is one of the few fixes that works block by block, because a street with mature trees can run several degrees cooler than a bare one. Cities already have urban-forestry budgets. What they don't have is a good way to decide where the trees go. Planting often happens wherever it's easiest: new subdivisions, parks, neighborhoods that ask loudly.

The data shows what that has produced. In Austin, block groups the federal government graded "A" in the 1930s (the redlining maps) run about 5°F cooler today than "D" blocks and keep 50% tree canopy against 36%. Blocks flagged as environmentally disadvantaged run about 3°F hotter than the rest of the city.

Tree Equity Score from American Forests already *measures* this gap. Umbra takes the same data and answers the next question: with only N trees, where do they go?

## What it does

You drag a budget slider between 1,000 and 500,000 trees and the plan recomputes as you go. Funded blocks light up on the map, shaded by how much cooling they get. A second slider sets the equity weight. At 0, a degree of cooling counts the same for everyone. Turn it up and blocks with more poverty, more young kids and elderly residents, an environmental-justice flag or a redlining history count for more. At 20,000 trees with the default weight, 70% of the trees go to EJ-flagged blocks, 19 points more than when you only count heads.

The side panel scores the same budget spent two other ways cities commonly use: closing every block's canopy gap by the same percentage, or planting the hottest blocks first. Umbra gets 3.8× the relief of the better of those at 20,000 trees and 3.0× at 50,000. It also shows how close the plan is to a mathematical upper bound that no plan can beat. Across 270 budget and weight combinations on Austin's data, the plan never fell below 99.79% of that bound, and in 200 of them it was above 99.99%.

Click any block for its heat, canopy, canopy goal, what makes up its vulnerability score, and what the plan does there (for example "660 trees, canopy 12% → 33.8%, est. −4.7°F for 1,797 people"). "Replay the plan" animates the blocks in the order the optimizer funds them. "Export plan CSV" downloads the ranked plan with Census GEOIDs so a forestry office can load it into GIS. Other map layers show heat, canopy gap, vulnerability and the 1930s HOLC grades, with the redlining gap worked out live from the data.

![Block detail on the heat layer](docs/2-block-detail.png)

## How it works

All the math is in [`app/src/model.js`](app/src/model.js) and is separate from the UI so the assumptions are easy to read and change.

**Cooling curve.** Adding canopy *x* to a block cools it by

    cooling(x) = Cmax · (1 − e^(−x / 0.12)),   x capped at the block's canopy goal
    Cmax = min(6°F, 1 + 0.42 · max(heat anomaly, 0))

Hot, bare blocks have the most heat to shed and show the largest measured surface-temperature drops when greened, so their ceiling is higher. The curve is concave: the first trees on a bare block do the most, and each extra tree there does a bit less.

**What counts as relief.** Relief is *people × °F of cooling*, multiplied by `1 + λ·v`. The vulnerability score *v* mixes poverty, age dependency (children plus seniors per working-age adult), share of people of color, the federal EJ flag, and HOLC grade. λ is the equity slider.

**Trees.** One planting step raises a block's canopy by 0.5 percentage points. Its cost in trees comes from the block's land area at 600 sq ft of crown per mature tree. Closing every canopy gap in Austin would take about 1.57 million trees, which is why choosing where to plant matters.

**Allocation.** A priority queue keeps buying whichever single step gives the most relief per tree, until the budget runs out. Because every block's returns only go down as it fills in, the objective is a sum of concave functions. That also gives an exact way to check the answer. Sort every possible planting step in the city by relief per tree and fill the budget, allowing a fraction of the last step. That solves the relaxed version of the problem exactly, and no real plan can beat it. Umbra reports how close its plan gets to that number.

![Baselines, equity shift and the diminishing-returns curve](docs/4-baselines-and-curve.png)

### A data problem we had to fix

The first version put the UT Austin campus at #1, flagged as "100% in poverty." The Census counts off-campus college students living on little income as being in poverty, so every block around UT and the student apartments near Riverside looked like the poorest in the city. Umbra now spots likely student housing (at least half "in poverty" but under 5% children and under 5% seniors). In those blocks poverty counts at a quarter of its normal weight, and the detail card says so. The heat there is still counted in full, because students get hot too. After the fix, the #1 block is in Riverside: +10.9°F above the city mean, 12% canopy, EJ-flagged.

![1930s redlining grades and today's heat](docs/3-redlining.png)

## Data

- **American Forests, [Tree Equity Score](https://www.treeequityscore.org)**: Austin block-group layer (public ArcGIS FeatureServer). It provides population, tree canopy, canopy goal and gap, Landsat surface-temperature anomaly, ACS demographics, EJ-disadvantage flag, and HOLC grade.
- **City of Austin, [Neighborhood Planning Areas](https://data.austintexas.gov/d/a7ap-j2yt)**: used to label each block group with a neighborhood name (596 of 641 fall inside one).

`pipeline/build_data.py` turns the raw GeoJSON into the 1.7 MB file the app loads. It verifies the area units (the `land_area` field is in km², checked against the ft² shape area) and tags neighborhoods with a point-in-polygon test.

## Limits

The cooling coefficients are planning estimates drawn from the published canopy-versus-surface-temperature research. This isn't a microclimate simulation. It doesn't know which lots are plantable, what trees cost to maintain, or how long they take to mature. Treat the output as a ranked shortlist for a forestry team, not a work order. Every assumption is a named constant in `model.js`.

## Run it

See [RUN.md](RUN.md). Short version:

    cd app && python3 -m http.server 5107
    open http://localhost:5107

Tests (concavity, budget never exceeded, the bound holds, greedy beats both baselines, equity weight shifts trees, the student correction only fires where it should):

    cd app && node --test tests/

## Built with

JavaScript (ES modules, no framework), Leaflet (canvas renderer, no map tiles), Python for the data pipeline, Node's built-in test runner, Playwright for screenshots. Fonts: Fraunces, Archivo, JetBrains Mono.

AI assistance: this project was built with help from Claude (Anthropic), which was used for code generation, data wrangling and drafting docs. All data is real and cited above.
