# Umbra

Live: https://boytiger-1.github.io/umbra/

Umbra decides where a city's tree-planting budget should go. You say how many trees the city can afford. Umbra picks the block groups that get them, so the people who are hottest, and least able to escape heat, get the most cooling per tree. It also proves the plan is within a hair of the best possible one.

It ships with six cities built from national open data (Austin, Phoenix, Houston, Atlanta, Philadelphia, Seattle: 5,429 block groups, 7.6 million people), and you can bring your own city or your own list of planting sites. Residents get their own view: type an address, see how hot your block runs, and leave with a sourced letter to your council member. Everything runs in the browser. There is no server, no account and no API key.

![Landing page: one Austin block as Landsat 9 saw it at noon on 18 July 2023](docs/1-home.png)

## Why this exists

Heat kills more Americans than any other kind of weather, and it does not fall evenly. In Atlanta, block groups the federal government graded "A" on the 1930s redlining maps run 9.7°F cooler at midday today than the "D" blocks, with 76% tree canopy against 35%. In Philadelphia the gap is 6.8°F, in Austin 3.5°F.

Shade is one of the few fixes that works block by block, and cities already have forestry budgets. What they lack is a defensible way to decide where the trees go, so planting tends to follow whoever asks loudest or wherever is easiest. American Forests' Tree Equity Score measures the gap. Umbra answers the next question: with only N trees, which blocks first?

## Who it is for

- **A city forestry office or public-works planner** sets a tree budget and gets a ranked, defensible list of block groups, a multi-year planting schedule with tree growth and survival, a CSV with Census GEOIDs for their GIS, and a printable council report. Their own candidate planting sites and no-plant zones become hard limits.
- **A resident** finds their block, sees how its midday heat compares with the rest of the city and what trees would change, and gets a letter to their council member with every number sourced.
- **A council member or advocate** can compare two plans side by side and see who each one reaches, including blocks that were redlined in the 1930s.

Street trees are city infrastructure with a measurable return: shade on pavement and buildings, stormwater interception, and a longer life for asphalt. Umbra treats them that way, as an asset program with a budget, a schedule, a survival rate and replacement costs, not as a one-off planting event.

## What you can do with it

- Open a city and drag the budget (500 to 500,000 trees). The plan recomputes as you drag, and funded blocks light up on the map.
- Turn the equity weight up or down. At 0, a degree of cooling counts the same for everyone. Higher values count poverty, children and seniors, people of color and redlining history more.
- Change the canopy goal. Cities start from their own published target where we could verify one (Phoenix 25%, Philadelphia 30%), and the app says when a goal is an Umbra default.
- Compare against what cities usually do. The same budget spent evenly, or hottest-blocks-first, delivers far less. Against the better of those two at 20,000 trees, Umbra gets 2.3× the relief in Austin, 2.4× in Phoenix, 2.3× in Houston, 1.8× in Atlanta, 2.1× in Philadelphia and 2.5× in Seattle.
- Spread the plan over 1 to 10 years and see what it delivers over 25 years as crowns grow and some trees die, with or without replanting the losses. With Austin's 20,000 trees over five years and losses replanted, the plan delivers 16% to 57% of its full-grown relief by year 10, and replanting costs about 16,800 to 24,500 extra trees over 25 years. Without replanting, only 7,800 to 10,500 of the 20,000 are still standing at year 20.
- Look up any block by address, location or a click ("Your block"), and take away an editable council letter, a link or a printout.
- Click a block for its heat, canopy, people, what makes up its vulnerability score and what the plan does there. Exclude it, or commit a fixed number of trees to it, and the plan re-solves around that decision.
- Upload your own candidate planting sites (CSV points, GeoJSON points or polygons, or a per-GEOID rules file). Umbra caps each block at the sites you actually have and can rule out no-plant zones.
- Upload a whole city: any polygons with population, canopy and surface temperature. Umbra guesses the columns, converts absolute temperatures to anomalies and computes areas from the shapes.
- Save named plans in the browser, put two side by side with a difference map, share a plan as a link, export a ranked CSV with Census GEOIDs, and print a council-ready report to PDF ([sample](docs/sample-council-report.pdf)).

| | |
|---|---|
| ![Workspace with a block card](docs/2-workspace-card.png) | ![Atlanta, 1930s HOLC grades](docs/3-atlanta-redlining.png) |
| ![Two plans compared](docs/5-compare.png) | ![Council report](docs/6-report.png) |
| ![Import planting sites](docs/7-import-sites.png) | ![Phone layout](docs/9-mobile.png) |
| ![Your block: a resident's view](docs/12-block-result.png) | ![Planting over the years](docs/10-schedule.png) |
| ![Method: canopy against heat for every block group](docs/13-method.png) | ![Your block, first visit](docs/11-block-start.png) |

## The landing page is real data

The first screen is one block group in East Riverside, Austin, drawn as the 30 m pixels Landsat 9 recorded at 12:02 pm on 18 July 2023 (scene LC09_L2SP_027039_20230718_02_T1). The block averaged 131.6°F while the city averaged 119.8°F. Teal marks are ESA WorldCover tree cells. When you plant, the block's pixels shift by the model's estimate, and the hover readout shows "modelled" next to the measured value so the two never get confused. Scrolling pulls the same canvas back to all of Austin, then to the 20,000-tree plan. The same 30 m pixel lattice and thermal colour ramp carry through every map in the app, so the workspace, the resident view, saved plans and the report all read as one material.

## How it works

The math lives in [`app/src/model.js`](app/src/model.js), separate from the UI.

Cooling. Adding canopy *x* to a block cools it by `Cmax · (1 − e^(−x/0.12))`, with *x* capped at the block's canopy goal and `Cmax = min(6°F, 1 + 0.42 · max(heat anomaly, 0))`. Hot, bare blocks have the most heat to shed. The curve is concave, so the first trees on a bare block do the most.

Cooling is always shown as a range. The other end of the range comes from each city's own data: a least-squares fit of block-group surface heat on canopy. Per 10 points of canopy the ground is cooler by 1.3°F in Austin, 1.7°F in Phoenix, 1.6°F in Houston, 1.9°F in Atlanta, 1.6°F in Philadelphia and 0.6°F in Seattle. The method page plots every block group so you can see the spread around that line. Neither number is causal. Together they bracket a plausible answer, and the method page says so.

Relief. Relief is people × °F, multiplied by `1 + λ·v`. The vulnerability *v* mixes poverty, age dependency, share of people of color and HOLC grade. Blocks that look like student housing (half "in poverty" but almost no children or seniors) count poverty at a quarter, because the Census counts off-campus students on little income as poor. Without that fix, the first version put the UT Austin campus at the top of the list.

Allocation and proof. A priority queue keeps buying the 0.5-point canopy step with the most relief per tree until the budget runs out. Every block's returns only shrink, so the objective is a sum of concave functions, and the fractional relaxation (sort every step in the city by relief per tree, fill the budget, allow a fraction of the last step) is an upper bound no real plan can beat. Umbra shows how close it got. In all six cities at 20,000 trees it reaches at least 99.99%.

Years. A multi-year programme plants the same priority order front to back. Each tree's crown grows roughly linearly to full size over 15 to 25 years (a planning assumption), and street trees survive 94.9% to 96.5% of years (Roman and Scatena 2011, a meta-analysis in *Urban Forestry & Urban Greening*). The low case pairs slow growth, low survival and the low cooling estimate; the high case pairs the other ends. Optionally every lost tree is replanted the next year as a sapling.

## Data

The pipeline ([`pipeline/national.py`](pipeline/national.py)) builds a city from free national sources, with no keys:

- Census TIGERweb block groups and places, and ACS 2023 5-year tables (B01001, B01003, B03002, C17002) read from the Census summary files.
- Landsat 8/9 Collection 2 Level 2 surface temperature, summers 2022 to 2025, through Microsoft Planetary Computer's open STAC. For each scene, each block's mean minus the city mean; Umbra keeps the median of up to four clear scenes.
- ESA WorldCover 2021 v200 tree cover at 10 m (CC BY 4.0).
- Mapping Inequality HOLC polygons (CC BY-NC-SA 4.0), joined by largest overlap.
- OpenStreetMap neighbourhood names through Overpass (ODbL).
- Address search in the resident view uses OpenStreetMap's Nominatim from the visitor's browser (one request per search). It is the only call the app makes to an outside service, and the page says so.

[`pipeline/hero.py`](pipeline/hero.py) cuts the landing-page block from one Landsat scene and WorldCover.

### Checked against an independent source

[`pipeline/validate_austin.py`](pipeline/validate_austin.py) compares Austin with American Forests' Tree Equity Score, which is built from different inputs. Across 598 matched block groups, canopy agrees at r = 0.94 and surface heat at r = 0.91. They disagree in two ways, and the app says so: our canopy reads about 5 points higher (WorldCover counts more small tree cover), and our heat range is flatter (standard deviation 3.8°F against 4.7°F) because it is a median of several passes. The other five cities have not been checked against an independent source yet, and their reports say that too. Tree Equity Score data is used only for this check and is not redistributed.

## Limits

- The cooling curve is a planning model. Real cooling depends on species, irrigation, street orientation and pavement, and Umbra knows none of those.
- Surface temperature is not air temperature. Ground under a tree can be 20°F cooler while the air is only a few degrees cooler.
- Houston has two usable cloud-free Landsat scenes, not four.
- Atlanta's 50% goal is an Umbra default. We could not verify a published city target.
- Seattle's neighbourhood names are missing: the OpenStreetMap Overpass service failed on every try during the build, so its blocks are labelled by GEOID. Seattle's "A" grade has only 5 block groups, so its redlining gap is not reported in the text.
- Growth and survival are averages from the literature, not species- or site-specific. Watering, species choice and vandalism change survival a lot.
- Block groups are the smallest unit, and one can hide a bare street inside a leafy neighbourhood.

## Run it

See [RUN.md](RUN.md). Short version: `cd app && python3 -m http.server 5107`, then open http://localhost:5107.

Tests: `cd app && node --test tests/` (21 unit tests) and `cd tools && CHROME=/path/to/chrome node e2e.mjs` (50 browser checks across every route, with the server running).

## Built with

Vanilla JavaScript modules, Leaflet (map canvas, no tiles), IndexedDB, Python with rasterio, shapely and pyproj for the pipeline, Playwright for end-to-end tests. Fonts: Hanken Grotesk and Martian Mono (SIL Open Font License), self-hosted.
