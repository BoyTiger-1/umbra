# Devpost submission: GenHacks

**Track:** Healthcare & Environmental

**Project name:** Umbra

**Tagline (200 characters or fewer):**
Find the streets that need shade most, plan the trees, water them and check they lived. One map takes a tree crew or a neighbour from a hot street to a grown one, in six US cities.

**Links**
- Code: https://github.com/BoyTiger-1/umbra
- Live demo: https://boytiger-1.github.io/umbra/
- Video: _(YouTube link, to be added)_

---

## Inspiration

On July 18, 2023, the ground around Burton Drive in Austin averaged 132°F at midday. The city averaged 120°F. Less than half a mile away, trees cover 70% of Deerfield Drive, and the ground there usually runs about 10°F cooler.

Cities plant trees every year, but never enough for every street. Good maps already show where trees are missing. We wanted to help with what comes after the map: which street gets this year's trees, what goes in the ground, who waters it in July, and whether it is alive three years later.

## What it does

Umbra opens on a map of a real city with one question: which street needs shade? Type a street and the map flies there. You see how hot its ground runs, how much shade it has, who lives beside it, and what a few trees might change.

From there, a row of trees along the bottom of the screen is the whole job:

- **Area:** one street, a shape you draw, chosen census blocks, or the whole city
- **Plan:** three ways to spend the same trees, side by side, up to 25 years ahead
- **Trees:** kinds native to the state, drawn to one scale, with water needs and where each fails
- **Dates:** a calendar file with planting, watering and check-ups for three years
- **Crew:** stops, notes and a printable map for each day
- **Case:** a one-page case, a street petition or a letter, all with sources
- **Care:** a check-up record for every tree, so the project learns its own survival rate

A resident can skip all of that and go straight from their street to a printed petition. Projects save in the browser and can be shared with a link. There is no account.

## How we built it

The app is plain JavaScript with no framework and no build step. MapLibre draws the map. A custom WebGL2 layer draws the trees, so each patch of trees a satellite saw stands up on the map and casts shade. The heat is painted from Landsat's 30-metre readings, and streets come from the Census Bureau.

A Python pipeline builds each city from open data: Landsat ground temperature, ESA WorldCover tree cover, Census streets and people, OpenStreetMap buildings, 1930s redlining grades, USDA tree records and NOAA climate normals.

The planner gives each tree to the place where it adds the most relief, counting people, degrees and need. Each extra tree in one place helps a little less, which lets us calculate a ceiling no plan can beat. For 20,000 trees, the plan reaches at least 99.99% of that ceiling in all six cities. Inside our model it gives 1.8 to 2.5 times the relief of the better of two common approaches, even share and hottest first.

We have 35 unit tests and 234 browser checks. The browser checks go through every step and look for overlapping text at five screen sizes.

## Challenges we ran into

**Small honest numbers.** Fifty-two trees on one hot street cool the surrounding census blocks by about 0.1 to 0.4°F on average. That is less exciting than a big number, but it is what the model says, so the app shows it as a range and calls it an estimate.

**Plans that did not fit the street.** Early on, a plan could promise 60 trees on a street with places for 37. Now a street plan stops at the places Umbra can find.

**A misleading first answer.** Our first city plan put a university campus at the top because students count as poor in the Census. Umbra now spots likely student housing, counts poverty there at a quarter, and says so.

**Drawing a city of trees in a browser.** Trees, 3D buildings, shade and heat all had to move smoothly together.

## Accomplishments that we're proud of

- One path from "is my street hot?" to "did the trees live?"
- The first screen is real data, not an illustration.
- Every cooling number is a range, and every paper you print lists its sources.
- We compared Austin with Tree Equity Score, an independent source. Tree cover agrees at r = 0.94 and heat at r = 0.91. We also state that our tree cover reads about 5 points higher and that the other five cities are not checked yet.

## What we learned

Choosing the spot is the short part of planting a tree. Street trees survive about 95 to 96% of years, which sounds high until you look ahead: of 20,000 trees, roughly 12,000 to 14,000 would still stand at year 10 without replacement. Watering and check-ups needed as much room in the app as the map.

## What's next for Umbra

Watch real tree groups use it for one planting day and fix what slows them down. Check the other five cities against a second source. Add more cities, a longer species list for dry places such as Phoenix, and a way for two people to share check-ups.

## Built with

javascript, webgl2, maplibre, html5, css3, indexeddb, python, rasterio, shapely, landsat, esa-worldcover, us-census, openstreetmap, usda-plants, noaa, playwright, node.js

## Data and credits

Landsat 8/9 (USGS) through Microsoft Planetary Computer. ESA WorldCover 2021 (CC BY 4.0). US Census TIGER and ACS 2023. OpenStreetMap contributors (ODbL). Mapping Inequality, University of Richmond (CC BY-NC-SA 4.0). USDA PLANTS. NOAA climate normals. Roman and Scatena 2011 for street-tree survival. Care guides from Colorado State, Penn State and Texas A&M Forest Service. Tree Equity Score, used only to check Austin. MapLibre GL JS (BSD-3-Clause). Alegreya and Alegreya Sans (SIL OFL).

## Pictures, in gallery order

`docs/1-start.png`, `docs/2-flight.png`, `docs/3-street.png`, `docs/4-plan.png`, `docs/5-trees.png`, `docs/7-crew.png`, `docs/8-case.png`, `docs/9-care.png` (caption: "Check-ups shown are example entries"), `docs/11-city-plan.png`, `docs/12-redlining.png`
