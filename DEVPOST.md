# Devpost submission: GenHacks

**Track:** Healthcare & Environmental

**For UrbanForge / Smart Infrastructure entries:** lead with the infrastructure framing in "What it does" (trees as a maintained asset program with a budget, schedule, survival rate and replacement cost) and the forestry-office workflow: sites upload, GEOID CSV for GIS, council report.

**Project name:** Umbra

**Tagline (≤200 chars):**
Tell Umbra how many trees your city can afford. It picks the blocks where each one cools the most vulnerable people most, schedules it over years, and proves it's near-optimal. Six cities.

**Links:**
- Code: https://github.com/BoyTiger-1/umbra
- Live demo: https://boytiger-1.github.io/umbra/
- Video: _(YouTube link, to be added)_

---

## Inspiration

Heat kills more Americans than any other kind of weather, and it lands on the same neighborhoods again and again. When we pulled Landsat surface temperatures for Atlanta, the blocks graded "A" on the 1930s redlining maps ran 9.7°F cooler at midday than the blocks graded "D", with more than twice the tree canopy. Philadelphia showed 6.8°F, Austin 3.5°F.

Trees are one of the few fixes that work block by block, and cities already spend money on them. Nobody we found gives a forestry office a straight answer to "we can plant 20,000 trees this year; where?" Tree Equity Score maps the gap beautifully but does not allocate a budget. So we built the allocator.

## What it does

Umbra opens on one real block in East Riverside, Austin: the 30 m pixels Landsat 9 measured at 12:02 pm on 18 July 2023, when that ground averaged 131.6°F against 119.8°F for the city. You click inside it to plant trees and watch the estimate of how much cooler the ground gets, shown as a range rather than one confident number. Scroll, and the same canvas pulls back to all 602 Austin block groups, then to the plan for 20,000 trees.

In the workspace you set a tree budget, an equity weight and a canopy goal. Umbra funds the block groups where each tree buys the most cooling for the people least able to escape heat. It scores the same budget spent the two ways cities usually do it, evenly or hottest-first, and beats them by 1.8× to 2.5× across the six cities at 20,000 trees. It also computes a hard upper bound that no plan can beat and shows how close it got: at least 99.99% in every city.

Trees are infrastructure, so Umbra plans them like infrastructure. Spread the budget over 1 to 10 years and it projects 25 years of relief as saplings grow and some die (street-tree survival of 94.9% to 96.5% a year, from a published meta-analysis), with or without replanting the losses. In Austin, 20,000 trees over five years deliver 16% to 57% of their full-grown relief by year 10, and without replanting only 7,800 to 10,500 trees are still standing at year 20. That makes the case for maintenance budgets in the same chart as the planting budget.

Residents get their own door. "Your block" takes an address, your location or a click, shows how hot your block runs against the rest of the city (East Riverside's block is hotter than 601 of Austin's 602), what closing its canopy gap would take and do, where it sits in the city plan, and writes an editable letter to your council member with every number sourced.

It is a full tool, not a demo page:
- six precomputed cities (Austin, Phoenix, Houston, Atlanta, Philadelphia, Seattle; 7.6 million people) built from national open data, and a pipeline that does any US city
- a multi-year planting schedule with growth, survival and replanting, in the workspace, the report and the CSV
- a resident view with address search and a council letter you can copy, download, print or link
- upload your own planting sites or no-plant zones (CSV or GeoJSON) and the plan respects them
- upload a whole city of your own zones; columns are guessed and absolute temperatures converted
- click any block to exclude it or commit trees to it, and the plan re-solves
- save named plans in the browser, compare two side by side with a difference map, share as a link
- export a ranked CSV with Census GEOIDs, and print a council-ready report to PDF
- 1930s HOLC layer with the redlining heat gap computed live, a method page that plots every block group's canopy against its heat, live model settings, and a phone layout

## How we built it

The data pipeline is Python (rasterio, shapely, pyproj). For each city it pulls Census TIGERweb block groups, ACS 2023 tables from the Census summary files (the API now needs a key, so we stream the public files instead), Landsat 8/9 Collection 2 surface temperature through Planetary Computer's open STAC, ESA WorldCover 10 m tree cover, Mapping Inequality HOLC polygons and OpenStreetMap neighborhood names. Heat is each block's mean minus the city mean, per scene, then the median over up to four clear summer scenes.

The app is plain JavaScript modules with no framework and no build step. The model is a concave cooling curve per block, a vulnerability weight, and a max-heap that greedily buys the canopy step with the most relief per tree. Because the objective is a sum of concave functions, the fractional relaxation is solvable exactly by sorting, which gives the upper bound. Plans live in IndexedDB, state lives in the URL, the map is Leaflet on a canvas with no tiles, the landing scene is a hand-drawn canvas over real pixels, and the report has a print stylesheet. Fonts are self-hosted. Every map in the app reuses the landing page's 30 m pixel lattice and thermal ramp. There are 21 unit tests and a 50-check Playwright run that walks every route.

## Challenges we ran into

Our first plan put the University of Texas campus at #1, "100% in poverty". The Census counts off-campus students on little income as poor. We now detect likely student housing (half in poverty, almost no children or seniors) and count poverty at a quarter there, and the block card says so.

We needed to know whether our numbers were any good, so we checked Austin against American Forests' Tree Equity Score, which uses different inputs. Canopy agrees at r = 0.94 and heat at r = 0.91. They are not identical: our canopy reads about 5 points higher and our heat range is flatter. The app and every report say that instead of hiding it.

A plan that assumes every tree is full-grown on day one overstates what a city gets in the first decade by a lot. Modelling growth and survival honestly made the numbers smaller, and more useful.

The cooling curve is a model, and we did not want a pretty number to pass as a promise. Every cooling figure in the app is a range between the curve and each city's own canopy-to-heat slope, and the method page explains why neither end is causal.

## Accomplishments that we're proud of

- A provable optimality bound shown live as you drag the budget.
- Six cities from free national data with no API keys, and a validation that we report honestly, disagreements included.
- A resident can go from an address to a sourced letter to their council member in under a minute.
- The landing scene: every square is a real satellite pixel, and anything modelled is labelled as modelled.
- A report a city council member could actually read, with the ranked list, the method and the caveats.

## What we learned

Surface temperature, air temperature and comfort are three different things. Census poverty has strange corners. And "where should the trees go" becomes a clean optimization problem once you accept diminishing returns, which also hands you a certificate of how good your answer is.

## What's next for Umbra

Run the pipeline for the 100 largest US cities, validate each one against Tree Equity Score where it exists, use species-specific growth and survival where cities publish their street-tree inventories, add stormwater and pavement-life benefits, and work with one city forestry office on a real planting season.

## Built with

javascript, html5, css3, leaflet, indexeddb, canvas, python, rasterio, shapely, pyproj, numpy, landsat, esa-worldcover, census-acs, planetary-computer, openstreetmap, playwright, node.js

## AI tools used (rules require listing)

Claude (Anthropic) was used throughout: writing and debugging code for the app and the data pipeline, processing data, and drafting this write-up and the README. All data is real public data, credited in the app: Census TIGER and ACS, USGS Landsat via Microsoft Planetary Computer, ESA WorldCover (CC BY 4.0), Mapping Inequality (CC BY-NC-SA 4.0), OpenStreetMap (ODbL) including Nominatim for address search, Roman and Scatena (2011) for street-tree survival, and American Forests' Tree Equity Score for validation only. Open-source: Leaflet. Fonts: Hanken Grotesk and Martian Mono (SIL OFL).

